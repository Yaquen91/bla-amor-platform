import type { Metadata } from 'next';
import { StoreFooter } from './shop/footer';
import type { ReactNode } from 'react';
import { getCatalog } from './shop/catalog';
import { CartProvider } from './shop/cart';
import { ShopContent } from './shop/content-shell';
import { StoreHeader } from './shop/header';
import './shop.css';

export const metadata: Metadata = {
  title: {
    default: 'Bla+Amor · Indumentaria mayorista',
    template: '%s · Bla+Amor',
  },
  description: 'Explorá las colecciones de indumentaria mayorista de Bla+Amor.',
};
export default async function Layout({ children }: { children: ReactNode }) {
  const catalog = await getCatalog().catch(() => undefined);
  return (
    <html lang="es-AR">
      <body>
        <CartProvider>
          <StoreHeader categories={catalog?.categories ?? []} />
          <ShopContent>{children}</ShopContent>
          <StoreFooter />
        </CartProvider>
      </body>
    </html>
  );
}
