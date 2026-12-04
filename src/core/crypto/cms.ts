/**
 * Análisis y verificación de firmas CMS / PKCS#7 (RFC 5652) y sellos de
 * tiempo RFC 3161 tal como se incrustan en /Contents (ISO 32000-2 §12.8).
 */

import * as asn1js from 'asn1js';
import { md5, sha1, sha224, sha256, sha3, sha384, sha512 } from 'hash-wasm';
import * as pkijs from 'pkijs';
import { MessageError, msg, raw, type Message } from '../model/message';
import type { SignedAttribute, TimestampInfo } from '../model/report';
import { toHex } from '../util/bytes';
import { describeCertificate, nameAttributes, nameText, orderChain } from './x509';
import {
  CMS_ATTRIBUTES,
  DIGEST_ALGORITHMS,
  OID,
  SIGNATURE_ALGORITHMS,
  SIGNATURE_IMPLIED_DIGEST,
  oidMessage,
  oidName,
} from './oids';

let engineReady = false;
function ensureEngine() {
  if (engineReady) return;
  pkijs.setEngine('pdf-audit', new pkijs.CryptoEngine({ name: 'pdf-audit', crypto: globalThis.crypto }));
  engineReady = true;
}

export type CmsMode = 'detached' | 'sha1-encapsulated' | 'document-timestamp';

export interface CmsAnalysis {
  digestAlgorithm: string | null;
  signatureAlgorithm: string | null;
  computedDigest: string | null;
  signedDigest: string | null;
  digestMatches: boolean | null;
  signatureValid: boolean | null;
  signatureError: Message | null;
  signer: pkijs.Certificate | null;
  certificates: pkijs.Certificate[];
  signingTime: Date | null;
  signedAttributes: SignedAttribute[];
  unsignedAttributes: SignedAttribute[];
  timestamp: TimestampInfo | null;
  hasRevocationInfoArchival: boolean;
  hasEssSigningCertificate: boolean;
}

/** Calcula un resumen criptográfico con el algoritmo indicado por nombre. */
export async function digest(algorithm: string, data: Uint8Array): Promise<string | null> {
  switch (algorithm) {
    case 'MD5':
      return md5(data);
    case 'SHA-1':
      return sha1(data);
    case 'SHA-224':
      return sha224(data);
    case 'SHA-256':
      return sha256(data);
    case 'SHA-384':
      return sha384(data);
    case 'SHA-512':
      return sha512(data);
    case 'SHA3-256':
      return sha3(data, 256);
    case 'SHA3-384':
      return sha3(data, 384);
    case 'SHA3-512':
      return sha3(data, 512);
    default:
      return null;
  }
}

export function digestName(oid: string): string | null {
  return DIGEST_ALGORITHMS[oid] ?? SIGNATURE_IMPLIED_DIGEST[oid] ?? null;
}

/**
 * /Contents se reserva con relleno de ceros: se recorta al tamaño real del
 * primer elemento DER para que el parser no falle con datos sobrantes.
 */
export function trimDer(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 2 || bytes[0] !== 0x30) return bytes;
  const first = bytes[1];
  if (first < 0x80) return bytes.subarray(0, 2 + first);
  const n = first & 0x7f;
  if (n === 0 || n > 4) return bytes; // longitud indefinida (BER): se deja igual
  let length = 0;
  for (let i = 0; i < n; i++) length = length * 256 + bytes[2 + i];
  return bytes.subarray(0, Math.min(bytes.length, 2 + n + length));
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  return view.slice().buffer as ArrayBuffer;
}

function parseSignedData(der: Uint8Array): pkijs.SignedData {
  const asn1 = asn1js.fromBER(toArrayBuffer(der));
  if (asn1.offset === -1) throw new MessageError(msg('errors.cmsNotAsn1'));
  const contentInfo = new pkijs.ContentInfo({ schema: asn1.result });
  if (contentInfo.contentType !== pkijs.ContentInfo.SIGNED_DATA) {
    throw new MessageError(msg('errors.cmsUnexpectedType', { type: contentInfo.contentType }));
  }
  return new pkijs.SignedData({ schema: contentInfo.content });
}

function certificatesOf(signed: pkijs.SignedData): pkijs.Certificate[] {
  return (signed.certificates ?? []).filter((c): c is pkijs.Certificate => c instanceof pkijs.Certificate);
}

