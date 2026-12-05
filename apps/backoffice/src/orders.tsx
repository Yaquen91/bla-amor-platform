import { useEffect, useRef, useState, type FormEvent } from 'react';
import './orders.css';

type Payment = 'Transferencia' | 'Pago en local';

interface Order {
  id: number;
  reviewed: boolean;
  createdAt: string;
  shipping: 'Envío por moto' | 'El cliente retira en el local';
  payment: Payment;
  units: number;
  history: { at: string; actor: string; reason: string; change: string }[];
}

const initialOrders: Order[] = [
  {
    id: 1044,
    reviewed: false,
    createdAt: '2026-12-04T19:33:00Z',
    shipping: 'Envío por moto',
    payment: 'Transferencia',
    units: 8,
    history: [],
  },
  {
    id: 1042,
    reviewed: true,
    createdAt: '2026-12-04T19:29:00Z',
    shipping: 'El cliente retira en el local',
    payment: 'Transferencia',
    units: 10,
    history: [],
  },
];
const orderDate = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Argentina/Buenos_Aires',
});
const unitPrice = 12000;
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

export function Orders({
  actor,
  busy,
  signOut,
}: {
  actor: string;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const visible = orders.filter(({ id }) => String(id).includes(query.trim()));

  function openOrder(order: Order) {
    setOrders((current) =>
      current.map((item) =>
        item.id === order.id && !item.reviewed
          ? { ...item, reviewed: true }
          : item,
      ),
    );
    setSelected(order);
  }

  function update(payment: Payment, units: number, reason: string) {
    if (!selected) return;
    const difference = [
      payment !== selected.payment && `Pago: ${selected.payment} → ${payment}`,
      units !== selected.units && `Unidades: ${selected.units} → ${units}`,
    ]
      .filter(Boolean)
      .join(' · ');
    setOrders((current) =>
      current.map((order) =>
        order.id === selected.id
          ? {
              ...order,
              payment,
              units,
              history: [
                {
                  at: new Date().toISOString(),
                  actor,
                  reason,
                  change: difference,
                },
                ...order.history,
              ],
            }
          : order,
      ),
    );
    setStatus(`Pedido #${selected.id} actualizado en esta vista de prueba.`);
    setSelected(null);
  }

  return (
    <div className="orders-shell">
      <aside className="orders-sidebar">
        <strong>
          -Bla <span>+</span>Amor
        </strong>
        <nav aria-label="Backoffice">
          <span aria-current="page">Pedidos</span>
        </nav>
      </aside>
      <section className="orders-content">
        <header className="orders-header">
          <div>
            <h1>Pedidos</h1>
            <p>Administración · Vista de prueba con datos ficticios</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </header>
        <p role="status">{status}</p>
        <div className="orders-table">
          <label>
            Buscar por número{' '}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div
            className="orders-table-scroll"
            role="region"
            aria-label="Listado de pedidos"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Pedido</th>
                  <th scope="col">Fecha y hora</th>
                  <th scope="col">Método de pago</th>
                  <th scope="col">Método de envío</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((order) => (
                  <tr
                    key={order.id}
                    className={order.reviewed ? undefined : 'order-unreviewed'}
                  >
                    <th scope="row">
                      <button type="button" onClick={() => openOrder(order)}>
                        #{order.id}
                      </button>
                      {!order.reviewed && (
                        <span className="order-new-label">Nuevo</span>
                      )}
                    </th>
                    <td>
                      <time dateTime={order.createdAt}>
                        {orderDate.format(new Date(order.createdAt))}
                      </time>
                    </td>
                    <td>{order.payment}</td>
                    <td>{order.shipping}</td>
                    <td>{money.format(order.units * unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length === 0 && <p>No hay pedidos que coincidan.</p>}
        </div>
      </section>
      {selected && (
        <OrderEditor
          order={selected}
          close={() => setSelected(null)}
          save={update}
        />
      )}
    </div>
  );
}

function OrderEditor({
  order,
  close,
  save,
}: {
  order: Order;
  close: () => void;
  save: (payment: Payment, units: number, reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [payment, setPayment] = useState(order.payment);
  const [quantity, setQuantity] = useState(String(order.units));
  const [reason, setReason] = useState('');
  const units = Number(quantity);
  const valid =
    Number.isSafeInteger(units) &&
    units > 0 &&
    Number.isSafeInteger(units * unitPrice);
  const changed = payment !== order.payment || units !== order.units;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && changed && reason.trim()) save(payment, units, reason.trim());
  }

  return (
    <dialog
      ref={dialog}
      className="order-editor"
      aria-labelledby="order-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <form onSubmit={submit}>
        <header className="orders-header">
          <h2 id="order-editor-title">Editar pedido #{order.id}</h2>
          <button type="button" aria-label="Cerrar editor" onClick={close}>
            ×
          </button>
        </header>
        <p className="order-state">Pendiente de pago</p>
        <fieldset>
          <legend>Forma de pago</legend>
          {(['Transferencia', 'Pago en local'] as const).map((method) => (
            <label key={method}>
              <input
                type="radio"
                name="payment"
                checked={payment === method}
                onChange={() => setPayment(method)}
              />{' '}
              {method}
            </label>
          ))}
        </fieldset>
        <section aria-labelledby="order-products">
          <h3 id="order-products">Productos</h3>
          <p>Remera básica · Negro · Talle M</p>
          <label>
            Cantidad{' '}
            <input
              type="number"
              min="1"
              step="1"
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <p className="order-total">
            Total{' '}
            <output>{valid ? money.format(units * unitPrice) : '—'}</output>
          </p>
        </section>
        <label>
          Motivo del cambio{' '}
          <textarea
            required
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        <details>
          <summary>Historial de cambios</summary>
          {order.history.length === 0 ? (
            <p>Todavía no hay cambios.</p>
          ) : (
            <ul>
              {order.history.map((item, index) => (
                <li key={index}>
                  <strong>{item.actor}</strong> ·{' '}
                  <time dateTime={item.at}>
                    {new Date(item.at).toLocaleString('es-AR')}
                  </time>
                  <br />
                  {item.change}
                  <br />
                  {item.reason}
                </li>
              ))}
            </ul>
          )}
        </details>
        <footer>
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button
            className="order-primary"
            type="submit"
            disabled={!valid || !changed || !reason.trim()}
          >
            Guardar cambios
          </button>
        </footer>
      </form>
    </dialog>
  );
}
