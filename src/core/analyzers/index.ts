/**
 * Registro ordenado de pasos del análisis.
 *
 * El orden importa: los pasos posteriores leen lo que escribieron los
 * anteriores (p. ej. las firmas usan las revisiones de `structure`).
 */

import type { AnalysisStep } from '../engine/step';
import { annotationsStep } from './annotations';
import { findingsStep } from './findings';
import { formsStep } from './forms';
import { hashesStep } from './hashes';
import { metadataStep } from './metadata';
import { navigationStep } from './navigation';
import { objectsStep } from './objects';
import { openDocumentStep } from './openDocument';
import { pagesStep } from './pages';
import { securityStep } from './security';
import { signaturesStep } from './signatures';
import { structureStep } from './structure';

export const ANALYSIS_STEPS: readonly AnalysisStep[] = [
  hashesStep,
  structureStep,
  objectsStep,
  openDocumentStep,
  metadataStep,
  pagesStep,
  annotationsStep,
  formsStep,
  navigationStep,
  securityStep,
  signaturesStep,
  findingsStep,
];
