/**
 * Small IndexedDB key/value store used by the offline layer.
 *
 * Two object stores:
 *   - "cache":  the last server answer for each GET request (works without network)
 *   - "outbox": the changes made without network, waiting to be sent
 *
 * IndexedDB survives app restarts in the Android/iOS WebView and in the browser,
 * and has no practical size limit for our data (unlike localStorage / Preferences).
 * If IndexedDB cannot be opened (private browsing, old WebView), it falls back to
 * memory so that the app still works, just without persistence.
 */

const DB_NAME = 'stayplus-offline';
const DB_VERSION = 1;

export type StoreName = 'cache' | 'outbox';

export class OfflineStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private memory: Record<StoreName, Map<string, unknown>> = {
    cache: new Map(),
    outbox: new Map()
  };

  private open(): Promise<IDBDatabase | null> {
    if (this.dbPromise) {
      return this.dbPromise;
    }
    this.dbPromise = new Promise(resolve => {
      try {
        if (typeof indexedDB === 'undefined') {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('cache')) {
            db.createObjectStore('cache');
          }
          if (!db.objectStoreNames.contains('outbox')) {
            db.createObjectStore('outbox');
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          console.warn('[OfflineStore] IndexedDB unavailable, using memory only:', req.error);
          resolve(null);
        };
        req.onblocked = () => resolve(null);
      } catch (err) {
        console.warn('[OfflineStore] IndexedDB unavailable, using memory only:', err);
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private async run<T>(
    store: StoreName,
    mode: IDBTransactionMode,
    action: (s: IDBObjectStore) => IDBRequest
  ): Promise<T> {
    const db = await this.open();
    if (!db) {
      throw new Error('no-idb');
    }
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    try {
      return await this.run<T | undefined>(store, 'readonly', s => s.get(key));
    } catch {
      return this.memory[store].get(key) as T | undefined;
    }
  }

  async set(store: StoreName, key: string, value: unknown): Promise<void> {
    try {
      await this.run(store, 'readwrite', s => s.put(value, key));
    } catch {
      this.memory[store].set(key, value);
    }
  }

  async delete(store: StoreName, key: string): Promise<void> {
    try {
      await this.run(store, 'readwrite', s => s.delete(key));
    } catch {
      this.memory[store].delete(key);
    }
  }

  async all<T>(store: StoreName): Promise<T[]> {
    try {
      return await this.run<T[]>(store, 'readonly', s => s.getAll());
    } catch {
      return Array.from(this.memory[store].values()) as T[];
    }
  }

  async clear(store: StoreName): Promise<void> {
    try {
      await this.run(store, 'readwrite', s => s.clear());
    } catch {
      this.memory[store].clear();
    }
  }
}
