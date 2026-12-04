import type { ReportSectionId } from '@/core/model/report';

/**
 * Enrutado del informe en el hash de la URL: `#/seccion?param=valor`.
 * Permite enlazar a una sección (y, en el visor, a una página) y usar «atrás».
 */

export interface RouteOptions {
  /** Página a mostrar en el visor (1..n). */
  page?: number;
}

export function parseHash(
  hash: string,
  isSection: (id: string) => id is ReportSectionId,
): { section: ReportSectionId; options: RouteOptions } {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const page = Number(params.get('page'));
  return {
    section: isSection(path) ? path : ('overview' as ReportSectionId),
    options: Number.isInteger(page) && page > 0 ? { page } : {},
  };
}

export function buildHash(section: ReportSectionId, options: RouteOptions = {}): string {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  const query = params.toString();
  return `#/${section}${query ? `?${query}` : ''}`;
}
