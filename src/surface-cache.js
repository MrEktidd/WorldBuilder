import {POLITICS_VERSION} from './politics-model.js';

const DB = 'worldbuilder-atlas';
const SURFACES = 'surfaces';
const POLITICS = 'politics';
const KEY = 'terrain-v2';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SURFACES)) db.createObjectStore(SURFACES);
      if (!db.objectStoreNames.contains(POLITICS)) db.createObjectStore(POLITICS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('World cache is blocked by another tab'));
  });
}

export async function readSurface() {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction([SURFACES, POLITICS], 'readonly');
      const terrain = transaction.objectStore(SURFACES).get(KEY);
      const politics = transaction.objectStore(POLITICS).get(KEY);
      transaction.oncomplete = () => {
        const surface = terrain.result;
        if (!surface) return resolve(null);
        const model = politics.result;
        if (model?.version === POLITICS_VERSION) surface.politics = model;
        resolve(surface);
      };
      transaction.onabort = () => reject(transaction.error || Error('Cache read aborted'));
    });
  } finally {
    db.close();
  }
}

export async function writeSurface(surface) {
  const db = await open();
  const {politics, ...terrain} = surface;
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction([SURFACES, POLITICS], 'readwrite');
      transaction.objectStore(SURFACES).put(terrain, KEY);
      const store = transaction.objectStore(POLITICS);
      if (politics) store.put(politics, KEY);
      else store.delete(KEY);
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error || Error('Cache write aborted'));
    });
  } finally {
    db.close();
  }
}
