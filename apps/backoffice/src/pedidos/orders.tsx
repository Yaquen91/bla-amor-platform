import {
  adminPath,
  adminSection,
  followAdminLink,
} from '../administracion/admin-routes';
import { WebOrders } from './web-orders';
import { ReportSections } from '../reportes/report-sections';
import { ReceiptSettings } from '../configuracion/receipt-settings';
import { SalesSummary } from '../ventas/sales-summary';
import { CatalogPage } from '../catalogo/catalog';
import { DeliveryFollowUp } from '../ventas/delivery-follow-up';
import { SiteSettings, initialSettings } from '../configuracion/site-settings';
import {
  ShippingMethods,
  initialShippingMethods,
} from '../configuracion/shipping-methods';
import { Customers, Staff } from '../usuarios/users';
import { useEffect, useState } from 'react';
import '../compartido/orders.css';
const navigationGroups = [
  {
    title: 'Productos',
    links: [
      { id: 'productos', label: 'Todos los productos' },
      { id: 'nuevo-producto', label: 'Nuevo producto' },
    ],
  },
  {
    title: 'Catálogo',
    links: [
      { id: 'categorias', label: 'Categorías' },
      { id: 'talles', label: 'Todos los talles' },
      { id: 'estampados', label: 'Todos los estampados' },
      { id: 'colores', label: 'Todos los colores' },
    ],
  },
  {
    title: 'Usuarios',
    links: [
      { id: 'clientes', label: 'Todos los clientes' },
      { id: 'administradores', label: 'Todos los administradores' },
    ],
  },
];

function sectionFromLocation() {
  const id = adminSection(window.location);
  if (/^editar-producto\/[a-zA-Z0-9-]+$/.test(id))
    return 'Editar producto/' + id.split('/')[1];
  if (id === 'reportes') return 'Reportes';
  if (id === 'resumen-pos-tiktok') return 'Resumen POS & TikTok';
  if (id === 'seguimiento-de-cobros') return 'Seguimiento de cobros';
  if (id === 'comandera') return 'Comandera';
  if (id === 'configuraciones') return 'Configuraciones';
  if (id === 'metodos-de-envio') return 'Métodos de envío';
  return (
    navigationGroups
      .flatMap(({ links }) => links)
      .find((link) => link.id === id)?.label ?? 'Pedidos'
  );
}

