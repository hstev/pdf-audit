/**
 * Modelo de datos del informe de auditoría.
 *
 * Es el contrato entre el motor de análisis (que corre en un Web Worker) y la
 * interfaz. Todo lo que hay aquí debe ser serializable con structured clone:
 * sin clases, sin funciones, sin referencias circulares.
 *
 * Los textos para personas son `Message` (clave + parámetros), nunca frases:
 * la interfaz los traduce al idioma activo.
 */

import type { Message } from './message';
import type { PdfObjectTable } from './pdfValue';

/* ------------------------------------------------------------------ */
/* Archivo e integridad                                                */
/* ------------------------------------------------------------------ */

export interface FileInfo {
  name: string;
  size: number;
  mimeType: string;
  lastModified: number | null;
}

export type HashAlgorithm = 'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface HashInfo {
  algorithm: HashAlgorithm;
  hex: string;
}

/* ------------------------------------------------------------------ */
/* Estructura de bajo nivel (ISO 32000-2 §7.5)                         */
/* ------------------------------------------------------------------ */

export type XrefKind = 'table' | 'stream' | 'unknown';

export interface TrailerSummary {
  size: number | null;
  root: string | null;
  info: string | null;
  encrypt: string | null;
  prev: number | null;
  xrefStm: number | null;
  id: [string, string] | null;
}

/** Una revisión = un bloque de actualización incremental terminado en %%EOF. */
export interface RevisionInfo {
  index: number;
  /** Offset del primer byte de la revisión (0 para la original). */
  startOffset: number;
  /** Offset del byte siguiente al marcador %%EOF (fin de la revisión). */
  endOffset: number;
  byteLength: number;
  startxref: number | null;
  xrefKind: XrefKind;
  /** Entradas declaradas en la sección xref de esta revisión. */
  xrefEntries: number | null;
  trailer: TrailerSummary | null;
  /** Objetos indirectos definidos en el cuerpo de esta revisión ("n g obj"). */
  definedObjects: string[];
  /** SHA-256 del documento tal como estaba al cerrar esta revisión. */
  sha256: string | null;
  /** Índices de las firmas cuyo ByteRange termina en esta revisión. */
  signatureIndexes: number[];
  /**
   * Fechas del diccionario Info si esta revisión lo redefine (ISO 8601).
   * Son declaradas por el software que escribió el archivo: no están verificadas.
   */
  infoDates: { created: string | null; modified: string | null } | null;
}

export interface KeywordCount {
  keyword: string;
  /** Apariciones en los bytes del archivo (al estilo de pdfid). */
  raw: number;
  /** Apariciones como nombre dentro de los objetos ya descomprimidos. */
  inObjects: number | null;
  description: Message;
  risk: 'none' | 'low' | 'medium' | 'high';
}

export interface StructureInfo {
  headerVersion: string | null;
  headerOffset: number | null;
  /** Versión declarada en /Root /Version (prevalece sobre la cabecera si es mayor). */
  catalogVersion: string | null;
  effectiveVersion: string | null;
  hasBinaryComment: boolean;
  linearized: boolean;
  linearizationDict: Record<string, string> | null;
  revisions: RevisionInfo[];
  /** Bytes que siguen al último %%EOF (posible contenido añadido). */
  trailingBytes: number;
  /** Número de objetos indirectos encontrados en todo el archivo. */
  totalObjectDefinitions: number;
  objectStreams: number;
  xrefStreams: number;
  keywords: KeywordCount[];
}

/* ------------------------------------------------------------------ */
/* Metadatos (§14.3)                                                   */
/* ------------------------------------------------------------------ */

export interface XmpProperty {
  namespace: string;
  prefix: string;
  name: string;
  value: string;
}

export interface MetadataInfo {
  info: Record<string, string>;
  infoDates: { key: string; raw: string; iso: string | null }[];
  xmp: {
    raw: string | null;
    properties: XmpProperty[];
  };
  language: string | null;
  pdfaConformance: string | null;
  pdfuaPart: string | null;
  fingerprints: string[];
}

/* ------------------------------------------------------------------ */
/* Documento y páginas                                                 */
/* ------------------------------------------------------------------ */

export type BoxName = 'MediaBox' | 'CropBox' | 'BleedBox' | 'TrimBox' | 'ArtBox';

