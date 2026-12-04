import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { i18n as I18n } from 'i18next';
import { isMessage, type Message, type MessageParam } from '@/core/model/message';

/**
 * Traduce un `Message` del motor. Los parámetros que son mensajes se traducen
 * de forma recursiva y las listas se unen con `Intl.ListFormat`.
 */
export function translateMessage(i18n: I18n, message: Message | null | undefined): string {
  if (!message) return '';
  const lng = i18n.resolvedLanguage ?? i18n.language;
  const params: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(message.params ?? {})) params[name] = resolveParam(i18n, value, lng);
  // Las claves ya vienen tipadas desde el motor (MessageKey): aquí basta la firma genérica.
  const t = i18n.t as unknown as (key: string, options: Record<string, unknown>) => string;
  return t(message.key, { ns: 'engine', ...params });
}

function resolveParam(i18n: I18n, value: MessageParam, lng: string): string | number {
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (isMessage(value)) return translateMessage(i18n, value);
  const items = (value as readonly Message[]).map((m) => translateMessage(i18n, m));
  return new Intl.ListFormat(lng, { style: 'long', type: 'conjunction' }).format(items);
}

/** Hook: devuelve una función que traduce mensajes al idioma activo. */
export function useMessage() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- se recrea al cambiar el idioma
  return useCallback((message: Message | null | undefined) => translateMessage(i18n, message), [i18n, language]);
}
