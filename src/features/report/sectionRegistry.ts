/**
 * Registro de secciones del informe. Para añadir una sección nueva:
 * 1) cree el componente en ./sections, 2) añádalo aquí. La navegación,
 * los contadores y el enrutado se generan a partir de esta lista.
 */

import {
  Activity,
  BookOpen,
  Bookmark,
  Boxes,
  FileSignature,
  FileText,
  Files,
  Fingerprint,
  GitBranch,
  LayoutDashboard,
  MessageSquare,
  Network,
  Shield,
  TextCursorInput,
  type LucideIcon,
} from 'lucide-react';
import { lazy, type ComponentType } from 'react';
import type { AnalysisReport, ReportSectionId } from '@/core/model/report';
import type { Tone } from '@/ui';
import { AnnotationsSection } from './sections/AnnotationsSection';
import { DiagnosticsSection } from './sections/DiagnosticsSection';
import { FileSection } from './sections/FileSection';
import { FormsSection } from './sections/FormsSection';
import { MetadataSection } from './sections/MetadataSection';
import { NavigationSection } from './sections/NavigationSection';
import { ObjectsSection } from './sections/ObjectsSection';
import { OverviewSection } from './sections/OverviewSection';
import { PagesSection } from './sections/PagesSection';
import { ResourcesSection } from './sections/ResourcesSection';
import { SecuritySection } from './sections/SecuritySection';
import { SignaturesSection } from './sections/SignaturesSection';
import { StructureSection } from './sections/StructureSection';

/** Grupo de la navegación; su texto está en `report:nav.groups`. */
export type SectionGroup = 'general' | 'security' | 'content' | 'advanced';

// El visor carga pdf.js en el hilo principal: se descarga solo al abrirlo.
const ViewerSection = lazy(() => import('@/features/viewer/ViewerSection').then((m) => ({ default: m.ViewerSection })));

/** El texto de cada sección está en `report:nav.sections.<id>`. */
export interface SectionDefinition {
  id: ReportSectionId;
  group: SectionGroup;
  icon: LucideIcon;
  component: ComponentType;
  /** Indicador opcional en la navegación (contador o estado). */
  badge?: (report: AnalysisReport) => { text: string; tone: Tone } | null;
}

const count = (n: number | undefined | null, tone: Tone = 'neutral') => (n ? { text: String(n), tone } : null);

export const SECTIONS: SectionDefinition[] = [
  {
    id: 'overview',
    group: 'general',
    icon: LayoutDashboard,
    component: OverviewSection,
    badge: (r) => {
      const high = r.findings.filter((f) => f.severity === 'high').length;
      const medium = r.findings.filter((f) => f.severity === 'medium').length;
      return high ? { text: String(high), tone: 'danger' } : medium ? { text: String(medium), tone: 'warning' } : null;
    },
  },
  { id: 'viewer', group: 'general', icon: BookOpen, component: ViewerSection },
  { id: 'file', group: 'general', icon: Fingerprint, component: FileSection },
  {
    id: 'structure',
    group: 'general',
    icon: GitBranch,
    component: StructureSection,
    badge: (r) => (r.structure && r.structure.revisions.length > 1 ? { text: String(r.structure.revisions.length), tone: 'info' } : null),
  },
  { id: 'metadata', group: 'general', icon: FileText, component: MetadataSection },
  {
    id: 'signatures',
    group: 'security',
    icon: FileSignature,
    component: SignaturesSection,
    badge: (r) => {
      const sigs = r.signatures?.signatures ?? [];
      if (!sigs.length) return null;
      const tone: Tone = sigs.some((s) => s.overall === 'fail') ? 'danger' : sigs.some((s) => s.overall === 'warn') ? 'warning' : 'success';
      return { text: String(sigs.length), tone };
    },
  },
  {
    id: 'security',
    group: 'security',
    icon: Shield,
    component: SecuritySection,
    badge: (r) => count(r.security?.scripts.length, 'danger'),
  },
  { id: 'pages', group: 'content', icon: Files, component: PagesSection, badge: (r) => count(r.pages?.length) },
  {
    id: 'annotations',
    group: 'content',
    icon: MessageSquare,
    component: AnnotationsSection,
    badge: (r) => count(r.annotations?.length),
  },
  { id: 'forms', group: 'content', icon: TextCursorInput, component: FormsSection, badge: (r) => count(r.forms?.fieldCount) },
  {
    id: 'resources',
    group: 'content',
    icon: Boxes,
    component: ResourcesSection,
    badge: (r) => count((r.resources?.fonts.length ?? 0) + (r.resources?.images.length ?? 0)),
  },
  {
    id: 'navigation',
    group: 'content',
    icon: Bookmark,
    component: NavigationSection,
    badge: (r) => count(r.navigation?.attachments.length, 'warning'),
  },
  { id: 'objects', group: 'advanced', icon: Network, component: ObjectsSection, badge: (r) => count(r.objects?.count) },
  {
    id: 'diagnostics',
    group: 'advanced',
    icon: Activity,
    component: DiagnosticsSection,
    badge: (r) => count(r.steps.filter((s) => s.status === 'error').length, 'danger'),
  },
];
