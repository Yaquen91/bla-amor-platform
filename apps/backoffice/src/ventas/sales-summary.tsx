import { createPortal } from 'react-dom';
import { SalePayments } from './sale-payments';
import { OrderPrint } from '../pedidos/order-print';
import { BusyLabel, LoadingStatus } from '../compartido/backoffice-feedback';
import { deliveryEvent, deliveryLabels } from './delivery-status';
import { BackofficePagination } from '../compartido/backoffice-pagination';
import { QuantityInput } from '../compartido/quantity-input';
import { BackofficeSelect } from '../compartido/backoffice-select';
import { useEffect, useRef, useState } from 'react';

type Summary = {
  total: number;
  page: number;
  collectedCents: number;
  sales: {
    id: number;
    channel: string;
    station: number;
    seller: string;
    customerName: string;
    status: string;
    needsReview?: boolean;
    deliveryStatus?: string | null;
    totalCents: number;
    createdAt: string;
    payments: { cents: number }[];
  }[];
};
const reviewEvents: Record<string, string> = {
  'mark-for-review': 'Marcado para revisión',
  'mark-reviewed': 'Revisión administrativa completada',
};

const statuses: Record<string, string> = {
  awaiting_transfer: 'Pendiente de pago',
  discrepancy: 'Con diferencia',
  reserved: 'Pendiente de cobro (reserva)',
  controlled: 'Pendiente de cobro',
  paid: 'Pagado',
  collected: 'Pagado',
  cancelled: 'Cancelado',
  issued: 'Emitido',
};
function summaryStatus(sale: Summary['sales'][number]) {
  if (
    ['paid', 'collected', 'cancelled', 'awaiting_transfer'].includes(
      sale.status,
    )
  ) {
    return statuses[sale.status];
  }
  if (
    sale.channel === 'pos' &&
    ['reserved', 'controlled'].includes(sale.status)
  )
    return 'Reserva anterior';
  const paid = sale.payments.reduce((sum, payment) => sum + payment.cents, 0);
  if (
    ['reserved', 'controlled'].includes(sale.status) &&
    paid >= sale.totalCents
  )
    return 'Pagado · Pendiente de confirmación';
  if (['reserved', 'controlled'].includes(sale.status) && !paid)
    return 'Pendiente de cobro';
  const operational = statuses[sale.status] ?? sale.status;
  if (!paid) return operational;
  return (
    operational + (paid >= sale.totalCents ? ' · Pagado' : ' · Pago parcial')
  );
}
const date = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
});
const pesos = new Intl.NumberFormat('es-AR', {
  currency: 'ARS',
  style: 'currency',
});
const money = (cents: number) => pesos.format(cents / 100);

type SaleDetail = Omit<Summary['sales'][number], 'payments'> & {
  payments: {
    id: string;
    method: string;
    cents: number;
    reference?: string | null;
    proofImage?: string | null;
  }[];
  lines: {
    id: string;
    product: string;
    size: string;
    color: string;
    pattern?: string;
    image?: string;
    quantity: number;
    unitCents: number;
  }[];
  revisions: {
    id: string;
    actorName: string;
    action: string;
    reason: string;
    createdAt: string;
    effectiveAt?: string | null;
    changes: { sku: string; product: string; from: number; to: number }[];
  }[];
};

