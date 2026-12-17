import Link from 'next/link';
import { ReceiptDetails } from './receipt-details';

export default async function Confirmation({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string }>;
}) {
  const { pedido } = await searchParams;
  return (
    <main className="shop-container shop-section shop-checkout">
      <section className="checkout-panel checkout-summary">
        <h1>
          {pedido && /^\d{1,10}$/.test(pedido)
            ? 'Confirmación del pedido'
            : 'Tu pedido'}
        </h1>
        <ReceiptDetails orderNumber={pedido} />
        <Link href="/tienda">Volver a la tienda</Link>
      </section>
    </main>
  );
}
