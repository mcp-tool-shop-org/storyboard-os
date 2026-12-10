// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — idb.ts ──────────────────────────────────────────
//
// Minimal, zero-dependency Promise wrapper over browser IndexedDB.
// Opens and closes cleanly per operation so multi-tab upgrades and test
// teardowns never deadlock on open connections.
// ─────────────────────────────────────────────────────────────────────────────

import type { StoreMeta } from './types';

const DB_VERSION = 1;
const STORE_NAME = 'store';
const ENVELOPE_KEY = 'envelope';
const META_KEY = 'meta';

function openDb(factory: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(dbName, DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked by another tab'));
  });
}

async function withStore<T>(
  factory: IDBFactory,
  dbName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb(factory, dbName);
  try {
    return await new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE_NAME, mode);
      } catch (err) {
        reject(err);
        return;
      }

      const objectStore = tx.objectStore(STORE_NAME);
      let req: IDBRequest<T>;
      try {
        req = fn(objectStore);
      } catch (err) {
        reject(err);
        return;
      }

      let value: T;
      let hasResult = false;

      req.onsuccess = () => {
        value = req.result;
        hasResult = true;
      };
      req.onerror = () => {
        reject(req.error ?? new Error('IndexedDB request failed'));
      };
      tx.oncomplete = () => {
        resolve(hasResult ? value : (undefined as unknown as T));
      };
      tx.onerror = () => {
        reject(tx.error ?? req.error ?? new Error('IndexedDB transaction failed'));
      };
      tx.onabort = () => {
        reject(tx.error ?? req.error ?? new Error('IndexedDB transaction aborted'));
      };
    });
  } finally {
    db.close();
  }
}

export function idbReadEnvelope(factory: IDBFactory, dbName: string): Promise<unknown> {
  return withStore(factory, dbName, 'readonly', (store) => store.get(ENVELOPE_KEY));
}

export function idbWriteEnvelope(
  factory: IDBFactory,
  dbName: string,
  envelope: unknown,
): Promise<void> {
  return withStore(factory, dbName, 'readwrite', (store) => store.put(envelope, ENVELOPE_KEY)).then(
    () => undefined,
  );
}

export function idbReadMeta(factory: IDBFactory, dbName: string): Promise<StoreMeta | undefined> {
  return withStore(factory, dbName, 'readonly', (store) => store.get(META_KEY)).then((val) =>
    val && typeof val === 'object' ? (val as StoreMeta) : undefined,
  );
}

export function idbWriteMeta(
  factory: IDBFactory,
  dbName: string,
  meta: StoreMeta,
): Promise<void> {
  return withStore(factory, dbName, 'readwrite', (store) => store.put(meta, META_KEY)).then(
    () => undefined,
  );
}

export function idbDeleteDatabase(factory: IDBFactory, dbName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = factory.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB delete blocked'));
  });
}
