/** On-device IndexedDB store for optional level-locked visual progress photos. Photos never sync or leave the phone. */
const DB_NAME = 'plateline-mirror';
const STORE = 'photos';

export interface MirrorPhotoRecord {
  id: string;
  blob: Blob;
  createdAt: string;
  facing?: 1 | -1;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMirrorPhoto(blob: Blob, facing?: 1 | -1): Promise<string> {
  const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ id, blob, createdAt: new Date().toISOString(), facing } satisfies MirrorPhotoRecord);
    tx.oncomplete = () => { db.close(); resolve(id); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function getMirrorPhotoBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => {
        db.close();
        const rec = req.result as MirrorPhotoRecord | undefined;
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => { db.close(); resolve(null); };
    });
  } catch {
    return null;
  }
}

export async function deleteMirrorPhoto(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  } catch { /* ignore */ }
}

export function canvasToMirrorBlob(canvas: HTMLCanvasElement, quality = 0.84): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode mirror snapshot'))),
      'image/jpeg',
      quality,
    );
  });
}

/** Delete the whole photo store (every saved snapshot). Used by "Delete saved photos". */
export async function deleteAllMirrorPhotos(): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch { resolve(); }
  });
}
