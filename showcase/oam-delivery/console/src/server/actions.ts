'use server';

import type { Order, OwnShop, Product, Tariff } from '@contract';
import { refresh } from 'next/cache';
import { api, ApiError } from './api';

export type Outcome<T = null> = { ok: true; value: T } | { ok: false; message: string; field?: string };

/** L'API vérifie les droits et les valeurs. Ici, on rapporte sa réponse. */
async function attempt<T>(run: () => Promise<T>, reload = true): Promise<Outcome<T>> {
  try {
    const value = await run();
    if (reload) refresh();
    return { ok: true, value: value ?? (null as T) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message, field: error.field };
    throw error;
  }
}

const id = (value: string) => encodeURIComponent(value);

/* Le commerce */

/** Le comptoir garde ses commandes lui-même : pas besoin de recharger la page. */
export async function acceptOrder(order: string, prepMinutes: number): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/merchant/orders/${id(order)}/accept`, { prepMinutes }), false);
}
export async function refuseOrder(order: string, reason: string): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/merchant/orders/${id(order)}/refuse`, { reason }), false);
}
export async function readyOrder(order: string): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/merchant/orders/${id(order)}/ready`), false);
}
export async function searchAgain(order: string): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/merchant/orders/${id(order)}/search`), false);
}
export async function liveOrders(): Promise<Outcome<Order[]>> {
  return attempt(() => api<Order[]>('GET', '/merchant/orders/live'), false);
}
export async function settleOrder(order: string): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/merchant/orders/${id(order)}/settle`));
}

export async function pauseShop(paused: boolean): Promise<Outcome<OwnShop>> {
  return attempt(() => api<OwnShop>('PUT', '/merchant/shop/paused', { paused }));
}
export async function saveShop(shop: ShopInput): Promise<Outcome<OwnShop>> {
  return attempt(() => api<OwnShop>('PUT', '/merchant/shop', shop));
}
export type ShopInput = Pick<
  OwnShop,
  'name' | 'kind' | 'motif' | 'description' | 'phone' | 'hours' | 'prepMinutes' | 'zoneMinutes'
> & { spot: { latitude: number; longitude: number; name: string | null; note: null } };

export type ProductInput = Omit<Product, 'id' | 'photo'>;
export async function saveProduct(product: string | null, input: ProductInput): Promise<Outcome<Product>> {
  return attempt(() =>
    product
      ? api<Product>('PUT', `/merchant/products/${id(product)}`, input)
      : api<Product>('POST', '/merchant/products', input),
  );
}
export async function setAvailable(product: string, available: boolean): Promise<Outcome<Product>> {
  return attempt(() => api<Product>('PATCH', `/merchant/products/${id(product)}/available`, { available }));
}
export async function removeProduct(product: string): Promise<Outcome> {
  return attempt(() => api<null>('DELETE', `/merchant/products/${id(product)}`));
}
export async function setPhoto(product: string, form: FormData): Promise<Outcome<Product>> {
  const photo = form.get('photo');
  if (!(photo instanceof File) || photo.size === 0) return { ok: false, message: 'Choisissez une photo.' };
  return attempt(() => api<Product>('PUT', `/merchant/products/${id(product)}/photo`, photo));
}
export async function removePhoto(product: string): Promise<Outcome<Product>> {
  return attempt(() => api<Product>('DELETE', `/merchant/products/${id(product)}/photo`));
}

/* L'administration */

export async function review(
  kind: 'shops' | 'couriers',
  target: string,
  decision: 'approved' | 'refused',
  note: string | null,
): Promise<Outcome> {
  return attempt(() => api<null>('POST', `/admin/${kind}/${id(target)}/review`, { review: decision, note }));
}
export async function suspendUser(user: string, suspended: boolean, reason: string | null): Promise<Outcome> {
  return attempt(() => api<null>('POST', `/admin/users/${id(user)}/suspended`, { suspended, reason }));
}
export async function endOrder(order: string, how: 'cancel' | 'close', reason: string): Promise<Outcome<Order>> {
  return attempt(() => api<Order>('POST', `/admin/orders/${id(order)}/${how}`, { reason }));
}
export async function saveTariff(tariff: Tariff): Promise<Outcome<Tariff>> {
  return attempt(() => api<Tariff>('PUT', '/admin/tariffs', tariff));
}
