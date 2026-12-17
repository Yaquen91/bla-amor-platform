'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { storefrontContent } from '../shop/content';
import { CartContents, useCart } from '../shop/cart';

export default function CartPage() {
  const { check, items } = useCart();
  const ids = items.map(({ id }) => id).join(',');
  useEffect(() => {
    if (ids) void check(ids.split(','));
  }, [check, ids]);
  return (
    <main className="shop-container shop-section shop-cart-page">
      <header className="cart-page-heading">
        <h1>Carrito</h1>
        <nav className="shop-breadcrumb" aria-label="Ubicación">
          <Link href="/">Inicio</Link> / Carrito
        </nav>
      </header>
      <CartContents fullPage />
      {items.reduce((sum, item) => sum + item.quantity, 0) >=
        storefrontContent.minimumUnits && (
        <Link className="shop-button" href="/checkout">
          Finalizar compra
        </Link>
      )}
      <Link className="shop-button cart-continue" href="/tienda">
        Seguir comprando
      </Link>
    </main>
  );
}
