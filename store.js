/* Where data lives: settings and time records in localStorage, photos in IndexedDB.
   Everything stays on this device. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core;
  const KEY = 'bundy:v1', BAD = 'bundy:v1:unreadable';

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return { state: C.defaultState(), problem: 'This browser is blocking storage, so nothing can be saved. Turn off private browsing and reload.' }; }
    if (!raw) return { state: C.defaultState(), problem: '' };
    try { return { state: C.normalizeState(JSON.parse(raw)), problem: '' }; } catch (e) {
      // keep the unreadable copy so it can still be rescued
      try { localStorage.setItem(BAD, raw); } catch (x) { /* storage is full */ }
      return { state: C.defaultState(), problem: 'Your saved data could not be read. A copy was set aside. Restore your latest backup.' };
    }
  }
  function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } }
  function erase() { try { localStorage.removeItem(KEY); localStorage.removeItem(BAD); } catch (e) { /* nothing to erase */ } }

  /* ---------- photos ---------- */
  let dbPromise = null;
  function db() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('Photos are not supported in this browser.'));
      const open = indexedDB.open('bundy', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('photos');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    return dbPromise;
  }
  async function run(mode, work) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction('photos', mode), req = work(tx.objectStore('photos'));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('The photo could not be saved.'));
    });
  }
  const newId = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const photos = {
    newId,
    put: (id, blob) => run('readwrite', (s) => s.put(blob, id)),
    async add(blob) { const id = newId(); await photos.put(id, blob); return id; },
    get: (id) => run('readonly', (s) => s.get(id)),
    remove: (ids) => run('readwrite', (s) => { ids.forEach((id) => s.delete(id)); }),
    ids: () => run('readonly', (s) => s.getAllKeys()),
    clear: () => run('readwrite', (s) => s.clear()),
    /* delete pictures that no day points to any more */
    async tidy(state) {
      const used = new Set(Object.values(state.days).flatMap((d) => d.photos));
      const orphans = (await photos.ids()).filter((id) => !used.has(id));
      if (orphans.length) await photos.remove(orphans);
    }
  };

  /* shrink a camera photo before keeping it */
  async function shrink(file, max = 1280) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('That file is not a picture this browser can open.')); i.src = url; });
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be processed.'))), 'image/jpeg', 0.8));
    } finally { URL.revokeObjectURL(url); }
  }

  /* ask the browser not to clear our data when space runs low */
  async function keep() { try { if (navigator.storage && navigator.storage.persist) return (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch (e) { /* not available */ } return false; }

  B.store = { KEY, load, save, erase, photos, shrink, keep };
})();
