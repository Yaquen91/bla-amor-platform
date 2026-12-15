export const api =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3001';
export type Category = { id: string; name: string; parentId: string | null };
export type ProductCardData = {
  id: string;
  name: string;
  description: string;
  classificationId: string | null;
  cents: number;
  baseCents: number;
  available: boolean;
  popular: boolean;
};
export type Catalog = {
  categories: Category[];
  products: ProductCardData[];
  total: number;
  page: number;
  pageSize: number;
};
const currency = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
});
export const money = (cents: number) => currency.format(cents / 100);
export const cover = (id: string) =>
  api + '/catalog/products/' + encodeURIComponent(id) + '/cover';
export async function getCatalog(
  query = new URLSearchParams(),
  signal?: AbortSignal,
) {
  const url = new URL('/catalog/products', api);
  url.search = query.toString();
  const response = await fetch(url, { cache: 'no-store', signal });
  if (!response.ok) throw new Error('No se pudo cargar el catálogo.');
  return response.json() as Promise<Catalog>;
}
