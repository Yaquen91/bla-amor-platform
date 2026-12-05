import { useEffect, useState, type FormEvent } from 'react';
import './shipping-methods.css';

import { ColorChip } from './color-chip';
import { PatternUpload } from './pattern-upload';

type Kind = 'size' | 'color' | 'pattern';

type Attribute = {
  id: string;
  kind: Kind;
  name: string;
  image?: string;
  position: number;
  hex?: string | null;
};

function ToneFields({ initial = '#FFFFFF' }: { initial?: string }) {
  const [hex, setHex] = useState(initial);
  return (
    <>
      <label>
        Tono
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#ffffff'}
          onChange={(event) => setHex(event.target.value.toUpperCase())}
        />
      </label>
      <label>
        Hexadecimal
        <input
          name="hex"
          placeholder="#6B422F"
          pattern="#[0-9A-Fa-f]{6}"
          maxLength={7}
          required
          value={hex}
          onChange={(event) => setHex(event.target.value)}
        />
      </label>
    </>
  );
}
type Variant = {
  id: string;
  sku: string;
  sizeId: string;
  colorId: string;
  patternId: string | null;
  counted: number;
  reserve: number;
};
type Product = {
  id: string;
  name: string;
  code: string;
  web: boolean;
  pos: boolean;
  variants: Variant[];
};
type Policy = { enabled: boolean; percentage: number };
type Catalog = {
  attributes: Attribute[];
  products: Product[];
  stockPolicy: Policy;
  canManagePolicy: boolean;
};
type Preview = { physical: number; reserve: number; available: number };
const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';
const kinds = { size: 'Talle', color: 'Color', pattern: 'Estampado' };
const sections: Record<string, Kind> = {
  'Todos los talles': 'size',
  'Todos los colores': 'color',
  'Todos los estampados': 'pattern',
};
const blank = {
  sizeId: '',
  colorId: '',
  patternId: '',
  counted: '0',
  price: '',
};

