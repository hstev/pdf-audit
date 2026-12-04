import { PDFArray, PDFDict, PDFName, PDFRef, type PDFContext } from 'pdf-lib';
import { analyzeCms, type CmsMode } from '../crypto/cms';
import { overallStatus, runChecks } from '../crypto/signatureChecks';
import { describeCertificate, displayName } from '../crypto/x509';
import type { AnalysisStep } from '../engine/step';
import { errorMessage, msg, type Message } from '../model/message';
import type { DssInfo, SignatureInfo } from '../model/report';
import { asName, asNumber, asText, dictGet, dictGetArray, dictGetDict, refToString } from '../pdf/pdflibUtils';
import { bytesToLatin1, concatRanges, hexToBytes } from '../util/bytes';
import { parsePdfDate } from '../util/pdfDate';

/** Niveles de permisos DocMDP (ISO 32000-2 tabla 257). */
function certificationLabel(level: number): Message {
  if (level === 1 || level === 2 || level === 3) return msg(`certification.level${level}`);
  return msg('certification.other', { level });
}

interface FieldRef {
  name: string;
  page: number | null;
  visible: boolean;
}

export const signaturesStep: AnalysisStep = {
  id: 'signatures',
  label: msg('steps.signatures'),
  weight: 14,
  requires: ['pdflib'],
  async run(ctx, progress) {
    const doc = ctx.pdflib!;
    const context = doc.context;
    const fileSize = ctx.bytes.length;

    progress.report(msg('progress.signaturesSearch'), 0.05);
    const pageByRef = new Map<string, number>();
    doc.getPages().forEach((p, i) => pageByRef.set(refToString(p.ref), i + 1));

    const sigDicts: { ref: string; dict: PDFDict }[] = [];
    const fieldsBySig = new Map<string, FieldRef>();
    for (const [ref, obj] of context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFDict)) continue;
      if (obj.has(PDFName.of('ByteRange')) && obj.has(PDFName.of('Contents'))) {
        sigDicts.push({ ref: refToString(ref), dict: obj });
      }
      if (asName(dictGet(context, obj, 'FT')) === 'Sig' || obj.get(PDFName.of('V')) instanceof PDFRef) {
        const v = obj.get(PDFName.of('V'));
        if (v instanceof PDFRef) fieldsBySig.set(refToString(v), describeField(context, obj, pageByRef));
      }
    }

    // Orden cronológico: por el final de su ByteRange.
    const parsed = sigDicts
      .map((entry) => ({ ...entry, byteRange: readByteRange(context, entry.dict) }))
      .sort((x, y) => (x.byteRange[2] ?? 0) + (x.byteRange[3] ?? 0) - ((y.byteRange[2] ?? 0) + (y.byteRange[3] ?? 0)));

    const dss = readDss(context, doc.catalog);
    const certifyingRef = readCertifyingRef(context, doc.catalog);
    const signatures: SignatureInfo[] = [];

    for (const [i, { ref, dict, byteRange }] of parsed.entries()) {
      const position = { index: i + 1, total: parsed.length };
      progress.report(msg('progress.signatureIntegrity', position), 0.1 + (0.85 * i) / parsed.length);
      await progress.yield();

      const field = fieldsBySig.get(ref);
      const subFilter = asName(dictGet(context, dict, 'SubFilter'));
      const isTimestamp = asName(dictGet(context, dict, 'Type')) === 'DocTimeStamp' || subFilter === 'ETSI.RFC3161';
      const [a, b, c, d] = byteRange;
      const end = (c ?? 0) + (d ?? 0);

      const sig: SignatureInfo = {
        index: i,
        kind: isTimestamp ? 'document-timestamp' : 'signature',
        fieldName: field?.name || null,
        objectRef: ref,
        page: field?.page ?? null,
        visible: field?.visible ?? false,
        filter: asName(dictGet(context, dict, 'Filter')),
        subFilter,
        signerName: asText(dictGet(context, dict, 'Name')),
        reason: asText(dictGet(context, dict, 'Reason')),
        location: asText(dictGet(context, dict, 'Location')),
        contactInfo: asText(dictGet(context, dict, 'ContactInfo')),
        claimedSigningTime: parsePdfDate(asText(dictGet(context, dict, 'M'))),
        signingTime: null,
        byteRange,
        coversWholeFile: end === fileSize,
        revisionIndex: null,
        bytesAfterSignature: Math.max(0, fileSize - end),
        contentsSize: 0,
        digestAlgorithm: null,
        signatureAlgorithm: null,
        computedDigest: null,
        signedDigest: null,
        certification: readCertification(context, dict, ref === certifyingRef),
        lockedFields: readLockedFields(context, field ? findFieldDict(context, ref) : undefined),
        checks: [],
        overall: 'unknown',
        signer: null,
        certificates: [],
        signedAttributes: [],
        unsignedAttributes: [],
        timestamp: null,
        hasRevocationInfoArchival: false,
        error: null,
      };

      // Revisión del archivo que cierra esta firma.
      const revisions = ctx.report.structure?.revisions ?? [];
      const revision = revisions.find((r) => r.endOffset >= end) ?? null;
      if (revision) {
        sig.revisionIndex = revision.index;
        revision.signatureIndexes.push(i);
      }

      // /Contents se lee de los bytes del archivo: es exactamente el hueco firmado.
      const gapValid = byteRange.length === 4 && a === 0 && b < c && end <= fileSize;
      const gap = gapValid ? bytesToLatin1(ctx.bytes, b, c) : '';
      const gapIsHexString = /^<[0-9A-Fa-f\s]*>$/.test(gap.trim());
      const contents = gapIsHexString ? hexToBytes(gap.trim().slice(1, -1)) : null;
      sig.contentsSize = contents?.length ?? 0;

      let signatureValid: boolean | null = null;
      let signatureError: Message | null = null;
      let verifiable = false;
      const mode = cmsMode(subFilter, isTimestamp);

      if (contents && mode && gapValid) {
        verifiable = true;
        try {
          const signedContent = concatRanges(ctx.bytes, [
            [a, b],
            [c, d],
          ]);
          progress.report(msg('progress.signatureCrypto', position), 0.1 + (0.85 * (i + 0.5)) / parsed.length);
          const cms = await analyzeCms(contents, signedContent, mode);
          sig.digestAlgorithm = cms.digestAlgorithm;
          sig.signatureAlgorithm = cms.signatureAlgorithm;
          sig.computedDigest = cms.computedDigest;
          sig.signedDigest = cms.signedDigest;
          sig.signingTime = cms.signingTime?.toISOString() ?? null;
          sig.signedAttributes = cms.signedAttributes;
          sig.unsignedAttributes = cms.unsignedAttributes;
          sig.timestamp = mode === 'document-timestamp' ? { ...cms.timestamp!, certificates: [] } : cms.timestamp;
          sig.hasRevocationInfoArchival = cms.hasRevocationInfoArchival;
          sig.certificates = await Promise.all(cms.certificates.map(describeCertificate));
          sig.signer = cms.signer ? (sig.certificates[0] ?? null) : null;
          if (mode === 'document-timestamp') {
            sig.certificates = cms.timestamp?.certificates ?? sig.certificates;
            sig.signer = sig.certificates[0] ?? null;
          }
          signatureValid = cms.signatureValid;
          signatureError = cms.signatureError;
        } catch (error) {
          sig.error = errorMessage(error);
          signatureValid = false;
          signatureError = sig.error;
        }
      } else if (subFilter === 'adbe.x509.rsa_sha1') {
        sig.error = msg('errors.legacyRsaSha1');
      } else if (!contents) {
        sig.error = msg('errors.noContents');
      }

      sig.signerName ??= displayName(sig.signer);
      sig.checks = runChecks({
        sig,
        fileSize,
        gapIsHexString,
        signatureValid,
        signatureError,
        verifiable,
        dssPresent: dss.present,
      });
      sig.overall = overallStatus(sig.checks);
      signatures.push(sig);
    }

    ctx.report.signatures = { signatures, dss };
  },
};

