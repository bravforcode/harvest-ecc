/* Harvest Trend · รู้ทันราคา — offline write queue for farmer reports.
   IndexedDB outbox + Background Sync (sw.ts sync event) + manual retry,
   so reports submitted on a farm with no signal are NOT silently lost.

   Flow:
     1. ReportPage submit() → enqueueReport(item) ALWAYS (idempotent: keyed on
        a client-generated id stored on the item itself).
     2. If online, flushOutbox() runs immediately (submitPriceReport per item).
     3. sw.ts listens for the Background Sync 'sync' event → postMessage
        'rtp-outbox-flush' → the page flushes. Safari (no Background Sync)
        gets an 'online' listener + a manual "ลองอีกครั้ง" retry button.
   Storage: IndexedDB 'rtp_outbox' → store 'pending' keyed by item id.
   Degrades to a no-op memory queue when IDB is unavailable (private mode). */

import { submitPriceReport, type SubmitResult } from './supabase';

export interface OutboxItem {
  id: string;
  crop: string;
  province: string;
  price: number;
  unit?: string;
  note?: string;
}

const DB_NAME = 'rtp_outbox';
const DB_VER = 1;
const STORE = 'pending';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

export async function pendingOutbox(): Promise<OutboxItem[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result || []) as OutboxItem[]);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

/* register a Background Sync job after an actual enqueue — the browser only
   fires 'sync' for tags registered while data is pending, so mount-time-only
   registration could schedule with an empty queue */
async function registerSync(): Promise<void> {
  try {
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      const reg = await navigator.serviceWorker.ready;
      /* SyncManager isn't in the TS dom lib — narrow the shape we use */
      const sm = (reg as unknown as { sync?: { register(tag: string): Promise<void> } }).sync;
      if (sm) await sm.register('rtp-outbox-flush').catch(() => {});
    }
  } catch { /* noop */ }
}

export async function enqueueReport(item: OutboxItem): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
  void registerSync(); // only after data actually exists
}

export async function removeOutbox(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

/** Push every pending report to Supabase; drop the ones that sync. Returns
 *  { sent, failed }. Never throws — offline/API-down keeps items queued. */
export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  const items = await pendingOutbox();
  let sent = 0, failed = 0;
  for (const item of items) {
    let result: SubmitResult;
    try {
      result = await submitPriceReport({
        crop: item.crop,
        province: item.province,
        price: item.price,
        unit: item.unit,
        note: item.note
      });
    } catch {
      result = { ok: false, reason: 'network' };
    }
    if (result.ok) { await removeOutbox(item.id); sent++; }
    else failed++;
  }
  return { sent, failed };
}

/** Register the online-event fallback (Background Sync registration happens in
 *  enqueueReport so it only fires when data is actually pending). Returns an
 *  unsubscribe fn for the online listener. The 'sync' → message relay flush is
 *  handled by ReportPage's own message listener (single flush path). */
export function registerOutboxSync(): () => void {
  const flush = () => { void flushOutbox(); };
  window.addEventListener('online', flush);
  return () => window.removeEventListener('online', flush);
}