async function request<T>(
  path = '',
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const response = await fetch(new URL('/admin/catalog' + path, api), {
    credentials: 'include',
    cache: 'no-store',
    method,
    ...(data
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {}),
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(result?.message ?? 'No se pudo completar la operación.');
  }
  return response.json() as Promise<T>;
}

function imageData(file: File): Promise<string> {
  if (file.size > 70000)
    return Promise.reject(new Error('La miniatura debe pesar hasta 70 KB.'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function cents(value: string) {
  return Math.round(Number(value) * 100);
}

export function CatalogPage({ section }: { section: string }) {
  const [data, setData] = useState<Catalog>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [policy, setPolicy] = useState<Policy>();
  const [preview, setPreview] = useState<Preview>();
  const [patterned, setPatterned] = useState(false);
  const [rows, setRows] = useState([{ ...blank, key: 0 }]);
  const kind = sections[section];

  function fail(reason: unknown) {
    setError(
      reason instanceof Error
        ? reason.message
        : 'No se pudo completar la operación.',
    );
  }

  useEffect(() => {
    let active = true;
    void request<Catalog>()
      .then((result) => {
        if (!active) return;
        setData(result);
        setPolicy(result.stockPolicy);
      })
      .catch((reason: unknown) => {
        if (active) fail(reason);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(work: () => Promise<void>, notice = '') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
      setMessage(notice);
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(false);
    }
  }

  const [editingColor, setEditingColor] = useState<Attribute>();
  const [editingSize, setEditingSize] = useState<Attribute>();
  const [removingSize, setRemovingSize] = useState<Attribute>();
  const [patternFile, setPatternFile] = useState<File | null>(null);

  function changeSize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingSize) return;
    const position = Number(new FormData(event.currentTarget).get('position'));
    void run(async () => {
      await request('/sizes/' + editingSize.id, 'PATCH', { position });
      setData(await request<Catalog>());
      setEditingSize(undefined);
    }, 'Orden actualizado.');
  }

  function deleteSize() {
    if (!removingSize) return;
    void run(async () => {
      await request('/sizes/' + removingSize.id, 'DELETE');
      setData(await request<Catalog>());
      setRemovingSize(undefined);
    }, 'Talle eliminado.');
  }
  const [attributeVersion, setAttributeVersion] = useState(0);

  function editTone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingColor) return;
    const hex = new FormData(event.currentTarget).get('hex');
    void run(async () => {
      await request('/colors/' + editingColor.id, 'PATCH', { hex });
      setData(await request<Catalog>());
      setEditingColor(undefined);
    }, 'Tono actualizado.');
  }

  function addAttribute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      if (kind === 'pattern' && !patternFile)
        throw new Error('Elegí una miniatura para el estampado.');
      await request('/attributes', 'POST', {
        kind,
        name: fields.get('name'),
        hex: fields.get('hex'),
        position: Number(fields.get('position') ?? 0),
        image:
          kind === 'pattern' && patternFile
            ? await imageData(patternFile)
            : null,
      });
      form.reset();
      setPatternFile(null);
      setAttributeVersion((current) => current + 1);
      setData(await request<Catalog>());
    }, 'Valor agregado al catálogo.');
  }

  function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const promo = String(fields.get('promotional') ?? '');
    void run(async () => {
      await request('/products', 'POST', {
        name: fields.get('name'),
        code: fields.get('code'),
        category: fields.get('category'),
        description: fields.get('description'),
        priceCents: cents(String(fields.get('price'))),
        promotionalCents: promo ? cents(promo) : null,
        web: fields.has('web'),
        pos: fields.has('pos'),
        popular: fields.has('popular'),
        restocked: fields.has('restocked'),
        variants: rows.map(
          ({ sizeId, colorId, patternId, counted, price }) => ({
            sizeId,
            colorId,
            patternId: patterned ? patternId : null,
            counted: Number(counted),
            priceCents: price ? cents(price) : null,
          }),
        ),
      });
      window.location.hash = 'productos';
    });
  }

  const values = (type: Kind) =>
    data?.attributes.filter((value) => value.kind === type) ?? [];
  const label = (id: string | null) =>
    data?.attributes.find((value) => value.id === id)?.name;
  const key = (field: keyof typeof blank, id: number, value: string) => {
    setRows((current) =>
      current.map((row) => (row.key === id ? { ...row, [field]: value } : row)),
    );
  };
  function options(type: Kind) {
    return values(type).map((value) => (
      <option key={value.id} value={value.id}>
        {value.name}
      </option>
    ));
  }

  return (
    <section
      className={
        kind && data
          ? 'catalog-sections shipping-methods'
          : 'orders-table shipping-methods'
      }
      aria-busy={busy}
    >
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!data ? (
        busy && <p>Cargando catálogo…</p>
      ) : kind ? (
        <>
          <form className="orders-table catalog-card" onSubmit={addAttribute}>
            <h2>Agregar {kinds[kind].toLocaleLowerCase('es-AR')}</h2>
            <fieldset disabled={busy}>
              <div className="shipping-fields">
                <label>
                  {kind === 'color' ? 'Nombre' : kinds[kind]}{' '}
                  <input name="name" required maxLength={80} />
                </label>
                {kind === 'color' && <ToneFields key={attributeVersion} />}
                {kind === 'size' && (
                  <label>
                    Orden{' '}
                    <input
                      name="position"
                      type="number"
                      min={0}
                      max={10000}
                      defaultValue={0}
                      required
                    />
                  </label>
                )}
                {kind === 'pattern' && (
                  <PatternUpload
                    key={attributeVersion}
                    file={patternFile}
                    onChange={setPatternFile}
                  />
                )}
              </div>
              <div className="shipping-form-actions">
                <button className="shipping-primary">Agregar</button>
              </div>
            </fieldset>
          </form>
          <section
            className="orders-table catalog-card"
            aria-labelledby="catalog-list-heading"
          >
            <h2 id="catalog-list-heading">{section}</h2>
            {editingSize && (
              <form onSubmit={changeSize} key={editingSize.id}>
                <fieldset disabled={busy}>
                  <legend>Cambiar orden de {editingSize.name}</legend>
                  <label>
                    Nuevo orden{' '}
                    <input
                      name="position"
                      type="number"
                      min={0}
                      max={10000}
                      defaultValue={editingSize.position}
                      required
                    />
                  </label>
                  <div className="shipping-form-actions">
                    <button
                      type="button"
                      onClick={() => setEditingSize(undefined)}
                    >
                      Cancelar
                    </button>
                    <button className="shipping-primary">Guardar orden</button>
                  </div>
                </fieldset>
              </form>
            )}
            {removingSize && (
              <div role="group" aria-label="Confirmar eliminación">
                <p>¿Eliminar el talle {removingSize.name}?</p>
                <div className="shipping-form-actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRemovingSize(undefined)}
                  >
                    Cancelar
                  </button>
                  <button type="button" disabled={busy} onClick={deleteSize}>
                    Confirmar eliminación
                  </button>
                </div>
              </div>
            )}
            {editingColor && (
              <form onSubmit={editTone} key={editingColor.id}>
                <fieldset disabled={busy}>
                  <legend>Tono de {editingColor.name}</legend>
                  <div className="shipping-fields">
                    <ToneFields initial={editingColor.hex ?? '#FFFFFF'} />
                  </div>
                  <div className="shipping-form-actions">
                    <button
                      type="button"
                      onClick={() => setEditingColor(undefined)}
                    >
                      Cancelar
                    </button>
                    <button className="shipping-primary">Guardar tono</button>
                  </div>
                </fieldset>
              </form>
            )}
            {values(kind).length === 0 ? (
              <p>
                {kind === 'size'
                  ? 'Todavía no hay talles.'
                  : kind === 'color'
                    ? 'Todavía no hay colores.'
                    : 'Todavía no hay estampados.'}
              </p>
            ) : (
              <div
                className="orders-table-scroll"
                role="region"
                aria-labelledby="catalog-list-heading"
                tabIndex={0}
              >
                <table className="catalog-attributes-table">
                  <thead>
                    <tr>
                      {kind === 'pattern' && <th scope="col">Miniatura</th>}
                      <th scope="col">
                        {kind === 'size' ? 'Talle' : 'Nombre'}
                      </th>
                      {kind === 'size' && (
                        <>
                          <th scope="col">Orden</th>
                          <th scope="col">Acciones</th>
                        </>
                      )}
                      {kind === 'color' && (
                        <>
                          <th scope="col">Hexadecimal</th>
                          <th scope="col">Acciones</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {values(kind).map((value) => (
                      <tr key={value.id}>
                        {kind === 'pattern' && (
                          <td>
                            {value.image ? (
                              <img
                                className="catalog-thumbnail"
                                src={value.image}
                                alt=""
                                width={40}
                                height={40}
                              />
                            ) : (
                              'Sin miniatura'
                            )}
                          </td>
                        )}
                        <th scope="row">
                          {kind === 'color' ? (
                            <ColorChip name={value.name} hex={value.hex} />
                          ) : (
                            value.name
                          )}
                        </th>
                        {kind === 'size' && (
                          <>
                            <td>{value.position}</td>
                            <td>
                              <div className="shipping-row-actions">
                                <button
                                  type="button"
                                  aria-label={'Cambiar orden de ' + value.name}
                                  disabled={busy || !!removingSize}
                                  onClick={() => setEditingSize(value)}
                                >
                                  Cambiar orden
                                </button>
                                <button
                                  type="button"
                                  aria-label={'Eliminar talle ' + value.name}
                                  disabled={
                                    busy || !!editingSize || !!removingSize
                                  }
                                  onClick={() => setRemovingSize(value)}
                                >
                                  Eliminar
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                        {kind === 'color' && (
                          <>
                            <td>{value.hex ?? 'Sin asignar'}</td>
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={
                                  (value.hex ? 'Editar' : 'Asignar') +
                                  ' tono de ' +
                                  value.name
                                }
                                onClick={() => setEditingColor(value)}
                              >
                                {value.hex ? 'Editar tono' : 'Asignar tono'}
                              </button>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : section === 'Nuevo producto' ? (
        <>
          {!values('size').length || !values('color').length ? (
            <p>
              Agregá primero un <a href="#talles">talle</a> y un{' '}
              <a href="#colores">color</a>.
            </p>
          ) : (
            <form onSubmit={addProduct}>
              <fieldset disabled={busy}>
                <div className="shipping-fields">
                  <label>
                    Nombre <input name="name" maxLength={160} required />
                  </label>
                  <label>
                    Código de artículo (opcional){' '}
                    <input name="code" maxLength={64} />
                  </label>
                  <label>
                    Categoría o subcategoría{' '}
                    <input name="category" maxLength={160} />
                  </label>
                  <label>
                    Precio base (ARS){' '}
                    <input
                      name="price"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                    />
                  </label>
                  <label>
                    Precio promocional (ARS){' '}
                    <input
                      name="promotional"
                      type="number"
                      min="0.01"
                      step="0.01"
                    />
                  </label>
                  <label>
                    Descripción <textarea name="description" maxLength={5000} />
                  </label>
                </div>
                <div className="shipping-form-actions">
                  <label>
                    <input name="web" type="checkbox" /> Visible en web
                  </label>
                  <label>
                    <input name="pos" type="checkbox" /> Disponible en POS
                  </label>
                  <label>
                    <input name="popular" type="checkbox" /> Popular
                  </label>
                  <label>
                    <input name="restocked" type="checkbox" /> Volvió el stock
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={patterned}
                      onChange={(event) => setPatterned(event.target.checked)}
                    />{' '}
                    Tiene estampado
                  </label>
                </div>
                {patterned && !values('pattern').length && (
                  <p>
                    Agregá un <a href="#estampados">estampado</a> para armar las
                    variantes.
                  </p>
                )}
                {rows.map((row, index) => (
                  <fieldset key={row.key}>
                    <legend>Variante {index + 1}</legend>
                    <div className="shipping-fields">
                      <label>
                        Talle{' '}
                        <select
                          required
                          value={row.sizeId}
                          onChange={(event) =>
                            key('sizeId', row.key, event.target.value)
                          }
                        >
                          <option value="">Seleccioná</option>
                          {options('size')}
                        </select>
                      </label>
                      {patterned && (
                        <label>
                          Estampado{' '}
                          <select
                            required
                            value={row.patternId}
                            onChange={(event) =>
                              key('patternId', row.key, event.target.value)
                            }
                          >
                            <option value="">Seleccioná</option>
                            {options('pattern')}
                          </select>
                        </label>
                      )}
                      <label>
                        Color{' '}
                        <select
                          required
                          value={row.colorId}
                          onChange={(event) =>
                            key('colorId', row.key, event.target.value)
                          }
                        >
                          <option value="">Seleccioná</option>
                          {options('color')}
                        </select>
                      </label>
                      <label>
                        Stock físico{' '}
                        <input
                          type="number"
                          required
                          min={0}
                          max={1000000}
                          value={row.counted}
                          onChange={(event) =>
                            key('counted', row.key, event.target.value)
                          }
                        />
                      </label>
                      <label>
                        Precio propio (opcional){' '}
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={row.price}
                          onChange={(event) =>
                            key('price', row.key, event.target.value)
                          }
                        />
                      </label>
                    </div>
                    {rows.length > 1 && (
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
                    )}
                  </fieldset>
                ))}
                <div className="shipping-form-actions">
                  <button
                    type="button"
                    disabled={rows.length >= 300}
                    onClick={() =>
                      setRows((current) => [
                        ...current,
                        {
                          ...blank,
                          key: Math.max(...current.map((row) => row.key)) + 1,
                        },
                      ])
                    }
                  >
                    Agregar variante
                  </button>
                  <button className="shipping-primary">Guardar producto</button>
                </div>
              </fieldset>
            </form>
          )}
        </>
      ) : section === 'Todos los productos' ? (
        <>
          <a href="#nuevo-producto">Nuevo producto</a>
          {data.products.length === 0 && <p>Todavía no hay productos.</p>}
          {data.products.map((product) => (
            <article key={product.id}>
              <h2>{product.name}</h2>
              <p>
                {product.code} · {product.web ? 'Web habilitada' : 'Web oculta'}{' '}
                · {product.pos ? 'POS habilitado' : 'POS oculto'}
              </p>
              {product.web && (
                <p>
                  <a
                    href={
                      new URL(
                        '/productos/' + product.id,
                        import.meta.env.VITE_STOREFRONT_BASE_URL ||
                          'http://127.0.0.1:3000',
                      ).href
                    }
                  >
                    Ver ficha en la tienda local
                  </a>
                </p>
              )}
              <div
                className="orders-table-scroll"
                tabIndex={0}
                role="region"
                aria-label={product.name}
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        'SKU',
                        'Variante',
                        'Conteo físico',
                        'Respaldo',
                        'Disponible',
                      ].map((title) => (
                        <th scope="col" key={title}>
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {product.variants.map((row) => (
                      <tr key={row.id}>
                        <td>{row.sku}</td>
                        <td>
                          {[label(row.sizeId), label(row.patternId)]
                            .filter(Boolean)
                            .join(' / ')}{' '}
                          <ColorChip
                            name={label(row.colorId) ?? '—'}
                            hex={
                              data.attributes.find(
                                (value) => value.id === row.colorId,
                              )?.hex
                            }
                          />
                        </td>
                        <td>
                          <form
                            className="catalog-count-form"
                            key={row.counted}
                            onSubmit={(event) => {
                              event.preventDefault();
                              const counted = Number(
                                new FormData(event.currentTarget).get(
                                  'counted',
                                ),
                              );
                              void run(async () => {
                                await request(
                                  '/variants/' + row.id + '/count',
                                  'PATCH',
                                  { counted },
                                );
                                setData(await request<Catalog>());
                              }, 'Conteo actualizado.');
                            }}
                          >
                            <input
                              aria-label={'Conteo de ' + row.sku}
                              name="counted"
                              type="number"
                              defaultValue={row.counted}
                              min={0}
                              max={1000000}
                              required
                              disabled={busy}
                            />
                            <button type="submit" disabled={busy}>
                              Actualizar
                            </button>
                          </form>
                        </td>
                        <td>{row.reserve}</td>
                        <td>{row.counted - row.reserve}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
        </>
      ) : (
        policy && (
          <>
            <h2>Stock de respaldo</h2>
            <p>
              {data.stockPolicy.enabled
                ? 'Activo al ' + data.stockPolicy.percentage + '%'
                : 'Desactivado'}
              . Se redondea hacia abajo por variante.
            </p>
            {data.canManagePolicy ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () =>
                    setPreview(
                      await request<Preview>(
                        '/stock-policy/preview',
                        'POST',
                        policy,
                      ),
                    ),
                  );
                }}
              >
                <fieldset disabled={busy}>
                  <label>
                    <input
                      type="checkbox"
                      checked={policy.enabled}
                      onChange={(event) => {
                        setPolicy({ ...policy, enabled: event.target.checked });
                        setPreview(undefined);
                      }}
                    />{' '}
                    Proteger stock de respaldo
                  </label>
                  <label>
                    Porcentaje{' '}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      required
                      value={
                        Number.isNaN(policy.percentage) ? '' : policy.percentage
                      }
                      onChange={(event) => {
                        setPolicy({
                          ...policy,
                          percentage: event.target.valueAsNumber,
                        });
                        setPreview(undefined);
                      }}
                    />
                  </label>
                  <div className="shipping-form-actions">
                    <button>Previsualizar</button>
                    {preview && (
                      <button
                        type="button"
                        className="shipping-primary"
                        onClick={() =>
                          void run(async () => {
                            await request('/stock-policy', 'PATCH', policy);
                            setPreview(undefined);
                            setData(await request<Catalog>());
                          }, 'Política aplicada. Respaldo actualizado por variante.')
                        }
                      >
                        Aplicar a todas las variantes
                      </button>
                    )}
                  </div>
                </fieldset>
              </form>
            ) : (
              <p>La cuenta dueña puede actualizar esta política.</p>
            )}
            {preview && (
              <p role="status">
                Conteo físico {preview.physical} · Respaldo {preview.reserve} ·
                Disponible {preview.available}
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}
