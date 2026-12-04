/**
 * Reglas de validación de una firma. Cada regla devuelve un `CheckResult`
 * independiente para que la UI muestre exactamente qué se comprobó.
 */

import { msg, type Message, type MessageKey } from '../model/message';
import type { CertificateInfo, CheckResult, CheckStatus, SignatureInfo } from '../model/report';

const WEAK_DIGESTS = new Set(['MD5', 'SHA-1']);

export interface CheckInput {
  sig: SignatureInfo;
  fileSize: number;
  gapIsHexString: boolean;
  signatureValid: boolean | null;
  signatureError: Message | null;
  verifiable: boolean;
  dssPresent: boolean;
}

export function runChecks({
  sig,
  fileSize,
  gapIsHexString,
  signatureValid,
  signatureError,
  verifiable,
  dssPresent,
}: CheckInput): CheckResult[] {
  const checks: CheckResult[] = [];
  const [a, b, c, d] = sig.byteRange;
  const isTimestamp = sig.kind === 'document-timestamp';

  // 1. Estructura del ByteRange.
  const brValid = sig.byteRange.length === 4 && a === 0 && b < c && c + d <= fileSize && gapIsHexString;
  checks.push({
    id: 'byterange',
    label: msg('checks.byterange.label'),
    status: brValid ? 'pass' : 'fail',
    detail: brValid ? msg('checks.byterange.pass', { b, c, end: c + d }) : msg('checks.byterange.fail'),
  });

  // 2. Cobertura del documento.
  checks.push({
    id: 'coverage',
    label: msg('checks.coverage.label'),
    status: sig.coversWholeFile ? 'pass' : 'warn',
    detail: sig.coversWholeFile
      ? msg('checks.coverage.pass')
      : msg('checks.coverage.warn', { bytes: sig.bytesAfterSignature }),
  });

  // 3. Integridad (resumen criptográfico).
  const digestKnown = sig.computedDigest !== null && sig.signedDigest !== null;
  const digestOk = digestKnown && sig.computedDigest === sig.signedDigest;
  checks.push({
    id: 'digest',
    label: msg('checks.digest.label'),
    status: !digestKnown ? 'unknown' : digestOk ? 'pass' : 'fail',
    detail: !digestKnown
      ? msg('checks.digest.unknown')
      : digestOk
        ? msg('checks.digest.pass', { algorithm: sig.digestAlgorithm ?? '?' })
        : msg('checks.digest.fail'),
  });

  // 4. Firma criptográfica.
  const signatureState: CheckStatus = !verifiable || signatureValid === null ? 'unknown' : signatureValid ? 'pass' : 'fail';
  const withReason = (plain: MessageKey, reasoned: MessageKey) =>
    signatureError ? msg(reasoned, { reason: signatureError }) : msg(plain);
  checks.push({
    id: 'signature',
    label: msg(isTimestamp ? 'checks.signature.labelTsa' : 'checks.signature.label'),
    status: signatureState,
    detail:
      signatureState === 'pass'
        ? msg('checks.signature.pass', { algorithm: sig.signatureAlgorithm ?? '' })
        : signatureState === 'fail'
          ? withReason('checks.signature.fail', 'checks.signature.failReason')
          : verifiable
            ? withReason('checks.signature.unknown', 'checks.signature.unknownReason')
            : msg('checks.signature.unsupported'),
  });

  // 5. Vigencia del certificado en el momento de firmar.
  if (sig.signer) {
    const when = sig.timestamp?.genTime ?? sig.signingTime ?? sig.claimedSigningTime;
    checks.push(validityCheck(sig.signer, when, Boolean(sig.timestamp?.genTime)));
  }

  // 6. Sello de tiempo.
  if (!isTimestamp) {
    const ts = sig.timestamp;
    const tsOk = Boolean(ts?.imprintValid && ts.signatureValid);
    checks.push({
      id: 'timestamp',
      label: msg('checks.timestamp.label'),
      status: !ts ? 'warn' : tsOk ? 'pass' : 'fail',
      detail: !ts
        ? msg('checks.timestamp.missing')
        : !tsOk
          ? msg('checks.timestamp.fail')
          : ts.tsaName
            ? msg('checks.timestamp.passTsa', { time: ts.genTime ?? '', tsa: ts.tsaName })
            : msg('checks.timestamp.pass', { time: ts.genTime ?? '' }),
    });
  }

  // 7. Uso de clave del certificado.
  if (sig.signer && !isTimestamp) {
    const bits = sig.signer.keyUsageBits;
    const ok = bits.length === 0 || bits.includes('digitalSignature') || bits.includes('nonRepudiation');
    checks.push({
      id: 'keyUsage',
      label: msg('checks.keyUsage.label'),
      status: ok ? 'pass' : 'warn',
      detail: bits.length === 0
        ? msg('checks.keyUsage.unrestricted')
        : msg('checks.keyUsage.allowed', { usages: sig.signer.keyUsage }),
    });
  }

  // 8. Robustez de algoritmos.
  const weak: Message[] = [];
  if (sig.digestAlgorithm && WEAK_DIGESTS.has(sig.digestAlgorithm)) {
    weak.push(msg('checks.algorithms.weakDigest', { algorithm: sig.digestAlgorithm }));
  }
  if (sig.signer?.publicKeyAlgorithm === 'RSA' && (sig.signer.publicKeySize ?? 0) < 2048) {
    weak.push(msg('checks.algorithms.weakRsa', { bits: sig.signer.publicKeySize ?? '?' }));
  }
  const keyText = `${sig.signer?.publicKeyAlgorithm ?? '?'} ${sig.signer?.publicKeySize ?? ''}`.trim();
  checks.push({
    id: 'algorithms',
    label: msg('checks.algorithms.label'),
    status: weak.length ? 'warn' : sig.digestAlgorithm ? 'pass' : 'unknown',
    detail: weak.length
      ? msg('checks.algorithms.weak', { items: weak })
      : msg('checks.algorithms.summary', { digest: sig.digestAlgorithm ?? '?', key: keyText }),
  });

  // 9. Confianza y revocación (requieren infraestructura externa).
  checks.push({
    id: 'trust',
    label: msg('checks.trust.label'),
    status: sig.signer?.selfSigned ? 'warn' : 'unknown',
    detail: msg(sig.signer?.selfSigned ? 'checks.trust.selfSigned' : 'checks.trust.notEvaluated'),
  });
  checks.push({
    id: 'revocation',
    label: msg('checks.revocation.label'),
    status: 'unknown',
    detail: msg(sig.hasRevocationInfoArchival || dssPresent ? 'checks.revocation.embedded' : 'checks.revocation.notEvaluated'),
  });

  return checks;
}

