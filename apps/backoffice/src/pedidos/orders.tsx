import {
  adminPath,
  adminSection,
  followAdminLink,
} from '../administracion/admin-routes';
import { ReportSections } from '../reportes/report-sections';
import { ReceiptSettings } from '../configuracion/receipt-settings';
import { SalesSummary } from '../ventas/sales-summary';
import { QuantityInput } from '../compartido/quantity-input';
import { CatalogPage } from '../catalogo/catalog';
import { DeliveryFollowUp } from '../ventas/delivery-follow-up';
import { SiteSettings, initialSettings } from '../configuracion/site-settings';
import {
  ShippingMethods,
  initialShippingMethods,
} from '../configuracion/shipping-methods';
import { Customers, Staff } from '../usuarios/users';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import '../compartido/orders.css';
import { OrderPrint, type PrintLine } from './order-print';

type OrderState =
  'pending' | 'preparing' | 'ready' | 'collected' | 'dispatched' | 'cancelled';
const orderLabels: Record<OrderState, string> = {
  pending: 'Pendiente de pago',
  preparing: 'En preparación',
  ready: 'Listo para retirar',
  collected: 'Retirado',
  dispatched: 'Despachado',
  cancelled: 'Cancelado',
};

type Payment = 'Transferencia' | 'Pago en local';

