import { api } from './catalog';

let checkoutId: string | undefined;
const key = 'bla-amor-checkout-id';

export async function checkoutRequest<T>(
  path: string,
  data: object,
): Promise<T> {
  const response = await fetch(api + '/web-checkout/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    keepalive: path === 'progress',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      typeof result.message === 'string'
        ? result.message
        : 'No pudimos completar la operación. Volvé a intentar.',
    );
  return result as T;
}

export function currentCheckout() {
  if (checkoutId) return checkoutId;
  try {
    checkoutId = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, checkoutId);
  } catch {
    checkoutId ??= crypto.randomUUID();
  }
  return checkoutId;
}

export function trackCheckout(stage: number) {
  void checkoutRequest('progress', { id: currentCheckout(), stage }).catch(
    () => {},
  );
}

export function finishCheckout() {
  checkoutId = undefined;
  try {
    localStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}

export type ShippingRates = {
  insuranceMinimumCents: number;
  logisticsCents: number;
};

export async function getShippingRates(
  signal?: AbortSignal,
): Promise<ShippingRates> {
  const response = await fetch(api + '/web-checkout/rates', {
    cache: 'no-store',
    signal,
  });
  if (!response.ok)
    throw new Error('No pudimos cargar el seguro y la logística.');
  return response.json() as Promise<ShippingRates>;
}

export type ReceiptLine = {
  productId?: string;
  product: string;
  variant: string;
  size?: string;
  color?: string;
  pattern?: string;
  quantity: number;
  cents: number;
};

export type OrderResult = {
  number: number;
  subtotalCents: number;
  logisticsCents: number | null;
  delivery: 'pickup' | 'transport' | 'moto';
  payment: 'transfer' | 'seller';
  lines: ReceiptLine[];
};
