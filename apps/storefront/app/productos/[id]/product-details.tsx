'use client';

import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { useCart, type CartItem } from '../../shop/cart';
import { ShopIcon } from '../../shop/icon';
import { money, type Category } from '../../shop/catalog';
import { storefrontContent } from '../../shop/content';
import styles from './product.module.css';

type Attribute = {
  id: string;
  name: string;
  kind: 'size' | 'pattern' | 'color';
  hex?: string | null;
  image?: string | null;
};

type Variant = {
  id: string;
  sizeId: string;
  patternId: string | null;
  colorId: string;
  quantity: number;
  priceCents: number | null;
};

type Photo = {
  src: string;
  colorId: string | null;
  patternId: string | null;
  cover: boolean;
};

export type Product = {
  classificationId?: string | null;
  gallery?: Photo[];
  name: string;
  description: string;
  priceCents: number;
  promotionalCents: number | null;
  attributes: Attribute[];
  variants: Variant[];
};

function ProductGallery({ photos, name }: { photos: Photo[]; name: string }) {
  const [index, setIndex] = useState(0);
  const start = useRef<number | null>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const photo = photos[index] ?? photos[0];

  function move(direction: number) {
    setIndex(
      (current) => (current + direction + photos.length) % photos.length,
    );
  }

  if (!photo)
    return <div className={styles.emptyPhoto}>Sin fotos disponibles</div>;
  return (
    <section className={styles.gallery} aria-label="Fotos del producto">
      {photos.length > 1 && (
        <div className={styles.thumbnails}>
          {photos.map((item, position) => (
            <button
              key={position}
              type="button"
              aria-label={'Ver foto ' + (position + 1)}
              aria-pressed={position === index}
              onClick={() => setIndex(position)}
            >
              <img
                src={item.src}
                alt=""
                loading={position === 0 ? 'eager' : 'lazy'}
              />
            </button>
          ))}
        </div>
      )}
      <div
        className={styles.photoFrame}
        onTouchStart={(event) => {
          start.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const origin = start.current;
          start.current = null;
          const end = event.changedTouches[0]?.clientX;
          if (
            end !== undefined &&
            origin !== null &&
            photos.length > 1 &&
            Math.abs(end - origin) >= 48
          )
            move(end < origin ? 1 : -1);
        }}
      >
        <img
          className={styles.heroPhoto}
          src={photo.src}
          alt={name + ' · foto ' + (index + 1)}
        />
        {photos.length > 1 && (
          <>
            <button
              className={styles.previous}
              type="button"
              aria-label="Foto anterior"
              onClick={() => move(-1)}
            >
              ‹
            </button>
            <button
              className={styles.next}
              type="button"
              aria-label="Foto siguiente"
              onClick={() => move(1)}
            >
              ›
            </button>
          </>
        )}
        <button
          className={styles.expand}
          type="button"
          aria-label="Ampliar foto"
          onClick={() => zoom.current?.showModal()}
        >
          <span aria-hidden="true">⤢</span>
        </button>
      </div>
      {photos.length > 1 && (
        <div
          className={'shop-dots ' + styles.galleryDots}
          role="group"
          aria-label="Elegir foto"
        >
          {photos.map((_, position) => (
            <button
              key={position}
              type="button"
              aria-label={'Foto ' + (position + 1)}
              aria-current={position === index ? 'true' : undefined}
              onClick={() => setIndex(position)}
            />
          ))}
        </div>
      )}
      <dialog
        ref={zoom}
        className={styles.zoom}
        aria-label="Vista ampliada del producto"
      >
        <form method="dialog">
          <button type="submit">Cerrar</button>
        </form>
        <img src={photo.src} alt={name} />
      </dialog>
    </section>
  );
}

