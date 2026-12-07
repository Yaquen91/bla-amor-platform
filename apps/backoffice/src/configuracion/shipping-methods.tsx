import { useState, type FormEvent } from 'react';
import '../compartido/shipping-methods.css';

const types = ['Envío por moto', 'Envío por transporte'] as const;
const zones = ['CABA', 'Zona 1', 'Zona 2', 'Zona 3'] as const;
type Zone = (typeof zones)[number];
type ShippingMethod = {
  id: string;
  type: (typeof types)[number];
  locality: string;
  cents: number;
  zone?: Zone;
};

export const initialShippingMethods: ShippingMethod[] = [
  {
    id: '1',
    type: 'Envío por transporte',
    locality: 'Localidad de prueba',
    cents: 700000,
  },
  ...zones.map((zone, index): ShippingMethod => ({
    id: String(index + 2),
    type: 'Envío por moto',
    locality:
      ['Buenos Aires', 'Vicente López', 'San Martín', 'Villa Rosa'][index] ??
      zone,
    zone,
    cents: (index + 1) * 500000,
  })),
];

const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-AR')
    .trim();

export function ShippingMethods({
  methods,
  onChange,
}: {
  methods: ShippingMethod[];
  onChange: (methods: ShippingMethod[]) => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<ShippingMethod | 'new' | null>(null);
  const [removing, setRemoving] = useState<ShippingMethod | null>(null);
  const visible = methods.filter(({ locality }) =>
    normalize(locality).includes(normalize(query)),
  );
  const groups = [
    {
      label: 'Todos los métodos de transporte',
      ids: visible
        .filter((method) => method.type === 'Envío por transporte')
        .map(({ id }) => id),
    },
    ...zones.map((zone) => ({
      label: `Moto · ${zone}`,
      ids: visible.filter((method) => method.zone === zone).map(({ id }) => id),
    })),
  ];

  function toggle(ids: string[], checked: boolean) {
    setSelected((previous) =>
      checked
        ? [...new Set([...previous, ...ids])]
        : previous.filter((id) => !ids.includes(id)),
    );
  }

  function save(method: ShippingMethod) {
    onChange(
      editing === 'new'
        ? [...methods, method]
        : methods.map((item) => (item.id === method.id ? method : item)),
    );
    setEditing(null);
  }

  if (editing)
    return (
      <ShippingForm
        method={editing === 'new' ? undefined : editing}
        save={save}
        close={() => setEditing(null)}
      />
    );

  return (
    <div className="orders-table shipping-methods backoffice-block">
      <div className="orders-header">
        <label>
          Filtrar por localidad{' '}
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected([]);
            }}
          />
        </label>
        <button
          className="shipping-primary"
          type="button"
          onClick={() => setEditing('new')}
        >
          Nuevo método de envío
        </button>
      </div>
      <fieldset className="shipping-groups">
        <legend>Seleccionar por grupo</legend>
        {groups.map(({ label, ids }) => (
          <label key={label}>
            <input
              type="checkbox"
              disabled={!ids.length}
              checked={
                ids.length > 0 && ids.every((id) => selected.includes(id))
              }
              ref={(input) => {
                if (input)
                  input.indeterminate =
                    ids.some((id) => selected.includes(id)) &&
                    !ids.every((id) => selected.includes(id));
              }}
              onChange={(event) => toggle(ids, event.target.checked)}
            />{' '}
            {label}
          </label>
        ))}
      </fieldset>
      <p role="status">{selected.length} seleccionados</p>
      {removing && (
        <div
          className="shipping-confirm"
          role="group"
          aria-label="Confirmar eliminación"
        >
          <p>¿Eliminar el método de envío de {removing.locality}?</p>
          <button type="button" onClick={() => setRemoving(null)}>
            Cancelar
          </button>
          <button
            type="button"
            className="shipping-primary"
            onClick={() => {
              onChange(methods.filter(({ id }) => id !== removing.id));
              toggle([removing.id], false);
              setRemoving(null);
            }}
          >
            Eliminar método
          </button>
        </div>
      )}
      <div
        className="orders-table-scroll"
        role="region"
        aria-label="Tabla de métodos de envío"
        tabIndex={0}
      >
        <table className="backoffice-table">
          <thead>
            <tr>
              {[
                'Selección',
                'Método de envío',
                'Localidad',
                'Zona',
                'Precio',
                'Acciones',
              ].map((title) => (
                <th key={title} scope="col">
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((method) => (
              <tr key={method.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Seleccionar ${method.locality}`}
                    checked={selected.includes(method.id)}
                    onChange={(event) =>
                      toggle([method.id], event.target.checked)
                    }
                  />
                </td>
                <td>{method.type}</td>
                <th scope="row">{method.locality}</th>
                <td>{method.zone ?? '—'}</td>
                <td>{currency.format(method.cents / 100)}</td>
                <td>
                  <div className="shipping-row-actions">
                    <button
                      type="button"
                      aria-label={`Editar método de ${method.locality}`}
                      onClick={() => {
                        setRemoving(null);
                        setEditing(method);
                      }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar método de ${method.locality}`}
                      onClick={() => setRemoving(method)}
                    >
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && (
        <p>No hay métodos que coincidan con la localidad.</p>
      )}
    </div>
  );
}

function ShippingForm({
  method,
  save,
  close,
}: {
  method?: ShippingMethod;
  save: (method: ShippingMethod) => void;
  close: () => void;
}) {
  const [type, setType] = useState<string>(method?.type ?? '');
  const [zone, setZone] = useState(method?.zone ?? '');
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const locality = String(fields.get('locality') ?? '').trim();
    const price = String(fields.get('price') ?? '');
    const cents = Math.round(Number(price) * 100);
    const selectedType = types.find((item) => item === type);
    const selectedZone = zones.find((item) => item === zone);
    if (
      !locality ||
      !price ||
      !Number.isSafeInteger(cents) ||
      cents < 0 ||
      !selectedType ||
      (selectedType === 'Envío por moto' && !selectedZone)
    ) {
      setError(
        'Revisá el tipo, la localidad, el precio y la zona si el envío es por moto.',
      );
      return;
    }
    save({
      id: method?.id ?? crypto.randomUUID(),
      type: selectedType,
      locality,
      cents,
      zone: selectedType === 'Envío por moto' ? selectedZone : undefined,
    });
  }

  return (
    <form
      className="orders-table shipping-methods backoffice-block"
      onSubmit={submit}
    >
      <h2>{method ? 'Editar método de envío' : 'Nuevo método de envío'}</h2>
      <fieldset className="backoffice-subsection">
        <legend>Cobertura y tarifa</legend>
        <div className="shipping-fields">
          <label htmlFor="shipping-type">
            Tipo de método de envío
            <select
              id="shipping-type"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setZone('');
              }}
              required
            >
              <option value="" disabled>
                Seleccioná un tipo
              </option>
              {types.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            Localidad{' '}
            <input
              name="locality"
              required
              maxLength={100}
              defaultValue={method?.locality}
            />
          </label>
          <label>
            Precio en pesos{' '}
            <input
              name="price"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={method ? method.cents / 100 : undefined}
            />
          </label>
          {type === 'Envío por moto' && (
            <label htmlFor="shipping-zone">
              Zona
              <select
                id="shipping-zone"
                value={zone}
                onChange={(event) => setZone(event.target.value)}
                required
              >
                <option value="" disabled>
                  Seleccioná una zona
                </option>
                {zones.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="shipping-row-actions shipping-form-actions">
        <button type="button" onClick={close}>
          Volver
        </button>
        <button className="shipping-primary" type="submit">
          Guardar
        </button>
      </div>
    </form>
  );
}
