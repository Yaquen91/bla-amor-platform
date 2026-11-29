import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { fetchFoundationStatus } from '@bla-amor/contracts';

function FoundationScreen() {
  const [status, setStatus] = useState('Sin comprobar');
  const [pending, setPending] = useState(false);

  async function checkApi() {
    setPending(true);
    try {
      const data = await fetchFoundationStatus(
        import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001',
      );
      setStatus(`API conectada: ${data.service}`);
    } catch {
      setStatus('No se pudo conectar con la API.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main>
      <h1>Bla+Amor · Punto de venta</h1>
      <button type="button" onClick={checkApi} disabled={pending}>
        Comprobar API
      </button>
      <p role="status">{pending ? 'Comprobando…' : status}</p>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Falta el contenedor de la aplicación.');
createRoot(root).render(<FoundationScreen />);
