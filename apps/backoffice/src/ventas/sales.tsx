import { groupLines } from '../compartido/group-lines';
import { SalePayments } from './sale-payments';
import { BusyLabel, LoadingStatus } from '../compartido/backoffice-feedback';
import { deliveryLabels } from './delivery-status';
import { BackofficePagination } from '../compartido/backoffice-pagination';
import { BackofficeSelect } from '../compartido/backoffice-select';
import { flushSync } from 'react-dom';
import ticketLogo from './pos-ticket-logo.png';
import { ProductActionIcon } from '../productos/product-manager';
import { QuantityInput } from '../compartido/quantity-input';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import './sales.css';

type Attribute = {
  id: string;
  name: string;
  image?: string;
  hex?: string | null;
};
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
  variant?: { productId: string };
  size: string;
  color: string;
  pattern?: string;
  image?: string;
  quantity: number;
  unitCents: number;
};
type SaleRevision = {
  id: string;
  action: string;
  actorName: string;
  reason: string;
  createdAt: string;
  changes: { sku: string; product: string; from: number; to: number }[];
};

export type Sale = {
  revisions?: SaleRevision[];
  id: number;
  station: number;
  channel?: 'pos' | 'tiktok';
  seller: string;
  customerName: string;
  issuerEmail?: string | null;
  status: string;
  deliveryStatus?: string | null;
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
  awaiting_transfer: 'Pendiente de pago',
  discrepancy: 'Con diferencia',
  reserved: 'Pendiente de cobro',
  issued: 'Emitido',
  controlled: 'Pendiente de cobro',
  paid: 'Pagado',
  collected: 'Entregado',
  cancelled: 'Cancelado',
};
const canFinalizeTikTok = (sale: Sale) =>
  sale.channel === 'tiktok' &&
  ['awaiting_transfer', 'reserved', 'controlled'].includes(sale.status);
const saleStatus = (sale: Sale) =>
  sale.channel === 'tiktok' && sale.status === 'controlled'
    ? 'Pagado · Pendiente de cierre'
    : statusLabels[sale.status];
