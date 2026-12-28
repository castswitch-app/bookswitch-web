// Home screen shelves — pure logic, no DOM.
// Recently Added: first-seen date per stable author::title slug in a
// version-independent localStorage key. The library that already
// exists when this ships (or on first scan) is seeded as older, so
// only books added afterwards show as recently added. A book id ->
// slug alias map carries the date across metadata retitles.
// New to Try: books with no listening progress, series Book 1s and
// standalones first, order rotating daily (stable within a day).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchHome = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SEEN_KEY = 'maggies_library_first_seen_v1';
  const DAY = 864e5;
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };

  function emptySeen() { return { seededAt: 0, dates: {}, ids: {} }; }
  function cleanSeen(raw) {
    const out = emptySeen();
    if (!raw || typeof raw !== 'object') return out;
    out.seededAt = Math.max(0, num(raw.seededAt, 0));
    for (const k of Object.keys(raw.dates || {})) {
      const t = num(raw.dates[k], 0);
      if (t > 0) out.dates[k] = t;
    }
    for (const k of Object.keys(raw.ids || {})) {
      if (typeof raw.ids[k] === 'string' && raw.ids[k]) out.ids[k] = raw.ids[k];
    }
    return out;
  }

  // Record first-seen dates for `books`. keyFn(book) -> stable slug.
  // First ever call (not seeded yet): every book is seeded as older
  // (seededAt - 31 days, staggered so order is stable) and seededAt
  // is stamped — the existing library is not "recently added".
  // Later calls: unseen slugs are dated `now` (genuinely new books
  // from a rescan). Known book ids carry their date to a new slug
  // when metadata retitles a book, so it never looks new again.
  function trackFirstSeen(books, rawSeen, now, keyFn) {
    const seen = cleanSeen(rawSeen);
    const at = num(now, Date.now());
    const seeding = !seen.seededAt;
    let changed = false;
    (books || []).forEach((b, i) => {
      if (!b) return;
      const key = keyFn(b);
      if (!key) return;
      const prevKey = b.id ? seen.ids[b.id] : '';
      if (prevKey && prevKey !== key && seen.dates[prevKey] &&
          !seen.dates[key]) {
        seen.dates[key] = seen.dates[prevKey]; changed = true;
      }
      if (!seen.dates[key]) {
        seen.dates[key] = seeding ? at - 31 * DAY - i * 1000 : at;
        changed = true;
      }
      if (b.id && seen.ids[b.id] !== key) { seen.ids[b.id] = key; changed = true; }
    });
    if (seeding) { seen.seededAt = at; changed = true; }
    return { seen, changed, seeding };
  }

  function addedAt(book, rawSeen, keyFn) {
    const seen = cleanSeen(rawSeen);
    if (!book) return 0;
    return seen.dates[keyFn(book)] ||
      (book.id && seen.ids[book.id] ? seen.dates[seen.ids[book.id]] : 0) || 0;
  }

  function addedLabel(ts, now) {
    const t = num(ts, 0), at = num(now, Date.now());
    if (!t) return '';
    const days = Math.floor((at - t) / DAY);
    if (days <= 0) return 'Added today';
    if (days === 1) return 'Added yesterday';
    if (days < 7) return 'Added ' + days + ' days ago';
    if (days < 14) return 'Added last week';
    return 'Added ' + Math.floor(days / 7) + ' weeks ago';
  }

  // Newest first, only within maxAgeDays (default 30) so the shelf
  // stays a prompt for genuinely new books, not the whole library.
  function recentlyAdded(books, rawSeen, keyFn, opts) {
    const o = opts || {};
    const now = num(o.now, Date.now());
    const limit = o.limit || 12;
    const cutoff = now - (o.maxAgeDays || 30) * DAY;
    return (books || [])
      .map(b => ({ book: b, addedAt: addedAt(b, rawSeen, keyFn) }))
      .filter(e => e.book && e.addedAt > cutoff)
      .sort((a, b) => b.addedAt - a.addedAt ||
        String(a.book.title || '').localeCompare(String(b.book.title || '')))
      .slice(0, limit)
      .map(e => ({ book: e.book, addedAt: e.addedAt,
        label: addedLabel(e.addedAt, now) }));
  }

  // Has she listened at all? Any real progress (started or finished)
  // counts; a stray record at 0:00 does not.
  function hasListened(book, progressMap, playback) {
    if (!book || !playback) return false;
    const p = playback.progressFor(book, progressMap || {});
    if (!p) return false;
    return playback.progressFrac(p, (book.tracks || []).length) > 0.001 ||
      p.chapterIndex > 0 || p.currentTimeSeconds > 5;
  }

  function hash(s) {
    let h = 2166136261;
    const str = String(s || '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  // Daily rotation seed: same order all day, fresh order tomorrow.
  function daySeed(now) {
    const d = new Date(num(now, Date.now()));
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  // Tier 0: standalone or Book 1 (a good place to start).
  // Tier 1: later series volumes (only used to fill the shelf).
  function startTier(book) {
    const no = num(book && book.seriesNo, 0);
    if (!book || !book.series || no === 1) return 0;
    return no > 1 ? 1 : 0;
  }

  function notListenedYet(books, progressMap, playback, keyFn, opts) {
    const o = opts || {};
    const limit = o.limit || 12;
    const seed = o.seed || daySeed(o.now);
    const exclude = new Set(o.excludeKeys || []);
    const fresh = (books || []).filter(b => b &&
      !hasListened(b, progressMap, playback));
    const rank = b => hash(seed + '|' + keyFn(b));
    const byTierThenDay = (a, b) =>
      startTier(a) - startTier(b) || rank(a) - rank(b);
    const preferred = fresh.filter(b => !exclude.has(keyFn(b)))
      .sort(byTierThenDay);
    const rest = fresh.filter(b => exclude.has(keyFn(b)))
      .sort(byTierThenDay);
    return preferred.concat(rest).slice(0, limit);
  }

  return { SEEN_KEY, DAY, cleanSeen, trackFirstSeen, addedAt,
    addedLabel, recentlyAdded, hasListened, startTier,
    notListenedYet, daySeed };
});
