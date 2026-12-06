import { useState, type FormEvent } from 'react';

export const initialSettings = {
  insurance: '100000',
  logistics: '7000',
  maintenance: false,
  coupons: false,
  stock: false,
};
type Settings = typeof initialSettings;
const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';

export function SiteSettings({
  value,
  onChange,
}: {
  value: Settings;
  onChange: (settings: Settings) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    if (draft.stock && !value.stock) {
      setConfirming(true);
      return;
    }
    onChange(draft);
    setNotice('Configuración guardada en la vista de prueba.');
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const form = event.currentTarget;
      const password = new FormData(form).get('password');
      const result = await fetch(new URL('/admin/verify-stock-password', api), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      form.reset();
      if (!result.ok) {
        setError(
          result.status === 429
            ? 'Demasiados intentos. Volvé a probar en un minuto.'
            : result.status === 403
              ? 'La contraseña no es correcta o tu cuenta no tiene permiso.'
              : result.status === 401
                ? 'La sesión venció. Volvé a iniciar sesión.'
                : 'No se pudo verificar la contraseña.',
        );
        return;
      }
      onChange(draft);
      setConfirming(false);
      setNotice('Control de stock activado en la vista de prueba.');
    } catch {
      setError('No se pudo conectar con el servicio de acceso.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="backoffice-stack shipping-methods">
      <form className="backoffice-stack" onSubmit={save}>
        <section
          className="orders-table backoffice-block"
          aria-labelledby="settings-rates"
        >
          <h2 id="settings-rates">Seguro y logística</h2>
          <div className="shipping-fields">
            <label>
              Monto mínimo de seguro (ARS)
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={draft.insurance}
                disabled={confirming}
                onChange={(event) =>
                  setDraft({ ...draft, insurance: event.target.value })
                }
              />
            </label>
            <label>
              Costo de logística (ARS) · Preguntas frecuentes
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={draft.logistics}
                disabled={confirming}
                onChange={(event) =>
                  setDraft({ ...draft, logistics: event.target.value })
                }
              />
            </label>
          </div>
        </section>
        <fieldset
          className="orders-table backoffice-block backoffice-checks"
          disabled={confirming}
        >
          <legend>Operación del sitio</legend>
          <label>
            <input
              type="checkbox"
              checked={draft.maintenance}
              onChange={(event) =>
                setDraft({ ...draft, maintenance: event.target.checked })
              }
            />{' '}
            Modo mantenimiento
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.coupons}
              onChange={(event) =>
                setDraft({ ...draft, coupons: event.target.checked })
              }
            />{' '}
            Habilitar cupones
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.stock}
              onChange={(event) =>
                setDraft({ ...draft, stock: event.target.checked })
              }
            />{' '}
            Control de stock en web, POS y TikTok
          </label>
          <p>
            Activado: la web reserva stock al registrar el pedido y POS y TikTok
            descuentan al confirmar la venta. Desactivado: las ventas pueden
            continuar sin reservar ni descontar stock.
          </p>
          <button
            className="shipping-primary"
            type="submit"
            disabled={confirming}
          >
            Guardar configuración
          </button>
        </fieldset>
      </form>
      {confirming && (
        <form
          className="shipping-confirm orders-table backoffice-block"
          onSubmit={confirm}
        >
          <h2>Confirmar activación del control de stock</h2>
          <label>
            Contraseña de administrador
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              maxLength={128}
              disabled={busy}
            />
          </label>
          <div className="shipping-row-actions shipping-form-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setError('');
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="shipping-primary" disabled={busy}>
              Confirmar activación
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <p>Vista de prueba. Los ajustes se reinician al recargar.</p>
    </div>
  );
}