function validityCheck(cert: CertificateInfo, when: string | null, trustedTime: boolean): CheckResult {
  const reference = when ? new Date(when) : new Date();
  const notBefore = new Date(cert.notBefore);
  const notAfter = new Date(cert.notAfter);
  const valid = reference >= notBefore && reference <= notAfter;
  const expiredNow = new Date() > notAfter;
  const source = msg(
    when ? (trustedTime ? 'checks.validity.sourceTimestamp' : 'checks.validity.sourceClaimed') : 'checks.validity.sourceNow',
  );
  const key = valid
    ? expiredNow
      ? 'checks.validity.validExpired'
      : 'checks.validity.valid'
    : expiredNow
      ? 'checks.validity.invalidExpired'
      : 'checks.validity.invalid';
  return {
    id: 'validity',
    label: msg('checks.validity.label'),
    status: valid ? 'pass' : 'fail',
    detail: msg(key, {
      source,
      from: notBefore.toISOString().slice(0, 10),
      to: notAfter.toISOString().slice(0, 10),
    }),
  };
}

/** Estado global: fallo si alguna regla falla; aviso si alguna avisa. */
export function overallStatus(checks: CheckResult[]): CheckStatus {
  const decisive = checks.filter((c) => c.id !== 'trust' && c.id !== 'revocation');
  if (decisive.some((c) => c.status === 'fail')) return 'fail';
  if (decisive.find((c) => c.id === 'signature')?.status === 'unknown') return 'unknown';
  if (checks.some((c) => c.status === 'warn')) return 'warn';
  return 'pass';
}
