import { Fragment } from 'react';
import Link from 'next/link';
import { getCatalog } from '../shop/catalog';
import { CatalogViews } from '../shop/catalog-views';
import { PriceRange } from '../shop/price-range';
import { ProductCard } from '../shop/product-card';

const keys = [
  'q',
  'categoria',
  'desde',
  'hasta',
  'orden',
  'pagina',
  'destacados',
] as const;
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supplied = await searchParams;
  const filters = new URLSearchParams();
  for (const key of keys) {
    const value = supplied[key];
    if (typeof value === 'string' && value.trim())
      filters.set(key, value.trim());
  }
  const data = await getCatalog(filters).catch(() => undefined);
  if (!data)
    return (
      <main className="shop-container shop-section">
        <h1>Tienda</h1>
        <p role="alert">No pudimos cargar el catálogo.</p>
        <Link href="/tienda">Volver a intentar</Link>
      </main>
    );
  const category = data.categories.find(
    ({ id }) => id === filters.get('categoria'),
  );
  const categoryIds = new Set(data.categories.map(({ id }) => id));
  const groups = data.categories
    .filter(({ parentId }) => !parentId || !categoryIds.has(parentId))
    .map((parent) => ({
      ...parent,
      children: data.categories.filter(
        ({ parentId }) => parentId === parent.id,
      ),
    }));
  const query = filters.get('q') ?? '';
  const last = Math.ceil(data.total / data.pageSize);
  function link(updates: Record<string, string>) {
    const params = new URLSearchParams(filters);
    params.delete('pagina');
    for (const [key, value] of Object.entries(updates)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    return params.size ? '/tienda?' + params : '/tienda';
  }
  const filterForm = (
    <form action="/tienda" className="catalog-form">
      {query && <input type="hidden" name="q" value={query} />}
      {filters.has('destacados') && (
        <input type="hidden" name="destacados" value="1" />
      )}
      <label className="catalog-mobile-category">
        Categoría
        <select name="categoria" defaultValue={category?.id ?? ''}>
          <option value="">Todas</option>
          {groups.map(({ id, name, children }) =>
            children.length ? (
              <optgroup key={id} label={name}>
                <option value={id}>Todas en {name}</option>
                {children.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.name}
                  </option>
                ))}
              </optgroup>
            ) : (
              <option key={id} value={id}>
                {name}
              </option>
            ),
          )}
        </select>
      </label>
      <fieldset>
        <legend>Precio en ARS</legend>
        <div className="shop-row">
          <label>
            Desde
            <input
              name="desde"
              type="number"
              min={0}
              defaultValue={filters.get('desde') ?? ''}
            />
          </label>
          <label>
            Hasta
            <input
              name="hasta"
              type="number"
              min={0}
              defaultValue={filters.get('hasta') ?? ''}
            />
          </label>
        </div>
      </fieldset>
      {filters.has('orden') && (
        <input type="hidden" name="orden" value={filters.get('orden') ?? ''} />
      )}
      <div className="shop-row">
        <button className="shop-button" type="submit">
          Aplicar filtros
        </button>
        <Link href="/tienda">Limpiar</Link>
      </div>
    </form>
  );
  return (
    <main className="shop-container shop-section">
      <nav className="shop-breadcrumb" aria-label="Ubicación">
        <Link href="/">Inicio</Link> / Tienda
      </nav>
      <div className="catalog-layout">
        <aside className="catalog-filters">
          <nav className="catalog-category-links" aria-label="Categorías">
            <h2>Categorías</h2>
            <Link
              href={link({ categoria: '' })}
              aria-current={!category ? 'page' : undefined}
            >
              Todas
            </Link>
            <ul className="catalog-category-tree">
              {groups.map(({ id, name, children }) => (
                <li key={id}>
                  <Link
                    href={link({ categoria: id })}
                    aria-current={category?.id === id ? 'page' : undefined}
                  >
                    {name}
                  </Link>
                  {children.length > 0 && (
                    <ul className="catalog-subcategories">
                      {children.map((child) => (
                        <li key={child.id}>
                          <Link
                            href={link({ categoria: child.id })}
                            aria-current={
                              category?.id === child.id ? 'page' : undefined
                            }
                          >
                            {child.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          <form action="/tienda" className="catalog-desktop-filter">
            {['q', 'destacados', 'orden', 'categoria'].map(
              (key) =>
                filters.has(key) && (
                  <input
                    key={key}
                    type="hidden"
                    name={key}
                    value={filters.get(key) ?? ''}
                  />
                ),
            )}
            <PriceRange
              key={
                (filters.get('desde') ?? '') +
                ':' +
                (filters.get('hasta') ?? '')
              }
              from={filters.get('desde') ?? ''}
              to={filters.get('hasta') ?? ''}
            />
            <button type="submit">Filtrar</button>
          </form>
        </aside>
        <section aria-label="Productos" className="catalog-results">
          <h1 className="catalog-title">
            {query
              ? 'Resultados para «' + query + '»'
              : (category?.name ??
                (filters.has('destacados') ? 'Destacados' : 'Tienda'))}
          </h1>
          <CatalogViews
            query={filters.toString()}
            filter={filterForm}
            count={
              data.total
                ? `Mostrando ${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} de ${data.total}`
                : '0 productos'
            }
          >
            {data.total === 0 ? (
              <div className="shop-note catalog-empty">
                <p>No encontramos productos para esos filtros.</p>
                <Link href="/tienda">Ver toda la tienda</Link>
              </div>
            ) : (
              data.products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))
            )}
          </CatalogViews>
          {last > 1 && (
            <nav
              className="shop-pagination"
              aria-label="Paginación del catálogo"
            >
              {data.page > 1 ? (
                <Link
                  aria-label="Página anterior"
                  href={link({ pagina: String(data.page - 1) })}
                >
                  ‹
                </Link>
              ) : (
                <span aria-hidden="true">‹</span>
              )}
              {Array.from({ length: last }, (_, index) => index + 1)
                .filter(
                  (page) =>
                    page === 1 ||
                    page === last ||
                    Math.abs(page - data.page) <= 1,
                )
                .map((page, index, pages) => (
                  <Fragment key={page}>
                    {page - (pages[index - 1] ?? page) > 1 && (
                      <span aria-hidden="true">…</span>
                    )}
                    {page === data.page ? (
                      <span aria-current="page" aria-label={'Página ' + page}>
                        {page}
                      </span>
                    ) : (
                      <Link
                        aria-label={'Página ' + page}
                        href={link({ pagina: String(page) })}
                      >
                        {page}
                      </Link>
                    )}
                  </Fragment>
                ))}
              {data.page < last ? (
                <Link
                  aria-label="Página siguiente"
                  href={link({ pagina: String(data.page + 1) })}
                >
                  ›
                </Link>
              ) : (
                <span aria-hidden="true">›</span>
              )}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
