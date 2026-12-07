import { useEffect, useState } from 'react';
import {
  PosTicket,
  PrintedControlMatrix,
  request,
  type Sale,
} from '../ventas/sales';

const sample: Sale = {
  id: 452,
  station: 1,
  channel: 'pos',
  issuerEmail: 'pos1@example.test',
  seller: 'Micaela',
  customerName: 'Cliente general',
  status: 'reserved',
  totalCents: 5050000,
  createdAt: '2026-12-07T18:58:00Z',
  payments: [],
  lines: [
    {
      id: '1',
      product: 'REMERA BOXING ESTAMPADA',
      size: 'ÚNICO',
      pattern: 'Estampa 4',
      color: 'BLANCO',
      quantity: 2,
      unitCents: 1262500,
    },
    {
      id: '2',
      product: 'REMERA BOXING ESTAMPADA',
      size: 'ÚNICO',
      pattern: 'Estampa 4',
      color: 'NEGRO',
      quantity: 2,
      unitCents: 1262500,
    },
  ],
};

export function ReceiptSettings() {
  const [includeMatrix, setIncludeMatrix] = useState(true);
  const [preview, setPreview] = useState<'customer' | 'cashier' | 'matrix'>(
    'customer',
  );
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    void request<{ includeMatrix: boolean }>('print-settings')
      .then((settings) => {
        if (current) setIncludeMatrix(settings.includeMatrix);
      })
      .catch((cause: Error) => {
        if (current) setError(cause.message);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, []);

  return (
    <div className="sales-columns receipt-settings">
      <section className="sales-panel">
        <h2>Vista previa de 80 mm</h2>
        <div className="sales-cart-actions" aria-label="Elegir copia">
          {(['customer', 'cashier', 'matrix'] as const).map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={preview === value}
              onClick={() => setPreview(value)}
            >
              {value === 'customer'
                ? 'Cliente'
                : value === 'cashier'
                  ? 'Caja'
                  : 'Control'}
            </button>
          ))}
        </div>
        <p>Ticket de ejemplo</p>
        <div className="receipt-preview">
          {preview === 'matrix' ? (
            <PrintedControlMatrix sale={sample} />
          ) : (
            <PosTicket sale={sample} cashierCopy={preview === 'cashier'} />
          )}
        </div>
      </section>
      <form
        className="sales-panel"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          setMessage('');
          try {
            const saved = await request<{ includeMatrix: boolean }>(
              'print-settings',
              { includeMatrix },
            );
            setIncludeMatrix(saved.includeMatrix);
            setMessage('Configuración guardada.');
          } catch (cause) {
            setError((cause as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Configuración de impresión</h2>
        <ol>
          <li>Comanda del cliente</li>
          <li>Copia para Caja</li>
          {includeMatrix && <li>Matriz para Control</li>}
        </ol>
        <label>
          <input
            type="checkbox"
            checked={includeMatrix}
            disabled={busy}
            onChange={(event) => {
              setIncludeMatrix(event.target.checked);
              setMessage('');
            }}
          />{' '}
          Incluir matriz para Control por defecto
        </label>
        <p>El puesto puede cambiar esta opción para un ticket puntual.</p>
        <div>
          <button type="submit" className="shipping-primary" disabled={busy}>
            Guardar configuración
          </button>
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </div>
  );
}
