// Continue Listening progress logic — pure, testable, no DOM.
// Progress lives in a version-independent localStorage key
// (PROGRESS_KEY) keyed by a stable author::title slug, so app updates
// (?v= bumps) and rescans that regenerate Premiumize ids can never
// wipe it. Record fields (spec + legacy aliases kept in sync):
// {chapterIndex, chapterTitle, currentTime, duration, updatedAt,
//  currentTimeSeconds, durationSeconds, lastPlayedTimestamp, frac,
//  track, pos, at}
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchPlayback = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };
  const PROGRESS_KEY = 'bookswitch_listening_progress_v1';
  // "J.K. Rowling" -> "jk_rowling"; "Philosopher's Stone" ->
  // "philosophers_stone". Accents folded, & -> and.
  function slugPart(v) {
    return String(v || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/['\u2019]/g, '')
      .replace(/\./g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      // Join initials: "j_k_rowling" == "jk_rowling" (J K == J.K.)
      .replace(/(^|_)([a-z])_([a-z])(?=_|$)/g, '$1$2$3')
      .replace(/(^|_)([a-z])_([a-z])(?=_|$)/g, '$1$2$3');
  }
  function stableKey(book) {
    const b = book || {};
    const author = slugPart(b.author) || 'unknown_author';
    const title = slugPart(b.title) || 'untitled';
    return author + '::' + title;
  }

  function normalizeProgress(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const chapterIndex = Math.max(0, Math.floor(num(
      raw.chapterIndex !== undefined ? raw.chapterIndex : raw.track, 0)));
    const currentTimeSeconds = Math.max(0, num(
      raw.currentTimeSeconds !== undefined ? raw.currentTimeSeconds
        : raw.currentTime !== undefined ? raw.currentTime : raw.pos, 0));
    const durationSeconds = Math.max(0, num(
      raw.durationSeconds !== undefined ? raw.durationSeconds : raw.duration, 0));
    const lastPlayedTimestamp = Math.max(0, num(
      raw.lastPlayedTimestamp !== undefined ? raw.lastPlayedTimestamp
        : raw.updatedAt !== undefined ? raw.updatedAt : raw.at, 0));
    const frac = Math.min(1, Math.max(0, num(raw.frac, 0)));
    return { chapterIndex, chapterTitle: String(raw.chapterTitle || ''),
      currentTime: currentTimeSeconds, duration: durationSeconds,
      updatedAt: lastPlayedTimestamp,
      currentTimeSeconds, durationSeconds, lastPlayedTimestamp, frac,
      track: chapterIndex, pos: currentTimeSeconds, at: lastPlayedTimestamp };
  }

  function makeProgress(trackCount, chapterIndex, currentTimeSeconds,
                        durationSeconds, now, chapterTitle) {
    const n = Math.max(1, Math.floor(num(trackCount, 1)));
    const idx = Math.min(n - 1, Math.max(0, Math.floor(num(chapterIndex, 0))));
    const pos = Math.max(0, num(currentTimeSeconds, 0));
    const dur = Math.max(0, num(durationSeconds, 0));
    const within = dur > 0 ? Math.min(1, pos / dur) : 0;
    const frac = Math.min(1, (idx + within) / n);
    const at = num(now, Date.now());
    return { chapterIndex: idx, chapterTitle: String(chapterTitle || ''),
      currentTime: pos, duration: dur, updatedAt: at,
      currentTimeSeconds: pos, durationSeconds: dur,
      lastPlayedTimestamp: at, frac, track: idx, pos, at };
  }

  function progressFrac(raw, trackCount) {
    const p = normalizeProgress(raw);
    if (!p) return 0;
    if (p.frac > 0) return p.frac;
    const n = Math.max(1, Math.floor(num(trackCount, 1)));
    const within = p.durationSeconds > 0
      ? Math.min(1, p.currentTimeSeconds / p.durationSeconds) : 0;
    return Math.min(1, (p.chapterIndex + within) / n);
  }

  // Started = some real progress but not effectively finished.
  function isInProgress(raw, trackCount) {
    const p = normalizeProgress(raw);
    if (!p) return false;
    const frac = progressFrac(p, trackCount);
    if (frac >= 0.99) return false;
    return frac > 0.001 || p.chapterIndex > 0 || p.currentTimeSeconds > 5;
  }

  // Look up by stable slug first, then legacy volatile book id.
  function progressFor(book, progressMap) {
    const map = progressMap || {};
    if (!book) return null;
    const raw = map[stableKey(book)] || (book.id ? map[book.id] : null);
    return raw ? normalizeProgress(raw) : null;
  }
  function newer(a, b) { // newest record wins; ties keep a
    const na = normalizeProgress(a), nb = normalizeProgress(b);
    if (!na) return nb; if (!nb) return na;
    return nb.updatedAt > na.updatedAt ? nb : na;
  }
  // Merge maps without losing anything: per key, newest updatedAt wins.
  function mergeProgress() {
    const out = {};
    for (const map of arguments) {
      for (const k of Object.keys(map || {})) {
        const rec = normalizeProgress(map[k]);
        if (rec) out[k] = out[k] ? newer(out[k], rec) : rec;
      }
    }
    return out;
  }
  // Migrate legacy id-keyed progress (and any existing slug map) into
  // the stable slug map for the books we know. Unmatched legacy entries
  // are kept under their old key rather than dropped.
  function migrateProgress(books, legacyMap, existingMap) {
    const out = mergeProgress(existingMap || {});
    const byId = {};
    for (const b of books || []) if (b && b.id) byId[b.id] = b;
    for (const k of Object.keys(legacyMap || {})) {
      const rec = normalizeProgress(legacyMap[k]);
      if (!rec) continue;
      const book = byId[k];
      const key = book ? stableKey(book) : k;
      out[key] = out[key] ? newer(out[key], rec) : rec;
    }
    return out;
  }
  function recordProgress(progressMap, book, record) {
    const out = Object.assign({}, progressMap || {});
    const rec = normalizeProgress(record);
    if (book && rec) out[stableKey(book)] = rec;
    return out;
  }
  // Persistent-audio decision: navigating back into the book/track that
  // is already loaded must never reload src or pause. Only a different
  // book, a different track, an explicit chapter jump, or no loaded src
  // requires a (re)load.
  function shouldReloadAudio(state) {
    const s = state || {};
    if (!s.loadedSrc) return true;
    if (s.explicitJump) return true;
    if (!s.loadedKey || s.loadedKey !== s.bookKey) return true;
    if (s.loadedTrackId !== s.trackId) return true;
    return false;
  }

  function continueList(books, progressMap, limit) {
    const map = progressMap || {};
    return (books || [])
      .filter(b => b && isInProgress(progressFor(b, map), (b.tracks || []).length))
      .sort((a, b) => (progressFor(b, map).lastPlayedTimestamp || 0) -
                      (progressFor(a, map).lastPlayedTimestamp || 0))
      .slice(0, limit || 10);
  }

  function chapterLabel(book, raw) {
    const p = normalizeProgress(raw) || makeProgress(1, 0, 0, 0, 0);
    const total = Math.max(1, (book && book.tracks || []).length);
    const idx = Math.min(total - 1, p.chapterIndex);
    return 'Chapter ' + (idx + 1) + ' of ' + total;
  }

  // Seconds left: prefer known total duration (metadata durationMin),
  // else estimate remaining chapters at the current chapter's length.
  function secondsLeft(book, raw) {
    const p = normalizeProgress(raw);
    if (!p || !book) return 0;
    const total = Math.max(1, (book.tracks || []).length);
    const idx = Math.min(total - 1, p.chapterIndex);
    if (book.durationMin > 0) {
      const frac = progressFrac(p, total);
      return Math.max(0, book.durationMin * 60 * (1 - frac));
    }
    if (p.durationSeconds > 0) {
      const inChapter = Math.max(0, p.durationSeconds - p.currentTimeSeconds);
      return inChapter + p.durationSeconds * Math.max(0, total - 1 - idx);
    }
    return 0;
  }

  function timeLeftLabel(book, raw) {
    const s = secondsLeft(book, raw);
    if (!s) return '';
    if (s < 90) return '1m left';
    const mins = Math.round(s / 60);
    if (mins < 60) return mins + 'm left';
    const h = Math.floor(mins / 60), m = mins % 60;
    return h + 'h' + (m ? ' ' + m + 'm' : '') + ' left';
  }

  return { PROGRESS_KEY, slugPart, stableKey, normalizeProgress,
    makeProgress, progressFor, mergeProgress, migrateProgress,
    recordProgress, shouldReloadAudio, progressFrac, isInProgress,
    continueList, chapterLabel, secondsLeft, timeLeftLabel };
});
