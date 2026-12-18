import { groupLines } from '../compartido/group-lines';
import { money, type WebOrder } from '../reportes/storefront-performance';
import logo from '../ventas/pos-ticket-logo.png';
import { orderEditLabel } from './web-order-edit';

const date = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
});
const dateTime = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
});

export function WebOrderTicket({ order }: { order: WebOrder }) {
  const { details } = order;
  const pickup = order.delivery === 'pickup';
  const customer = [details.firstName, details.lastName]
    .filter(Boolean)
    .join(' ');
  const edits = order.editHistory ?? [];
  const lastEdit = edits.at(-1);
  const fields: [string, string | undefined][] = [
    ['Nombre', customer],
    ['Correo', details.email],
    ['Teléfono', details.phone],
    [
      'Entrega',
      {
        pickup: 'Retiro en local',
        transport: 'Transporte o expreso',
        moto: 'Envío en moto',
      }[order.delivery],
    ],
    [
      'Dirección',
      [details.address, details.apartment].filter(Boolean).join(' · '),
    ],
    ['Provincia', details.province],
    ['Localidad', details.city],
    ['Código postal', details.postalCode],
    ['Transporte', details.transport],
    [
      'Valor declarado',
      details.declaredValue
        ? money.format(Number(details.declaredValue))
        : undefined,
    ],
    [
      'Medio de pago',
      order.payment === 'seller' ? 'Acuerdo con el vendedor' : 'Transferencia',
    ],
    ['Observaciones', details.notes],
  ];

  return (
    <article className="web-print-document web-order-ticket">
      <header>
        <img src={logo} alt="Bla + Amor" width={84} />
        {lastEdit && (
          <p className="web-ticket-edited">
            Pedido editado por {lastEdit.actor}
          </p>
        )}
        <p>
          <strong>ID de pedido:</strong> #{order.number}
        </p>
        <p>
          <strong>Fecha:</strong> {date.format(new Date(order.createdAt))}
        </p>
        {pickup && (
          <>
            <p>
              <strong>Cliente:</strong> {customer}
            </p>
            <p>
              <strong>Teléfono:</strong> {details.phone}
            </p>
            <p>
              <strong>Observaciones:</strong>{' '}
              {details.notes?.trim() || 'Sin observaciones'}
            </p>
          </>
        )}
      </header>
      {!pickup && (
        <section>
          <h2>Detalles de envío</h2>
          <table className="web-ticket-metadata">
            <tbody>
              {fields
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{value}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      )}
      {edits.length > 0 && (
        <section className="web-ticket-changes">
          <h2>Movimientos del pedido</h2>
          {edits.map((entry, index) => (
            <div key={entry.date + index}>
              <p>
                <strong>Editado por:</strong> {entry.actor} ·{' '}
                <strong>Fecha:</strong> {dateTime.format(new Date(entry.date))}
              </p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Dato</th>
                    <th scope="col">Anterior</th>
                    <th scope="col">Actual</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.changes.map((change) => (
                    <tr key={change.field}>
                      <th scope="row">{orderEditLabel(change.field)}</th>
                      <td>{change.before || '—'}</td>
                      <td>{change.after || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}
      <section className="web-ticket-lines">
        <h2>{lastEdit ? 'Resultado final' : 'Detalles del pedido'}</h2>
        <table>
          <thead>
            <tr>
              {[
                'Color / estampado',
                'Precio unit.',
                'Talles × cant.',
                'Unid.',
                'Importe',
              ].map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          {[
            ...groupLines(
              order.lines,
              (line) => line.productId ?? line.product,
            ),
          ].map(([id, lines]) => {
            const variants = lines.map((line) => {
              const legacy = line.variant.split(' / ');
              const hasSize = legacy.length === 2 || legacy.length === 3;
              return {
                ...line,
                size: line.size ?? (hasSize ? legacy[0] : undefined),
                label:
                  [line.pattern, line.color].filter(Boolean).join(' / ') ||
                  (hasSize ? legacy.slice(1).join(' / ') : line.variant) ||
                  '—',
              };
            });
            const quantity = lines.reduce(
              (sum, line) => sum + line.quantity,
              0,
            );
            const completePrices = lines.every((line) => line.cents != null);
            const amount = lines.reduce(
              (sum, line) => sum + (line.cents ?? 0) * line.quantity,
              0,
            );
            const rows = groupLines(variants, (line) =>
              JSON.stringify([line.label, line.cents]),
            );
            return (
              <tbody key={id}>
                <tr className="web-ticket-product-heading">
                  <th colSpan={3} scope="rowgroup">
                    {lines[0]?.product}
                  </th>
                  <td>{quantity}</td>
                  <td>{completePrices ? money.format(amount / 100) : '—'}</td>
                </tr>
                {[...rows].map(([key, entries]) => {
                  const first = entries[0]!;
                  const sizes = [
                    ...groupLines(entries, (line) => line.size ?? '—'),
                  ].map(
                    ([size, items]) =>
                      size +
                      ' × ' +
                      items.reduce((sum, item) => sum + item.quantity, 0),
                  );
                  const units = entries.reduce(
                    (sum, item) => sum + item.quantity,
                    0,
                  );
                  return (
                    <tr key={key}>
                      <th scope="row">{first.label}</th>
                      <td>
                        {first.cents != null
                          ? money.format(first.cents / 100)
                          : '—'}
                      </td>
                      <td>{sizes.join(' · ')}</td>
                      <td>{units}</td>
                      <td>
                        {first.cents != null
                          ? money.format((first.cents * units) / 100)
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
          <tfoot>
            <tr>
              <th colSpan={3} scope="row">
                Total de prendas
              </th>
              <td>
                {order.lines.reduce((sum, line) => sum + line.quantity, 0)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </section>
      <dl className="web-ticket-totals">
        {order.delivery === 'transport' && (order.logisticsCents ?? 0) > 0 && (
          <>
            <div>
              <dt>Subtotal de prendas</dt>
              <dd>{money.format(order.subtotalCents / 100)}</dd>
            </div>
            <div>
              <dt>Servicio hasta el transporte</dt>
              <dd>{money.format((order.logisticsCents ?? 0) / 100)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>{order.delivery === 'pickup' ? 'Total' : 'Total sin flete'}</dt>
          <dd>
            {money.format(
              (order.subtotalCents + (order.logisticsCents ?? 0)) / 100,
            )}
          </dd>
        </div>
      </dl>
    </article>
  );
}
