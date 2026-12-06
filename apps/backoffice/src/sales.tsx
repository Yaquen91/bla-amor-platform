import { useCallback, useEffect, useState, type FormEvent } from 'react';
import './sales.css';

type Attribute = { id: string; name: string; image?: string };
type Variant = {
  id: string;
  sku: string;
  sizeId: string;
  colorId: string;
  patternId?: string;
  counted: number;
  reserve: number;
  posReserved: number;
  priceCents?: number;
};
type Product = {
  id: string;
  name: string;
  code: string;
  priceCents: number;
  promotionalCents?: number;
  variants: Variant[];
};
type Catalog = {
  station: number | null;
  products: Product[];
  attributes: Attribute[];
};
type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
};
type Line = {
  id: string;
  product: string;
  size: string;
  color: string;
  pattern?: string;
  image?: string;
  quantity: number;
  unitCents: number;
};
type Sale = {
  id: number;
  station: number;
  seller: string;
  customerName: string;
  status: string;
  totalCents: number;
  createdAt: string;
  lines: Line[];
  payments: { id: string; method: string; cents: number }[];
};
type Role = 'pos' | 'control' | 'cashier' | 'stock';

const titles = {
  pos: 'Punto de venta',
  control: 'Punto de control',
  cashier: 'Caja',
  stock: 'Control de stock',
};
const statusLabels: Record<string, string> = {
  reserved: 'Pendiente de control',
  controlled: 'Pendiente de cobro',
  paid: 'Pagado',
  collected: 'Entregado',
  cancelled: 'Cancelado',
};
const money = (cents: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(
    cents / 100,
  );
const available = (variant: Variant) =>
  variant.counted - variant.reserve - variant.posReserved;

async function request<T>(path: string, data?: object): Promise<T> {
  const response = await fetch(
    new URL(
      '/operations/' + path,
      import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
    ),
    {
      credentials: 'include',
      cache: 'no-store',
      ...(data && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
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
        : 'No se pudo completar la operación.',
    );
  }
  return response.json() as Promise<T>;
}

type Row = { variant: Variant; product: Product; quantity: number };
const price = ({ variant, product }: Row) =>
  variant.priceCents ?? product.promotionalCents ?? product.priceCents;

export function SalesDesk({
  role,
  busy,
  signOut,
}: {
  role: Role;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [sales, setSales] = useState<Sale[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState('');
  const [product, setProduct] = useState<Product>();
  const [size, setSize] = useState('');
  const [pattern, setPattern] = useState('');
  const [selected, setSelected] = useState('');
  const [cart, setCart] = useState<Row[]>([]);
  const [seller, setSeller] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer>();
  const [newCustomer, setNewCustomer] = useState(false);
  const [draft, setDraft] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
  });
  const [ticket, setTicket] = useState<Sale>();
  const [activeId, setActiveId] = useState<number>();
  const [checked, setChecked] = useState<string[]>([]);
  const [method, setMethod] = useState('Efectivo');
  const [amount, setAmount] = useState('');
  const [verified, setVerified] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [paymentId, setPaymentId] = useState(() => crypto.randomUUID());

  const refresh = useCallback(async () => {
    const updates = [];
    if (role === 'pos' || role === 'stock')
      updates.push(request<Catalog>('catalog').then(setCatalog));
    if (role !== 'stock') updates.push(request<Sale[]>('sales').then(setSales));
    await Promise.all(updates);
  }, [role]);

  useEffect(() => {
    const load = () =>
      void refresh().catch((cause: Error) => setError(cause.message));
    load();
    const interval = window.setInterval(load, 8000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (
      role !== 'pos' ||
      customerQuery.trim().length < 2 ||
      newCustomer ||
      customer
    )
      return;
    let current = true;
    const timeout = window.setTimeout(() => {
      void request<Customer[]>(
        'customers?q=' + encodeURIComponent(customerQuery),
      )
        .then((entries) => {
          if (current) setCustomers(entries);
        })
        .catch((cause: Error) => {
          if (current) setError(cause.message);
        });
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [role, customerQuery, newCustomer, customer]);

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError('');
    try {
      await action();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ocurrió un error.');
    } finally {
      setPending(false);
    }
  }

  const attribute = (id?: string) =>
    catalog?.attributes.find((entry) => entry.id === id);
  const label = (variant: Variant) =>
    [
      attribute(variant.sizeId)?.name,
      attribute(variant.patternId)?.name,
      attribute(variant.colorId)?.name,
    ]
      .filter(Boolean)
      .join(' / ');
  const currentProduct = catalog?.products.find(({ id }) => id === product?.id);
  const variants = currentProduct?.variants ?? [];
  const sizes = [...new Set(variants.map(({ sizeId }) => sizeId))];
  const patterns = [
    ...new Set(
      variants
        .filter(({ sizeId }) => sizeId === size)
        .map(({ patternId }) => patternId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const colors = variants.filter(
    ({ sizeId, patternId }) => sizeId === size && (patternId ?? '') === pattern,
  );
  const active = sales.find(({ id }) => id === activeId);
  const balance = active
    ? active.totalCents -
      active.payments.reduce((sum, payment) => sum + payment.cents, 0)
    : 0;
  const results =
    catalog?.products.filter(({ name, variants }) =>
      [name, ...variants.map(({ sku }) => sku)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ) ?? [];

  function confirmSale(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const sale = await request<Sale>('sales', {
        requestId,
        seller,
        customerId: customer?.id,
        customer: newCustomer ? draft : undefined,
        lines: cart.map(({ variant, quantity }) => ({
          variantId: variant.id,
          quantity,
        })),
      });
      setTicket(sale);
      setRequestId(crypto.randomUUID());
      setCart([]);
      setCustomer(undefined);
      setCustomerQuery('');
      setNewCustomer(false);
      setDraft({ firstName: '', lastName: '', phone: '', email: '' });
    });
  }

  function transition(id: number, action: string, data?: object) {
    void run(async () => {
      await request('sales/' + id, { action, ...data });
      if (action === 'pay') {
        setAmount('');
        setVerified(false);
        setPaymentId(crypto.randomUUID());
      }
    });
  }

  return (
    <section
      className="orders-shell orders-content backoffice-stack sales-desk"
      data-sidebar-open="false"
    >
      <header className="sales-heading">
        <div>
          <h1>
            {titles[role]}
            {role === 'pos' && catalog?.station ? ' ' + catalog.station : ''}
          </h1>
          <p>-Bla +Amor</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void signOut()}>
          Cerrar sesión
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {role === 'pos' && (
        <>
          <div className="sales-columns">
            <section className="sales-panel">
              <h2>Productos</h2>
              <label>
                Buscar por nombre o SKU
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              {query.trim() && (
                <ul className="sales-results">
                  {results.slice(0, 20).map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setProduct(entry);
                          setSize('');
                          setPattern('');
                          setSelected('');
                        }}
                      >
                        {entry.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {currentProduct && (
                <form
                  className="sales-fields"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const variant = colors.find(({ id }) => id === selected);
                    if (!variant) return;
                    const quantity = Number(
                      new FormData(event.currentTarget).get('quantity'),
                    );
                    const previous = cart.find(
                      (row) => row.variant.id === selected,
                    );
                    if (
                      quantity + (previous?.quantity ?? 0) >
                      available(variant)
                    ) {
                      setError('La cantidad supera el stock disponible.');
                      return;
                    }
                    setError('');
                    setCart(
                      previous
                        ? cart.map((row) =>
                            row === previous
                              ? { ...row, quantity: row.quantity + quantity }
                              : row,
                          )
                        : [
                            ...cart,
                            { variant, product: currentProduct, quantity },
                          ],
                    );
                  }}
                >
                  <h3>{currentProduct.name}</h3>
                  <label>
                    Talle
                    <select
                      required
                      value={size}
                      onChange={(event) => {
                        setSize(event.target.value);
                        setPattern('');
                        setSelected('');
                      }}
                    >
                      <option value="">Seleccioná</option>
                      {sizes.map((id) => (
                        <option key={id} value={id}>
                          {attribute(id)?.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {patterns.length > 0 && (
                    <fieldset>
                      <legend>Estampado</legend>
                      <div className="sales-patterns">
                        {patterns.map((id) => (
                          <button
                            type="button"
                            key={id}
                            aria-pressed={pattern === id}
                            onClick={() => {
                              setPattern(id);
                              setSelected('');
                            }}
                          >
                            {attribute(id)?.image && (
                              <img src={attribute(id)?.image} alt="" />
                            )}
                            {attribute(id)?.name}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <label>
                    Color
                    <select
                      required
                      value={selected}
                      onChange={(event) => setSelected(event.target.value)}
                    >
                      <option value="">Seleccioná</option>
                      {colors.map((variant) => (
                        <option
                          key={variant.id}
                          value={variant.id}
                          disabled={available(variant) <= 0}
                        >
                          {attribute(variant.colorId)?.name} ·{' '}
                          {available(variant)} disponibles
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cantidad
                    <input
                      name="quantity"
                      type="number"
                      min="1"
                      max="10000"
                      defaultValue="1"
                      required
                    />
                  </label>
                  <button type="submit" disabled={!selected || pending}>
                    Agregar al pedido
                  </button>
                </form>
              )}
            </section>
            <form className="sales-panel sales-fields" onSubmit={confirmSale}>
              <h2>Venta en curso</h2>
              <p>
                {cart.reduce((sum, row) => sum + row.quantity, 0)} prendas ·{' '}
                {cart.length} variantes ·{' '}
                {money(
                  cart.reduce((sum, row) => sum + row.quantity * price(row), 0),
                )}
              </p>
              {cart.map((row) => (
                <div key={row.variant.id} className="sales-line">
                  <div>
                    <strong>{row.product.name}</strong>
                    <br />
                    {label(row.variant)}
                  </div>
                  <label>
                    Cantidad
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      required
                      value={row.quantity || ''}
                      onChange={(event) =>
                        setCart(
                          cart.map((entry) =>
                            entry === row
                              ? { ...row, quantity: Number(event.target.value) }
                              : entry,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCart(cart.filter((entry) => entry !== row))
                    }
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <h3>Cliente</h3>
              <p>
                {customer
                  ? customer.firstName + ' ' + customer.lastName
                  : newCustomer
                    ? 'Nuevo cliente'
                    : 'Cliente general'}
              </p>
              {customer || newCustomer ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomer(undefined);
                    setNewCustomer(false);
                    setCustomerQuery('');
                  }}
                >
                  Usar Cliente general
                </button>
              ) : (
                <>
                  <label>
                    Buscar cliente por nombre, teléfono o correo
                    <input
                      value={customerQuery}
                      onChange={(event) => {
                        setCustomerQuery(event.target.value);
                        setCustomers([]);
                      }}
                    />
                  </label>
                  <ul className="sales-results">
                    {customers.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomer(entry);
                            setCustomers([]);
                          }}
                        >
                          {entry.firstName} {entry.lastName} ·{' '}
                          {entry.email ?? entry.phone}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerQuery('');
                      setCustomers([]);
                      setNewCustomer(true);
                    }}
                  >
                    Registrar cliente
                  </button>
                </>
              )}
              {newCustomer &&
                Object.entries({
                  firstName: 'Nombre',
                  lastName: 'Apellido',
                  phone: 'Teléfono',
                  email: 'Correo',
                }).map(([field, title]) => (
                  <label key={field}>
                    {title}
                    <input
                      type={
                        field === 'email'
                          ? 'email'
                          : field === 'phone'
                            ? 'tel'
                            : 'text'
                      }
                      required={field === 'firstName' || field === 'lastName'}
                      value={draft[field as keyof typeof draft]}
                      onChange={(event) =>
                        setDraft({ ...draft, [field]: event.target.value })
                      }
                    />
                  </label>
                ))}
              <label>
                Nombre de la vendedora
                <input
                  required
                  maxLength={100}
                  value={seller}
                  onChange={(event) => setSeller(event.target.value)}
                />
              </label>
              <button
                className="primary-button"
                type="submit"
                disabled={pending || !cart.length || !catalog?.station}
              >
                Confirmar y reservar stock
              </button>
            </form>
          </div>
          <section className="sales-panel">
            <h2>Tickets de este punto</h2>
            {sales.map((sale) => (
              <div className="sales-line" key={sale.id}>
                <span>
                  #{sale.id} · {statusLabels[sale.status]} ·{' '}
                  {money(sale.totalCents)}
                </span>
                <button onClick={() => setTicket(sale)}>Ver ticket</button>
              </div>
            ))}
            {ticket && (
              <div className="sales-line">
                <strong>Ticket #{ticket.id}</strong>
                <button onClick={() => window.print()}>
                  Imprimir comanda 80 mm
                </button>
                {sales.find(({ id }) => id === ticket.id)?.status ===
                  'reserved' && (
                  <button
                    disabled={pending}
                    onClick={() => {
                      if (
                        window.confirm(
                          '¿Cancelar este ticket y liberar la reserva?',
                        )
                      )
                        transition(ticket.id, 'cancel');
                    }}
                  >
                    Cancelar ticket
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
      {(role === 'control' || role === 'cashier') && (
        <div className="sales-columns">
          <section className="sales-panel">
            <h2>Tickets pendientes</h2>
            {sales.length === 0 && <p>No hay tickets pendientes.</p>}
            <ul className="sales-results">
              {sales.map((sale) => (
                <li key={sale.id}>
                  <button
                    aria-pressed={activeId === sale.id}
                    onClick={() => {
                      setActiveId(sale.id);
                      setChecked([]);
                      setAmount('');
                      setVerified(false);
                      setPaymentId(crypto.randomUUID());
                    }}
                  >
                    #{sale.id} · POS {sale.station} ·{' '}
                    {statusLabels[sale.status]} · {money(sale.totalCents)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {active && (
            <section className="sales-panel sales-fields">
              <h2>Ticket #{active.id}</h2>
              <p>
                {active.customerName} · {active.seller}
              </p>
              {role === 'control' ? (
                <>
                  <ControlMatrix
                    sale={active}
                    checked={checked}
                    setChecked={setChecked}
                  />
                  <button onClick={() => setTicket(active)}>
                    Preparar ticket matriz de 80 mm
                  </button>
                  {ticket?.id === active.id && (
                    <button onClick={() => window.print()}>
                      Imprimir matriz
                    </button>
                  )}
                  <button
                    disabled={pending || checked.length !== active.lines.length}
                    onClick={() =>
                      transition(active.id, 'control', { checked })
                    }
                  >
                    Confirmar control y enviar a Caja
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Total {money(active.totalCents)} · Saldo {money(balance)}
                  </p>
                  {active.payments.map((payment) => (
                    <p key={payment.id}>
                      {payment.method} · {money(payment.cents)}
                    </p>
                  ))}
                  {active.status === 'paid' ? (
                    <button
                      disabled={pending}
                      onClick={() => transition(active.id, 'collect')}
                    >
                      Registrar entrega
                    </button>
                  ) : (
                    <form
                      className="sales-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        transition(active.id, 'pay', {
                          paymentId,
                          method,
                          cents: Math.round(Number(amount) * 100),
                          verified,
                        });
                      }}
                    >
                      <label>
                        Método de pago
                        <select
                          value={method}
                          onChange={(event) => {
                            setMethod(event.target.value);
                            setVerified(false);
                          }}
                        >
                          <option>Efectivo</option>
                          <option>Transferencia</option>
                          <option>Depósito</option>
                        </select>
                      </label>
                      <label>
                        Importe en ARS
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={balance / 100}
                          value={amount}
                          onChange={(event) => setAmount(event.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setAmount((balance / 100).toFixed(2))}
                      >
                        Usar saldo completo
                      </button>
                      {method !== 'Efectivo' && (
                        <label>
                          <input
                            type="checkbox"
                            required
                            checked={verified}
                            onChange={(event) =>
                              setVerified(event.target.checked)
                            }
                          />{' '}
                          Confirmé la acreditación en Cucuru o en el banco
                        </label>
                      )}
                      <button disabled={pending}>Registrar pago</button>
                      {active.payments.length === 0 && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            if (
                              window.confirm(
                                '¿Cancelar este ticket y liberar la reserva?',
                              )
                            )
                              transition(active.id, 'cancel');
                          }}
                        >
                          Cancelar ticket
                        </button>
                      )}
                    </form>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}
      {role === 'stock' && (
        <section className="sales-panel">
          <label>
            Buscar por nombre o SKU
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="sales-table">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Variante</th>
                  <th>Físico</th>
                  <th>Respaldo</th>
                  <th>Reservado POS</th>
                  <th>Disponible</th>
                  <th>Actualizar conteo</th>
                </tr>
              </thead>
              <tbody>
                {results.flatMap((entry) =>
                  entry.variants.map((variant) => (
                    <tr key={variant.id}>
                      <td>{entry.name}</td>
                      <td>
                        {label(variant)}
                        <br />
                        {variant.sku}
                      </td>
                      <td>{variant.counted}</td>
                      <td>{variant.reserve}</td>
                      <td>{variant.posReserved}</td>
                      <td>{available(variant)}</td>
                      <td>
                        <form
                          className="sales-fields"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const data = new FormData(event.currentTarget);
                            void run(async () => {
                              await request('stock/' + variant.id, {
                                counted: Number(data.get('counted')),
                                note: data.get('note'),
                              });
                            });
                          }}
                        >
                          <input
                            key={variant.counted}
                            aria-label="Nuevo conteo"
                            name="counted"
                            type="number"
                            min="0"
                            max="1000000"
                            defaultValue={variant.counted}
                            required
                          />
                          <input
                            aria-label="Motivo"
                            name="note"
                            placeholder="Motivo"
                            maxLength={150}
                            required
                          />
                          <button disabled={pending}>Guardar</button>
                        </form>
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {ticket && (
        <article className="sales-print">
          <h1>-Bla +Amor</h1>
          <h2>
            Ticket #{ticket.id} · POS {ticket.station}
          </h2>
          <p>
            {new Date(ticket.createdAt).toLocaleString('es-AR')}
            <br />
            Vendedora: {ticket.seller}
            <br />
            {ticket.customerName}
          </p>
          {role === 'control' ? (
            <ControlMatrix sale={ticket} />
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Prenda</th>
                    <th>Cant.</th>
                    <th>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {ticket.lines.map((line) => (
                    <tr key={line.id}>
                      <td>
                        {line.product}
                        <br />
                        {[line.size, line.pattern, line.color]
                          .filter(Boolean)
                          .join(' / ')}
                      </td>
                      <td>{line.quantity}</td>
                      <td>{money(line.quantity * line.unitCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>Total {money(ticket.totalCents)}</p>
            </>
          )}
        </article>
      )}
    </section>
  );
}

function groupLines(lines: Line[], keyOf: (line: Line) => string) {
  const groups = new Map<string, Line[]>();
  for (const line of lines) {
    const key = keyOf(line);
    const group = groups.get(key);
    if (group) group.push(line);
    else groups.set(key, [line]);
  }
  return groups;
}

function ControlMatrix({
  sale,
  checked,
  setChecked,
}: {
  sale: Sale;
  checked?: string[];
  setChecked?: (ids: string[]) => void;
}) {
  const groups = groupLines(sale.lines, (line) => line.product);
  return (
    <div className="sales-table">
      {[...groups].map(([product, lines]) => {
        const sizes = [...new Set(lines.map(({ size }) => size))];
        const rows = groupLines(lines, (line) =>
          JSON.stringify([line.pattern, line.color]),
        );
        return (
          <table key={product}>
            <caption>{product}</caption>
            <thead>
              <tr>
                <th>Variante</th>
                {sizes.map((size) => (
                  <th key={size}>{size}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].map(([key, entries]) => (
                <tr key={key}>
                  <th>
                    {entries[0]?.image && (
                      <img src={entries[0]?.image} alt="" />
                    )}
                    {[entries[0]?.pattern, entries[0]?.color]
                      .filter(Boolean)
                      .join(' / ')}
                  </th>
                  {sizes.map((size) => {
                    const line = entries.find((entry) => entry.size === size);
                    return (
                      <td key={size}>
                        {line ? (
                          <>
                            {line.quantity}
                            {checked && setChecked && (
                              <input
                                type="checkbox"
                                aria-label={
                                  'Controlar ' +
                                  product +
                                  ' ' +
                                  size +
                                  ' ' +
                                  line.color
                                }
                                checked={checked.includes(line.id)}
                                onChange={(event) =>
                                  setChecked(
                                    event.target.checked
                                      ? [...checked, line.id]
                                      : checked.filter((id) => id !== line.id),
                                  )
                                }
                              />
                            )}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
