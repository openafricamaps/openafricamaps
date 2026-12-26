import { tr } from './i18n';

/** Two boxes kept by the browser: downloaded maps, and the files to draw them. */
type Box = 'packs' | 'assets';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('openafricamaps', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('packs');
      request.result.createObjectStore('assets');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error(tr('Storage is not available.', 'Stockage indisponible.')));
    };
  });
  return opening;
}

async function run<T>(box: Box, mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(box, mode);
    const request = act(transaction.objectStore(box));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error(tr('The browser has no space left.', 'Le navigateur n\'a plus assez de place.')));
  });
}

export const read = <T>(box: Box, key: string) =>
  run<T | undefined>(box, 'readonly', (store) => store.get(key) as IDBRequest<T | undefined>);
export const readAll = <T>(box: Box) => run<T[]>(box, 'readonly', (store) => store.getAll() as IDBRequest<T[]>);
export const write = (box: Box, key: string, value: unknown) =>
  run(box, 'readwrite', (store) => store.put(value, key));
export const erase = (box: Box, key: string) => run(box, 'readwrite', (store) => store.delete(key));
