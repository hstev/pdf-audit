/** Textos del visor del documento. */
const viewer = {
  title: 'Vista del documento',
  description: 'Representación visual de las páginas tal como las muestra un lector PDF, con texto seleccionable.',
  loading: 'Preparando el documento para visualizarlo…',
  loadingProgress: 'Preparando el documento para visualizarlo… {{percent}} %',
  error: 'No se pudo mostrar el documento',
  passwordMissing: 'El documento está cifrado y no se proporcionó la contraseña durante el análisis.',
  toolbar: 'Controles del visor',
  previous: 'Página anterior',
  next: 'Página siguiente',
  pageNumber: 'Número de página',
  ofPages: 'de {{total}}',
  zoomOut: 'Reducir',
  zoomIn: 'Ampliar',
  zoom: 'Zoom',
  fitWidth: 'Ajustar al ancho',
  fitPage: 'Página completa',
  rotate: 'Girar 90°',
  annotations: 'Resaltar anotaciones',
  pages: 'Páginas del documento',
  page: 'Página {{page}}',
  rendering: 'Renderizando la página {{page}}…',
  renderError: 'No se pudo renderizar la página {{page}}.',
  annotationAt: '{{type}} · página {{page}}',
};

export default viewer;
