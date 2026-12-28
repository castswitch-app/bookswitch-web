// Offline downloads: audio blobs in IndexedDB so downloaded books play
// with no Wi-Fi. Pure helpers are Node-testable; the IndexedDB wrapper
// only runs in the browser. Premiumize stream links are cross-origin:
// if the browser blocks reading them (CORS), downloads fail with a
// clear message and streaming still works as before.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchOffline = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const keyFor = (bookId, trackId) => String(bookId) + '|' + String(trackId);

  function planDownload(book, existingKeys) {
    const have = existingKeys instanceof Set ? existingKeys
      : new Set(existingKeys || []);
    const tracks = (book && book.tracks) || [];
    const todo = [], done = [];
    tracks.forEach((t, i) => {
      const item = { index: i, track: t, key: keyFor(book.id, t.id) };
      (have.has(item.key) ? done : todo).push(item);
    });
    return { todo, done, total: tracks.length,
      complete: tracks.length > 0 && todo.length === 0 };
  }

  // records: [{key, bookId, trackId, bytes}] meta (no blobs)
  function stateFor(book, records) {
    const tracks = (book && book.tracks) || [];
    const keys = new Set((records || [])
      .filter(r => r && r.bookId === book.id).map(r => r.key));
    const plan = planDownload(book, keys);
    const bytes = (records || [])
      .filter(r => r && r.bookId === book.id)
      .reduce((s, r) => s + (Number(r.bytes) || 0), 0);
    return { downloaded: plan.done.length, total: plan.total,
      complete: plan.complete, partial: plan.done.length > 0 && !plan.complete,
      bytes };
  }

  function indexByBook(records) {
    const out = {};
    for (const r of records || []) {
      if (!r || !r.bookId) continue;
      if (!out[r.bookId]) out[r.bookId] = [];
      out[r.bookId].push(r);
    }
    return out;
  }

  function isQuotaError(e) {
    return !!e && (e.name === 'QuotaExceededError' ||
      /quota|storage.*full|not enough space/i.test(e.message || ''));
  }
  function friendlyDownloadError(e) {
    const m = (e && e.message) || String(e || '');
    if (isQuotaError(e))
      return 'This Chromebook is out of storage space for downloads. ' +
        'Remove a downloaded book and try again.';
    if (/failed to fetch|networkerror|load failed|cors/i.test(m))
      return 'Premiumize blocked the browser from downloading this file ' +
        '(CORS/network), so it cannot be saved for offline. ' +
        'It will still stream normally when online.';
    if (/^HTTP 4/.test(m))
      return 'Premiumize would not hand over this file (' + m + '). ' +
        'Try Rescan, then download again.';
    return m || 'Download failed.';
  }

  // ---- IndexedDB wrapper (browser only) ----
  const DB = 'bookswitch-offline', VER = 1;
  let dbPromise = null;
  function openDb() {
    if (typeof indexedDB === 'undefined')
      return Promise.reject(new Error('Offline storage is not available in this browser.'));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta'))
          db.createObjectStore('meta', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('blobs'))
          db.createObjectStore('blobs', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open offline storage.'));
    });
    return dbPromise;
  }
  function tx(storeNames, mode, fn) {
    return openDb().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(storeNames, mode);
      let result;
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error || new Error('Offline storage error.'));
      t.onabort = () => reject(t.error || new Error('Offline storage error.'));
      try { result = fn(t); } catch (e) { reject(e); }
    }));
  }
  const reqVal = r => new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  async function listMeta() {
    const db = await openDb();
    return reqVal(db.transaction('meta').objectStore('meta').getAll());
  }
  async function putTrack(book, track, blob) {
    const key = keyFor(book.id, track.id);
    const meta = { key, bookId: book.id, trackId: track.id,
      title: book.title || '', bytes: blob.size || 0,
      type: blob.type || '', at: Date.now() };
    await tx(['meta', 'blobs'], 'readwrite', t => {
      t.objectStore('meta').put(meta);
      t.objectStore('blobs').put({ key, blob });
    });
    return meta;
  }
  async function getBlob(bookId, trackId) {
    const db = await openDb();
    const row = await reqVal(db.transaction('blobs')
      .objectStore('blobs').get(keyFor(bookId, trackId)));
    return row && row.blob ? row.blob : null;
  }
  async function removeBook(bookId, records) {
    const mine = (records || await listMeta()).filter(r => r.bookId === bookId);
    await tx(['meta', 'blobs'], 'readwrite', t => {
      for (const r of mine) {
        t.objectStore('meta').delete(r.key);
        t.objectStore('blobs').delete(r.key);
      }
    });
    return mine.length;
  }

  return { keyFor, planDownload, stateFor, indexByBook, isQuotaError,
    friendlyDownloadError, listMeta, putTrack, getBlob, removeBook };
});
