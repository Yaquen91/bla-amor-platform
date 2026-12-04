import { createRoot } from 'react-dom/client';
import { useEffect, useState, type FormEvent } from 'react';
import type { Administrator } from '@bla-amor/contracts';
import './login.css';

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

async function loadAdministrator(): Promise<Administrator | null> {
  const result = await call('/admin/me');
  if (result.status === 401 || result.status === 403) return null;
  if (!result.ok) throw new Error('API no disponible');
  return result.json() as Promise<Administrator>;
}

function Backoffice() {
  const [admin, setAdmin] = useState<Administrator | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadAdministrator()
      .then(setAdmin)
      .catch(() => setError('No se pudo comprobar la sesión.'))
      .finally(() => setBusy(false));
  }, []);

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
        setError(
          result.status === 429
            ? 'Demasiados intentos. Esperá y volvé a probar.'
            : 'No se pudo iniciar sesión.',
        );
        return;
      }
      const administrator = await loadAdministrator();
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
      {admin ? (
        <>
          <h1>-Bla +Amor · Backoffice</h1>
          <h2>Administración</h2>
          <p>{admin.email}</p>
          <button type="button" disabled={busy} onClick={signOut}>
            Cerrar sesión
          </button>
        </>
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
