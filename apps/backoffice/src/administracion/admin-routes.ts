import type { MouseEvent } from 'react';

const paths = {
  pedidos: 'pedidos',
  reportes: 'reportes',
  productos: 'productos',
  'nuevo-producto': 'productos/nuevo',
  categorias: 'catalogo/categorias',
  talles: 'catalogo/talles',
  colores: 'catalogo/colores',
  estampados: 'catalogo/estampados',
  clientes: 'usuarios/clientes',
  administradores: 'usuarios/administradores',
  'resumen-pos-tiktok': 'resumen-pos-tiktok',
  'seguimiento-de-cobros': 'seguimiento-de-cobros',
  'metodos-de-envio': 'metodos-de-envio',
  comandera: 'comandera',
  configuraciones: 'configuraciones',
} as const;

const base = '/administracion';
const editHash = /^editar-producto\/([a-zA-Z0-9-]+)$/;
const orderPath = /^pedidos\/\d{1,10}$/;
const editPath = /^productos\/([a-zA-Z0-9-]+)\/editar$/;

export function adminPath(section: string) {
  if (orderPath.test(section)) return base + '/' + section;
  const edit = editHash.exec(section);
  if (edit) return base + '/productos/' + edit[1] + '/editar';
  return (
    base +
    '/' +
    (Object.hasOwn(paths, section)
      ? paths[section as keyof typeof paths]
      : paths.pedidos)
  );
}

export function adminSection({
  pathname,
  hash,
}: Pick<Location, 'pathname' | 'hash'>) {
  const path = pathname.replace(/\/+$/, '');
  const legacy = hash.slice(1);
  if (
    (path === base || path === adminPath('pedidos')) &&
    (Object.hasOwn(paths, legacy) || editHash.test(legacy))
  )
    return legacy;

  const relative = path.startsWith(base + '/')
    ? path.slice(base.length + 1)
    : '';
  if (orderPath.test(relative)) return relative;
  const edit = editPath.exec(relative);
  if (edit) return 'editar-producto/' + edit[1];
  return (
    Object.entries(paths).find(([, value]) => value === relative)?.[0] ??
    'pedidos'
  );
}

export function navigateAdmin(path: string) {
  if (window.location.pathname === path && !window.location.hash) return;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function followAdminLink(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  )
    return;
  const link = event.target.closest<HTMLAnchorElement>('a');
  if (
    !link ||
    link.target ||
    link.hasAttribute('download') ||
    link.origin !== window.location.origin ||
    !link.pathname.startsWith(base + '/')
  )
    return;
  event.preventDefault();
  navigateAdmin(link.pathname);
}
