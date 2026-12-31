// BookSwitch audiobook scanner — JS translation of Android ScannerLogic.java
// + MainActivity childContext/pmWalk grouping (v2.78 leaf-folder rules).
// Pure logic, no DOM: usable in browser and Node tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BookSwitchScanner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const AUDIO = /\.(mp3|m4a|m4b|ogg|oga|flac|aac|opus|wav)$/i;
  const IMAGE = /\.(jpg|jpeg|png|webp)$/i;
  const kindFromName = n => !n ? null : AUDIO.test(n.split('?')[0]) ? 'audio' : null;
  const isImage = n => !!n && IMAGE.test(n);

  // Folders named solely with a timestamp/date, e.g. a Premiumize
  // transfer folder "2026-12-13 09 05 44" — never a book/series/author.
  function isTimestampFolder(name) {
    if (!name) return false;
    const x = base(name).trim();
    if (/^(19|20)\d\d[-_./ ]?(0[1-9]|1[0-2])[-_./ ]?([0-2]\d|3[01])$/.test(x)) return true;
    if (/^(19|20)\d\d[-_./ ]?(0[1-9]|1[0-2])[-_./ ]?([0-2]\d|3[01])[ _T-]+([01]\d|2[0-3])[:_.\- ]?[0-5]\d([:_.\- ]?[0-5]\d)?$/.test(x)) return true;
    if (/^([0-2]\d|3[01])[-_./ ](0[1-9]|1[0-2])[-_./ ](19|20)\d\d([ _-]+([01]\d|2[0-3])[:_.\- ]?[0-5]\d([:_.\- ]?[0-5]\d)?)?$/.test(x)) return true;
    if (/^(19|20)\d{2}(0[1-9]|1[0-2])([0-2]\d|3[01])([_-]?([01]\d|2[0-3])[0-5]\d[0-5]\d)?$/.test(x)) return true;
    return false;
  }
  // Strip leading chapter numbering ("1. ", "01 - ", repeated) so a
  // label never reads "1. 1. Harry Potter...". Keeps "Chapter 1" and
  // quantity titles like "12 Years a Slave".
  function cleanChapterLabel(name) {
    let x = base(name);
    for (let i = 0; i < 3; i++) {
      const m = x.match(/^0*(\d{1,3})\s*[-–—:.\u0029]\s*(.+)$/);
      if (!m) break;
      const rest = m[2].trim();
      if (rest.length < 2) break;
      if (QUANTITY.has(rest.split(/\s+/)[0].toLowerCase())) break;
      x = rest;
    }
    // "01 Chapter One" style (zero-padded, no separator)
    x = x.replace(/^0\d{1,2}\s+(?=[A-Za-z])/, '');
    return x.replace(/\s+/g, ' ').trim() || base(name);
  }
  function hasAudioDescendant(node) {
    if (!node) return false;
    for (const c of node.children || []) {
      if (c.type === 'folder') { if (hasAudioDescendant(c)) return true; }
      else if (kindFromName(c.name)) return true;
    }
    return false;
  }
  // Drop timestamp folders and folders with zero playable audio
  // (e.g. an empty "Books" subfolder) before grouping, so they can
  // never become books or skew sibling/series evidence. The root
  // the user picked is never pruned.
  function pruneTree(node) {
    if (!node || node.type !== 'folder') return node;
    const children = [];
    for (const c of node.children || []) {
      if (c.type === 'folder') {
        if (isTimestampFolder(c.name)) continue;
        if (!hasAudioDescendant(c)) continue;
        children.push(pruneTree(c));
      } else children.push(c);
    }
    return { ...node, children };
  }

  function base(n) {
    if (!n) return '';
    return n.trim().replace(/_/g, ' ')
      .replace(/\.(mp3|m4b|m4a|aac|flac|ogg|opus|wav|epub|kepub|pdf)$/i, '')
      .replace(/\s+/g, ' ').trim();
  }
  function norm(s) {
    return base(s).toLowerCase().replace(/&/g, ' and ')
      .replace(/['’‘`´]/g, '').replace(/[^a-z0-9 ]/g, ' ')
      .replace(/ +/g, ' ').trim();
  }
  function cleanTitleNoise(name) {
    let x = base(name);
    x = x.replace(/\s*[-–—]\s*(read by|narrated by|read|narrator)\b.*$/i, '');
    x = x.replace(/\s*\((read by|narrated by)[^)]*\)\s*$/i, '');
    x = x.replace(/\s+read by\s+.+$/i, '');
    x = x.replace(/^0+\s+(?=[A-Za-z])/, '');
    x = x.replace(/\s*[-–—]?\s*\d{2,3}\s*kbps(\s+stereo|\s+mono)?\s*$/i, '');
    return x.replace(/\s+/g, ' ').trim();
  }
  function isGenericRoot(name) {
    const x = norm(name);
    if (!x) return true;
    if (/^(my )?(files|audiobooks?|ebooks?|books|downloads?|library|media|audio|mp3|m4b)$/.test(x)) return true;
    if (/^.+ s (audiobooks|ebooks|books|files)$/.test(x)) return true;
    if (/^.+s (audiobooks|ebooks|books|files)$/.test(x)) return true;
    if (/^(audio|ebook|book) (files|library|collection)$/.test(x)) return true;
    return false;
  }
  function isGenericFolder(name) {
    return isGenericRoot(name) ||
      /^(mp3|m4b|m4a|flac|ogg|opus|vbr|cbr|lossless|hi res|\d+k|\d{2,3} kbps|stereo|mono)$/.test(norm(name));
  }
  function chapterFileParts(name) {
    if (!name) return null;
    const x = cleanTitleNoise(base(name));
    const seg = x.split(/\s+[-–—]\s+/);
    if (seg.length < 2 || seg.length > 4) return null;
    const baseTitle = seg[0].trim();
    if (baseTitle.length < 2 || isGenericRoot(baseTitle)) return null;
    const mid = seg[1].trim();
    let m = mid.match(/^(?:part|chapter|disc|cd|track|ch)\.?\s*0*(\d{1,4})$/i);
    let numStr = null;
    if (m) numStr = m[1];
    else if (/^0\d{1,3}$/.test(mid)) numStr = mid.replace(/^0+/, '');
    else if (/^\d{2,4}$/.test(mid) && parseInt(mid, 10) >= 10) numStr = mid;
    else return null;
    if (!numStr) numStr = '0';
    const chapter = seg.length >= 3 ? seg.slice(2).join(' - ').trim() : '';
    if (/^book\s*\d+.*/i.test(chapter)) return null;
    return [baseTitle, numStr, chapter];
  }
  const isChapterPatternFile = n => chapterFileParts(n) !== null;

  const QUANTITY = new Set('years year men women days day hours hour minutes seconds ways things steps rules secrets habits laws principles lessons questions reasons signs words'.split(' '));
  function leadingOrderNumber(name) {
    const x = base(name);
    let m = x.match(/^(?:book|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\b/i);
    if (m) return parseFloat(m[1]);
    m = x.match(/^0*(\d{1,2})(?:\.(\d+))?\s*[-–—:.\)]\s*(.+)$/);
    if (m && m[3].trim().length >= 2) return parseFloat(m[1] + (m[2] ? '.' + m[2] : ''));
    m = x.match(/^(0\d|\d{1,2})\s+(.+)$/);
    if (m) {
      const rest = m[2].trim();
      if (QUANTITY.has(rest.split(/\s+/)[0].toLowerCase())) return 0;
      if (rest.length >= 2) return parseFloat(m[1]);
    }
    // "The Boxcar Children 02 - Surprise Island" / "Series #2 - Title"
    m = x.match(/^(.+?)\s+(?:book\s*)?#?\s*(0\d|\d{1,2}(?:\.\d+)?)\s*[-–—:]\s*(.+)$/i);
    if (m && parseFloat(m[2]) <= 99 && m[3].trim().length >= 2 &&
        !/^\d+(?:\.\d+)?\)?$/.test(m[3].trim()) &&
        !/\b(books|series)\s*\(?$/i.test(m[1].trim()) &&
        (m[1].trim().split(/\s+/).length >= 2 || /^0\d$/.test(m[2]) || /#|book/i.test(x.slice(m[1].length, m[1].length + 8))) &&
        !/^(chapter|part|disc|cd|track)\b/i.test(m[3].trim()) &&
        !/^(chapter|part|disc|cd|track|book|volume|vol|section|episode)$/i.test(m[1].trim()))
      return parseFloat(m[2]);
    return 0;
  }
  function stripLeadingOrder(name) {
    let x = base(name);
    if (leadingOrderNumber(x) <= 0) return x;
    x = x.replace(/^(?:book|volume|vol\.?|#)\s*\d+(?:\.\d+)?\s*[-–—:.]?\s*/i, '');
    x = x.replace(/^0*\d{1,2}(?:\.\d+)?\s*[-–—:.\)]\s*/, '');
    x = x.replace(/^(0\d|\d{1,2})\s+/, '');
    return x.trim();
  }
  const isNumberedBookFolder = n => leadingOrderNumber(n) > 0 && stripLeadingOrder(n).length >= 2;

  function cleanFolderName(name) {
    let x = base(name);
    x = x.replace(/\[[^\]]*\]/g, ' ');
    x = x.replace(/\((various artists|unabridged|abridged|audiobook|full cast|dramatised|dramatized|\d{4})\)/gi, ' ');
    x = x.replace(/\s*[-–—]?\s*\d{2,3}\s*kbps(\s+stereo|\s+mono)?\s*$/i, '');
    x = x.replace(/\s*[-–—]\s*(mp3|m4b|m4a|flac|aac|stereo|mono)\s*$/i, '');
    x = x.replace(/\s+(mp3|m4b|m4a|flac|aac)\s*$/i, '');
    return x.replace(/\s+/g, ' ').trim();
  }
  function personLike(s) {
    const x = cleanFolderName(s);
    if (!x || isGenericRoot(x)) return false;
    const w = x.split(/\s+/);
    if (w.length < 2 || w.length > 4) return false;
    for (const t of w) {
      if (/^(the|of|and|vs|a|an|in|on|to|for)$/i.test(t)) return false;
      if (!/^(\p{Lu}\.?)+$|^\p{Lu}[\p{L}'’.-]*(-\p{Lu}[\p{L}'’.-]*)*$/u.test(t)) return false;
    }
    return true;
  }
  function stripEditionTags(s) {
    let x = cleanFolderName(s);
    x = x.replace(/\s*[-–—:]?\s*(full cast( audio)?( editions?)?|audio editions?|dramatised( editions?)?|unabridged|abridged)\s*$/i, '');
    x = x.replace(/\s*[-–—:]?\s*(full|complete|entire)?\s*(series|collection|box set|saga|trilogy|quartet)\s*$/i, '');
    return x.replace(/\s+/g, ' ').trim();
  }
  function isBroadcasterName(name) {
    const x = norm(name);
    if (!x) return false;
    if (/^bbc( radio| audio)?( \d+)?$/.test(x)) return true;
    return /^(audible( studios)?|full cast|penguin audio|harperaudio|pottermore( publishing)?|random house audio|macmillan audio|hachette audio|simon schuster audio|scholastic audio|recorded books|blackstone audio|tantor audio|brilliance audio)$/.test(x);
  }
  function stripBroadcasterPrefix(name) {
    if (!name) return '';
    const x = base(name), seg = x.split(/\s+[-–—:]\s+/);
    if (seg.length >= 2 && isBroadcasterName(seg[0])) return seg.slice(1).join(' - ').trim();
    if (seg.length >= 2 && isBroadcasterName(seg[seg.length - 1])) return seg.slice(0, -1).join(' - ').trim();
    return x;
  }

  // Parent folder as series hint (mirrors meta.js cleanSeriesHint):
  // "The Boxcar Children Mysteries Books 0.5-25", "The Find-Outers
  // Series (Books 1-15) by Enid Blyton", "SPY SCHOOL SERIES".
  function cleanSeriesHint(raw) {
    if (!raw) return { series: '', author: '' };
    let x = cleanFolderName(raw);
    let author = '';
    const by = x.match(/\s+by\s+((?:\p{Lu}\.?\s*){0,3}\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,2})\s*$/u);
    if (by) { author = by[1].trim(); x = x.slice(0, by.index).trim(); }
    x = x.replace(/\s*[\[(][^\])]*\bbooks?\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?[^\])]*[\])]\s*/gi, ' ')
      .replace(/\s*[\[(]\s*$/, '')
      .replace(/\s*[-–—:]?\s*\bbooks?\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?\s*$/i, '')
      .replace(/\s*[-–—:]?\s*(complete|full|entire)?\s*(series|collection|box set|saga|trilogy|quartet)\s*$/i, '')
      .replace(/\s+/g, ' ').replace(/\s*[-–—:,]+$/, '').trim();
    if (x && x === x.toUpperCase() && /[A-Z]/.test(x))
      x = x.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
        .replace(/\bAnd\b/g, 'and').replace(/\bOf\b/g, 'of');
    if (/^(kids|my|maggie|audiobooks?|books|library|downloads?)\b/i.test(x) ||
        /^(chapter|part|disc|cd|track|book|volume|vol|section|episode)(\s*\d+(\.\d+)?)?$/i.test(norm(x))) x = '';
    return { series: x, author };
  }

  function seriesEvidence(seriesName, siblings) {
    if (!siblings) return true;
    let total = 0, numbered = 0, named = 0; const nums = new Set();
    const sn = norm(seriesName);
    for (const f of siblings) {
      if (!f || isGenericFolder(f)) continue;
      total++;
      if (isNumberedBookFolder(f)) { numbered++; nums.add(leadingOrderNumber(f)); }
      if (sn && norm(stripLeadingOrder(f)).includes(sn)) named++;
    }
    if (total < 2 || total > 200) return false;
    if (named >= 2 && numbered >= 1) return true;
    return numbered >= 2 && nums.size >= 2 && numbered >= Math.ceil(total * 0.6);
  }
  function parentSeriesAuthor(parent, siblings) {
    const p = cleanFolderName(parent);
    if (!p || isGenericRoot(p)) return ['', ''];
    const seg = p.split(/\s+[-–—]\s+/);
    if (seg.length >= 2 && isBroadcasterName(seg[0])) {
      const rest = stripEditionTags(seg.slice(1).join(' - ').trim());
      return seriesEvidence(rest, siblings) ? [rest, ''] : ['', ''];
    }
    if (seg.length >= 2 && isBroadcasterName(seg[seg.length - 1])) {
      const head = stripEditionTags(seg.slice(0, -1).join(' - ').trim());
      return seriesEvidence(head, siblings) ? [head, ''] : ['', ''];
    }
    if (seg.length >= 2) {
      const first = seg[0].trim(), rest = seg.slice(1).join(' - ').trim();
      const restClean = stripEditionTags(rest);
      const restGeneric = !restClean || /^(collection|series|mp3|m4b|audiobooks?|complete|full cast.*|audio editions?)$/.test(norm(rest));
      if (personLike(first)) {
        if (/full cast|audio edition/.test(norm(rest)))
          return seriesEvidence(stripEditionTags(first), siblings) ? [stripEditionTags(first), ''] : ['', ''];
        if (restGeneric) return ['', first];
        if (!seriesEvidence(restClean, siblings)) return ['', first];
        return [restClean, first];
      }
      if (restGeneric || /full cast|edition/.test(norm(rest)))
        return seriesEvidence(stripEditionTags(first), siblings) ? [stripEditionTags(first), ''] : ['', ''];
      return seriesEvidence(stripEditionTags(p), siblings) ? [stripEditionTags(p), ''] : ['', ''];
    }
    if (isBroadcasterName(p)) return ['', ''];
    let total = 0;
    if (siblings) for (const s of siblings) if (s && !isGenericFolder(s)) total++;
    if (seriesEvidence(stripEditionTags(p), siblings)) return [stripEditionTags(p), ''];
    if (personLike(p) && total <= 200) return ['', p];
    return ['', ''];
  }
  function seriesCodeTitle(name) {
    if (!name) return null;
    const x = base(name);
    let m = x.match(/^(?:[IVX]{1,4}\.\s*|\d{1,2}\.\s*)?([A-Z]{1,5})\s+(\d+(?:\.\d+)?)\s*[-–—]\s*(.+)$/);
    if (!m) m = x.match(/^(?:[IVX]{1,4}\.\s*)?([A-Z]{2,5})(\d+(?:\.\d+)?)\s*[-–—]\s*(.+)$/);
    if (!m) return null;
    const title = m[3].trim();
    if (title.length < 3) return null;
    if (title.split(/\s+/).length < 2 && title.length < 6) return null;
    if (isBroadcasterName(title)) return null;
    return [title, m[2]];
  }
  function parseAuthorTitle(name) {
    const chap = chapterFileParts(name);
    if (chap) return [chap[0], ''];
    const code = seriesCodeTitle(name);
    if (code) return [code[0], ''];
    let x = cleanTitleNoise(base(name).replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim());
    const stripped = stripBroadcasterPrefix(x);
    if (stripped !== x) return [stripLeadingOrder(stripped), ''];
    let m = x.match(/^(.+?)\s*\((?:19|20)\d\d\)\s+(.+)$/);
    if (m && personLike(m[1].trim())) return [stripLeadingOrder(m[2].trim()), m[1].trim()];
    x = cleanFolderName(x);
    x = x.replace(/^(chapter|part|disc|cd|track|ch)\.?\s*0*\d+(\.\d+)?\s*[-–—:]\s*/i, '');
    m = x.match(/^(.+?)\s+by\s+((?:\p{Lu}\.?\s*){0,3}\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,2})$/u);
    if (m && m[1].trim().split(/\s+/).length >= 2) return [stripLeadingOrder(m[1].trim()), m[2].trim()];
    m = x.match(/^((?:\p{Lu}\.\s*){1,3}\p{Lu}[\p{L}'’.-]+)\s+(.+)$/u);
    if (m && m[2].trim().split(/\s+/).length >= 2) return [stripLeadingOrder(m[2].trim()), m[1].trim()];
    m = x.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (m && personLike(m[1].trim())) {
      const rest = m[2].trim();
      if (stripEditionTags(rest) && !/^(collection|series|mp3|m4b)$/.test(norm(rest)))
        return [stripLeadingOrder(rest), m[1].trim()];
    }
    return [stripLeadingOrder(x), ''];
  }
  function isTrackFileName(name) {
    if (isChapterPatternFile(name)) return true;
    const x = base(name), lx = x.toLowerCase();
    if (/^\d{1,4}$/.test(x)) return true;
    if (/^\d{1,3}\s*[-–—]\s*\d{1,3}$/.test(x)) return true;
    if (/\b\d{1,3}\s*[-–—]\s*\d{1,3}$/.test(lx)) return true;
    if (/^(part|chapter|disc|cd|track|ch)\.?\s*0*\d+/.test(lx)) return true;
    if (/^0\d{1,2}\b/.test(x)) return true;
    if (/^\d{1,3}\s*[-–—:.\)]\s*.+/.test(x)) return true;
    if (/^\d{1,3}\s+\S+/.test(x) && leadingOrderNumber(x) > 0 &&
        stripLeadingOrder(x).split(/\s+/).length <= 3) return true;
    return false;
  }
  function isNonBookTrackName(name) {
    if (!name) return false;
    let x = base(name).toLowerCase();
    x = x.replace(/^0*\d{1,3}\s*[-–—:.\)]?\s*/, '').replace(/\s*[-–—:]\s*0*\d{1,3}$/, '');
    if (/^(post[- ]?)?(prologue|epilogue|intro|introduction|outro|credits?|opening credits|closing credits|preface|afterword|foreword|interlude|appendix)$/.test(x)) return true;
    if (/^(part|chapter|disc|cd|track|ch)\.?\s*0*\d+(\.\d+)?$/.test(x)) return true;
    const seg = x.split(/\s+[-–—:]\s+/);
    if (seg.length >= 2) {
      const last = seg[seg.length - 1].trim(), first = seg[0].trim();
      if (/^(post[- ]?)?(prologue|epilogue|intro|introduction|outro|credits?)$/.test(last)) return true;
      if (/^(chapter|part|disc|cd|track|ch)\.?\s*0*\d+$/.test(first) &&
          /^(post[- ]?)?(prologue|epilogue|intro|outro)$/.test(last)) return true;
    }
    return false;
  }
  function distinctBookMarkers(files) {
    const nums = new Set();
    for (const f of files || []) {
      const m = base(f).match(/\bbook\s*0*(\d+(?:\.\d+)?)\b/i);
      if (m) { nums.add(parseFloat(m[1])); continue; }
      // "Series 02 - Volume" / "Volume (Series, Book 2)" / "Series #2 - Volume"
      const n = leadingOrderNumber(f);
      if (n > 0 && /\s[-–—:]\s/.test(base(f)) && !/^\d/.test(base(f))) nums.add(n);
      const paren = base(f).match(/\([^()]+(?:,|\s)(?:book|#)\s*(\d+)\)\s*$/i);
      if (paren) nums.add(parseFloat(paren[1]));
    }
    return nums.size;
  }
  function chapterDominated(files) {
    if (!files || !files.length) return false;
    if (distinctBookMarkers(files) >= 2) return false;
    let real = 0, marked = 0;
    for (const f of files) {
      if (!f) continue;
      real++;
      if (isNonBookTrackName(f)) { marked++; continue; }
      const lx = base(f).toLowerCase();
      if (/\b(chapter|part|disc|cd|track|ch)\.?\s*0*\d+\b/.test(lx) || isTrackFileName(f)) marked++;
    }
    return real >= 3 && marked >= Math.ceil(real * 0.5);
  }
  function isLooseCollectionFiles(groupName, files) {
    if (!groupName || isNumberedBookFolder(groupName) || !files) return false;
    // "01 - Series Name / 02 - Volume Title" in the series folder:
    // Book 1 carries the series name, so these are books, not chapters.
    {
      const g = norm(stripEditionTags(cleanFolderName(groupName)));
      const titles = new Set((files || []).filter(Boolean)
        .map(f => norm(stripLeadingOrder(cleanTitleNoise(f)))));
      const numbered = (files || []).filter(f => f && leadingOrderNumber(f) > 0).length;
      const multi = [...titles].filter(t => t.split(' ').length >= 2).length;
      if (g && titles.size >= 3 && titles.has(g) &&
          numbered >= Math.ceil(titles.size * 0.6) &&
          multi >= Math.ceil(titles.size * 0.6)) return true;
    }
    if (chapterDominated(files)) return false;
    const bases = new Map(); let chap = 0, total = 0;
    for (const f of files) {
      if (!f) continue; total++;
      const cp = chapterFileParts(f);
      if (cp) { chap++; bases.set(norm(cp[0]), (bases.get(norm(cp[0])) || 0) + 1); }
    }
    if (total >= 2 && chap >= 2 && chap >= total * 0.5 && bases.size === 1) return false;
    let real = 0, tracks = 0; const titles = new Set();
    for (const f of files) {
      if (!f || isNonBookTrackName(f)) continue;
      if (/\b(intro|outro|credits?)\b/.test(base(f).toLowerCase())) continue;
      real++; if (isTrackFileName(f)) tracks++;
      titles.add(norm(stripLeadingOrder(cleanTitleNoise(f))));
    }
    if (real >= 2 && titles.size >= 2 && tracks < real * 0.5) return true;
    // Distinct numbered books ("Book 2 - Title", "Series 02 - Title",
    // "Title (Series, Book 2)") are a collection, not chapters.
    if (real >= 2 && distinctBookMarkers(files) >= 2) return true;
    // "01 - Title" files where one title is the folder name itself
    // (Book 1 named after the series) and the rest are distinct
    // multi-word titles: a series folder, not chapter files.
    if (real >= 3 && groupName) {
      const g = norm(stripEditionTags(cleanFolderName(groupName)));
      const numbered = (files || []).filter(f => f && leadingOrderNumber(f) > 0);
      const multi = [...titles].filter(t => t.split(' ').length >= 2);
      if (g && titles.has(g) && numbered.length >= Math.ceil(real * 0.6) &&
          multi.length >= Math.ceil(real * 0.6)) return true;
    }
    return false;
  }
  function isLooseSeriesFile(groupName, seriesName, file) {
    if (!groupName || !seriesName || !seriesName.trim()) return false;
    if (isTrackFileName(file)) return false;
    if (isNumberedBookFolder(groupName)) return false;
    const g = norm(stripEditionTags(cleanFolderName(groupName))), ser = norm(seriesName);
    return g === ser || g.startsWith(ser + ' ') || ser.startsWith(g + ' ');
  }
  const isDiscFolder = n => !!n && /^(cd|disc|disk|part|chapter|ch|track|vol|volume)\s*\d+.*$/i.test(cleanFolderName(n));
  const isBookFolderName = n => !!n && (seriesIndexFromName(n) > 0 || /^book\s+\d+/i.test(cleanFolderName(n)));
  function seriesIndexFromName(n) {
    if (!n) return 0;
    const code = seriesCodeTitle(n);
    if (code) return parseFloat(code[1]);
    const x = cleanFolderName(n).replace(/\bBBC\s+Radio\s*#?\s*\d+\b/i, 'BBC Radio');
    let m = x.match(/\b(?:book|part|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\b/i);
    if (m) return parseFloat(m[1]);
    m = x.match(/^\s*0*(\d{1,3})(?:\.\d+)?\s*[-.:)]/);
    if (m) return parseFloat(m[1]);
    m = x.match(/^\s*0*(\d{1,3})\s+-\s+/);
    if (m) return parseFloat(m[1]);
    return leadingOrderNumber(x);
  }
  const GENERIC_PAT = /^(mp3|m4b|m4a|flac|ogg|opus|audio|audiobook|audiobooks|ebook|ebooks|files?|media|tracks?|chapters?|vbr|cbr|lossless|hi-?res|\d+k|.*\b\d{2,3}\s*kbps\b.*)$/i;
  // MainActivity.childContext: {groupName, groupKey, seriesName, parentKey}
  function childContext(name, childKey, groupName, groupKey, seriesName, hasDirectAudio, siblings, pendingAuthor) {
    if (groupName == null) {
      if (isGenericRoot(name) || GENERIC_PAT.test(cleanFolderName(name)))
        return [null, null, '', ''];
      return [name, childKey, seriesName || '', ''];
    }
    if (isDiscFolder(name)) return [groupName, groupKey, seriesName || '', ''];
    if (isGenericFolder(name)) return [groupName, groupKey, seriesName || '', ''];
    const psa = parentSeriesAuthor(groupName, siblings);
    const childSeries = psa[0];
    if (pendingAuthor) {
      if (psa[1] && childKey) pendingAuthor.set(childKey, psa[1]);
      else if (childKey) pendingAuthor.delete(childKey);
    }
    if (!hasDirectAudio) return [name, childKey, childSeries, groupKey || ''];
    if (isBookFolderName(name) || isNumberedBookFolder(name))
      return [name, childKey, childSeries, groupKey || ''];
    return [groupName, groupKey, '', ''];
  }

  // Collection / omnibus ranges: "Magic Tree House Collection Books 1-8",
  // "Books 1 to 8", "Collection: Books 1–8". Android splits a loose
  // collection folder into separate books (isLooseCollectionFiles); a
  // single collection file becomes one series entry per book sharing
  // the file, so playback is never lost.
  const KNOWN_COLLECTION_TITLES = {
    'magic tree house': ['Dinosaurs Before Dark','The Knight at Dawn',
      'Mummies in the Morning','Pirates Past Noon','Night of the Ninjas',
      'Afternoon on the Amazon','Sunset of the Sabertooth','Midnight on the Moon',
      'Dolphins at Daybreak','Ghost Town at Sundown','Lions at Lunchtime',
      'Polar Bears Past Bedtime','Vacation Under the Volcano','Day of the Dragon King',
      'Viking Ships at Sunrise','Hour of the Olympics']
  };
  function collectionRange(name) {
    if (!name) return null;
    const x = cleanFolderName(name);
    let m = x.match(/\bbooks?\s*(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/i);
    if (!m) m = x.match(/\bcollection\b[^0-9]*(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/i);
    if (!m) return null;
    const from = parseInt(m[1], 10), to = parseInt(m[2], 10);
    if (!(to > from) || to - from > 30) return null;
    let series = x.slice(0, m.index)
      .replace(/\s*[-–—:]?\s*(collection|omnibus|box set|complete|full)?\s*$/i, '')
      .replace(/\s*[-–—:]\s*$/, '').trim();
    series = cleanSeriesHint(parseAuthorTitle(series)[0] || series).series;
    if (!series || isGenericRoot(series)) return null;
    return { from, to, count: to - from + 1, series };
  }
  function expandCollectionBook(b) {
    // A range in the parent folder alone ("(Books 1-15)") describes
    // the folder; it must not split every loose book inside it.
    const range = collectionRange(b.title) ||
      (b.tracks.length === 1 ? collectionRange(b.tracks[0].name) : null);
    if (!range) return [b];
    const known = KNOWN_COLLECTION_TITLES[norm(range.series)] || [];
    const mkTitle = n => known[n - 1] || (range.series + ' Book ' + n);
    if (b.tracks.length > 1) {
      // Multi-file collection: one series book per file, unless the
      // files are really chapters of one book.
      const parts = b.tracks.map((t, i) => {
        let title = stripLeadingOrder(parseAuthorTitle(t.name)[0]);
        title = title.replace(new RegExp('^' + range.series.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[-–—:]?\\s*', 'i'), '').trim();
        const no = leadingOrderNumber(t.name) || seriesIndexFromName(t.name) || (range.from + i);
        return { t, title, no };
      });
      const chapterish = parts.some(p => !p.title || /^(chapter|part|disc|cd|track)\b/i.test(p.title) ||
        norm(p.title) === norm(range.series) || chapterFileParts(p.t.name));
      const distinct = new Set(parts.map(p => norm(p.title))).size;
      if (chapterish || distinct < 2) return [b];
      return parts.map(p => ({ ...b, id: b.id + '|book' + p.no,
        title: p.title, series: range.series, seriesNo: p.no,
        collectionPart: p.no, collectionOf: range.count,
        tracks: [{ ...p.t, label: p.title }] }));
    }
    if (b.tracks.length === 1) {
      const out = [];
      for (let n = range.from; n <= range.to; n++) {
        out.push({ ...b, id: b.id + '|book' + n, title: mkTitle(n),
          series: range.series, seriesNo: n,
          collectionPart: n, collectionOf: range.count,
          startFraction: (n - range.from) / range.count,
          tracks: [{ ...b.tracks[0],
            label: mkTitle(n) + ' (in collection file, books ' + range.from + '-' + range.to + ')' }] });
      }
      return out;
    }
    return [b];
  }
  const natural = (a, b) => a.name.localeCompare(b.name, 'en-GB', { numeric: true, sensitivity: 'base' });

  // Scan a nested tree: {name, type:'folder'|'file', id, children[]}
  // Mirrors pmWalk: depth cap 7, direct-audio detection, sibling folders,
  // loose-collection note, cover images in leaf folder.
  function scanTree(rawRoot) {
    const rootNode = pruneTree(rawRoot);
    const items = [], looseGroups = new Set(), covers = new Map(), pendingAuthor = new Map();
    function walk(node, depth, groupName, groupKey, seriesName) {
      if (depth > 7) return;
      const children = node.children || [];
      const audioFiles = children.filter(c => c.type !== 'folder' && kindFromName(c.name)).map(c => c.name);
      const hasAudio = audioFiles.length > 0;
      if (groupKey && isLooseCollectionFiles(groupName, audioFiles)) looseGroups.add(groupKey);
      const siblings = children.filter(c => c.type === 'folder').map(c => c.name);
      for (const c of children) {
        if (c.type === 'folder') {
          const cc = childContext(c.name, c.id || c.name, groupName, groupKey, seriesName, hasAudio, siblings, pendingAuthor);
          walk(c, depth + 1, cc[0], cc[1], cc[2]);
        } else if (isImage(c.name)) {
          if (groupKey && !covers.has(groupKey)) covers.set(groupKey, c);
          else if (!groupKey && node.id && !covers.has(node.id)) covers.set(node.id, c);
        } else if (kindFromName(c.name)) {
          items.push({ name: c.name, id: c.id || c.name, groupName, groupKey, seriesName: seriesName || '',
                       authorHint: groupKey ? (pendingAuthor.get(groupKey) || '') : '' });
        }
      }
    }
    walk(rootNode, 0, null, null, '');
    // Group items into books.
    const books = new Map();
    for (const it of items) {
      let key;
      const chap = chapterFileParts(it.name);
      if (!it.groupKey || looseGroups.has(it.groupKey) || isLooseSeriesFile(it.groupName, it.seriesName, it.name))
        key = 'file|' + it.id;
      else if (chap && !/^\d+$/.test(chap[0]) && !isNumberedBookFolder(it.groupName) && isLooseCollectionFiles(it.groupName, [it.name]) === false &&
               distinctBookMarkers([it.name]) === 0 && norm(chap[0]) !== norm(stripLeadingOrder(it.groupName)))
        key = it.groupKey + '|chap|' + norm(chap[0]);
      else key = 'group|' + it.groupKey;
      if (!books.has(key)) books.set(key, { key, groupName: it.groupName, groupKey: it.groupKey,
        series: it.seriesName, authorHint: it.authorHint, tracks: [] });
      books.get(key).tracks.push(it);
    }
    const out = [];
    for (const b of books.values()) {
      b.tracks.sort(natural);
      const first = b.tracks[0];
      let title, author = b.authorHint || '';
      const single = b.tracks.length === 1;
      if (b.groupName && !single) {
        const at = parseAuthorTitle(b.groupName);
        title = at[0]; if (!author) author = at[1];
      } else if (b.groupName && single && isTrackFileName(first.name) &&
                 !b.key.startsWith('file|')) {
        // One track file inside its own book folder: folder is the title.
        // (Loose collection files keep their own file title instead.)
        const at = parseAuthorTitle(b.groupName);
        title = at[0]; if (!author) author = at[1];
      } else {
        const at = parseAuthorTitle(first.name);
        title = at[0]; if (!author) author = at[1];
        if (b.groupName && isNumberedBookFolder(b.groupName)) {
          const gt = parseAuthorTitle(b.groupName);
          if (gt[0] && norm(gt[0]) !== norm(title)) title = gt[0];
        }
      }
      const chap = chapterFileParts(first.name);
      if (chap && b.tracks.length > 1 && (!b.groupName || norm(chap[0]) === norm(title))) title = chap[0];
      const seriesNo = (b.groupName && seriesIndexFromName(b.groupName)) ||
        (seriesCodeTitle(first.name) ? parseFloat(seriesCodeTitle(first.name)[1]) : 0) ||
        leadingOrderNumber(first.name);
      const cover = (b.groupKey && covers.get(b.groupKey)) || null;
      out.push({
        id: b.key, title: title || base(first.name), author, series: b.series || '',
        seriesNo: seriesNo || 0, groupName: b.groupName || '',
        coverId: cover ? (cover.id || cover.name) : '', coverName: cover ? cover.name : '',
        tracks: b.tracks.map(t => ({ id: t.id, name: t.name,
          label: chapterFileParts(t.name)
            ? cleanChapterLabel(chapterFileParts(t.name)[2] || 'Chapter ' + chapterFileParts(t.name)[1])
            : cleanChapterLabel(t.name) }))
      });
    }
    // Loose books sharing one folder: if the folder is a series
    // (numbered/series-pattern books, a series/collection name, one
    // title matching the folder, or a non-person folder of 3+ books)
    // every book inherits it, with numbers from their names. An
    // author folder of standalones (person-like, unnumbered) does not.
    const byGroup = new Map();
    for (const b of out) {
      if (!b.groupName) continue;
      if (!byGroup.has(b.groupName)) byGroup.set(b.groupName, []);
      byGroup.get(b.groupName).push(b);
    }
    for (const [groupName, group] of byGroup) {
      if (group.length < 2 || isGenericFolder(groupName)) continue;
      const hint = cleanSeriesHint(groupName);
      const series = hint.series;
      if (!series || isGenericRoot(series)) continue;
      const numbered = group.filter(b => (b.seriesNo || 0) > 0 ||
        leadingOrderNumber(b.title) > 0 ||
        (b.tracks[0] && distinctBookMarkers([b.tracks[0].name]) > 0)).length;
      const titleIsGroup = group.some(b => norm(b.title) === norm(series));
      const authorIsGroup = group.some(b => b.author && norm(b.author) === norm(series));
      const namedSeries = (/\b(series|collection|box set|saga)\b/i.test(groupName) ||
        /\bbooks?\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+/i.test(groupName)) && !personLike(series);
      if (authorIsGroup && !numbered) continue;
      if (!(numbered >= 2 || titleIsGroup || namedSeries ||
            (!personLike(series) && group.length >= 3))) continue;
      for (const b of group) {
        if (hint.author && !b.author) b.author = hint.author;
        if (!b.series) b.series = series;
        if (!b.seriesNo) b.seriesNo = leadingOrderNumber(b.title) ||
          (b.tracks[0] ? seriesIndexFromName(b.tracks[0].name) : 0) || 0;
      }
    }
    const expanded = out.flatMap(expandCollectionBook);
    expanded.sort((a, b) =>
      (a.series || '').localeCompare(b.series || '') ||
      (a.seriesNo - b.seriesNo) || a.title.localeCompare(b.title));
    return expanded;
  }
  return { base, norm, cleanTitleNoise, cleanFolderName, isGenericRoot, isGenericFolder,
    chapterFileParts, isChapterPatternFile, leadingOrderNumber, stripLeadingOrder,
    isNumberedBookFolder, personLike, stripEditionTags, parentSeriesAuthor,
    parseAuthorTitle, isTrackFileName, isNonBookTrackName, chapterDominated,
    isLooseCollectionFiles, isLooseSeriesFile, seriesCodeTitle, seriesIndexFromName,
    childContext, scanTree, cleanSeriesHint, kindFromName, isImage, collectionRange, expandCollectionBook,
    isTimestampFolder, cleanChapterLabel, hasAudioDescendant, pruneTree };
});
