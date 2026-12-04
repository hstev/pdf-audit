import { ArrowDown, ArrowUp, ChevronRight, Search } from 'lucide-react';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { Button } from './Button';
import styles from './DataTable.module.css';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Valor para ordenar; si falta, la columna no es ordenable. */
  sortValue?: (row: T) => string | number | null;
  align?: 'start' | 'end' | 'center';
  width?: string;
}

interface DataTableProps<T> {
  label: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Texto indexado por el buscador. */
  searchText?: (row: T) => string;
  renderExpanded?: (row: T) => ReactNode;
  pageSize?: number;
  emptyMessage?: string;
  toolbar?: ReactNode;
}

/** Tabla con búsqueda, ordenación, filas desplegables y paginación. */
export function DataTable<T>({
  label,
  rows,
  columns,
  rowKey,
  searchText,
  renderExpanded,
  pageSize = 50,
  emptyMessage,
  toolbar,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let result = q && searchText ? rows.filter((r) => searchText(r).toLowerCase().includes(q)) : rows;
    const column = sort && columns.find((c) => c.key === sort.key);
    if (sort && column?.sortValue) {
      const get = column.sortValue;
      result = [...result].sort((a, b) => {
        const va = get(a);
        const vb = get(b);
        if (va === vb) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return (va < vb ? -1 : 1) * sort.dir;
      });
    }
    return result;
  }, [rows, query, sort, columns, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const colSpan = columns.length + (renderExpanded ? 1 : 0);

  const toggleSort = (key: string) => {
    setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  };
  const toggleRow = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className={styles.wrapper}>
      {(searchText || toolbar) && (
        <div className={styles.toolbar}>
          {searchText && (
            <label className={styles.search}>
              <Search aria-hidden="true" />
              <span className="visually-hidden">{t('ui.searchIn', { label })}</span>
              <input
                type="search"
                placeholder={t('ui.search')}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
              />
            </label>
          )}
          {toolbar}
          <span className={styles.count} role="status">
            {t('ui.items', { count: filtered.length })}
          </span>
        </div>
      )}
      <div className={styles.scroller}>
        <table className={styles.table} aria-label={label}>
          <thead>
            <tr>
              {renderExpanded && (
                <th className={styles.expanderCell}>
                  <span className="visually-hidden">{t('ui.details')}</span>
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{ width: c.width, textAlign: c.align }}
                  aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                >
                  {c.sortValue ? (
                    <button type="button" className={styles.sortButton} onClick={() => toggleSort(c.key)}>
                      {c.header}
                      {sort?.key === c.key && (sort.dir === 1 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />)}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={colSpan} className={styles.empty}>
                  {emptyMessage ?? t('ui.noItems')}
                </td>
              </tr>
            )}
            {visible.map((row) => {
              const id = rowKey(row);
              const isOpen = expanded.has(id);
              return (
                <Fragment key={id}>
                  <tr className={cx(isOpen && styles.openRow)}>
                    {renderExpanded && (
                      <td className={styles.expanderCell}>
                        <button
                          type="button"
                          className={cx(styles.expander, isOpen && styles.expanderOpen)}
                          aria-expanded={isOpen}
                          onClick={() => toggleRow(id)}
                        >
                          <ChevronRight aria-hidden="true" />
                          <span className="visually-hidden">{t('ui.showDetails')}</span>
                        </button>
                      </td>
                    )}
                    {columns.map((c) => (
                      <td key={c.key} style={{ textAlign: c.align }}>
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                  {isOpen && renderExpanded && (
                    <tr className={styles.detailRow}>
                      <td colSpan={colSpan}>{renderExpanded(row)}</td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className={styles.pagination} aria-label={t('ui.pagination', { label })}>
          <Button size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
            {t('ui.previous')}
          </Button>
          <span>{t('ui.pageOf', { page: currentPage + 1, total: pages })}</span>
          <Button size="sm" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>
            {t('ui.next')}
          </Button>
        </nav>
      )}
    </div>
  );
}
