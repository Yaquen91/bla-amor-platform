import './backoffice-pagination.css';

const formatCount = new Intl.NumberFormat('es-AR');

export function BackofficePagination({
  page,
  pageSize = 25,
  total,
  label,
  singular,
  plural,
  onPage,
  showSingleCount = true,
}: {
  page: number;
  pageSize?: number;
  total: number;
  label: string;
  singular: string;
  plural: string;
  onPage: (page: number) => void;
  showSingleCount?: boolean;
}) {
  if (!total) return null;
  const last = Math.ceil(total / pageSize);
  if (last === 1) {
    return showSingleCount ? (
      <p className="backoffice-pagination-count" role="status">
        {formatCount.format(total)} {total === 1 ? singular : plural}
      </p>
    ) : null;
  }
  const current = Math.min(Math.max(1, page), last);
  const pages = [...new Set([1, current - 1, current, current + 1, last])]
    .filter((number) => number >= 1 && number <= last)
    .sort((left, right) => left - right);

  return (
    <div className="backoffice-pagination">
      <p className="backoffice-pagination-count" role="status">
        {formatCount.format((current - 1) * pageSize + 1)}–
        {formatCount.format(Math.min(current * pageSize, total))} de{' '}
        {formatCount.format(total)} {plural}
      </p>
      <nav aria-label={label}>
        {current > 1 && (
          <button
            type="button"
            aria-label="Página anterior"
            onClick={() => onPage(current - 1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
        )}
        {pages.map((number, index) => (
          <span
            key={number}
            className={
              Math.abs(number - current) > 1
                ? 'backoffice-pagination-edge'
                : undefined
            }
          >
            {number - (pages[index - 1] ?? number) > 1 && (
              <span className="backoffice-pagination-gap" aria-hidden="true">
                …
              </span>
            )}
            <button
              type="button"
              aria-label={'Página ' + number}
              aria-current={number === current ? 'page' : undefined}
              onClick={() => {
                if (number !== current) onPage(number);
              }}
            >
              {formatCount.format(number)}
            </button>
          </span>
        ))}
        {current < last && (
          <button
            type="button"
            aria-label="Página siguiente"
            onClick={() => onPage(current + 1)}
          >
            <span aria-hidden="true">›</span>
          </button>
        )}
      </nav>
    </div>
  );
}