function cmsMode(subFilter: string | null, isTimestamp: boolean): CmsMode | null {
  if (isTimestamp) return 'document-timestamp';
  switch (subFilter) {
    case 'adbe.pkcs7.detached':
    case 'ETSI.CAdES.detached':
      return 'detached';
    case 'adbe.pkcs7.sha1':
      return 'sha1-encapsulated';
    case null:
      return 'detached';
    default:
      return null;
  }
}

function readByteRange(context: PDFContext, dict: PDFDict): number[] {
  const arr = dictGetArray(context, dict, 'ByteRange');
  return (arr?.asArray() ?? []).map((v) => asNumber(v) ?? 0);
}

function describeField(context: PDFContext, field: PDFDict, pageByRef: Map<string, number>): FieldRef {
  const parts: string[] = [];
  let current: PDFDict | undefined = field;
  for (let depth = 0; current && depth < 32; depth++) {
    const t = asText(dictGet(context, current, 'T'));
    if (t) parts.unshift(t);
    current = dictGetDict(context, current, 'Parent');
  }
  // El widget puede ser el propio campo o su primer hijo.
  const kids = dictGetArray(context, field, 'Kids');
  const widget = kids && kids.size() > 0 ? (dictGetDictFromArray(context, kids) ?? field) : field;
  const p = widget.get(PDFName.of('P'));
  const rect = (dictGetArray(context, widget, 'Rect')?.asArray() ?? []).map((v) => asNumber(v) ?? 0);
  const visible = rect.length === 4 && Math.abs(rect[2] - rect[0]) > 0 && Math.abs(rect[3] - rect[1]) > 0;
  return {
    name: parts.join('.'),
    page: p instanceof PDFRef ? (pageByRef.get(refToString(p)) ?? null) : null,
    visible,
  };
}

