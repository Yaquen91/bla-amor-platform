'use client';

import { useEffect, useState } from 'react';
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
  available: boolean;
  priceCents: number | null;
};
type Photo = {
  src: string;
  colorId: string | null;
  patternId: string | null;
  cover: boolean;
};
type Product = {
  gallery?: Photo[];
  name: string;
  description: string;
  priceCents: number;
  promotionalCents: number | null;
  attributes: Attribute[];
  variants: Variant[];
};

const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});

export function ProductDetails({ id }: { id: string }) {
  const [product, setProduct] = useState<Product>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3001';
    void fetch(new URL('/catalog/products/' + encodeURIComponent(id), api), {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Producto no disponible');
        setProduct((await response.json()) as Product);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [id]);

  if (!product)
    return (
      <main className={styles.card}>
        <p role="status">
          {failed ? 'Producto no disponible.' : 'Cargando producto…'}
        </p>
      </main>
    );
  return <Selection key={id} product={product} />;
}

function Selection({ product }: { product: Product }) {
  const { attributes, variants } = product;
  const sizes = attributes.filter((attribute) => attribute.kind === 'size');
  const [size, setSize] = useState(
    () =>
      sizes.find((item) =>
        variants.some(
          (variant) => variant.sizeId === item.id && variant.available,
        ),
      )?.id ?? sizes[0]?.id,
  );
  const [pickedPattern, setPattern] = useState<string>();
  const [pickedColor, setColor] = useState<string>();
  const sized = variants.filter((variant) => variant.sizeId === size);
  const patterns = attributes.filter(
    (item) =>
      item.kind === 'pattern' &&
      sized.some((variant) => variant.patternId === item.id),
  );
  const readyPatterns = patterns.filter((item) =>
    sized.some((variant) => variant.patternId === item.id && variant.available),
  );
  const pattern = readyPatterns.some((item) => item.id === pickedPattern)
    ? pickedPattern
    : (readyPatterns[0]?.id ?? patterns[0]?.id);
  const combinations = sized.filter(
    (variant) => variant.patternId === (pattern ?? null),
  );
  const colors = attributes.filter(
    (item) =>
      item.kind === 'color' &&
      combinations.some((variant) => variant.colorId === item.id),
  );
  const available = combinations.filter((variant) => variant.available);
  const selected =
    available.find((variant) => variant.colorId === pickedColor) ??
    (available.length === 1 ? available[0] : undefined);
  const currentColor = colors.find((item) => item.id === selected?.colorId);
  const matching = (product.gallery ?? []).filter(
    (photo) =>
      (!photo.colorId || photo.colorId === currentColor?.id) &&
      (!photo.patternId || photo.patternId === pattern),
  );
  const specificity = (photo: Photo) =>
    Number(!!photo.colorId) + Number(!!photo.patternId) * 2;
  const ordered = [...matching].sort(
    (first, second) =>
      specificity(second) - specificity(first) ||
      Number(second.cover) - Number(first.cover),
  );
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoGroup, setPhotoGroup] = useState('');
  const group = [size, pattern, currentColor?.id].join(':');
  const photo = ordered[photoGroup === group ? photoIndex : 0];
  const basePrice = selected?.priceCents ?? product.priceCents;
  const promotion =
    selected?.priceCents == null ? product.promotionalCents : null;

  return (
    <main className={styles.card}>
      <p className={styles.brand}>
        -Bla <span>+</span>Amor
      </p>
      <h1>{product.name}</h1>
      {photo && (
        <section aria-label="Fotos del producto">
          <img
            className={styles.heroPhoto}
            src={photo.src}
            alt={product.name + (currentColor ? ' · ' + currentColor.name : '')}
          />
          {ordered.length > 1 && (
            <div className={styles.options}>
              {ordered.map((item, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={'Ver foto ' + (index + 1)}
                  aria-pressed={photo === item}
                  onClick={() => {
                    setPhotoIndex(index);
                    setPhotoGroup(group);
                  }}
                >
                  <img className={styles.galleryThumb} src={item.src} alt="" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <p className={styles.price}>
        {promotion != null && <del>{money.format(basePrice / 100)}</del>}{' '}
        {money.format((promotion ?? basePrice) / 100)}
      </p>
      {product.description && <p>{product.description}</p>}
      <fieldset>
        <legend>Talle</legend>
        <div className={styles.options}>
          {sizes.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={size === item.id}
              onClick={() => setSize(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </fieldset>
      {patterns.length > 0 && (
        <fieldset>
          <legend>Estampado</legend>
          <div className={styles.options}>
            {patterns.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={pattern === item.id}
                disabled={!readyPatterns.includes(item)}
                onClick={() => setPattern(item.id)}
              >
                {item.image && (
                  <span
                    className={styles.pattern}
                    aria-hidden="true"
                    style={{ backgroundImage: 'url(' + item.image + ')' }}
                  />
                )}
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>Color</legend>
        <p aria-live="polite">
          {currentColor?.name ??
            (available.length ? 'Elegí un color' : 'Sin stock')}
        </p>
        <div className={styles.options}>
          {colors.map((item) => {
            const soldOut = !available.some(
              (variant) => variant.colorId === item.id,
            );
            return (
              <button
                type="button"
                key={item.id}
                className={styles.color}
                aria-label={item.name + (soldOut ? ', sin stock' : '')}
                title={item.name}
                data-sold-out={soldOut}
                aria-pressed={selected?.colorId === item.id}
                disabled={soldOut}
                onClick={() => setColor(item.id)}
              >
                {item.hex ? (
                  <span
                    aria-hidden="true"
                    className={styles.swatch}
                    style={{ backgroundColor: item.hex }}
                  />
                ) : (
                  item.name
                )}
                {soldOut && <small>Sin stock</small>}
              </button>
            );
          })}
        </div>
      </fieldset>
    </main>
  );
}
