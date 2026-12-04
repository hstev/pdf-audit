/** Nombres legibles de identificadores de objeto (OID) usados en firmas. */

import { msg, raw, type Message } from '../model/message';

export const DIGEST_ALGORITHMS: Record<string, string> = {
  '1.2.840.113549.2.5': 'MD5',
  '1.3.14.3.2.26': 'SHA-1',
  '2.16.840.1.101.3.4.2.4': 'SHA-224',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
  '2.16.840.1.101.3.4.2.8': 'SHA3-256',
  '2.16.840.1.101.3.4.2.9': 'SHA3-384',
  '2.16.840.1.101.3.4.2.10': 'SHA3-512',
};

export const SIGNATURE_ALGORITHMS: Record<string, string> = {
  '1.2.840.113549.1.1.1': 'RSA',
  '1.2.840.113549.1.1.4': 'MD5withRSA',
  '1.2.840.113549.1.1.5': 'SHA1withRSA',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS',
  '1.2.840.113549.1.1.11': 'SHA256withRSA',
  '1.2.840.113549.1.1.12': 'SHA384withRSA',
  '1.2.840.113549.1.1.13': 'SHA512withRSA',
  '1.2.840.113549.1.1.14': 'SHA224withRSA',
  '1.2.840.10045.2.1': 'EC',
  '1.2.840.10045.4.1': 'SHA1withECDSA',
  '1.2.840.10045.4.3.1': 'SHA224withECDSA',
  '1.2.840.10045.4.3.2': 'SHA256withECDSA',
  '1.2.840.10045.4.3.3': 'SHA384withECDSA',
  '1.2.840.10045.4.3.4': 'SHA512withECDSA',
  '1.2.840.10040.4.1': 'DSA',
  '1.2.840.10040.4.3': 'SHA1withDSA',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
};

/** Hash implícito en algunos algoritmos de firma (cuando se usan como digest). */
export const SIGNATURE_IMPLIED_DIGEST: Record<string, string> = {
  '1.2.840.113549.1.1.4': 'MD5',
  '1.2.840.113549.1.1.5': 'SHA-1',
  '1.2.840.113549.1.1.11': 'SHA-256',
  '1.2.840.113549.1.1.12': 'SHA-384',
  '1.2.840.113549.1.1.13': 'SHA-512',
  '1.2.840.113549.1.1.14': 'SHA-224',
};

export const EC_CURVES: Record<string, { name: string; bits: number }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256', bits: 256 },
  '1.3.132.0.34': { name: 'P-384', bits: 384 },
  '1.3.132.0.35': { name: 'P-521', bits: 521 },
  '1.3.132.0.10': { name: 'secp256k1', bits: 256 },
  '1.3.36.3.3.2.8.1.1.7': { name: 'brainpoolP256r1', bits: 256 },
  '1.3.36.3.3.2.8.1.1.11': { name: 'brainpoolP384r1', bits: 384 },
  '1.3.36.3.3.2.8.1.1.13': { name: 'brainpoolP512r1', bits: 512 },
};

export const NAME_ATTRIBUTES: Record<string, { short: string; label: Message }> = {
  '2.5.4.3': { short: 'CN', label: msg('x509.attributes.CN') },
  '2.5.4.4': { short: 'SN', label: msg('x509.attributes.SN') },
  '2.5.4.5': { short: 'SERIALNUMBER', label: msg('x509.attributes.SERIALNUMBER') },
  '2.5.4.6': { short: 'C', label: msg('x509.attributes.C') },
  '2.5.4.7': { short: 'L', label: msg('x509.attributes.L') },
  '2.5.4.8': { short: 'ST', label: msg('x509.attributes.ST') },
  '2.5.4.9': { short: 'STREET', label: msg('x509.attributes.STREET') },
  '2.5.4.10': { short: 'O', label: msg('x509.attributes.O') },
  '2.5.4.11': { short: 'OU', label: msg('x509.attributes.OU') },
  '2.5.4.12': { short: 'T', label: msg('x509.attributes.T') },
  '2.5.4.13': { short: 'DESCRIPTION', label: msg('x509.attributes.DESCRIPTION') },
  '2.5.4.42': { short: 'GN', label: msg('x509.attributes.GN') },
  '2.5.4.97': { short: 'organizationIdentifier', label: msg('x509.attributes.organizationIdentifier') },
  '1.2.840.113549.1.9.1': { short: 'E', label: msg('x509.attributes.E') },
  '0.9.2342.19200300.100.1.25': { short: 'DC', label: msg('x509.attributes.DC') },
  '0.9.2342.19200300.100.1.1': { short: 'UID', label: msg('x509.attributes.UID') },
};

export const EXTENSIONS: Record<string, Message> = {
  '2.5.29.14': msg('x509.extensions.subjectKeyIdentifier'),
  '2.5.29.15': msg('x509.extensions.keyUsage'),
  '2.5.29.17': msg('x509.extensions.subjectAltName'),
  '2.5.29.18': msg('x509.extensions.issuerAltName'),
  '2.5.29.19': msg('x509.extensions.basicConstraints'),
  '2.5.29.31': msg('x509.extensions.crlDistributionPoints'),
  '2.5.29.32': msg('x509.extensions.certificatePolicies'),
  '2.5.29.35': msg('x509.extensions.authorityKeyIdentifier'),
  '2.5.29.37': msg('x509.extensions.extKeyUsage'),
  '1.3.6.1.5.5.7.1.1': msg('x509.extensions.authorityInfoAccess'),
  '1.3.6.1.5.5.7.1.3': msg('x509.extensions.qcStatements'),
  '1.3.6.1.5.5.7.48.1.5': msg('x509.extensions.ocspNoCheck'),
  '1.2.840.113583.1.1.9.1': msg('x509.extensions.adobeTimestamp'),
  '1.2.840.113583.1.1.9.2': msg('x509.extensions.adobeArchiveRevInfo'),
};

