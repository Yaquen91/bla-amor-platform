'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useCart } from '../shop/cart';
import { money } from '../shop/catalog';
import {
  checkoutRequest,
  currentCheckout,
  finishCheckout,
  getShippingRates,
  type ShippingRates,
  trackCheckout,
} from '../shop/checkout';
import { storefrontContent } from '../shop/content';

const provinces = [
  'Ciudad Autónoma de Buenos Aires',
  'Buenos Aires',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Córdoba',
  'Corrientes',
  'Entre Ríos',
  'Formosa',
  'Jujuy',
  'La Pampa',
  'La Rioja',
  'Mendoza',
  'Misiones',
  'Neuquén',
  'Río Negro',
  'Salta',
  'San Juan',
  'San Luis',
  'Santa Cruz',
  'Santa Fe',
  'Santiago del Estero',
  'Tierra del Fuego',
  'Tucumán',
];
const deliveryNames = {
  pickup: 'Retiro en local',
  transport: 'Transporte o expreso',
  moto: 'Envío en moto',
};
const steps = ['Método de entrega', 'Tus datos', 'Pago y revisión'];

export default function CheckoutPage() {
  const { items, ready, clear, check } = useCart();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [province, setProvince] = useState('');
  const [delivery, setDelivery] = useState<keyof typeof deliveryNames | ''>('');
  const [payment, setPayment] = useState('');
  const [details, setDetails] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rates, setRates] = useState<ShippingRates>();
  const [ratesError, setRatesError] = useState(false);
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.cents,
    0,
  );
  const meetsMinimum = units >= storefrontContent.minimumUnits;
  const eligible = ready && meetsMinimum;
  useEffect(() => {
    if (eligible) trackCheckout(1);
  }, [eligible]);

  async function refreshRates(signal?: AbortSignal) {
    setRatesError(false);
    try {
      setRates(await getShippingRates(signal));
    } catch {
      if (!signal?.aborted) setRatesError(true);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void refreshRates(controller.signal);
    return () => controller.abort();
  }, []);

  function field(
    name: string,
    label: string,
    options: {
      type?: string;
      optional?: boolean;
      autoComplete?: string;
      min?: number;
    } = {},
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          required={!options.optional}
          type={options.type ?? 'text'}
          autoComplete={options.autoComplete}
          min={options.min}
          step={options.type === 'number' ? 0.01 : undefined}
          maxLength={name === 'notes' ? 600 : 200}
          value={details[name] ?? ''}
          onChange={(event) =>
            setDetails((previous) => ({
              ...previous,
              [name]: event.target.value,
            }))
          }
        />
      </label>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (step < 2) {
      trackCheckout(step + 2);
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      const result = await checkoutRequest<{
        number: number;
        subtotalCents: number;
        logisticsCents: number | null;
      }>('orders', {
        id: currentCheckout(),
        province,
        delivery,
        payment,
        details,
        ...rates,
        lines: items.map(({ id, quantity, cents }) => ({
          id,
          quantity,
          cents,
        })),
      });
      const receipt = {
        ...result,
        units,
        delivery,
        payment,
        deliveryLabel: delivery ? deliveryNames[delivery] : '',
      };
      try {
        sessionStorage.setItem('bla-amor-last-order', JSON.stringify(receipt));
      } catch {
        /* Storage is optional. */
      }
      finishCheckout();
      clear();
      router.replace('/checkout/confirmacion?pedido=' + result.number);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'No pudimos completar el pedido.',
      );
      void check(items.map(({ id }) => id));
      if (delivery === 'transport') void refreshRates();
      setBusy(false);
    }
  }

  if (!ready)
    return (
      <main className="shop-container shop-section">
        <p role="status">Cargando carrito…</p>
      </main>
    );
  if (!meetsMinimum && !busy)
    return (
      <main className="shop-container shop-section">
        <h1>Finalizar compra</h1>
        <p>La compra mínima es de {storefrontContent.minimumUnits} prendas.</p>
        <Link href="/carrito">Volver al carrito</Link>
      </main>
    );

  const availableMethods = Object.entries(deliveryNames).filter(
    ([key]) =>
      key !== 'moto' ||
      ['Ciudad Autónoma de Buenos Aires', 'Buenos Aires'].includes(province),
  );

  return (
    <main className="shop-container shop-section shop-checkout">
      <nav className="shop-breadcrumb" aria-label="Ubicación">
        <Link href="/carrito">Carrito</Link> / Finalizar compra
      </nav>
      <h1>Finalizar compra</h1>
      <p className="checkout-note">
        Tu carrito cumple el mínimo mayorista de{' '}
        {storefrontContent.minimumUnits} prendas.
      </p>
      <nav aria-label="Progreso del checkout">
        <ol className="checkout-progress">
          {steps.map((name, index) => (
            <li
              key={name}
              data-state={
                index < step
                  ? 'complete'
                  : index === step
                    ? 'current'
                    : 'pending'
              }
              aria-current={index === step ? 'step' : undefined}
            >
              <span className="checkout-dot" aria-hidden="true">
                {index < step ? '✓' : index + 1}
              </span>
              <span>{name}</span>
            </li>
          ))}
        </ol>
      </nav>
      <div className="checkout-layout">
        <form onSubmit={submit} className="checkout-panel">
          <h2>{steps[step]}</h2>
          {step === 0 && (
            <>
              <label>
                Provincia
                <select
                  required
                  value={province}
                  onChange={(event) => {
                    setProvince(event.target.value);
                    setDelivery('');
                    setPayment('');
                  }}
                >
                  <option value="">Seleccioná una provincia</option>
                  {provinces.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              {province && (
                <fieldset>
                  <legend>¿Cómo querés recibir tu pedido?</legend>
                  <div className="checkout-methods">
                    {availableMethods.map(([key, label]) => (
                      <label key={key}>
                        <input
                          type="radio"
                          name="delivery"
                          value={key}
                          required
                          checked={delivery === key}
                          onChange={() => {
                            setDelivery(key as keyof typeof deliveryNames);
                            setPayment('');
                          }}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {delivery === 'pickup' && (
                <p className="checkout-note">
                  Emilio Lamarca 553, Flores. Lunes a viernes de 8 a 16 h.
                </p>
              )}
              {delivery === 'transport' && (
                <div className="checkout-fields">
                  {field('transport', 'Nombre del transporte')}
                  {field('declaredValue', 'Valor declarado en pesos', {
                    type: 'number',
                    min: rates ? rates.insuranceMinimumCents / 100 : undefined,
                  })}
                  <small>
                    {rates
                      ? 'Seguro mínimo: ' +
                        money(rates.insuranceMinimumCents) +
                        '. El valor declarado se informa al transporte.'
                      : 'Consultando el seguro mínimo…'}
                  </small>
                </div>
              )}
              {delivery === 'moto' && (
                <>
                  {field('city', 'Localidad', {
                    autoComplete: 'address-level2',
                  })}
                  <p className="checkout-note">
                    Servicio sujeto a cobertura en CABA y GBA. La tienda
                    confirma localidad y tarifa antes del pago.
                  </p>
                </>
              )}
            </>
          )}
          {step === 1 && (
            <div className="checkout-fields">
              {field('firstName', 'Nombre', { autoComplete: 'given-name' })}
              {field('lastName', 'Apellido', { autoComplete: 'family-name' })}
              {field('email', 'Correo electrónico', {
                type: 'email',
                autoComplete: 'email',
              })}
              {field('phone', 'Teléfono', { type: 'tel', autoComplete: 'tel' })}
              {delivery !== 'pickup' && (
                <>
                  {field('address', 'Calle y número', {
                    autoComplete: 'address-line1',
                  })}
                  {field('apartment', 'Piso o departamento (opcional)', {
                    optional: true,
                    autoComplete: 'address-line2',
                  })}
                  {delivery === 'transport' &&
                    field('city', 'Ciudad', { autoComplete: 'address-level2' })}
                  {field('postalCode', 'Código postal', {
                    autoComplete: 'postal-code',
                  })}
                </>
              )}
              {field('notes', 'Observaciones (opcional)', { optional: true })}
            </div>
          )}
          {step === 2 && (
            <>
              <div className="checkout-note">
                <strong>{delivery ? deliveryNames[delivery] : ''}</strong>
                <br />
                {details.firstName} {details.lastName} · {details.email}
              </div>
              <fieldset>
                <legend>Forma de pago</legend>
                <div className="checkout-methods">
                  <label>
                    <input
                      type="radio"
                      name="payment"
                      checked={payment === 'transfer'}
                      required
                      onChange={() => {
                        setPayment('transfer');
                        trackCheckout(4);
                      }}
                    />
                    Transferencia
                  </label>
                  {delivery === 'pickup' && (
                    <label>
                      <input
                        type="radio"
                        name="payment"
                        checked={payment === 'seller'}
                        onChange={() => {
                          setPayment('seller');
                          trackCheckout(4);
                        }}
                      />
                      Acuerdo con el vendedor
                    </label>
                  )}
                </div>
              </fieldset>
              <p>
                {delivery === 'pickup'
                  ? 'El pedido quedará pendiente de pago.'
                  : 'El pedido quedará pendiente de cotización de envío. La tienda confirmará el total antes del pago.'}
              </p>
            </>
          )}
          {delivery === 'transport' && ratesError && (
            <p role="alert">
              No pudimos consultar los importes.{' '}
              <button type="button" onClick={() => void refreshRates()}>
                Volver a consultar
              </button>
            </p>
          )}
          {error && (
            <p role="alert" className="checkout-note">
              {error} <Link href="/carrito">Revisar carrito</Link>
            </p>
          )}
          <div className="checkout-actions">
            {step > 0 && (
              <button
                className="shop-button cart-continue"
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setStep(step - 1);
                }}
              >
                Volver
              </button>
            )}
            <button
              type="submit"
              className="shop-button"
              disabled={
                busy ||
                (step === 0 && !delivery) ||
                (delivery === 'transport' && (!rates || ratesError))
              }
            >
              {busy
                ? 'Generando pedido…'
                : step === 2
                  ? 'Confirmar pedido'
                  : 'Continuar'}
            </button>
          </div>
        </form>
        <aside
          className="checkout-panel checkout-summary"
          aria-label="Resumen del pedido"
        >
          <h2>Tu pedido</h2>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.variant} · {item.quantity} u.
                  </small>
                </span>
                <span>{money(item.cents * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="checkout-totals">
            <span>Subtotal · {units} prendas</span>
            <strong>{money(subtotal)}</strong>
            {delivery === 'transport' && rates && (
              <>
                <span>Logística hasta el transporte</span>
                <strong>{money(rates.logisticsCents)}</strong>
              </>
            )}
            <span>
              {delivery === 'transport' ? 'Flete del transportista' : 'Entrega'}
            </span>
            <span>
              {delivery === 'pickup'
                ? 'Sin cargo'
                : delivery
                  ? 'Por cotizar'
                  : 'Por definir'}
            </span>
          </div>
          <p className="checkout-total">
            <strong>
              {delivery === 'pickup'
                ? 'Total'
                : delivery === 'transport' && rates
                  ? 'Prendas y logística'
                  : 'Subtotal de prendas'}
            </strong>
            <strong>
              {money(
                subtotal +
                  (delivery === 'transport' ? (rates?.logisticsCents ?? 0) : 0),
              )}
            </strong>
          </p>
          <Link href="/carrito">Editar carrito</Link>
        </aside>
      </div>
    </main>
  );
}
