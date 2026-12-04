import i18next from 'i18next';

/** Nombre legible de un subtipo de anotación (ISO 32000-2 tabla 171); el original si no es estándar. */
export function annotationLabel(subtype: string): string {
  const key = `report:annotations.subtypes.${subtype}`;
  return i18next.exists(key) ? (i18next.t as unknown as (k: string) => string)(key) : subtype;
}