interface Order {
  id: number;
  reviewed: boolean;
  state: OrderState;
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
    state: 'pending',
    createdAt: '2026-12-04T19:33:00Z',
    shipping: 'Envío por moto',
    payment: 'Transferencia',
    units: 8,
    history: [],
  },
  {
    id: 1042,
    reviewed: true,
    state: 'pending',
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
const printPreviewVariants: PrintLine[] = [
  {
    product: 'Remera básica',
    size: 'L',
    color: 'Negro',
    quantity: 2,
    unitPrice,
  },
  {
    product: 'Vestido de prueba',
    size: 'M',
    color: 'Rosa',
    pattern: {
      name: 'Rayas',
      image:
        'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20fill%3D%22%23ffe8eb%22%2F%3E%3Cpath%20d%3D%22M-8%208%208-8M0%2024%2024%200M8%2032%2032%208M24%2040%2040%2024%22%20stroke%3D%22%238d4453%22%20stroke-width%3D%224%22%2F%3E%3C%2Fsvg%3E',
    },
    quantity: 1,
    unitPrice: 15000,
  },
  {
    product: 'Vestido de prueba',
    size: 'L',
    color: 'Rosa',
    pattern: {
      name: 'Rayas',
      image:
        'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20width%3D%2232%22%20height%3D%2232%22%20fill%3D%22%23ffe8eb%22%2F%3E%3Cpath%20d%3D%22M-8%208%208-8M0%2024%2024%200M8%2032%2032%208M24%2040%2040%2024%22%20stroke%3D%22%238d4453%22%20stroke-width%3D%224%22%2F%3E%3C%2Fsvg%3E',
    },
    quantity: 2,
    unitPrice: 15000,
  },
];
const extraTotal = printPreviewVariants.reduce(
  (sum, line) => sum + line.quantity * line.unitPrice,
  0,
);
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

const navigationGroups = [
  {
    title: 'Productos',
    links: [
      { id: 'productos', label: 'Todos los productos' },
      { id: 'nuevo-producto', label: 'Nuevo producto' },
    ],
  },
  {
    title: 'Catálogo',
    links: [
      { id: 'categorias', label: 'Categorías' },
      { id: 'talles', label: 'Todos los talles' },
      { id: 'estampados', label: 'Todos los estampados' },
      { id: 'colores', label: 'Todos los colores' },
    ],
  },
  {
    title: 'Usuarios',
    links: [
      { id: 'clientes', label: 'Todos los clientes' },
      { id: 'administradores', label: 'Todos los administradores' },
    ],
  },
];

function sectionFromLocation() {
  const id = adminSection(window.location);
  if (/^editar-producto\/[a-zA-Z0-9-]+$/.test(id))
    return 'Editar producto/' + id.split('/')[1];
  if (id === 'reportes') return 'Reportes';
  if (id === 'resumen-pos-tiktok') return 'Resumen POS & TikTok';
  if (id === 'seguimiento-de-cobros') return 'Seguimiento de cobros';
  if (id === 'comandera') return 'Comandera';
  if (id === 'configuraciones') return 'Configuraciones';
  if (id === 'metodos-de-envio') return 'Métodos de envío';
  return (
    navigationGroups
      .flatMap(({ links }) => links)
      .find((link) => link.id === id)?.label ?? 'Pedidos'
  );
}

export function Orders({
  actor,
  busy,
  signOut,
  canAuthorizeDelivery,
}: {
  actor: string;
  canAuthorizeDelivery: boolean;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [orders, setOrders] = useState(initialOrders);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [printing, setPrinting] = useState<{
    order: Order;
    documentType: 'order' | 'shipping';
  } | null>(null);
  const [section, setSection] = useState(sectionFromLocation);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => !window.matchMedia('(max-width: 650px)').matches,
  );
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () =>
      Object.fromEntries(
        navigationGroups.map(({ title, links }) => [
          title,
          links.some(({ label }) => label === section),
        ]),
      ),
  );
  const [authorization, setAuthorization] = useState<{
    actor: string;
    at: string;
    reason: string;
  } | null>(null);
  const [settings, setSettings] = useState(initialSettings);
  const [shippingMethods, setShippingMethods] = useState(
    initialShippingMethods,
  );

  useEffect(() => {
    function syncSection() {
      const next = sectionFromLocation();
      setSection(next);
      const group = navigationGroups.find(({ links }) =>
        links.some(({ label }) => label === next),
      );
      if (group)
        setExpandedGroups((current) => ({ ...current, [group.title]: true }));
    }
    window.addEventListener('popstate', syncSection);
    return () => window.removeEventListener('popstate', syncSection);
  }, []);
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

  function changeOrderState(next: OrderState) {
    if (!selected) return;
    const at = new Date().toISOString();
    setOrders((current) =>
      current.map((order) =>
        order.id === selected.id
          ? {
              ...order,
              state: next,
              history: [
                {
                  at,
                  actor,
                  change: orderLabels[next],
                  reason: next === 'cancelled' ? 'Pago no acreditado' : '',
                },
                ...order.history,
              ],
            }
          : order,
      ),
    );
    setStatus(`Pedido #${selected.id} · ${orderLabels[next]}`);
    setSelected(null);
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

  if (printing) {
    return (
      <OrderPrint
        id={printing.order.id}
        documentType={printing.documentType}
        date={orderDate.format(new Date(printing.order.createdAt))}
        payment={printing.order.payment}
        orderStatus={orderLabels[printing.order.state]}
        shipping={printing.order.shipping}
        lines={[
          {
            product: 'Remera básica',
            size: 'M',
            color: 'Negro',
            quantity: printing.order.units,
            unitPrice,
          },
          ...printPreviewVariants,
        ]}
        close={() => setPrinting(null)}
      />
    );
  }

  return (
    <div
      className="orders-shell orders-with-sidebar"
      onClick={followAdminLink}
      data-sidebar-open={sidebarOpen}
    >
      {!sidebarOpen && (
        <span className="orders-sidebar-rail" aria-hidden="true">
          +
        </span>
      )}
      <button
        type="button"
        className="orders-sidebar-toggle"
        aria-expanded={sidebarOpen}
        aria-controls="orders-sidebar"
        aria-label={sidebarOpen ? 'Ocultar menú' : 'Mostrar menú'}
        title={sidebarOpen ? 'Ocultar menú' : 'Mostrar menú'}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <aside
        className="orders-sidebar"
        id="orders-sidebar"
        inert={!sidebarOpen}
      >
        <strong>
          -Bla <span>+</span>Amor
        </strong>
        <nav aria-label="Backoffice">
          <a
            href={adminPath('pedidos')}
            aria-current={section === 'Pedidos' ? 'page' : undefined}
          >
            Pedidos
          </a>
          <a
            href={adminPath('reportes')}
            aria-current={section === 'Reportes' ? 'page' : undefined}
          >
            Reportes
          </a>
          <a
            href={adminPath('resumen-pos-tiktok')}
            aria-current={
              section === 'Resumen POS & TikTok' ? 'page' : undefined
            }
          >
            Resumen POS &amp; TikTok
          </a>
          <a
            href={adminPath('seguimiento-de-cobros')}
            aria-current={
              section === 'Seguimiento de cobros' ? 'page' : undefined
            }
          >
            Seguimiento de cobros
          </a>
          {navigationGroups.map(({ title, links }, index) => {
            const expanded = expandedGroups[title] === true;
            const panelId = 'orders-nav-group-' + index;
            return (
              <div
                key={title}
                className="orders-nav-group"
                data-expanded={expanded}
              >
                <button
                  type="button"
                  className="orders-nav-trigger"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() =>
                    setExpandedGroups((current) => ({
                      ...current,
                      [title]: !expanded,
                    }))
                  }
                >
                  {title}
                  <span className="nav-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
                <div
                  id={panelId}
                  className="orders-nav-panel"
                  inert={!expanded}
                >
                  <div className="orders-nav-links">
                    {links.map(({ label, id }) => (
                      <a
                        key={id}
                        href={adminPath(id)}
                        aria-current={section === label ? 'page' : undefined}
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
          <a
            href={adminPath('metodos-de-envio')}
            aria-current={section === 'Métodos de envío' ? 'page' : undefined}
          >
            Métodos de envío
          </a>
          <a
            href={adminPath('comandera')}
            aria-current={section === 'Comandera' ? 'page' : undefined}
          >
            Comandera
          </a>
          <a
            href={adminPath('configuraciones')}
            aria-current={section === 'Configuraciones' ? 'page' : undefined}
          >
            Configuraciones
          </a>
        </nav>
      </aside>
      <section className="orders-content">
        <header className="orders-header">
          <div>
            <h1>
              {section.startsWith('Editar producto/')
                ? 'Editar producto'
                : section}
            </h1>
            <p>Administración · Vista de prueba con datos ficticios</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </header>
        <p role="status">{status}</p>
        {section === 'Pedidos' ? (
          <div className="orders-table backoffice-block">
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
              <table className="backoffice-table">
                <thead>
                  <tr>
                    <th scope="col">Impresión</th>
                    <th scope="col">Pedido</th>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Método de pago</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Método de envío</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((order) => (
                    <tr
                      key={order.id}
                      className={
                        order.reviewed ? undefined : 'order-unreviewed'
                      }
                    >
                      <td>
                        <div className="order-print-buttons">
                          <button
                            type="button"
                            aria-label={`Imprimir pedido #${order.id}`}
                            title="Imprimir pedido"
                            onClick={() =>
                              setPrinting({ order, documentType: 'order' })
                            }
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.7"
                            >
                              <path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1" />
                            </svg>
                          </button>
                          {order.shipping !==
                            'El cliente retira en el local' && (
                            <button
                              type="button"
                              aria-label={`Imprimir envío del pedido #${order.id}`}
                              title="Imprimir envío"
                              onClick={() =>
                                setPrinting({ order, documentType: 'shipping' })
                              }
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.7"
                              >
                                <path d="M3 5h12v12H3zM15 9h4l3 4v4h-7z" />
                                <circle cx="7" cy="18" r="2" fill="white" />
                                <circle cx="18" cy="18" r="2" fill="white" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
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
                      <td>{orderLabels[order.state]}</td>
                      <td>{order.shipping}</td>
                      <td>
                        {money.format(order.units * unitPrice + extraTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visible.length === 0 && <p>No hay pedidos que coincidan.</p>}
          </div>
        ) : section === 'Reportes' ? (
          <ReportSections />
        ) : section === 'Resumen POS & TikTok' ? (
          <SalesSummary />
        ) : section === 'Seguimiento de cobros' ? (
          <DeliveryFollowUp
            authorized={canAuthorizeDelivery}
            authorization={authorization}
            onAuthorize={setAuthorization}
          />
        ) : section === 'Comandera' ? (
          <ReceiptSettings />
        ) : section === 'Configuraciones' ? (
          <>
            <SiteSettings value={settings} onChange={setSettings} />
            <CatalogPage key={section} section={section} />
          </>
        ) : section === 'Métodos de envío' ? (
          <ShippingMethods
            methods={shippingMethods}
            onChange={setShippingMethods}
          />
        ) : section === 'Todos los clientes' ? (
          <Customers />
        ) : section === 'Todos los administradores' ? (
          <Staff />
        ) : (
          <CatalogPage key={section} section={section} />
        )}
      </section>
      {selected && (
        <OrderEditor
          order={selected}
          close={() => setSelected(null)}
          save={update}
          changeState={changeOrderState}
        />
      )}
    </div>
  );
}

function OrderEditor({
  order,
  close,
  save,
  changeState,
}: {
  order: Order;
  close: () => void;
  save: (payment: Payment, units: number, reason: string) => void;
  changeState: (next: OrderState) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [payment, setPayment] = useState(order.payment);
  const [quantity, setQuantity] = useState(String(order.units));
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState<'preparing' | 'cancelled'>();
  const pending = order.state === 'pending';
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
    if (pending && !confirmation && valid && changed && reason.trim())
      save(payment, units, reason.trim());
  }

  return (
    <dialog
      ref={dialog}
      className="order-editor"
      aria-labelledby="order-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (confirmation) setConfirmation(undefined);
        else close();
      }}
    >
      <form className="backoffice-stack" onSubmit={submit}>
        <header className="orders-header">
          <h2 id="order-editor-title">Editar pedido #{order.id}</h2>
          <button type="button" aria-label="Cerrar editor" onClick={close}>
            ×
          </button>
        </header>
        <div className="backoffice-context">
          <section className="backoffice-block" aria-labelledby="order-summary">
            <h3 id="order-summary">Datos del pedido</h3>
            <p>
              <time dateTime={order.createdAt}>
                {orderDate.format(new Date(order.createdAt))}
              </time>
            </p>
          </section>
          <section
            className="backoffice-block"
            aria-labelledby="order-shipping"
          >
            <h3 id="order-shipping">Envío</h3>
            <p>{order.shipping}</p>
          </section>
        </div>
        <fieldset
          className="backoffice-block"
          disabled={!pending || !!confirmation}
        >
          <legend>Forma de pago</legend>
          <p className="order-state">{orderLabels[order.state]}</p>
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
        <section className="backoffice-block" aria-labelledby="order-products">
          <h3 id="order-products">Productos</h3>
          <p>Remera básica · Negro · Talle M</p>
          <label>
            Cantidad{' '}
            <QuantityInput
              min="1"
              step="1"
              required
              disabled={!pending || !!confirmation}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <p className="order-total">
            Total{' '}
            <output>
              {valid ? money.format(units * unitPrice + extraTotal) : '—'}
            </output>
          </p>
        </section>
        <section className="backoffice-block" aria-labelledby="order-audit">
          <h3 id="order-audit">Historial y motivos</h3>
          {pending && !confirmation && (
            <label>
              Motivo del cambio{' '}
              <textarea
                required
                maxLength={300}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
          )}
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
        </section>
        {confirmation && (
          <section className="backoffice-block" aria-live="polite">
            <h3>
              {confirmation === 'preparing'
                ? 'Verificar acreditación'
                : 'Cancelar por falta de pago'}
            </h3>
            <p>
              {confirmation === 'preparing'
                ? 'Confirmá que verificaste la acreditación del pago. En el flujo conectado, se descontará el stock reservado y el pedido pasará a preparación.'
                : 'El pedido quedará cancelado. En el flujo conectado, las unidades reservadas volverán a estar disponibles.'}
            </p>
          </section>
        )}
        <footer>
          {confirmation ? (
            <>
              <button type="button" onClick={() => setConfirmation(undefined)}>
                Volver
              </button>
              <button
                className="order-primary"
                type="button"
                onClick={() => changeState(confirmation)}
              >
                {confirmation === 'preparing'
                  ? 'Confirmar pago'
                  : 'Confirmar cancelación'}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={close}>
                Cerrar
              </button>
              {pending && (
                <>
                  <button
                    type="submit"
                    disabled={!valid || !changed || !reason.trim()}
                  >
                    Guardar cambios
                  </button>
                  <button
                    type="button"
                    disabled={changed}
                    onClick={() => setConfirmation('cancelled')}
                  >
                    Cancelar pedido
                  </button>
                  <button
                    className="order-primary"
                    type="button"
                    disabled={changed}
                    onClick={() => setConfirmation('preparing')}
                  >
                    Confirmar pago
                  </button>
                </>
              )}
              {order.state === 'preparing' &&
                (order.shipping === 'Envío por moto' ? (
                  <button
                    className="order-primary"
                    type="button"
                    onClick={() => changeState('dispatched')}
                  >
                    Registrar despacho
                  </button>
                ) : (
                  <button
                    className="order-primary"
                    type="button"
                    onClick={() => changeState('ready')}
                  >
                    Listo para retirar
                  </button>
                ))}
              {order.state === 'ready' && (
                <button
                  className="order-primary"
                  type="button"
                  onClick={() => changeState('collected')}
                >
                  Registrar retiro
                </button>
              )}
            </>
          )}
        </footer>
      </form>
    </dialog>
  );
}
