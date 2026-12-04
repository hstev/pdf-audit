/**
 * Representación serializable de los objetos PDF (ISO 32000-2 §7.3).
 *
 * Los objetos indirectos se guardan en una tabla plana indexada por su
 * referencia ("12 0"); las referencias dentro de diccionarios o arrays se
 * representan como nodos `ref`. Así el árbol puede expandirse de forma
 * perezosa en la UI sin problemas con referencias circulares.
 */

export type PdfValue =
  | { t: 'null' }
  | { t: 'bool'; v: boolean }
  | { t: 'num'; v: number }
  | { t: 'name'; v: string }
  | { t: 'str'; v: string; hex: boolean; truncated: boolean }
  | { t: 'ref'; ref: string }
  | { t: 'array'; items: PdfValue[] }
  | { t: 'dict'; entries: PdfDictEntry[] }
  | { t: 'stream'; entries: PdfDictEntry[]; encodedLength: number }
  | { t: 'unknown'; v: string }
  /** Elementos omitidos de un array demasiado largo. */
  | { t: 'more'; count: number };

export type PdfDictEntry = [key: string, value: PdfValue];

export interface PdfObjectEntry {
  ref: string;
  /** Valor de /Type o, en su defecto, una clasificación inferida. */
  kind: string;
  value: PdfValue;
}

export interface PdfObjectTable {
  trailer: PdfValue;
  objects: Record<string, PdfObjectEntry>;
  count: number;
  /** Si el documento era demasiado grande, la tabla puede estar truncada. */
  truncated: boolean;
}

export function refKey(objectNumber: number, generation: number): string {
  return `${objectNumber} ${generation}`;
}
