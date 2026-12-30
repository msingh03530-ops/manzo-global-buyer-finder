// IndexedDB vault: explicit saved leads + app settings + API keys.
// Nothing is written here automatically — leads are stored only when the
// user clicks Save; settings/keys are stored when the user saves them.

const DB_NAME = 'manzo-global-vault';
const DB_VERSION = 1;
const LEADS_STORE = 'leads';
const KV_STORE = 'kv';

export interface VaultLead {
  id: string;
  company_id: string;
  status: string;
  notes: string;
  created_at: string;
  company: unknown;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEADS_STORE)) {
        db.createObjectStore(LEADS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(KV_STORE)) {
        db.createObjectStore(KV_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open the local vault'));
  });
  return dbPromise;
}

function wrap<T>(request: IDBRequest<T>, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(message));
  });
}

export async function getAllLeads(): Promise<VaultLead[]> {
  const db = await openDB();
  return wrap(db.transaction(LEADS_STORE, 'readonly').objectStore(LEADS_STORE).getAll(), 'Could not read saved leads');
}

export async function putLead(lead: VaultLead): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(LEADS_STORE, 'readwrite').objectStore(LEADS_STORE).put(lead), 'Could not save this lead');
}

export async function deleteLead(id: string): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(LEADS_STORE, 'readwrite').objectStore(LEADS_STORE).delete(id), 'Could not remove this lead');
}

export async function getKV<T>(key: string): Promise<T | null> {
  const db = await openDB();
  const result = await wrap(db.transaction(KV_STORE, 'readonly').objectStore(KV_STORE).get(key), 'Could not read settings');
  return (result?.value ?? null) as T | null;
}

export async function setKV(key: string, value: unknown): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(KV_STORE, 'readwrite').objectStore(KV_STORE).put({ key, value }), 'Could not save settings');
}
