'use strict';
/* Minimal IndexedDB wrapper used for autosaving the session in the browser,
   so a reload or crash does not lose recorded samples. */
const Store = (() => {
  let dbPromise = null;

  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('shorthand-recorder', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('kv');
          db.createObjectStore('samples', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function run(storeName, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = fn(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  return {
    getKV: (key) => run('kv', 'readonly', (s) => s.get(key)),
    setKV: (key, value) => run('kv', 'readwrite', (s) => s.put(value, key)),
    getAllSamples: () => run('samples', 'readonly', (s) => s.getAll()),
    putSample: (sample) => run('samples', 'readwrite', (s) => s.put(sample)),
    deleteSample: (id) => run('samples', 'readwrite', (s) => s.delete(id)),
    clearSamples: () => run('samples', 'readwrite', (s) => s.clear()),
  };
})();
