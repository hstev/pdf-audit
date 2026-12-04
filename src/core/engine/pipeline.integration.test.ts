import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANALYSIS_STEPS } from '../analyzers';
import type { AnalysisReport } from '../model/report';
import { createReport, type AnalysisContext } from './context';
import { runPipeline } from './pipeline';

const FIXTURES = join(import.meta.dirname, '../../../tests/fixtures');

async function analyze(name: string, password: string | null = null): Promise<AnalysisReport> {
  const bytes = new Uint8Array(readFileSync(join(FIXTURES, name)));
  const file = { name, size: bytes.length, type: 'application/pdf', lastModified: 0 } as File;
  const ctx: AnalysisContext = {
    bytes,
    report: createReport(file, 'test'),
    requestPassword: async () => password,
    pdfjs: null,
    pdflib: null,
    passwordProtected: false,
  };
  await runPipeline(ANALYSIS_STEPS, ctx, () => {});
  return ctx.report;
}

const failedSteps = (r: AnalysisReport) => r.steps.filter((s) => s.status === 'error').map((s) => `${s.id}: ${s.error}`);

describe('pipeline de análisis (integración)', () => {
  it('analiza un documento completo sin errores', async () => {
    const r = await analyze('01-completo.pdf');
    expect(failedSteps(r)).toEqual([]);
    expect(r.hashes?.map((h) => h.algorithm)).toEqual(['MD5', 'SHA-1', 'SHA-256', 'SHA-512']);
    expect(r.pages).toHaveLength(3);
    expect(r.document?.pageCount).toBe(3);
    expect(r.metadata?.info.Title).toBe('Contrato de servicios de prueba');
    expect(r.metadata?.info.Departamento).toBe('Legal');
    expect(r.annotations?.length).toBeGreaterThanOrEqual(3);
    expect(r.forms?.fields.map((f) => f.fullName)).toEqual(expect.arrayContaining(['nombre', 'acepta']));
    expect(r.navigation?.outline.length).toBe(3);
    expect(r.navigation?.outline[1].children).toHaveLength(2);
    expect(r.navigation?.attachments[0].filename).toBe('datos.csv');
    expect(r.security?.scripts[0].code).toContain("app.alert('Documento de prueba')");
    expect(r.security?.scripts[0].trigger).toEqual({ key: 'triggers.Names' });
    expect(r.resources?.images.length).toBe(1);
    expect(r.pages?.[2].likelyScanned).toBe(true);
    expect(r.findings.some((f) => f.id === 'javascript')).toBe(true);
    expect(r.objects?.count).toBeGreaterThan(10);
  });

  it('pide la contraseña y abre un documento cifrado AES-256', async () => {
    const r = await analyze('02-cifrado-clave-1234.pdf', '1234');
    expect(failedSteps(r)).toEqual([]);
    expect(r.security?.encrypted).toBe(true);
    expect(r.security?.passwordProtected).toBe(true);
    expect(r.security?.encryption?.method).toBe('AES-256');
    expect(r.security?.permissions.find((p) => p.key === 'print')?.allowed).toBe(false);
    expect(r.metadata?.info.Title).toBe('Contrato de servicios de prueba');
    // El código JavaScript cifrado se recupera ya descifrado con pdf.js.
    expect(r.security?.scripts.map((s) => s.code)).toEqual([expect.stringContaining("app.alert('Documento de prueba')")]);
  });

  it('omite el contenido si no se da la contraseña', async () => {
    const r = await analyze('02-cifrado-clave-1234.pdf', null);
    expect(r.steps.find((s) => s.id === 'open')?.status).toBe('error');
    expect(r.steps.find((s) => s.id === 'pages')?.status).toBe('skipped');
    expect(r.hashes).not.toBeNull();
    expect(r.structure).not.toBeNull();
  });

  it('detecta cifrado RC4 débil', async () => {
    const r = await analyze('03-cifrado-rc4-sin-clave.pdf');
    expect(r.security?.encryption?.method).toMatch(/RC4/);
    expect(r.findings.find((f) => f.id === 'encryption')?.severity).toBe('medium');
  });

  it('valida una firma PAdES con sello de tiempo', async () => {
    const r = await analyze('04-firmado-con-sello.pdf');
    expect(failedSteps(r)).toEqual([]);
    const [sig] = r.signatures!.signatures;
    const status = Object.fromEntries(sig.checks.map((c) => [c.id, c.status]));
    expect(status).toMatchObject({ byterange: 'pass', coverage: 'pass', digest: 'pass', signature: 'pass', timestamp: 'pass', validity: 'pass' });
    expect(sig.subFilter).toBe('ETSI.CAdES.detached');
    expect(sig.signerName).toBe('Ana Pérez');
    expect(sig.reason).toBe('Aprobación del contrato');
    expect(sig.certificates.length).toBeGreaterThanOrEqual(2);
    expect(sig.timestamp?.tsaName).toContain('TSA de Pruebas');
    expect(sig.visible).toBe(true);
    expect(sig.page).toBe(1);
  });

  it('detecta cambios posteriores a la firma y varias revisiones', async () => {
    const r = await analyze('06-dos-firmas.pdf');
    expect(failedSteps(r)).toEqual([]);
    expect(r.structure!.revisions.length).toBeGreaterThanOrEqual(3);
    const [first, second] = r.signatures!.signatures;
    expect(first.coversWholeFile).toBe(false);
    expect(first.checks.find((c) => c.id === 'coverage')?.status).toBe('warn');
    expect(first.checks.find((c) => c.id === 'digest')?.status).toBe('pass');
    expect(second.coversWholeFile).toBe(true);
    expect(second.signerName).toBe('Carlos Gómez');
    expect(second.timestamp).toBeNull();
  });

  it('reconoce firmas de certificación (DocMDP)', async () => {
    const r = await analyze('07-certificado-docmdp.pdf');
    expect(r.signatures!.signatures[0].certification?.level).toBe(2);
  });

  it('detecta un documento manipulado', async () => {
    const r = await analyze('08-firmado-manipulado.pdf');
    const [sig] = r.signatures!.signatures;
    expect(sig.checks.find((c) => c.id === 'digest')?.status).toBe('fail');
    expect(sig.overall).toBe('fail');
    expect(r.findings[0].severity).toBe('high');
  });
});
