import Link from 'next/link';
import { cover, getCatalog } from './shop/catalog';
import { storefrontContent } from './shop/content';
import { ProductCard } from './shop/product-card';
import { ProductCarousel } from './shop/carousel';
import { ShopPhoto } from './shop/photo';
import { ShopIcon } from './shop/icon';
import { HeroCarousel } from './shop/hero-carousel';

export default async function Home() {
  const catalog = await getCatalog().catch(() => undefined);
  const { banners, featuredCategories } = storefrontContent;
  const products = catalog?.products ?? [];
  const choices =
    catalog?.categories
      .filter((category) =>
        featuredCategories.length
          ? featuredCategories.includes(category.id)
          : !category.parentId,
      )
      .slice(0, 6) ?? [];
  const categoryCards = await Promise.all(
    choices.map(async (category) => {
      const listing = await getCatalog(
        new URLSearchParams({ categoria: category.id }),
      ).catch(() => undefined);
      const product = listing?.products[0];
      if (!product) return undefined;
      const image = cover(product.id);
      const photo = await fetch(image, {
        method: 'HEAD',
        cache: 'no-store',
      }).catch(() => undefined);
      return photo?.ok ? { ...category, image } : undefined;
    }),
  );
  const picturedCategories = categoryCards.filter((item) => item !== undefined);
  const featured = products.filter(({ popular }) => popular);
  const campaignBanners = await Promise.all(
    banners.map(async (banner) => {
      const category = catalog?.categories.find(
        ({ name }) =>
          name.toLocaleLowerCase('es-AR') ===
          banner.category?.toLocaleLowerCase('es-AR'),
      );
      const query = category
        ? new URLSearchParams({ categoria: category.id })
        : undefined;
      const selection = query
        ? await getCatalog(query).catch(() => undefined)
        : undefined;
      const example = selection?.products[0];
      return {
        ...banner,
        href: query ? '/tienda?' + query : '/tienda',
        image: banner.image ?? (example ? cover(example.id) : ''),
        campaign: Boolean(banner.image),
      };
    }),
  );
  return (
    <main className="shop-container shop-home">
      <HeroCarousel banners={campaignBanners} />
      <div className="shop-benefits">
        <span>
          <ShopIcon name="bag" /> Compra mayorista
        </span>
        <Link href="/faq#envios">
          <ShopIcon name="truck" /> Envíos y retiros
        </Link>
        <Link href="/contacto">
          <ShopIcon name="contact" /> Contacto
        </Link>
      </div>
      {picturedCategories.length > 0 && (
        <section className="shop-section">
          <div className="shop-row">
            <h2>Categorías</h2>
            <Link href="/tienda">Ver todas</Link>
          </div>
          <ProductCarousel label="Categorías">
            {picturedCategories.map((category) => (
              <Link
                className="shop-category-card"
                key={category.id}
                href={'/tienda?categoria=' + category.id}
              >
                <ShopPhoto
                  src={category.image}
                  alt=""
                  width={240}
                  height={260}
                  loading="lazy"
                />
                <strong>
                  {category.name} <span aria-hidden="true">→</span>
                </strong>
              </Link>
            ))}
          </ProductCarousel>
        </section>
      )}
      {products.length ? (
        <section className="shop-section">
          <div className="shop-row">
            <h2>{featured.length ? 'Destacados' : 'Explorá la tienda'}</h2>
            <Link href={featured.length ? '/tienda?destacados=1' : '/tienda'}>
              Ver todos
            </Link>
          </div>
          <ProductCarousel>
            {(featured.length ? featured : products)
              .slice(0, 8)
              .map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
          </ProductCarousel>
        </section>
      ) : (
        <p className="shop-note">
          {catalog
            ? 'Todavía no hay productos publicados en la tienda.'
            : 'No pudimos mostrar los productos en este momento.'}
        </p>
      )}
    </main>
  );
}
