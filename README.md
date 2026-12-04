# PDF Audit

Herramienta de código abierto para auditar documentos PDF **íntegramente en el navegador**. El archivo nunca sale del equipo: se lee, se analiza y se presenta localmente.

Muestra, organizado según ISO 32000-2:

- **Archivo e integridad:** tamaño, huellas MD5/SHA-1/SHA-256/SHA-512, cabecera y bytes finales.
- **Estructura y revisiones:** tablas y flujos xref, trailer, linealización y actualizaciones incrementales. Cada revisión se puede descargar tal como estaba.
- **Metadatos:** diccionario Info, XMP y conformidad PDF/A y PDF/UA declarada.
- **Firmas digitales:** ByteRange, cobertura, digest, firma CMS, cadena de certificados, sellos de tiempo RFC 3161, DocMDP y DSS.
- **Seguridad:** cifrado, permisos, JavaScript y acciones.
- **Contenido:** páginas, anotaciones, formularios (en árbol), fuentes, imágenes, marcadores, adjuntos y capas.
- **Vista del documento:** visor con texto seleccionable, zoom, ajuste al ancho o a la página, giro y resaltado de anotaciones. Se abre en una página concreta desde Páginas o Anotaciones (`#/viewer?page=N`).
- **Árbol de objetos:** navegable, con vista previa de flujos decodificados.
- **Hallazgos:** clasificados por severidad.

La interfaz está en español e inglés. El idioma se detecta del navegador y se puede cambiar desde la cabecera.

## Requisitos y uso

Requiere Node ≥ 22; el repositorio fija 24 en `.nvmrc`.

```bash
nvm use
npm install
npm run dev        # servidor de desarrollo
npm run build      # typecheck + build de producción (dist/ es estático)
npm test           # pruebas de integración del motor
npm run lint
```

El resultado de `build` es un sitio estático: se puede servir desde cualquier hosting sin backend.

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

MIT.
