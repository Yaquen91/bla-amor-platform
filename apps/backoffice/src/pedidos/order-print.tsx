import { useEffect, useRef } from 'react';
import './order-print.css';

export interface PrintLine {
  product: string;
  size: string;
  color: string;
  pattern?: { name: string; image?: string };
  quantity: number;
  unitPrice: number;
}

interface Props {
  id: number;
  documentType: 'order' | 'shipping';
  date: string;
  payment: string;
  orderStatus: string;
  shipping: string;
  lines: PrintLine[];
  close: () => void;
  tiktokCustomer?: string;
}

const pesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

function groupBy<T, K>(items: T[], keyOf: (item: T) => K) {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const existing = groups.get(key);
    if (existing) existing.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export function OrderPrint({
  id,
  documentType,
  date,
  payment,
  orderStatus,
  shipping,
  lines,
  close,
  tiktokCustomer,
}: Props) {
  const sheet = useRef<HTMLElement>(null);
  const shippingSheet = documentType === 'shipping';
  const title = shippingSheet ? 'Ficha de envío' : 'Ficha del pedido';

  useEffect(() => {
    let active = true;
    const images = Array.from(sheet.current?.querySelectorAll('img') ?? []);
    void Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (active) window.print();
    });
    return () => {
      active = false;
    };
  }, []);

  const products = groupBy(lines, ({ product }) => product);
  const subtotal = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPrice,
    0,
  );
  return (
    <div className="order-print">
      <div className="print-actions">
        <button type="button" onClick={close}>
          {tiktokCustomer
            ? 'Volver a Resumen POS & TikTok'
            : 'Volver a Pedidos'}
        </button>
        <button type="button" onClick={() => window.print()}>
          Imprimir en A4
        </button>
      </div>
      <article className="print-sheet" ref={sheet}>
        <header>
          <strong>
            -Bla <span>+</span>Amor
          </strong>
          <h1>
            {title} #{id}
          </h1>
          <p>
            {date} · {tiktokCustomer ? 'TikTok Live' : 'Datos de prueba'}
          </p>
          <p>
            <strong>{orderStatus}</strong>
          </p>
        </header>
        <section>
          <h2>
            {shippingSheet ? 'Datos de entrega' : 'Información del pedido'}
          </h2>
          <dl>
            <div>
              <dt>Destinatario</dt>
              <dd>{tiktokCustomer ?? 'Persona de prueba'}</dd>
            </div>
            {!tiktokCustomer && (
              <div>
                <dt>Correo</dt>
                <dd>cliente@example.test</dd>
              </div>
            )}
            <div>
              <dt>{shippingSheet ? 'Referencia' : 'Método de pago'}</dt>
              <dd>{shippingSheet ? `#${id}` : payment}</dd>
            </div>
            <div>
              <dt>Método de envío</dt>
              <dd>{shipping}</dd>
            </div>
            {!tiktokCustomer &&
              shipping !== 'El cliente retira en el local' && (
                <div>
                  <dt>Dirección</dt>
                  <dd>Calle de ejemplo 100 · Ciudad de prueba</dd>
                </div>
              )}
          </dl>
        </section>
        {!shippingSheet && (
          <section>
            <h2>Detalles del pedido</h2>
            {Array.from(products, ([product, variants]) => {
              const sizes = [...new Set(variants.map(({ size }) => size))];
              const showPattern = variants.some(({ pattern }) => pattern);
              const rows = groupBy(variants, (line) =>
                JSON.stringify([line.pattern?.name, line.color]),
              );
              const prices = groupBy(variants, ({ unitPrice }) => unitPrice);
              return (
                <section className="print-product" key={product}>
                  <h3>{product}</h3>
                  <table>
                    <thead>
                      <tr>
                        {showPattern && <th scope="col">Estampado</th>}
                        <th scope="col">Color</th>
                        {sizes.map((size) => (
                          <th scope="col" key={size}>
                            {size}
                          </th>
                        ))}
                        <th scope="col">Unidades</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from(rows, ([key, row]) => (
                        <tr key={key}>
                          {showPattern && (
                            <td>
                              {row[0]?.pattern?.image && (
                                <img src={row[0].pattern.image} alt="" />
                              )}
                              {row[0]?.pattern?.name ?? '—'}
                            </td>
                          )}
                          <th scope="row">{row[0]?.color}</th>
                          {sizes.map((size) => (
                            <td key={size}>
                              {row.reduce(
                                (sum, variant) =>
                                  sum +
                                  (variant.size === size
                                    ? variant.quantity
                                    : 0),
                                0,
                              ) || '—'}
                            </td>
                          ))}
                          <td>
                            {row.reduce(
                              (sum, variant) => sum + variant.quantity,
                              0,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="print-product-total">
                    <span>
                      {Array.from(
                        prices,
                        ([price, entries]) =>
                          `${entries.reduce((sum, line) => sum + line.quantity, 0)} × ${pesos.format(price)}`,
                      ).join(' + ')}
                    </span>
                    <strong>
                      Subtotal{' '}
                      {pesos.format(
                        variants.reduce(
                          (sum, line) => sum + line.quantity * line.unitPrice,
                          0,
                        ),
                      )}
                    </strong>
                  </div>
                </section>
              );
            })}
            <p className="print-grand-total">Total {pesos.format(subtotal)}</p>
          </section>
        )}
      </article>
    </div>
  );
}
