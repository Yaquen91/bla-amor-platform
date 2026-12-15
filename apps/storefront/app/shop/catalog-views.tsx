'use client';
import { useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ShopIcon } from './icon';

export function CatalogViews({
  children,
  filter,
  query,
  count,
}: {
  children: ReactNode;
  filter: ReactNode;
  query: string;
  count: string;
}) {
  const [view, setView] = useState('three');
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  return (
    <>
      <div className="catalog-toolbar">
        <button
          className="catalog-mobile-filter"
          type="button"
          onClick={() => dialog.current?.showModal()}
        >
          <ShopIcon name="filter" /> Filtrar
        </button>
        <div
          className="shop-views"
          role="group"
          aria-label="Vista del catálogo"
        >
          {(
            [
              ['list', 'Lista'],
              ['three', '3 columnas'],
              ['four', '4 columnas'],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              aria-label={id === 'three' ? 'Grilla principal' : label}
              title={label}
              key={id}
              aria-pressed={view === id}
              onClick={() => setView(id)}
            >
              <ShopIcon name={id} />
            </button>
          ))}
        </div>
        <label className="catalog-order">
          Ordenar por
          <select
            value={new URLSearchParams(query).get('orden') ?? ''}
            onChange={(event) => {
              const next = new URLSearchParams(query);
              next.delete('pagina');
              if (event.target.value) next.set('orden', event.target.value);
              else next.delete('orden');
              router.push(next.size ? '/tienda?' + next : '/tienda');
            }}
          >
            <option value="">Destacados</option>
            <option value="precio-asc">Menor precio</option>
            <option value="precio-desc">Mayor precio</option>
            <option value="nombre">Nombre</option>
          </select>
        </label>
        <p className="catalog-count">{count}</p>
      </div>
      <dialog
        ref={dialog}
        className="catalog-filter-dialog"
        aria-labelledby="catalog-filter-title"
      >
        <header className="shop-row">
          <h2 id="catalog-filter-title">Filtros</h2>
          <button type="button" onClick={() => dialog.current?.close()}>
            Cerrar
          </button>
        </header>
        {filter}
      </dialog>
      <div className={'shop-grid shop-grid-' + view}>{children}</div>
    </>
  );
}