function dictGetDictFromArray(context: PDFContext, arr: PDFArray): PDFDict | undefined {
  const first = arr.get(0);
  const value = first instanceof PDFRef ? context.lookup(first) : first;
  return value instanceof PDFDict ? value : undefined;
}

function findFieldDict(context: PDFContext, sigRef: string): PDFDict | undefined {
  for (const [, obj] of context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      const v = obj.get(PDFName.of('V'));
      if (v instanceof PDFRef && refToString(v) === sigRef) return obj;
    }
  }
  return undefined;
}

function readLockedFields(context: PDFContext, field: PDFDict | undefined): Message | null {
  const lock = dictGetDict(context, field, 'Lock');
  if (!lock) return null;
  const action = asName(dictGet(context, lock, 'Action'));
  const fields = (dictGetArray(context, lock, 'Fields')?.asArray() ?? []).map((f) => asText(f) ?? '').filter(Boolean);
  if (action === 'All') return msg('lock.all');
  return msg(action === 'Include' ? 'lock.include' : 'lock.exclude', { fields: fields.join(', ') });
}

function readCertifyingRef(context: PDFContext, catalog: PDFDict): string | null {
  const perms = dictGetDict(context, catalog, 'Perms');
  const docMdp = perms?.get(PDFName.of('DocMDP'));
  return docMdp instanceof PDFRef ? refToString(docMdp) : null;
}

function readCertification(context: PDFContext, dict: PDFDict, isCertifying: boolean): SignatureInfo['certification'] {
  for (const item of dictGetArray(context, dict, 'Reference')?.asArray() ?? []) {
    const ref = item instanceof PDFRef ? context.lookup(item) : item;
    if (!(ref instanceof PDFDict)) continue;
    if (asName(dictGet(context, ref, 'TransformMethod')) !== 'DocMDP') continue;
    const params = dictGetDict(context, ref, 'TransformParams');
    const level = asNumber(dictGet(context, params, 'P')) ?? 2;
    return { level, label: certificationLabel(level) };
  }
  return isCertifying ? { level: 2, label: certificationLabel(2) } : null;
}

function readDss(context: PDFContext, catalog: PDFDict): DssInfo {
  const dss = dictGetDict(context, catalog, 'DSS');
  const size = (key: string) => dictGetArray(context, dss, key)?.size() ?? 0;
  return {
    present: Boolean(dss),
    certificates: size('Certs'),
    ocsps: size('OCSPs'),
    crls: size('CRLs'),
    vriEntries: dictGetDict(context, dss, 'VRI')?.entries().length ?? 0,
  };
}
