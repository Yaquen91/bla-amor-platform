import Link from 'next/link';
import { getShippingRates } from '../shop/checkout';
import { money } from '../shop/catalog';
import { RevealAnswer } from './reveal-answer';
import { storefrontContent } from '../shop/content';

export const metadata = { title: 'Preguntas frecuentes' };

const topics = [
  ['como-comprar', 'Cómo comprar'],
  ['minimo', 'Mínimo de compra'],
  ['pagos', 'Medios de pago'],
  ['envios', 'Envíos y retiro'],
  ['cambios', 'Cambios y fallas'],
  ['valor-declarado', 'Valor declarado'],
] as const;

export default async function FaqPage() {
  const rates = await getShippingRates().catch(() => undefined);
  return (
    <main className="shop-container shop-section shop-support">
      <nav className="shop-breadcrumb" aria-label="Ubicación">
        <Link href="/">Inicio</Link> / Dudas
      </nav>
      <h1>Preguntas frecuentes</h1>
      <p>Cómo comprar, recibir o cambiar tus prendas.</p>
      <div className="shop-faq-layout">
        <nav className="shop-faq-topics" aria-labelledby="faq-topics-title">
          <h2 id="faq-topics-title">Temas</h2>
          <ul>
            {topics.map(([id, title]) => (
              <li key={id}>
                <a href={'#' + id}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="shop-faq-content">
          <div className="shop-faq-minimum">
            <span>
              <strong>{storefrontContent.minimumUnits} prendas</strong> online
            </span>
            <span>
              <strong>3 prendas</strong> en el local
            </span>
          </div>
          <div className="shop-faq">
            <RevealAnswer />
            <details id="como-comprar" open>
              <summary>¿Cómo armo mi compra?</summary>
              <ol>
                <li>
                  Elegí tus prendas en la <Link href="/tienda">tienda</Link>.
                </li>
                <li>Seleccioná las variantes y agregalas al carrito.</li>
                <li>Revisá las cantidades y verificá la disponibilidad.</li>
              </ol>
            </details>
            <details id="minimo">
              <summary>¿Cuál es el mínimo de compra?</summary>
              <p>
                Podés comprar desde {storefrontContent.minimumUnits} prendas
                online o 3 en el local. Las prendas pueden ser iguales o
                surtidas.
              </p>
            </details>
            <details id="pagos">
              <summary>¿Qué medios de pago aceptan?</summary>
              <p>
                <strong>Online.</strong> Podés pagar por depósito o
                transferencia bancaria. Las transferencias se realizan sin
                recargo.
              </p>
              <p>
                <strong>En el local.</strong> Podés pagar en efectivo o
                consultar las condiciones para abonar por transferencia
                inmediata.
              </p>
              <p>El pedido se despacha una vez acreditado el pago.</p>
            </details>
            <details id="envios">
              <summary>¿Cómo recibo mi pedido?</summary>
              <p>
                <strong>Retiro en el local.</strong> A partir de las 11 h del
                siguiente día hábil. Tené a mano el nombre del cliente y el
                número de pedido.
              </p>
              <p>
                <strong>Envío en moto.</strong> Disponible en CABA y GBA. El
                costo depende de la localidad.
              </p>
              <p>
                <strong>Transporte o expreso.</strong> Podés elegir el
                transporte y consultarnos si tu empresa no figura. Los paquetes
                viajan con seguro. Si querés declarar otro monto, indicalo al
                coordinar el envío.
              </p>
              <p>
                El envío corre por cuenta del cliente.{' '}
                {rates
                  ? 'El servicio hasta el transporte cuesta ' +
                    money(rates.logisticsCents) +
                    '.'
                  : 'Consultanos por el costo del servicio hasta el transporte.'}
              </p>
            </details>
            <details id="cambios">
              <summary>¿Cómo consulto por un cambio?</summary>
              <p>
                Para cambios de talle o color del mismo artículo, acercate al
                local con la prenda en buen estado y el ticket dentro de los 30
                días de la compra.
              </p>
              <p>
                Si necesitás enviar una encomienda para cambiar talle o color,
                el costo corre por tu cuenta. Si detectás una falla, escribinos
                cuanto antes.
              </p>
            </details>
            <details id="valor-declarado">
              <summary>¿Qué es el valor declarado?</summary>
              <p>
                Es el monto que se informa al transporte para determinar la
                cobertura del envío.{' '}
                {rates &&
                  'El mínimo vigente es de ' +
                    money(rates.insuranceMinimumCents) +
                    '.'}{' '}
                Si el paquete se pierde, la cobertura se gestiona con el
                transporte.
              </p>
            </details>
          </div>
        </div>
      </div>
      <aside className="shop-faq-support">
        <strong>¿Seguís con dudas?</strong>
        <div>
          <Link href="/contacto">Contacto</Link>
          <a href="https://wa.me/5491131784525">Escribinos por WhatsApp</a>
        </div>
      </aside>
    </main>
  );
}
