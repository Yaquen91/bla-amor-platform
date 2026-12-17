'use client';
import Link from 'next/link';
import { trackCheckout } from './checkout';
import { ShopIcon } from './icon';
import { ShopPhoto } from './photo';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, money, cover } from './catalog';
import { storefrontContent } from './content';

export type CartItem = {
  id: string;
  productId: string;
  name: string;
  variant: string;
  cents: number;
  available: number;
  quantity: number;
};
type Stock = { id: string; cents: number; quantity: number };
type Cart = {
  items: CartItem[];
  add: (items: CartItem[], confirmation?: string) => void;
  change: (id: string, quantity: number) => void;
  clear: () => void;
  ready: boolean;
  open: () => void;
  close: () => void;
  check: (ids: string[], manual?: boolean) => Promise<Stock[] | undefined>;
  message: string;
};
const Context = createContext<Cart | null>(null);
const key = 'bla-amor-cart-v1';
export function useCart() {
  const cart = useContext(Context);
  if (!cart) throw new Error('Carrito fuera de la tienda');
  return cart;
}
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const revision = useRef(0);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved))
        setItems(
          saved
            .filter(
              (item) =>
                item &&
                typeof item.id === 'string' &&
                typeof item.productId === 'string' &&
                Number.isSafeInteger(item.quantity) &&
                item.quantity > 0,
            )
            .slice(0, 50),
        );
    } catch {
      /* Storage is optional in private browsing. */
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(key, JSON.stringify(items));
      } catch {
        /* Storage is optional. */
      }
  }, [items, ready]);

  const check = useCallback(async (ids: string[], manual = false) => {
    if (!ids.length) return;
    const current = ++revision.current;
    setMessage('');
    try {
      const url = new URL('/catalog/products/availability', api);
      url.searchParams.set('ids', ids.join(','));
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = (await response.json()) as Stock[];
      if (current !== revision.current) return;
      const stock = new Map(data.map((item) => [item.id, item]));
      setItems((previous) =>
        previous.map((item) => {
          const latest = stock.get(item.id);
          return {
            ...item,
            available: latest?.quantity ?? 0,
            cents: latest?.cents ?? item.cents,
          };
        }),
      );
      return data;
    } catch {
      if (!manual && current === revision.current)
        setMessage('No pudimos verificar el stock. Volvé a intentar.');
    }
  }, []);
  function open() {
    if (!dialog.current?.open) dialog.current?.showModal();
    void check(items.map(({ id }) => id));
  }
  function close() {
    dialog.current?.close();
  }
  function add(added: CartItem[], confirmation = 'Agregado al carrito.') {
    revision.current++;
    const next = new Map(items.map((item) => [item.id, item]));
    if (
      new Set([...next.keys(), ...added.map(({ id }) => id)]).size > 50 ||
      added.some(
        (item) =>
          item.quantity + (next.get(item.id)?.quantity ?? 0) > item.available,
      )
    ) {
      setMessage(
        'La cantidad supera el disponible o el límite de variantes del carrito.',
      );
    } else {
      for (const item of added)
        next.set(item.id, {
          ...item,
          quantity: item.quantity + (next.get(item.id)?.quantity ?? 0),
        });
      setItems([...next.values()]);
      setMessage(confirmation);
      trackCheckout(0);
    }
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function change(id: string, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 0) return;
    trackCheckout(0);
    setItems((previous) =>
      quantity === 0
        ? previous.filter((item) => item.id !== id)
        : previous.map((item) =>
            item.id === id && quantity <= item.available
              ? { ...item, quantity }
              : item,
          ),
    );
  }
  function clear() {
    revision.current++;
    setItems([]);
    setMessage('');
  }
  return (
    <Context.Provider
      value={{ items, add, change, clear, ready, open, close, check, message }}
    >
      {children}
      <dialog
        ref={dialog}
        className="shop-drawer"
        aria-labelledby="cart-drawer-title"
      >
        <div className="shop-drawer-inner">
          <header className="shop-row">
            <h2 id="cart-drawer-title">
              Mi carrito ({items.reduce((sum, item) => sum + item.quantity, 0)})
            </h2>
            <button
              className="shop-drawer-close"
              type="button"
              aria-label="Cerrar carrito"
              onClick={close}
            >
              <ShopIcon name="close" />
            </button>
          </header>
          <CartContents />
          {items.length > 0 && (
            <Link
              className="shop-button shop-drawer-action"
              href="/carrito"
              onClick={close}
            >
              Ver mi carrito <ShopIcon name="forward" />
            </Link>
          )}
        </div>
      </dialog>
    </Context.Provider>
  );
}
export function CartContents({ fullPage = false }: { fullPage?: boolean }) {
  const { items, change, check, message } = useCart();
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.cents * item.quantity,
    0,
  );
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState('');
  async function verifyAvailability() {
    setChecking(true);
    setFeedback('Verificando disponibilidad…');
    try {
      const result = await check(
        items.map(({ id }) => id),
        true,
      );
      if (!result) {
        setFeedback(
          'No pudimos verificar la disponibilidad. Volvé a intentar.',
        );
        return;
      }
      const stock = new Map(result.map((item) => [item.id, item]));
      const insufficient = items.some(
        ({ id, quantity }) => quantity > (stock.get(id)?.quantity ?? 0),
      );
      const priceChanged = items.some(
        ({ id, cents }) => (stock.get(id)?.cents ?? cents) !== cents,
      );
      const availability = insufficient
        ? 'Hay variantes con menos stock del solicitado. Revisá las cantidades indicadas.'
        : 'Todas las cantidades del carrito están disponibles.';
      setFeedback(
        availability +
          (priceChanged ? ' Actualizamos los precios y el subtotal.' : ''),
      );
    } finally {
      setChecking(false);
    }
  }
  const missing = Math.max(0, storefrontContent.minimumUnits - units);
  return (
    <div className="cart-contents" data-full-page={fullPage}>
      {message && <p role="status">{message}</p>}
      {!items.length ? (
        <p>Tu carrito está vacío.</p>
      ) : (
        <>
          <p className="cart-stock-note">
            Los productos del carrito todavía no tienen stock reservado.
          </p>
          <div className="cart-list">
            {fullPage && (
              <div className="cart-columns" aria-hidden="true">
                <span>Producto</span>
                <span>Precio unitario</span>
                <span>Cantidad</span>
                <span>Total</span>
              </div>
            )}
            <ul className="cart-items">
              {items.map((item) => (
                <li key={item.id}>
                  <div className="cart-product">
                    <ShopPhoto
                      src={cover(item.productId)}
                      alt=""
                      width={56}
                      height={72}
                    />
                    <div>
                      <strong>{item.name}</strong>
                      <p>{item.variant}</p>

                      {item.quantity > item.available && (
                        <p className="stock-alert">
                          Disponible ahora: {item.available}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="cart-unit-price">
                    {money(item.cents)}
                    <span className="cart-compact-price">
                      {' '}
                      × {item.quantity}
                    </span>
                  </span>
                  <div className="cart-quantity">
                    <button
                      type="button"
                      aria-label={
                        'Restar una unidad de ' + item.name + ' ' + item.variant
                      }
                      onClick={() =>
                        change(
                          item.id,
                          Math.min(item.quantity - 1, item.available),
                        )
                      }
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={
                        'Sumar una unidad de ' + item.name + ' ' + item.variant
                      }
                      onClick={() => change(item.id, item.quantity + 1)}
                      disabled={item.quantity >= item.available}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label={'Quitar ' + item.name + ' · ' + item.variant}
                      onClick={() => change(item.id, 0)}
                    >
                      {fullPage ? 'Quitar' : <ShopIcon name="trash" />}
                    </button>
                  </div>
                  <strong className="cart-line-total">
                    {money(item.cents * item.quantity)}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="cart-summary">
            <div className="shop-row">
              <strong>Subtotal</strong>
              <strong>{money(subtotal)}</strong>
            </div>
            <p className="cart-minimum">
              {missing
                ? 'Faltan ' +
                  missing +
                  ' unidades para alcanzar el mínimo mayorista.'
                : 'Alcanzaste el mínimo mayorista.'}
            </p>
            <button
              type="button"
              disabled={checking}
              onClick={() => void verifyAvailability()}
            >
              {checking ? 'Verificando…' : 'Verificar disponibilidad'}
            </button>
            <p className="cart-verification-status" role="status">
              {feedback}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
