import type es from '../es/viewer';
import type { Catalog } from '../../catalog';

const viewer: Catalog<typeof es> = {
  title: 'Document view',
  description: 'Visual rendering of the pages as a PDF reader shows them, with selectable text.',
  loading: 'Preparing the document for viewing…',
  loadingProgress: 'Preparing the document for viewing… {{percent}}%',
  error: 'The document could not be displayed',
  passwordMissing: 'The document is encrypted and no password was provided during the analysis.',
  toolbar: 'Viewer controls',
  previous: 'Previous page',
  next: 'Next page',
  pageNumber: 'Page number',
  ofPages: 'of {{total}}',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  zoom: 'Zoom',
  fitWidth: 'Fit width',
  fitPage: 'Fit page',
  rotate: 'Rotate 90°',
  annotations: 'Highlight annotations',
  pages: 'Document pages',
  page: 'Page {{page}}',
  rendering: 'Rendering page {{page}}…',
  renderError: 'Page {{page}} could not be rendered.',
  annotationAt: '{{type}} · page {{page}}',
};

export default viewer;
