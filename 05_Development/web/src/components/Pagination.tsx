import { useI18n } from '../i18n/context'
import '../css/pagination.css'

/** Rows per page of the lists searched on the back end. */
export const PAGE_SIZE = 10

/** Page numbers to show: all of them up to 7 pages, otherwise first, last and the pages around the current one. */
function pageList(page: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1)
  const pages: (number | 'gap')[] = [1]
  const from = Math.max(2, Math.min(page - 1, count - 4))
  const to = Math.min(count - 1, Math.max(page + 1, 5))
  if (from > 2) pages.push('gap')
  for (let p = from; p <= to; p++) pages.push(p)
  if (to < count - 1) pages.push('gap')
  pages.push(count)
  return pages
}

interface PaginationProps {
  /** Current page, counted from 0 like the API. */
  page: number
  pageCount: number
  total: number
  pageSize: number
  onChange: (page: number) => void
}

/**
 * "Showing 11–20 of 23" plus previous / page numbers / next, for a list paged by the back end.
 * Hidden when everything fits on one page. `onChange` gets the new page counted from 0.
 */
export function Pagination({ page: page0, pageCount, total, pageSize, onChange: onChange0 }: PaginationProps) {
  const { t } = useI18n()
  if (pageCount <= 1) return null
  // Shown from 1.
  const page = page0 + 1
  const onChange = (p: number) => onChange0(p - 1)
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const summary = t('pagination.summary')
    .replace('{from}', String(from))
    .replace('{to}', String(to))
    .replace('{total}', String(total))

  return (
    <nav className="pagination" aria-label={t('pagination.label')}>
      <span className="pagination-summary">{summary}</span>
      <div className="pagination-pages">
        <button type="button" disabled={page === 1} onClick={() => onChange(page - 1)} aria-label={t('pagination.prev')}>
          ‹
        </button>
        {pageList(page, pageCount).map((p, i) =>
          p === 'gap' ? (
            <span key={`gap${i}`} className="pagination-gap">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className={p === page ? 'active' : undefined}
              aria-current={p === page ? 'page' : undefined}
              onClick={() => onChange(p)}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          disabled={page === pageCount}
          onClick={() => onChange(page + 1)}
          aria-label={t('pagination.next')}
        >
          ›
        </button>
      </div>
    </nav>
  )
}
