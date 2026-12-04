import { TriangleAlert } from 'lucide-react';
import i18next from 'i18next';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EmptyState } from './EmptyState';

interface Props {
  children: ReactNode;
  /** Al cambiar, se descarta el error (p. ej. al cambiar de sección). */
  resetKey?: unknown;
}

/** Aísla fallos de renderizado: una sección con error no tumba toda la aplicación. */
export class ErrorBoundary extends Component<Props, { error: Error | null; key: unknown }> {
  state = { error: null as Error | null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: { error: Error | null; key: unknown }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[pdf-audit] Error de interfaz', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <EmptyState icon={<TriangleAlert />} title={i18next.t('ui.sectionError')}>
          {this.state.error.message}
        </EmptyState>
      );
    }
    return this.props.children;
  }
}
