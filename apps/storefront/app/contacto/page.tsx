import Link from 'next/link';
import { ShopIcon } from '../shop/icon';

export const metadata = { title: 'Contacto' };

const email = 'info@menosblamasamor.com.ar';
const address = 'Emilio Lamarca 553, Buenos Aires, Argentina';
const map =
  'https://www.google.com/maps/search/?api=1&query=' +
  encodeURIComponent(address);

export default function ContactPage() {
  return (
    <main className="shop-container shop-section shop-support">
      <nav className="shop-breadcrumb" aria-label="Ubicación">
        <Link href="/">Inicio</Link> / Contacto
      </nav>
      <h1>Contacto</h1>
      <div className="shop-contact-grid">
        <section className="shop-contact-panel shop-contact-primary">
          <span className="shop-contact-icon">
            <ShopIcon name="contact" />
          </span>
          <h2>WhatsApp</h2>
          <p>+54 9 11 3178-4525</p>
          <a className="shop-button" href="https://wa.me/5491131784525">
            Escribinos por WhatsApp
          </a>
        </section>
        <section className="shop-contact-panel">
          <span className="shop-contact-icon">
            <ShopIcon name="pin" />
          </span>
          <h2>Nuestro local</h2>
          <address>{address}</address>
          <a href={map}>
            Cómo llegar <span aria-hidden="true">↗</span>
          </a>
        </section>
        <section className="shop-contact-panel">
          <span className="shop-contact-icon">
            <ShopIcon name="email" />
          </span>
          <h2>Correo electrónico</h2>
          <a href={'mailto:' + email}>{email}</a>
        </section>
      </div>
      <p className="shop-contact-faq">
        <Link href="/faq">Preguntas frecuentes</Link>
      </p>
    </main>
  );
}
