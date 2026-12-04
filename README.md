<p align="center">
  <img src="docs/banner.svg" alt="PDF Audit: auditoría de documentos PDF en el navegador" width="100%">
</p>

<p align="center">
  <a href="https://hstev.github.io/pdf-audit/"><strong>Abrir la aplicación</strong></a> ·
  <a href="#instalación">Instalación</a> ·
  <a href="#funcionalidades">Funcionalidades</a> ·
  <a href="#arquitectura">Arquitectura</a>
</p>

<p align="center">
  <a href="https://github.com/hstev/pdf-audit/actions/workflows/deploy.yml"><img alt="Despliegue" src="https://github.com/hstev/pdf-audit/actions/workflows/deploy.yml/badge.svg"></a>
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-blue">
  <img alt="Node 24" src="https://img.shields.io/badge/node-24-339933">
</p>

# PDF Audit

Herramienta de código abierto para auditar documentos PDF **íntegramente en el navegador**. El archivo nunca sale del equipo: se lee, se analiza y se muestra en local, sin servidor y sin servicios que requieran registro o token.

![Validación de una firma digital](docs/screenshots/signatures.png)

## Funcionalidades

| Área | Qué muestra |
| --- | --- |
| **Resumen** | Veredicto, cifras clave y hallazgos ordenados por severidad. |
| **Vista del documento** | Visor con texto seleccionable, zoom, ajuste al ancho o a la página, giro y resaltado de anotaciones. Se abre en una página concreta desde Páginas o Anotaciones (`#/viewer?page=N`). |
| **Archivo e integridad** | Tamaño, tipo, identificadores `/ID` y huellas MD5, SHA-1, SHA-256 y SHA-512. |
| **Estructura y revisiones** | Cabecera, tablas y flujos xref, trailers, linealización y línea temporal de actualizaciones incrementales con su fecha (sello de tiempo, firma o diccionario Info, indicando si está verificada). Cada revisión se puede descargar tal como estaba. Recuento de palabras clave de riesgo (como pdfid). |
| **Metadatos** | Diccionario Info, paquete XMP, idioma y conformidad PDF/A y PDF/UA declarada. |
| **Firmas digitales** | ByteRange y cobertura, digest, firma CMS, cadena de certificados X.509, sellos de tiempo RFC 3161, certificación DocMDP, bloqueo de campos y DSS (PAdES LTV). |
| **Seguridad y acciones** | Cifrado (RC4, AES-128, AES-256), permisos, JavaScript con su evento disparador, acciones y enlaces externos. |
| **Contenido** | Páginas y sus cajas, anotaciones, formularios en árbol, fuentes, imágenes, marcadores, adjuntos y capas. |
| **Árbol de objetos** | Recorrido desde el trailer con referencias resolubles y vista previa de flujos decodificados. |
| **Diagnóstico** | Duración y resultado de cada paso del análisis. |

Además:

- **Progreso visible:** porcentaje de carga y mensaje de cada paso del análisis.
- **Documentos cifrados:** pide la contraseña, que solo se usa en memoria.
- **Referencias a las normas:** cada cita (ISO 32000-2, PDF/A, PDF/UA, XMP, PAdES, RFC 5652, 5280, 3161…) tiene un icono **(?)** que abre la fuente.
- **Español e inglés:** el idioma se detecta del navegador y se cambia desde la cabecera.
- **Tema claro y oscuro**, diseño adaptado a móvil y navegación por teclado.
- **Exportación** del informe completo en JSON (independiente del idioma).

![Vista del documento](docs/screenshots/viewer.png)

## Instalación

### Requisitos

