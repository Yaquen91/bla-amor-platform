'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ShopIcon } from './icon';

export function ProductCarousel({
  children,
  label = 'Productos',
  compact = false,
}: {
  children: ReactNode;
  label?: string;
  compact?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [stops, setStops] = useState([0]);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    function measure() {
      if (!element) return;
      const first = element.children[0];
      const photo = first?.querySelector('img');
      if (photo) {
        const image = photo.getBoundingClientRect();
        element.parentElement?.style.setProperty(
          '--carousel-arrow-top',
          image.top -
            element.parentElement.getBoundingClientRect().top +
            image.height / 2 +
            'px',
        );
      }
      const second = element.children[1];
      const width = element.clientWidth;
      const max = element.scrollWidth - width;
      const step =
        first && second
          ? second.getBoundingClientRect().left -
            first.getBoundingClientRect().left
          : 0;
      const jump = step > 0 ? step * Math.max(1, Math.round(width / step)) : 0;
      const next = [0];
      if (jump && max > 1) {
        for (let point = jump; point < max - 1; point += jump) next.push(point);
        next.push(max);
      }
      setStops(next);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const image = element.querySelector('img');
    if (image) observer.observe(image);
    measure();
    return () => observer.disconnect();
  }, [children]);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    function sync() {
      const left = element?.scrollLeft ?? 0;
      setCurrent(
        stops.reduce(
          (nearest, point, index) =>
            Math.abs(point - left) < Math.abs((stops[nearest] ?? 0) - left)
              ? index
              : nearest,
          0,
        ),
      );
    }
    sync();
    element.addEventListener('scroll', sync, { passive: true });
    return () => element.removeEventListener('scroll', sync);
  }, [stops]);

  function go(index: number) {
    track.current?.scrollTo({
      left: stops[index] ?? 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  return (
    <div className="shop-carousel-shell" data-compact={compact}>
      <div className="shop-carousel-window">
        <div
          ref={track}
          className="shop-carousel"
          aria-label={label}
          tabIndex={0}
        >
          {children}
        </div>
        {stops.length > 1 && (
          <div className="shop-carousel-controls">
            <button
              type="button"
              className="shop-carousel-prev"
              aria-label="Ver elementos anteriores"
              disabled={current === 0}
              onClick={() => go(current - 1)}
            >
              <ShopIcon name="previous" />
            </button>
            <button
              type="button"
              className="shop-carousel-next"
              aria-label="Ver más elementos"
              disabled={current === stops.length - 1}
              onClick={() => go(current + 1)}
            >
              <ShopIcon name="next" />
            </button>
          </div>
        )}
      </div>
      {stops.length > 1 && (
        <div
          className="shop-dots"
          role="group"
          aria-label={label + ' · Páginas'}
        >
          {stops.map((point, index) => (
            <button
              key={point}
              type="button"
              aria-label={'Ver página ' + (index + 1)}
              aria-current={current === index ? 'true' : undefined}
              onClick={() => go(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
