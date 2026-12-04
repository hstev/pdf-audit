/** Descripción legible de certificados X.509 (RFC 5280) con PKI.js. */

import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import { msg, raw, type Message } from '../model/message';
import type { CertificateExtension, CertificateInfo, NameAttribute } from '../model/report';
import { toHex } from '../util/bytes';
import {
  EC_CURVES,
  EXTENDED_KEY_USAGES,
  EXTENSIONS,
  KEY_USAGE_BITS,
  NAME_ATTRIBUTES,
  OID,
  SIGNATURE_ALGORITHMS,
  oidMessage,
  oidName,
} from './oids';

export function nameAttributes(name: pkijs.RelativeDistinguishedNames): NameAttribute[] {
  return name.typesAndValues.map((tv) => {
    const known = NAME_ATTRIBUTES[tv.type];
    return {
      type: known?.short ?? tv.type,
      label: known?.label ?? raw(tv.type),
      value: attributeValueText(tv.value),
    };
  });
}

function attributeValueText(value: unknown): string {
  const block = (value as { valueBlock?: { value?: unknown; valueHexView?: Uint8Array } })?.valueBlock;
  if (block && typeof block.value === 'string') return block.value;
  if (block?.valueHexView) return toHex(block.valueHexView);
  return String(value);
}

export function nameText(attributes: NameAttribute[]): string {
  return attributes.map((a) => `${a.type}=${a.value}`).join(', ');
}

/** Nombre más representativo de un certificado (CN, o la organización). */
export function displayName(cert: CertificateInfo | null): string | null {
  if (!cert) return null;
  return (
    cert.subject.find((a) => a.type === 'CN')?.value ??
    cert.subject.find((a) => a.type === 'O')?.value ??
    cert.subjectText
  );
}

export async function describeCertificate(cert: pkijs.Certificate): Promise<CertificateInfo> {
  const der = new Uint8Array(cert.toSchema().toBER(false));
  const [sha1, sha256] = await Promise.all([
    crypto.subtle.digest('SHA-1', der),
    crypto.subtle.digest('SHA-256', der),
  ]);
  const subject = nameAttributes(cert.subject);
  const issuer = nameAttributes(cert.issuer);
  const subjectText = nameText(subject);
  const issuerText = nameText(issuer);
  const extensions = (cert.extensions ?? []).map(describeExtension);

  const basic = cert.extensions?.find((e) => e.extnID === OID.basicConstraints)?.parsedValue as
    | pkijs.BasicConstraints
    | undefined;

  return {
    subject,
    subjectText,
    issuer,
    issuerText,
    serialNumber: toHex(cert.serialNumber.valueBlock.valueHexView),
    notBefore: cert.notBefore.value.toISOString(),
    notAfter: cert.notAfter.value.toISOString(),
    signatureAlgorithm: oidName(cert.signatureAlgorithm.algorithmId, SIGNATURE_ALGORITHMS),
    ...publicKeyInfo(cert),
    selfSigned: subjectText === issuerText,
    isCA: Boolean(basic?.cA),
    keyUsage: keyUsageBits(cert).map((bit) => msg(`x509.keyUsage.${bit}`)),
    keyUsageBits: keyUsageBits(cert),
    extendedKeyUsage: extendedKeyUsage(cert),
    extensions,
    sha1Fingerprint: toHex(sha1),
    sha256Fingerprint: toHex(sha256),
    pem: toPem(der),
  };
}

function publicKeyInfo(cert: pkijs.Certificate): { publicKeyAlgorithm: string; publicKeySize: number | null } {
  const spki = cert.subjectPublicKeyInfo;
  const algorithm = spki.algorithm.algorithmId;
  try {
    if (algorithm === OID.rsaEncryption) {
      const key = spki.parsedKey as pkijs.RSAPublicKey | undefined;
      const modulus = key?.modulus.valueBlock.valueHexView;
      if (modulus) {
        const leadingZero = modulus[0] === 0 ? 1 : 0;
        return { publicKeyAlgorithm: 'RSA', publicKeySize: (modulus.length - leadingZero) * 8 };
      }
    }
    if (algorithm === OID.ecPublicKey) {
      const curveOid = (spki.algorithm.algorithmParams as asn1js.ObjectIdentifier | undefined)?.valueBlock.toString();
      const curve = curveOid ? EC_CURVES[curveOid] : undefined;
      return { publicKeyAlgorithm: `EC ${curve?.name ?? curveOid ?? ''}`.trim(), publicKeySize: curve?.bits ?? null };
    }
  } catch {
    /* clave no interpretable: se informa solo el algoritmo */
  }
  return { publicKeyAlgorithm: oidName(algorithm, SIGNATURE_ALGORITHMS), publicKeySize: null };
}

type KeyUsageBit = (typeof KEY_USAGE_BITS)[number];

function bitsSet(view: Uint8Array): KeyUsageBit[] {
  return KEY_USAGE_BITS.filter((_, i) => (view[i >> 3] ?? 0) & (0x80 >> (i % 8)));
}

