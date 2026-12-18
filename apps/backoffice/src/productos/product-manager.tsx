import { adminPath, navigateAdmin } from '../administracion/admin-routes';
import { ProductImport } from './product-import';
import { LoadingStatus } from '../compartido/backoffice-feedback';
import { BackofficePagination } from '../compartido/backoffice-pagination';
import { QuantityInput } from '../compartido/quantity-input';
import { CollageEditor, type Collage } from './collage-editor';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';

type Request = <T>(
  path?: string,
  method?: string,
  data?: unknown,
) => Promise<T>;
type AssociatedProduct = { id: string; name: string; code: string };

export class CatalogRequestError extends Error {
  constructor(
    message: string,
    readonly products?: AssociatedProduct[],
  ) {
    super(message);
  }
}

export type Category = { id: string; name: string; parentId: string | null };
type Attribute = {
  id: string;
  kind: 'size' | 'color' | 'pattern';
  name: string;
};
type Photo = {
  src: string;
  colorId: string | null;
  patternId: string | null;
  cover: boolean;
  collage?: Collage;
};
type Row = {
  id?: string;
  sku?: string;
  sizeId: string;
  colorId: string;
  patternId: string | null;
  counted: number;
  reserve?: number;
  posReserved?: number;
  priceCents: number | null;
};
type Product = {
  id: string;
  code: string;
  name: string;
  category: string;
  classificationId: string | null;
  description: string;
  priceCents: number;
  promotionalCents: number | null;
  web: boolean;
  pos: boolean;
  archived: boolean;
  popular: boolean;
  restocked: boolean;
  gallery: Photo[];
  variants: Row[];
};
type ProductSummary = Omit<Product, 'gallery' | 'variants'> & {
  thumbnail?: string;
  variants: number;
  available: number;
  hasHistory: boolean;
  classification: (Category & { parent: Category | null }) | null;
};
type ProductPage = { total: number; page: number; products: ProductSummary[] };
type Actions = { request: Request; categories: Category[] };
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
const unsetRow: Row = {
  sizeId: '',
  colorId: '',
  patternId: null,
  counted: 0,
  priceCents: null,
};
const price = (value: FormDataEntryValue | null) =>
  value ? Math.round(Number(value) * 100) : null;
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'No se pudo completar la operación.';

function categoryOptions(categories: Category[]) {
  return categories
    .filter((category) => !category.parentId)
    .flatMap((parent) => [
      <option key={parent.id} value={parent.id}>
        {parent.name}
      </option>,
      ...categories
        .filter((child) => child.parentId === parent.id)
        .map((child) => (
          <option
            key={child.id}
            value={child.id}
            title={parent.name + ' / ' + child.name}
          >
            {'↳ ' + child.name}
          </option>
        )),
    ]);
}

