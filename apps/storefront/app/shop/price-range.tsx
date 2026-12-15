'use client';

import { useState } from 'react';
import { money } from './catalog';

export function PriceRange({ from, to }: { from: string; to: string }) {
  const lower = Math.max(0, Number(from) || 0);
  const upper = Math.max(lower, Number(to) || 0);
  const limit = Math.max(100_000, Math.ceil(upper / 10_000) * 10_000);
  const [min, setMin] = useState(lower);
  const [max, setMax] = useState(to ? upper : limit);
  const [hasMax, setHasMax] = useState(Boolean(to));
  return (
    <fieldset className="catalog-price-range">
      <legend>Filtrar por precio</legend>
      <div
        className="catalog-price-track"
        style={{
          background: `linear-gradient(to right, var(--line) ${(min / limit) * 100}%, var(--brand) 0 ${(max / limit) * 100}%, var(--line) 0)`,
        }}
      >
        <input
          type="range"
          aria-label="Precio mínimo"
          min={0}
          max={limit}
          value={min}
          onChange={(event) =>
            setMin(Math.min(event.target.valueAsNumber, max))
          }
        />
        <input
          type="range"
          aria-label="Precio máximo"
          min={0}
          max={limit}
          value={max}
          onChange={(event) => {
            setMax(Math.max(event.target.valueAsNumber, min));
            setHasMax(event.target.valueAsNumber < limit);
          }}
        />
      </div>
      <div className="catalog-price-values">
        <span>{money(min * 100)}</span>
        <span>
          {money(max * 100)}
          {hasMax ? '' : '+'}
        </span>
      </div>
      <input type="hidden" name="desde" value={min || ''} />
      <input type="hidden" name="hasta" value={hasMax ? max : ''} />
    </fieldset>
  );
}
