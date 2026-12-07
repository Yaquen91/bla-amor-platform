import { useState, type FormEvent } from 'react';
import '../compartido/shipping-methods.css';

const methods = ['Efectivo', 'Transferencia', 'Depósito bancario'] as const;
type Method = (typeof methods)[number];
type Payment = {
  id: string;
  cents: number;
  method: Method;
  verified: boolean;
  reference?: string;
};
type Order = {
  id: number;
  channel: string;
  total: number;
  controlled: boolean;
  payments: Payment[];
  collected?: boolean;
};

const examples: Order[] = [
  {
    id: 1042,
    channel: 'Web',
    total: 5_000_000,
    controlled: true,
    payments: [],
  },
  {
    id: 501,
    channel: 'Local',
    total: 6_500_000,
    controlled: true,
    payments: [],
  },
  {
    id: 502,
    channel: 'Local',
    total: 4_000_000,
    controlled: false,
    payments: [],
  },
];
const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
const money = (cents: number) => currency.format(cents / 100);
const paid = (order: Order) =>
  order.payments.reduce(
    (sum, item) => sum + (item.verified ? item.cents : 0),
    0,
  );
function cents(value: FormDataEntryValue | null) {
  const text = String(value ?? '').trim();
  return /^\d+(?:\.\d{1,2})?$/.test(text)
    ? Math.round(Number(text) * 100)
    : NaN;
}

