/** Utilidades para trabajar directamente sobre los bytes del archivo. */

const latin1 = new TextDecoder('latin1');

/**
 * Decodifica un rango de bytes a texto 1:1 (un carácter por byte), de modo
 * que los índices del string coinciden con los offsets del archivo.
 */
export function bytesToLatin1(bytes: Uint8Array, start = 0, end = bytes.length): string {
  return latin1.decode(bytes.subarray(start, end));
}

export function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

/** Busca `pattern` en `bytes` a partir de `from`. Devuelve -1 si no está. */
export function indexOfBytes(bytes: Uint8Array, pattern: Uint8Array, from = 0): number {
  const first = pattern[0];
  const last = bytes.length - pattern.length;
  for (let i = Math.max(0, from); i <= last; i++) {
    if (bytes[i] !== first) continue;
    let j = 1;
    while (j < pattern.length && bytes[i + j] === pattern[j]) j++;
    if (j === pattern.length) return i;
  }
  return -1;
}

/** Devuelve todas las posiciones en las que aparece `pattern`. */
export function findAllBytes(bytes: Uint8Array, pattern: Uint8Array): number[] {
  const result: number[] = [];
  let index = indexOfBytes(bytes, pattern, 0);
  while (index !== -1) {
    result.push(index);
    index = indexOfBytes(bytes, pattern, index + pattern.length);
  }
  return result;
}

export function toHex(bytes: Uint8Array | ArrayBuffer): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i++) out += view[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const even = clean.length % 2 === 0 ? clean : `${clean}0`;
  const out = new Uint8Array(even.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(even.substr(i * 2, 2), 16);
  return out;
}

/** Concatena varios fragmentos del archivo (p. ej. los rangos de un ByteRange). */
export function concatRanges(bytes: Uint8Array, ranges: [start: number, length: number][]): Uint8Array {
  const total = ranges.reduce((sum, [, length]) => sum + length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const [start, length] of ranges) {
    out.set(bytes.subarray(start, start + length), offset);
    offset += length;
  }
  return out;
}

/** Heurística: ¿parece texto legible? */
export function looksBinary(bytes: Uint8Array, sample = 2048): boolean {
  const n = Math.min(bytes.length, sample);
  if (n === 0) return false;
  let control = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 9 || (b > 13 && b < 32)) control++;
  }
  return control / n > 0.1;
}
