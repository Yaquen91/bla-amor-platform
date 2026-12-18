import { useState, type FormEvent } from 'react';
import {
  adminRequest,
  type WebOrder,
} from '../reportes/storefront-performance';

const labels: Record<string, string> = {
  firstName: 'Nombre',
  lastName: 'Apellido',
  email: 'Correo',
  phone: 'Teléfono',
  province: 'Provincia',
  address: 'Calle y número',
  apartment: 'Piso o departamento',
  city: 'Localidad',
  postalCode: 'Código postal',
  transport: 'Transportista',
  notes: 'Observaciones',
};
const optional = new Set(['notes', 'apartment']);
const limits: Record<string, number> = {
  firstName: 100,
  lastName: 100,
  email: 254,
  phone: 40,
  province: 80,
  address: 200,
  apartment: 100,
  city: 100,
  postalCode: 16,
  transport: 150,
  notes: 600,
};

export function orderEditLabel(key: string) {
  return labels[key] ?? key;
}

export function WebOrderEdit({
  order,
  onSave,
  close,
}: {
  order: WebOrder;
  onSave: (order: WebOrder) => void;
  close: () => void;
}) {
  const [details, setDetails] = useState(order.details);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fields = [
    'firstName',
    'lastName',
    'email',
    'phone',
    ...(order.delivery !== 'pickup'
      ? ['province', 'address', 'apartment', 'city', 'postalCode']
      : []),
    ...(order.delivery === 'transport' ? ['transport'] : []),
    'notes',
  ];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await adminRequest<WebOrder>(
        'web-orders/' + order.number + '/edit',
        'POST',
        { details, editedAt: order.editedAt ?? null },
      );
      onSave(result);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'No pudimos guardar los cambios.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="web-order-edit" onSubmit={save}>
      <h3>Editar datos del pedido</h3>
      <div className="web-order-fields">
        {fields.map((key) => (
          <label key={key}>
            {orderEditLabel(key)}
            {optional.has(key) && ' (opcional)'}
            <input
              required={!optional.has(key)}
              maxLength={limits[key]}
              type={
                key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'
              }
              value={details[key] ?? ''}
              onChange={(event) =>
                setDetails((prev) => ({ ...prev, [key]: event.target.value }))
              }
            />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="web-order-actions">
        <button type="button" onClick={close} disabled={busy}>
          Volver al detalle
        </button>
        <button type="submit" className="order-primary" disabled={busy}>
          Guardar cambios
        </button>
      </div>
    </form>
  );
}
