import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import { ANALYSIS_STEPS } from '@/core/analyzers';
import { createReport, type AnalysisContext } from '@/core/engine/context';
import { runPipeline } from '@/core/engine/pipeline';
import { isMessage, type Message } from '@/core/model/message';
import { registerFormatters } from './formatters';
import { LANGUAGES, NAMESPACES, resources } from './resources';
import { translateMessage } from './useMessage';

const FIXTURES = join(import.meta.dirname, '../../tests/fixtures');
const i18n = i18next.createInstance();

beforeAll(async () => {
  await i18n.init({ resources, ns: NAMESPACES, defaultNS: 'common', lng: 'es', fallbackLng: false, interpolation: { escapeValue: false } });
  registerFormatters(i18n);
});

/** Todos los mensajes que contiene un informe (también los anidados en parámetros). */
function collectMessages(value: unknown, out: Message[] = []): Message[] {
  if (Array.isArray(value)) for (const item of value) collectMessages(item, out);
  else if (value && typeof value === 'object') {
    if (isMessage(value)) {
      out.push(value);
      for (const param of Object.values(value.params ?? {})) collectMessages(param, out);
    } else for (const item of Object.values(value)) collectMessages(item, out);
  }
  return out;
}

/** Claves hoja de un catálogo, sin sufijos de plural. */
function keys(catalog: object, prefix = ''): string[] {
  return Object.entries(catalog).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k.replace(/_(one|other)$/, '')}`],
  );
}

describe('catálogos de traducción', () => {
  it('todos los idiomas tienen las mismas claves', () => {
    for (const lng of LANGUAGES) {
      for (const ns of NAMESPACES) expect(keys(resources[lng][ns]).sort(), `${lng}/${ns}`).toEqual(keys(resources.es[ns]).sort());
    }
  });

  it.each(readdirSync(FIXTURES).filter((f) => f.endsWith('.pdf')))('traduce todos los mensajes del informe de %s', async (name) => {
    const bytes = new Uint8Array(readFileSync(join(FIXTURES, name)));
    const file = { name, size: bytes.length, type: 'application/pdf', lastModified: 0 } as File;
    const ctx: AnalysisContext = {
      bytes,
      report: createReport(file, 'test'),
      requestPassword: async () => (name.includes('1234') ? '1234' : null),
      pdfjs: null,
      pdflib: null,
      passwordProtected: false,
    };
    await runPipeline(ANALYSIS_STEPS, ctx, () => {});
    const messages = collectMessages(ctx.report);
    expect(messages.length).toBeGreaterThan(0);

    for (const lng of LANGUAGES) {
      await i18n.changeLanguage(lng);
      for (const message of messages) {
        expect(i18n.exists(message.key, { ns: 'engine', count: message.params?.count as number | undefined }), `${lng}: ${message.key}`).toBe(true);
        const text = translateMessage(i18n, message);
        expect(text, `${lng}: ${message.key}`).not.toMatch(/\{\{|\}\}|\[object Object\]/);
        expect(text.trim(), `${lng}: ${message.key}`).not.toBe('');
      }
    }
  });
});
