'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';

const help = [
  'Preguntas frecuentes',
  'Cambios y devoluciones',
  'Medios de pago',
  'Envíos',
];
const contacts = [
  {
    icon: 'phone',
    label: '+54 9 11 3178-4525',
    href: 'https://wa.me/5491131784525',
  },
  {
    icon: 'email',
    label: 'masamormenosbla@gmail.com',
    href: 'mailto:masamormenosbla@gmail.com',
  },
  {
    icon: 'instagram',
    label: '@menosblamasamor',
    href: 'https://www.instagram.com/menosblamasamor/',
  },
] as const;

function ContactIcon({ kind }: { kind: (typeof contacts)[number]['icon'] }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === 'phone' && (
        <path d="M8 3H5L3 6c0 7 8 15 15 15l3-2v-3l-5-2-2 2a15 15 0 0 1-6-6l2-2z" />
      )}
      {kind === 'email' && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </>
      )}
      {kind === 'instagram' && (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M17.5 6.5h.01" />
        </>
      )}
    </svg>
  );
}

export function StoreFooter() {
  const [topic, setTopic] = useState('');
  const [newsletterNotice, setNewsletterNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  function showHelp(label: string) {
    setTopic(label);
    dialog.current?.showModal();
  }

  return (
    <footer className="shop-footer shop-container">
      <div className="shop-footer-grid">
        <div className="shop-footer-mark">
          <Link href="/" aria-label="Bla más Amor, inicio">
            <Image
              src="/marca/bla-mas-amor-blanco.png"
              alt=""
              width={145}
              height={99}
              unoptimized
            />
          </Link>
        </div>
        <section id="ayuda" aria-labelledby="footer-help-title">
          <h2 id="footer-help-title">Ayuda</h2>
          <ul>
            {help.map((label) => (
              <li key={label}>
                <button type="button" onClick={() => showHelp(label)}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section id="contacto" aria-labelledby="footer-contact-title">
          <h2 id="footer-contact-title">Contacto</h2>
          <ul>
            {contacts.map(({ icon, label, href }) => (
              <li key={icon}>
                <a className="shop-contact-link" href={href}>
                  <ContactIcon kind={icon} />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section
          className="shop-newsletter"
          aria-labelledby="footer-newsletter-title"
        >
          <h2 id="footer-newsletter-title">Estamos conectados</h2>
          <p>Suscribite a nuestro newsletter y recibí todas las novedades.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setNewsletterNotice('La suscripción todavía no está disponible.');
            }}
          >
            <label>
              <ContactIcon kind="email" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="Tu email"
                aria-label="Tu email"
                required
              />
            </label>
            <button type="submit">Suscribirme</button>
          </form>
          {newsletterNotice && <p role="status">{newsletterNotice}</p>}
        </section>
      </div>
      <div className="shop-footer-bottom">
        <div>
          <small>© {new Date().getFullYear()} Bla+Amor</small>
          <button type="button" onClick={() => showHelp(help[0]!)}>
            Preguntas frecuentes
          </button>
        </div>
        <small>
          Con{' '}
          <span className="shop-footer-heart" aria-label="amor">
            ♥
          </span>{' '}
          por <span className="shop-footer-credit">Orquestando Ideas</span>
        </small>
      </div>
      <dialog
        className="shop-footer-dialog"
        ref={dialog}
        aria-labelledby="footer-dialog-title"
      >
        <h2 id="footer-dialog-title">{topic}</h2>
        <p>Esta información estará disponible próximamente.</p>
        <form method="dialog">
          <button className="shop-button">Cerrar</button>
        </form>
      </dialog>
    </footer>
  );
}