export interface PageBox {
  name: BoxName;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageInfo {
  number: number;
  label: string | null;
  objectRef: string | null;
  width: number;
  height: number;
  rotation: number;
  userUnit: number;
  boxes: PageBox[];
  annotationCount: number;
  textCharacters: number;
  fontCount: number;
  imageCount: number;
  hasTransparencyGroup: boolean;
  /** Probablemente escaneada: tiene imágenes y casi no tiene texto. */
  likelyScanned: boolean;
}

export interface DocumentInfo {
  pageCount: number;
  pageLayout: string | null;
  pageMode: string | null;
  isTagged: boolean;
  hasStructTree: boolean;
  isAcroFormPresent: boolean;
  isXfaPresent: boolean;
  isCollection: boolean;
  openAction: Message | null;
  viewerPreferences: Record<string, string>;
}

/* ------------------------------------------------------------------ */
/* Anotaciones (§12.5)                                                 */
/* ------------------------------------------------------------------ */

export interface AnnotationInfo {
  id: string;
  page: number;
  subtype: string;
  rect: [number, number, number, number] | null;
  author: string | null;
  contents: string | null;
  subject: string | null;
  creationDate: string | null;
  modificationDate: string | null;
  color: string | null;
  flags: string[];
  /** Destinos de enlaces y acciones asociadas. */
  actions: Message[];
  /** URI de destino si es un enlace externo. */
  uri: string | null;
  inReplyTo: string | null;
  fieldName: string | null;
  fieldType: string | null;
  hasAppearance: boolean;
}

/* ------------------------------------------------------------------ */
/* Formularios (§12.7)                                                 */
/* ------------------------------------------------------------------ */

export interface FormFieldNode {
  id: string;
  /** Nombre parcial (/T); vacío si el campo no tiene nombre. */
  partialName: string;
  fullName: string;
  /** Código del tipo de campo (/FT) para mostrar. */
  type: Message | null;
  value: string | null;
  defaultValue: string | null;
  flags: string[];
  objectRef: string | null;
  widgets: number;
  pages: number[];
  hasActions: boolean;
  children: FormFieldNode[];
}

export interface FormsInfo {
  type: 'none' | 'acroform' | 'xfa' | 'hybrid';
  needAppearances: boolean;
  signatureFlags: string[];
  fieldCount: number;
  fields: FormFieldNode[];
  calculationOrder: string[];
}

/* ------------------------------------------------------------------ */
/* Recursos                                                            */
/* ------------------------------------------------------------------ */

export interface FontInfo {
  objectRef: string;
  /** /BaseFont; vacío si la fuente no lo declara. */
  baseFont: string;
  subtype: string;
  encoding: string | null;
  embedded: boolean;
  embeddedFormat: string | null;
  subset: boolean;
  toUnicode: boolean;
  pages: number[];
}

export interface ImageInfo {
  objectRef: string;
  width: number;
  height: number;
  bitsPerComponent: number | null;
  colorSpace: string | null;
  filters: string[];
  encodedLength: number;
  isMask: boolean;
  pages: number[];
}

export interface ResourcesInfo {
  fonts: FontInfo[];
  images: ImageInfo[];
}

/* ------------------------------------------------------------------ */
/* Navegación, adjuntos, capas                                         */
/* ------------------------------------------------------------------ */

export interface OutlineNode {
  id: string;
  /** Vacío si el marcador no tiene título. */
  title: string;
  destination: string | null;
  url: string | null;
  bold: boolean;
  italic: boolean;
  children: OutlineNode[];
}

export interface AttachmentInfo {
  filename: string;
  description: string | null;
  size: number;
  mimeType: string | null;
  sha256: string | null;
  source: 'document' | 'annotation';
  page: number | null;
}

export interface LayerInfo {
  id: string;
  /** Vacío si la capa no tiene nombre. */
  name: string;
  visible: boolean;
  intent: string | null;
}

export interface NavigationInfo {
  outline: OutlineNode[];
  attachments: AttachmentInfo[];
  layers: LayerInfo[];
  pageLabels: string[] | null;
  namedDestinations: number;
}

/* ------------------------------------------------------------------ */
/* Seguridad (§7.6)                                                    */
/* ------------------------------------------------------------------ */

export interface PermissionInfo {
  key: string;
  label: Message;
  allowed: boolean;
}

export interface ScriptInfo {
  location: Message;
  trigger: Message;
  /** Código del script; vacío si está cifrado o no se pudo leer. */
  code: string;
  truncated: boolean;
}

export interface ActionInfo {
  type: string;
  location: Message;
  target: string | null;
  /** El destino existe pero está cifrado. */
  targetEncrypted: boolean;
}

export interface SecurityInfo {
  encrypted: boolean;
  passwordProtected: boolean;
  encryption: {
    filter: string | null;
    subFilter: string | null;
    version: number | null;
    revision: number | null;
    keyLength: number | null;
    /** Algoritmo (AES-256, RC4 128 bits, Identity…); null si no se reconoce. */
    method: string | null;
    encryptMetadata: boolean;
    rawP: number | null;
  } | null;
  permissions: PermissionInfo[];
  scripts: ScriptInfo[];
  actions: ActionInfo[];
  externalUris: string[];
}

/* ------------------------------------------------------------------ */
/* Firmas digitales (§12.8)                                            */
/* ------------------------------------------------------------------ */

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'unknown';

export interface CheckResult {
  id: string;
  label: Message;
  status: CheckStatus;
  detail: Message;
}

export interface NameAttribute {
  type: string;
  label: Message;
  value: string;
}

export interface CertificateExtension {
  oid: string;
  name: Message;
  critical: boolean;
  value: Message;
}

export interface CertificateInfo {
  subject: NameAttribute[];
  subjectText: string;
  issuer: NameAttribute[];
  issuerText: string;
  serialNumber: string;
  notBefore: string;
  notAfter: string;
  signatureAlgorithm: string;
  publicKeyAlgorithm: string;
  publicKeySize: number | null;
  selfSigned: boolean;
  isCA: boolean;
  keyUsage: Message[];
  /** Nombres RFC 5280 de los bits de uso de clave (digitalSignature…). */
  keyUsageBits: string[];
  extendedKeyUsage: Message[];
  extensions: CertificateExtension[];
  sha1Fingerprint: string;
  sha256Fingerprint: string;
  pem: string;
}

export interface TimestampInfo {
  genTime: string | null;
  policy: string | null;
  serialNumber: string | null;
  hashAlgorithm: string | null;
  tsaName: string | null;
  imprintValid: boolean | null;
  signatureValid: boolean | null;
  certificates: CertificateInfo[];
}

export interface SignedAttribute {
  oid: string;
  name: Message;
  value: Message;
}

export interface SignatureInfo {
  index: number;
  kind: 'signature' | 'document-timestamp';
  fieldName: string | null;
  objectRef: string | null;
  page: number | null;
  visible: boolean;
  filter: string | null;
  subFilter: string | null;
  signerName: string | null;
  reason: string | null;
  location: string | null;
  contactInfo: string | null;
  claimedSigningTime: string | null;
  signingTime: string | null;
  byteRange: number[];
  coversWholeFile: boolean;
  revisionIndex: number | null;
  /** Bytes añadidos al archivo después del final del ByteRange. */
  bytesAfterSignature: number;
  contentsSize: number;
  digestAlgorithm: string | null;
  signatureAlgorithm: string | null;
  computedDigest: string | null;
  signedDigest: string | null;
  certification: { level: number; label: Message } | null;
  lockedFields: Message | null;
  checks: CheckResult[];
  overall: CheckStatus;
  signer: CertificateInfo | null;
  certificates: CertificateInfo[];
  signedAttributes: SignedAttribute[];
  unsignedAttributes: SignedAttribute[];
  timestamp: TimestampInfo | null;
  hasRevocationInfoArchival: boolean;
  error: Message | null;
}

export interface DssInfo {
  present: boolean;
  certificates: number;
  ocsps: number;
  crls: number;
  vriEntries: number;
}

export interface SignaturesInfo {
  signatures: SignatureInfo[];
  dss: DssInfo;
}

/* ------------------------------------------------------------------ */
/* Hallazgos                                                           */
/* ------------------------------------------------------------------ */

export type Severity = 'info' | 'low' | 'medium' | 'high';

export type ReportSectionId =
  | 'overview'
  | 'viewer'
  | 'file'
  | 'structure'
  | 'metadata'
  | 'pages'
  | 'annotations'
  | 'signatures'
  | 'forms'
  | 'security'
  | 'resources'
  | 'navigation'
  | 'objects'
  | 'diagnostics';

export interface Finding {
  id: string;
  severity: Severity;
  category: Message;
  title: Message;
  detail: Message | null;
  section: ReportSectionId;
}

/* ------------------------------------------------------------------ */
/* Ejecución del análisis                                              */
/* ------------------------------------------------------------------ */

export type StepStatus = 'pending' | 'running' | 'done' | 'skipped' | 'error';

export interface StepRecord {
  id: string;
  label: Message;
  status: StepStatus;
  durationMs: number | null;
  error: Message | null;
}

export interface AnalysisReport {
  generatedAt: string;
  engineVersion: string;
  file: FileInfo;
  hashes: HashInfo[] | null;
  structure: StructureInfo | null;
  metadata: MetadataInfo | null;
  document: DocumentInfo | null;
  pages: PageInfo[] | null;
  annotations: AnnotationInfo[] | null;
  forms: FormsInfo | null;
  resources: ResourcesInfo | null;
  navigation: NavigationInfo | null;
  security: SecurityInfo | null;
  signatures: SignaturesInfo | null;
  objects: PdfObjectTable | null;
  findings: Finding[];
  steps: StepRecord[];
  totalDurationMs: number;
}

/** Claves del informe que produce algún analizador. */
export type ReportSectionKey = Exclude<
  keyof AnalysisReport,
  'generatedAt' | 'engineVersion' | 'file' | 'steps' | 'totalDurationMs'
>;
