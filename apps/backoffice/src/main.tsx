import { createRoot } from 'react-dom/client';
import { useEffect, useState, type FormEvent } from 'react';
import type { Administrator } from '@bla-amor/contracts';
import './login.css';
import { Orders } from './orders';
import { Cashier } from './cashier';
import { SalesDesk } from './sales';
import { operations, type OperationRole } from './operations';

type Staff =
  | Administrator
  | (Omit<Administrator, 'role'> & { role: 'cashier' | OperationRole });

const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';

function call(path: string, body?: object) {
  return fetch(new URL(path, api), {
    credentials: 'include',
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
  });
}

async function loadStaff(): Promise<Staff | null> {
  let result = await call('/admin/me');
  if (result.status === 403) result = await call('/cashier/me');
  if (result.status === 403) result = await call('/staff/me');
  if (result.status === 401 || result.status === 403) return null;
  if (!result.ok) throw new Error('API no disponible');
  return result.json() as Promise<Staff>;
}

function CashierWorkspace(props: {
  actor: string;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [web, setWeb] = useState(false);
  return (
    <>
      <nav aria-label="Canal de Caja">
        <button type="button" aria-pressed={!web} onClick={() => setWeb(false)}>
          Tickets POS
        </button>
        <button type="button" aria-pressed={web} onClick={() => setWeb(true)}>
          Caja de prueba
        </button>
      </nav>
      {web ? (
        <Cashier {...props} />
      ) : (
        <SalesDesk role="cashier" busy={props.busy} signOut={props.signOut} />
      )}
    </>
  );
}

function Backoffice() {
  const [admin, setAdmin] = useState<Staff | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadStaff()
      .then(setAdmin)
      .catch(() => setError('No se pudo comprobar la sesión.'))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    if (busy) return;
    const target = !admin
      ? '/administracion'
      : admin.role === 'cashier'
        ? '/caja'
        : admin.role === 'administrator'
          ? '/administracion/pedidos'
          : operations[admin.role].path;
    if (window.location.pathname !== target) {
      const hash = admin?.role === 'administrator' ? window.location.hash : '';
      window.history.replaceState(null, '', target + hash);
    }
  }, [admin, busy]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await call('/api/auth/sign-in/email', {
        email: form.get('email'),
        password: form.get('password'),
      });
      if (!result.ok) {
        if (result.status === 429) {
          setError('Demasiados intentos. Esperá y volvé a probar.');
        } else if (result.status === 401) {
          setError('El correo o la contraseña son incorrectos.');
        } else if (result.status === 403) {
          setError('Esta cuenta está bloqueada o eliminada.');
        } else if (result.status === 404 || result.status >= 500) {
          setError(
            'El servicio de acceso no está disponible. Verificá que PostgreSQL esté activo y volvé a intentar.',
          );
        } else {
          setError(
            'No se pudo validar el acceso. Revisá los datos e intentá de nuevo.',
          );
        }
        return;
      }
      const administrator = await loadStaff();
      setAdmin(administrator);
      if (!administrator) setError('La cuenta no tiene acceso administrativo.');
    } catch {
      setError('No se pudo conectar con la API.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const result = await call('/api/auth/sign-out', {});
      if (!result.ok) throw new Error('Error de cierre');
      setAdmin(null);
    } catch {
      setError('No se pudo cerrar la sesión. Volvé a intentar.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={admin ? undefined : 'login-page'}>
      {admin?.role === 'cashier' ? (
        <CashierWorkspace actor={admin.email} busy={busy} signOut={signOut} />
      ) : admin && admin.role !== 'administrator' ? (
        <SalesDesk role={admin.role} busy={busy} signOut={signOut} />
      ) : admin ? (
        <Orders
          actor={admin.email}
          busy={busy}
          signOut={signOut}
          canAuthorizeDelivery={admin.canAuthorizeDelivery === true}
        />
      ) : (
        <form className="login-card" onSubmit={signIn} aria-busy={busy}>
          <p className="login-brand">
            -Bla <span>+</span>Amor
          </p>
          <h1>Ingresar al backoffice</h1>
          <p>
            <label>
              Correo electrónico{' '}
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
          </p>
          <p>
            <label>
              Contraseña{' '}
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
          </p>
          <button type="submit" disabled={busy}>
            Iniciar sesión
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      {admin && error && <p role="alert">{error}</p>}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Falta el contenedor de la aplicación.');
createRoot(root).render(<Backoffice />);
