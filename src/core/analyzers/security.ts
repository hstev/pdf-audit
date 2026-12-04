import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  decodePDFRawStream,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';
import type { AnalysisStep } from '../engine/step';
import { msg, type Message, type MessageKey } from '../model/message';
import type { ActionInfo, PermissionInfo, ScriptInfo, SecurityInfo } from '../model/report';
import { asName, asNumber, asText, dictGet, dictGetDict, refToString, resolve } from '../pdf/pdflibUtils';

/** Bits de permisos de /P (ISO 32000-2 tabla 22). */
const PERMISSION_BITS = [
  [3, 'print'],
  [12, 'printHighQuality'],
  [4, 'modify'],
  [5, 'copy'],
  [10, 'accessibility'],
  [6, 'annotate'],
  [9, 'fillForms'],
  [11, 'assemble'],
] as const;

/**
 * Disparadores de acciones adicionales (/AA) y su clave de traducción.
 * Los del catálogo (/WC, /WS…) comparten texto con los nombres que usa pdf.js.
 */
const TRIGGERS: Record<string, MessageKey> = {
  OpenAction: 'triggers.OpenAction',
  A: 'triggers.A',
  E: 'triggers.E',
  X: 'triggers.X',
  D: 'triggers.D',
  U: 'triggers.U',
  Fo: 'triggers.Fo',
  Bl: 'triggers.Bl',
  PO: 'triggers.PO',
  PC: 'triggers.PC',
  PV: 'triggers.PV',
  PI: 'triggers.PI',
  K: 'triggers.K',
  F: 'triggers.F',
  V: 'triggers.V',
  C: 'triggers.C',
  WC: 'triggers.WillClose',
  WS: 'triggers.WillSave',
  DS: 'triggers.DidSave',
  WP: 'triggers.WillPrint',
  DP: 'triggers.DidPrint',
  WillClose: 'triggers.WillClose',
  WillSave: 'triggers.WillSave',
  DidSave: 'triggers.DidSave',
  WillPrint: 'triggers.WillPrint',
  DidPrint: 'triggers.DidPrint',
  Next: 'triggers.Next',
  Names: 'triggers.Names',
};

function triggerMessage(trigger: string | null): Message {
  if (!trigger) return msg('triggers.unknown');
  const key = TRIGGERS[trigger];
  return key ? msg(key) : msg('triggers.other', { name: trigger });
}

const MAX_SCRIPT_CHARS = 20_000;

export const securityStep: AnalysisStep = {
  id: 'security',
  label: msg('steps.security'),
  weight: 6,
  requires: ['pdflib'],
  async run(ctx, progress) {
    const doc = ctx.pdflib!;
    const context = doc.context;
    progress.report(msg('progress.encryption'), 0.1);

    const encryptDict = resolve(context, context.trailerInfo.Encrypt);
    const encryption = encryptDict instanceof PDFDict ? readEncryption(context, encryptDict) : null;

    progress.report(msg('progress.actions'), 0.3);
    const actions: ActionInfo[] = [];
    const scripts: ScriptInfo[] = [];
    const uris = new Set<string>();
    const encrypted = encryption !== null;

    // Las acciones suelen ser objetos indirectos: su disparador es la clave
    // desde la que se las referencia (/OpenAction, /A, /AA → /O, …).
    const refKeys = new Map<string, string>();
    const found: { action: PDFDict; owner: string; key: string | null }[] = [];

    const objects = context.enumerateIndirectObjects();
    for (const [i, [ref, obj]] of objects.entries()) {
      const owner = refToString(ref);
      scanForActions(obj, null, {
        action: (action, key) => found.push({ action, owner, key }),
        reference: (target, key) => {
          if (key && !refKeys.has(target)) refKeys.set(target, key);
        },
      });
      if (i % 5000 === 0) {
        progress.report(msg('progress.actions'), 0.3 + (0.6 * i) / objects.length);
        await progress.yield();
      }
    }

    for (const { action, owner, key } of found) {
      const type = asName(action.get(PDFName.of('S'))) ?? '?';
      const location = msg('locations.object', { ref: owner });
      const trigger = key ?? refKeys.get(owner) ?? null;
      const target = actionTarget(context, action, type);
      // En documentos cifrados los textos de pdf-lib siguen cifrados: no se muestran.
      const targetEncrypted = encrypted && type !== 'Named' && target !== null;
      actions.push({
        type,
        location: trigger ? msg('locations.withTrigger', { location, trigger: triggerMessage(trigger) }) : location,
        target: targetEncrypted ? null : target,
        targetEncrypted,
      });
      if (type === 'URI' && target && !encrypted) uris.add(target);
      if (type === 'JavaScript') {
        const script = encrypted ? { code: '', truncated: false } : readScript(context, action);
        scripts.push({ location, trigger: triggerMessage(trigger), ...script });
      }
    }

    // En documentos cifrados pdf.js sí puede leer el código ya descifrado
    // (acciones del documento, /OpenAction y árbol de nombres JavaScript).
    if (encrypted && ctx.pdfjs) {
      const docScripts = await ctx.pdfjs.getJSActions().catch(() => null);
      const entries: [string, string[]][] =
        docScripts instanceof Map ? [...docScripts] : Object.entries((docScripts ?? {}) as Record<string, string[]>);
      if (entries.length) {
        const docLevel = new Set<string>([TRIGGERS.Names, TRIGGERS.OpenAction]);
        // Se reemplazan las entradas sin código (cifradas) detectadas con pdf-lib.
        for (let i = scripts.length - 1; i >= 0; i--) {
          if (!scripts[i].code && docLevel.has(scripts[i].trigger.key)) scripts.splice(i, 1);
        }
        for (const [name, codes] of entries) {
          const trigger = TRIGGERS[name]
            ? msg(TRIGGERS[name])
            : msg('triggers.named', { trigger: msg('triggers.Names'), name });
          for (const code of codes) {
            scripts.push({ location: msg('locations.catalog'), trigger, code, truncated: false });
          }
        }
      }
      // pdf.js entrega las URI de los enlaces ya descifradas.
      for (const a of ctx.report.annotations ?? []) if (a.uri) uris.add(a.uri);
    }

    const security: SecurityInfo = {
      encrypted,
      passwordProtected: ctx.passwordProtected,
      encryption,
      permissions: decodePermissions(encryption?.rawP ?? null),
      scripts: dedupeScripts(scripts),
      actions,
      externalUris: [...uris].sort(),
    };
    ctx.report.security = security;
  },
};

