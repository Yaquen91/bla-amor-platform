'use client';
import Link from 'next/link';
import { ShopIcon } from './icon';
import { StoreLogo } from './logo';
import { ShopPhoto } from './photo';
import { useEffect, useRef, useState } from 'react';
import {
  cover,
  getCatalog,
  money,
  type ProductCardData,
  type Category,
} from './catalog';
import { useCart } from './cart';
import { storefrontContent } from './content';

function Search({ compact }: { compact: boolean }) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<ProductCardData[]>([]);
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mobile) input.current?.focus({ preventScroll: true });
  }, [mobile]);
  const term = query.trim();
  useEffect(() => {
    if (!open || term.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void getCatalog(new URLSearchParams({ q: term }), controller.signal)
        .then(({ products }) => setMatches(products.slice(0, 4)))
        .catch(() => {
          if (!controller.signal.aborted) setMatches([]);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, open]);
  return (
    <>
      <button
        ref={trigger}
        className="shop-mobile-search"
        type="button"
        aria-label="Buscar productos"
        aria-expanded={mobile}
        aria-controls="shop-search-form"
        onClick={() => setMobile(!mobile)}
      >
        <ShopIcon name="search" />
      </button>
      <form
        id="shop-search-form"
        data-mobile-open={mobile}
        className="shop-search"
        action="/tienda"
        role="search"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
            if (compact && event.relatedTarget !== trigger.current)
              setMobile(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            if (mobile) {
              setMobile(false);
              trigger.current?.focus({ preventScroll: true });
            }
          }
        }}
      >
        <input
          ref={input}
          type="search"
          name="q"
          aria-label="Buscar productos"
          placeholder="¿Qué te vas a poner hoy?"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setMatches([]);
            setOpen(true);
          }}
        />
        <button type="submit" aria-label="Buscar">
          <ShopIcon name="search" />
        </button>
        {query && (
          <button
            type="button"
            className="shop-search-clear"
            aria-label="Limpiar búsqueda"
            onClick={() => {
              setQuery('');
              setMatches([]);
              setOpen(true);
              input.current?.focus({ preventScroll: true });
            }}
          >
            ×
          </button>
        )}
        {open && term.length >= 2 && (
          <div className="shop-suggestions">
            <p>Sugerencias</p>
            <Link
              href={'/tienda?' + new URLSearchParams({ q: term })}
              onClick={() => {
                setOpen(false);
                setMobile(false);
              }}
            >
              <ShopIcon name="search" /> {term}
            </Link>
            {matches.length > 0 && (
              <>
                <p>Productos</p>
                <ul>
                  {matches.map((product) => (
                    <li key={product.id}>
                      <Link
                        href={'/productos/' + product.id}
                        onClick={() => {
                          setOpen(false);
                          setMobile(false);
                        }}
                      >
                        <ShopPhoto
                          src={cover(product.id)}
                          alt=""
                          width={34}
                          height={44}
                        />
                        <span>
                          {product.name}
                          <small>{money(product.cents)}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Link
              className="shop-search-all"
              href={'/tienda?' + new URLSearchParams({ q: term })}
              onClick={() => {
                setOpen(false);
                setMobile(false);
              }}
            >
              Ver todos los resultados <span aria-hidden="true">→</span>
            </Link>
          </div>
        )}
      </form>
    </>
  );
}

export function StoreHeader({ categories }: { categories: Category[] }) {
  const cart = useCart();
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const sync = () =>
      setCompact((previous) => window.scrollY > (previous ? 32 : 88));
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);
  const [menu, setMenu] = useState<'hover' | 'click'>();
  const hoverTimer = useRef<number | undefined>(undefined);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  useEffect(() => {
    if (!menu) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      window.clearTimeout(hoverTimer.current);
      const trigger = menuTrigger.current;
      if (trigger?.parentElement?.contains(document.activeElement))
        trigger.focus();
      setMenu(undefined);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [menu]);

  function closeMenu() {
    window.clearTimeout(hoverTimer.current);
    setMenu(undefined);
  }
  const roots = categories.filter(
    ({ parentId }) =>
      !parentId || !categories.some(({ id }) => id === parentId),
  );
  return (
    <>
      <div className="shop-announcement">{storefrontContent.announcement}</div>
      <header className="shop-header" data-compact={compact}>
        <div className="shop-container shop-header-inner">
          <StoreLogo />
          <nav className="shop-nav" aria-label="Navegación de la tienda">
            <Link className="shop-home-link" href="/">
              Inicio
            </Link>
            <div
              className="shop-menu-trigger"
              onPointerEnter={(event) => {
                if (
                  event.pointerType !== 'mouse' ||
                  !window.matchMedia('(hover: hover) and (pointer: fine)')
                    .matches
                )
                  return;
                window.clearTimeout(hoverTimer.current);
                hoverTimer.current = window.setTimeout(
                  () => setMenu((previous) => previous ?? 'hover'),
                  350,
                );
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== 'mouse') return;
                window.clearTimeout(hoverTimer.current);
                hoverTimer.current = window.setTimeout(closeMenu, 160);
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  closeMenu();
              }}
            >
              <button
                type="button"
                aria-label="Tienda"
                ref={menuTrigger}
                aria-expanded={Boolean(menu)}
                aria-controls="shop-menu"
                onClick={() => {
                  window.clearTimeout(hoverTimer.current);
                  setMenu(menu === 'click' ? undefined : 'click');
                }}
              >
                <span className="shop-desktop-menu-label">Tienda</span>
                <span className="shop-mobile-menu-label">
                  <ShopIcon name="menu" />
                </span>
              </button>
              {menu && (
                <div className="shop-megamenu" id="shop-menu">
                  <Link href="/tienda" onClick={closeMenu}>
                    Ver toda la tienda
                  </Link>
                  <ul>
                    {roots.map((category) => (
                      <li key={category.id}>
                        <Link
                          href={'/tienda?categoria=' + category.id}
                          onClick={closeMenu}
                        >
                          {category.name}
                        </Link>
                        {categories
                          .filter(({ parentId }) => parentId === category.id)
                          .map((child) => (
                            <Link
                              className="shop-subcategory"
                              key={child.id}
                              href={'/tienda?categoria=' + child.id}
                              onClick={closeMenu}
                            >
                              {child.name}
                            </Link>
                          ))}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <Link className="shop-help-link" href="/faq">
              Dudas
            </Link>
            <Link className="shop-help-link" href="/contacto">
              Contacto
            </Link>
          </nav>
          <Search compact={compact} />
          <button
            type="button"
            className="shop-cart-toggle"
            aria-label={'Carrito, ' + count + ' unidades'}
            onClick={cart.open}
          >
            <ShopIcon name="cart" /> <span>{count}</span>
          </button>
        </div>
      </header>
    </>
  );
}
