import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseStructure, readInfoDates } from './structureParser';

const FIXTURES = join(import.meta.dirname, '../../../tests/fixtures');
const structure = (name: string) => parseStructure(new Uint8Array(readFileSync(join(FIXTURES, name))));

describe('fechas de las revisiones', () => {
  it('lee /CreationDate y /ModDate con escapes octales', () => {
    const text = '7 0 obj\n<< /CreationDate (D\\07220240102030405Z) /ModDate (D:20240201120000+01\'00\') >>\nendobj';
    expect(readInfoDates(text, '7 0')).toEqual({ created: '2024-01-02T03:04:05.000Z', modified: '2024-02-01T11:00:00.000Z' });
  });

  it('devuelve null si la revisión no redefine el Info', () => {
    expect(readInfoDates('8 0 obj\n<< /Type /Catalog >>\nendobj', '7 0')).toBeNull();
  });

  it('asigna la fecha de modificación de cada actualización incremental', () => {
    const [original, update] = structure('04-firmado-con-sello.pdf').revisions;
    expect(original.infoDates?.created).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(update.infoDates?.modified).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('no lee fechas cifradas', () => {
    expect(structure('02-cifrado-clave-1234.pdf').revisions[0].infoDates).toBeNull();
  });
});
