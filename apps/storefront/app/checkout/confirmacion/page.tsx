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
      <section className="order-confirmation">
        <ReceiptDetails orderNumber={pedido} />
        <Link href="/tienda">Volver a la tienda</Link>
      </section>
    </main>
  );
}
