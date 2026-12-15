'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { storefrontContent } from './content';

export type Banner = {
  title: string;
  description: string;
  action: string;
  image: string;
  href: string;
  campaign: boolean;
};

export function HeroCarousel({ banners }: { banners: Banner[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [allowsMotion, setAllowsMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setAllowsMotion(!preference.matches && !document.hidden);
    sync();
    preference.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      preference.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const count = banners.length;
  useEffect(() => {
    if (paused || hovered || focused || !allowsMotion || count < 2) return;
    const timer = window.setTimeout(() => {
      setCurrent((previous) => (previous + 1) % count);
    }, storefrontContent.bannerInterval);
    return () => window.clearTimeout(timer);
  }, [allowsMotion, count, current, focused, hovered, paused]);

  const banner = banners[current];
  if (!banner) return null;
  return (
    <section
      className="shop-hero-carousel"
      aria-label="Campañas de la tienda"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <div
        className={'shop-hero' + (banner.campaign ? '' : ' shop-hero-product')}
      >
        <div className="shop-hero-copy">
          <p>Indumentaria mayorista</p>
          <h1>{banner.title}</h1>
          <p>{banner.description}</p>
          <Link className="shop-button" href={banner.href}>
            {banner.action}
          </Link>
        </div>
        {banner.image && (
          <Image
            src={banner.image}
            alt=""
            width={1536}
            height={1024}
            sizes="(max-width: 760px) 50vw, 1240px"
            preload={current === 0}
            unoptimized={!banner.image.startsWith('/')}
          />
        )}
      </div>
      {count > 1 && (
        <div className="shop-hero-controls">
          <div className="shop-dots" role="group" aria-label="Elegir banner">
            {banners.map(({ title }, index) => (
              <button
                key={title}
                type="button"
                aria-label={'Ver banner ' + (index + 1) + ': ' + title}
                aria-current={current === index ? 'true' : undefined}
                onClick={() => setCurrent(index)}
              />
            ))}
          </div>
          {allowsMotion && (
            <button
              type="button"
              className="shop-play"
              onClick={() => setPaused(!paused)}
            >
              {paused ? 'Reanudar' : 'Pausar'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
