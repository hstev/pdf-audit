import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Publica los recursos que pdf.js descarga al renderizar (CMaps, fuentes
 * estándar, decodificadores WASM y perfiles ICC) bajo `pdfjs/`, sin copiarlos
 * al repositorio: en desarrollo se sirven desde node_modules y en la
 * compilación se emiten como archivos estáticos.
 */
const FOLDERS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;
const PREFIX = 'pdfjs';
/** El visor no ejecuta el JavaScript del documento: el intérprete QuickJS no hace falta. */
const SKIP = /^quickjs/;

const TYPES: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.js': 'text/javascript',
  '.ttf': 'font/ttf',
};

export function pdfjsAssets(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  let base = '/';

  return {
    name: 'pdfjs-assets',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(`${base}${PREFIX}/`, (req, res, next) => {
        const path = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
        const [folder, ...rest] = path.split('/');
        if (!FOLDERS.includes(folder as (typeof FOLDERS)[number]) || rest.some((p) => p === '..' || p === '')) return next();
        const file = join(root, folder, ...rest);
        try {
          if (!statSync(file).isFile()) return next();
        } catch {
          return next();
        }
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'max-age=3600');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const folder of FOLDERS) {
        for (const name of readdirSync(join(root, folder)).filter((n) => !SKIP.test(n))) {
          this.emitFile({ type: 'asset', fileName: `${PREFIX}/${folder}/${name}`, source: readFileSync(join(root, folder, name)) });
        }
      }
    },
  };
}
