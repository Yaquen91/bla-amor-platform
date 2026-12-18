'use client';

import { useEffect, useState } from 'react';
import { cover, money } from '../../shop/catalog';
import type { OrderResult, ReceiptLine } from '../../shop/checkout';
import { ShopIcon } from '../../shop/icon';
import { ShopPhoto } from '../../shop/photo';

type Receipt = Omit<OrderResult, 'lines'> & {
  lines?: ReceiptLine[];
  units: number;
  deliveryLabel: string;
};

function groupLines(
  lines: ReceiptLine[],
  keyFor: (line: ReceiptLine) => string,
) {
  const groups = new Map<string, ReceiptLine[]>();
  for (const line of lines) {
    const key = keyFor(line);
    const group = groups.get(key);
    if (group) group.push(line);
    else groups.set(key, [line]);
  }
  return groups;
}

function ProductMatrix({ lines }: { lines: ReceiptLine[] }) {
  const products = groupLines(lines, (line) => line.productId ?? line.product);
  return [...products].map(([key, entries]) => {
    const first = entries[0]!;
    const sizes = [...new Set(entries.map((line) => line.size ?? 'Cantidad'))];
    const rows = groupLines(entries, (line) =>
      line.size
        ? [line.pattern, line.color].filter(Boolean).join(' / ') || 'General'
        : line.variant || 'General',
    );
    return (
      <section key={key} className="receipt-product">
        <header>
          {first.productId && (
            <div className="receipt-photo">
              <ShopPhoto
                src={cover(first.productId)}
                alt=""
                width={52}
                height={68}
              />
            </div>
          )}
          <div>
            <h3>{first.product}</h3>
            <p>
              {entries.reduce((sum, line) => sum + line.quantity, 0)} prendas
            </p>
          </div>
          <strong>
            {money(
              entries.reduce(
                (sum, line) => sum + line.quantity * line.cents,
                0,
              ),
            )}
          </strong>
        </header>
        <div
          className="receipt-matrix"
          tabIndex={0}
          role="region"
          aria-label={'Variantes de ' + first.product}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Estampado / color</th>
                {sizes.map((size) => (
                  <th key={size} scope="col">
                    {size}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].map(([variant, row]) => (
                <tr key={variant}>
                  <th scope="row">{variant}</th>
                  {sizes.map((size) => (
                    <td key={size}>
                      {row.reduce(
                        (sum, line) =>
                          sum +
                          ((line.size ?? 'Cantidad') === size
                            ? line.quantity
                            : 0),
                        0,
                      ) || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  });
}

export function ReceiptDetails({ orderNumber }: { orderNumber?: string }) {
  const [receipt, setReceipt] = useState<Receipt>();
  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem('bla-amor-last-order') ?? 'null',
      ) as Receipt | null;
      setReceipt(
        saved && String(saved.number) === orderNumber ? saved : undefined,
      );
    } catch {
      setReceipt(undefined);
    }
  }, [orderNumber]);

  if (!receipt)
    return (
      <>
        <h1>Confirmación del pedido</h1>
        <p>
          El detalle está disponible en la pestaña donde se realizó el pedido.
        </p>
      </>
    );

  const order = '#' + receipt.number;
  const pickup = receipt.delivery === 'pickup';
  const seller = receipt.payment === 'seller';
  const logistics = receipt.logisticsCents ?? 0;
  const whatsapp =
    'https://wa.me/5491131784525?' +
    new URLSearchParams({
      text: 'Hola, quisiera coordinar mi pedido ' + order + '.',
    });

  return (
    <>
      <header className="receipt-heading">
        <span className="receipt-status">
          {!pickup
            ? 'Pendiente de cotización'
            : seller
              ? 'Pendiente de coordinación'
              : 'Pendiente de transferencia'}
        </span>
        <h1>Recibimos tu pedido {order}</h1>
        <p>
          {receipt.deliveryLabel}
          {pickup ? ' · Emilio Lamarca 553, Flores' : ''} · {receipt.units}{' '}
          prendas
        </p>
      </header>
      <section className="receipt-coordination">
        <h2>
          {pickup
            ? 'Coordiná el pago por WhatsApp'
            : 'Coordiná el envío por WhatsApp'}
        </h2>
        <p>
          {!pickup
            ? 'La tienda confirmará la cobertura y la tarifa de entrega antes del pago.'
            : seller
              ? 'Elegiste acuerdo con el vendedor. El número de pedido irá incluido en el mensaje.'
              : 'Escribinos con el número de pedido para coordinar la transferencia.'}
        </p>
        <a className="shop-button" href={whatsapp}>
          <ShopIcon name="contact" /> Coordinar por WhatsApp
        </a>
      </section>
      <section className="receipt-details">
        <h2>Productos del pedido</h2>
        {receipt.lines?.length ? (
          <ProductMatrix lines={receipt.lines} />
        ) : (
          <p>
            El detalle por variante está disponible para los pedidos nuevos.
          </p>
        )}
        <dl className="receipt-totals">
          <div>
            <dt>Subtotal de prendas</dt>
            <dd>{money(receipt.subtotalCents)}</dd>
          </div>
          {receipt.delivery === 'transport' &&
            receipt.logisticsCents != null && (
              <div>
                <dt>Logística hasta el transporte</dt>
                <dd>{money(logistics)}</dd>
              </div>
            )}
          {!pickup && (
            <div>
              <dt>
                {receipt.delivery === 'transport'
                  ? 'Flete del transportista'
                  : 'Entrega en moto'}
              </dt>
              <dd>Por cotizar</dd>
            </div>
          )}
          <div className="receipt-total">
            <dt>{pickup ? 'Total del pedido' : 'Importe sin flete'}</dt>
            <dd>{money(receipt.subtotalCents + logistics)}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
