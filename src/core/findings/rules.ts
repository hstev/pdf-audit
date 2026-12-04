/**
 * Reglas de auditoría. Cada regla inspecciona el informe ya construido y
 * devuelve cero o más hallazgos. Para añadir una comprobación nueva basta
 * con agregar una función a `RULES`.
 */

import { msg, raw, type Message } from '../model/message';
import type { AnalysisReport, Finding, ReportSectionId, Severity } from '../model/report';

type Rule = (report: AnalysisReport) => Finding[] | Finding | null;

type Category = 'signatures' | 'activeContent' | 'structure' | 'security' | 'metadata' | 'content' | 'analysis';

interface FindingInput {
  id: string;
  severity: Severity;
  category: Category;
  title: Message;
  detail?: Message | null;
  section: ReportSectionId;
}

const f = ({ category, detail = null, ...rest }: FindingInput): Finding => ({
  ...rest,
  category: msg(`findings.categories.${category}`),
  detail,
});

/** Lista corta de textos con elipsis si hay más de `max`. */
const shortList = (items: string[], max: number) => items.slice(0, max).join(', ') + (items.length > max ? '…' : '');

/** Mensajes distintos (por clave y parámetros). */
const uniqueMessages = (messages: Message[]) => [...new Map(messages.map((m) => [JSON.stringify(m), m])).values()];