function findSigner(info: pkijs.SignerInfo, certs: pkijs.Certificate[]): pkijs.Certificate | null {
  const sid = info.sid as unknown;
  if (sid instanceof pkijs.IssuerAndSerialNumber) {
    const serial = toHex(sid.serialNumber.valueBlock.valueHexView);
    const issuer = nameText(nameAttributes(sid.issuer));
    return (
      certs.find(
        (c) => toHex(c.serialNumber.valueBlock.valueHexView) === serial && nameText(nameAttributes(c.issuer)) === issuer,
      ) ?? null
    );
  }
  return certs[0] ?? null;
}

function encapsulatedContent(signed: pkijs.SignedData): Uint8Array | null {
  const content = signed.encapContentInfo.eContent;
  if (!content) return null;
  return new Uint8Array(content.getValue());
}

function attributeTime(value: unknown): Date | null {
  if (value instanceof asn1js.UTCTime || value instanceof asn1js.GeneralizedTime) return value.toDate();
  return null;
}

function describeAttribute(attr: pkijs.Attribute): SignedAttribute {
  const value = attr.values[0] as unknown;
  let text: Message;
  if (attr.type === OID.messageDigest && value instanceof asn1js.OctetString) {
    text = raw(toHex(value.valueBlock.valueHexView));
  } else if (attr.type === OID.signingTime) {
    text = raw(attributeTime(value)?.toISOString() ?? '');
  } else if (attr.type === OID.contentType && value instanceof asn1js.ObjectIdentifier) {
    text = oidMessage(value.valueBlock.toString(), CMS_ATTRIBUTES);
  } else if (attr.type === OID.timestampToken) {
    text = msg('cms.timestampToken');
  } else {
    const ber = (value as { toBER?: () => ArrayBuffer })?.toBER?.();
    const hex = ber ? toHex(ber) : '';
    text = hex.length > 96 ? msg('cms.hexTruncated', { hex: hex.slice(0, 96), bytes: hex.length / 2 }) : raw(hex);
  }
  return { oid: attr.type, name: oidMessage(attr.type, CMS_ATTRIBUTES), value: text };
}

/** Analiza un token RFC 3161 y comprueba su huella frente a `imprintData`. */
export async function analyzeTimestampToken(
  token: pkijs.SignedData,
  imprintData: Uint8Array,
): Promise<TimestampInfo> {
  ensureEngine();
  const content = encapsulatedContent(token);
  if (!content) throw new MessageError(msg('errors.tstNoInfo'));
  const tst = pkijs.TSTInfo.fromBER(toArrayBuffer(content));
  const hashAlgorithm = digestName(tst.messageImprint.hashAlgorithm.algorithmId);
  const expected = toHex(tst.messageImprint.hashedMessage.valueBlock.valueHexView);
  const computed = hashAlgorithm ? await digest(hashAlgorithm, imprintData) : null;

  let signatureValid: boolean;
  try {
    // PKI.js exige los datos sellados para comprobar también la huella (messageImprint).
    const verification = await token.verify({
      signer: 0,
      data: toArrayBuffer(imprintData),
      checkChain: false,
      extendedMode: true,
    });
    signatureValid = Boolean(verification.signatureVerified);
  } catch (error) {
    signatureValid = (error as pkijs.SignedDataVerifyError).signatureVerified ?? false;
  }

  const certs = certificatesOf(token);
  const signer = token.signerInfos[0] ? findSigner(token.signerInfos[0], certs) : null;
  return {
    genTime: tst.genTime?.toISOString() ?? null,
    policy: tst.policy ?? null,
    serialNumber: toHex(tst.serialNumber.valueBlock.valueHexView),
    hashAlgorithm,
    tsaName: tst.tsa
      ? tst.tsa.value instanceof pkijs.RelativeDistinguishedNames
        ? nameText(nameAttributes(tst.tsa.value))
        : String(tst.tsa.value)
      : null,
    imprintValid: computed === null ? null : computed === expected,
    signatureValid,
    certificates: await Promise.all(orderChain(signer, certs).map(describeCertificate)),
  };
}

