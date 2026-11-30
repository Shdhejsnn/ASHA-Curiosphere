"use client";

// A tiny key-value store on top of IndexedDB (the browser's on-device
// database), used for the offline copy of the village and the outbox.

const DB_NAME = "asha-awaaz";
const STORE = "kv";
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    return (await tx<T | undefined>("readonly", (s) => s.get(key) as IDBRequest<T | undefined>)) ?? undefined;
  } catch {
    return undefined; // storage blocked (private mode): behave as empty
  }
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    await tx("readwrite", (s) => s.put(value, key));
  } catch {
    // storage blocked: offline copy simply isn't kept
  }
}

/** Read-modify-write. Not atomic across tabs; fine for one ASHA on one phone. */
export async function kvUpdate<T>(key: string, fn: (old: T | undefined) => T): Promise<T> {
  const next = fn(await kvGet<T>(key));
  await kvSet(key, next);
  return next;
}
