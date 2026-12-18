type Payment = {
  id: string;
  method: string;
  cents: number;
  reference?: string | null;
  proofImage?: string | null;
};

const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});

export function SalePayments({
  totalCents,
  payments,
}: {
  totalCents: number;
  payments: Payment[];
}) {
  const paid = payments.reduce((sum, payment) => sum + payment.cents, 0);
  const balance = Math.max(0, totalCents - paid);
  const money = (cents: number) => currency.format(cents / 100);

  return (
    <section className="sales-payment-summary" aria-label="Detalle de pagos">
      <h3>Detalle de pagos</h3>
      <dl className="sales-payment-totals">
        <div>
          <dt>Total del ticket</dt>
          <dd>{money(totalCents)}</dd>
        </div>
        <div>
          <dt>Cobrado</dt>
          <dd>{money(paid)}</dd>
        </div>
        <div data-pending={balance > 0}>
          <dt>Saldo pendiente</dt>
          <dd>{money(balance)}</dd>
        </div>
      </dl>
      {payments.length ? (
        <ul className="sales-payment-list" aria-label="Pagos registrados">
          {payments.map((payment) => (
            <li key={payment.id}>
              <div>
                <span>{payment.method}</span>
                {payment.reference && <p>Referencia · {payment.reference}</p>}
                {payment.proofImage && (
                  <details>
                    <summary>Ver comprobante</summary>
                    <img
                      className="sales-payment-proof"
                      src={payment.proofImage}
                      alt="Comprobante de pago"
                    />
                  </details>
                )}
              </div>
              <strong>{money(payment.cents)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>Todavía no se registraron pagos.</p>
      )}
    </section>
  );
}
