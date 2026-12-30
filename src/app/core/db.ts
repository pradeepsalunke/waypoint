import type { Command, Issue, SavedView } from './model';

const NAME = 'waypoint';
const VERSION = 1;

export interface Snapshot {
  issues: Issue[];
  history: Command[];
  views: SavedView[];
  seeded: boolean;
}
export interface Write {
  put?: Issue[];
  remove?: string[];
  clear?: boolean;
  history?: Command[];
  views?: SavedView[];
}

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = (e) => {
      // Each version adds its own step, so old data moves forward in place.
      if (e.oldVersion < 1) {
        req.result.createObjectStore('issues', { keyPath: 'id' });
        req.result.createObjectStore('kv');
      }
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        opening = null;
      };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    opening = null;
    throw e;
  }));
}

const result = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export async function readAll(): Promise<Snapshot> {
  const tx = (await open()).transaction(['issues', 'kv']);
  const kv = tx.objectStore('kv');
  const [issues, history, views, seeded] = await Promise.all([
    result<Issue[]>(tx.objectStore('issues').getAll()),
    result<Command[] | undefined>(kv.get('history')),
    result<SavedView[] | undefined>(kv.get('views')),
    result<boolean | undefined>(kv.get('seeded')),
  ]);
  return { issues, history: history ?? [], views: views ?? [], seeded: !!seeded };
}

/** One transaction: everything in the change is saved, or nothing is. */
export async function write(w: Write): Promise<void> {
  const tx = (await open()).transaction(['issues', 'kv'], 'readwrite');
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Save failed'));
  });
  const issues = tx.objectStore('issues');
  const kv = tx.objectStore('kv');
  if (w.clear) issues.clear();
  w.put?.forEach((i) => issues.put(i));
  w.remove?.forEach((id) => issues.delete(id));
  if (w.history) kv.put(w.history, 'history');
  if (w.views) kv.put(w.views, 'views');
  kv.put(true, 'seeded');
  return done;
}
