import { useEffect, useState, type FormEvent } from 'react';

const api = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';
type Rates = { insuranceMinimumCents: number; logisticsCents: number };

export function ShippingRates() {
  const [insurance, setInsurance] = useState('');
  const [logistics, setLogistics] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load(signal?: AbortSignal) {
    try {
      setError('');
      const response = await fetch(api + '/web-checkout/rates', {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) throw new Error();
      const rates = (await response.json()) as Rates;
      setInsurance(String(rates.insuranceMinimumCents / 100));
      setLogistics(String(rates.logisticsCents / 100));
      setReady(true);
    } catch {
      if (!signal?.aborted)
        setError('No pudimos cargar los importes vigentes.');
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(api + '/admin/web-shipping-rates', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          insuranceMinimumCents: Math.round(Number(insurance) * 100),
          logisticsCents: Math.round(Number(logistics) * 100),
        }),
      });
      if (!response.ok) throw new Error();
      setNotice(
        'Importes guardados. Se aplicarán a los próximos pedidos por transporte.',
      );
    } catch {
      setError(
        'No pudimos guardar los importes. Revisá tu sesión y volvé a intentar.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="orders-table backoffice-block"
      aria-labelledby="settings-rates"
      onSubmit={save}
    >
      <h2 id="settings-rates">Seguro y logística</h2>
      <div className="shipping-fields">
        <label>
          Monto mínimo de seguro (ARS)
          <input
            type="number"
            min="0"
            max="21474836.47"
            step="0.01"
            required
            disabled={!ready || busy}
            value={insurance}
            onChange={(event) => setInsurance(event.target.value)}
          />
        </label>
        <label>
          Costo de logística hasta el transporte (ARS)
          <input
            type="number"
            min="0"
            max="21474836.47"
            step="0.01"
            required
            disabled={!ready || busy}
            value={logistics}
            onChange={(event) => setLogistics(event.target.value)}
          />
        </label>
      </div>
      <p>
        Estos importes se muestran en la tienda y se aplican a pedidos por
        transporte.
      </p>
      <button
        type="submit"
        className="shipping-primary"
        disabled={!ready || busy}
      >
        {busy ? 'Guardando…' : 'Guardar seguro y logística'}
      </button>
      {!ready && error && (
        <button type="button" onClick={() => void load()}>
          Volver a cargar
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
