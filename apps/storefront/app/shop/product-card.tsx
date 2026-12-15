import Link from 'next/link';
import { ShopPhoto } from './photo';
import { cover, money, type ProductCardData } from './catalog';

export function ProductCard({ product }: { product: ProductCardData }) {
  const discount =
    product.baseCents > product.cents
      ? Math.round((1 - product.cents / product.baseCents) * 100)
      : 0;
  return (
    <article className="shop-product">
      <Link href={'/productos/' + product.id}>
        <div className="shop-photo">
          <ShopPhoto
            src={cover(product.id)}
            alt=""
            width={320}
            height={480}
            loading="lazy"
          />
          {!product.available ? (
            <span className="shop-badge">Sin stock</span>
          ) : (
            discount > 0 && <span className="shop-badge">−{discount}%</span>
          )}
        </div>
        <div className="shop-product-copy">
          <h3>{product.name}</h3>
          <p>
            {discount > 0 && <del>{money(product.baseCents)}</del>}{' '}
            <strong>{money(product.cents)}</strong>
          </p>
          {product.description && (
            <p className="shop-list-description">{product.description}</p>
          )}
        </div>
      </Link>
    </article>
  );
}
