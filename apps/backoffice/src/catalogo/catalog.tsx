import { LoadingStatus } from '../compartido/backoffice-feedback';
import { useEffect, useState, type FormEvent } from 'react';
import '../compartido/shipping-methods.css';

import { ColorChip } from '../compartido/color-chip';
import { PatternUpload } from './pattern-upload';
import {
  CatalogRequestError,
  CategoryPanel,
  ProductManager,
  ProductEditPage,
  type Category,
} from '../productos/product-manager';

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
type Policy = { enabled: boolean; percentage: number };
type Catalog = {
  attributes: Attribute[];
  categories: Category[];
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
      products?: { id: string; name: string; code: string }[];
    } | null;
    throw new CatalogRequestError(
      result?.message ?? 'No se pudo completar la operación.',
      result?.products,
    );
  }
  return response.json() as Promise<T>;
}

export function CatalogPage({ section }: { section: string }) {
  const [data, setData] = useState<Catalog>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [policy, setPolicy] = useState<Policy>();
  const [preview, setPreview] = useState<Preview>();
  const kind = sections[section];
  const editingId = section.startsWith('Editar producto/')
    ? section.slice('Editar producto/'.length)
    : '';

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
  const [patternImage, setPatternImage] = useState<string | null>(null);

  const [editingPattern, setEditingPattern] = useState<Attribute>();
  const [replacementImage, setReplacementImage] = useState<string | null>();

  function savePattern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPattern) return;
    const name = new FormData(event.currentTarget).get('name');
    void run(async () => {
      if (replacementImage === null)
        throw new Error('Aplicá el recorte antes de guardar el estampado.');
      const updated = await request<Attribute>(
        '/patterns/' + encodeURIComponent(editingPattern.id),
        'PATCH',
        { name, image: replacementImage },
      );
      setData(
        (previous) =>
          previous && {
            ...previous,
            attributes: previous.attributes.map((item) =>
              item.id === updated.id ? updated : item,
            ),
          },
      );
      setEditingPattern(undefined);
    }, 'Estampado actualizado.');
  }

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
      if (kind === 'pattern' && !patternImage)
        throw new Error('Aplicá el recorte antes de agregar el estampado.');
      await request('/attributes', 'POST', {
        kind,
        name: fields.get('name'),
        hex: fields.get('hex'),
        position: Number(fields.get('position') ?? 0),
        image: kind === 'pattern' ? patternImage : null,
      });
      form.reset();
      setPatternImage(null);
      setAttributeVersion((current) => current + 1);
      setData(await request<Catalog>());
    }, 'Valor agregado al catálogo.');
  }

  const values = (type: Kind) =>
    data?.attributes.filter((value) => value.kind === type) ?? [];
  return (
    <section
      className={
        (kind ||
          !!editingId ||
          section === 'Categorías' ||
          section === 'Nuevo producto' ||
          section === 'Todos los productos') &&
        data
          ? 'catalog-sections shipping-methods'
          : 'orders-table shipping-methods backoffice-block'
      }
      aria-busy={busy}
    >
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!data ? (
        busy && <LoadingStatus>Cargando catálogo…</LoadingStatus>
      ) : kind ? (
        <>
          <form
            className="orders-table catalog-card backoffice-block"
            onSubmit={addAttribute}
          >
            <h2>Agregar {kinds[kind].toLocaleLowerCase('es-AR')}</h2>
            <fieldset disabled={busy}>
              <div
                className={
                  kind === 'pattern' ? 'pattern-fields' : 'shipping-fields'
                }
              >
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
                    value={patternImage}
                    onChange={setPatternImage}
                  />
                )}
              </div>
              <div className="shipping-form-actions">
                <button className="shipping-primary">Agregar</button>
              </div>
            </fieldset>
          </form>
          <section
            className="orders-table catalog-card backoffice-block"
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
            {kind === 'pattern' && editingPattern && (
              <form onSubmit={savePattern} key={editingPattern.id}>
                <fieldset disabled={busy}>
                  <legend>Editar {editingPattern.name}</legend>
                  <div className="pattern-fields">
                    <label>
                      Nombre
                      <input
                        name="name"
                        defaultValue={editingPattern.name}
                        required
                        maxLength={80}
                      />
                    </label>
                    <PatternUpload
                      value={
                        replacementImage === undefined
                          ? (editingPattern.image ?? null)
                          : replacementImage
                      }
                      onChange={setReplacementImage}
                    />
                  </div>
                  <div className="shipping-form-actions">
                    <button
                      type="button"
                      onClick={() => setEditingPattern(undefined)}
                    >
                      Cancelar
                    </button>
                    <button className="shipping-primary">
                      Guardar estampado
                    </button>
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
                <table className="backoffice-table catalog-attributes-table">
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
                      {kind === 'pattern' && <th scope="col">Acciones</th>}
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
                        {kind === 'pattern' && (
                          <td>
                            <button
                              type="button"
                              disabled={busy || Boolean(editingPattern)}
                              aria-label={'Editar estampado ' + value.name}
                              onClick={() => {
                                setReplacementImage(undefined);
                                setEditingPattern(value);
                              }}
                            >
                              Editar
                            </button>
                          </td>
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
      ) : editingId ? (
        <ProductEditPage
          key={editingId}
          request={request}
          categories={data.categories}
          attributes={data.attributes}
          id={editingId}
        />
      ) : section === 'Categorías' ? (
        <CategoryPanel request={request} categories={data.categories} />
      ) : section === 'Nuevo producto' || section === 'Todos los productos' ? (
        <ProductManager
          request={request}
          categories={data.categories}
          attributes={data.attributes}
          creating={section === 'Nuevo producto'}
        />
      ) : (
        policy && (
          <div className="stock-policy">
            <h2>Stock de respaldo</h2>
            <p>
              Estado actual:{' '}
              <strong>
                {data.stockPolicy.enabled
                  ? 'Activo al ' + data.stockPolicy.percentage + '%'
                  : 'Desactivado'}
              </strong>
            </p>
            <p>
              El porcentaje se calcula sobre el conteo físico de cada variante y
              se redondea hacia abajo.
            </p>
            {data.canManagePolicy && (
              <p>
                Marcá la casilla, previsualizá el resultado y aplicá el cambio
                para guardarlo.
              </p>
            )}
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
                <fieldset className="stock-policy-fields" disabled={busy}>
                  <label className="stock-policy-toggle">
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
                  <label className="stock-policy-percentage">
                    Porcentaje de respaldo (%){' '}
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
          </div>
        )
      )}
    </section>
  );
}