const money = (cents: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(
    cents / 100,
  );
const available = (variant: Variant) =>
  variant.counted - variant.reserve - variant.posReserved;

export async function request<T>(path: string, data?: object): Promise<T> {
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

function colorChipStyle(hex?: string | null) {
  const backgroundColor = hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#F4EDEF';
  const channels = [1, 3, 5].map((index) => {
    const value =
      Number.parseInt(backgroundColor.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const [red = 0, green = 0, blue = 0] = channels;
  const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  return { backgroundColor, color: luminance > 0.179 ? '#000' : '#fff' };
}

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
  const [searchOpen, setSearchOpen] = useState(false);
  const [product, setProduct] = useState<Product>();
  const [size, setSize] = useState('');
  const [pattern, setPattern] = useState('');
  const [selected, setSelected] = useState('');
  const [cart, setCart] = useState<Row[]>([]);
  const cartEditor = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Row>();
  const [editSize, setEditSize] = useState('');
  const [editPattern, setEditPattern] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editError, setEditError] = useState('');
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
  const [selectedTicket, setTicket] = useState<Sale>();
  const ticket =
    sales.find(({ id }) => id === selectedTicket?.id) ?? selectedTicket;
  const cancelTicketDialog = useRef<HTMLDialogElement>(null);
  const ticketDetailDialog = useRef<HTMLDialogElement>(null);
  const [ticketDetailOpen, setTicketDetailOpen] = useState(false);
  const [channel, setChannel] = useState<'pos' | 'tiktok'>('pos');
  const transferDialog = useRef<HTMLDialogElement>(null);
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const reserveDialog = useRef<HTMLDialogElement>(null);
  const printTicketDialog = useRef<HTMLDialogElement>(null);
  const productSearch = useRef<HTMLInputElement>(null);
  const [latestSale, setLatestSale] = useState<Sale>();
  const [defaultMatrix, setDefaultMatrix] = useState(true);
  const [matrixOverride, setMatrixOverride] = useState<boolean>();
  const includeMatrix = matrixOverride ?? defaultMatrix;
  const [printJob, setPrintJob] = useState<{
    sale: Sale;
    format: 'customer' | 'cashier' | 'matrix' | 'batch';
    matrix: boolean;
  }>();

  useEffect(() => {
    if (role !== 'pos') return;
    let current = true;
    void request<{ includeMatrix: boolean }>('print-settings')
      .then((settings) => {
        if (current) setDefaultMatrix(settings.includeMatrix);
      })
      .catch(() => {
        if (current) setDefaultMatrix(true);
      });
    return () => {
      current = false;
    };
  }, [role]);

  async function printSale(
    sale: Sale,
    format: 'customer' | 'cashier' | 'matrix' | 'batch',
  ) {
    setError('');
    let current: Sale;
    try {
      current = await request<Sale>('sales/' + sale.id + '/print');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'No se pudo preparar el ticket.',
      );
      return;
    }
    flushSync(() =>
      setPrintJob({ sale: current, format, matrix: includeMatrix }),
    );
    const job = document.querySelector('.pos-print-job');
    if (!job) return;
    await Promise.all([
      document.fonts.ready,
      ...Array.from(job.querySelectorAll('img'), (image) =>
        image.decode().catch(() => undefined),
      ),
    ]);
    if (printTicketDialog.current?.open) printTicketDialog.current.close();
    window.print();
  }
  const controlTicketHeading = useRef<HTMLHeadingElement>(null);
  const controlDialog = useRef<HTMLDialogElement>(null);
  const differenceDialog = useRef<HTMLDialogElement>(null);
  const [reportedDifference, setReportedDifference] = useState<number>();
  const [reviewMode, setReviewMode] = useState<'' | 'digital' | 'paper'>('');
  const [controlNotice, setControlNotice] = useState('');
  const [activeId, setActiveId] = useState<number>();
  const [checked, setChecked] = useState<string[]>([]);
  const [method, setMethod] = useState('Efectivo');
  const [amount, setAmount] = useState('');
  const [verified, setVerified] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [paymentId, setPaymentId] = useState(() => crypto.randomUUID());

  const [queuePage, setQueuePage] = useState(1);
  const [ticketQuery, setTicketQuery] = useState('');
  const [queue, setQueue] = useState<{
    sales: Sale[];
    total: number;
    page: number;
    key: string;
  }>();
  const [deliveryQueue, setDeliveryQueue] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [deliveryNotice, setDeliveryNotice] = useState('');
  async function handOver(id: number, status: string) {
    await run(async () => {
      const result = await request<{ changed: number[] }>('deliveries', {
        ids: [id],
        status,
        note: deliveryNote,
      });
      if (!result.changed.length)
        throw new Error(
          'El ticket ya no admite este cambio. Revisá su estado.',
        );
      setDeliveryNotice('Ticket #' + id + ' · ' + deliveryLabels[status]);
      setActiveId(undefined);
      setDeliveryNote('');
      const updated = await request<{
        sales: Sale[];
        total: number;
        page: number;
      }>(queuePath + queueKey);
      setQueue({ ...updated, key: queueKey });
    });
  }
  const queueKey = new URLSearchParams({
    page: String(queuePage),
    ticket: ticketQuery.trim(),
    delivery: deliveryQueue,
  }).toString();
  const queuePath = role === 'cashier' ? 'cashier-queue?' : 'control-queue?';
  const controlQueue = queue?.key === queueKey ? queue : undefined;

  useEffect(() => {
    if (role !== 'control' && role !== 'cashier') return;
    let current = true;
    const load = () =>
      void request<{ sales: Sale[]; total: number; page: number }>(
        queuePath + queueKey,
      )
        .then((result) => {
          if (current) setQueue({ ...result, key: queueKey });
        })
        .catch((cause: Error) => {
          if (current) setError(cause.message);
        });
    const timeout = window.setTimeout(load, 180);
    const interval = window.setInterval(load, 8000);
    return () => {
      current = false;
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [role, queueKey, queuePath]);
  const refresh = useCallback(async () => {
    const updates = [];
    if (role === 'pos' || role === 'stock')
      updates.push(request<Catalog>('catalog').then(setCatalog));
    if (role === 'pos') updates.push(request<Sale[]>('sales').then(setSales));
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

  const [success, setSuccess] = useState('');

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError('');
    setSuccess('');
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
  const active = (
    role === 'control' || role === 'cashier'
      ? (controlQueue?.sales ?? [])
      : sales
  ).find(({ id }) => id === activeId);
  const controlTicketId = role === 'control' ? active?.id : undefined;
  useEffect(() => {
    if (
      controlTicketId === undefined ||
      !window.matchMedia('(max-width: 900px)').matches
    )
      return;
    const heading = controlTicketHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }, [controlTicketId]);
  const holdNote = active?.revisions
    ?.filter((entry) => entry.action === 'delivery:ready_handover:hold')
    .at(-1)?.reason;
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

  const editingProduct = catalog?.products.find(
    ({ id }) => id === editing?.product.id,
  );
  const editVariants = editingProduct?.variants ?? [];
  const editSizes = [...new Set(editVariants.map(({ sizeId }) => sizeId))];
  const editPatterns = [
    ...new Set(
      editVariants
        .filter(({ sizeId }) => sizeId === editSize)
        .map(({ patternId }) => patternId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const editColors = editVariants.filter(
    ({ sizeId, patternId }) =>
      sizeId === editSize && (patternId ?? '') === editPattern,
  );
  const editVariant = editColors.find(({ colorId }) => colorId === editColor);

  function saveCartRow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !editingProduct || !editVariant) return;
    const quantity = Number(new FormData(event.currentTarget).get('quantity'));
    const duplicate = cart.find(
      (row) => row !== editing && row.variant.id === editVariant.id,
    );
    const total = quantity + (duplicate?.quantity ?? 0);
    if (total > available(editVariant) || total > 10000) {
      setEditError(
        'La cantidad total de esta variante supera el stock disponible o el límite por variante.',
      );
      return;
    }
    setCart(
      cart
        .filter((row) => row !== duplicate)
        .map((row) =>
          row === editing
            ? {
                product: editingProduct,
                variant: editVariant,
                quantity: total,
              }
            : row,
        ),
    );
    cartEditor.current?.close();
  }
  function confirmSale(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const sale = await request<Sale>('sales', {
        requestId,
        channel,
        seller,
        customerId: customer?.id,
        customer: newCustomer ? draft : undefined,
        lines: cart.map(({ variant, quantity }) => ({
          variantId: variant.id,
          quantity,
        })),
      });
      setTicket(sale);
      setSales((previous) => [
        sale,
        ...previous.filter(({ id }) => id !== sale.id),
      ]);
      setSuccess(
        sale.status === 'awaiting_transfer'
          ? 'Reserva #' + sale.id + ' confirmada. Quedó pendiente de pago.'
          : 'Venta #' +
              sale.id +
              ' confirmada. Stock descontado. Ya podés imprimir.',
      );
      setLatestSale(sale.status === 'awaiting_transfer' ? undefined : sale);
      setMatrixOverride(undefined);
      setQuery('');
      setSearchOpen(false);
      setProduct(undefined);
      setSize('');
      setPattern('');
      setSelected('');
      setSeller('');
      reserveDialog.current?.close();
      if (sale.status === 'awaiting_transfer') productSearch.current?.focus();
      else printTicketDialog.current?.showModal();
      setRequestId(crypto.randomUUID());
      setCart([]);
      setCustomer(undefined);
      setCustomerQuery('');
      setNewCustomer(false);
      setDraft({ firstName: '', lastName: '', phone: '', email: '' });
    });
  }

  function openTikTokFinalization(sale: Sale) {
    setError('');
    setTransferConfirmed(false);
    flushSync(() => setTicket(sale));
    transferDialog.current?.showModal();
  }

  function transition(id: number, action: string, data?: object) {
    void run(async () => {
      const updatedSale = await request<Sale>('sales/' + id, {
        action,
        ...data,
      });
      if (action === 'finalize-tiktok')
        setSuccess(
          'Venta TikTok #' + id + ' finalizada. Pendiente de preparación.',
        );
      if (action === 'pay')
        setSuccess(
          updatedSale.status === 'paid'
            ? 'Cobro del ticket #' +
                id +
                ' registrado. Listo para entregar en Control.'
            : 'Pago parcial del ticket #' + id + ' registrado.',
        );
      if (action === 'finalize-prepaid')
        setSuccess('Ticket #' + id + ' finalizado. Pendiente de preparación.');
      if (action === 'cancel')
        setSuccess('Ticket #' + id + ' cancelado. Stock liberado.');
      if (action === 'finalize-tiktok') transferDialog.current?.close();
      if (action === 'cancel') cancelTicketDialog.current?.close();
      if (action === 'cancel')
        setLatestSale((previous) =>
          previous?.id === id ? undefined : previous,
        );
      if (action === 'finalize-tiktok' || action === 'cancel') {
        setSales((previous) =>
          previous.map((sale) => (sale.id === id ? updatedSale : sale)),
        );
        setTicket((previous) => (previous?.id === id ? updatedSale : previous));
      }
      if (action === 'control' || action === 'report-difference') {
        if (action === 'control') {
          controlDialog.current?.close();
          setControlNotice(
            updatedSale.status === 'paid'
              ? 'Ticket #' + id + ' controlado. Listo para entregar.'
              : 'Ticket #' + id + ' controlado. Pendiente de cobro.',
          );
          setReportedDifference(undefined);
        } else {
          differenceDialog.current?.close();
          setReportedDifference(id);
          setControlNotice('');
        }
        setActiveId(undefined);
        setQueue(
          (previous) =>
            previous && {
              ...previous,
              sales: previous.sales.filter((sale) => sale.id !== id),
              total: Math.max(0, previous.total - 1),
            },
        );
        const updated = await request<{
          sales: Sale[];
          total: number;
          page: number;
        }>(queuePath + queueKey);
        setQueue({ ...updated, key: queueKey });
      }
      if (action === 'confirm-external-payment') {
        setControlNotice(
          'Cobro del ticket #' + id + ' confirmado. Listo para entregar.',
        );
        setActiveId(undefined);
        setTicketQuery('');
        setQueuePage(1);
        setDeliveryQueue('ready');
      }
      if (role === 'cashier') {
        const updated = await request<{
          sales: Sale[];
          total: number;
          page: number;
        }>(queuePath + queueKey);
        setQueue({ ...updated, key: queueKey });
      }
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
      {success && !ticketDetailOpen && (
        <p className="backoffice-success" role="status">
          {success}
        </p>
      )}
      {role === 'control' && reportedDifference !== undefined && (
        <p className="backoffice-success" role="status">
          Diferencia informada en el ticket{' '}
          <strong>#{reportedDifference}</strong>. Quedó pendiente de revisión en
          Administración.
        </p>
      )}
      {role === 'control' && controlNotice && (
        <p className="backoffice-success" role="status">
          {controlNotice}
        </p>
      )}
      {role === 'pos' && (
        <>
          <div className="sales-columns">
            <section className="sales-panel">
              <h2>Productos</h2>
              <div
                className="sales-product-search"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    setSearchOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && searchOpen) {
                    event.currentTarget.querySelector('input')?.focus();
                    setSearchOpen(false);
                  }
                }}
              >
                <label>
                  Buscar por nombre o SKU
                  <input
                    type="search"
                    ref={productSearch}
                    autoComplete="off"
                    value={query}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setSearchOpen(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown' && searchOpen) {
                        const firstResult = event.currentTarget
                          .closest('.sales-product-search')
                          ?.querySelector('button');
                        if (firstResult) {
                          event.preventDefault();
                          firstResult.focus();
                        }
                      }
                    }}
                  />
                </label>
                {searchOpen && query.trim() && (
                  <div className="sales-search-dropdown">
                    {results.length ? (
                      <ul aria-label="Resultados de productos">
                        {results.map((entry) => (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setProduct(entry);
                                const allSizes = [
                                  ...new Set(
                                    entry.variants.map(({ sizeId }) => sizeId),
                                  ),
                                ];
                                const availableSizes = [
                                  ...new Set(
                                    entry.variants
                                      .filter(
                                        (variant) => available(variant) > 0,
                                      )
                                      .map(({ sizeId }) => sizeId),
                                  ),
                                ];
                                setSize(
                                  allSizes.length === 1
                                    ? (allSizes[0] ?? '')
                                    : availableSizes.length === 1
                                      ? (availableSizes[0] ?? '')
                                      : '',
                                );
                                setPattern('');
                                setSelected('');
                                setQuery('');
                                setSearchOpen(false);
                              }}
                            >
                              {entry.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p role="status">No se encontraron productos.</p>
                    )}
                  </div>
                )}
              </div>
              {currentProduct && (
                <form
                  className="sales-fields sales-product-form"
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
                  <fieldset className="sales-variant-group">
                    <legend>Talle</legend>
                    <div className="sales-variant-chips sales-size-chips">
                      {sizes.map((id) => {
                        const name = attribute(id)?.name ?? '';
                        return (
                          <button
                            type="button"
                            key={id}
                            className={
                              name.length <= 3 ? 'sales-size-circle' : undefined
                            }
                            aria-pressed={size === id}
                            onClick={() => {
                              if (size === id) return;
                              setSize(id);
                              setPattern('');
                              setSelected('');
                            }}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                  {patterns.length > 0 && (
                    <fieldset className="sales-variant-group">
                      <legend>Estampado</legend>
                      <div className="sales-variant-chips sales-patterns">
                        {patterns.map((id) => (
                          <button
                            type="button"
                            key={id}
                            aria-pressed={pattern === id}
                            onClick={() => {
                              if (pattern === id) return;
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
                  {colors.length > 0 && (
                    <fieldset className="sales-variant-group">
                      <legend>Color</legend>
                      <div className="sales-variant-chips sales-color-chips">
                        {colors.map((variant) => {
                          const color = attribute(variant.colorId);
                          const stock = Math.max(0, available(variant));
                          const name = color?.name ?? 'Color';
                          const stockLabel = stock
                            ? stock + ' en stock'
                            : 'Sin stock';
                          return (
                            <button
                              type="button"
                              key={variant.id}
                              style={colorChipStyle(color?.hex)}
                              aria-label={name + ', ' + stockLabel}
                              aria-pressed={selected === variant.id}
                              disabled={!stock}
                              onClick={() => setSelected(variant.id)}
                            >
                              {name}
                              <span
                                className="sales-stock-badge"
                                aria-hidden="true"
                              >
                                {stock}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                  <label>
                    Cantidad
                    <QuantityInput
                      name="quantity"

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
            <form
              className="sales-panel sales-fields"
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                reserveDialog.current?.showModal();
              }}
            >
              <h2>Venta en curso</h2>
              <BackofficeSelect
                label="Canal de venta"
                value={channel}
                onChange={(value) =>
                  setChannel(value === 'tiktok' ? 'tiktok' : 'pos')
                }
                disabled={pending}
                options={[
                  { value: 'pos', label: 'Punto de venta' },
                  { value: 'tiktok', label: 'TikTok Live' },
                ]}
              />
              <p>
                {cart.reduce((sum, row) => sum + row.quantity, 0)} prendas ·{' '}
                {cart.length} variantes ·{' '}
                {money(
                  cart.reduce((sum, row) => sum + row.quantity * price(row), 0),
                )}
              </p>
              {cart.length > 0 && (
                <ul
                  className="sales-cart-list"
                  aria-label="Productos de la venta"
                  tabIndex={0}
                >
                  {cart.map((row) => (
                    <li key={row.variant.id} className="sales-cart-row">
                      <div>
                        <strong>{row.product.name}</strong>
                        <br />
                        {label(row.variant)}
                      </div>
                      <span>
                        {row.quantity}{' '}
                        {row.quantity === 1 ? 'unidad' : 'unidades'}
                      </span>
                      <div className="sales-cart-actions">
                        <button
                          type="button"
                          aria-label={
                            'Editar ' +
                            row.product.name +
                            ' ' +
                            label(row.variant)
                          }
                          title="Editar"
                          onClick={() => {
                            setEditing(row);
                            setEditSize(row.variant.sizeId);
                            setEditPattern(row.variant.patternId ?? '');
                            setEditColor(row.variant.colorId);
                            setEditError('');
                            cartEditor.current?.showModal();
                          }}
                        >
                          <ProductActionIcon name="edit" />
                        </button>
                        <button
                          type="button"
                          aria-label={
                            'Eliminar ' +
                            row.product.name +
                            ' ' +
                            label(row.variant)
                          }
                          title="Eliminar"
                          onClick={() =>
                            setCart(cart.filter((entry) => entry !== row))
                          }
                        >
                          <ProductActionIcon name="delete" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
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
              <div className="sales-cart-actions">
                {' '}
                <button
                  className="primary-button"
                  type="submit"
                  disabled={pending || !cart.length || !catalog?.station}
                >
                  {channel === 'tiktok'
                    ? 'Guardar reserva de TikTok'
                    : 'Confirmar venta'}
                </button>
                {channel === 'pos' && (
                  <button
                    type="button"
                    disabled={!latestSale || pending}
                    onClick={() => {
                      if (latestSale) void printSale(latestSale, 'batch');
                    }}
                  >
                    {latestSale
                      ? 'Imprimir ticket #' + latestSale.id
                      : 'Imprimir ticket'}
                  </button>
                )}
              </div>
              {channel === 'pos' && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={includeMatrix}
                      onChange={(event) =>
                        setMatrixOverride(event.target.checked)
                      }
                    />{' '}
                    Incluir matriz para Control
                  </label>
                  {latestSale && (
                    <p className="sales-print-copies">
                      1.º Copia para Caja · 2.º Duplicado
                      {includeMatrix && ' + matriz de Control'}
                    </p>
                  )}
                </>
              )}
            </form>
          </div>
          <section className="sales-panel">
            <h2>Tickets de este punto</h2>
            {sales.map((sale) => (
              <div className="sales-line" key={sale.id}>
                <span>
                  #{sale.id} · {saleStatus(sale)} · {money(sale.totalCents)}
                </span>
                {sale.channel === 'tiktok' && (
                  <span>
                    TikTok Live · Reserva {controlDate(sale.createdAt)} ·{' '}
                    {sale.customerName}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccess('');
                    setTicket(sale);
                    setTicketDetailOpen(true);
                    ticketDetailDialog.current?.showModal();
                  }}
                >
                  {sale.status === 'awaiting_transfer'
                    ? 'Ver reserva'
                    : 'Ver ticket'}
                </button>
                {canFinalizeTikTok(sale) && (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={pending}
                    onClick={() => openTikTokFinalization(sale)}
                  >
                    Finalizar venta
                  </button>
                )}
              </div>
            ))}
            <dialog
              ref={ticketDetailDialog}
              className="sales-cart-editor sales-summary-detail"
              aria-labelledby="pos-ticket-detail-title"
              onClose={(event) => {
                if (event.target === event.currentTarget) {
                  setTicketDetailOpen(false);
                  setTicket(undefined);
                }
              }}
              onCancel={(event) => {
                if (pending) event.preventDefault();
              }}
            >
              {ticket && (
                <section className="sales-panel sales-fields">
                  <div className="sales-heading">
                    <h2 id="pos-ticket-detail-title">Ticket #{ticket.id}</h2>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => ticketDetailDialog.current?.close()}
                    >
                      Cerrar detalle
                    </button>
                  </div>
                  <p>
                    {saleStatus(ticket)} · {ticket.customerName} ·{' '}
                    <strong>{money(ticket.totalCents)}</strong>
                  </p>
                  {success && ticketDetailOpen && (
                    <p className="backoffice-success" role="status">
                      {success}
                    </p>
                  )}
                  <div className="sales-table">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Producto y variante</th>
                          <th scope="col">Cantidad</th>
                          <th scope="col">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ticket.lines.map((line) => (
                          <tr key={line.id}>
                            <td>
                              <strong>{line.product}</strong>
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
                  </div>
                  {error && <p role="alert">{error}</p>}
                  <div className="sales-cart-actions">
                    {canFinalizeTikTok(ticket) && (
                      <button
                        type="button"
                        className="primary-button"
                        disabled={pending}
                        onClick={() => openTikTokFinalization(ticket)}
                      >
                        Finalizar venta
                      </button>
                    )}
                    {ticket.channel !== 'tiktok' &&
                      ticket.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => void printSale(ticket, 'batch')}
                        >
                          Reimprimir ticket
                        </button>
                      )}
                    {['issued', 'reserved', 'awaiting_transfer'].includes(
                      ticket.status,
                    ) &&
                      !ticket.payments.length && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            setError('');
                            cancelTicketDialog.current?.showModal();
                          }}
                        >
                          {ticket.status === 'awaiting_transfer'
                            ? 'Cancelar reserva'
                            : 'Cancelar ticket'}
                        </button>
                      )}
                  </div>
                  <dialog
                    className="sales-cart-editor"
                    ref={cancelTicketDialog}
                    aria-labelledby="pos-cancel-title"
                    onCancel={(event) => {
                      if (pending) event.preventDefault();
                    }}
                  >
                    <form
                      className="sales-panel sales-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (
                          !pending &&
                          ['issued', 'reserved', 'awaiting_transfer'].includes(
                            ticket.status,
                          ) &&
                          !ticket.payments.length
                        )
                          transition(ticket.id, 'cancel');
                      }}
                    >
                      <h2 id="pos-cancel-title">
                        Cancelar ticket #{ticket.id}
                      </h2>
                      <p>
                        Las prendas reservadas volverán a estar disponibles y el
                        ticket quedará como cancelado en el historial.
                      </p>
                      {error && <p role="alert">{error}</p>}
                      {error && <p role="alert">{error}</p>}
                      <div className="sales-cart-actions">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => cancelTicketDialog.current?.close()}
                        >
                          Volver
                        </button>
                        <button
                          type="submit"
                          className="primary-button"
                          disabled={
                            pending ||
                            ![
                              'issued',
                              'reserved',
                              'awaiting_transfer',
                            ].includes(ticket.status) ||
                            ticket.payments.length > 0
                          }
                        >
                          <BusyLabel busy={pending} loading="Cancelando…">
                            Confirmar cancelación
                          </BusyLabel>
                        </button>
                      </div>
                    </form>
                  </dialog>
                </section>
              )}
            </dialog>
          </section>
        </>
      )}
      {(role === 'control' || role === 'cashier') && (
        <div
          className={
            role === 'control'
              ? 'sales-columns sales-control-columns'
              : 'sales-columns'
          }
        >
          <section className="sales-panel">
            <h2>
              {deliveryQueue === 'hold'
                ? 'Retiran luego'
                : deliveryQueue === 'payment'
                  ? 'Pendientes de cobro'
                  : deliveryQueue
                    ? 'Listos para entregar'
                    : 'Tickets pendientes'}
            </h2>
            {role === 'control' && (
              <div className="sales-cart-actions">
                {[
                  ['', 'Por controlar'],
                  ['payment', 'Pendientes de cobro'],
                  ['ready', 'Listos para entregar'],
                  ['hold', 'Retiran luego'],
                ].map(([value, title]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={deliveryQueue === value}
                    onClick={() => {
                      setDeliveryQueue(value ?? '');
                      setQueuePage(1);
                      setTicketQuery('');
                      setActiveId(undefined);
                      setDeliveryNote('');
                    }}
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
            {role === 'control' && deliveryNotice && (
              <p role="status">{deliveryNotice}</p>
            )}
            <label>
              Buscar por ID o número de ticket
              <input
                type="search"
                inputMode="numeric"
                value={ticketQuery}
                onChange={(event) => {
                  setTicketQuery(event.target.value);
                  setQueuePage(1);
                  setActiveId(undefined);
                }}
              />
            </label>
            {!controlQueue ? (
              <LoadingStatus>Cargando tickets…</LoadingStatus>
            ) : controlQueue.total === 0 ? (
              <p role="status">
                {ticketQuery.trim()
                  ? 'No hay tickets pendientes con ese número.'
                  : 'No hay tickets pendientes.'}
              </p>
            ) : (
              <>
                <div className="sales-table">
                  <table className="control-queue-table">
                    <thead>
                      <tr>
                        <th scope="col">Ticket</th>
                        <th scope="col">Puesto</th>
                        <th scope="col">Fecha y hora</th>
                        <th scope="col">Total</th>
                        {role === 'cashier' && <th scope="col">Estado</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {controlQueue.sales.map((sale) => (
                        <tr
                          key={sale.id}
                          data-selected={activeId === sale.id}
                          onClick={() => {
                            if (activeId !== sale.id) {
                              setChecked([]);
                              setAmount('');
                              setVerified(false);
                              setPaymentId(crypto.randomUUID());
                            }
                            setActiveId(sale.id);
                            setDeliveryNote('');
                          }}
                        >
                          <th scope="row">
                            <button
                              type="button"
                              aria-pressed={activeId === sale.id}
                            >
                              #{sale.id}
                            </button>
                          </th>
                          <td>POS {sale.station}</td>
                          <td>{controlDate(sale.createdAt)}</td>
                          <td>{ticketMoney(sale.totalCents)}</td>
                          {role === 'cashier' && <td>{saleStatus(sale)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <BackofficePagination
                  page={controlQueue.page}
                  total={controlQueue.total}
                  label="Paginación de tickets"
                  singular="ticket"
                  plural="tickets"
                  onPage={(next) => {
                    setActiveId(undefined);
                    setQueuePage(next);
                  }}
                />
              </>
            )}
          </section>
          {active && (
            <section className="sales-panel sales-fields">
              <h2
                ref={role === 'control' ? controlTicketHeading : undefined}
                tabIndex={role === 'control' ? -1 : undefined}
              >
                Ticket #{active.id}
              </h2>
              {role === 'control' && (
                <p className="control-ticket-summary">
                  <strong>POS {active.station}</strong> ·{' '}
                  {controlDate(active.createdAt)} ·{' '}
                  <strong>
                    {active.lines.reduce((sum, line) => sum + line.quantity, 0)}{' '}
                    prendas
                  </strong>{' '}
                  · <strong>{ticketMoney(active.totalCents)}</strong>
                </p>
              )}
              <p>
                {active.customerName} · {active.seller}
              </p>
              {role === 'control' && deliveryQueue === 'payment' ? (
                <>
                  <SalePayments
                    totalCents={active.totalCents}
                    payments={active.payments}
                  />
                  <ControlMatrix sale={active} />
                  <p>
                    Confirmá que el comprobante corresponde a este ticket y
                    cubre el saldo pendiente.
                  </p>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={pending || balance < 0}
                    onClick={() =>
                      void transition(active.id, 'confirm-external-payment', {
                        verified: true,
                        cents: balance,
                      })
                    }
                  >
                    <BusyLabel busy={pending} loading="Confirmando…">
                      Confirmar cobro externo
                    </BusyLabel>
                  </button>
                </>
              ) : role === 'control' && deliveryQueue ? (
                <>
                  <p>
                    <strong>
                      {deliveryLabels[active.deliveryStatus ?? '']}
                    </strong>
                  </p>
                  <SalePayments
                    totalCents={active.totalCents}
                    payments={active.payments}
                  />
                  {deliveryQueue === 'hold' && holdNote && (
                    <p>Nota de retiro: {holdNote}</p>
                  )}
                  <ControlMatrix sale={active} />
                  <label>
                    Nota opcional
                    <input
                      value={deliveryNote}
                      maxLength={500}
                      onChange={(event) => setDeliveryNote(event.target.value)}
                    />
                  </label>
                  <div className="sales-cart-actions">
                    {deliveryQueue === 'ready' && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => void handOver(active.id, 'hold')}
                      >
                        Retira luego
                      </button>
                    )}
                    <button
                      type="button"
                      className="primary-button"
                      disabled={pending}
                      onClick={() => void handOver(active.id, 'delivered')}
                    >
                      Entregado
                    </button>
                  </div>
                </>
              ) : role === 'control' ? (
                <>
                  <ControlMatrix
                    sale={active}
                    checked={checked}
                    setChecked={setChecked}
                  />
                  <button
                    type="button"
                    className="primary-button"
                    disabled={pending}
                    onClick={() => {
                      setError('');
                      setReviewMode(
                        checked.length === active.lines.length ? 'digital' : '',
                      );
                      controlDialog.current?.showModal();
                    }}
                  >
                    Finalizar control
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setError('');
                      differenceDialog.current?.showModal();
                    }}
                  >
                    Informar diferencia
                  </button>
                  <dialog
                    ref={differenceDialog}
                    className="sales-cart-editor"
                    aria-labelledby="difference-title"
                    onCancel={(event) => {
                      if (pending) event.preventDefault();
                    }}
                  >
                    <form
                      className="sales-panel sales-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!pending)
                          transition(active.id, 'report-difference', {
                            reason: new FormData(event.currentTarget).get(
                              'reason',
                            ),
                          });
                      }}
                    >
                      <h2 id="difference-title">
                        Informar diferencia · Ticket #{active.id}
                      </h2>
                      <p>
                        Administración revisará la diferencia y devolverá el
                        ticket a Control.
                      </p>
                      <label>
                        ¿Qué encontraste?
                        <textarea
                          name="reason"
                          rows={4}
                          required
                          maxLength={500}
                          placeholder="Prenda, variante y cantidad encontrada"
                        />
                      </label>
                      {error && <p role="alert">{error}</p>}
                      <div className="sales-cart-actions">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => differenceDialog.current?.close()}
                        >
                          Volver
                        </button>
                        <button
                          type="submit"
                          className="primary-button"
                          disabled={pending}
                        >
                          Informar diferencia
                        </button>
                      </div>
                    </form>
                  </dialog>
                  <dialog
                    ref={controlDialog}
                    className="sales-cart-editor"
                    aria-labelledby="control-confirm-title"
                    onCancel={(event) => {
                      if (pending) event.preventDefault();
                    }}
                  >
                    <form
                      className="sales-panel sales-fields"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (
                          pending ||
                          !reviewMode ||
                          (reviewMode === 'digital' &&
                            checked.length !== active.lines.length)
                        )
                          return;
                        transition(active.id, 'control', {
                          checked:
                            reviewMode === 'paper'
                              ? active.lines.map(({ id }) => id)
                              : checked,
                        });
                      }}
                    >
                      <h2 id="control-confirm-title">
                        Finalizar control del ticket #{active.id}
                      </h2>
                      <p>
                        {active.channel === 'tiktok' && balance === 0
                          ? 'La transferencia ya está verificada. El ticket quedará en Listos para entregar.'
                          : 'El ticket quedará en Pendientes de cobro. Cuando el cliente vuelva con el comprobante, verificá el cobro externo para registrar la entrega o dejarlo en Retira luego.'}
                      </p>
                      <fieldset
                        disabled={pending}
                        className="sales-control-modes"
                      >
                        <legend>¿Cómo verificaste las prendas?</legend>
                        <label>
                          <input
                            type="radio"
                            name="review-mode"
                            checked={reviewMode === 'digital'}
                            disabled={checked.length !== active.lines.length}
                            onChange={() => setReviewMode('digital')}
                          />
                          En la matriz digital
                        </label>
                        {checked.length !== active.lines.length && (
                          <small>
                            Para elegir esta opción, marcá todas las variantes
                            en la matriz.
                          </small>
                        )}
                        <label>
                          <input
                            type="radio"
                            name="review-mode"
                            checked={reviewMode === 'paper'}
                            onChange={() => setReviewMode('paper')}
                          />
                          Con la matriz impresa
                        </label>
                        {reviewMode === 'paper' && (
                          <small>
                            Confirmá solo si ya verificaste todas las prendas
                            con la copia impresa.
                          </small>
                        )}
                      </fieldset>
                      {error && <p role="alert">{error}</p>}
                      <div className="sales-cart-actions">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => controlDialog.current?.close()}
                        >
                          Volver
                        </button>
                        <button
                          type="submit"
                          className="primary-button"
                          disabled={pending || !reviewMode}
                        >
                          <BusyLabel busy={pending} loading="Guardando…">
                            Confirmar control
                          </BusyLabel>
                        </button>
                      </div>
                    </form>
                  </dialog>
                </>
              ) : (
                <>
                  <SalePayments
                    totalCents={active.totalCents}
                    payments={active.payments}
                  />
                  <div className="sales-table">
                    <table>
                      <caption>Prendas del ticket vigente</caption>
                      <thead>
                        <tr>
                          <th scope="col">Producto y variante</th>
                          <th scope="col">Cantidad</th>
                          <th scope="col">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {active.lines.map((line) => (
                          <tr key={line.id}>
                            <td>
                              <strong>{line.product}</strong>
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
                  </div>
                  {!!active.revisions?.length && (
                    <details className="sales-cashier-history">
                      <summary>
                        Historial de cambios · {active.revisions.length}{' '}
                        {active.revisions.length === 1
                          ? 'registro'
                          : 'registros'}
                      </summary>
                      <ol>
                        {active.revisions.map((entry) => (
                          <li key={entry.id}>
                            <p>
                              <strong>
                                {entry.action === 'report-difference'
                                  ? 'Diferencia informada · Control'
                                  : entry.action === 'resolve-difference'
                                    ? 'Corrección · Administración'
                                    : 'Cambio de ticket'}
                              </strong>
                            </p>
                            <p>
                              {entry.actorName} · {controlDate(entry.createdAt)}
                            </p>
                            <p>{entry.reason}</p>
                            {entry.changes.map((line) => (
                              <p key={line.sku}>
                                {line.product} · {line.from} → {line.to}{' '}
                                unidades
                              </p>
                            ))}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {active.channel === 'tiktok' && balance === 0 ? (
                    <button
                      type="button"
                      className="primary-button"
                      disabled={pending}
                      onClick={() => transition(active.id, 'finalize-prepaid')}
                    >
                      <BusyLabel busy={pending} loading="Finalizando…">
                        Finalizar ticket pagado
                      </BusyLabel>
                    </button>
                  ) : (
                    <form
                      className="sales-fields sales-payment-form"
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
                      <h3>Registrar un pago</h3>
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
                      <button disabled={pending}>
                        <BusyLabel busy={pending} loading="Registrando pago…">
                          Registrar pago
                        </BusyLabel>
                      </button>
                      {active.payments.length === 0 && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            setError('');
                            cancelTicketDialog.current?.showModal();
                          }}
                        >
                          Cancelar ticket
                        </button>
                      )}
                    </form>
                  )}
                  {active.status === 'controlled' &&
                    active.payments.length === 0 && (
                      <dialog
                        ref={cancelTicketDialog}
                        className="sales-cart-editor"
                        aria-labelledby="cashier-cancel-title"
                        onCancel={(event) => {
                          if (pending) event.preventDefault();
                        }}
                      >
                        <form
                          className="sales-panel sales-fields"
                          onSubmit={(event) => {
                            event.preventDefault();
                            if (!pending) transition(active.id, 'cancel');
                          }}
                        >
                          <h2 id="cashier-cancel-title">
                            Cancelar ticket #{active.id}
                          </h2>
                          <p>
                            Las prendas reservadas volverán a estar disponibles
                            y el ticket quedará como cancelado en el historial.
                          </p>
                          {error && <p role="alert">{error}</p>}
                          <div className="sales-cart-actions">
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() =>
                                cancelTicketDialog.current?.close()
                              }
                            >
                              Volver
                            </button>
                            <button
                              type="submit"
                              disabled={pending}
                              className="primary-button"
                            >
                              <BusyLabel busy={pending} loading="Cancelando…">
                                Confirmar cancelación
                              </BusyLabel>
                            </button>
                          </div>
                        </form>
                      </dialog>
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
                          <QuantityInput
                            key={variant.counted}
                            aria-label="Nuevo conteo"
                            name="counted"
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
      {role === 'pos' && (
        <dialog
          className="sales-cart-editor"
          ref={cartEditor}
          aria-labelledby="sales-edit-title"
          onClose={() => setEditing(undefined)}
        >
          {editing && (
            <form className="sales-panel sales-fields" onSubmit={saveCartRow}>
              <h2 id="sales-edit-title">Editar producto</h2>
              <p>
                <strong>{editing.product.name}</strong>
              </p>
              <label>
                Talle
                <select
                  required
                  value={editSize}
                  onChange={(event) => {
                    setEditSize(event.target.value);
                    setEditPattern('');
                    setEditColor('');
                  }}
                >
                  {editSizes.map((id) => (
                    <option key={id} value={id}>
                      {attribute(id)?.name}
                    </option>
                  ))}
                </select>
              </label>
              {editPatterns.length > 0 && (
                <label>
                  Estampado
                  <select
                    required
                    value={editPattern}
                    onChange={(event) => {
                      setEditPattern(event.target.value);
                      setEditColor('');
                    }}
                  >
                    <option value="">Seleccioná un estampado</option>
                    {editPatterns.map((id) => (
                      <option key={id} value={id}>
                        {attribute(id)?.name}
                      </option>
                    ))}
                  </select>
                  {attribute(editPattern)?.image && (
                    <img
                      className="sales-edit-pattern"
                      src={attribute(editPattern)?.image}
                      alt=""
                    />
                  )}
                </label>
              )}
              <label>
                Color
                <select
                  required
                  value={editColor}
                  onChange={(event) => setEditColor(event.target.value)}
                >
                  <option value="">Seleccioná un color</option>
                  {editColors.map((variant) => (
                    <option
                      key={variant.id}
                      value={variant.colorId}
                      disabled={available(variant) <= 0}
                    >
                      {attribute(variant.colorId)?.name} · {available(variant)}{' '}
                      disponibles
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cantidad
                <QuantityInput
                  name="quantity"
                  min="1"
                  max="10000"
                  required
                  defaultValue={editing.quantity}
                />
              </label>
              {editError && <p role="alert">{editError}</p>}
              <div className="sales-cart-actions">
                <button
                  type="button"
                  onClick={() => cartEditor.current?.close()}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={!editVariant}
                >
                  <BusyLabel busy={pending} loading="Guardando…">
                    Guardar cambios
                  </BusyLabel>
                </button>
              </div>
            </form>
          )}
        </dialog>
      )}
      {role === 'pos' && ticket && canFinalizeTikTok(ticket) && (
        <dialog
          className="sales-cart-editor"
          ref={transferDialog}
          aria-labelledby="tiktok-transfer-title"
          onCancel={(event) => {
            if (pending) event.preventDefault();
          }}
        >
          <form
            className="sales-panel sales-fields"
            onSubmit={(event) => {
              event.preventDefault();
              const reference = new FormData(event.currentTarget).get(
                'reference',
              );
              if (transferConfirmed && !pending)
                transition(ticket.id, 'finalize-tiktok', {
                  verified: true,
                  reference,
                });
            }}
          >
            <h2 id="tiktok-transfer-title">
              Finalizar venta TikTok · Ticket #{ticket.id}
            </h2>
            <p>
              Total <strong>{money(ticket.totalCents)}</strong>
            </p>
            <label>
              <input
                type="checkbox"
                checked={transferConfirmed}
                onChange={(event) => setTransferConfirmed(event.target.checked)}
              />{' '}
              Confirmé que se acreditó la transferencia por el total.
            </label>
            <label>
              Referencia (opcional)
              <input name="reference" maxLength={120} />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="sales-cart-actions">
              <button
                type="button"
                disabled={pending}
                onClick={() => transferDialog.current?.close()}
              >
                Volver
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={!transferConfirmed || pending}
              >
                <BusyLabel busy={pending} loading="Registrando pago…">
                  Finalizar venta
                </BusyLabel>
              </button>
            </div>
          </form>
        </dialog>
      )}
      {role === 'pos' && (
        <dialog
          className="sales-cart-editor"
          ref={reserveDialog}
          aria-labelledby="reserve-title"
          onCancel={(event) => {
            if (pending) event.preventDefault();
          }}
        >
          <form className="sales-panel sales-fields" onSubmit={confirmSale}>
            <h2 id="reserve-title">
              {channel === 'tiktok'
                ? 'Confirmar reserva de stock'
                : 'Confirmar venta'}
            </h2>
            {channel === 'pos' && (
              <p>
                Al confirmar, se descuenta el stock y el ticket queda listo para
                emitir.
              </p>
            )}
            <p>
              <strong>
                {channel === 'tiktok' ? 'TikTok Live' : 'Punto de venta'}
              </strong>{' '}
              · {seller}
            </p>
            <p>
              Cliente:{' '}
              {customer
                ? customer.firstName + ' ' + customer.lastName
                : newCustomer
                  ? draft.firstName + ' ' + draft.lastName
                  : 'Cliente general'}
            </p>
            <ul
              className="sales-cart-list"
              aria-label="Prendas del ticket"
              tabIndex={0}
            >
              {cart.map((row) => (
                <li key={row.variant.id} className="sales-cart-row">
                  <span>
                    <strong>{row.product.name}</strong>
                    <br />
                    {label(row.variant)}
                  </span>
                  <span>
                    {row.quantity} × {money(price(row))}
                  </span>
                </li>
              ))}
            </ul>
            <p>
              <strong>
                Total{' '}
                {money(
                  cart.reduce(
                    (total, row) => total + row.quantity * price(row),
                    0,
                  ),
                )}
              </strong>
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="sales-cart-actions">
              <button
                type="button"
                disabled={pending}
                onClick={() => reserveDialog.current?.close()}
              >
                Volver a revisar
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={pending || !cart.length}
              >
                <BusyLabel busy={pending} loading="Reservando…">
                  {channel === 'tiktok'
                    ? 'Confirmar reserva'
                    : 'Confirmar ticket'}
                </BusyLabel>
              </button>
            </div>
          </form>
        </dialog>
      )}
      {role === 'pos' && (
        <dialog
          className="sales-cart-editor sales-issue-dialog"
          ref={printTicketDialog}
          aria-labelledby="print-ticket-title"
          onClose={() => productSearch.current?.focus()}
        >
          <section className="sales-panel">
            <h2 id="print-ticket-title">Ticket confirmado</h2>
            {latestSale && <p>Ticket #{latestSale.id} · Stock descontado</p>}
            {error && <p role="alert">{error}</p>}
            <div className="sales-cart-actions">
              <button
                type="button"
                onClick={() => printTicketDialog.current?.close()}
              >
                Cerrar
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={!latestSale}
                onClick={() => {
                  if (latestSale) void printSale(latestSale, 'batch');
                }}
              >
                Emitir ticket
              </button>
            </div>
          </section>
        </dialog>
      )}
      {printJob && (
        <div className="pos-print-job">
          {(printJob.format === 'batch' || printJob.format === 'cashier') && (
            <PosTicket sale={printJob.sale} cashierCopy />
          )}
          {(printJob.format === 'batch' || printJob.format === 'customer') && (
            <PosTicket sale={printJob.sale} cashierCopy={false} />
          )}
          {(printJob.format === 'matrix' ||
            (printJob.format === 'batch' && printJob.matrix)) && (
            <PrintedControlMatrix sale={printJob.sale} />
          )}
        </div>
      )}
    </section>
  );
}

const controlDate = (value: string) =>
  new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date(value));

const ticketMoney = (cents: number) =>
  '$' +
  Math.round(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export function PosTicket({
  sale,
  cashierCopy,
}: {
  sale: Sale;
  cashierCopy: boolean;
}) {
  const timestamp = new Date(sale.createdAt);
  const timeZone = 'America/Argentina/Buenos_Aires';
  const date = timestamp.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  });
  const time = timestamp.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  });
  const products = groupLines(
    sale.lines,
    (line) => line.variant?.productId ?? line.product,
  );
  const units = sale.lines.reduce((total, line) => total + line.quantity, 0);
  return (
    <article className="sales-print pos-ticket">
      <header>
        <img src={ticketLogo} alt="-Bla +Amor" />
        <strong>MENOS BLA MAS AMOR FDI SAS</strong>
        <p>
          CUIT / IIBB 30716816385
          <br />
          Responsable Inscripto
          <br />
          Emilio Lamarca 553 · WhatsApp 1131784525
          <br />
          masamormenosbla@gmail.com
        </p>
      </header>
      <section className="pos-ticket-section pos-ticket-meta">
        <h1>TICKET N.º {sale.id}</h1>
        {!!sale.revisions?.length && (
          <p>
            <strong>Revisión {sale.revisions.length + 1}</strong>
          </p>
        )}
        {cashierCopy && (
          <p>
            <strong>Copia para Caja</strong>
          </p>
        )}
        <p>
          {date} · {time} · <strong>POS {sale.station}</strong>
          {sale.channel === 'tiktok' && ' · TikTok Live'}
        </p>
        {sale.issuerEmail && (
          <p>
            <strong>Emitido por</strong>
            <br />
            {sale.issuerEmail}
          </p>
        )}
        <p>
          <strong>Vendedora</strong> · {sale.seller}
        </p>
        <p>
          <strong>Cliente</strong> · {sale.customerName}
        </p>
      </section>
      <section className="pos-ticket-section" aria-label="Productos">
        {[...products].map(([id, lines]) => (
          <div className="pos-ticket-product" key={id}>
            <h2>{lines[0]?.product}</h2>
            {lines.map((line) => (
              <div className="pos-ticket-variant" key={line.id}>
                <p>
                  {[line.size && 'Talle ' + line.size, line.pattern, line.color]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="pos-ticket-pair">
                  <span>
                    {line.quantity} × {ticketMoney(line.unitCents)}
                  </span>
                  <span>{ticketMoney(line.quantity * line.unitCents)}</span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </section>
      <section
        className="pos-ticket-section pos-ticket-summary"
        aria-label="Totales"
      >
        <div className="pos-ticket-pair">
          <span>Unidades</span>
          <span>{units}</span>
        </div>
        <div className="pos-ticket-pair pos-ticket-total">
          <span>TOTAL</span>
          <span>{ticketMoney(sale.totalCents)}</span>
        </div>
      </section>
      <footer className="pos-ticket-section">
        <strong>Seguinos en nuestras redes</strong>
        <p>
          Instagram y Facebook · @menosblamasamor
          <br />
          TikTok · @menosblamasamor_ok
          <br />
          www.menosblamasamor.com.ar
        </p>
        <div className="pos-ticket-section">
          <strong>Cambios</strong>
          <p>
            Únicamente por falla de origen, por el mismo artículo y con el
            ticket dentro de los 15 días de la compra.
          </p>
          <strong>¡Que las ventas se multipliquen!</strong>
        </div>
      </footer>
    </article>
  );
}
export function PrintedControlMatrix({ sale }: { sale: Sale }) {
  const products = groupLines(
    sale.lines,
    (line) => line.variant?.productId ?? line.product,
  );
  const units = sale.lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <article className="sales-print pos-ticket pos-control-copy">
      <p className="pos-control-divider" aria-hidden="true">
        _ _ _ _ _
      </p>
      <p>
        <strong>Control interno de mercadería</strong>
      </p>
      <h1>Ticket N.º {sale.id}</h1>
      <p>
        POS {sale.station} · {sale.seller}
        {Boolean(sale.revisions?.length) &&
          ' · Revisión ' + ((sale.revisions?.length ?? 0) + 1)}
      </p>
      <p>
        {new Date(sale.createdAt).toLocaleString('es-AR', {
          timeZone: 'America/Argentina/Buenos_Aires',
        })}
      </p>
      <p>{sale.customerName}</p>
      <p>
        <strong>
          {units} unidades · {sale.lines.length} variantes · {products.size}{' '}
          modelos
        </strong>
      </p>
      <p>Marcá cada casilla al verificar esa cantidad.</p>
      {[...products].map(([id, lines]) => (
        <section key={id} className="pos-control-product">
          <h2>{lines[0]?.product}</h2>
          {[...groupLines(lines, (line) => line.pattern ?? '')].map(
            ([pattern, entries]) => {
              const sizes = [...new Set(entries.map(({ size }) => size))];
              const rows = groupLines(entries, ({ color }) => color);
              return (
                <div key={pattern}>
                  {pattern && (
                    <p>
                      <strong>{pattern}</strong>
                    </p>
                  )}
                  {Array.from(
                    { length: Math.ceil(sizes.length / 5) },
                    (_, index) => {
                      const columns = sizes.slice(index * 5, index * 5 + 5);
                      return (
                        <table key={index}>
                          <thead>
                            <tr>
                              <th scope="col">Color</th>
                              {columns.map((size) => (
                                <th key={size} scope="col">
                                  {size}
                                </th>
                              ))}
                              <th scope="col">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...rows].map(([color, variants]) => {
                              const visible = variants.filter(({ size }) =>
                                columns.includes(size),
                              );
                              if (!visible.length) return null;
                              return (
                                <tr key={color}>
                                  <th scope="row">{color}</th>
                                  {columns.map((size) => {
                                    const line = visible.find(
                                      (entry) => entry.size === size,
                                    );
                                    return (
                                      <td key={size}>
                                        {line && (
                                          <span className="pos-control-quantity">
                                            {line.quantity}
                                            <span
                                              className="pos-control-box"
                                              aria-hidden="true"
                                            />
                                          </span>
                                        )}
                                      </td>
                                    );
                                  })}
                                  <td>
                                    {visible.reduce(
                                      (sum, line) => sum + line.quantity,
                                      0,
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      );
                    },
                  )}
                </div>
              );
            },
          )}
        </section>
      ))}
      <section className="pos-ticket-section pos-control-confirmation">
        <h2>Confirmación final</h2>
        <p className="pos-control-quantity">
          <span className="pos-control-box" aria-hidden="true" />
          <strong>
            {units === 1
              ? '1 unidad verificada'
              : units + ' unidades verificadas'}
          </strong>
        </p>
        <p className="pos-control-signature">
          Controló <span aria-hidden="true" />
        </p>
      </section>
    </article>
  );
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
  const groups = groupLines(
    sale.lines,
    (line) => line.variant?.productId ?? line.product,
  );
  return (
    <div className="sales-table">
      {[...groups].map(([id, lines]) => {
        const product = lines[0]?.product ?? '';
        const sizes = [...new Set(lines.map(({ size }) => size))];
        const rows = groupLines(lines, (line) =>
          JSON.stringify([line.pattern, line.color]),
        );
        return (
          <table className="control-product-table" key={id}>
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
                        {line && checked && setChecked ? (
                          <label className="control-quantity-check">
                            {line.quantity}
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
                          </label>
                        ) : (
                          (line?.quantity ?? '—')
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
