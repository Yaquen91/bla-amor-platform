import {
  adminPath,
  followAdminLink,
  navigateAdmin,
} from '../administracion/admin-routes';
import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import {
  adminRequest,
  deliveries,
  money,
  statuses,
  type WebOrder,
} from '../reportes/storefront-performance';
import { WebOrderPrint, type PrintJob } from './web-order-print';
import { WebOrderEdit, orderEditLabel } from './web-order-edit';
import { OrderMatrix } from './order-matrix';
import './web-orders.css';

const empty = {
  number: '',
  from: '',
  to: '',
  status: '',
  delivery: '',
  payment: '',
  print: '',
};
const payments = {
  transfer: 'Transferencia',
  seller: 'Acuerdo con el vendedor',
};
const printStates = { pending: 'Sin imprimir', printed: 'Impresos' };
const date = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
});
const paymentName = (payment: string) =>
  payments[payment as keyof typeof payments] ?? payment;

function OrderDetail({
  order,
  changed,
  print,
}: {
  order: WebOrder;
  changed: () => void;
  print: (order: WebOrder) => void;
}) {
  const [current, setCurrent] = useState(order);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => setCurrent(order), [order]);

  async function update(action: 'printed' | 'cancel') {
    setBusy(true);
    setError('');
    try {
      const result = await adminRequest<{ printedAt: string }>(
        'web-orders/' + order.number + '/' + action,
        'POST',
      );
      setCurrent((previous) =>
        action === 'printed'
          ? { ...previous, printedAt: result.printedAt, reprintRequired: false }
          : { ...previous, status: 'cancelled' },
      );
      setConfirmCancel(false);
      changed();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'No pudimos actualizar el pedido.',
      );
    } finally {
      setBusy(false);
    }
  }
  const { details } = current;
  const editable = ['pending_payment', 'pending_delivery_quote'].includes(
    current.status,
  );
  const address = [
    details.address,
    details.apartment,
    details.city,
    details.province,
    details.postalCode,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      className="web-order-detail-page"
      aria-labelledby="web-order-title"
    >
      <a href={adminPath('pedidos')} onClick={followAdminLink}>
        ← Volver a Pedidos
      </a>
      <article>
        <header className="web-order-modal-title">
          <div>
            <h2 id="web-order-title">Pedido #{current.number}</h2>
            <p>{date.format(new Date(current.createdAt))}</p>
          </div>
        </header>
        <div className="web-order-modal-content">
          {editing ? (
            <WebOrderEdit
              order={current}
              close={() => setEditing(false)}
              onSave={(order) => {
                setCurrent(order);
                setEditing(false);
                changed();
              }}
            />
          ) : (
            <>
              <div className="web-order-tags">
                <span className="web-order-tag">
                  {statuses[current.status] ?? current.status}
                </span>
                <span
                  className="web-order-tag"
                  data-unprinted={!current.printedAt}
                >
                  {current.reprintRequired
                    ? 'Por reimprimir'
                    : current.printedAt
                      ? 'Impreso'
                      : 'Sin imprimir'}
                </span>
              </div>
              <div className="web-order-detail-grid">
                <section>
                  <h3>Cliente</h3>
                  <p>
                    <strong>
                      {details.firstName} {details.lastName}
                    </strong>
                  </p>
                  <p>{details.email}</p>
                  <p>{details.phone}</p>
                </section>
                <section>
                  <h3>Entrega y pago</h3>
                  <p>
                    <strong>
                      {deliveries[current.delivery] ?? current.delivery}
                    </strong>{' '}
                    · {paymentName(current.payment)}
                  </p>
                  {address && <p>{address}</p>}
                  {details.transport && (
                    <p>
                      {details.transport} · Valor declarado:{' '}
                      {details.declaredValue}
                    </p>
                  )}
                  {details.notes && <p>{details.notes}</p>}
                </section>
              </div>
              <OrderMatrix lines={current.lines} />
              {!!current.editHistory?.length && (
                <details className="web-edit-history">
                  <summary>Historial de cambios</summary>
                  <ul>
                    {[...current.editHistory].reverse().map((entry, index) => (
                      <li key={entry.date + index}>
                        <strong>{entry.actor}</strong> ·{' '}
                        {date.format(new Date(entry.date))}
                        <ul>
                          {entry.changes.map((change) => (
                            <li key={change.field}>
                              {orderEditLabel(change.field)}:{' '}
                              {change.before || '—'} → {change.after || '—'}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {confirmCancel && (
                <p>La cancelación devuelve al stock las unidades reservadas.</p>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </div>
        {!editing && (
          <footer className="web-order-footer">
            <dl className="web-order-totals">
              <div>
                <dt>Subtotal de prendas</dt>
                <dd>{money.format(current.subtotalCents / 100)}</dd>
              </div>
              {current.delivery === 'transport' &&
                current.logisticsCents != null && (
                  <div>
                    <dt>Logística hasta el transporte</dt>
                    <dd>{money.format(current.logisticsCents / 100)}</dd>
                  </div>
                )}
              <div>
                <dt>
                  {current.delivery === 'pickup'
                    ? 'Total'
                    : 'Importe sin flete'}
                </dt>
                <dd>
                  {money.format(
                    (current.subtotalCents + (current.logisticsCents ?? 0)) /
                      100,
                  )}
                </dd>
              </div>
            </dl>
            <div className="web-order-actions">
              {confirmCancel ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmCancel(false)}
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    className="order-primary"
                    disabled={busy}
                    onClick={() => void update('cancel')}
                  >
                    Confirmar cancelación
                  </button>
                </>
              ) : (
                <>
                  {editable && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditing(true)}
                    >
                      Editar pedido
                    </button>
                  )}
                  {current.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmCancel(true)}
                    >
                      Cancelar pedido
                    </button>
                  )}
                  {!current.printedAt && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void update('printed')}
                    >
                      Marcar como impreso
                    </button>
                  )}
                  <button
                    type="button"
                    className="order-primary"
                    onClick={() => print(current)}
                  >
                    Imprimir pedido
                  </button>
                </>
              )}
            </div>
          </footer>
        )}
      </article>
    </section>
  );
}

export function WebOrders() {
  const [draft, setDraft] = useState(empty);
  const [filters, setFilters] = useState(empty);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<{ orders: WebOrder[]; total: number }>();
  const currentNumber = () =>
    /^\/administracion\/pedidos\/(\d{1,10})\/?$/.exec(
      window.location.pathname,
    )?.[1];
  const [detailNumber, setDetailNumber] = useState(currentNumber);
  useEffect(() => {
    const sync = () => {
      setDetailNumber(currentNumber());
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const openOrder = (order: WebOrder) =>
    navigateAdmin(adminPath('pedidos') + '/' + order.number);
  const [selection, setSelection] = useState<Set<number>>(() => new Set());
  const [job, setJob] = useState<PrintJob>();
  const [pendingPrint, setPendingPrint] = useState<PrintJob>();
  const [printNotice, setPrintNotice] = useState('');
  const [markingPrinted, setMarkingPrinted] = useState(false);
  const returnFromPrint = useCallback(() => {
    if (job?.kind === 'ticket') {
      setPrintNotice('');
      setPendingPrint(job);
    }
    setJob(undefined);
  }, [job]);
  async function confirmPrinted() {
    if (!pendingPrint) return;
    setMarkingPrinted(true);
    setPrintNotice('');
    try {
      const result = await adminRequest<{ marked: number }>(
        'web-orders/printed-batch',
        'POST',
        pendingPrint.orders.map((order) => ({
          number: order.number,
          editedAt: order.editedAt ?? null,
        })),
      );
      setPrintNotice(
        result.marked === pendingPrint.orders.length
          ? 'Impresión registrada.'
          : 'Algunos pedidos cambiaron. Actualizá el listado antes de volver a imprimir.',
      );
      setPendingPrint(undefined);
      refresh();
    } catch (cause) {
      setPrintNotice(
        cause instanceof Error
          ? cause.message
          : 'No pudimos registrar la impresión.',
      );
    } finally {
      setMarkingPrinted(false);
    }
  }

  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState('');
  const visible = data?.orders ?? [];
  const selectedOnPage = visible.filter((order) =>
    selection.has(order.number),
  ).length;
  const allOnPage = visible.length > 0 && selectedOnPage === visible.length;
  function toggleOrders(orders: WebOrder[], enabled: boolean) {
    setSelection((previous) => {
      const next = new Set(previous);
      for (const order of orders) {
        if (enabled) next.add(order.number);
        else next.delete(order.number);
      }
      return next;
    });
  }
  async function openBatch(kind: 'selected' | 'filtered') {
    setPrinting(true);
    setPrintError('');
    try {
      const params =
        kind === 'filtered'
          ? new URLSearchParams(query)
          : new URLSearchParams({ ids: [...selection].join(',') });
      params.set('batch', kind);
      const result = await adminRequest<{ orders: WebOrder[] }>(
        'web-orders?' + params,
      );
      if (!result.orders.length)
        throw new Error('No hay pedidos para imprimir.');
      setJob({ kind: 'ticket', orders: result.orders });
    } catch (cause) {
      setPrintError(
        cause instanceof Error
          ? cause.message
          : 'No pudimos preparar los tickets.',
      );
    } finally {
      setPrinting(false);
    }
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / 25));
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((number) => number >= 1 && number <= pageCount)
    .sort((left, right) => left - right);
  const refresh = () => setVersion((previous) => previous + 1);
  const query = new URLSearchParams({
    ...filters,
    number: filters.number.trim().replace(/^(?:WEB-?|#)\s*/i, ''),
    page: String(page),
  }).toString();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void adminRequest<{ orders: WebOrder[]; total: number }>(
      'web-orders?' +
        (detailNumber
          ? new URLSearchParams({ number: detailNumber }).toString()
          : query),
    )
      .then((result) => {
        if (!active) return;
        const lastPage = Math.max(1, Math.ceil(result.total / 25));
        if (!detailNumber && page > lastPage) {
          setPage(lastPage);
          return;
        }
        setData(result);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, version, page, detailNumber]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError('Desde debe ser anterior o igual a Hasta.');
      return;
    }
    const number = draft.number.trim().replace(/^(?:WEB-?|#)\s*/i, '');
    if (
      draft.number.trim() &&
      (!/^\d{1,10}$/.test(number) ||
        Number(number) < 1 ||
        Number(number) > 2147483647)
    ) {
      setFilterError('Ingresá un número de pedido válido, por ejemplo #1234.');
      return;
    }
    setFilterError('');
    setPage(1);
    setFilters(draft);
    setSelection(new Set());
  }

  const change = (key: keyof typeof empty, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value }));
  function select(
    key: 'status' | 'delivery' | 'payment' | 'print',
    label: string,
    options: Record<string, string>,
  ) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={draft[key]}
          onChange={(event) => change(key, event.target.value)}
        >
          <option value="">Todos</option>
          {Object.entries(options).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const printStatus = (pendingPrint || printNotice) && (
    <div className="web-order-batch" role="status">
      {printNotice && <span>{printNotice}</span>}
      {pendingPrint && (
        <>
          <span>
            Si la impresión salió bien, podés registrar{' '}
            {pendingPrint.orders.length === 1 ? 'el ticket' : 'los tickets'}{' '}
            como impresos.
          </span>
          <button
            type="button"
            disabled={markingPrinted}
            onClick={() => void confirmPrinted()}
          >
            Confirmar impresión
          </button>
          <button
            type="button"
            disabled={markingPrinted}
            onClick={() => {
              setPendingPrint(undefined);
              setPrintNotice('');
            }}
          >
            Descartar
          </button>
        </>
      )}
    </div>
  );

  if (detailNumber) {
    const order = data?.orders.find(
      (item) => String(item.number) === detailNumber,
    );
    return (
      <div className="web-orders backoffice-stack">
        {printStatus}
        {loading && !order ? (
          <p role="status">Cargando pedido…</p>
        ) : error || !order ? (
          <>
            <p role="alert">{error || 'No encontramos ese pedido.'}</p>
            <a href={adminPath('pedidos')} onClick={followAdminLink}>
              Volver a Pedidos
            </a>
          </>
        ) : (
          <OrderDetail
            key={order.number}
            order={order}
            changed={refresh}
            print={(item) => setJob({ kind: 'ticket', orders: [item] })}
          />
        )}
        {job && <WebOrderPrint job={job} close={returnFromPrint} />}
      </div>
    );
  }

  return (
    <div className="web-orders backoffice-stack">
      {printStatus}
      <form className="web-order-filters" onSubmit={apply}>
        <h2>Filtrar pedidos</h2>
        <fieldset>
          <legend>Fecha del pedido</legend>
          <div className="web-order-fields web-order-dates">
            <label>
              Desde
              <input
                type="date"
                value={draft.from}
                onChange={(event) => change('from', event.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={draft.to}
                onChange={(event) => change('to', event.target.value)}
              />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Datos del pedido</legend>
          <div className="web-order-fields">
            <label>
              Número
              <input
                type="search"
                placeholder="#1234"
                value={draft.number}
                onChange={(event) => change('number', event.target.value)}
              />
            </label>
            {select('status', 'Estado', statuses)}
            {select('delivery', 'Entrega', deliveries)}
            {select('payment', 'Pago', payments)}
            {select('print', 'Impresión', printStates)}
          </div>
        </fieldset>
        {filterError && <p role="alert">{filterError}</p>}
        <div className="web-order-actions">
          <button
            type="button"
            onClick={() => {
              setDraft(empty);
              setFilters(empty);
              setSelection(new Set());
              setPage(1);
              setFilterError('');
            }}
          >
            Limpiar
          </button>
          <button type="submit" className="order-primary">
            Aplicar filtros
          </button>
        </div>
      </form>
      <section
        className="web-order-list"
        aria-labelledby="web-order-list-title"
      >
        <header>
          <div>
            <h2 id="web-order-list-title">Pedidos web</h2>
            {data && !loading && (
              <p>
                {data.total}{' '}
                {data.total === 1 ? 'pedido encontrado' : 'pedidos encontrados'}
              </p>
            )}
          </div>
          <button type="button" onClick={refresh}>
            Actualizar
          </button>
        </header>
        <div className="web-order-batch">
          <span>
            {selection.size}{' '}
            {selection.size === 1 ? 'seleccionado' : 'seleccionados'}
          </span>
          <button
            type="button"
            disabled={printing || !selection.size || selection.size > 300}
            onClick={() => void openBatch('selected')}
          >
            Imprimir seleccionados ({selection.size})
          </button>
          <button
            type="button"
            className="order-primary"
            disabled={
              printing || loading || !!error || !data?.total || data.total > 300
            }
            onClick={() => void openBatch('filtered')}
          >
            Imprimir filtrados ({data?.total ?? 0})
          </button>
        </div>
        {(selection.size > 300 || (data?.total ?? 0) > 300) && (
          <p>
            El límite es de 300 tickets por lote. Acotá la selección o los
            filtros.
          </p>
        )}
        {printError && <p role="alert">{printError}</p>}
        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">Cargando pedidos…</p>}
        {!loading &&
          !error &&
          data &&
          (data.orders.length ? (
            <>
              <div className="orders-table-scroll">
                <table className="web-order-table">
                  <thead>
                    <tr>
                      <th scope="col">
                        <input
                          type="checkbox"
                          aria-label="Seleccionar pedidos de esta página"
                          checked={allOnPage}
                          ref={(el) => {
                            if (el)
                              el.indeterminate =
                                selectedOnPage > 0 && !allOnPage;
                          }}
                          onChange={(event) =>
                            toggleOrders(visible, event.target.checked)
                          }
                        />
                      </th>
                      {[
                        'Pedido',
                        'Fecha y hora',
                        'Pago',
                        'Entrega',
                        'Estado',
                        'Importe',
                        'Impresión',
                        'Acciones',
                      ].map((label) => (
                        <th scope="col" key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((order) => (
                      <tr
                        key={order.number}
                        data-unprinted={!order.printedAt}
                        onClick={() => openOrder(order)}
                      >
                        <td onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={'Seleccionar pedido #' + order.number}
                            checked={selection.has(order.number)}
                            onChange={(event) =>
                              toggleOrders([order], event.target.checked)
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="web-order-number"
                            aria-label={'Ver pedido #' + order.number}
                            onClick={(event) => {
                              event.stopPropagation();
                              openOrder(order);
                            }}
                          >
                            #{order.number}
                          </button>
                          {order.editedAt && (
                            <span className="web-order-tag web-order-edited">
                              Editado
                            </span>
                          )}
                        </td>
                        <td>{date.format(new Date(order.createdAt))}</td>
                        <td>{paymentName(order.payment)}</td>
                        <td>{deliveries[order.delivery] ?? order.delivery}</td>
                        <td>
                          <span className="web-order-tag">
                            {statuses[order.status] ?? order.status}
                          </span>
                        </td>
                        <td>
                          {money.format(
                            (order.subtotalCents +
                              (order.logisticsCents ?? 0)) /
                              100,
                          )}
                        </td>
                        <td>
                          <span
                            className="web-order-tag"
                            data-unprinted={!order.printedAt}
                          >
                            {order.reprintRequired
                              ? 'Por reimprimir'
                              : order.printedAt
                                ? 'Impreso'
                                : 'Sin imprimir'}
                          </span>
                        </td>
                        <td>
                          <div
                            className="web-order-row-actions"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <button
                              type="button"
                              aria-label={
                                'Imprimir ticket del pedido #' + order.number
                              }
                              onClick={() =>
                                setJob({ kind: 'ticket', orders: [order] })
                              }
                            >
                              Ticket
                            </button>
                            {order.delivery !== 'pickup' && (
                              <button
                                type="button"
                                aria-label={
                                  'Imprimir rótulo del pedido #' + order.number
                                }
                                onClick={() =>
                                  setJob({ kind: 'label', orders: [order] })
                                }
                              >
                                Rótulo
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <nav
                className="web-order-paging"
                aria-label="Paginación de pedidos"
              >
                <span>
                  {(page - 1) * 25 + 1}–{Math.min(page * 25, data.total)} de{' '}
                  {data.total}
                </span>
                <div className="web-order-page-controls">
                  <button
                    type="button"
                    aria-label="Página anterior"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    ‹
                  </button>
                  {pages.map((number, index) => (
                    <Fragment key={number}>
                      {index > 0 &&
                        number - (pages[index - 1] ?? number) > 1 && (
                          <span aria-hidden="true">…</span>
                        )}
                      <button
                        type="button"
                        aria-label={'Página ' + number}
                        aria-current={number === page ? 'page' : undefined}
                        onClick={() => setPage(number)}
                      >
                        {number}
                      </button>
                    </Fragment>
                  ))}
                  <button
                    type="button"
                    aria-label="Página siguiente"
                    disabled={page >= pageCount}
                    onClick={() => setPage(page + 1)}
                  >
                    ›
                  </button>
                </div>
              </nav>
            </>
          ) : (
            <>
              <p>No hay pedidos que coincidan con los filtros.</p>
              {page > 1 && (
                <button type="button" onClick={() => setPage(1)}>
                  Volver a la primera página
                </button>
              )}
            </>
          ))}
      </section>
      {job && <WebOrderPrint job={job} close={returnFromPrint} />}
    </div>
  );
}
