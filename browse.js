// Browse by Series / Authors — pure grouping logic, no DOM.
// Books: {id,title,author,series,seriesNo,coverUrl,tracks[]}
// Progress map: bookId -> progress record with frac (0..1) when known.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchBrowse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const UNKNOWN = 'Unknown author';
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  // "J.K. Rowling" / "J K Rowling" / "j.k. rowling" are one author;
  // "The Chronicles of Narnia" / "Chronicles of Narnia" one series.
  function normKey(v) {
    return clean(v).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/^(the|a|an)\s+/, '')
      .replace(/[^a-z0-9]+/g, '');
  }
  function isUnknownAuthor(a) {
    const k = normKey(a);
    return !k || k === 'unknown' || k === 'unknownauthor' ||
      k === 'variousartists' || k === 'various';
  }
  function authorName(b) {
    return isUnknownAuthor(b && b.author) ? UNKNOWN : clean(b.author);
  }
  function seriesName(b) { return clean(b && b.series); }
  const no = b => { const n = Number(b && b.seriesNo); return Number.isFinite(n) && n > 0 ? n : 0; };
  const titleCmp = (a, b) => clean(a.title).localeCompare(clean(b.title), 'en-GB', { numeric: true });
  // Series order: numbered books first in number order, then unnumbered by title.
  function bookCmp(a, b) {
    const na = no(a), nb = no(b);
    if (na && nb && na !== nb) return na - nb;
    if (na && !nb) return -1;
    if (!na && nb) return 1;
    return titleCmp(a, b);
  }
  function fracOf(book, progressMap) {
    const p = progressMap && progressMap[book.id];
    if (!p) return 0;
    let f = Number(p.frac);
    if (!Number.isFinite(f) || f <= 0) {
      const total = Math.max(1, (book.tracks || []).length);
      const idx = Math.max(0, Number(p.chapterIndex !== undefined ? p.chapterIndex : p.track) || 0);
      const pos = Math.max(0, Number(p.currentTimeSeconds !== undefined ? p.currentTimeSeconds : p.pos) || 0);
      const dur = Math.max(0, Number(p.durationSeconds) || 0);
      f = Math.min(1, (idx + (dur > 0 ? Math.min(1, pos / dur) : 0)) / total);
    }
    return Math.min(1, Math.max(0, f));
  }
  function progressSummary(books, progressMap) {
    let started = 0, finished = 0, sum = 0;
    for (const b of books) {
      const f = fracOf(b, progressMap);
      sum += f;
      if (f >= 0.99) finished++;
      else if (f > 0.001) started++;
    }
    const count = books.length;
    const frac = count ? sum / count : 0;
    let label = '';
    if (count && finished === count) label = 'All finished';
    else if (finished) label = finished + ' of ' + count + ' finished';
    else if (started) label = 'In progress';
    return { count, started, finished, frac, label };
  }
  // Most common display variant wins (keeps "J.K. Rowling" over "J K Rowling").
  function pickDisplay(values, fallback) {
    const seen = new Map();
    for (const v of values) {
      const s = clean(v);
      if (s) seen.set(s, (seen.get(s) || 0) + 1);
    }
    let best = fallback || '', bestN = -1;
    for (const [s, n] of seen) if (n > bestN) { best = s; bestN = n; }
    return best;
  }
  function matchesQuery(text, q) {
    if (!q) return true;
    return clean(text).toLowerCase().includes(clean(q).toLowerCase());
  }
  function bookText(b) {
    return [b.title, authorName(b), seriesName(b)].join(' ');
  }

  // Series cards: only books that belong to a series. Search matches the
  // series name, its author, or any book title inside it.
  function groupSeries(books, progressMap, query) {
    const map = new Map();
    for (const b of books || []) {
      const name = seriesName(b);
      if (!name) continue;
      const key = normKey(name);
      if (!map.has(key)) map.set(key, { key, names: [], books: [] });
      const g = map.get(key);
      g.names.push(name);
      g.books.push(b);
    }
    const out = [];
    for (const g of map.values()) {
      g.books.sort(bookCmp);
      const name = pickDisplay(g.names, g.books[0].series);
      const author = pickDisplay(
        g.books.map(authorName).filter(a => a !== UNKNOWN), UNKNOWN);
      if (query && !matchesQuery(name + ' ' + author, query) &&
          !g.books.some(b => matchesQuery(bookText(b), query))) continue;
      out.push({
        key: g.key, name, author, books: g.books,
        count: g.books.length,
        covers: g.books.map(b => b.coverUrl).filter(Boolean).slice(0, 3),
        progress: progressSummary(g.books, progressMap)
      });
    }
    const sortName = n => n.replace(/^(the|a|an)\s+/i, '');
    return out.sort((a, b) =>
      sortName(a.name).localeCompare(sortName(b.name), 'en-GB', { numeric: true }));
  }

  // Author cards: every book counts, Unknown author last.
  function groupAuthors(books, progressMap, query) {
    const map = new Map();
    for (const b of books || []) {
      const name = authorName(b);
      const key = name === UNKNOWN ? '' : normKey(name);
      if (!map.has(key)) map.set(key, { key, names: [], books: [] });
      const g = map.get(key);
      g.names.push(name);
      g.books.push(b);
    }
    const out = [];
    for (const g of map.values()) {
      const name = g.key ? pickDisplay(g.names, UNKNOWN) : UNKNOWN;
      if (query && !matchesQuery(name, query) &&
          !g.books.some(b => matchesQuery(bookText(b), query))) continue;
      const seriesCount = new Set(g.books.map(seriesName).filter(Boolean)
        .map(normKey)).size;
      out.push({
        key: g.key, name, books: g.books, count: g.books.length,
        seriesCount,
        covers: g.books.slice().sort(bookCmp)
          .map(b => b.coverUrl).filter(Boolean).slice(0, 3),
        progress: progressSummary(g.books, progressMap)
      });
    }
    return out.sort((a, b) => {
      if (!a.key) return 1;
      if (!b.key) return -1;
      return a.name.localeCompare(b.name, 'en-GB', { numeric: true });
    });
  }

  // Author page: series shelves in order, then standalone books.
  function authorSections(books) {
    const series = groupSeries(books, null, '');
    const standalone = (books || []).filter(b => !seriesName(b)).sort(titleCmp);
    const sections = series.map(s => ({ name: s.name, books: s.books }));
    if (standalone.length) {
      sections.push({ name: sections.length ? 'Standalone books' : 'Books', books: standalone });
    }
    return sections;
  }

  function filterBooks(books, query) {
    if (!clean(query)) return (books || []).slice();
    return (books || []).filter(b => matchesQuery(bookText(b), query));
  }


  // --- Multi-select: add many books to a series manually ---
  // Number already carried by a book: its seriesNo, a series pattern
  // in title/folder/file name, or a leading number.
  function detectedSeriesNo(b) {
    const own = no(b);
    if (own) return own;
    const texts = [b && b.title, b && b.groupName,
      b && b.tracks && b.tracks[0] && b.tracks[0].name];
    for (const t of texts) {
      if (!t) continue;
      const x = clean(t).replace(/\.(mp3|m4b|m4a|aac|flac|ogg|opus|wav)$/i, '');
      let m = x.match(/\b(?:book|volume|vol\.?|part|#)\s*(\d+(?:\.\d+)?)\b/i);
      if (m) return parseFloat(m[1]);
      m = x.match(/^.+?\s+(?:book\s*)?#?\s*(0\d|\d{1,2}(?:\.\d+)?)\s*[-–—:]\s+\S/i);
      if (m && parseFloat(m[1]) <= 99) return parseFloat(m[1]);
      m = x.match(/^0*(\d{1,2}(?:\.\d+)?)\s*[-–—:.]\s*\S/);
      if (m) return parseFloat(m[1]);
    }
    return 0;
  }
  // Plan assignments for the selected books (in the order given):
  // detected numbers are kept; the rest continue after the highest
  // number already in the target series (or the highest detected).
  // Numbers stay editable in the UI before saving.
  function planSeriesAssignment(allBooks, selected, seriesName) {
    const name = clean(seriesName);
    const key = normKey(name);
    let next = 0;
    for (const b of allBooks || []) {
      if (normKey(seriesNameOf(b)) === key && !(selected || []).includes(b))
        next = Math.max(next, no(b));
    }
    const used = new Set();
    const rows = (selected || []).map(b => {
      const detected = detectedSeriesNo(b);
      if (detected) used.add(detected);
      return { book: b, seriesNo: detected, detected: !!detected };
    });
    next = Math.max(next, ...used, 0);
    for (const row of rows) {
      if (!row.seriesNo) { next += 1; while (used.has(next)) next += 1; row.seriesNo = next; used.add(next); }
    }
    return rows;
  }
  const seriesNameOf = b => clean(b && b.series);
  function existingSeriesNames(allBooks) {
    const map = new Map();
    for (const b of allBooks || []) {
      const name = seriesNameOf(b);
      if (name) map.set(normKey(name), name);
    }
    return [...map.values()].sort((a, b) =>
      a.replace(/^(the|a|an)\s+/i, '').localeCompare(b.replace(/^(the|a|an)\s+/i, ''), 'en-GB', { numeric: true }));
  }

  // --- Chapter finder ---
  function chapterDuration(track) {
    const t = track || {};
    let sec = Number(t.durationSec || t.durationSeconds || 0);
    if (!sec && t.durationMin) sec = Number(t.durationMin) * 60;
    if (!sec && typeof t.duration === 'number') sec = t.duration;
    if (!Number.isFinite(sec) || sec <= 0) return '';
    sec = Math.round(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return h ? h + 'h ' + m + 'm' : (m ? m + 'm' + (ss ? ' ' + ss + 's' : '') : ss + 's');
  }
  function chapterEntries(book, labelFn) {
    // Single-file book with online chapter metadata: chapters live
    // inside the one track at startSec offsets.
    if (book && book.metaChapters && book.metaChapters.length > 1 &&
        (book.tracks || []).length === 1) {
      return book.metaChapters.map((c, i, all) => ({
        book, index: 0, number: i + 1,
        label: clean(c.title) || ('Chapter ' + (i + 1)),
        startSec: Math.max(0, Number(c.startSec) || 0),
        duration: chapterDuration({ durationSec:
          (all[i + 1] ? all[i + 1].startSec : 0) - (c.startSec || 0) })
      }));
    }
    return ((book && book.tracks) || []).map((t, i) => {
      const raw = (t && (t.label || t.name || t.title)) || ('Chapter ' + (i + 1));
      const label = labelFn ? labelFn(raw) : clean(raw);
      return { book, index: i, number: i + 1, label: label || ('Chapter ' + (i + 1)),
        duration: chapterDuration(t) };
    });
  }
  // "12", "chapter 12" and title words all find chapters.
  function filterChapters(book, query, labelFn) {
    const entries = chapterEntries(book, labelFn);
    const q = clean(query).toLowerCase();
    if (!q) return entries;
    const numQ = q.replace(/^chapter\s+/, '');
    return entries.filter(e =>
      e.label.toLowerCase().includes(q) ||
      String(e.number) === numQ ||
      ('chapter ' + e.number).includes(q));
  }
  // Global: chapter titles across every book. Needs 2+ characters so a
  // stray letter does not flood results; exact number only with "chapter N"
  // context is handled by title text, book title/author also match.
  function searchChapters(books, query, labelFn, limit) {
    const q = clean(query).toLowerCase();
    if (q.length < 2) return [];
    const out = [];
    for (const b of books || []) {
      for (const e of chapterEntries(b, labelFn)) {
        if (e.label.toLowerCase().includes(q) ||
            ('chapter ' + e.number + ' ' + clean(b.title)).toLowerCase().includes(q)) {
          out.push(e);
          if (out.length >= (limit || 30)) return out;
        }
      }
    }
    return out;
  }

  return { UNKNOWN, normKey, isUnknownAuthor, authorName, seriesName,
    bookCmp, fracOf, progressSummary, groupSeries, groupAuthors,
    authorSections, filterBooks, detectedSeriesNo, planSeriesAssignment, existingSeriesNames,
    chapterDuration, chapterEntries,
    filterChapters, searchChapters };
});