export function CategoryPanel({ request, categories: initial }: Actions) {
  const [categories, setCategories] = useState(initial);
  const [editing, setEditing] = useState<Category>();
  const [removing, setRemoving] = useState<Category>();
  const [message, setMessage] = useState('');
  const [blocked, setBlocked] = useState<CatalogRequestError>();
  const blockedDialog = useRef<HTMLDialogElement>(null);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/categories/' + removing.id, 'DELETE');
      setCategories((current) =>
        current.filter((row) => row.id !== removing.id),
      );
      if (editing?.id === removing.id) setEditing(undefined);
      setRemoving(undefined);
      setMessage('Categoría eliminada.');
    } catch (failure) {
      if (failure instanceof CatalogRequestError && failure.products?.length) {
        setBlocked(failure);
        blockedDialog.current?.showModal();
      } else {
        setError(errorText(failure));
      }
    } finally {
      setBusy(false);
    }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const result = await request<Category>(
        editing ? '/categories/' + editing.id : '/categories',
        editing ? 'PATCH' : 'POST',
        {
          name: data.get('name'),
          parentId: data.get('parentId') || null,
        },
      );
      setCategories((current) =>
        [...current.filter((row) => row.id !== result.id), result].sort(
          (a, b) => a.name.localeCompare(b.name, 'es-AR'),
        ),
      );
      form.reset();
      setEditing(undefined);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="catalog-sections">
      <form
        key={editing?.id ?? 'new'}
        className="orders-table catalog-card backoffice-block"
        onSubmit={save}
      >
        <h2>
          {editing ? 'Editar categoría' : 'Agregar categoría o subcategoría'}
        </h2>
        {!removing && error && <p role="alert">{error}</p>}
        <fieldset disabled={busy}>
          <div className="shipping-fields">
            <label>
              Nombre{' '}
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Categoría principal{' '}
              <select name="parentId" defaultValue={editing?.parentId ?? ''}>
                <option value="">Ninguna · Es categoría principal</option>
                {categories
                  .filter((row) => !row.parentId && row.id !== editing?.id)
                  .map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="shipping-form-actions">
            {editing && (
              <button type="button" onClick={() => setEditing(undefined)}>
                Cancelar
              </button>
            )}
            <button className="shipping-primary">
              {editing ? 'Guardar cambios' : 'Agregar'}
            </button>
          </div>
        </fieldset>
      </form>
      <section className="orders-table catalog-card backoffice-block">
        <h2>Categorías y subcategorías</h2>
        <dialog
          ref={blockedDialog}
          className="category-blocked-dialog"
          aria-labelledby="category-blocked-title"
          onClose={() => setBlocked(undefined)}
        >
          <h2 id="category-blocked-title">
            No se puede eliminar «{removing?.name}»
          </h2>
          <p>{blocked?.message}</p>
          <p>
            Abrí cada producto para reasignarlo o buscalo por nombre o código en
            Todos los productos.
          </p>
          <ul>
            {blocked?.products?.map((product) => (
              <li key={product.code}>
                <a href={adminPath('editar-producto/' + product.id)}>
                  {product.name}
                </a>{' '}
                <span>· {product.code}</span>
              </li>
            ))}
          </ul>
          <div className="shipping-form-actions">
            <button
              type="button"
              onClick={() => blockedDialog.current?.close()}
            >
              Cerrar
            </button>
            <a href={adminPath('productos')}>Ir a Todos los productos</a>
          </div>
        </dialog>
        {message && <p role="status">{message}</p>}
        {removing && (
          <div role="group" aria-label="Confirmar eliminación">
            <p>¿Eliminar «{removing.name}»?</p>
            {error && <p role="alert">{error}</p>}
            <div className="shipping-form-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRemoving(undefined);
                  setError('');
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
              >
                Confirmar eliminación
              </button>
            </div>
          </div>
        )}
        {categories.length ? (
          <div
            className="orders-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Listado de categorías"
          >
            <table className="backoffice-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Categoría principal</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.name}</th>
                    <td>
                      {categories.find((item) => item.id === row.parentId)
                        ?.name ?? '—'}
                    </td>
                    <td>
                      <div className="product-row-actions">
                        <button
                          className="product-action"
                          title="Editar"
                          aria-label={'Editar ' + row.name}
                          type="button"
                          disabled={busy || !!removing}
                          onClick={() => {
                            setEditing(row);
                            setError('');
                          }}
                        >
                          <ProductActionIcon name="edit" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || !!removing}
                          className="product-action"
                          title="Eliminar"
                          aria-label={'Eliminar ' + row.name}
                          onClick={() => {
                            setRemoving(row);
                            setError('');
                            setMessage('');
                          }}
                        >
                          <ProductActionIcon name="delete" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Todavía no hay categorías.</p>
        )}
      </section>
    </div>
  );
}

const productActionPaths = {
  enabled: 'm5 12 4 4L19 6',
  disabled: 'm7 7 10 10M17 7 7 17',
  edit: 'm14 5 5 5M4 20l4-.9L20 7l-3-3L5 16z',
  view: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  archive: 'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
  delete: 'M3 6h18 M9 6V4h6v2 M6 6l1 14h10l1-14 M10 10v6 M14 10v6',
};

export function ProductActionIcon({
  name,
}: {
  name: keyof typeof productActionPaths;
}) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={productActionPaths[name]} />
    </svg>
  );
}