- [Node.js](https://nodejs.org/) 24 (indicado en `.nvmrc`; funciona desde la 22).
- npm, incluido con Node.

### Desarrollo local

```bash
git clone https://github.com/hstev/pdf-audit.git
cd pdf-audit
nvm use            # opcional, si usa nvm
npm ci
npm run dev        # http://localhost:5173
```

### Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con recarga en caliente. |
| `npm run build` | Comprobación de tipos y compilación de producción en `dist/`. |
| `npm run preview` | Sirve la compilación para revisarla. |
| `npm test` | Pruebas de integración del motor y de las traducciones. |
| `npm run lint` | ESLint. |

### Publicar

`dist/` es un sitio estático: se puede servir desde cualquier hosting, sin backend. Si se publica en una subruta, indíquela al compilar:

```bash
npm run build -- --base=/mi-ruta/
```

La URL pública se define en `.env` (`VITE_SITE_URL`): se usa en la URL canónica y en la vista previa al compartir el enlace (Open Graph y X/Twitter, con `public/og-image.png`, generada desde `docs/og-image.svg`).

El repositorio incluye el flujo `.github/workflows/deploy.yml`. Con cada push a `main` ejecuta lint, pruebas y compilación con Node 24, y publica en GitHub Pages. Para activarlo, en **Settings → Pages** elija **GitHub Actions** como origen.

## Arquitectura

```
src/
├─ core/            Motor de análisis, sin dependencias de React
│  ├─ model/        Tipos del informe (report.ts), objetos PDF y protocolo de eventos
│  ├─ engine/       Pipeline de pasos, contexto y pruebas de integración
│  ├─ analyzers/    Un archivo por paso (hashes, structure, signatures…)
│  ├─ pdf/          Parser de estructura, utilidades de pdf-lib y cargador de pdf.js
│  ├─ crypto/       CMS/PKCS#7, X.509, sellos de tiempo y comprobaciones de firma
│  ├─ findings/     Reglas de hallazgos (rules.ts)
│  └─ util/
├─ worker/          Web Worker que ejecuta el motor fuera del hilo de la UI
├─ services/        AnalysisClient: envoltorio tipado del worker
├─ features/        Pantallas: upload, analysis (progreso y contraseña), report, viewer
├─ i18n/            i18next: catálogos por idioma (locales/es, locales/en) y useMessage
├─ ui/              Kit de componentes reutilizables (Tabs, TreeView, DataTable…)
├─ lib/             Formato, descargas y tema
└─ styles/          Tokens de diseño (oklch + light-dark()) y estilos globales
```

### Flujo

1. El worker lee el archivo en bloques y emite `load-progress` con el porcentaje.
2. `runPipeline` ejecuta los pasos de `ANALYSIS_STEPS` en orden. Cada paso informa su avance con un mensaje (p. ej. «Verificando firma 2 de 3»). Los eventos se limitan a uno cada 60 ms.
3. Si un paso falla, se marca como error y los pasos que dependen de él (`requires`) se omiten. El resto del análisis continúa.
4. Al terminar, la UI recibe un `AnalysisReport` serializable, que también se puede exportar como JSON.

### Traducciones

- El motor no genera frases. Emite `Message { key, params }` (`core/model/message.ts`) con claves del espacio `engine`, y la UI las traduce con `useMessage()`. Así se puede cambiar de idioma después del análisis y el JSON exportado no depende del idioma.
- Los catálogos son módulos TypeScript en `src/i18n/locales/<idioma>/` (`common`, `report`, `engine`, `viewer`). El español es la referencia: los demás idiomas se tipan como `Catalog<typeof es>`, así que una clave que falte o sobre no compila.
- **Nuevo idioma:** copie `locales/en`, tradúzcalo y regístrelo en `src/i18n/resources.ts`. La prueba `src/i18n/catalogs.test.ts` comprueba que todos los mensajes de los informes de prueba se resuelven en cada idioma.

### Visor

El visor (`features/viewer/`) se descarga solo al abrir la sección. Usa pdf.js en el hilo principal, con su propio worker de parseo. Las páginas se renderizan en `<canvas>` solo cuando se acercan al área visible. Si el documento está cifrado, reutiliza en memoria la contraseña dada durante el análisis. El plugin `build/pdfjsAssets.ts` sirve las CMaps, las fuentes estándar y los decodificadores WASM de pdf.js desde `node_modules`, y en la compilación los copia a `dist/pdfjs/`.

### Cómo extender

- **Nuevo análisis:** cree `src/core/analyzers/miPaso.ts`, que exporte un `AnalysisStep` (`id`, `label` como `msg('steps.miPaso')`, `weight`, `requires?`, `run`). Añádalo a `ANALYSIS_STEPS` en `analyzers/index.ts` y amplíe el modelo en `core/model/report.ts`.
- **Nueva sección:** cree el componente en `features/report/sections/` y regístrelo en `SECTIONS` (`sectionRegistry.ts`) con su grupo, icono y badge opcional. Su nombre va en `report:nav.sections.<id>`. Use `useReport()` para leer el informe.
- **Nuevo hallazgo:** añada una regla a `RULES` en `core/findings/rules.ts`. Cada regla es una función pura del informe a hallazgos.

### Dependencias

Ninguna requiere token ni servicio externo:

- `pdfjs-dist`: interpretación del documento.
- `pdf-lib`: objetos de bajo nivel.
- `pkijs` + `asn1js`: CMS y X.509.
- `hash-wasm`: huellas criptográficas.
- `i18next` + `react-i18next` + `i18next-browser-languagedetector`: traducciones.
- `lucide-react`: iconos.

## Limitaciones de un análisis 100 % frontend

- **Confianza de la cadena:** se verifica la firma criptográfica y la vigencia de los certificados, pero no la pertenencia a una lista de confianza (EUTL/AATL). La raíz se muestra como «no verificada».
- **Revocación (OCSP/CRL):** las consultas en línea requieren un backend o proxy por CORS. Sí se muestran los datos de revocación incrustados en el DSS.
- **PDF/A y PDF/UA:** se informa la conformidad *declarada*, no una validación completa (que requiere veraPDF u otra herramienta similar).

## Fixtures de prueba

`tests/fixtures/` contiene PDFs sintéticos generados con `scripts/make_fixtures.py`: documento completo, cifrado AES-256 (clave `1234`), RC4, firmas con sello de tiempo, dos firmas, DocMDP y un documento manipulado.

Para regenerarlos:

```bash
python3 -m venv .venv && .venv/bin/pip install pyhanko pypdf reportlab pillow cryptography
.venv/bin/python scripts/make_fixtures.py
```

## Licencia

[MIT](LICENSE).
