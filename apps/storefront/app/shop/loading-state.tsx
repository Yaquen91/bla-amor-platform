export function ShopLoading({ label }: { label: string }) {
  return (
    <main className="shop-container shop-loading" data-shop-loading="">
      <div role="status">
        <span className="shop-spinner" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </main>
  );
}
