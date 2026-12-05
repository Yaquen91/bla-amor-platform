import { useState, type FormEvent } from 'react';
import './users.css';

const roles = [
  'Administrador',
  'Punto de venta',
  'Editor de stock',
  'Punto de control',
] as const;
type Role = (typeof roles)[number];

interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  date: string;
  role: Role;
}

const clients = [
  {
    firstName: 'Cliente',
    lastName: 'de prueba',
    email: 'cliente@example.test',
    dni: '00.000.001',
    date: '04/12/2026',
  },
];

export function Customers() {
  const [query, setQuery] = useState('');
  const visible = clients.filter(({ firstName, lastName, email, dni }) =>
    [firstName, lastName, email, dni]
      .join(' ')
      .toLocaleLowerCase('es-AR')
      .includes(query.trim().toLocaleLowerCase('es-AR')),
  );
  return (
    <div className="orders-table users-section">
      <label>
        Buscar clientes{' '}
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div
        className="orders-table-scroll"
        role="region"
        aria-label="Listado de clientes"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              {[
                'Fecha de registro',
                'Nombre',
                'Apellido',
                'DNI',
                'Correo electrónico',
              ].map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map(({ firstName, lastName, email, dni, date }) => (
              <tr key={email}>
                <td>{date}</td>
                <td>{firstName}</td>
                <td>{lastName}</td>
                <td>{dni}</td>
                <td>{email}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length === 0 && <p>No hay clientes que coincidan.</p>}
    </div>
  );
}

export function Staff() {
  const [profiles, setProfiles] = useState<Profile[]>([
    {
      firstName: 'Operador',
      lastName: 'de prueba',
      email: 'operador@example.test',
      date: '04/12/2026',
      role: 'Administrador',
    },
  ]);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const visible = profiles.filter(({ firstName, lastName, email, role }) =>
    [firstName, lastName, email, role]
      .join(' ')
      .toLocaleLowerCase('es-AR')
      .includes(query.trim().toLocaleLowerCase('es-AR')),
  );

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const firstName = String(data.get('firstName') ?? '').trim();
    const lastName = String(data.get('lastName') ?? '').trim();
    const email = String(data.get('email') ?? '')
      .trim()
      .toLowerCase();
    const role = roles.find((candidate) => candidate === data.get('role'));
    if (!firstName || !lastName || !role || !email.endsWith('@example.test')) {
      setError(
        'Completá nombre, apellido, rol y un correo ficticio @example.test.',
      );
      return;
    }
    if (profiles.some((profile) => profile.email === email)) {
      setError('Ese correo ya figura en la lista de prueba.');
      return;
    }
    setProfiles((current) => [
      ...current,
      {
        firstName,
        lastName,
        email,
        role,
        date: new Date().toLocaleDateString('es-AR'),
      },
    ]);
    setAdding(false);
    setQuery('');
    setMessage('Perfil de prueba creado en esta vista.');
  }

  return (
    <div className="orders-table users-section">
      <p>
        El alta de prueba permite revisar el formulario. Los perfiles se
        reinician al salir de esta sección.
      </p>
      {adding ? (
        <form className="staff-form" onSubmit={add}>
          <h2>Nuevo perfil interno</h2>
          <div className="staff-fields">
            <label>
              Nombre <input name="firstName" required maxLength={80} />
            </label>
            <label>
              Apellido <input name="lastName" required maxLength={80} />
            </label>
            <label>
              Correo electrónico{' '}
              <input
                name="email"
                type="email"
                placeholder="persona@example.test"
                required
                maxLength={160}
              />
            </label>
            <label>
              Rol{' '}
              <select aria-label="Rol" name="role" defaultValue="" required>
                <option value="" disabled>
                  Seleccioná un rol
                </option>
                {roles.map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </select>
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="staff-actions">
            <button type="button" onClick={() => setAdding(false)}>
              Cancelar
            </button>
            <button className="staff-primary" type="submit">
              Crear perfil de prueba
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="orders-header">
            <label>
              Buscar perfiles{' '}
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <button
              className="staff-primary"
              type="button"
              onClick={() => {
                setAdding(true);
                setError('');
                setMessage('');
              }}
            >
              Nuevo perfil interno
            </button>
          </div>
          <p role="status">{message}</p>
          <div
            className="orders-table-scroll"
            role="region"
            aria-label="Listado de perfiles internos"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {[
                    'Fecha de alta',
                    'Nombre',
                    'Apellido',
                    'Correo electrónico',
                    'Rol',
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ firstName, lastName, email, date, role }) => (
                  <tr key={email}>
                    <td>{date}</td>
                    <td>{firstName}</td>
                    <td>{lastName}</td>
                    <td>{email}</td>
                    <td>{role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length === 0 && <p>No hay perfiles que coincidan.</p>}
        </>
      )}
    </div>
  );
}
