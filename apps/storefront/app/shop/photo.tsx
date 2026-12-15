'use client';
import { useState, type ComponentProps } from 'react';

export function ShopPhoto(
  props: Omit<ComponentProps<'img'>, 'src'> & { src: string },
) {
  const [failed, setFailed] = useState<string>();
  if (failed === props.src && props.src) {
    return (
      <span
        className="shop-photo-fallback"
        role="img"
        aria-label={props.alt || 'Sin foto'}
      >
        Sin foto
      </span>
    );
  }
  return <img {...props} onError={() => setFailed(props.src)} />;
}
