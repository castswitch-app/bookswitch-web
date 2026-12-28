'use strict';
/* BookSwitch Audiobooks (web) — audiobooks only, Premiumize source.
   Premiumize REST shapes mirror Android MainActivity:
   GET https://www.premiumize.me/api/folder/list[?id=]&apikey=
     -> {status:'success', content:[{id,name,type:'folder'|'file'}]}
   GET https://www.premiumize.me/api/item/details?id=&apikey=
     -> {status:'success', link|stream_link|url|download_link, name}
   Key + progress live only in this browser's localStorage. */
const $ = id => document.getElementById(id);
const store = {
  get k() { return localStorage.getItem('pm_apikey') || ''; },
  set k(v) { v ? localStorage.setItem('pm_apikey', v) : localStorage.removeItem('pm_apikey'); },
  get folder() { try { return JSON.parse(localStorage.getItem('pm_folder') || 'null'); } catch { return null; } },
  set folder(v) { localStorage.setItem('pm_folder', JSON.stringify(v)); },
  get progress() { try { return JSON.parse(localStorage.getItem('progress') || '{}'); } catch { return {}; } },
  set progress(v) { localStorage.setItem('progress', JSON.stringify(v)); },
  get library() { try { return JSON.parse(localStorage.getItem('library') || '[]'); } catch { return []; } },
  set library(v) { localStorage.setItem('library', JSON.stringify(v)); },
};
let books = store.library, current = null, trackIdx = 0, sleepAt = 0, demo = false;
const audio = $('audio');
const linkCache = new Map();