export const RULES: Rule[] = [
  // ---------- Firmas ----------
  (r) =>
    (r.signatures?.signatures ?? [])
      .filter((s) => s.overall === 'fail')
      .map((s) =>
        f({
          id: `sig-invalid-${s.index}`,
          severity: 'high',
          category: 'signatures',
          title: s.signerName
            ? msg('findings.sigInvalid.titleNamed', { index: s.index + 1, name: s.signerName })
            : msg('findings.sigInvalid.title', { index: s.index + 1 }),
          detail: s.checks.find((c) => c.status === 'fail')?.detail ?? s.error,
          section: 'signatures',
        }),
      ),
  (r) =>
    (r.signatures?.signatures ?? [])
      .filter((s) => !s.coversWholeFile && s.overall !== 'fail')
      .map((s) =>
        f({
          id: `sig-partial-${s.index}`,
          severity: s.certification ? 'high' : 'medium',
          category: 'signatures',
          title: msg('findings.sigPartial.title', { index: s.index + 1 }),
          detail: msg('findings.sigPartial.detail', { bytes: s.bytesAfterSignature }),
          section: 'signatures',
        }),
      ),
  (r) =>
    (r.signatures?.signatures ?? [])
      .filter((s) => s.kind === 'signature' && !s.timestamp)
      .map((s) =>
        f({
          id: `sig-no-ts-${s.index}`,
          severity: 'low',
          category: 'signatures',
          title: msg('findings.sigNoTimestamp.title', { index: s.index + 1 }),
          detail: msg('findings.sigNoTimestamp.detail'),
          section: 'signatures',
        }),
      ),
  (r) =>
    (r.signatures?.signatures ?? [])
      .filter((s) => s.checks.some((c) => c.id === 'algorithms' && c.status === 'warn'))
      .map((s) =>
        f({
          id: `sig-weak-${s.index}`,
          severity: 'medium',
          category: 'signatures',
          title: msg('findings.sigWeak.title', { index: s.index + 1 }),
          detail: s.checks.find((c) => c.id === 'algorithms')?.detail,
          section: 'signatures',
        }),
      ),
  (r) =>
    (r.signatures?.signatures ?? [])
      .filter((s) => s.signer?.selfSigned)
      .map((s) =>
        f({
          id: `sig-selfsigned-${s.index}`,
          severity: 'medium',
          category: 'signatures',
          title: msg('findings.sigSelfSigned.title', { index: s.index + 1 }),
          detail: msg('findings.sigSelfSigned.detail'),
          section: 'signatures',
        }),
      ),
  (r) =>
    r.forms?.signatureFlags.includes('SignaturesExist') && !(r.signatures?.signatures.length ?? 0)
      ? f({
          id: 'sig-flags-mismatch',
          severity: 'medium',
          category: 'signatures',
          title: msg('findings.sigFlagsMismatch.title'),
          detail: msg('findings.sigFlagsMismatch.detail'),
          section: 'signatures',
        })
      : null,

  // ---------- Contenido activo ----------
  (r) =>
    r.security?.scripts.length
      ? f({
          id: 'javascript',
          severity: 'high',
          category: 'activeContent',
          title: msg('findings.javascript.title', { count: r.security.scripts.length }),
          detail: msg('findings.javascript.detail', { triggers: uniqueMessages(r.security.scripts.map((s) => s.trigger)) }),
          section: 'security',
        })
      : null,
  (r) => {
    const launch = r.security?.actions.filter((a) => a.type === 'Launch') ?? [];
    return launch.length
      ? f({
          id: 'launch',
          severity: 'high',
          category: 'activeContent',
          title: msg('findings.launch.title'),
          detail: msg('raw', { value: launch.map((a) => (a.target ? raw(a.target) : a.location)) }),
          section: 'security',
        })
      : null;
  },
  (r) => {
    const risky = r.security?.actions.filter((a) => ['SubmitForm', 'ImportData', 'GoToR', 'GoToE'].includes(a.type)) ?? [];
    return risky.length
      ? f({
          id: 'external-actions',
          severity: 'medium',
          category: 'activeContent',
          title: msg('findings.externalActions.title', { count: risky.length }),
          detail: raw([...new Set(risky.map((a) => `/${a.type}`))].join(', ')),
          section: 'security',
        })
      : null;
  },
  (r) =>
    r.document?.openAction
      ? f({
          id: 'open-action',
          severity: 'low',
          category: 'activeContent',
          title: msg('findings.openAction.title'),
          detail: r.document.openAction,
          section: 'security',
        })
      : null,
  (r) =>
    r.navigation?.attachments.length
      ? f({
          id: 'attachments',
          severity: r.navigation.attachments.some((a) => /\.(exe|js|vbs|bat|cmd|scr|ps1|jar|hta)$/i.test(a.filename)) ? 'high' : 'medium',
          category: 'activeContent',
          title: msg('findings.attachments.title', { count: r.navigation.attachments.length }),
          detail: raw(r.navigation.attachments.map((a) => a.filename).join(', ')),
          section: 'navigation',
        })
      : null,
  (r) =>
    r.document?.isXfaPresent
      ? f({
          id: 'xfa',
          severity: 'low',
          category: 'activeContent',
          title: msg('findings.xfa.title'),
          detail: msg('findings.xfa.detail'),
          section: 'forms',
        })
      : null,
  (r) => {
    const hidden = r.structure?.keywords.filter((k) => k.risk === 'high' && k.inObjects !== null && k.inObjects > k.raw);
    return hidden?.length
      ? f({
          id: 'hidden-in-objstm',
          severity: 'medium',
          category: 'structure',
          title: msg('findings.hiddenInObjstm.title'),
          detail: msg('findings.hiddenInObjstm.detail', { keywords: hidden.map((k) => k.keyword).join(', ') }),
          section: 'structure',
        })
      : null;
  },

  // ---------- Estructura e integridad ----------
  (r) =>
    r.structure && r.structure.revisions.length > 1
      ? f({
          id: 'incremental-updates',
          severity: 'info',
          category: 'structure',
          title: msg('findings.incrementalUpdates.title', { count: r.structure.revisions.length }),
          detail: msg('findings.incrementalUpdates.detail'),
          section: 'structure',
        })
      : null,
  (r) =>
    r.structure && r.structure.trailingBytes > 2
      ? f({
          id: 'trailing-bytes',
          severity: 'medium',
          category: 'structure',
          title: msg('findings.trailingBytes.title'),
          detail: msg('findings.trailingBytes.detail', { bytes: r.structure.trailingBytes }),
          section: 'structure',
        })
      : null,
  (r) =>
    r.structure?.headerOffset
      ? f({
          id: 'header-offset',
          severity: 'medium',
          category: 'structure',
          title: msg('findings.headerOffset.title'),
          detail: msg('findings.headerOffset.detail', { offset: r.structure.headerOffset }),
          section: 'structure',
        })
      : null,
  (r) =>
    r.structure && r.structure.headerVersion === null
      ? f({
          id: 'no-header',
          severity: 'high',
          category: 'structure',
          title: msg('findings.noHeader.title'),
          detail: msg('findings.noHeader.detail'),
          section: 'structure',
        })
      : null,

  // ---------- Seguridad ----------
  (r) => {
    const e = r.security?.encryption;
    if (!e) return null;
    const weak = /RC4/.test(e.method ?? '');
    return f({
      id: 'encryption',
      severity: weak ? 'medium' : 'info',
      category: 'security',
      title: msg('findings.encryption.title', { method: e.method ?? '?' }),
      detail: msg(weak ? 'findings.encryption.weak' : 'findings.encryption.strong'),
      section: 'security',
    });
  },

  // ---------- Metadatos y contenido ----------
  (r) => {
    const info = r.metadata?.info;
    const xmpModify = r.metadata?.xmp.properties.find((p) => p.prefix === 'xmp' && p.name === 'ModifyDate')?.value;
    const infoMod = r.metadata?.infoDates.find((d) => d.key === 'ModDate')?.iso;
    if (!info || !xmpModify || !infoMod) return null;
    const diff = Math.abs(Date.parse(xmpModify) - Date.parse(infoMod));
    return Number.isFinite(diff) && diff > 60_000
      ? f({
          id: 'metadata-mismatch',
          severity: 'low',
          category: 'metadata',
          title: msg('findings.metadataMismatch.title'),
          detail: msg('findings.metadataMismatch.detail', { info: infoMod, xmp: xmpModify }),
          section: 'metadata',
        })
      : null;
  },
  (r) => {
    const scanned = r.pages?.filter((p) => p.likelyScanned) ?? [];
    return scanned.length
      ? f({
          id: 'scanned-pages',
          severity: 'info',
          category: 'content',
          title: msg('findings.scannedPages.title', { count: scanned.length }),
          detail: msg('findings.scannedPages.detail', { pages: shortList(scanned.map((p) => String(p.number)), 30) }),
          section: 'pages',
        })
      : null;
  },
  (r) => {
    const missing = r.resources?.fonts.filter((font) => !font.embedded) ?? [];
    return missing.length
      ? f({
          id: 'fonts-not-embedded',
          severity: 'low',
          category: 'content',
          title: msg('findings.fontsNotEmbedded.title', { count: missing.length }),
          detail: msg('findings.fontsNotEmbedded.detail', { fonts: shortList(missing.map((font) => font.baseFont || '?'), 10) }),
          section: 'resources',
        })
      : null;
  },
  (r) => {
    if (!r.annotations?.length) return null;
    const counts = new Map<string, number>();
    for (const a of r.annotations) counts.set(a.subtype, (counts.get(a.subtype) ?? 0) + 1);
    return f({
      id: 'annotations',
      severity: 'info',
      category: 'content',
      title: msg('findings.annotations.title', { count: r.annotations.length }),
      detail: raw([...counts].map(([k, v]) => `${k}: ${v}`).join(', ')),
      section: 'annotations',
    });
  },
  (r) =>
    r.security?.externalUris.length
      ? f({
          id: 'external-uris',
          severity: 'info',
          category: 'content',
          title: msg('findings.externalUris.title', { count: r.security.externalUris.length }),
          detail: raw(shortList(r.security.externalUris, 5)),
          section: 'security',
        })
      : null,

  // ---------- Análisis ----------
  (r) =>
    r.steps
      .filter((s) => s.status === 'error')
      .map((s) =>
        f({
          id: `step-${s.id}`,
          severity: 'low',
          category: 'analysis',
          title: msg('findings.stepError.title', { step: s.label }),
          detail: s.error,
          section: 'diagnostics',
        }),
      ),
];

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2, info: 3 } as const;

export function evaluateFindings(report: AnalysisReport): Finding[] {
  const findings: Finding[] = [];
  for (const rule of RULES) {
    try {
      const result = rule(report);
      if (Array.isArray(result)) findings.push(...result);
      else if (result) findings.push(result);
    } catch (error) {
      console.warn('[pdf-audit] Regla de hallazgos falló', error);
    }
  }
  return findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