function keyUsageBits(cert: pkijs.Certificate): KeyUsageBit[] {
  const ext = cert.extensions?.find((e) => e.extnID === OID.keyUsage);
  const view = (ext?.parsedValue as asn1js.BitString | undefined)?.valueBlock?.valueHexView;
  return view ? bitsSet(view) : [];
}

function extendedKeyUsage(cert: pkijs.Certificate): Message[] {
  const ext = cert.extensions?.find((e) => e.extnID === OID.extKeyUsage);
  const purposes = (ext?.parsedValue as pkijs.ExtKeyUsage | undefined)?.keyPurposes ?? [];
  return purposes.map((oid) => oidMessage(oid, EXTENDED_KEY_USAGES));
}

function describeExtension(ext: pkijs.Extension): CertificateExtension {
  return {
    oid: ext.extnID,
    name: oidMessage(ext.extnID, EXTENSIONS),
    critical: ext.critical,
    value: extensionValue(ext),
  };
}

function generalNameText(name: pkijs.GeneralName): string {
  const value = name.value as unknown;
  if (typeof value === 'string') return value;
  if (value instanceof pkijs.RelativeDistinguishedNames) return nameText(nameAttributes(value));
  if (value && typeof value === 'object' && 'valueBlock' in value) {
    return toHex((value as { valueBlock: { valueHexView: Uint8Array } }).valueBlock.valueHexView);
  }
  return String(value);
}

const ACCESS_METHODS: Record<string, 'x509.accessMethods.ocsp' | 'x509.accessMethods.caIssuers'> = {
  '1.3.6.1.5.5.7.48.1': 'x509.accessMethods.ocsp',
  '1.3.6.1.5.5.7.48.2': 'x509.accessMethods.caIssuers',
};

function extensionValue(ext: pkijs.Extension): Message {
  const parsed = ext.parsedValue as unknown;
  try {
    switch (ext.extnID) {
      case OID.basicConstraints: {
        const bc = parsed as pkijs.BasicConstraints;
        if (!bc.cA) return msg('x509.basicConstraints.endEntity');
        return bc.pathLenConstraint !== undefined
          ? msg('x509.basicConstraints.caPath', { length: String(bc.pathLenConstraint) })
          : msg('x509.basicConstraints.ca');
      }
      case OID.subjectAltName:
        return raw((parsed as pkijs.AltName).altNames.map(generalNameText).join(', '));
      case OID.crlDistributionPoints:
        return raw(
          (parsed as pkijs.CRLDistributionPoints).distributionPoints
            .flatMap((dp) => (Array.isArray(dp.distributionPoint) ? dp.distributionPoint.map(generalNameText) : []))
            .join(', '),
        );
      case OID.authorityInfoAccess: {
        const items = (parsed as pkijs.InfoAccess).accessDescriptions.map((d) => {
          const value = generalNameText(d.accessLocation);
          const key = ACCESS_METHODS[d.accessMethod];
          return key ? msg(key, { value }) : raw(`${d.accessMethod}: ${value}`);
        });
        return msg('raw', { value: items });
      }
      case OID.certificatePolicies:
        return raw((parsed as pkijs.CertificatePolicies).certificatePolicies.map((p) => p.policyIdentifier).join(', '));
      case OID.extKeyUsage:
        return msg('raw', { value: (parsed as pkijs.ExtKeyUsage).keyPurposes.map((oid) => oidMessage(oid, EXTENDED_KEY_USAGES)) });
      case OID.subjectKeyIdentifier:
        return raw(toHex((parsed as asn1js.OctetString).valueBlock.valueHexView));
      case OID.authorityKeyIdentifier: {
        const id = (parsed as pkijs.AuthorityKeyIdentifier).keyIdentifier;
        return raw(id ? toHex(id.valueBlock.valueHexView) : '');
      }
      case OID.keyUsage: {
        const bits = bitsSet((parsed as asn1js.BitString).valueBlock.valueHexView);
        return msg('raw', { value: bits.map((bit) => msg(`x509.keyUsage.${bit}`)) });
      }
    }
  } catch {
    /* se muestra el valor en hexadecimal */
  }
  const hex = toHex(ext.extnValue.valueBlock.valueHexView);
  return raw(hex.length > 160 ? `${hex.slice(0, 160)}…` : hex);
}

function toPem(der: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < der.length; i++) binary += String.fromCharCode(der[i]);
  const base64 = btoa(binary).replace(/(.{64})/g, '$1\n');
  return `-----BEGIN CERTIFICATE-----\n${base64}\n-----END CERTIFICATE-----`;
}

/** Ordena los certificados empezando por el firmante y subiendo por la cadena. */
export function orderChain(signer: pkijs.Certificate | null, certs: pkijs.Certificate[]): pkijs.Certificate[] {
  if (!signer) return certs;
  const remaining = certs.filter((c) => c !== signer);
  const chain = [signer];
  let current = signer;
  for (;;) {
    const issuerText = nameText(nameAttributes(current.issuer));
    const index = remaining.findIndex((c) => nameText(nameAttributes(c.subject)) === issuerText);
    if (index === -1 || issuerText === nameText(nameAttributes(current.subject))) break;
    current = remaining.splice(index, 1)[0];
    chain.push(current);
  }
  return [...chain, ...remaining];
}