export function Orders({
  busy,
  signOut,
  canAuthorizeDelivery,
}: {
  actor: string;
  canAuthorizeDelivery: boolean;
  busy: boolean;
  signOut: () => Promise<void>;
}) {
  const [section, setSection] = useState(sectionFromLocation);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => !window.matchMedia('(max-width: 650px)').matches,
  );
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () =>
      Object.fromEntries(
        navigationGroups.map(({ title, links }) => [
          title,
          links.some(({ label }) => label === section),
        ]),
      ),
  );
  const [authorization, setAuthorization] = useState<{
    actor: string;
    at: string;
    reason: string;
  } | null>(null);
  const [settings, setSettings] = useState(initialSettings);
  const [shippingMethods, setShippingMethods] = useState(
    initialShippingMethods,
  );

  useEffect(() => {
    function syncSection() {
      const next = sectionFromLocation();
      setSection(next);
      const group = navigationGroups.find(({ links }) =>
        links.some(({ label }) => label === next),
      );
      if (group)
        setExpandedGroups((current) => ({ ...current, [group.title]: true }));
    }
    window.addEventListener('popstate', syncSection);
    return () => window.removeEventListener('popstate', syncSection);
  }, []);
  return (
    <div
      className="orders-shell orders-with-sidebar"
      onClick={followAdminLink}
      data-sidebar-open={sidebarOpen}
    >
      {!sidebarOpen && (
        <span className="orders-sidebar-rail" aria-hidden="true" />
      )}
      <button
        type="button"
        className="orders-sidebar-toggle"
        aria-expanded={sidebarOpen}
        aria-controls="orders-sidebar"
        aria-label={sidebarOpen ? 'Ocultar menú' : 'Mostrar menú'}
        title={sidebarOpen ? 'Ocultar menú' : 'Mostrar menú'}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <aside
        className="orders-sidebar"
        id="orders-sidebar"
        inert={!sidebarOpen}
      >
        <strong>
          -Bla <span>+</span>Amor
        </strong>
        <nav aria-label="Backoffice">
          <a
            href={adminPath('pedidos')}
            aria-current={section === 'Pedidos' ? 'page' : undefined}
          >
            Pedidos
          </a>
          <a
            href={adminPath('reportes')}
            aria-current={section === 'Reportes' ? 'page' : undefined}
          >
            Reportes
          </a>
          <a
            href={adminPath('resumen-pos-tiktok')}
            aria-current={
              section === 'Resumen POS & TikTok' ? 'page' : undefined
            }
          >
            Resumen POS &amp; TikTok
          </a>
          <a
            href={adminPath('seguimiento-de-cobros')}
            aria-current={
              section === 'Seguimiento de cobros' ? 'page' : undefined
            }
          >
            Seguimiento de cobros
          </a>
          {navigationGroups.map(({ title, links }, index) => {
            const expanded = expandedGroups[title] === true;
            const panelId = 'orders-nav-group-' + index;
            return (
              <div
                key={title}
                className="orders-nav-group"
                data-expanded={expanded}
              >
                <button
                  type="button"
                  className="orders-nav-trigger"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() =>
                    setExpandedGroups((current) => ({
                      ...current,
                      [title]: !expanded,
                    }))
                  }
                >
                  {title}
                  <span className="nav-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
                <div
                  id={panelId}
                  className="orders-nav-panel"
                  inert={!expanded}
                >
                  <div className="orders-nav-links">
                    {links.map(({ label, id }) => (
                      <a
                        key={id}
                        href={adminPath(id)}
                        aria-current={section === label ? 'page' : undefined}
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
          <a
            href={adminPath('metodos-de-envio')}
            aria-current={section === 'Métodos de envío' ? 'page' : undefined}
          >
            Métodos de envío
          </a>
          <a
            href={adminPath('comandera')}
            aria-current={section === 'Comandera' ? 'page' : undefined}
          >
            Comandera
          </a>
          <a
            href={adminPath('configuraciones')}
            aria-current={section === 'Configuraciones' ? 'page' : undefined}
          >
            Configuraciones
          </a>
        </nav>
      </aside>
      <section className="orders-content">
        <header className="orders-header">
          <div>
            <h1>
              {section.startsWith('Editar producto/')
                ? 'Editar producto'
                : section}
            </h1>
            <p>Administración</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </header>
        {section === 'Pedidos' ? (
          <WebOrders />
        ) : section === 'Reportes' ? (
          <ReportSections />
        ) : section === 'Resumen POS & TikTok' ? (
          <SalesSummary />
        ) : section === 'Seguimiento de cobros' ? (
          <DeliveryFollowUp
            authorized={canAuthorizeDelivery}
            authorization={authorization}
            onAuthorize={setAuthorization}
          />
        ) : section === 'Comandera' ? (
          <ReceiptSettings />
        ) : section === 'Configuraciones' ? (
          <div className="backoffice-stack">
            <SiteSettings value={settings} onChange={setSettings} />
            <CatalogPage key={section} section={section} />
          </div>
        ) : section === 'Métodos de envío' ? (
          <ShippingMethods
            methods={shippingMethods}
            onChange={setShippingMethods}
          />
        ) : section === 'Todos los clientes' ? (
          <Customers />
        ) : section === 'Todos los administradores' ? (
          <Staff />
        ) : (
          <CatalogPage key={section} section={section} />
        )}
      </section>
    </div>
  );
}
