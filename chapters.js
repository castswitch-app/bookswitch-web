// Online chapter metadata for single-file audiobooks — same route as the
// Android app: Audible catalog search (UK then US) -> ASIN -> Audnexus
// chapter offsets (exact). Fallbacks: Audnex search, then Open Library
// table of contents (titles only, start times proportional to duration).
// iTunes supplies duration when the book has none. Pure + fetch-injected
// for tests; never throws, never blocks playback.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchChapters = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  const norm = v => clean(v).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\((unabridged|abridged|audible[^)]*)\)/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const tokens = v => new Set(norm(v).split(' ').filter(w => w.length > 1));
  function tokenScore(a, b) {
    const A = tokens(a), B = tokens(b);
    if (!A.size || !B.size) return 0;
    let hit = 0;
    for (const w of A) if (B.has(w)) hit++;
    return Math.round(100 * (2 * hit) / (A.size + B.size));
  }
  function cleanTitle(t) {
    return clean(String(t || '')
      .replace(/\((unabridged|abridged)\)/gi, ' ')
      .replace(/\s*[-:]\s*(unabridged|abridged)\s*$/i, ''));
  }
  function primaryAuthor(a) {
    return clean(String(a || '').split(/,|&|\band\b/i)[0]);
  }
  function scoreProduct(book, pr) {
    let sc = tokenScore(cleanTitle(book.title), cleanTitle(pr && pr.title));
    const auth = pr && pr.authors && pr.authors[0] && pr.authors[0].name;
    if (book.author && auth) {
      sc = Math.round((sc * 2 + tokenScore(primaryAuthor(book.author), auth)) / 3);
    }
    // Different series volume must not win on series-name tokens alone.
    const wantNo = Number(book.seriesNo) || 0;
    if (wantNo && pr && pr.relationships) {
      for (const r of pr.relationships) {
        if (r.relationship_type === 'series' && Number(r.sequence) &&
            Number(r.sequence) !== wantNo) sc = Math.min(sc, 55);
      }
    }
    return sc;
  }
  function parseAudnexus(json) {
    const chs = (json && json.chapters) || [];
    return chs.map((c, i) => ({
      title: clean(c.title) || ('Chapter ' + (i + 1)),
      startSec: Math.max(0, (Number(c.start_offset_ms !== undefined
        ? c.start_offset_ms : (c.startOffsetMs !== undefined ? c.startOffsetMs : c.start_ms)) || 0) / 1000)
    })).filter(c => c.title);
  }
  function parseToc(json) {
    const toc = (json && (json.table_of_contents || json.toc)) || [];
    return toc.map((c, i) => ({
      title: clean(typeof c === 'string' ? c : c.title) || ('Chapter ' + (i + 1)),
      startSec: null
    })).filter(c => c.title && !/^(contents|table of contents)$/i.test(c.title));
  }
  // Sort, dedupe (<1s apart), first at 0. Title-only lists get
  // proportional starts when a duration is known, flagged approx.
  function normalizeChapters(list, durationSec) {
    let out = (list || []).filter(c => c && clean(c.title))
      .map(c => ({ title: clean(c.title),
        startSec: c.startSec === null || c.startSec === undefined
          ? null : Math.max(0, Number(c.startSec) || 0) }));
    const exact = out.length > 0 && out.every(c => c.startSec !== null);
    if (exact) {
      out.sort((a, b) => a.startSec - b.startSec);
      const ded = [];
      for (const c of out) {
        if (ded.length && c.startSec - ded[ded.length - 1].startSec < 1) continue;
        ded.push(c);
      }
      out = ded;
      if (out.length) out[0].startSec = 0;
    } else if (durationSec > 0 && out.length > 1) {
      out = out.map((c, i) => ({ title: c.title,
        startSec: Math.round(durationSec * i / out.length) }));
    } else {
      out = out.map(c => ({ title: c.title, startSec: c.startSec || 0 }));
    }
    return { chapters: out, exact: exact && out.length > 1 };
  }
  function needsChapters(book) {
    return !!book && (book.tracks || []).length === 1 &&
      !book.startFraction &&
      !(book.metaChapters && book.metaChapters.length > 1);
  }
  const enc = encodeURIComponent;

  async function findAsin(book, fetchJson) {
    if (book.asin) return { asin: book.asin, score: 100 };
    let best = { asin: '', score: 0 };
    for (const host of ['https://api.audible.co.uk', 'https://api.audible.com']) {
      try {
        const u = host + '/1.0/catalog/products?num_results=10' +
          '&products_sort_by=Relevance&title=' + enc(cleanTitle(book.title)) +
          (book.author ? '&author=' + enc(primaryAuthor(book.author)) : '') +
          '&response_groups=product_attrs,contributors,relationships';
        const j = await fetchJson(u, 8000);
        for (const pr of (j && j.products) || []) {
          if (!pr.asin) continue;
          const sc = scoreProduct(book, pr);
          if (sc > best.score) best = { asin: pr.asin, score: sc,
            durationMin: pr.runtime_length_min || 0 };
        }
        if (best.score >= 80) break;
      } catch (e) { /* try next host */ }
    }
    if (best.asin && best.score >= 60) return best;
    try {
      const j = await fetchJson('https://api.audnex.us/books?title=' +
        enc(cleanTitle(book.title)) + '&author=' +
        enc(primaryAuthor(book.author)), 8000);
      const text = typeof j === 'string' ? j : JSON.stringify(j || {});
      const m = text.match(/"asin"\s*:\s*"([A-Z0-9]{10})"/);
      if (m) return { asin: m[1], score: 60 };
    } catch (e) { /* fall through */ }
    return best.asin ? best : { asin: '', score: 0 };
  }

  async function audibleChapters(book, fetchJson) {
    const found = await findAsin(book, fetchJson);
    if (!found.asin) return null;
    for (const region of ['uk', 'us']) {
      try {
        const j = await fetchJson('https://api.audnex.us/books/' +
          enc(found.asin) + '/chapters?region=' + region, 8000);
        const list = parseAudnexus(j);
        if (list.length > 1) {
          const dur = (j && (j.runtime_length_min || j.runtimeLengthMin)) ||
            found.durationMin || book.durationMin || 0;
          const n = normalizeChapters(list, dur * 60);
          if (n.chapters.length > 1) return {
            chapters: n.chapters, exact: true, source: 'Audible',
            asin: found.asin, durationSec: dur * 60 };
        }
      } catch (e) { /* try next region */ }
    }
    return null;
  }

  async function itunesDurationMin(book, fetchJson) {
    if (book.durationMin) return book.durationMin;
    try {
      const term = cleanTitle(book.title) + ' ' + primaryAuthor(book.author);
      const j = await fetchJson('https://itunes.apple.com/search?limit=10' +
        '&country=GB&media=audiobook&term=' + enc(term.trim()), 6000);
      let best = null, bestScore = 0;
      for (const x of (j && j.results) || []) {
        const sc = tokenScore(cleanTitle(book.title),
          cleanTitle(x.collectionName || x.trackName));
        if (sc > bestScore && x.trackTimeMillis) {
          bestScore = sc; best = Math.round(x.trackTimeMillis / 60000);
        }
      }
      return bestScore >= 70 ? best : 0;
    } catch (e) { return 0; }
  }

  async function openLibraryToc(book, fetchJson) {
    try {
      const q = 'https://openlibrary.org/search.json?limit=5&title=' +
        enc(cleanTitle(book.title)) +
        (book.author ? '&author=' + enc(primaryAuthor(book.author)) : '');
      const j = await fetchJson(q, 8000);
      const docs = ((j && j.docs) || []).filter(d => d.key)
        .sort((a, b) => tokenScore(book.title, b.title) -
                         tokenScore(book.title, a.title));
      for (const d of docs.slice(0, 3)) {
        if (tokenScore(cleanTitle(book.title), cleanTitle(d.title)) < 60) continue;
        try {
          const work = await fetchJson('https://openlibrary.org' + d.key + '.json', 8000);
          const list = parseToc(work);
          if (list.length > 1) return list;
        } catch (e) { /* next doc */ }
      }
    } catch (e) { /* no TOC */ }
    return null;
  }

  // Main entry. Returns {chapters, exact, approx, source, asin,
  // durationSec} or {chapters:[], source:''} when nothing found.
  async function fetchChapters(book, fetchJson) {
    try {
      const aud = await audibleChapters(book, fetchJson);
      if (aud) return Object.assign({ approx: false }, aud);
    } catch (e) { /* fallback below */ }
    try {
      const toc = await openLibraryToc(book, fetchJson);
      if (toc && toc.length > 1) {
        const durMin = await itunesDurationMin(book, fetchJson);
        const n = normalizeChapters(toc, durMin * 60);
        return { chapters: n.chapters, exact: false, approx: durMin > 0,
          source: 'Open Library', asin: book.asin || '',
          durationSec: durMin * 60 };
      }
    } catch (e) { /* nothing */ }
    return { chapters: [], exact: false, approx: false, source: '',
      asin: book.asin || '', durationSec: (book.durationMin || 0) * 60 };
  }

  // Current meta-chapter for a playback position (scaled starts).
  function chapterAt(chapters, posSec, scale) {
    if (!chapters || !chapters.length) return -1;
    const s = scale && scale > 0 ? scale : 1;
    let idx = 0;
    for (let i = 0; i < chapters.length; i++) {
      if (posSec + 0.5 >= (chapters[i].startSec || 0) * s) idx = i;
      else break;
    }
    return idx;
  }
  function scaleFor(audioDuration, sourceDurationSec) {
    if (!audioDuration || !sourceDurationSec) return 1;
    const s = audioDuration / sourceDurationSec;
    return (s >= 0.8 && s <= 1.25) ? s : 1;
  }
  function fmtStart(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60),
      ss = sec % 60;
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0')
      : m + ':' + String(ss).padStart(2, '0');
  }

  return { cleanTitle, primaryAuthor, tokenScore, scoreProduct,
    parseAudnexus, parseToc, normalizeChapters, needsChapters,
    findAsin, audibleChapters, openLibraryToc, itunesDurationMin,
    fetchChapters, chapterAt, scaleFor, fmtStart };
});
