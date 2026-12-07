import { useState } from 'react';
import '../compartido/orders.css';
import { ColorChip } from '../compartido/color-chip';
import '../compartido/shipping-methods.css';

export const operations = {
  pos: { path: '/punto-deventa', title: 'Punto de venta' },
  control: { path: '/punto-de-control', title: 'Punto de control' },
  stock: { path: '/control-de-stock', title: 'Control de stock' },
};

export type OperationRole = keyof typeof operations;

const variants = [
  {
    id: 'DEMO-01',
    product: 'BABUCHA ALADIN JEAN',
    size: 'M',
    color: 'Azul',
    hex: '#263F79',
    print: null,
    quantity: 2,
  },
  {
    id: 'DEMO-02',
    product: 'Vestido de muestra',
    size: 'Único',
    color: 'Negro',
    hex: '#272526',
    print: 'Floral',
    quantity: 1,
  },
];

export function Operations({
  role,
  actor,
  busy,
  signOut,
}: {
  role: OperationRole;
  actor: string;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase('es-AR');
  const visible = variants.filter(({ id, product }) =>
    (id + ' ' + product).toLocaleLowerCase('es-AR').includes(search),
  );
  return (
    <section
      className="orders-shell orders-content shipping-methods backoffice-stack"
      data-sidebar-open="false"
    >
      <header>
        <p className="login-brand">
          -Bla <span>+</span>Amor
        </p>
        <h1>{operations[role].title}</h1>
        <p>{actor}</p>
        <button disabled={busy} onClick={() => void signOut()}>
          Cerrar sesión
        </button>
      </header>
      <p>Vista de prueba con datos ficticios.</p>
      <section className="orders-table backoffice-block">
        <h2>
          {role === 'pos'
            ? 'Selección de prendas'
            : role === 'control'
              ? 'Prendas para verificar · Ticket de prueba #452'
              : 'Consulta de existencias por variante'}
        </h2>
        {role !== 'control' && (
          <label>
            Buscar por producto o código{' '}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        )}
        {visible.length === 0 && <p>No se encontraron variantes.</p>}
        <div
          className="orders-table-scroll"
          role="region"
          aria-label="Variantes del catálogo"
          tabIndex={0}
        >
          <table className="backoffice-table">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Código de prueba</th>
                <th>Talle</th>
                <th>Estampado</th>
                <th>Color</th>
                <th>
                  {role === 'stock' ? 'Existencias de muestra' : 'Unidades'}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(
                ({ id, product, size, color, hex, print, quantity }) => (
                  <tr key={id}>
                    <td>{product}</td>
                    <td>{id}</td>
                    <td>{size}</td>
                    <td>{print ?? '—'}</td>
                    <td>
                      <ColorChip name={color} hex={hex} />
                    </td>
                    <td>{quantity}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
