import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './TreeView.module.css';

export interface TreeNode {
  id: string;
  label: ReactNode;
  /** Información secundaria alineada a la derecha. */
  meta?: ReactNode;
  icon?: ReactNode;
  children?: TreeNode[];
  /** Hijos calculados al expandir (árboles grandes o con referencias). */
  loadChildren?: () => TreeNode[];
}

interface TreeViewProps {
  nodes: TreeNode[];
  label: string;
  /** Niveles expandidos inicialmente. */
  defaultExpandedDepth?: number;
  /** Cambiar esta clave reinicia el estado de expansión. */
  resetKey?: string | number;
}

/**
 * Árbol jerárquico con nodos plegables. Cada nodo con hijos es un botón de
 * divulgación (aria-expanded) para que funcione con teclado y lectores de pantalla.
 */
export function TreeView({ nodes, label, defaultExpandedDepth = 0, resetKey }: TreeViewProps) {
  return (
    <ul className={styles.tree} aria-label={label} key={resetKey}>
      {nodes.map((node) => (
        <TreeItem key={node.id} node={node} depth={0} defaultExpandedDepth={defaultExpandedDepth} />
      ))}
    </ul>
  );
}

function TreeItem({ node, depth, defaultExpandedDepth }: { node: TreeNode; depth: number; defaultExpandedDepth: number }) {
  const [expanded, setExpanded] = useState(depth < defaultExpandedDepth);
  const expandable = Boolean(node.loadChildren) || Boolean(node.children?.length);
  const children = expanded ? (node.children ?? node.loadChildren?.() ?? []) : [];

  const row = (
    <>
      <span className={cx(styles.chevron, expanded && styles.open, !expandable && styles.hiddenChevron)} aria-hidden="true">
        <ChevronRight />
      </span>
      {node.icon && <span className={styles.icon} aria-hidden="true">{node.icon}</span>}
      <span className={styles.label}>{node.label}</span>
      {node.meta && <span className={styles.meta}>{node.meta}</span>}
    </>
  );

  return (
    <li className={styles.item}>
      {expandable ? (
        <button type="button" className={styles.row} aria-expanded={expanded} onClick={() => setExpanded((e) => !e)}>
          {row}
        </button>
      ) : (
        <div className={styles.row}>{row}</div>
      )}
      {expanded && children.length > 0 && (
        <ul className={styles.group}>
          {children.map((child) => (
            <TreeItem key={child.id} node={child} depth={depth + 1} defaultExpandedDepth={defaultExpandedDepth} />
          ))}
        </ul>
      )}
    </li>
  );
}
