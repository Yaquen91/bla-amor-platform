import { useEffect, useRef } from 'react';
import { groupLines } from '../compartido/group-lines';
import type { WebOrder } from '../reportes/storefront-performance';

function matrixLine(line: WebOrder['lines'][number]) {
  const parts = line.variant.split(' / ');
  if (line.size || line.color)
    return {
      ...line,
      size: line.size ?? '—',
      color: line.color ?? '—',
      pattern: line.pattern ?? '',
    };
  if (parts.length === 2 || parts.length === 3) {
    const [size, patternOrColor, color] = parts;
    return {
      ...line,
      size: size || '—',
      color: color ?? patternOrColor ?? '—',
      pattern: color == null ? '' : (patternOrColor ?? ''),
    };
  }
  return { ...line, size: '—', color: line.variant || 'General', pattern: '' };
}

const units = (lines: { quantity: number }[]) =>
  lines.reduce((total, line) => total + line.quantity, 0);

export function OrderMatrix({ lines }: { lines: WebOrder['lines'] }) {
  const container = useRef<HTMLDivElement>(null);
  const panels = () =>
    Array.from(
      container.current?.querySelectorAll<HTMLDetailsElement>('details') ?? [],
    );
  useEffect(() => {
    let closed: HTMLDetailsElement[] | undefined;
    function expandForPrint() {
      if (closed) return;
      closed = panels().filter((panel) => !panel.open);
      closed.forEach((panel) => {
        panel.open = true;
      });
    }
    function restoreAfterPrint() {
      closed?.forEach((panel) => {
        panel.open = false;
      });
      closed = undefined;
    }
    window.addEventListener('beforeprint', expandForPrint);
    window.addEventListener('afterprint', restoreAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', expandForPrint);
      window.removeEventListener('afterprint', restoreAfterPrint);
    };
  }, []);

  if (!lines.length) return <p>El pedido no tiene variantes registradas.</p>;
  const products = groupLines(
    lines.map(matrixLine),
    (line) => line.productId ?? line.product,
  );
  return (
    <div className="web-order-matrices" ref={container}>
      <div className="web-order-matrix-tools">
        <h3>Productos</h3>
        {products.size > 1 && (
          <div>
            <button
              type="button"
              onClick={() =>
                panels().forEach((panel) => {
                  panel.open = true;
                })
              }
            >
              Expandir todos
            </button>
            <button
              type="button"
              onClick={() =>
                panels().forEach((panel) => {
                  panel.open = false;
                })
              }
            >
              Contraer todos
            </button>
          </div>
        )}
      </div>
      {[...products].map(([id, entries]) => (
        <details
          key={id}
          className="web-order-matrix"
          open={products.size === 1}
        >
          <summary>
            <h4>{entries[0]?.product}</h4>
            <span>{units(entries)} unidades</span>
          </summary>
          {[...groupLines(entries, (line) => line.pattern)].map(
            ([pattern, variants]) => {
              const sizes = [...new Set(variants.map((line) => line.size))];
              const colors = groupLines(variants, (line) => line.color);
              return (
                <div key={pattern} className="web-order-pattern">
                  {pattern && <h5>{pattern}</h5>}
                  {Array.from(
                    { length: Math.ceil(sizes.length / 5) },
                    (_, index) => {
                      const columns = sizes.slice(index * 5, index * 5 + 5);
                      return (
                        <div
                          key={columns[0]}
                          className="web-order-matrix-scroll"
                          role="region"
                          tabIndex={0}
                          aria-label={[entries[0]?.product, pattern, ...columns]
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          <table>
                            <thead>
                              <tr>
                                <th scope="col">Color</th>
                                {columns.map((size) => (
                                  <th scope="col" key={size}>
                                    {size}
                                  </th>
                                ))}
                                <th scope="col">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...colors].map(([color, row]) => {
                                const visible = row.filter((line) =>
                                  columns.includes(line.size),
                                );
                                if (!visible.length) return null;
                                return (
                                  <tr key={color}>
                                    <th scope="row">{color}</th>
                                    {columns.map((size) => (
                                      <td key={size}>
                                        {units(
                                          visible.filter(
                                            (line) => line.size === size,
                                          ),
                                        ) || '—'}
                                      </td>
                                    ))}
                                    <td>
                                      <strong>{units(visible)}</strong>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot>
                              <tr>
                                <th scope="row">Total</th>
                                {columns.map((size) => (
                                  <td key={size}>
                                    {units(
                                      variants.filter(
                                        (line) => line.size === size,
                                      ),
                                    )}
                                  </td>
                                ))}
                                <td>
                                  {units(
                                    variants.filter((line) =>
                                      columns.includes(line.size),
                                    ),
                                  )}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      );
                    },
                  )}
                </div>
              );
            },
          )}
        </details>
      ))}
    </div>
  );
}
