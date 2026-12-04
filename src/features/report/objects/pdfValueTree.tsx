import i18next from 'i18next';
import { Braces, Brackets, FileCode, Hash, Link2, Type } from 'lucide-react';
import type { PdfObjectTable, PdfValue } from '@/core/model/pdfValue';
import { formatBytes } from '@/lib/format';
import type { TreeNode } from '@/ui';
import { StreamPreviewPanel } from './StreamPreviewPanel';

/** Texto de una línea para un valor PDF. */
export function valueSummary(value: PdfValue): string {
  switch (value.t) {
    case 'null':
      return 'null';
    case 'bool':
      return String(value.v);
    case 'num':
      return String(value.v);
    case 'name':
      return `/${value.v}`;
    case 'str':
      return value.hex ? `<${value.v}>${value.truncated ? '…' : ''}` : `(${value.v}${value.truncated ? '…' : ''})`;
    case 'ref':
      return `${value.ref} R`;
    case 'array':
      return i18next.t('report:objects.value.elements', { count: value.items.length });
    case 'dict':
      return i18next.t('report:objects.value.keys', { count: value.entries.length });
    case 'stream':
      return `stream · ${formatBytes(value.encodedLength)}`;
    case 'unknown':
      return value.v;
    case 'more':
      return i18next.t('report:objects.value.more', { count: value.count });
  }
}

const ICONS = {
  dict: <Braces />,
  stream: <FileCode />,
  array: <Brackets />,
  ref: <Link2 />,
  num: <Hash />,
  str: <Type />,
};

/** Construye el nodo de árbol de un valor; las referencias se resuelven al expandir. */
export function valueNode(id: string, key: string, value: PdfValue, table: PdfObjectTable): TreeNode {
  const label = (
    <span>
      <code>{key}</code>{' '}
      {value.t !== 'dict' && value.t !== 'array' && value.t !== 'stream' && (
        <span className="mono" style={{ color: value.t === 'ref' ? 'var(--accent)' : undefined }}>
          {valueSummary(value)}
        </span>
      )}
    </span>
  );
  const icon = ICONS[value.t as keyof typeof ICONS];

  if (value.t === 'ref') {
    const target = table.objects[value.ref];
    return {
      id,
      icon,
      label,
      meta: target ? target.kind : i18next.t('report:objects.value.notFound'),
      loadChildren: target ? () => childrenOf(id, target.value, table, value.ref) : undefined,
    };
  }
  if (value.t === 'dict' || value.t === 'array' || value.t === 'stream') {
    return { id, icon, label, meta: valueSummary(value), loadChildren: () => childrenOf(id, value, table, null) };
  }
  return { id, icon, label };
}

/** Hijos de un valor compuesto. `streamRef` permite previsualizar el flujo. */
export function childrenOf(id: string, value: PdfValue, table: PdfObjectTable, streamRef: string | null): TreeNode[] {
  if (value.t === 'dict' || value.t === 'stream') {
    const nodes = value.entries.map(([k, v], i) => valueNode(`${id}/${i}`, `/${k}`, v, table));
    if (value.t === 'stream' && streamRef) {
      nodes.push({ id: `${id}/stream`, icon: <FileCode />, label: <StreamPreviewPanel streamRef={streamRef} /> });
    }
    return nodes;
  }
  if (value.t === 'array') return value.items.map((v, i) => valueNode(`${id}/${i}`, `[${i}]`, v, table));
  return [];
}
