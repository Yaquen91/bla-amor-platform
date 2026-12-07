import { BusyLabel, LoadingStatus } from '../compartido/backoffice-feedback';
import {
  deliveryEvent,
  deliveryLabels,
  depotTransitions,
} from './delivery-status';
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
    deliveryStatus?: string | null;
    totalCents: number;
    createdAt: string;
    payments: { cents: number }[];
  }[];
};
const statuses: Record<string, string> = {
  awaiting_transfer: 'Pendiente de pago',
  discrepancy: 'Con diferencia',
  reserved: 'Pendiente de control',
  controlled: 'En Caja',
  paid: 'Pagado',
  collected: 'Pagado',
  cancelled: 'Cancelado',
};
function summaryStatus(sale: Summary['sales'][number]) {
  if (
    ['paid', 'collected', 'cancelled', 'awaiting_transfer'].includes(
      sale.status,
    )
  ) {
    return statuses[sale.status];
  }
  const paid = sale.payments.reduce((sum, payment) => sum + payment.cents, 0);
  if (sale.status === 'controlled' && paid >= sale.totalCents)
    return 'Pagado · Pendiente de cierre';
  if (sale.status === 'controlled' && !paid) return 'Pendiente de cobro';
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

type SaleDetail = Summary['sales'][number] & {
  lines: {
    id: string;
    product: string;
    size: string;
    color: string;
    pattern?: string;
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
function DepotDeliveryForm({
  sales,
  onSaved,
}: {
  sales: Summary['sales'];
  onSaved: (
    result: { changed: number[]; skipped: number[] },
    status: string,
  ) => void;
}) {
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const eligible = (sale: Summary['sales'][number], next: string) =>
    sale.channel === 'tiktok' &&
    sale.status === 'paid' &&
    depotTransitions[sale.deliveryStatus ?? '']?.includes(next);
  const actions = [
    ...new Set(
      sales.flatMap((sale) =>
        sale.channel === 'tiktok' && sale.status === 'paid'
          ? (depotTransitions[sale.deliveryStatus ?? ''] ?? [])
          : [],
      ),
    ),
  ];
  const compatible = sales.filter((sale) => eligible(sale, target));
  const excluded = sales.filter((sale) => !eligible(sale, target));
  if (!actions.length) return null;
  return (
    <form
      className="sales-panel sales-fields"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !compatible.length) return;
        const form = new FormData(event.currentTarget);
        const at = String(form.get('effectiveAt') ?? '');
        setBusy(true);
        setError('');
        try {
          const result = await readSale<{
            changed: number[];
            skipped: number[];
          }>('deliveries', {
            ids: compatible.map(({ id }) => id),
            status: target,
            note: form.get('note'),
            effectiveAt: at ? at + ':00-03:00' : undefined,
          });
          onSaved(
            {
              ...result,
              skipped: [...excluded.map(({ id }) => id), ...result.skipped],
            },
            target,
          );
        } catch (cause) {
          setError((cause as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Actualizar entrega</h3>
      <BackofficeSelect
        label="Nuevo estado de entrega"
        value={target}
        onChange={setTarget}
        disabled={busy}
        options={[
          { value: '', label: 'Seleccioná un estado' },
          ...actions.map((value) => ({
            value,
            label: deliveryLabels[value] ?? value,
          })),
        ]}
      />
      {target && (
        <>
          <p>
            {compatible.length} de {sales.length} tickets se pueden actualizar.
          </p>
          {!!excluded.length && (
            <p>
              Quedan fuera: {excluded.map(({ id }) => '#' + id).join(', ')}.
            </p>
          )}
        </>
      )}
      <label>
        Nota o referencia de transporte (opcional)
        <input name="note" maxLength={500} disabled={busy} />
      </label>
      {(target === 'picked_up' || target === 'dispatched') && (
        <label>
          Fecha y hora efectiva (Argentina, opcional)
          <input type="datetime-local" name="effectiveAt" disabled={busy} />
        </label>
      )}
      <button
        type="submit"
        className="shipping-primary"
        disabled={!compatible.length || busy}
      >
        <BusyLabel busy={busy} loading="Guardando…">
          Guardar estado de entrega
        </BusyLabel>
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
export function SalesSummary() {
  const [filters, setFilters] = useState('');
  const [channel, setChannel] = useState('');
  const [station, setStation] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [delivery, setDelivery] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [data, setData] = useState<Summary>();
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<SaleDetail>();
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const detailDialog = useRef<HTMLDialogElement>(null);

  function deliverySaved(
    { changed, skipped }: { changed: number[]; skipped: number[] },
    status: string,
  ) {
    setNotice(
      'Entrega actualizada en ' +
        changed.length +
        ' ticket(s).' +
        (skipped.length
          ? ' Sin cambios: ' + skipped.map((id) => '#' + id).join(', ') + '.'
          : ''),
    );
    setData(
      (previous) =>
        previous && {
          ...previous,
          sales: previous.sales.map((sale) =>
            changed.includes(sale.id)
              ? { ...sale, deliveryStatus: status }
              : sale,
          ),
        },
    );
    setSelected([]);
    setRevision((previous) => previous + 1);
  }
  async function openSale(id: number, refresh = false) {
    if (!refresh) setDetail(undefined);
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
    setSelected([]);
    setFilters(next);
    setPage(nextPage);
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
            {data.total === 1 ? 'ticket' : 'tickets'} · Cobrado{' '}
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
                        'Selección',
                        'Ticket',
                        'Fecha y hora',
                        'Canal',
                        'Puesto',
                        'Vendedora',
                        'Cliente',
                        'Estado',
                        'Entrega',
                        'Total',
                        'Cobrado',
                      ].map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="sales-summary-selection">
                          {sale.channel === 'tiktok' &&
                            sale.status === 'paid' &&
                            depotTransitions[sale.deliveryStatus ?? ''] && (
                              <input
                                type="checkbox"
                                aria-label={'Seleccionar ticket #' + sale.id}
                                checked={selected.includes(sale.id)}
                                onChange={(event) =>
                                  setSelected(
                                    event.target.checked
                                      ? [...selected, sale.id]
                                      : selected.filter((id) => id !== sale.id),
                                  )
                                }
                              />
                            )}
                        </td>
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
                        <td>{summaryStatus(sale)}</td>
                        <td>
                          {deliveryLabels[sale.deliveryStatus ?? ''] ?? '—'}
                        </td>
                        <td>{money(sale.totalCents)}</td>
                        <td>
                          {money(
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
              {!!selected.length && (
                <DepotDeliveryForm
                  key={selected.join(',')}
                  sales={data.sales.filter((sale) =>
                    selected.includes(sale.id),
                  )}
                  onSaved={deliverySaved}
                />
              )}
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
                'Ticket #' + detail.id + ' actualizado y devuelto a Control.',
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
          <h2 id="sale-detail-title">
            {detail ? 'Ticket #' + detail.id : 'Detalle de venta'}
          </h2>
          {!detail && !detailError && (
            <LoadingStatus>Cargando ticket…</LoadingStatus>
          )}
          {detail && (
            <>
              <p>
                <strong>{summaryStatus(detail)}</strong> · {detail.customerName}{' '}
                · {money(detail.totalCents)}
              </p>
              {detail.deliveryStatus && (
                <p>
                  Entrega:{' '}
                  <strong>{deliveryLabels[detail.deliveryStatus]}</strong>
                </p>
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
                          {deliveryEvent(entry.action) ??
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
                          {line.product} · {line.sku} · {line.from} → {line.to}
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
                <label>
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
          <div className="sales-cart-actions">
            <button
              type="button"
              disabled={saving}
              onClick={() => detailDialog.current?.close()}
            >
              Cerrar
            </button>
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
        {detail && (
          <DepotDeliveryForm
            key={detail.id + ':' + detail.deliveryStatus}
            sales={[detail]}
            onSaved={(result, next) => {
              deliverySaved(result, next);
              if (result.changed.includes(detail.id))
                setDetail({ ...detail, deliveryStatus: next });
              void openSale(detail.id, true);
            }}
          />
        )}
      </dialog>
    </section>
  );
}
