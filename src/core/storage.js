export const DB_NAME = "xurma_sale_db";
export const DB_VERSION = 2;
export const COLLECTIONS = ["products", "sales", "customers", "installments", "debts", "purchases", "expenses", "logs"];
export const MUTATION_STORE = "mutation_outbox";
const LEGACY_PREFIXES = ["xurma_", "xurma-sale", "xurma_sale"];
const UI_KEYS = new Set(["lang", "theme", "activeStoreId"]);
const openDb = () => new Promise((resolve, reject) => {
  if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onerror = () => reject(request.error);
  request.onupgradeneeded = () => {
    const db = request.result;
    COLLECTIONS.forEach((name) => {
      if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
    });
    if (!db.objectStoreNames.contains(MUTATION_STORE)) {
      const mutationStore = db.createObjectStore(MUTATION_STORE, { keyPath: "idempotencyKey" });
      mutationStore.createIndex("sequence", "sequence", { unique: false });
    }
  };
  request.onsuccess = () => resolve(request.result);
});
export async function getAll(collection) { const db = await openDb(); return new Promise((resolve, reject) => { const request = db.transaction(collection, "readonly").objectStore(collection).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
export async function put(collection, value) { const db = await openDb(); return new Promise((resolve, reject) => { const request = db.transaction(collection, "readwrite").objectStore(collection).put(value); request.onsuccess = () => resolve(value); request.onerror = () => reject(request.error); }); }
export async function remove(collection, id) { const db = await openDb(); return new Promise((resolve, reject) => { const request = db.transaction(collection, "readwrite").objectStore(collection).delete(id); request.onsuccess = resolve; request.onerror = () => reject(request.error); }); }
export async function enqueueMutation({ idempotencyKey, ownerId, operation, payload, createdAt = new Date().toISOString() }) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(MUTATION_STORE, "readwrite");
    const store = transaction.objectStore(MUTATION_STORE);
    const request = store.get(idempotencyKey);
    request.onsuccess = () => {
      if (request.result) {
        resolve(request.result);
        return;
      }
      const countRequest = store.count();
      countRequest.onsuccess = () => {
        store.put({
          idempotencyKey,
          ownerId,
          operation,
          payload,
          createdAt,
          sequence: countRequest.result,
          retryCount: 0
        });
      };
    };
    transaction.oncomplete = () => resolve({ idempotencyKey });
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
export async function getMutationOutbox(ownerId = null) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(MUTATION_STORE, "readonly").objectStore(MUTATION_STORE).index("sequence").getAll();
    request.onsuccess = () => resolve((request.result || []).filter((item) => !ownerId || item.ownerId === ownerId));
    request.onerror = () => reject(request.error);
  });
}
export async function ackMutation(idempotencyKey) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(MUTATION_STORE, "readwrite");
    transaction.objectStore(MUTATION_STORE).delete(idempotencyKey);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}
export function setUiFlag(key, value) { if (!UI_KEYS.has(key)) throw new Error(`Only UI flags may use localStorage: ${key}`); localStorage.setItem(key, String(value)); }
export const getUiFlag = (key, fallback = null) => UI_KEYS.has(key) ? (localStorage.getItem(key) ?? fallback) : fallback;
export function migrateLegacyStorage(storage = globalThis.localStorage) { if (!storage) return { removed: 0, kept: [] }; const removed = []; for (let i = storage.length - 1; i >= 0; i -= 1) { const key = storage.key(i); if (key && LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix)) && !UI_KEYS.has(key)) { storage.removeItem(key); removed.push(key); } } return { removed: removed.length, kept: Array.from({ length: storage.length }, (_, i) => storage.key(i)) }; }
