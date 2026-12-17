import { useState } from 'react';
import { Reports } from './reports';

import { StorefrontPerformance } from './storefront-performance';

export function ReportSections() {
  const [storefront, setStorefront] = useState(false);
  return (
    <div className="backoffice-stack report-sections">
      <nav
        className="row-actions report-options"
        aria-label="Secciones de reportes"
      >
        <button
          type="button"
          aria-pressed={!storefront}
          onClick={() => setStorefront(false)}
        >
          Ventas
        </button>
        <button
          type="button"
          aria-pressed={storefront}
          onClick={() => setStorefront(true)}
        >
          Rendimiento de la tienda
        </button>
      </nav>
      <div hidden={storefront}>
        <Reports />
      </div>
      {storefront && <StorefrontPerformance />}
    </div>
  );
}