function readEncryption(context: PDFContext, dict: PDFDict): NonNullable<SecurityInfo['encryption']> {
  const v = asNumber(dictGet(context, dict, 'V'));
  const r = asNumber(dictGet(context, dict, 'R'));
  const length = asNumber(dictGet(context, dict, 'Length'));
  const stmF = asName(dictGet(context, dict, 'StmF'));
  const cf = dictGetDict(context, dict, 'CF');
  const cfm = stmF ? asName(dictGet(context, dictGetDict(context, cf, stmF), 'CFM')) : null;
  return {
    filter: asName(dictGet(context, dict, 'Filter')),
    subFilter: asName(dictGet(context, dict, 'SubFilter')),
    version: v,
    revision: r,
    keyLength: v === 5 ? 256 : cfm === 'AESV2' ? 128 : (length ?? (v === 1 ? 40 : null)),
    method: describeMethod(v, cfm, length),
    encryptMetadata: dictGet(context, dict, 'EncryptMetadata')?.toString() !== 'false',
    rawP: asNumber(dictGet(context, dict, 'P')),
  };
}

function describeMethod(v: number | null, cfm: string | null, length: number | null): string | null {
  if (v === 5 || cfm === 'AESV3') return 'AES-256';
  if (cfm === 'AESV2') return 'AES-128';
  if (cfm === 'V2' || v === 2 || v === 4) return `RC4 ${length ?? 128} bits`;
  if (v === 1) return 'RC4 40 bits';
  if (cfm === 'None') return 'Identity';
  return null;
}

export function decodePermissions(p: number | null): PermissionInfo[] {
  return PERMISSION_BITS.map(([bit, key]) => ({
    key,
    label: msg(`permissions.${key}`),
    allowed: p === null ? true : Boolean(p & (1 << (bit - 1))),
  }));
}

interface ScanCallbacks {
  action(action: PDFDict, key: string | null): void;
  reference(target: string, key: string | null): void;
}

/** Recorre un objeto (sin seguir referencias) buscando diccionarios de acción. */
function scanForActions(obj: PDFObject, key: string | null, cb: ScanCallbacks, depth = 0): void {
  if (depth > 24) return;
  if (obj instanceof PDFRef) {
    cb.reference(refToString(obj), key);
    return;
  }
  if (obj instanceof PDFArray) {
    for (const item of obj.asArray()) scanForActions(item, key, cb, depth + 1);
    return;
  }
  const dict = obj instanceof PDFStream ? obj.dict : obj instanceof PDFDict ? obj : null;
  if (!dict) return;
  if (isAction(dict)) cb.action(dict, key);
  for (const [k, v] of dict.entries()) {
    const name = k.decodeText();
    if (name === 'Parent' || name === 'P') continue;
    scanForActions(v, name === 'JavaScript' ? 'Names' : name, cb, depth + 1);
  }
}

function isAction(dict: PDFDict): boolean {
  const s = dict.get(PDFName.of('S'));
  if (!(s instanceof PDFName)) return false;
  const type = asName(dict.get(PDFName.of('Type')));
  return type === 'Action' || ['JS', 'URI', 'F', 'D', 'N', 'Next', 'Fields'].some((k) => dict.has(PDFName.of(k)));
}

function actionTarget(context: PDFContext, action: PDFDict, type: string): string | null {
  switch (type) {
    case 'URI':
      return asText(dictGet(context, action, 'URI'));
    case 'Launch':
    case 'GoToR':
    case 'GoToE':
    case 'SubmitForm':
    case 'ImportData': {
      const f = dictGet(context, action, 'F');
      if (f instanceof PDFDict) return asText(dictGet(context, f, 'UF')) ?? asText(dictGet(context, f, 'F'));
      return asText(f);
    }
    case 'Named':
      return asName(dictGet(context, action, 'N'));
    default:
      return null;
  }
}

function readScript(context: PDFContext, action: PDFDict): { code: string; truncated: boolean } {
  const js = dictGet(context, action, 'JS');
  let code = asText(js);
  if (code === null && js instanceof PDFRawStream) {
    try {
      code = new TextDecoder('latin1').decode(decodePDFRawStream(js).decode());
    } catch {
      code = null;
    }
  }
  code ??= '';
  const truncated = code.length > MAX_SCRIPT_CHARS;
  return { code: truncated ? code.slice(0, MAX_SCRIPT_CHARS) : code, truncated };
}

function dedupeScripts(scripts: ScriptInfo[]): ScriptInfo[] {
  const seen = new Set<string>();
  return scripts.filter((s) => {
    const key = JSON.stringify([s.location, s.trigger, s.code]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