async function pmApi(path) {
  const sep = path.includes('?') ? '&' : '?';
  const r = await fetch('https://www.premiumize.me/api/' + path + sep + 'apikey=' + encodeURIComponent(store.k));
  const j = await r.json();
  if (j.status !== 'success') throw new Error(j.message || 'Premiumize API error — check API key/PIN');
  return j;
}
async function pmResolve(id) {
  if (linkCache.has(id)) return linkCache.get(id);
  const j = await pmApi('item/details?id=' + encodeURIComponent(id));
  let link = j.link || j.stream_link || j.url || j.download_link || '';
  if (link.startsWith('//')) link = 'https:' + link;
  if (!/^https?:\/\//.test(link)) throw new Error('Premiumize gave no stream link for this file');
  linkCache.set(id, link);
  return link;
}
// Recursive folder walk -> nested tree for scanner.scanTree (depth cap 7, as Android)
async function pmTree(folderId, name, depth) {
  const j = await pmApi('folder/list' + (folderId ? '?id=' + encodeURIComponent(folderId) : ''));
  const node = { name, type: 'folder', id: folderId || 'root', children: [] };
  for (const x of j.content || []) {
    if (!x.id || !x.name) continue;
    if (x.type === 'folder') {
      if (depth < 7) node.children.push(await pmTree(x.id, x.name, depth + 1));
    } else node.children.push({ name: x.name, type: 'file', id: x.id });
  }
  return node;
}
async function scan() {
  const f = store.folder;
  if (!f) return showSetup();
  $('status').textContent = 'Scanning your audiobooks…';
  try {
    const tree = await pmTree(f.id, f.name, 0);
    books = BookSwitchScanner.scanTree(tree);
    // Resolve cover images (leaf-folder cover.jpg etc.)
    for (const b of books) if (b.coverId) { try { b.coverUrl = await pmResolve(b.coverId); } catch {} }
    store.library = books;
    $('status').textContent = books.length + ' audiobooks';
    render();
  } catch (e) {
    $('status').textContent = 'Scan failed: ' + e.message +
      ' (if this mentions CORS/network, Premiumize may be blocking browser calls — see README)';
  }
}
// ---- Folder picker ----
let pickStack = [{ id: '', name: 'Premiumize' }];
async function showPicker() {
  $('folderPicker').hidden = false;
  const cur = pickStack[pickStack.length - 1];
  $('folderPath').textContent = pickStack.map(p => p.name).join(' / ');
  $('folderList').innerHTML = 'Loading…';
  try {
    const j = await pmApi('folder/list' + (cur.id ? '?id=' + encodeURIComponent(cur.id) : ''));
    $('folderList').innerHTML = '';
    for (const x of (j.content || []).filter(x => x.type === 'folder')) {
      const b = document.createElement('button');
      b.textContent = '📁 ' + x.name;
      b.onclick = () => { pickStack.push({ id: x.id, name: x.name }); showPicker(); };
      $('folderList').appendChild(b);
    }
    if (!$('folderList').children.length) $('folderList').textContent = 'No subfolders here.';
  } catch (e) { $('setupMsg').textContent = 'Could not connect: ' + e.message; }
}
$('connectBtn').onclick = () => {
  store.k = $('apikey').value.trim();
  if (!store.k) { $('setupMsg').textContent = 'Paste the API key / PIN first.'; return; }
  pickStack = [{ id: '', name: 'Premiumize' }]; showPicker();
};
$('folderUpBtn').onclick = () => { if (pickStack.length > 1) pickStack.pop(); showPicker(); };
$('useFolderBtn').onclick = () => {
  const cur = pickStack[pickStack.length - 1];
  store.folder = cur; $('setup').hidden = true; $('rescanBtn').hidden = false; scan();
};
$('disconnectBtn').onclick = () => {
  store.k = ''; localStorage.removeItem('pm_folder'); localStorage.removeItem('library');
  books = []; render(); $('setupMsg').textContent = 'Disconnected. Key cleared from this browser.';
};
function showSetup() { $('setup').hidden = false; $('apikey').value = store.k; }
$('settingsBtn').onclick = () => { $('setup').hidden = !$('setup').hidden; $('apikey').value = store.k; };
$('rescanBtn').onclick = scan;

// ---- Library ----
function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function render() {
  const q = $('search').value.trim().toLowerCase();
  const prog = store.progress;
  const list = books.filter(b => !q || (b.title + ' ' + b.author + ' ' + b.series).toLowerCase().includes(q));
  const grid = $('grid'); grid.innerHTML = '';
  let lastSeries = null;
  for (const b of list) {
    if (b.series && b.series !== lastSeries) {
      lastSeries = b.series;
      const h = document.createElement('h2'); h.className = 'series-head'; h.textContent = b.series;
      grid.appendChild(h);
    }
    const card = document.createElement('button'); card.className = 'card';
    const p = prog[b.id];
    card.innerHTML = `<div class="cover" ${b.coverUrl ? `style="background-image:url('${b.coverUrl.replace(/'/g, '')}')"` : ''}>${b.coverUrl ? '' : '🎧'}</div>
      <h3></h3><p class="au"></p><p>${b.seriesNo ? 'Book ' + b.seriesNo + ' · ' : ''}${b.tracks.length} chapter${b.tracks.length === 1 ? '' : 's'}</p>
      ${p && p.frac > 0.01 && p.frac < 0.99 ? `<div class="progress"><i style="width:${Math.round(p.frac * 100)}%"></i></div>` : ''}`;
    card.querySelector('h3').textContent = b.title;
    card.querySelector('.au').textContent = b.author || 'Unknown author';
    card.onclick = () => openBook(b);
    grid.appendChild(card);
  }
  if (!list.length) grid.innerHTML = '<p>No audiobooks yet. Grown-ups: connect Premiumize and pick the audiobooks folder.</p>';
}
$('search').oninput = render;

// ---- Player ----
async function openBook(b) {
  current = b;
  const p = store.progress[b.id] || {};
  trackIdx = Math.min(p.track || 0, b.tracks.length - 1);
  $('library').hidden = true; $('player').hidden = false;
  $('nowTitle').textContent = b.title;
  $('nowAuthor').textContent = (b.author || '') + (b.series ? ' · ' + b.series + (b.seriesNo ? ' Book ' + b.seriesNo : '') : '');
  $('nowCover').style.backgroundImage = b.coverUrl ? `url('${b.coverUrl}')` : '';
  $('nowCover').textContent = b.coverUrl ? '' : '🎧';
  renderTracks();
  await loadTrack(trackIdx, p.pos || 0, false);
}
function renderTracks() {
  const el = $('trackList'); el.innerHTML = '';
  current.tracks.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'track' + (i === trackIdx ? ' current' : '');
    b.textContent = (i + 1) + '. ' + t.label;
    b.onclick = () => loadTrack(i, 0, true);
    el.appendChild(b);
  });
  $('nowTrack').textContent = 'Chapter ' + (trackIdx + 1) + ' of ' + current.tracks.length +
    ' — ' + current.tracks[trackIdx].label;
}
async function loadTrack(i, pos, autoplay) {
  trackIdx = i; renderTracks();
  if (demo) { $('nowTrack').textContent += ' (demo — connect Premiumize to listen)'; return; }
  try {
    audio.src = await pmResolve(current.tracks[i].id);
    audio.addEventListener('loadedmetadata', () => { if (pos) audio.currentTime = pos; }, { once: true });
    if (autoplay) audio.play();
  } catch (e) { $('nowTrack').textContent = 'Could not load: ' + e.message; }
}
function saveProgress() {
  if (!current || demo) return;
  const prog = store.progress;
  const frac = current.tracks.length
    ? (trackIdx + (audio.duration ? audio.currentTime / audio.duration : 0)) / current.tracks.length : 0;
  prog[current.id] = { track: trackIdx, pos: audio.currentTime || 0, frac, at: Date.now() };
  store.progress = prog;
}
$('playBtn').onclick = () => audio.paused ? audio.play() : audio.pause();
audio.onplay = () => $('playBtn').textContent = '⏸';
audio.onpause = () => { $('playBtn').textContent = '▶'; saveProgress(); };
audio.ontimeupdate = () => {
  if (audio.duration) $('seek').value = Math.round(audio.currentTime / audio.duration * 1000);
  $('elapsed').textContent = fmt(audio.currentTime);
  $('remaining').textContent = audio.duration ? '-' + fmt(audio.duration - audio.currentTime) : '';
  if (sleepAt && Date.now() > sleepAt) { audio.pause(); sleepAt = 0; $('sleepBtn').textContent = '🌙 Sleep timer off'; }
  if (Math.floor(audio.currentTime) % 5 === 0) saveProgress();
};
audio.onended = () => { if (trackIdx + 1 < current.tracks.length) loadTrack(trackIdx + 1, 0, true); saveProgress(); };
$('seek').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; };
$('back30Btn').onclick = () => audio.currentTime = Math.max(0, audio.currentTime - 30);
$('fwd30Btn').onclick = () => audio.currentTime += 30;
$('prevBtn').onclick = () => trackIdx > 0 && loadTrack(trackIdx - 1, 0, true);
$('nextBtn').onclick = () => trackIdx + 1 < current.tracks.length && loadTrack(trackIdx + 1, 0, true);
const SPEEDS = [1, 1.25, 1.5, 0.75]; let speedIdx = 0;
$('speedBtn').onclick = () => {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  audio.playbackRate = SPEEDS[speedIdx];
  $('speedBtn').textContent = 'Speed ' + SPEEDS[speedIdx] + '×';
};
const SLEEPS = [0, 15, 30, 45, 60]; let sleepIdx = 0;
$('sleepBtn').onclick = () => {
  sleepIdx = (sleepIdx + 1) % SLEEPS.length;
  const m = SLEEPS[sleepIdx];
  sleepAt = m ? Date.now() + m * 60000 : 0;
  $('sleepBtn').textContent = m ? '🌙 Sleep in ' + m + ' min' : '🌙 Sleep timer off';
};
$('backBtn').onclick = () => { saveProgress(); $('player').hidden = true; $('library').hidden = false; render(); };

// ---- Demo library (synthetic, shows grouping without credentials) ----
$('demoBtn').onclick = () => {
  demo = true;
  const F = (name, children) => ({ name, type: 'folder', id: 'demo-' + name, children });
  const f = name => ({ name, type: 'file', id: 'demo-' + name });
  books = BookSwitchScanner.scanTree(F("Maggie's audiobooks", [
    F('J K Rowling - Harry Potter', [
      F("Book 01 - Philosopher's Stone", [f('01 - Chapter 1.mp3'), f('02 - Chapter 2.mp3')]),
      F('Book 02 - Chamber of Secrets', [f('01 - Chapter 1.mp3')]),
    ]),
    F('Katherine Rundell', [F('Impossible Creatures', [f('Impossible Creatures - 001 - The Archipelago.mp3'), f('Impossible Creatures - 002 - The Sphinx.mp3')])]),
  ]));
  $('setup').hidden = true; $('status').textContent = 'Demo library — connect Premiumize for real books';
  render();
};

// ---- Boot ----
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
if (store.k && store.folder) { $('rescanBtn').hidden = false; render(); scan(); }
else if (books.length) render();
else { render(); showSetup(); }
