import { useEffect, useState, type FormEvent } from 'react';
import './users.css';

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
    <div className="orders-table users-section backoffice-block">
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
        <table className="backoffice-table">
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

const roles = {
  administrator: 'Administrador',
  pos: 'Punto de venta',
  control: 'Punto de control',
  cashier: 'Caja',
  stock: 'Editor de stock',
};

interface Profile {
  id: string;
  firstName: string | null;
  lastName: string | null;
  name: string;
  email: string;
  createdAt: string;
  role: keyof typeof roles;
  blocked: boolean;
}

const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';

async function staffRequest(path = '', method = 'GET', body?: object) {
  const response = await fetch(new URL('/admin/staff' + path, api), {
    method,
    credentials: 'include',
    cache: 'no-store',
    ...(body
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(
      response.status === 401
        ? 'Tu sesión terminó. Volvé a ingresar.'
        : (result?.message ?? 'No se pudo completar la operación.'),
    );
  }
  return response;
}

export function Staff() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [actorId, setActorId] = useState('');
  const [editing, setEditing] = useState<Profile | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [removing, setRemoving] = useState<Profile | null>(null);

  async function load() {
    const response = await staffRequest();
    const data = (await response.json()) as {
      profiles: Profile[];
      actorId: string;
    };
    setProfiles(data.profiles);
    setActorId(data.actorId);
  }

  useEffect(() => {
    void load()
      .catch(() => setError('No se pudieron cargar los perfiles.'))
      .finally(() => setBusy(false));
  }, []);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setEditing(null);
      setRemoving(null);
      setMessage(success);
      await load();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo completar la operación.',
      );
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.password !== data.confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    delete data.confirmPassword;
    void run(
      async () => {
        await staffRequest(
          editing === 'new' ? '' : '/' + editing.id,
          editing === 'new' ? 'POST' : 'PATCH',
          data,
        );
      },
      editing === 'new' ? 'Perfil creado.' : 'Perfil actualizado.',
    );
  }

  const profile = editing === 'new' ? null : editing;
  const visible = profiles.filter((row) =>
    [row.name, row.email, roles[row.role]]
      .join(' ')
      .toLocaleLowerCase('es-AR')
      .includes(query.trim().toLocaleLowerCase('es-AR')),
  );

  return (
    <div
      className="orders-table users-section backoffice-block"
      aria-busy={busy}
    >
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {editing ? (
        <form className="staff-form backoffice-stack" onSubmit={save}>
          <h2>{profile ? 'Editar perfil interno' : 'Nuevo perfil interno'}</h2>
          <fieldset className="backoffice-block" disabled={busy}>
            <legend>Datos personales</legend>
            <div className="shipping-fields">
              <label>
                Nombre{' '}
                <input
                  name="firstName"
                  defaultValue={profile?.firstName ?? profile?.name}
                  required
                  maxLength={80}
                />
              </label>
              <label>
                Apellido{' '}
                <input
                  name="lastName"
                  defaultValue={profile?.lastName ?? ''}
                  required
                  maxLength={80}
                />
              </label>
            </div>
          </fieldset>
          <fieldset className="backoffice-block" disabled={busy}>
            <legend>Acceso</legend>
            <div className="shipping-fields">
              <label>
                Correo electrónico{' '}
                <input
                  name="email"
                  type="email"
                  defaultValue={profile?.email}
                  placeholder="persona@example.test"
                  required
                  maxLength={160}
                />
              </label>
              <label>
                {profile ? 'Nueva contraseña (opcional)' : 'Contraseña'}{' '}
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required={!profile}
                />
              </label>
              <label>
                Repetir contraseña{' '}
                <input
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required={!profile}
                />
              </label>
            </div>
          </fieldset>
          <fieldset className="backoffice-block" disabled={busy}>
            <legend>Rol</legend>
            <div className="shipping-fields">
              <label>
                Rol{' '}
                <select name="role" defaultValue={profile?.role ?? ''} required>
                  <option value="" disabled>
                    Seleccioná un rol
                  </option>
                  {Object.entries(roles).map(([value, label]) => (
                    <option
                      key={value}
                      value={value}
                      disabled={
                        profile?.id === actorId && value !== 'administrator'
                      }
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </fieldset>
          <div className="staff-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(null);
                setError('');
              }}
            >
              Cancelar
            </button>
            <button className="staff-primary" type="submit" disabled={busy}>
              {profile ? 'Guardar cambios' : 'Crear perfil'}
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
              disabled={busy || !actorId}
              onClick={() => {
                setEditing('new');
                setError('');
                setMessage('');
              }}
            >
              Nuevo perfil interno
            </button>
          </div>
          {removing && (
            <div role="group" aria-label="Confirmar eliminación">
              <p>¿Eliminar el acceso de {removing.email}?</p>
              <div className="staff-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRemoving(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await staffRequest('/' + removing.id, 'DELETE');
                    }, 'Perfil eliminado.')
                  }
                >
                  Confirmar eliminación
                </button>
              </div>
            </div>
          )}
          <div
            className="orders-table-scroll"
            role="region"
            aria-label="Listado de perfiles internos"
            tabIndex={0}
          >
            <table className="backoffice-table">
              <thead>
                <tr>
                  {[
                    'Fecha de alta',
                    'Nombre',
                    'Apellido',
                    'Correo electrónico',
                    'Rol',
                    'Estado',
                    'Acciones',
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id}>
                    <td>
                      {new Date(row.createdAt).toLocaleDateString('es-AR')}
                    </td>
                    <td>{row.firstName ?? row.name}</td>
                    <td>{row.lastName ?? '—'}</td>
                    <td>{row.email}</td>
                    <td>{roles[row.role]}</td>
                    <td>{row.blocked ? 'Bloqueado' : 'Activo'}</td>
                    <td>
                      <div className="staff-actions">
                        <button
                          type="button"
                          disabled={busy || !!removing}
                          onClick={() => {
                            setEditing(row);
                            setError('');
                            setMessage('');
                          }}
                        >
                          Editar
                        </button>
                        {row.id !== actorId && (
                          <>
                            <button
                              type="button"
                              disabled={busy || !!removing}
                              onClick={() =>
                                void run(
                                  async () => {
                                    await staffRequest('/' + row.id, 'PATCH', {
                                      blocked: !row.blocked,
                                    });
                                  },
                                  row.blocked
                                    ? 'Perfil desbloqueado.'
                                    : 'Perfil bloqueado.',
                                )
                              }
                            >
                              {row.blocked ? 'Desbloquear' : 'Bloquear'}
                            </button>
                            <button
                              type="button"
                              disabled={busy || !!removing}
                              onClick={() => setRemoving(row)}
                            >
                              Eliminar
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!busy && visible.length === 0 && (
            <p>No hay perfiles que coincidan.</p>
          )}
        </>
      )}
    </div>
  );
}
