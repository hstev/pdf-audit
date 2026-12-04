/** Textos generales de la aplicación: cabecera, carga, progreso y componentes. */
const common = {
  app: {
    name: 'PDF Audit',
    tagline: 'Auditoría de documentos PDF',
    skipToContent: 'Saltar al contenido',
    exportJson: 'Exportar JSON',
    newAnalysis: 'Nuevo análisis',
    themeToLight: 'Cambiar a tema claro',
    themeToDark: 'Cambiar a tema oscuro',
    language: 'Idioma',
    errorTitle: 'No se pudo analizar el documento',
    analyzeAnother: 'Analizar otro archivo',
    exportSuffix: 'auditoria',
    repository: 'Código fuente en GitHub',
  },

  languages: {
    es: 'Español',
    en: 'English',
  },

  upload: {
    title: 'Auditoría de documentos PDF',
    lead: 'Inspeccione la estructura interna, las versiones, las firmas digitales y los riesgos de un PDF según la norma ISO 32000.',
    dropHere: 'Arrastre un PDF aquí',
    dropRelease: 'Suelte el archivo para analizarlo',
    browsePrefix: 'o',
    browse: 'seleccione un archivo',
    browseSuffix: 'de su equipo',
    notPdf: '«{{name}}» no parece un PDF. Seleccione un archivo con extensión .pdf.',
    privacy: 'El archivo se procesa íntegramente en su navegador. No se envía a ningún servidor.',
    capabilities: {
      signatures: {
        title: 'Firmas digitales',
        text: 'Integridad, certificados, sellos de tiempo y certificación DocMDP.',
      },
      revisions: {
        title: 'Revisiones',
        text: 'Actualizaciones incrementales, cambios posteriores a la firma y versiones previas.',
      },
      structure: {
        title: 'Estructura completa',
        text: 'Metadatos, páginas, anotaciones, formularios, recursos y árbol de objetos.',
      },
      risks: {
        title: 'Riesgos',
        text: 'JavaScript, acciones automáticas, adjuntos, cifrado y permisos.',
      },
    },
  },

  processing: {
    cancel: 'Cancelar',
    loadTitle: 'Carga del documento',
    loading: 'Cargando',
    loadedOf: '{{loaded}} de {{total}} leídos en memoria local',
    analysisTitle: 'Análisis del documento',
    analyzing: 'Analizando',
    waitingLoad: 'En espera de la carga…',
    preparing: 'Preparando el análisis…',
    stepProgress: 'Progreso del paso actual',
    steps: 'Pasos del análisis',
    stepsCount: 'Pasos · {{done}} de {{total}}',
  },

  stepStatus: {
    pending: 'Pendiente',
    running: 'En curso',
    done: 'Completado',
    skipped: 'Omitido',
    error: 'Error',
  },

  password: {
    title: 'Documento protegido',
    text: 'Este PDF requiere una contraseña de apertura. La contraseña se usa solo en su navegador para descifrar el documento.',
    label: 'Contraseña',
    wrong: 'Contraseña incorrecta. Inténtelo de nuevo.',
    skip: 'Omitir contenido',
    unlock: 'Desbloquear',
  },

  checkStatus: {
    pass: 'Correcto',
    warn: 'Advertencia',
    fail: 'Fallo',
    unknown: 'No evaluado',
  },

  severity: {
    high: 'Alta',
    medium: 'Media',
    low: 'Baja',
    info: 'Informativo',
  },

  ui: {
    copy: 'Copiar',
    copyWhat: 'Copiar {{what}}',
    copied: 'Copiado',
    copiedToClipboard: 'Copiado al portapapeles',
    search: 'Buscar…',
    searchIn: 'Buscar en {{label}}',
    items_one: '{{count, number}} elemento',
    items_other: '{{count, number}} elementos',
    noItems: 'No hay elementos.',
    details: 'Detalle',
    showDetails: 'Ver detalle',
    previous: 'Anterior',
    next: 'Siguiente',
    pageOf: 'Página {{page}} de {{total}}',
    pagination: 'Paginación de {{label}}',
    sectionError: 'No se pudo mostrar esta sección',
    loading: 'Cargando…',
    standardHelp: 'Consultar {{ref}} (se abre en una pestaña nueva)',
  },

  values: {
    yes: 'Sí',
    no: 'No',
    none: 'Ninguno',
    notEvaluated: 'No evaluado',
    unnamed: '(sin nombre)',
    untitled: '(sin título)',
    direct: '(directo)',
    encrypted: '(cifrado)',
    truncated: '… (truncado)',
  },

  format: {
    paper: {
      A3: 'A3',
      A4: 'A4',
      A5: 'A5',
      letter: 'Carta',
      legal: 'Legal',
      tabloid: 'Tabloide',
    },
    portrait: 'vertical',
    landscape: 'horizontal',
  },
};

export default common;
