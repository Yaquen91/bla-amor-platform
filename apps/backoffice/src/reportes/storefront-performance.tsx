import { useEffect, useState } from 'react';

const stages = [
  'Carrito creado',
  'Checkout iniciado',
  'Método de entrega completado',
  'Datos completados',
  'Pago elegido',
  'Pedido generado',
];
const statuses: Record<string, string> = {
  pending_payment: 'Pendiente de pago',
  pending_delivery_quote: 'Pendiente de cotización de envío',
  cancelled: 'Cancelado',
};
const deliveries: Record<string, string> = {
  pickup: 'Retiro en local',
  transport: 'Transporte o expreso',
  moto: 'Envío en moto',
};
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});

type WebOrder = {
  number: number;
  delivery: string;
  payment: string;
  status: string;
  subtotalCents: number;
  logisticsCents?: number | null;
  details: Record<string, string>;
  lines: {
    variantId: string;
    product: string;
    variant: string;
    quantity: number;
  }[];
};
type Performance = {
  stages: number[];
  inactive24: number;
  inactive7: number;
  resumed: number;
  orders: WebOrder[];
};

async function adminRequest<T>(path: string, method = 'GET'): Promise<T> {
  const response = await fetch(
    new URL(
      '/admin/' + path,
      import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
    ),
    { credentials: 'include', cache: 'no-store', method },
  );
  if (!response.ok)
    throw new Error('No pudimos completar la consulta. Volvé a intentar.');
  return response.json() as Promise<T>;
}

export function StorefrontPerformance() {
  const [data, setData] = useState<Performance>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [cancel, setCancel] = useState<number>();
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    let active = true;
    void adminRequest<Performance>('storefront-performance')
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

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
      <h2 id="storefront-report">Rendimiento de la tienda</h2>
      <div className="row-actions">
        <h3>Carritos y checkout</h3>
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
      {!data && !error && <p role="status">Cargando métricas…</p>}
      {data && (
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
          {data.orders.length === 0 && <p>Todavía no hay pedidos web.</p>}
          {data.orders.map((order) => (
            <details key={order.number}>
              <summary>
                <strong>WEB-{order.number}</strong> ·{' '}
                {statuses[order.status] ?? order.status} ·{' '}
                {money.format(order.subtotalCents / 100)}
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
        </>
      )}
    </section>
  );
}
