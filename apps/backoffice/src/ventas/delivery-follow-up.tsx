import { useState, type FormEvent } from 'react';
import '../compartido/shipping-methods.css';

const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';
const money = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
const total = 100000;
const initialPaid = 70000;

type Authorization = {
  actor: string;
  at: string;
  reason: string;
};

export function DeliveryFollowUp({
  authorized,
  authorization,
  onAuthorize,
}: {
  authorized: boolean;
  authorization: Authorization | null;
  onAuthorize: (record: Authorization) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function authorize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authorized || busy || authorization) return;
    const form = new FormData(event.currentTarget);
    const reason = String(form.get('reason') ?? '').trim();
    if (!reason) {
      setError('Ingresá el motivo de la autorización.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const result = await fetch(
        new URL('/admin/demo-delivery-authorization', api),
        {
          credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
      );
      if (result.status === 401 || result.status === 403) {
        setError('Tu sesión no tiene permiso para autorizar esta entrega.');
        return;
      }
      if (!result.ok) throw new Error('No se pudo registrar la autorización.');
      onAuthorize((await result.json()) as Authorization);
    } catch {
      setError('No se pudo registrar la autorización.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="orders-table shipping-methods backoffice-stack payment-follow-up">
      <p>Vista de prueba · Pedido web ficticio #1046</p>
      <h2>Pedido con pago parcial</h2>
      <dl className="payment-metrics">
        <div>
          <dt>Total</dt>
          <dd>{money.format(total)}</dd>
        </div>
        <div>
          <dt>Cobrado y verificado</dt>
          <dd>{money.format(initialPaid)}</dd>
        </div>
        <div className="payment-metrics-balance">
          <dt>Saldo pendiente</dt>
          <dd>{money.format(total - initialPaid)}</dd>
        </div>
        <div>
          <dt>Entrega</dt>
          <dd>{authorization ? 'Entregada con autorización' : 'Pendiente'}</dd>
        </div>
      </dl>

      {authorization ? (
        <section className="backoffice-block">
          <h2>Pedidos entregados con saldo pendiente</h2>
          <p>Pedido #1046 · Saldo: {money.format(total - initialPaid)}</p>
          <p>
            Autorizó: {authorization.actor} ·{' '}
            <time dateTime={authorization.at}>
              {new Date(authorization.at).toLocaleString('es-AR')}
            </time>
          </p>
          <p>Motivo: {authorization.reason}</p>
        </section>
      ) : authorized ? (
        <form onSubmit={authorize}>
          <label>
            Motivo de la entrega
            <input name="reason" required maxLength={300} disabled={busy} />
          </label>
          <div className="shipping-form-actions">
            <button className="shipping-primary" type="submit" disabled={busy}>
              Autorizar y registrar entrega
            </button>
          </div>
        </form>
      ) : (
        <p>
          La entrega con saldo pendiente requiere autorización del dueño o de un
          administrador habilitado.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
