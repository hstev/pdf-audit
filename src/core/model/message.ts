/**
 * Mensajes traducibles.
 *
 * El motor no genera frases en un idioma concreto: cada texto para personas
 * es un `Message` (clave del catálogo `engine` + parámetros) que la interfaz
 * traduce al idioma activo. Así el informe se puede ver o exportar en otro
 * idioma sin repetir el análisis, y el JSON exportado es neutro.
 */

import type { KeyPath } from '@/i18n/catalog';
import type engineCatalog from '@/i18n/locales/es/engine';

export type MessageKey = KeyPath<typeof engineCatalog>;

/** Un parámetro puede ser un valor simple, otro mensaje o una lista de mensajes. */
export type MessageParam = string | number | Message | readonly Message[];

export interface Message {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, MessageParam>>;
}

export function msg(key: MessageKey, params?: Record<string, MessageParam>): Message {
  return params ? { key, params } : { key };
}

/** Texto literal (nombres, valores del documento…) que no se traduce. */
export const raw = (value: string): Message => msg('raw', { value });

/** Error cuyo mensaje es traducible. */
export class MessageError extends Error {
  readonly detail: Message;

  constructor(detail: Message, options?: ErrorOptions) {
    super(detail.key, options);
    this.name = 'MessageError';
    this.detail = detail;
  }
}

/** Convierte cualquier error en un mensaje mostrable. */
export function errorMessage(error: unknown): Message {
  if (error instanceof MessageError) return error.detail;
  return msg('errors.raw', { message: error instanceof Error ? error.message : String(error) });
}

export function isMessage(value: unknown): value is Message {
  if (typeof value !== 'object' || value === null || typeof (value as Message).key !== 'string') return false;
  // Un mensaje solo tiene `key` y, opcionalmente, `params`: así no se confunde con otros objetos con `key`.
  return Object.keys(value).every((k) => k === 'key' || k === 'params');
}
