import enCommon from './locales/en/common';
import enEngine from './locales/en/engine';
import enReport from './locales/en/report';
import enViewer from './locales/en/viewer';
import esCommon from './locales/es/common';
import esEngine from './locales/es/engine';
import esReport from './locales/es/report';
import esViewer from './locales/es/viewer';

/**
 * Catálogos por idioma y espacio de nombres:
 * - common: cabecera, carga, progreso y componentes compartidos.
 * - report: secciones del informe.
 * - engine: mensajes que produce el motor de análisis.
 * - viewer: visor del documento.
 *
 * Para añadir un idioma: copie `locales/en`, tradúzcalo (TypeScript exige
 * las mismas claves que `locales/es`) y regístrelo aquí.
 */
export const resources = {
  es: { common: esCommon, report: esReport, engine: esEngine, viewer: esViewer },
  en: { common: enCommon, report: enReport, engine: enEngine, viewer: enViewer },
} as const;

export type Language = keyof typeof resources;

export const LANGUAGES = Object.keys(resources) as Language[];
export const DEFAULT_LANGUAGE: Language = 'es';
export const NAMESPACES = ['common', 'report', 'engine', 'viewer'] as const;