function ChannelStatus({
  enabled,
  channel,
}: {
  enabled: boolean;
  channel: 'Web' | 'POS';
}) {
  const label =
    channel === 'Web'
      ? enabled
        ? 'Visible en web'
        : 'Oculto en web'
      : enabled
        ? 'Habilitado en POS'
        : 'Deshabilitado en POS';
  return (
    <span
      className="product-channel-status"
      data-enabled={enabled}
      role="img"
      aria-label={label}
      title={label}
    >
      <ProductActionIcon name={enabled ? 'enabled' : 'disabled'} />
    </span>
  );
}

const pageSize = 25;
export function ProductManager({
  request,
  categories,
  attributes,
  creating,
}: Actions & { attributes: Attribute[]; creating: boolean }) {
  const [results, setResults] = useState<ProductPage>();
  const [listFailed, setListFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<{
    product: ProductSummary;
    archive: boolean;
  }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (creating) return;
    let current = true;
    const timer = window.setTimeout(() => {
      setListFailed(false);
      const params = new URLSearchParams({
        q: search,
        category,
        channel,
        page: String(page),
      });
      void request<ProductPage>('/products?' + params)
        .then((next) => {
          if (current) setResults(next);
        })
        .catch(() => {
          if (current) setListFailed(true);
        });
    }, 160);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [creating, request, search, category, channel, page, revision]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (creating)
    return (
      <ProductEditor
        request={request}
        categories={categories}
        attributes={attributes}
        onDone={() => navigateAdmin(adminPath('productos'))}
      />
    );

  return (
    <section className="orders-table catalog-card backoffice-block">
      <div className="catalog-import-actions">
        <a href={adminPath('nuevo-producto')}>Nuevo producto</a>
        <ProductImport
          request={request}
          onImported={(notice) => {
            setMessage(notice);
            setRevision((value) => value + 1);
          }}
        />
      </div>
      <div className="shipping-fields product-filters">
        <label>
          Buscar productos{' '}
          <input
            type="search"
            maxLength={160}
            placeholder="Nombre, código o SKU"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Categoría{' '}
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas</option>
            {categoryOptions(categories)}
          </select>
        </label>
        <label>
          Visibilidad{' '}
          <select
            value={channel}
            onChange={(event) => {
              setChannel(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos los activos</option>
            <option value="web">Visible en web</option>
            <option value="pos">Disponible en POS</option>
            <option value="hidden">Oculto en ambos</option>
            <option value="archived">Archivados</option>
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {pending && (
        <div
          role="group"
          aria-label={
            pending.archive ? 'Confirmar archivo' : 'Confirmar eliminación'
          }
        >
          <p>
            {pending.archive ? '¿Archivar' : '¿Eliminar'} {pending.product.name}
            ?
          </p>
          <div className="shipping-form-actions">
            <button
              disabled={busy}
              type="button"
              onClick={() => setPending(undefined)}
            >
              Cancelar
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() =>
                void action(async () => {
                  const path = '/products/' + pending.product.id;
                  await request(
                    pending.archive ? path + '/archive' : path,
                    pending.archive ? 'POST' : 'DELETE',
                  );
                  setMessage(
                    pending.archive
                      ? 'Producto archivado.'
                      : 'Producto eliminado.',
                  );
                  setPending(undefined);
                  setRevision((value) => value + 1);
                })
              }
            >
              {pending.archive ? 'Confirmar archivo' : 'Confirmar eliminación'}
            </button>
          </div>
        </div>
      )}
      {listFailed && (
        <div role="alert">
          <p>No se pudo cargar el catálogo.</p>
          <button
            type="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Reintentar
          </button>
        </div>
      )}
      {!results ? (
        !listFailed && <LoadingStatus>Cargando productos…</LoadingStatus>
      ) : results.total === 0 ? (
        <p>No hay productos para mostrar.</p>
      ) : (
        <>
          <div
            className="orders-table-scroll"
            role="region"
            aria-label="Listado de productos"
            tabIndex={0}
          >
            <table className="backoffice-table">
              <thead>
                <tr>
                  {[
                    'Producto',
                    'Código',
                    'Categoría',
                    'Precio',
                    'Variantes',
                    'Disponible',
                    'Web',
                    'POS',
                    'Acciones',
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.products.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <span className="product-table-title">
                        {row.thumbnail && (
                          <img
                            src={row.thumbnail}
                            width={44}
                            height={44}
                            alt=""
                          />
                        )}
                        {row.name}
                      </span>
                    </th>
                    <td>{row.code}</td>
                    <td>
                      {[
                        row.classification?.parent?.name,
                        row.classification?.name,
                      ]
                        .filter(Boolean)
                        .join(' / ') ||
                        row.category ||
                        'Sin categoría'}
                    </td>
                    <td>
                      {money.format(
                        (row.promotionalCents ?? row.priceCents) / 100,
                      )}
                    </td>
                    <td>{row.variants}</td>
                    <td>{row.available}</td>
                    <td>
                      <ChannelStatus channel="Web" enabled={row.web} />
                    </td>
                    <td>
                      <ChannelStatus channel="POS" enabled={row.pos} />
                    </td>
                    <td>
                      <div className="product-row-actions">
                        <button
                          className="product-action"
                          aria-label="Editar producto"
                          title="Editar"
                          type="button"
                          disabled={busy || !!pending}
                          onClick={() =>
                            navigateAdmin(
                              adminPath('editar-producto/' + row.id),
                            )
                          }
                        >
                          <ProductActionIcon name="edit" />
                        </button>
                        {row.web && (
                          <a
                            className="product-action"
                            aria-label="Ver ficha del producto"
                            title="Ver ficha"
                            href={
                              new URL(
                                '/productos/' + row.id,
                                import.meta.env.VITE_STOREFRONT_BASE_URL ||
                                  'http://127.0.0.1:3000',
                              ).href
                            }
                          >
                            <ProductActionIcon name="view" />
                          </a>
                        )}
                        {!row.archived && (
                          <button
                            className="product-action"
                            aria-label="Archivar producto"
                            title="Archivar"
                            type="button"
                            disabled={busy || !!pending}
                            onClick={() =>
                              setPending({ product: row, archive: true })
                            }
                          >
                            <ProductActionIcon name="archive" />
                          </button>
                        )}
                        {!row.hasHistory && (
                          <button
                            className="product-action"
                            aria-label="Eliminar producto"
                            title="Eliminar"
                            type="button"
                            disabled={busy || !!pending}
                            onClick={() =>
                              setPending({ product: row, archive: false })
                            }
                          >
                            <ProductActionIcon name="delete" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <BackofficePagination
            page={results.page}
            pageSize={pageSize}
            total={results.total}
            label="Paginación de productos"
            singular="producto"
            plural="productos"
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}

export function ProductEditPage({
  request,
  categories,
  attributes,
  id,
}: Actions & { attributes: Attribute[]; id: string }) {
  const [product, setProduct] = useState<Product>();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void request<Product>('/products/' + encodeURIComponent(id))
      .then((result) => {
        if (current) setProduct(result);
      })
      .catch((failure: unknown) => {
        if (current) setError(errorText(failure));
      });
    return () => {
      current = false;
    };
  }, [id, request]);
  if (error) return <p role="alert">{error}</p>;
  if (!product) return <LoadingStatus>Cargando producto…</LoadingStatus>;
  return (
    <ProductEditor
      product={product}
      request={request}
      categories={categories}
      attributes={attributes}
      onDone={() => {
        navigateAdmin(adminPath('productos'));
      }}
    />
  );
}

function ProductEditor({
  request,
  categories,
  attributes,
  product,
  onDone,
}: Actions & {
  attributes: Attribute[];
  product?: Product;
  onDone: (saved: boolean) => void;
}) {
  const [rows, setRows] = useState(() =>
    (product?.variants ?? [unsetRow]).map((row, key) => ({ ...row, key })),
  );
  const [patterned, setPatterned] = useState(
    !!product?.variants.some((row) => row.patternId),
  );
  const [gallery, setGallery] = useState<Photo[]>(product?.gallery ?? []);
  const [collageIndex, setCollageIndex] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragged, setDragged] = useState<number>();
  const [dropTarget, setDropTarget] = useState<number>();
  const [uploadHover, setUploadHover] = useState(false);
  const [preview, setPreview] = useState<{ src: string; label: string }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState('');
  const opts = (kind: Attribute['kind']) =>
    attributes.filter((value) => value.kind === kind);
  const update = (key: number, values: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...values } : row)),
    );
  const move = (from: number, to: number) =>
    setGallery((current) => {
      if (from === to || to < 0 || to >= current.length) return current;
      const next = [...current];
      const [photo] = next.splice(from, 1);
      if (photo) next.splice(to, 0, photo);
      return next;
    });
  async function upload(files: File[]) {
    if (!files.length || uploading) return;
    setImageError('');
    setUploading(true);
    try {
      if (files.length + gallery.length > 16)
        throw new Error('Podés cargar hasta 16 imágenes.');
      const loaded: string[] = [];
      for (const file of files) loaded.push(await photoData(file));
      setGallery((current) => [
        ...current,
        ...loaded.map((src) => ({
          src,
          colorId: null,
          patternId: null,
          cover: false,
        })),
      ]);
    } catch (failure) {
      setImageError(errorText(failure));
    } finally {
      setUploading(false);
    }
  }
  function selectCover(index: number) {
    setGallery((current) => {
      const selected = current[index];
      return current.map((item, key) =>
        item.colorId === selected?.colorId &&
        item.patternId === selected.patternId
          ? { ...item, cover: index === key }
          : item,
      );
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (new Blob([JSON.stringify(gallery)]).size > 3_800_000) {
      setError(
        'La galería supera el tamaño permitido. Quitá algunas imágenes o collages.',
      );
      return;
    }
    const web = fields.has('web');
    if (
      web &&
      !gallery.some(
        (photo) => photo.cover && !photo.colorId && !photo.patternId,
      )
    ) {
      setError('Elegí una portada general para publicar en la web.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request(
        product ? '/products/' + product.id : '/products',
        product ? 'PATCH' : 'POST',
        {
          name: fields.get('name'),
          code: fields.get('code'),
          classificationId: fields.get('classificationId'),
          description: fields.get('description'),
          priceCents: price(fields.get('price')),
          promotionalCents: price(fields.get('promotion')),
          web,
          pos: fields.has('pos'),
          popular: fields.has('popular'),
          restocked: fields.has('restocked'),
          gallery,
          variants: rows.map((row) => {
            const original = product?.variants.find(
              (variant) => variant.id === row.id,
            );
            const unchanged =
              original &&
              original.sizeId === row.sizeId &&
              original.colorId === row.colorId &&
              original.patternId === (patterned ? row.patternId : null) &&
              original.counted === row.counted;
            return {
              sizeId: row.sizeId,
              colorId: row.colorId,
              patternId: patterned ? row.patternId : null,
              counted: unchanged ? null : row.counted,
              priceCents: row.priceCents,
            };
          }),
        },
      );
      onDone(true);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!opts('size').length || !opts('color').length)
    return (
      <p>
        Agregá primero un <a href={adminPath('talles')}>talle</a> y un{' '}
        <a href={adminPath('colores')}>color</a>.
      </p>
    );
  const selectedColors = opts('color').filter((item) =>
    rows.some((row) => row.colorId === item.id),
  );
  const selectedPatterns = patterned
    ? opts('pattern').filter((item) =>
        rows.some((row) => row.patternId === item.id),
      )
    : [];
  const option = (item: Attribute) => (
    <option key={item.id} value={item.id}>
      {item.name}
    </option>
  );

  return (
    <>
      <form
        className="catalog-sections product-editor"
        onSubmit={(event) => void save(event)}
      >
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy}
        >
          <legend>{product ? 'Editar producto' : 'Datos del producto'}</legend>
          <div className="shipping-fields">
            <label>
              Nombre{' '}
              <input
                name="name"
                required
                maxLength={160}
                defaultValue={product?.name}
              />
            </label>
            <label>
              Código de artículo (opcional){' '}
              <input name="code" maxLength={64} defaultValue={product?.code} />
            </label>
          </div>
          <label className="product-description">
            Descripción{' '}
            <textarea
              name="description"
              rows={6}
              maxLength={5000}
              defaultValue={product?.description}
            />
          </label>
        </fieldset>
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy}
        >
          <legend>Clasificación</legend>
          <label>
            Categoría o subcategoría{' '}
            <select
              name="classificationId"
              defaultValue={product?.classificationId ?? ''}
            >
              <option value="">Sin categoría</option>
              {categoryOptions(categories)}
            </select>
          </label>
          {!product?.classificationId && product?.category && (
            <p>Clasificación anterior: {product.category}</p>
          )}
        </fieldset>
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy}
        >
          <legend>Precios</legend>
          <div className="shipping-fields">
            <label>
              Precio base (ARS){' '}
              <input
                name="price"
                required
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={product ? product.priceCents / 100 : ''}
              />
            </label>
            <label>
              Precio promocional (ARS){' '}
              <input
                name="promotion"
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={
                  product?.promotionalCents
                    ? product.promotionalCents / 100
                    : ''
                }
              />
            </label>
          </div>
        </fieldset>
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy}
        >
          <legend>Variantes y stock</legend>
          <label className="product-checkbox">
            <input
              type="checkbox"
              checked={patterned}
              onChange={(event) => setPatterned(event.target.checked)}
            />{' '}
            Tiene estampado
          </label>
          <div className="shipping-form-actions">
            <button
              type="button"
              className="product-action-variant"
              disabled={rows.length >= 300}
              onClick={() =>
                setRows((current) => [
                  ...current,
                  {
                    ...unsetRow,
                    key: Math.max(...current.map((item) => item.key)) + 1,
                  },
                ])
              }
            >
              Agregar variante
            </button>
          </div>
          {rows.map((row, index) => {
            const saved = row.id
              ? product?.variants.find((variant) => variant.id === row.id)
              : undefined;
            return (
              <fieldset key={row.key} className="product-variant">
                <legend>
                  Variante {index + 1}
                  {row.sku && ' · ' + row.sku}
                </legend>
                <div className="shipping-fields">
                  <label>
                    Talle{' '}
                    <select
                      required
                      value={row.sizeId}
                      onChange={(event) =>
                        update(row.key, { sizeId: event.target.value })
                      }
                    >
                      <option value="">Seleccioná</option>
                      {opts('size').map(option)}
                    </select>
                  </label>
                  {patterned && (
                    <label>
                      Estampado{' '}
                      <select
                        required
                        value={row.patternId ?? ''}
                        onChange={(event) =>
                          update(row.key, {
                            patternId: event.target.value || null,
                          })
                        }
                      >
                        <option value="">Seleccioná</option>
                        {opts('pattern').map(option)}
                      </select>
                    </label>
                  )}
                  <label>
                    Color{' '}
                    <select
                      required
                      value={row.colorId}
                      onChange={(event) =>
                        update(row.key, { colorId: event.target.value })
                      }
                    >
                      <option value="">Seleccioná</option>
                      {opts('color').map(option)}
                    </select>
                  </label>
                  <label>
                    Stock físico{' '}
                    <QuantityInput
                      required
                      min={0}
                      max={1000000}
                      value={Number.isNaN(row.counted) ? '' : row.counted}
                      onChange={(event) =>
                        update(row.key, { counted: event.target.valueAsNumber })
                      }
                    />
                  </label>
                  <label>
                    Precio propio (opcional){' '}
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      defaultValue={
                        row.priceCents == null ? '' : row.priceCents / 100
                      }
                      onChange={(event) =>
                        update(row.key, {
                          priceCents: price(event.target.value),
                        })
                      }
                    />
                  </label>
                </div>
                {saved && (
                  <dl
                    className="product-variant-stock"
                    aria-label="Stock guardado de la variante"
                  >
                    <div>
                      <dt>Respaldo</dt>
                      <dd>{saved.reserve ?? 0}</dd>
                    </div>
                    {(saved.posReserved ?? 0) > 0 && (
                      <div>
                        <dt>Reservado en ventas</dt>
                        <dd>{saved.posReserved}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Disponible</dt>
                      <dd>
                        {saved.counted -
                          (saved.reserve ?? 0) -
                          (saved.posReserved ?? 0)}
                      </dd>
                    </div>
                  </dl>
                )}
                {rows.length > 1 && (
                  <div className="shipping-form-actions">
                    <button
                      type="button"
                      onClick={() =>
                        setRows((current) =>
                          current.filter((item) => item.key !== row.key),
                        )
                      }
                    >
                      Quitar variante
                    </button>
                  </div>
                )}
              </fieldset>
            );
          })}
        </fieldset>
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy || uploading}
        >
          <legend>Imágenes</legend>
          <div className="shipping-form-actions collage-launch">
            <button
              type="button"
              className="product-action-collage"
              disabled={gallery.length >= 16}
              onClick={() => setCollageIndex(-1)}
            >
              Crear collage
            </button>
          </div>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp"
            multiple
            aria-label="Fotos del producto"
            onChange={(event) => {
              void upload(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = '';
            }}
          />
          <button
            type="button"
            className="pattern-dropzone"
            data-dragging={uploadHover}
            onClick={() => fileInput.current?.click()}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              setUploadHover(true);
            }}
            onDragLeave={() => setUploadHover(false)}
            onDrop={(event) => {
              event.preventDefault();
              setUploadHover(false);
              if (!busy) void upload(Array.from(event.dataTransfer.files));
            }}
          >
            <strong>
              {uploading
                ? 'Preparando imágenes…'
                : 'Arrastrá las imágenes o elegí archivos'}
            </strong>
            <span>JPG, PNG o WebP · hasta 16 fotos</span>
          </button>
          {gallery.length > 1 && (
            <p className="product-gallery-hint">
              Arrastrá las fotos para cambiar su orden.
            </p>
          )}
          {imageError && <p role="alert">{imageError}</p>}
          <div className="product-gallery">
            {gallery.map((photo, index) => (
              <div
                className="product-photo"
                data-cover={photo.cover}
                data-drop-target={dropTarget === index && dragged !== index}
                key={index}
                onDragStart={(event) => {
                  setDragged(index);
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', String(index));
                }}
                onDragEnd={() => {
                  setDragged(undefined);
                  setDropTarget(undefined);
                }}
                onDragOver={(event) => {
                  if (dragged !== undefined) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    setDropTarget(index);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged !== undefined) move(dragged, index);
                  setDragged(undefined);
                  setDropTarget(undefined);
                }}
              >
                <div className="product-preview-anchor" draggable>
                  <img
                    className="product-drag-image"
                    src={photo.src}
                    alt={'Imagen ' + (index + 1)}
                    draggable={false}
                  />
                  <button
                    type="button"
                    className="product-zoom"
                    aria-label={'Ampliar imagen ' + (index + 1)}
                    title="Ampliar foto"
                    onClick={() => {
                      setPreview({
                        src: photo.src,
                        label: 'Imagen ' + (index + 1),
                      });
                      previewDialog.current?.showModal();
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    >
                      <circle cx="10.5" cy="10.5" r="6.5" />
                      <path d="m16 16 5 5M7.5 10.5h6m-3-3v6" />
                    </svg>
                  </button>
                </div>
                <label className="product-photo-color">
                  Color{' '}
                  <select
                    aria-describedby={
                      photo.colorId ? undefined : 'photo-color-scope-' + index
                    }
                    value={photo.colorId ?? ''}
                    onChange={(event) => {
                      const value = event.target.value || null;
                      setGallery((current) =>
                        current.map((item, key) =>
                          key === index
                            ? { ...item, colorId: value, cover: false }
                            : item,
                        ),
                      );
                    }}
                  >
                    <option value="">Todos los colores</option>
                    {selectedColors.map(option)}
                  </select>
                  {!photo.colorId && (
                    <span
                      className="product-color-tooltip"
                      role="tooltip"
                      id={'photo-color-scope-' + index}
                    >
                      {photo.patternId
                        ? 'Todos los colores de este estampado'
                        : 'Todos los colores de este producto'}
                    </span>
                  )}
                </label>
                {patterned && (
                  <label>
                    Estampado{' '}
                    <select
                      value={photo.patternId ?? ''}
                      onChange={(event) => {
                        const value = event.target.value || null;
                        setGallery((current) =>
                          current.map((item, key) =>
                            key === index
                              ? { ...item, patternId: value, cover: false }
                              : item,
                          ),
                        );
                      }}
                    >
                      <option value="">Cualquier estampado</option>
                      {selectedPatterns.map(option)}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  className="product-cover-button"
                  aria-pressed={photo.cover}
                  onClick={() => selectCover(index)}
                >
                  {photo.cover ? 'Portada seleccionada' : 'Seleccionar portada'}
                </button>
                {photo.collage && (
                  <button type="button" onClick={() => setCollageIndex(index)}>
                    Editar collage
                  </button>
                )}
                <div className="shipping-row-actions product-photo-actions">
                  <button
                    type="button"
                    onClick={() =>
                      setGallery((current) =>
                        current.filter((_, key) => key !== index),
                      )
                    }
                  >
                    Quitar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </fieldset>
        <dialog
          ref={previewDialog}
          className="product-preview-dialog"
          aria-label="Vista ampliada de la foto"
          onClose={() => setPreview(undefined)}
          onClick={(event) => {
            if (event.target === event.currentTarget)
              event.currentTarget.close();
          }}
        >
          <button type="button" onClick={() => previewDialog.current?.close()}>
            Cerrar foto
          </button>
          {preview && <img src={preview.src} alt={preview.label} />}
        </dialog>
        <fieldset
          className="orders-table catalog-card backoffice-block"
          disabled={busy}
        >
          <legend>Publicación</legend>
          {product?.archived && <p>Producto archivado.</p>}
          <div className="shipping-row-actions">
            <label className="product-checkbox">
              <input
                name="web"
                type="checkbox"
                defaultChecked={product?.web}
                disabled={product?.archived}
              />{' '}
              Visible en web
            </label>
            <label className="product-checkbox">
              <input
                name="pos"
                type="checkbox"
                defaultChecked={product?.pos}
                disabled={product?.archived}
              />{' '}
              Disponible en POS
            </label>
            <label className="product-checkbox">
              <input
                name="popular"
                type="checkbox"
                defaultChecked={product?.popular}
              />{' '}
              Popular
            </label>
            <label className="product-checkbox">
              <input
                name="restocked"
                type="checkbox"
                defaultChecked={product?.restocked}
              />{' '}
              Volvió el stock
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="shipping-form-actions">
            <button type="button" onClick={() => onDone(false)}>
              Cancelar
            </button>
            <button className="shipping-primary" disabled={uploading}>
              {product ? 'Guardar cambios' : 'Guardar producto'}
            </button>
          </div>
        </fieldset>
      </form>
      {collageIndex !== undefined && (
        <CollageEditor
          initial={gallery[collageIndex]?.collage}
          sources={gallery
            .filter((photo) => !photo.collage)
            .map((photo) => ({
              src: photo.src,
              color:
                selectedColors.find((color) => color.id === photo.colorId)
                  ?.name ?? '',
            }))}
          prepare={(file) => photoData(file, 760, 40000)}
          close={() => setCollageIndex(undefined)}
          save={(src, collage) => {
            setGallery((current) =>
              collageIndex === -1
                ? [
                    ...current,
                    {
                      src,
                      collage,
                      colorId: null,
                      patternId: null,
                      cover: false,
                    },
                  ]
                : current.map((photo, index) =>
                    index === collageIndex ? { ...photo, src, collage } : photo,
                  ),
            );
            setCollageIndex(undefined);
          }}
        />
      )}
    </>
  );
}

async function photoData(file: File, maxEdge = 1200, maxLength = 200000) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 15_000_000
  )
    throw new Error('Elegí imágenes JPG, PNG o WebP de hasta 15 MB.');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('No se pudo leer ' + file.name + '.');
  });
  try {
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la imagen.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.65, 0.45, 0.28, 0.18]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= maxLength) return data;
    }
    throw new Error(
      'La imagen es demasiado compleja. Probá con una versión más pequeña.',
    );
  } finally {
    image.close();
  }
}
