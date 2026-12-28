// Continue Listening progress logic — pure, testable, no DOM.
// Progress record (new + legacy fields kept in sync so older saved
// libraries keep working): {chapterIndex, currentTimeSeconds,
// durationSeconds, lastPlayedTimestamp, frac, track, pos, at}
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchPlayback = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };

  function normalizeProgress(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const chapterIndex = Math.max(0, Math.floor(num(
      raw.chapterIndex !== undefined ? raw.chapterIndex : raw.track, 0)));
    const currentTimeSeconds = Math.max(0, num(
      raw.currentTimeSeconds !== undefined ? raw.currentTimeSeconds : raw.pos, 0));
    const durationSeconds = Math.max(0, num(raw.durationSeconds, 0));
    const lastPlayedTimestamp = Math.max(0, num(
      raw.lastPlayedTimestamp !== undefined ? raw.lastPlayedTimestamp : raw.at, 0));
    const frac = Math.min(1, Math.max(0, num(raw.frac, 0)));
    return { chapterIndex, currentTimeSeconds, durationSeconds,
      lastPlayedTimestamp, frac,
      track: chapterIndex, pos: currentTimeSeconds, at: lastPlayedTimestamp };
  }

  function makeProgress(trackCount, chapterIndex, currentTimeSeconds,
                        durationSeconds, now) {
    const n = Math.max(1, Math.floor(num(trackCount, 1)));
    const idx = Math.min(n - 1, Math.max(0, Math.floor(num(chapterIndex, 0))));
    const pos = Math.max(0, num(currentTimeSeconds, 0));
    const dur = Math.max(0, num(durationSeconds, 0));
    const within = dur > 0 ? Math.min(1, pos / dur) : 0;
    const frac = Math.min(1, (idx + within) / n);
    const at = num(now, Date.now());
    return { chapterIndex: idx, currentTimeSeconds: pos,
      durationSeconds: dur, lastPlayedTimestamp: at, frac,
      track: idx, pos, at };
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

  function continueList(books, progressMap, limit) {
    const map = progressMap || {};
    return (books || [])
      .filter(b => b && isInProgress(map[b.id], (b.tracks || []).length))
      .sort((a, b) => (normalizeProgress(map[b.id]).lastPlayedTimestamp || 0) -
                      (normalizeProgress(map[a.id]).lastPlayedTimestamp || 0))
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

  return { normalizeProgress, makeProgress, progressFrac, isInProgress,
    continueList, chapterLabel, secondsLeft, timeLeftLabel };
});