async function readSale<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(
    new URL(
      '/operations/' + path,
      import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
    ),
    {
      credentials: 'include',
      cache: 'no-store',
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      typeof result?.message === 'string'
        ? result.message
        : 'No se pudo completar la operación.',
    );
  return result as T;
}
export function SalesSummary() {
  const [filters, setFilters] = useState('');
  const [channel, setChannel] = useState('');
  const [station, setStation] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [delivery, setDelivery] = useState('');
  const [data, setData] = useState<Summary>();
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<SaleDetail>();
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const detailDialog = useRef<HTMLDialogElement>(null);

  async function changeReview(needsReview: boolean) {
    if (!detail || saving) return;
    const id = detail.id;
    setSaving(true);
    setDetailError('');
    try {
      await readSale('sales/' + id, {
        action: needsReview ? 'mark-for-review' : 'mark-reviewed',
      });
      setData(
        (previous) =>
          previous && {
            ...previous,
            sales: previous.sales.map((sale) =>
              sale.id === id ? { ...sale, needsReview } : sale,
            ),
          },
      );
      await openSale(id, true);
    } catch (cause) {
      setDetailError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo actualizar la revisión.',
      );
    } finally {
      setSaving(false);
    }
  }

  const [printOrder, setPrintOrder] = useState<SaleDetail>();
  const [confirmCancellation, setConfirmCancellation] = useState(false);
  const canCancelPos =
    detail?.channel === 'pos' &&
    !detail.payments.length &&
    ['issued', 'reserved', 'controlled', 'discrepancy'].includes(detail.status);

  async function cancelPos() {
    if (!detail || !canCancelPos || !confirmCancellation || saving) return;
    setSaving(true);
    setDetailError('');
    try {
      await readSale('sales/' + detail.id, { action: 'cancel' });
      setConfirmCancellation(false);
      setNotice('Ticket #' + detail.id + ' cancelado. Stock disponible.');
      setRevision((previous) => previous + 1);
      await openSale(detail.id, true);
    } catch (cause) {
      setDetailError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const needsReview =
    detail?.revisions
      .filter((entry) => Object.hasOwn(reviewEvents, entry.action))
      .at(-1)?.action === 'mark-for-review';

  async function openSale(id: number, refresh = false) {
    if (!refresh) {
      setDetail(undefined);
      setConfirmCancellation(false);
    }
    setDetailError('');
    if (detailDialog.current && !detailDialog.current.open)
      detailDialog.current.showModal();
    try {
      setDetail(await readSale<SaleDetail>('summary/' + id));
    } catch (cause) {
      setDetailError(
        cause instanceof TypeError
          ? 'No se pudo conectar para actualizar el detalle. Podés reintentar sin volver a guardar.'
          : (cause as Error).message,
      );
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(filters);
    query.set('page', String(page));
    const url = new URL(
      '/operations/summary?' + query,
      import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
    );
    void fetch(url, {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(
            response.status === 400 && typeof body?.message === 'string'
              ? body.message
              : 'No se pudo cargar el resumen.',
          );
        }
        const result = (await response.json()) as Summary;
        if (!controller.signal.aborted) {
          setData(result);
          setError('');
        }
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof TypeError
              ? 'No se pudo conectar para actualizar el resumen.'
              : cause.message,
          );
      });
    return () => controller.abort();
  }, [filters, page, revision]);
  function search(next: string, nextPage: number) {
    if (next === filters && nextPage === page) return;
    setData(undefined);
    setError('');
    setFilters(next);
    setPage(nextPage);
  }
  if (printOrder) {
    return createPortal(
      <OrderPrint
        documentType="order"
        id={printOrder.id}
        date={date.format(new Date(printOrder.createdAt))}
        payment="Transferencia"
        orderStatus={
          deliveryLabels[printOrder.deliveryStatus ?? ''] ??
          summaryStatus(printOrder) ??
          'Pagado'
        }
        shipping="A coordinar"
        tiktokCustomer={printOrder.customerName}
        lines={printOrder.lines.map((line) => ({
          product: line.product,
          size: line.size,
          color: line.color,
          quantity: line.quantity,
          unitPrice: line.unitCents / 100,
          pattern: line.pattern
            ? { name: line.pattern, image: line.image }
            : undefined,
        }))}
        close={() => setPrintOrder(undefined)}
      />,
      document.body,
    );
  }
  return (
    <section className="orders-table backoffice-stack sales-summary">
      <form
        className="backoffice-stack"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new URLSearchParams();
          for (const [key, value] of new FormData(event.currentTarget))
            if (typeof value === 'string' && value.trim())
              values.set(key, value.trim());
          search(values.toString(), 1);
        }}
      >
        <div className="sales-summary-filters">
          <label>
            Ticket
            <input name="ticket" placeholder="N.º de ticket" />
          </label>
          <label>
            Desde
            <input name="from" type="date" />
          </label>
          <label>
            Hasta
            <input name="to" type="date" />
          </label>
          <BackofficeSelect
            name="channel"
            label="Canal"
            value={channel}
            onChange={setChannel}
            options={[
              { value: '', label: 'Todos' },
              { value: 'pos', label: 'Punto de venta' },
              { value: 'tiktok', label: 'TikTok Live' },
            ]}
          />
          <BackofficeSelect
            name="station"
            label="Puesto"
            value={station}
            onChange={setStation}
            options={[
              { value: '', label: 'Todos' },
              ...[1, 2, 3, 4].map((number) => ({
                value: String(number),
                label: 'POS ' + number,
              })),
            ]}
          />
          <label>
            Vendedora
            <input name="seller" />
          </label>
          <BackofficeSelect
            name="status"
            label="Estado"
            value={status}
            onChange={setStatus}
            options={[
              { value: '', label: 'Todos' },
              ...Object.entries(statuses).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
          <BackofficeSelect
            name="delivery"
            label="Entrega"
            value={delivery}
            onChange={setDelivery}
            options={[
              { value: '', label: 'Todos' },
              ...Object.entries(deliveryLabels).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </div>
        <div className="sales-control-pages">
          <button type="submit" className="shipping-primary">
            Filtrar
          </button>
          <button
            type="reset"
            onClick={() => {
              setChannel('');
              setStation('');
              setStatus('');
              setDelivery('');
              search('', 1);
            }}
          >
            Limpiar
          </button>
        </div>
      </form>
      {error && (
        <div className="sales-cart-actions">
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => setRevision((previous) => previous + 1)}
          >
            Recargar resumen
          </button>
        </div>
      )}
      {!data && error ? null : !data ? (
        <LoadingStatus>Cargando ventas…</LoadingStatus>
      ) : (
        <>
          <p>
            <strong>{data.total}</strong>{' '}
            {data.total === 1 ? 'ticket' : 'tickets'} · Cobros registrados{' '}
            <strong>{money(data.collectedCents)}</strong>
          </p>
          {!data.total ? (
            <p>No hay ventas para estos filtros.</p>
          ) : (
            <>
              <div className="orders-table-scroll">
                <table className="backoffice-table">
                  <thead>
                    <tr>
                      {[
                        'Ticket',
                        'Fecha y hora',
                        'Canal',
                        'Puesto',
                        'Vendedora',
                        'Cliente',
                        'Estado',
                        'Entrega',
                        'Total',
                        'Cobro registrado',
                      ].map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sales.map((sale) => (
                      <tr
                        key={sale.id}
                        className={
                          sale.status === 'discrepancy' || sale.needsReview
                            ? 'sales-summary-needs-review'
                            : undefined
                        }
                      >
                        <th scope="row">
                          <button
                            type="button"
                            onClick={() => void openSale(sale.id)}
                          >
                            #{sale.id}
                          </button>
                        </th>
                        <td>{date.format(new Date(sale.createdAt))}</td>
                        <td>
                          {sale.channel === 'tiktok'
                            ? 'TikTok Live'
                            : 'Punto de venta'}
                        </td>
                        <td>POS {sale.station}</td>
                        <td>{sale.seller}</td>
                        <td>{sale.customerName}</td>
                        <td className="sales-summary-status">
                          {summaryStatus(sale)}
                        </td>
                        <td>
                          {deliveryLabels[sale.deliveryStatus ?? ''] ?? '—'}
                        </td>
                        <td>{money(sale.totalCents)}</td>
                        <td>
                          {sale.channel === 'pos' && !sale.payments.length
                            ? '—'
                            : money(
                                sale.payments.reduce(
                                  (sum, payment) => sum + payment.cents,
                                  0,
                                ),
                              )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <BackofficePagination
                page={data.page}
                total={data.total}
                label="Paginación del resumen"
                singular="ticket"
                plural="tickets"
                onPage={(next) => search(filters, next)}
                showSingleCount={false}
              />
            </>
          )}
        </>
      )}
      {notice && (
        <p className="backoffice-success" role="status">
          {notice}
        </p>
      )}
      <dialog
        ref={detailDialog}
        className="sales-cart-editor sales-summary-detail"
        aria-labelledby="sale-detail-title"
        onCancel={(event) => {
          if (saving) event.preventDefault();
        }}
      >
        <h2 id="sale-detail-title" className="sales-summary-title">
          {detail ? 'Ticket #' + detail.id : 'Detalle de venta'}
        </h2>
        <div className="sales-summary-scroll">
          <form
            className="sales-panel sales-fields"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!detail || saving || detail.status !== 'discrepancy') return;
              const form = new FormData(event.currentTarget);
              setSaving(true);
              setDetailError('');
              try {
                await readSale('sales/' + detail.id, {
                  action: 'resolve-difference',
                  reason: form.get('reason'),
                  quantities: detail.lines.map(({ id }) => ({
                    lineId: id,
                    quantity: Number(form.get(id)),
                  })),
                });
                setNotice(
                  'Ticket #' +
                    detail.id +
                    ' actualizado. Ya podés revisar el pago.',
                );
                detailDialog.current?.close();
                setRevision((previous) => previous + 1);
              } catch (cause) {
                setDetailError(
                  cause instanceof TypeError
                    ? 'No se pudo conectar para actualizar el detalle. Podés reintentar sin volver a guardar.'
                    : (cause as Error).message,
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            {!detail && !detailError && (
              <LoadingStatus>Cargando ticket…</LoadingStatus>
            )}
            {detail && (
              <>
                <p>
                  <strong>{summaryStatus(detail)}</strong> ·{' '}
                  {detail.customerName} · {money(detail.totalCents)}
                </p>
                {needsReview && (
                  <p>
                    <strong>Por revisar</strong>
                  </p>
                )}
                {detail.deliveryStatus && (
                  <p>
                    Entrega:{' '}
                    <strong>{deliveryLabels[detail.deliveryStatus]}</strong>
                  </p>
                )}
                {(detail.channel === 'tiktok' ||
                  detail.payments.length > 0) && (
                  <SalePayments
                    totalCents={detail.totalCents}
                    payments={detail.payments}
                  />
                )}
                {detail.revisions.length > 0 && (
                  <section
                    aria-label="Historial de cambios"
                    className="backoffice-stack"
                  >
                    <h3>Historial de cambios</h3>
                    {detail.revisions.map((entry) => (
                      <div className="control-ticket-summary" key={entry.id}>
                        <p>
                          <strong>
                            {reviewEvents[entry.action] ??
                              deliveryEvent(entry.action) ??
                              (entry.action === 'finalize-tiktok'
                                ? 'Venta TikTok finalizada'
                                : undefined) ??
                              (entry.action === 'cancel'
                                ? 'Ticket cancelado'
                                : undefined) ??
                              (entry.action === 'confirm-external-payment'
                                ? 'Cobro externo confirmado'
                                : undefined) ??
                              (entry.action === 'report-difference'
                                ? 'Diferencia informada'
                                : 'Corrección')}
                          </strong>{' '}
                          · {entry.actorName} ·{' '}
                          {date.format(new Date(entry.createdAt))}
                        </p>
                        {entry.reason && <p>{entry.reason}</p>}
                        {entry.effectiveAt && (
                          <p>
                            Salida efectiva:{' '}
                            {date.format(new Date(entry.effectiveAt))}
                          </p>
                        )}
                        {entry.changes.map((line) => (
                          <p key={line.sku}>
                            {line.product} · {line.sku} · {line.from} →{' '}
                            {line.to}
                          </p>
                        ))}
                      </div>
                    ))}
                  </section>
                )}
                <div className="sales-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Producto y variante</th>
                        <th>Precio unitario</th>
                        <th>Cantidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.lines.map((line) => (
                        <tr key={line.id}>
                          <td>
                            <strong>{line.product}</strong>
                            <br />
                            {[line.size, line.pattern, line.color]
                              .filter(Boolean)
                              .join(' / ')}
                          </td>
                          <td>{money(line.unitCents)}</td>
                          <td>
                            {detail.status === 'discrepancy' ? (
                              <QuantityInput
                                name={line.id}
                                min={0}
                                max={10000}
                                required
                                defaultValue={line.quantity}
                                aria-label={
                                  'Cantidad ' +
                                  [
                                    line.product,
                                    line.size,
                                    line.pattern,
                                    line.color,
                                  ]
                                    .filter(Boolean)
                                    .join(' / ')
                                }
                              />
                            ) : (
                              line.quantity
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {detail.status === 'discrepancy' && (
                  <label className="sales-resolution-reason">
                    Motivo de la resolución
                    <textarea name="reason" rows={3} maxLength={500} required />
                  </label>
                )}
              </>
            )}
            {detailError && (
              <div className="sales-cart-actions">
                <p role="alert">{detailError}</p>
                {detail && (
                  <button
                    type="button"
                    onClick={() => void openSale(detail.id, true)}
                  >
                    Recargar detalle
                  </button>
                )}
              </div>
            )}
            {canCancelPos && confirmCancellation && (
              <fieldset className="sales-fields" disabled={saving}>
                <legend>Cancelar ticket #{detail.id}</legend>
                <p>
                  El ticket quedará cancelado y las prendas volverán a estar
                  disponibles.
                </p>
                <div className="sales-cart-actions">
                  <button
                    type="button"
                    onClick={() => setConfirmCancellation(false)}
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    className="shipping-primary"
                    onClick={() => void cancelPos()}
                  >
                    <BusyLabel busy={saving} loading="Cancelando…">
                      Confirmar cancelación
                    </BusyLabel>
                  </button>
                </div>
              </fieldset>
            )}
            <div className="sales-cart-actions">
              <button
                type="button"
                disabled={saving}
                onClick={() => detailDialog.current?.close()}
              >
                Cerrar
              </button>
              {detail && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void changeReview(!needsReview)}
                >
                  {needsReview
                    ? 'Marcar como revisado'
                    : 'Marcar para revisión'}
                </button>
              )}
              {detail?.channel === 'tiktok' &&
                ['paid', 'collected'].includes(detail.status) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      detailDialog.current?.close();
                      setPrintOrder(detail);
                    }}
                  >
                    Imprimir pedido
                  </button>
                )}
              {canCancelPos && !confirmCancellation && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmCancellation(true)}
                >
                  Cancelar ticket
                </button>
              )}
              {detail?.status === 'discrepancy' && (
                <button
                  type="submit"
                  disabled={saving}
                  className="shipping-primary"
                >
                  <BusyLabel busy={saving} loading="Guardando…">
                    Guardar y devolver a Control
                  </BusyLabel>
                </button>
              )}
            </div>
          </form>
        </div>
      </dialog>
    </section>
  );
}