export const EXTENDED_KEY_USAGES: Record<string, Message> = {
  '1.3.6.1.5.5.7.3.1': msg('x509.extendedKeyUsages.serverAuth'),
  '1.3.6.1.5.5.7.3.2': msg('x509.extendedKeyUsages.clientAuth'),
  '1.3.6.1.5.5.7.3.3': msg('x509.extendedKeyUsages.codeSigning'),
  '1.3.6.1.5.5.7.3.4': msg('x509.extendedKeyUsages.emailProtection'),
  '1.3.6.1.5.5.7.3.8': msg('x509.extendedKeyUsages.timeStamping'),
  '1.3.6.1.5.5.7.3.9': msg('x509.extendedKeyUsages.ocspSigning'),
  '1.3.6.1.4.1.311.10.3.12': msg('x509.extendedKeyUsages.microsoftDocumentSigning'),
  '1.2.840.113583.1.1.5': msg('x509.extendedKeyUsages.adobePdfSigning'),
  '1.3.6.1.5.5.7.3.36': msg('x509.extendedKeyUsages.documentSigning'),
  '2.5.29.37.0': msg('x509.extendedKeyUsages.any'),
};

/** Bits de keyUsage en orden (RFC 5280 §4.2.1.3). */
export const KEY_USAGE_BITS = [
  'digitalSignature',
  'nonRepudiation',
  'keyEncipherment',
  'dataEncipherment',
  'keyAgreement',
  'keyCertSign',
  'cRLSign',
  'encipherOnly',
  'decipherOnly',
] as const;

export const CMS_ATTRIBUTES: Record<string, Message> = {
  '1.2.840.113549.1.9.3': msg('cms.attributes.contentType'),
  '1.2.840.113549.1.9.4': msg('cms.attributes.messageDigest'),
  '1.2.840.113549.1.9.5': msg('cms.attributes.signingTime'),
  '1.2.840.113549.1.9.6': msg('cms.attributes.counterSignature'),
  '1.2.840.113549.1.9.52': msg('cms.attributes.cmsAlgorithmProtection'),
  '1.2.840.113549.1.9.16.2.12': msg('cms.attributes.signingCertificate'),
  '1.2.840.113549.1.9.16.2.47': msg('cms.attributes.signingCertificateV2'),
  '1.2.840.113549.1.9.16.2.14': msg('cms.attributes.timestampToken'),
  '1.2.840.113549.1.9.16.2.15': msg('cms.attributes.signaturePolicy'),
  '1.2.840.113549.1.9.16.2.16': msg('cms.attributes.commitmentType'),
  '1.2.840.113549.1.9.16.2.17': msg('cms.attributes.signerLocation'),
  '1.2.840.113549.1.9.16.2.20': msg('cms.attributes.contentTimestamp'),
  '1.2.840.113549.1.9.16.2.21': msg('cms.attributes.certificateRefs'),
  '1.2.840.113549.1.9.16.2.22': msg('cms.attributes.revocationRefs'),
  '1.2.840.113549.1.9.16.2.23': msg('cms.attributes.certValues'),
  '1.2.840.113549.1.9.16.2.24': msg('cms.attributes.revocationValues'),
  '1.2.840.113583.1.1.8': msg('cms.attributes.adobeRevocation'),
  '0.4.0.1733.2.1': msg('cms.attributes.etsiSignerAttr'),
  '1.2.840.113549.1.7.1': msg('cms.attributes.data'),
  '1.2.840.113549.1.9.16.1.4': msg('cms.attributes.tstInfo'),
};

export const OID = {
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  contentType: '1.2.840.113549.1.9.3',
  timestampToken: '1.2.840.113549.1.9.16.2.14',
  revocationInfoArchival: '1.2.840.113583.1.1.8',
  signingCertificate: '1.2.840.113549.1.9.16.2.12',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  keyUsage: '2.5.29.15',
  basicConstraints: '2.5.29.19',
  extKeyUsage: '2.5.29.37',
  subjectAltName: '2.5.29.17',
  crlDistributionPoints: '2.5.29.31',
  authorityInfoAccess: '1.3.6.1.5.5.7.1.1',
  certificatePolicies: '2.5.29.32',
  subjectKeyIdentifier: '2.5.29.14',
  authorityKeyIdentifier: '2.5.29.35',
  rsaEncryption: '1.2.840.113549.1.1.1',
  ecPublicKey: '1.2.840.10045.2.1',
} as const;

export function oidName(oid: string, ...tables: Record<string, string>[]): string {
  for (const table of tables) if (table[oid]) return table[oid];
  return oid;
}

/** Nombre traducible de un OID; si no se conoce, el propio OID. */
export function oidMessage(oid: string, table: Record<string, Message>): Message {
  return table[oid] ?? raw(oid);
}
