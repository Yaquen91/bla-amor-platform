import { useEffect, useState } from 'react';

const stages = [
  'Carrito creado',
  'Checkout iniciado',
  'Método de entrega completado',
  'Datos completados',
  'Pago elegido',
  'Pedido generado',
];
export const statuses: Record<string, string> = {
  pending_payment: 'Pendiente de pago',
  pending_delivery_quote: 'Pendiente de cotización de envío',
  cancelled: 'Cancelado',
};
export const deliveries: Record<string, string> = {
  pickup: 'Retiro en local',
  transport: 'Transporte o expreso',
  moto: 'Envío en moto',
};
export const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});

export type WebOrder = {
  number: number;
  createdAt: string;
  printedAt?: string | null;
  editedAt?: string | null;
  reprintRequired?: boolean;
  editHistory?: {
    actor: string;
    date: string;
    changes: { field: string; before: string; after: string }[];
  }[];
  delivery: string;
  payment: string;
  status: string;
  subtotalCents: number;
  logisticsCents?: number | null;
  details: Record<string, string>;
  lines: {
    variantId: string;
    productId?: string;
    size?: string;
    color?: string;
    pattern?: string;
    product: string;
    variant: string;
    quantity: number;
    cents?: number;
  }[];
};
type Performance = {
  stages: number[];
  inactive24: number;
  inactive7: number;
  resumed: number;
  orders: WebOrder[];
  total?: number;
};

export async function adminRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await fetch(
    new URL(
      '/admin/' + path,
      import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
    ),
    {
      credentials: 'include',
      cache: 'no-store',
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    },
  );
  if (!response.ok) {
    const result = (await response.json().catch(() => ({}))) as {
      message?: unknown;
    };
    throw new Error(
      typeof result.message === 'string'
        ? result.message
        : 'No pudimos completar la consulta. Volvé a intentar.',
    );
  }
  return response.json() as Promise<T>;
}