export function ProductDetails({
  id,
  product,
  category,
  recommendations,
}: {
  id: string;
  product: Product;
  category?: Category;
  recommendations?: ReactNode;
}) {
  const { attributes, variants } = product;
  const cart = useCart();
  const sizes = attributes.filter(({ kind }) => kind === 'size');
  const [pickedSize, setSize] = useState<string>();
  const [pickedPattern, setPattern] = useState<string>();
  const [pickedColor, setColor] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const remaining = (variant: Variant) =>
    Math.max(
      0,
      Math.min(
        variant.quantity,
        cart.items.find((item) => item.id === variant.id)?.available ??
          variant.quantity,
      ) - (cart.items.find((item) => item.id === variant.id)?.quantity ?? 0),
    );
  const size =
    pickedSize ??
    sizes.find(({ id }) =>
      variants.some(
        (variant) => variant.sizeId === id && remaining(variant) > 0,
      ),
    )?.id ??
    sizes[0]?.id;
  const sized = variants.filter(({ sizeId }) => sizeId === size);
  const patterns = attributes.filter(
    ({ kind, id }) =>
      kind === 'pattern' && sized.some(({ patternId }) => patternId === id),
  );
  const pattern =
    pickedPattern ??
    patterns.find(({ id }) =>
      sized.some(
        (variant) => variant.patternId === id && remaining(variant) > 0,
      ),
    )?.id ??
    patterns[0]?.id;
  const combinations = sized.filter(
    ({ patternId }) => patternId === (pattern ?? null),
  );
  const colors = attributes.filter(
    ({ kind, id }) =>
      kind === 'color' && combinations.some(({ colorId }) => colorId === id),
  );
  const color =
    pickedColor ??
    colors.find(({ id }) =>
      combinations.some(
        (variant) => variant.colorId === id && remaining(variant) > 0,
      ),
    )?.id ??
    colors[0]?.id;
  const selected = combinations.find(({ colorId }) => colorId === color);
  const curveVariants = color
    ? sizes.flatMap(({ id }) =>
        variants.filter(
          (variant) =>
            variant.sizeId === id &&
            variant.colorId === color &&
            variant.patternId === (pattern ?? null),
        ),
      )
    : [];
  const colorVariants = colors.flatMap(({ id }) =>
    combinations.filter(({ colorId }) => colorId === id),
  );
  const limit = selected ? remaining(selected) : 0;
  const units = Math.min(quantity, limit || 1);
  const colorName = colors.find(({ id }) => id === color)?.name;
  const photos = product.gallery ?? [];
  const matching = photos.filter(
    (photo) =>
      (!photo.colorId || photo.colorId === color) &&
      (!photo.patternId || photo.patternId === pattern),
  );
  const specificity = (photo: Photo) =>
    Number(photo.colorId === color && Boolean(color)) +
    Number(photo.patternId === pattern && Boolean(pattern));
  const gallery = [...(matching.length ? matching : photos)].sort(
    (a, b) =>
      specificity(b) - specificity(a) || Number(b.cover) - Number(a.cover),
  );
  const base = selected?.priceCents ?? product.priceCents;
  const promotion =
    selected?.priceCents == null ? product.promotionalCents : null;

  function cartLine(variant: Variant, count: number): CartItem {
    const names = [variant.sizeId, variant.patternId, variant.colorId].flatMap(
      (key) => {
        const name = attributes.find((item) => item.id === key)?.name;
        return name ? [name] : [];
      },
    );
    return {
      id: variant.id,
      productId: id,
      name: product.name,
      variant: names.join(' / '),
      cents:
        variant.priceCents ?? product.promotionalCents ?? product.priceCents,
      available: variant.quantity,
      quantity: count,
    };
  }

  const bulkActions = [
    {
      label: 'Agregar curva · todos los talles',
      icon: 'layers',
      candidates: curveVariants,
      dimension: 'sizeId',
    },
    {
      label: 'Agregar todos los colores',
      icon: 'palette',
      candidates: colorVariants,
      dimension: 'colorId',
    },
  ] as const;

  return (
    <main className="shop-container shop-section">
      <nav className="shop-breadcrumb" aria-label="Ubicación">
        <Link href="/">Inicio</Link> / <Link href="/tienda">Tienda</Link> /{' '}
        {category && (
          <>
            <Link href={'/tienda?categoria=' + encodeURIComponent(category.id)}>
              {category.name}
            </Link>{' '}
            /{' '}
          </>
        )}
        {product.name}
      </nav>
      <div className={styles.layout}>
        <ProductGallery
          key={String(color) + ':' + String(pattern)}
          photos={gallery}
          name={product.name}
        />
        <section className={styles.details} aria-labelledby="product-name">
          <header className={styles.heading}>
            <h1 id="product-name">{product.name}</h1>
            <p className={styles.price}>
              {promotion != null && promotion < base && (
                <del>{money(base)}</del>
              )}
              <strong>{money(promotion ?? base)}</strong>
            </p>
          </header>
          <div className={styles.minimum}>
            <ShopIcon name="box" />
            <div>
              <strong>
                Compra mínima de {storefrontContent.minimumUnits} unidades
              </strong>
              <span>Podés combinar prendas de toda la tienda.</span>
            </div>
          </div>
          <div className={styles.variants}>
            <fieldset>
              <legend>Talle</legend>
              <div className={styles.options}>
                {sizes.map(({ id, name }) => {
                  const available = variants.some(
                    (variant) =>
                      variant.sizeId === id && remaining(variant) > 0,
                  );
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={size === id}
                      aria-label={name + (available ? '' : ', sin stock')}
                      disabled={!available}
                      onClick={() => {
                        setSize(id);
                        setPattern(undefined);
                        setColor(undefined);
                        setQuantity(1);
                      }}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {patterns.length > 0 && (
              <fieldset>
                <legend>Estampado</legend>
                <div className={styles.options}>
                  {patterns.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={pattern === item.id}
                      disabled={
                        !sized.some(
                          (variant) =>
                            variant.patternId === item.id &&
                            remaining(variant) > 0,
                        )
                      }
                      onClick={() => {
                        setPattern(item.id);
                        setColor(undefined);
                        setQuantity(1);
                      }}
                    >
                      {item.image && (
                        <img
                          className={styles.pattern}
                          src={item.image}
                          alt=""
                        />
                      )}
                      {item.name}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend>Color{colorName && <span> · {colorName}</span>}</legend>
              <div className={styles.options}>
                {colors.map((item) => {
                  const soldOut = !combinations.some(
                    (variant) =>
                      variant.colorId === item.id && remaining(variant) > 0,
                  );
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.color}
                      aria-label={item.name + (soldOut ? ', sin stock' : '')}
                      title={item.name}
                      data-sold-out={soldOut}
                      aria-pressed={color === item.id}
                      onClick={() => {
                        setColor(item.id);
                        setQuantity(1);
                      }}
                    >
                      {item.hex ? (
                        <span
                          className={styles.swatch}
                          style={{ backgroundColor: item.hex }}
                        />
                      ) : (
                        item.name
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          <div className={styles.purchase}>
            <div className={styles.quantity} role="group" aria-label="Cantidad">
              <span>Cantidad</span>
              <div>
                <button
                  type="button"
                  aria-label="Restar una unidad"
                  disabled={units <= 1 || !limit}
                  onClick={() => setQuantity(units - 1)}
                >
                  −
                </button>
                <output aria-live="polite">{units}</output>
                <button
                  type="button"
                  aria-label="Sumar una unidad"
                  disabled={units >= limit}
                  onClick={() => setQuantity(units + 1)}
                >
                  +
                </button>
              </div>
            </div>
            {!limit && (
              <p className={styles.stock} role="status">
                Sin unidades disponibles para agregar en esta combinación.
              </p>
            )}
            <button
              className="shop-button"
              type="button"
              disabled={!selected || !limit}
              onClick={() => {
                if (selected && limit) cart.add([cartLine(selected, units)]);
              }}
            >
              <ShopIcon name="cart" /> Agregar al carrito
            </button>
            {bulkActions.map(({ label, icon, candidates, dimension }) => {
              const available = candidates.filter(
                (variant) => remaining(variant) > 0,
              );
              const names = (entries: Variant[]) =>
                entries
                  .map(
                    (variant) =>
                      attributes.find(({ id }) => id === variant[dimension])
                        ?.name,
                  )
                  .filter(Boolean)
                  .join(', ');
              const skipped = names(
                candidates.filter((variant) => remaining(variant) === 0),
              );
              const count = available.length;
              const unitsLabel = count === 1 ? 'unidad' : 'unidades';
              return (
                <div key={dimension} className={styles.curveAction}>
                  <button
                    className={styles.curve}
                    type="button"
                    disabled={!count}
                    onClick={() =>
                      cart.add(
                        available.map((variant) => cartLine(variant, 1)),
                        `Agregaste ${count} ${unitsLabel} al carrito: ${names(available)}.` +
                          (skipped
                            ? ` Sin stock disponible para agregar: ${skipped}.`
                            : ''),
                      )
                    }
                  >
                    <ShopIcon name={icon} /> {label}
                  </button>
                  {count > 0 && (
                    <small>
                      {count} {unitsLabel} · {names(available)}
                    </small>
                  )}
                  {skipped && (
                    <small className={styles.bulkStock}>
                      Sin stock disponible para agregar: {skipped}.
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          {product.description && (
            <details className={styles.description}>
              <summary>Descripción</summary>
              <p>{product.description}</p>
            </details>
          )}
        </section>
        {recommendations && (
          <div className={styles.recommendations}>{recommendations}</div>
        )}
      </div>
    </main>
  );
}