export function Cashier({
  actor,
  busy,
  signOut,
}: {
  actor: string;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [orders, setOrders] = useState(examples);
  const [id, setId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [initialCash, setInitialCash] = useState<number | null>(null);
  const [closingCash, setClosingCash] = useState<number | null>(null);
  const [error, setError] = useState('');
  const order = orders.find((item) => item.id === id);
  const active = initialCash !== null && closingCash === null;
  const verified = orders.flatMap(({ payments }) =>
    payments.filter((payment) => payment.verified),
  );
  const cash = verified
    .filter(({ method }) => method === 'Efectivo')
    .reduce((sum, { cents }) => sum + cents, 0);
  const expected = (initialCash ?? 0) + cash;
  const pendingTransfers = orders.some(
    ({ channel, payments }) =>
      channel === 'Local' && payments.some(({ verified }) => !verified),
  );

  function updateOrder(changes: Partial<Order>) {
    if (!active || !order?.controlled) return;
    setOrders((items) =>
      items.map((item) =>
        item.id === order.id ? { ...item, ...changes } : item,
      ),
    );
  }

  function addPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || !order?.controlled) return;
    const fields = new FormData(event.currentTarget);
    const method = methods.find((item) => item === fields.get('method'));
    const amount = cents(fields.get('amount'));
    const remaining =
      order.total - order.payments.reduce((sum, item) => sum + item.cents, 0);
    if (
      !method ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > remaining
    ) {
      setError(
        'Ingresá un importe válido que no supere el saldo disponible para registrar.',
      );
      return;
    }
    updateOrder({
      payments: [
        ...order.payments,
        {
          id: crypto.randomUUID(),
          method,
          cents: amount,
          verified: method === 'Efectivo',
        },
      ],
    });
    event.currentTarget.reset();
    setError('');
  }

  function registerCash(event: FormEvent<HTMLFormElement>, closing: boolean) {
    event.preventDefault();
    const amount = cents(new FormData(event.currentTarget).get('amount'));
    if (!Number.isSafeInteger(amount) || amount < 0) {
      setError('Ingresá un importe válido.');
      return;
    }
    if (closing && pendingTransfers) {
      setError(
        'Resolvé los pagos bancarios pendientes de ventas del local antes de cerrar.',
      );
      return;
    }
    if (closing && active) setClosingCash(amount);
    if (!closing && initialCash === null) setInitialCash(amount);
    setError('');
  }

  return (
    <div className="orders-shell">
      <aside className="orders-sidebar">
        <strong>
          -Bla <span>+</span>Amor
        </strong>
        <nav aria-label="Caja">
          <a href="/caja" aria-current="page">
            Caja
          </a>
        </nav>
      </aside>
      <section className="orders-content shipping-methods backoffice-stack">
        <header className="orders-header">
          <div>
            <h1>Caja</h1>
            <p>{actor} · Vista de prueba con datos ficticios</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </header>
        <section className="orders-table backoffice-block">
          <h2>Turno de caja</h2>
          {initialCash === null ? (
            <form onSubmit={(event) => registerCash(event, false)}>
              <label>
                Efectivo inicial
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                />
              </label>
              <div className="shipping-form-actions">
                <button type="submit" className="shipping-primary">
                  Abrir turno
                </button>
              </div>
            </form>
          ) : (
            <>
              <p>
                Efectivo inicial: {money(initialCash)} · Efectivo esperado:{' '}
                {money(expected)}
              </p>
              <ul>
                {methods.map((method) => (
                  <li key={method}>
                    {method}:{' '}
                    {money(
                      verified
                        .filter((entry) => entry.method === method)
                        .reduce((sum, entry) => sum + entry.cents, 0),
                    )}
                  </li>
                ))}
              </ul>
              {closingCash === null ? (
                <form onSubmit={(event) => registerCash(event, true)}>
                  <label>
                    Efectivo contado
                    <input
                      name="amount"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                    />
                  </label>
                  <div className="shipping-form-actions">
                    <button type="submit">Cerrar turno</button>
                  </div>
                </form>
              ) : (
                <p role="status">
                  Turno cerrado · Efectivo contado: {money(closingCash)} ·
                  Diferencia: {money(closingCash - expected)}
                </p>
              )}
            </>
          )}
        </section>
        <section className="orders-table backoffice-block">
          <h2>Pedidos para cobrar</h2>
          <label>
            Buscar por número
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <ul>
            {orders
              .filter((item) => String(item.id).includes(query.trim()))
              .map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setId(item.id);
                      setError('');
                    }}
                  >
                    Pedido #{item.id}
                  </button>{' '}
                  {item.channel} ·{' '}
                  {item.collected
                    ? 'Retirado'
                    : paid(item) === item.total
                      ? 'Pagado'
                      : item.controlled
                        ? 'Controlado'
                        : 'Pendiente de control'}
                </li>
              ))}
          </ul>
          {order && (
            <section key={order.id} className="backoffice-block cash-order">
              <h3>
                Pedido #{order.id} · {order.channel}
              </h3>
              <dl className="backoffice-metrics">
                <div>
                  <dt>Total</dt>
                  <dd>{money(order.total)}</dd>
                </div>
                <div>
                  <dt>Saldo pendiente</dt>
                  <dd>{money(order.total - paid(order))}</dd>
                </div>
              </dl>
              {!order.controlled && (
                <p>Control debe verificar este pedido antes de cobrarlo.</p>
              )}
              <ul>
                {order.payments.map((item) => (
                  <li key={item.id}>
                    {item.method} · {money(item.cents)} ·{' '}
                    {item.verified
                      ? 'Confirmado'
                      : 'Pendiente de verificar en Cucuru'}{' '}
                    {item.reference}
                    {!item.verified && active && (
                      <>
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            const reference = String(
                              new FormData(event.currentTarget).get(
                                'reference',
                              ) ?? '',
                            ).trim();
                            updateOrder({
                              payments: order.payments.map((payment) =>
                                payment.id === item.id
                                  ? { ...payment, verified: true, reference }
                                  : payment,
                              ),
                            });
                          }}
                        >
                          <label>
                            Referencia (opcional)
                            <input name="reference" maxLength={100} />
                          </label>
                          <button type="submit">
                            Confirmar acreditación en Cucuru
                          </button>
                        </form>
                        <button
                          type="button"
                          onClick={() =>
                            updateOrder({
                              payments: order.payments.filter(
                                ({ id }) => id !== item.id,
                              ),
                            })
                          }
                        >
                          Quitar pago pendiente
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {active && order.controlled && paid(order) < order.total && (
                <form className="backoffice-block" onSubmit={addPayment}>
                  <h4>Registrar pago</h4>
                  <div className="shipping-fields">
                    <label>
                      Método de pago
                      <select name="method">
                        {methods.map((method) => (
                          <option key={method}>{method}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Importe
                      <input
                        name="amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                      />
                    </label>
                  </div>
                  <div className="shipping-form-actions">
                    <button type="submit" className="shipping-primary">
                      Registrar pago
                    </button>
                  </div>
                </form>
              )}
              {active &&
                order.controlled &&
                paid(order) === order.total &&
                !order.collected && (
                  <button
                    type="button"
                    onClick={() => updateOrder({ collected: true })}
                  >
                    Registrar retiro
                  </button>
                )}
            </section>
          )}
        </section>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
