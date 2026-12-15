import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="shop-container shop-section">
      <h1>Producto no disponible</h1>
      <p>
        <Link href="/tienda">Volver a la tienda</Link>
      </p>
    </main>
  );
}