export async function analyzeCms(cmsBytes: Uint8Array, signedContent: Uint8Array, mode: CmsMode): Promise<CmsAnalysis> {
  ensureEngine();
  const signed = parseSignedData(trimDer(cmsBytes));
  const info = signed.signerInfos[0];
  if (!info) throw new MessageError(msg('errors.cmsNoSignerInfo'));
  const certs = certificatesOf(signed);
  const signer = findSigner(info, certs);

  const digestAlgorithm = digestName(info.digestAlgorithm.algorithmId);
  const signatureAlgorithm = oidName(info.signatureAlgorithm.algorithmId, SIGNATURE_ALGORITHMS);
  const signedAttrs = info.signedAttrs?.attributes ?? [];
  const unsignedAttrs = info.unsignedAttrs?.attributes ?? [];

  const result: CmsAnalysis = {
    digestAlgorithm,
    signatureAlgorithm,
    computedDigest: null,
    signedDigest: null,
    digestMatches: null,
    signatureValid: null,
    signatureError: null,
    signer,
    certificates: orderChain(signer, certs),
    signingTime: attributeTime(signedAttrs.find((a) => a.type === OID.signingTime)?.values[0]),
    signedAttributes: signedAttrs.map(describeAttribute),
    unsignedAttributes: unsignedAttrs.map(describeAttribute),
    timestamp: null,
    hasRevocationInfoArchival: signedAttrs.some((a) => a.type === OID.revocationInfoArchival),
    hasEssSigningCertificate: signedAttrs.some(
      (a) => a.type === OID.signingCertificate || a.type === OID.signingCertificateV2,
    ),
  };

  if (mode === 'document-timestamp') {
    // El token completo es el sello: su huella debe coincidir con el ByteRange.
    const ts = await analyzeTimestampToken(signed, signedContent);
    result.timestamp = ts;
    result.digestAlgorithm = ts.hashAlgorithm;
    result.computedDigest = ts.hashAlgorithm ? await digest(ts.hashAlgorithm, signedContent) : null;
    const content = encapsulatedContent(signed);
    if (content) {
      const tst = pkijs.TSTInfo.fromBER(toArrayBuffer(content));
      result.signedDigest = toHex(tst.messageImprint.hashedMessage.valueBlock.valueHexView);
    }
    result.digestMatches = ts.imprintValid;
    result.signatureValid = ts.signatureValid;
    result.signingTime = ts.genTime ? new Date(ts.genTime) : null;
    return result;
  }

  // 1) Integridad: resumen del contenido firmado frente al valor firmado.
  if (digestAlgorithm) {
    if (mode === 'sha1-encapsulated') {
      result.computedDigest = await digest('SHA-1', signedContent);
      const content = encapsulatedContent(signed);
      result.signedDigest = content ? toHex(content) : null;
    } else {
      result.computedDigest = await digest(digestAlgorithm, signedContent);
      const md = signedAttrs.find((a) => a.type === OID.messageDigest)?.values[0];
      result.signedDigest = md instanceof asn1js.OctetString ? toHex(md.valueBlock.valueHexView) : null;
    }
    if (result.computedDigest && result.signedDigest) {
      result.digestMatches = result.computedDigest === result.signedDigest;
    }
  }

  // 2) Firma criptográfica con la clave pública del certificado firmante.
  try {
    const verification = await signed.verify({
      signer: 0,
      data: mode === 'detached' ? toArrayBuffer(signedContent) : undefined,
      checkChain: false,
      extendedMode: true,
    });
    result.signatureValid = Boolean(verification.signatureVerified);
  } catch (error) {
    const verifyError = error as pkijs.SignedDataVerifyError;
    result.signatureValid = verifyError.signatureVerified ?? false;
    result.signatureError = msg('errors.raw', { message: verifyError.message ?? String(error) });
  }
  if (result.digestMatches === false) result.signatureValid = false;

  // 3) Sello de tiempo de la firma (atributo no firmado).
  const tsAttr = unsignedAttrs.find((a) => a.type === OID.timestampToken);
  if (tsAttr) {
    try {
      const token = new pkijs.SignedData({
        schema: new pkijs.ContentInfo({ schema: tsAttr.values[0] }).content,
      });
      result.timestamp = await analyzeTimestampToken(token, new Uint8Array(info.signature.valueBlock.valueHexView));
    } catch (error) {
      result.timestamp = {
        genTime: null,
        policy: null,
        serialNumber: null,
        hashAlgorithm: null,
        tsaName: null,
        imprintValid: false,
        signatureValid: false,
        certificates: [],
      };
      result.signatureError ??= msg('errors.tstUnreadable', { message: (error as Error).message });
    }
  }

  return result;
}
