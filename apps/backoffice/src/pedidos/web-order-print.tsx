import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { deliveries, type WebOrder } from '../reportes/storefront-performance';
import { WebOrderTicket } from './web-order-ticket';

export type PrintJob = { orders: WebOrder[]; kind: 'ticket' | 'label' };

export function WebOrderPrint({
  job,
  close,
}: {
  job: PrintJob;
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const afterPrint = () => {
      if (active) close();
    };
    window.addEventListener('afterprint', afterPrint);
    const images = Array.from(ref.current?.querySelectorAll('img') ?? []);
    void Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (active) window.print();
    });
    return () => {
      active = false;
      window.removeEventListener('afterprint', afterPrint);
    };
  }, [close]);

  return createPortal(
    <div className="web-print-job" ref={ref}>
      {job.orders.map((order) => {
        if (job.kind === 'ticket')
          return <WebOrderTicket key={order.number} order={order} />;
        const { details } = order;
        const address = [
          details.address,
          details.apartment,
          details.city,
          details.province,
          details.postalCode,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <article key={order.number} className="web-print-document">
            <header>
              <strong>−Bla +Amor</strong>
              <h1>Rótulo de envío · Pedido #{order.number}</h1>
              <p>
                {new Date(order.createdAt).toLocaleDateString('es-AR', {
                  timeZone: 'America/Argentina/Buenos_Aires',
                })}
              </p>
            </header>
            <section>
              <h2>Origen</h2>
              <p>Emilio Lamarca 553, CABA · +54 9 11 3178-4525</p>
            </section>
            <section>
              <h2>Destinatario</h2>
              <p>
                <strong>
                  {details.firstName} {details.lastName}
                </strong>{' '}
                · {details.phone}
              </p>
              <p>{address}</p>
              <p>
                {deliveries[order.delivery] ?? order.delivery}
                {details.transport ? ' · ' + details.transport : ''}
              </p>
            </section>
          </article>
        );
      })}
    </div>,
    document.body,
  );
}
