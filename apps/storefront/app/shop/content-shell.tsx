'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function ShopContent({ children }: { children: ReactNode }) {
  const shell = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = shell.current;
    const inner = content.current;
    if (!outer || !inner) return;

    const measure = () => {
      if (inner.querySelector('[data-shop-loading]')) return;
      outer.style.setProperty(
        '--shop-content-height',
        inner.offsetHeight + 'px',
      );
    };
    const resize = new ResizeObserver(measure);
    const mutations = new MutationObserver(measure);
    resize.observe(inner);
    mutations.observe(inner, { childList: true, subtree: true });
    measure();

    return () => {
      resize.disconnect();
      mutations.disconnect();
    };
  }, []);

  return (
    <div className="shop-content-shell" ref={shell}>
      <div ref={content}>{children}</div>
    </div>
  );
}