export function StorefrontPerformance({
  ordersOnly = false,
}: {
  ordersOnly?: boolean;
}) {
  const [data, setData] = useState<Performance>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [filters, setFilters] = useState({
    number: '',
    status: '',
    delivery: '',
    payment: '',
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const orders = data?.orders ?? [];
  const number = filters.number.trim().replace(/^(?:WEB-?|#)\s*/i, '');
  const query = new URLSearchParams({
    ...filters,
    number,
    page: String(page),
  }).toString();
  const path = ordersOnly ? 'web-orders?' + query : 'storefront-performance';
  function updateFilter(key: keyof typeof filters, value: string) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
  }
  const [cancel, setCancel] = useState<number>();
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void adminRequest<Performance>(path)
      .then((result) => {
        if (active) setData(result);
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
  }, [path, refresh]);

  async function cancelOrder(number: number) {
    setCancelling(true);
    setError('');
    try {
      await adminRequest('web-orders/' + number + '/cancel', 'POST');
      setCancel(undefined);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'No pudimos cancelar el pedido.',
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <section
      className="orders-table backoffice-stack"
      aria-labelledby="storefront-report"
    >
      <h2 id="storefront-report">
        {ordersOnly ? 'Pedidos web' : 'Rendimiento de la tienda'}
      </h2>
      {ordersOnly && (
        <div className="shipping-fields">
          <label>
            Número de pedido
            <input
              type="search"
              placeholder="#1234"
              value={filters.number}
              onChange={(event) => updateFilter('number', event.target.value)}
            />
          </label>
          <label>
            Estado
            <select
              aria-label="Estado"
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
            >
              <option value="">Todos</option>
              {Object.entries(statuses).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Método de entrega
            <select
              aria-label="Método de entrega"
              value={filters.delivery}
              onChange={(event) => updateFilter('delivery', event.target.value)}
            >
              <option value="">Todos</option>
              {Object.entries(deliveries).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Forma de pago
            <select
              aria-label="Forma de pago"
              value={filters.payment}
              onChange={(event) => updateFilter('payment', event.target.value)}
            >
              <option value="">Todas</option>
              <option value="transfer">Transferencia</option>
              <option value="seller">Acuerdo con el vendedor</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setFilters({ number: '', status: '', delivery: '', payment: '' });
              setPage(1);
            }}
          >
            Limpiar filtros
          </button>
        </div>
      )}
      <div className="row-actions">
        {!ordersOnly && <h3>Carritos y checkout</h3>}
        <button
          type="button"
          onClick={() => {
            setError('');
            setRefresh((value) => value + 1);
          }}
        >
          Actualizar
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading && !error && (
        <p role="status">
          {ordersOnly ? 'Cargando pedidos…' : 'Cargando métricas…'}
        </p>
      )}
      {data && !loading && !error && (
        <>
          {!ordersOnly && (
            <>
              <h4>Embudo · carritos creados en los últimos 30 días</h4>
              <div className="orders-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Etapa</th>
                      <th scope="col">Carritos que llegaron</th>
                      <th scope="col">Sin avanzar al siguiente paso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stages.map((stage, index) => (
                      <tr key={stage}>
                        <th scope="row">{stage}</th>
                        <td>{data.stages[index] ?? 0}</td>
                        <td>
                          {index === stages.length - 1
                            ? '—'
                            : (data.stages[index] ?? 0) -
                              (data.stages[index + 1] ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h4>Actividad de carritos</h4>
              <ul>
                <li>Sin actividad durante al menos 24 h: {data.inactive24}</li>
                <li>Sin actividad durante al menos 7 días: {data.inactive7}</li>
                <li>
                  Retomados tras 24 h de inactividad en los últimos 30 días:{' '}
                  {data.resumed}
                </li>
              </ul>
              <h4>Pedidos web recientes</h4>
            </>
          )}
          {orders.length === 0 && (
            <p>
              {Object.values(filters).some(Boolean)
                ? 'No hay pedidos que coincidan.'
                : 'Todavía no hay pedidos web.'}
            </p>
          )}
          {orders.map((order) => (
            <details key={order.number}>
              <summary>
                <strong>#{order.number}</strong> ·{' '}
                {new Date(order.createdAt).toLocaleString('es-AR')} ·{' '}
                {statuses[order.status] ?? order.status} ·{' '}
                {money.format(
                  (order.subtotalCents + (order.logisticsCents ?? 0)) / 100,
                )}
              </summary>
              <p>
                {deliveries[order.delivery]} ·{' '}
                {order.payment === 'seller'
                  ? 'Acuerdo con el vendedor'
                  : 'Transferencia'}
              </p>
              <p>
                {order.details.firstName} {order.details.lastName} ·{' '}
                {order.details.email} · {order.details.phone}
              </p>
              <p>
                {[
                  order.details.province,
                  order.details.city,
                  order.details.address,
                  order.details.apartment,
                  order.details.postalCode,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {order.delivery === 'transport' &&
                order.logisticsCents != null && (
                  <p>
                    Logística hasta el transporte:{' '}
                    {money.format(order.logisticsCents / 100)}
                  </p>
                )}
              {order.details.transport && (
                <p>
                  {order.details.transport} · Valor declarado:{' '}
                  {order.details.declaredValue}
                </p>
              )}
              {order.details.notes && <p>{order.details.notes}</p>}
              <ul>
                {order.lines.map((line) => (
                  <li key={line.variantId}>
                    {line.product} · {line.variant} × {line.quantity}
                  </li>
                ))}
              </ul>
              {order.status !== 'cancelled' &&
                (cancel === order.number ? (
                  <div className="row-actions">
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => void cancelOrder(order.number)}
                    >
                      Confirmar cancelación y devolver stock
                    </button>
                    <button
                      type="button"
                      disabled={cancelling}
                      onClick={() => setCancel(undefined)}
                    >
                      Volver
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setCancel(order.number)}>
                    Cancelar pedido
                  </button>
                ))}
            </details>
          ))}
          {ordersOnly && (data.total ?? 0) > 25 && (
            <nav className="row-actions" aria-label="Paginación de pedidos">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                type="button"
                disabled={page * 25 >= (data.total ?? 0)}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
