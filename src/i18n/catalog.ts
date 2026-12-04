/**
 * Utilidades de tipos para los catálogos de traducción.
 *
 * El español es el idioma de referencia: los demás catálogos se declaran como
 * `Catalog<typeof es>`, de modo que TypeScript señala cualquier clave que
 * falte o sobre en una traducción.
 */

/** Misma forma que `T`, con cualquier texto como valor. */
export type Catalog<T> = { [K in keyof T]: T[K] extends string ? string : Catalog<T[K]> };

type WithoutPlural<K extends string> = K extends `${infer Base}_one`
  ? Base
  : K extends `${infer Base}_other`
    ? Base
    : K;

/** Rutas con punto de todas las hojas de un catálogo, sin sufijos de plural. */
export type KeyPath<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? WithoutPlural<`${Prefix}${K}`> : KeyPath<T[K], `${Prefix}${K}.`>;
}[keyof T & string];
