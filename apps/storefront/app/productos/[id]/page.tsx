import { notFound } from 'next/navigation';
import { api, getCatalog } from '../../shop/catalog';
import { ProductCard } from '../../shop/product-card';
import { ProductCarousel } from '../../shop/carousel';
import { ProductDetails, type Product } from './product-details';

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await fetch(
    new URL('/catalog/products/' + encodeURIComponent(id), api),
    { cache: 'no-store' },
  ).catch(() => null);
  if (result?.status === 404) notFound();
  if (!result?.ok)
    return (
      <main className="shop-container shop-section">
        <p role="alert">No pudimos cargar el producto.</p>
      </main>
    );
  const product = (await result.json()) as Product;
  const related = product.classificationId
    ? await getCatalog(
        new URLSearchParams({ categoria: product.classificationId }),
      ).catch(() => undefined)
    : undefined;
  const suggestions =
    related?.products.filter((item) => item.id !== id).slice(0, 6) ?? [];
  const category = related?.categories.find(
    ({ id }) => id === product.classificationId,
  );
  return (
    <ProductDetails
      key={id}
      id={id}
      product={product}
      category={category}
      recommendations={
        suggestions.length > 0 && (
          <section aria-label="Productos relacionados">
            <h2>Te puede interesar</h2>
            <ProductCarousel label="Productos relacionados" compact>
              {suggestions.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </ProductCarousel>
          </section>
        )
      }
    />
  );
}
