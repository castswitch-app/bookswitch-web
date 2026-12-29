// Discover for children & teens — pure logic, no DOM.
// Data: Apple iTunes Search API (media=audiobook, GB) + Apple top
// audiobooks chart attempt for Top Kids. No download/purchase links are
// ever surfaced; detail pages only describe the book (and link back to
// the owned copy in the library when already present).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchDiscover = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  function norm(v) {
    return clean(v).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
      .replace(/['\u2019]/g, '').replace(/[^a-z0-9 ]/g, ' ')
      .replace(/ +/g, ' ').trim();
  }
  // Curated seed searches per shelf. Author/title seeds keep results
  // genuinely child/teen appropriate instead of generic keyword junk.
  const CATEGORIES = [
    { id: 'trending-kids', label: 'Trending Kids', blurb: 'Live Apple Books kids chart — what young listeners are into now', trending: true,
      queries: ['children audiobook', 'David Walliams', 'Roald Dahl', 'Julia Donaldson', 'Cressida Cowell'] },
    { id: 'top-kids', label: 'Top Kids', blurb: 'Popular with young listeners right now', chart: true,
      queries: ['David Walliams', 'Roald Dahl', 'Julia Donaldson', 'Tom Fletcher children', 'Cressida Cowell'] },
    { id: 'ages-4-7', label: 'Ages 4–7', blurb: 'Short, cosy listens for little ears',
      queries: ['Julia Donaldson', 'Peppa Pig stories', 'Bluey stories', 'The Gruffalo', 'Oi Frog', 'Hairy Maclary'] },
    { id: 'ages-8-12', label: 'Ages 8–12', blurb: 'Big adventures for growing readers',
      queries: ['David Walliams', 'Roald Dahl', 'Katherine Rundell', 'Cressida Cowell', 'Michael Morpurgo', 'Jacqueline Wilson'] },
    { id: 'teens', label: 'Teens', blurb: 'Young adult favourites',
      queries: ['young adult audiobook', 'Holly Black', 'Leigh Bardugo', 'Angie Thomas', 'Alice Oseman', 'Karen McManus'] },
    { id: 'fantasy', label: 'Fantasy & Magic', blurb: 'Dragons, spells and other worlds',
      queries: ['Harry Potter J K Rowling', 'Percy Jackson Rick Riordan', 'Nevermoor Jessica Townsend', 'How to Train Your Dragon', 'The Chronicles of Narnia', 'Impossible Creatures'] },
    { id: 'funny', label: 'Funny', blurb: 'Giggles guaranteed',
      queries: ['David Walliams funny', 'Tom Gates Liz Pichon', 'Diary of a Wimpy Kid', 'Mr Gum Andy Stanton', 'The Twits Roald Dahl'] },
    { id: 'animals', label: 'Animals', blurb: 'Creatures great and small',
      queries: ['Michael Morpurgo animals', 'Dick King-Smith', 'Paddington Bear', 'Winnie the Pooh', 'The Tale of Peter Rabbit', 'War Horse'] },
    { id: 'classics', label: 'Classics', blurb: 'Stories that never grow old',
      queries: ['Charlotte\'s Web', 'The Secret Garden', 'Alice\'s Adventures in Wonderland', 'The Wind in the Willows', 'Anne of Green Gables', 'Treasure Island children'] },
    { id: 'series-starters', label: 'Series Starters', blurb: 'Book one of brilliant series',
      queries: ['Harry Potter and the Philosopher\'s Stone', 'Percy Jackson and the Lightning Thief', 'A Series of Unfortunate Events The Bad Beginning', 'Skulduggery Pleasant', 'Artemis Fowl', 'The Land of Stories'] }
  ];
  const categoryById = id => CATEGORIES.find(c => c.id === id) || CATEGORIES[0];

  const BLOCKED = /\b(erotica|erotic|adult|explicit|horror|thriller|murder|killer|romance|sex|swearing|true crime)\b/i;
  const KID_GENRE = /kids|young adult|children|juvenile|teen/i;
  const OK_GENRE = /kids|young adult|children|juvenile|teen|fiction|fantasy|classics|humor|humour|animals|adventure|science fiction/i;
  // Summary/study-guide spam never belongs on a kids shelf.
  const SUMMARY_SPAM = /\b(minutes books|daily books|conversation starters|instaread|summary station|bright summaries|bookrags|quickreads|summary\s*(&|and)\s*analysis)\b/i;
  function isSummarySpam(item) {
    if (!item) return false;
    return SUMMARY_SPAM.test((item.title || '') + ' ' + (item.author || '')) ||
      /:\s*summary\b/i.test(item.title || '') || /\bsummary of\b/i.test(item.title || '');
  }
  function isKidSafe(item, category) {
    if (!item || !item.title) return false;
    if (isSummarySpam(item)) return false;
    if (/explicit/i.test(item.advisory || '')) return false;
    if (BLOCKED.test(item.title + ' ' + (item.genre || ''))) return false;
    const g = item.genre || '';
    if (!g) return true; // curated seeds already scope it
    if (KID_GENRE.test(g)) return true;
    // Teens/fantasy/classics shelves may carry plain Fiction etc.
    if (category && /teens|fantasy|classics|series/.test(category.id)) return OK_GENRE.test(g);
    return OK_GENRE.test(g);
  }
  function cleanDescText(v) {
    return clean(String(v || '')
      .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>'));
  }
  function fmtDuration(min) {
    min = Math.round(Number(min) || 0);
    if (!min) return '';
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60;
    return h + 'h' + (m ? ' ' + m + 'm' : '');
  }
  function parseItunes(x) {
    if (!x) return null;
    const title = clean(x.collectionName || x.trackName);
    if (!title) return null;
    const art = x.artworkUrl100 || x.artworkUrl60 || '';
    return {
      id: String(x.collectionId || x.trackId || norm(title) + '|' + norm(x.artistName)),
      title, author: clean(x.artistName),
      cover: art.replace('100x100', '600x600').replace('60x60', '600x600'),
      desc: cleanDescText(x.description || ''),
      genre: clean(x.primaryGenreName || (x.genres || [])[0] || ''),
      durationMin: x.trackTimeMillis ? Math.round(x.trackTimeMillis / 60000) : 0,
      year: (x.releaseDate || '').length >= 4 ? parseInt(x.releaseDate.slice(0, 4), 10) : 0,
      advisory: clean(x.contentAdvisoryRating || ''),
      source: 'Apple Books'
    };
  }
  // Legacy Apple RSS chart entry (feed.entry[]) + marketing-tools
  // feed.results[] shapes.
  function parseChart(json) {
    const out = [];
    const feed = (json && json.feed) || {};
    for (const e of feed.entry || []) {
      const title = clean(e['im:name'] && e['im:name'].label);
      if (!title) continue;
      const imgs = e['im:image'] || [];
      const img = imgs.length ? imgs[imgs.length - 1].label : '';
      out.push({ id: String((e.id && e.id.attributes && e.id.attributes['im:id']) || norm(title)),
        title, author: clean(e['im:artist'] && e['im:artist'].label),
        cover: String(img || '').replace(/\d+x\d+bb/, '600x600bb'),
        desc: cleanDescText(e.summary && e.summary.label || ''),
        genre: clean(e.category && e.category.attributes && e.category.attributes.term || ''),
        durationMin: 0, year: 0, advisory: '', source: 'Apple chart' });
    }
    for (const e of feed.results || []) {
      const title = clean(e.name);
      if (!title) continue;
      out.push({ id: String(e.id || norm(title)), title,
        author: clean(e.artistName), cover: e.artworkUrl100 || '',
        desc: '', genre: clean((e.genres || []).map(g => g.name || g).join(', ')),
        durationMin: 0, year: (e.releaseDate || '').length >= 4 ? parseInt(e.releaseDate.slice(0, 4), 10) : 0,
        advisory: '', source: 'Apple chart' });
    }
    return out;
  }
  function dedupe(items) {
    const seen = new Map();
    for (const it of items || []) {
      if (!it || !it.title) continue;
      const key = norm(it.title) + '|' + norm(it.author);
      const old = seen.get(key);
      if (!old) { seen.set(key, it); continue; }
      // keep the richer record (cover/desc/duration)
      const score = x => (x.cover ? 2 : 0) + (x.desc ? 2 : 0) + (x.durationMin ? 1 : 0);
      if (score(it) > score(old)) seen.set(key, it);
    }
    return [...seen.values()];
  }
  const searchUrl = term =>
    'https://itunes.apple.com/search?limit=25&country=GB&media=audiobook&entity=audiobook&term=' +
    encodeURIComponent(term);
  const CHART_URLS = [
    'https://itunes.apple.com/gb/rss/topaudiobooks/limit=100/json',
    'https://rss.marketingtools.apple.com/api/v2/gb/audio-books/top/100/audio-books.json'
  ];
  // Live Trending Kids: Apple GB Top Audiobooks, Kids & Young Adults
  // genre 50000044 (verified; 50000046 is Comedy).
  const TRENDING_URLS = [
    'https://itunes.apple.com/gb/rss/topaudiobooks/limit=50/genre=50000044/json'
  ];
  const TIMEOUT_MS = 5000;
  async function searchParts(cat, fetchJson) {
    const parts = await Promise.all((cat.queries || []).map(async q => {
      try {
        const j = await fetchJson(searchUrl(q), TIMEOUT_MS);
        return (j.results || []).map(parseItunes).filter(Boolean);
      } catch (e) { return []; }
    }));
    return parts;
  }
  async function fetchCategory(cat, fetchJson) {
    cat = typeof cat === 'string' ? categoryById(cat) : cat;
    if (cat.trending) {
      let chartItems = [];
      for (const url of TRENDING_URLS) {
        try {
          chartItems = dedupe(parseChart(await fetchJson(url, TIMEOUT_MS)))
            .filter(it => isKidSafe(it, cat));
          if (chartItems.length >= 8) return chartItems.slice(0, 30);
        } catch (e) { /* fall through to search + curated seeds */ }
      }
      const parts = await searchParts(cat, fetchJson);
      const mixed = [];
      const max = Math.max(0, ...parts.map(p => p.length));
      for (let i = 0; i < max; i++)
        for (const p of parts) if (p[i]) mixed.push(p[i]);
      // Chart order first, then deduped search/seeds fill the shelf.
      return dedupe([...chartItems, ...mixed])
        .filter(it => isKidSafe(it, cat)).slice(0, 30);
    }
    if (cat.chart) {
      for (const url of CHART_URLS) {
        try {
          const items = dedupe(parseChart(await fetchJson(url, TIMEOUT_MS)))
            .filter(it => isKidSafe(it, cat) && KID_GENRE.test(it.genre || ''));
          if (items.length >= 8) return items.slice(0, 30);
        } catch (e) { /* chart CORS/404: fall through to curated search */ }
      }
    }
    const parts = await searchParts(cat, fetchJson);
    // Interleave query results so one author doesn't flood the shelf.
    const mixed = [];
    const max = Math.max(0, ...parts.map(p => p.length));
    for (let i = 0; i < max; i++)
      for (const p of parts) if (p[i]) mixed.push(p[i]);
    return dedupe(mixed).filter(it => isKidSafe(it, cat)).slice(0, 30);
  }
  // Cache: version-independent key, 24h fresh, stale usable offline.
  const CACHE_KEY = 'discover_cache_v1';
  const CACHE_TTL = 24 * 3600 * 1000;
  const TRENDING_TTL = 6 * 3600 * 1000; // live chart: refresh sooner
  function cacheFresh(entry, now, cat) {
    const ttl = cat && (cat.trending || cat === 'trending-kids') ? TRENDING_TTL : CACHE_TTL;
    return !!(entry && entry.items && entry.items.length &&
      (now || Date.now()) - (entry.at || 0) < ttl);
  }
  // Owned matching against the user's library.
  const CORE_STOP = new Set('the a an and of unabridged abridged audiobook edition complete full cast'.split(' '));
  function titleCore(v) {
    let t = clean(v).replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    t = t.split(/\s[-–—:]\s/)[0]; // drop subtitle / series tail
    return norm(t).split(' ').filter(w => w && !CORE_STOP.has(w)).join(' ');
  }
  function surname(v) {
    const parts = norm(v).split(' ').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  }
  function matchOwned(item, library) {
    if (!item || !library || !library.length) return null;
    const core = titleCore(item.title);
    if (!core) return null;
    const sur = surname(item.author);
    let best = null, bestScore = 0;
    for (const b of library) {
      const candidates = [b.title, (b.series ? b.series + ' ' : '') + b.title,
        b.series && b.seriesNo ? b.series + ' book ' + b.seriesNo + ' ' + b.title : ''];
      let score = 0;
      for (const c of candidates) {
        const bc = titleCore(c);
        if (!bc) continue;
        if (bc === core) score = Math.max(score, 100);
        else {
          const a = new Set(core.split(' ')), bb = new Set(bc.split(' '));
          let hit = 0; for (const w of a) if (bb.has(w)) hit++;
          const contain = hit / Math.max(1, Math.min(a.size, bb.size));
          if (contain >= 0.85 && Math.min(a.size, bb.size) >= 2)
            score = Math.max(score, 80 + contain * 10);
        }
      }
      if (!score) continue;
      const bSur = surname(b.author);
      if (sur && bSur && sur === bSur) score += 10;
      else if (sur && bSur && sur !== bSur) score -= 40; // same title, other author
      if (score > bestScore) { bestScore = score; best = b; }
    }
    return bestScore >= 85 ? best : null;
  }
  function filterItems(items, q) {
    const s = norm(q);
    if (!s) return (items || []).slice();
    return (items || []).filter(it =>
      norm(it.title + ' ' + it.author + ' ' + it.genre).includes(s));
  }
  // Grown-ups custom link templates: Ric's own named links with
  // {title} {author} {query} placeholders. Generic only — nothing
  // hardcoded here. Stored in localStorage by the app.
  const LINKS_KEY = 'discover_custom_links_v1';
  function cleanLinks(list) {
    const out = [];
    for (const l of list || []) {
      const name = clean(l && l.name), url = clean(l && l.url);
      if (!name || !/^https?:\/\//i.test(url)) continue;
      if (out.some(x => x.name.toLowerCase() === name.toLowerCase())) continue;
      out.push({ name: name.slice(0, 40), url: url.slice(0, 500) });
      if (out.length >= 8) break;
    }
    return out;
  }
  function expandLink(template, item) {
    const title = clean(item && item.title), author = clean(item && item.author);
    return String(template || '')
      .replace(/\{title\}/gi, encodeURIComponent(title))
      .replace(/\{author\}/gi, encodeURIComponent(author))
      .replace(/\{query\}/gi, encodeURIComponent((title + ' ' + author).trim()));
  }
  return { CATEGORIES, categoryById, isKidSafe, isSummarySpam, cleanDescText, fmtDuration,
    parseItunes, parseChart, dedupe, searchUrl, CHART_URLS, TRENDING_URLS, TIMEOUT_MS, fetchCategory,
    CACHE_KEY, CACHE_TTL, TRENDING_TTL, cacheFresh, titleCore, surname, matchOwned,
    filterItems, LINKS_KEY, cleanLinks, expandLink, norm };
});
