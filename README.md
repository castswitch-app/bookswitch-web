# BookSwitch Web

The web version of BookSwitch: audiobooks in the browser (Chromebook,
phone, desktop), from a Premiumize folder you connect. Normal
BookSwitch logo; fresh installs default to Black & Cosmic Orange.
Maggie Moo Special (pastel retro purples/pinks/gold) remains in the
theme picker as a dedicated theme. Unlisted for now (noindex +
robots.txt).

**Audiobooks only.** Unlike the full BookSwitch app
(https://github.com/castswitch-app/BookSwitch) there are no ebooks or
reader, no read/listen pairing or sync, no Send to
Kobo/Kindle/e-reader, no local or Google Drive libraries
(Premiumize only), and no Android Auto. Library, progress and
downloads are stored only in this browser. A short disclaimer saying
this is shown once on first open.
Big covers, big play button, chapters, resume, sleep timer.

## Open on Chromebook
Serve this folder over http(s) or open `index.html`:
- Quick test: copy folder to Chromebook, open `index.html` in Chrome.
  (Service worker/PWA install needs http(s) or localhost; everything else works from file.)
- Better: host the folder anywhere static (GitHub Pages etc.), open in Chrome,
  then ⋮ → "Install BookSwitch Web" to pin it to the shelf like an app.
- Local server test: `python3 -m http.server 8000` in this folder.

## Connect Premiumize (Settings, once)
1. Tap **Settings**.
2. Paste Premiumize API key / PIN (premiumize.me → Account). Stored only in
   this browser's localStorage on this Chromebook; disconnect clears it.
3. Browse to ONE folder (e.g. "Kids' Audiobooks") → **Use this folder**.
   It scans exactly like the Android app (leaf-folder grouping, series
   evidence, chapter mp3s = one book, numbered books stay separate).

## How it mirrors Android
- `scanner.js` is a JS translation of `ScannerLogic.java` + MainActivity
  `childContext`/`pmWalk` grouping (depth cap 7, disc/generic folders,
  loose collections, cover.jpg in leaf folder).
- Premiumize REST: `folder/list[?id=]`, `item/details?id=` → `link`
  (fallback `stream_link`/`url`/`download_link`), same as `pmApi`/`pmResolve`.
- Android app untouched.

## Tests
`node tests/scanner.test.js` — Harry Potter numbered series, chapter mp3s,
loose collection, standalone, disc folders, author folder.

## Limitations / unverified
- **Premiumize live access not tested** (no credentials used). API shapes are
  from the Android code. If Premiumize blocks browser CORS calls, scanning
  will fail with a network error in Chrome — that would need a tiny proxy;
  the app says so on screen rather than pretending.
- m4b chapter markers inside a single file are not read (tracks = files,
  same as a multi-file book). No offline download, no metadata/cover lookup
  beyond cover images in the folder, no progress sync with phone.
- Progress/speed/sleep are per-browser localStorage.

## Metadata parity (28 Dec 2026)
meta.js ports Android MatchLogic/CoverMatchLogic + MainActivity matching:
Google Books, Open Library, iTunes audio+ebook, Audible UK/US in parallel;
volume-capped scoring, commentary exclusion, derivative down-rank, ISBN,
edition/narrator preservation, auto-apply only when safe, candidate dedupe
across sources, cover validation (>=80px) with fallback, library dedupe
(duplicate copies merge, distinct numbered volumes/editions never merge),
series detection incl. Narnia/Harry Potter order, Fix matches queue with
manual search / choose cover / edit title-author-series, Refresh metadata,
overrides + candidate cache in localStorage. Ebook features stripped.
Republish: index.html, app.js, scanner.js, meta.js (new), scanflow.js,
styles.css, manifest.webmanifest, sw.js (cache v3).

## Continue Listening + offline downloads (v8, 28 Dec 2026)
- `playback.js`: progress records {chapterIndex, currentTimeSeconds,
  durationSeconds, lastPlayedTimestamp} (+ legacy track/pos/frac/at kept in
  sync), saved every 5s while playing, on pause/seek/beforeunload/tab-hide.
  Continue Listening shelf above the library shelves (cover, chapter,
  time left, orange progress bar, one tap resumes exact chapter+time);
  last book restored to the mini-player after a refresh.
- `offline.js`: Download for offline on the player, per-chapter progress,
  green Downloaded badge on cards, Remove download, Offline / Downloaded
  filter pill next to Settings. Blobs + meta in IndexedDB
  (`bookswitch-offline`); playback prefers the downloaded copy.
  **CORS caveat:** Premiumize stream links are cross-origin — if the
  browser blocks reading them, the download fails with a clear on-screen
  message and streaming still works; a proxy would be needed to force it.
  Storage-quota errors also surface plainly.
- Scanner: timestamp/date-only folders (e.g. `2026-12-13 09 05 44`) and
  zero-audio folders are pruned before grouping (and never listed during
  the Premiumize walk); chapter labels strip leading `1.`/`01 -` prefixes.
- Manifest + service worker (cache v8, network-first, offline shell
  fallback) — installable standalone Chromebook app.
- Tests: `node tests/playback-offline.test.js` (40) plus scanner 31,
  meta 45, scanflow 14.
- Republish: index.html, app.js, scanner.js, meta.js, scanflow.js,
  playback.js (new), offline.js (new), styles.css, manifest.webmanifest,
  sw.js, logo/icons. Open `?v=8`.

## Browse + chapter finder + online chapters (v9, 28 Dec 2026)
- Tabs **Library | Series | Authors** (big pills under search). Series
  cards: cover stack, author, book count, progress; tap opens books in
  series order. Author cards: count + series count; tap opens series
  shelves then standalone. Search filters inside every view; Continue
  Listening, shelves and Offline filter unchanged.
- Chapter finder in the player: filter box (number or words), current
  chapter highlighted, tap jumps. Library search also finds chapter
  titles across books and opens at that chapter.
- `chapters.js`: single-file books get chapter metadata like Android —
  Audible catalog (UK/US) -> ASIN -> Audnexus exact start offsets;
  fallback Open Library table of contents with proportional starts
  (iTunes duration). Cached in localStorage (`chapter_cache`, negative
  results 7 days), background sweep + on open, never blocks playback,
  "Find chapters online" retry, clear no-chapters message. Tap seeks
  in-file (scaled if file duration differs slightly).
- Tests: browse 51, chapters 34, playback-offline 40, scanner 31,
  meta 45, scanflow 14 (215 total).
- Republish: index.html, app.js, browse.js (new), chapters.js (new),
  scanner.js, meta.js, scanflow.js, playback.js, offline.js,
  styles.css, manifest.webmanifest, sw.js, logo/icons. Open `?v=9`.

## Layout polish + theme cycler (v10, 28 Dec 2026)
- Player fits the Chromebook viewport: cover/title/meta tidy, description
  clamped to 3 lines with More/Less, action chips in one row, chapter
  finder + list scroll inside the page, seek + transport controls pinned
  in a sticky bottom bar (mini-player hidden while player is open).
- `themes.js` ports Android palettes exactly (FlagshipLogic.THEME_CYCLE /
  themeLabel / MIAMI_SUNSET + MainActivity.theme()): round contrast
  button in the header silently cycles the 27 flagship themes in tap
  order, in place (no re-render, scroll/playback preserved), persisted
  in localStorage `theme`, applied before first paint (no flash).
  Specialist themes Tile Gold, Aw-dible Amber, Smartypants Slate and
  Tile Neon are in the Settings picker, as on Android.
  Miami Vice Sunset gets its full gradient background.
- Tests: themes 107, browse 51, chapters 34, playback-offline 40,
  scanner 31, meta 45, scanflow 14 (322 total).
- Republish: index.html, app.js, themes.js (new), browse.js, chapters.js,
  scanner.js, meta.js, scanflow.js, playback.js, offline.js, styles.css,
  manifest.webmanifest, sw.js (cache v11), logo/icons. Open `?v=11`.

## v11 personal branding (28 Dec 2026, reverted in v16)
Temporarily renamed with teddy logo/icons and Maggie Moo Special as default theme, noindex/nofollow + robots.txt.

## v12 fixes (28 Dec 2026)
Tall chapter list (min-height 360px, smooth scroll, Now playing pill,
header Chapter X of Y updates immediately on select/change); single
global persistent audio element — navigating Library/Series/Authors/book
never reloads src or pauses the playing book; listening progress in
version-independent localStorage `bookswitch_listening_progress_v1`
keyed by stable author::title slug (migrated from legacy id-keyed
progress, never cleared on update/rescan, saved every 3s + pause +
visibilitychange + beforeunload); header pills wrap, no horizontal
overflow. Open `?v=12`. Tests: v12-fixes 29 + all previous suites.

## v13 Discover (28 Dec 2026)
Discover tab for children and teens: Top Kids (Apple top audiobooks
chart attempt, curated fallback), Ages 4–7, Ages 8–12, Teens,
Fantasy & Magic, Funny, Animals, Classics, Series Starters. Apple
Books (iTunes Search, GB) data cached 24h in localStorage
`discover_cache_v1`; covers/title/author/duration/genre, kid-safe
filter, owned-in-library badge + Listen now, tap detail with
description. No download/purchase links shown. Settings can add
their own named custom link templates ({title}/{author}/{query}
placeholders, generic, localStorage `discover_custom_links_v1`),
shown as buttons on Discover detail pages. Open `?v=13`.
Tests: discover 35 + all previous suites.

## v14 Mobile phone layout (28 Dec 2026)
Responsive <=700px: compact header (teddy+title, slim scrollable action
row, small theme button), compact tabs, Discover categories as horizontal
scroll chips, 2-column book cards with square covers, stacked full-width
detail/player, player controls fit phone width. Chromebook layout
unchanged. Open `?v=14`.

## v15 Home screen (28 Dec 2026)
Dedicated Home tab first (Home | Library | Series | Authors |
Discover), default landing. Shelves: Continue Listening (exact
resume), Recently Added, New to Try. `home.js`: first-seen date per
stable author::title slug in localStorage
`maggies_library_first_seen_v1` — existing library seeded as older
on first run/first scan, books appearing on later rescans dated then
(newest first, 30-day window, Added today/yesterday labels, retitles
carry their date via book-id alias). New to Try: no listening
progress, series Book 1s/standalones first with Start here badge,
order rotating daily. Search on Home searches books/chapters.
Open `index.html?v=15`. Tests: home 34 + all previous suites.
Republish: index.html, app.js, home.js (new), styles.css, sw.js
(cache v15) + all other root files.

## v16 BookSwitch Web rebrand (29 Dec 2026)
Back to the normal BookSwitch name ("BookSwitch Web") and logo/icons
everywhere (title, header, manifest, README). Fresh installs default
to Black & Cosmic Orange; Maggie Moo Special stays in the theme
picker/cycle as a dedicated theme and any already-chosen theme is
kept (no forced migration, no data wipe — progress/library storage
keys unchanged). First-open disclaimer (shown once, dismissed flag
`bookswitch_web_disclaimer_seen_v1`): audiobooks only from Premiumize;
no ebooks/reader, pairing/sync, e-reader sending, local/Drive
libraries or Android Auto vs the full app, with a GitHub link.
Open `index.html?v=16`. Tests: v16-rebrand + all previous suites.
Republish: all root files (cache v16).

## v17 Trending Kids (29 Dec 2026)
Discover gains a live **Trending Kids** shelf first: Apple Books GB
Top Audiobooks, Kids & Young Adults genre 50000044, chart order
preserved, 5s timeout, fallback to iTunes children search + curated
seeds deduped, kid-safe + summary-spam filtering, 6h cache (24h for
other shelves), Refresh/retry never blank. Owned badge, Listen now,
detail and grown-ups custom links unchanged. Branding, disclaimer,
Maggie Moo Special and progress keys unchanged.
Open `index.html?v=17`. Republish changed root files (cache v17):
index.html, app.js, discover.js, sw.js, manifest.webmanifest,
README.md, bookswitch-audiobooks.html.

## v18 Series matching + multi-select (30 Dec 2026)
- Fixed a 25-book collection (Boxcar Children) matching/grouping
  failure: "Series 02 - Volume", "Series #2 - Volume", "Volume
  (Series, Book 2)" and "Series Book 3: Volume" now split into
  series + number + clean volume title in scanner and metadata, so
  search/scoring uses the volume (was capped at 75%, never
  auto-applied). Series evidence no longer stops at 25 sibling
  folders; loose numbered/title-only books in a series folder inherit
  the series; author folders of standalones still do not. Known
  Boxcar Children order/author added alongside Narnia/Magic Tree
  House/Harry Potter. Fix matches retries once with a broader
  near-miss search instead of showing an empty picker.
- Multi-select in the library: **Select books**, tick many (or
  Select all shown), **Add to series** — pick an existing series or
  type a new name, book numbers are spotted from names and editable
  before saving. **Remove from series** for the same selection.
  Saved in overrides + library (survives reload/rescan, works
  offline); manual series is never undone by auto-detection.
- Open `index.html?v=18`. Republish changed root files (cache v18):
  index.html, app.js, scanner.js, meta.js, browse.js, styles.css,
  sw.js, manifest.webmanifest, README.md, bookswitch-audiobooks.html.
  Do not clear site data — library/progress/overrides keys unchanged.

## v19 Settings label (30 Dec 2026)
- "Grown-ups" button/heading renamed to **Settings** everywhere
  user-visible; function unchanged (same panel, same storage keys).
- Includes all v18 series-matching + multi-select fixes.
- Open `index.html?v=19`. Republish changed root files (cache v19):
  README.md, app.js, bookswitch-audiobooks.html, browse.js,
  index.html, manifest.webmanifest, meta.js, scanner.js, styles.css,
  sw.js. Do not clear site data — library/progress/overrides keys
  unchanged.

## v20 Chapter-series regression fix (31 Dec 2026)
- "Chapter 01 - Title" / "Part 01 - Title" files are chapters, not a
  series called Chapter; generic series names are rejected and
  repaired on saved libraries (manual series untouched).
- A book folder named after the book is no longer its own series;
  Author - Title and Title by Author parse again.
- Overrides fall back to a unique title match so manual matches and
  covers survive the v19 title/series changes.
- Open `index.html?v=20`. Republish: README.md, app.js,
  bookswitch-audiobooks.html, browse.js, index.html,
  manifest.webmanifest, meta.js, scanner.js, styles.css, sw.js.
  Do not clear site data — library/progress/overrides keys unchanged.
