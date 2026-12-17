'use client';
import { useEffect, useState } from 'react';
import { money } from '../../shop/catalog';

type Receipt = {
  number: number;
  subtotalCents: number;
  logisticsCents?: number | null;
  units: number;
  delivery: string;
  payment: string;
  deliveryLabel: string;
};

export function ReceiptDetails({ orderNumber }: { orderNumber?: string }) {
  const [receipt, setReceipt] = useState<Receipt>();
  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem('bla-amor-last-order') ?? 'null',
      ) as Receipt | null;
      if (saved && String(saved.number) === orderNumber) setReceipt(saved);
    } catch {
      /* Storage is optional. */
    }
  }, [orderNumber]);
  if (!receipt)
    return (
      <p>
        El detalle de la confirmación está disponible en la pestaña donde se
        realizó el pedido.
      </p>
    );
  return (
    <>
      <h2>Recibimos tu pedido WEB-{receipt.number}</h2>
      {receipt.delivery === 'transport' && receipt.logisticsCents != null && (
        <p>
          Logística hasta el transporte{' '}
          <strong>{money(receipt.logisticsCents)}</strong>. Flete por cotizar.
        </p>
      )}
      <p>
        {receipt.deliveryLabel} · {receipt.units} prendas
      </p>
      <p>
        Subtotal de prendas <strong>{money(receipt.subtotalCents)}</strong>
      </p>
      <p>
        {receipt.delivery !== 'pickup'
          ? 'La tienda confirmará la cobertura y la tarifa de entrega antes del pago.'
          : receipt.payment === 'seller'
            ? 'El pago queda pendiente de coordinación con el vendedor.'
            : 'El pedido queda pendiente de transferencia. Contactanos para coordinar el pago.'}
      </p>
      <p>
        <a href="https://wa.me/5491131784525">Consultar por WhatsApp</a>
      </p>
    </>
  );
}
