'use strict';
const $=id=>document.getElementById(id);
const PlaybackKey=(window.BookSwitchPlayback&&BookSwitchPlayback.PROGRESS_KEY)||'bookswitch_listening_progress_v1';
const store={get k(){return localStorage.getItem('pm_apikey')||''},set k(v){v?localStorage.setItem('pm_apikey',v):localStorage.removeItem('pm_apikey')},
get folder(){try{return JSON.parse(localStorage.getItem('pm_folder')||'null')}catch{return null}},set folder(v){localStorage.setItem('pm_folder',JSON.stringify(v))},
get progress(){try{return JSON.parse(localStorage.getItem('progress')||'{}')}catch{return{}}},set progress(v){localStorage.setItem('progress',JSON.stringify(v))},
get listeningProgress(){try{return JSON.parse(localStorage.getItem(PlaybackKey)||'{}')}catch{return{}}},set listeningProgress(v){localStorage.setItem(PlaybackKey,JSON.stringify(v))},
get library(){try{return JSON.parse(localStorage.getItem('library')||'[]')}catch{return[]}},set library(v){localStorage.setItem('library',JSON.stringify(v))},
get covers(){try{return JSON.parse(localStorage.getItem('covers')||'{}')}catch{return{}}},set covers(v){localStorage.setItem('covers',JSON.stringify(v))},
get overrides(){try{return JSON.parse(localStorage.getItem('meta_overrides')||'{}')}catch{return{}}},set overrides(v){localStorage.setItem('meta_overrides',JSON.stringify(v))},
get metaCache(){try{return JSON.parse(localStorage.getItem('meta_cache')||'{}')}catch{return{}}},set metaCache(v){localStorage.setItem('meta_cache',JSON.stringify(v))},
get coverOverrides(){try{return JSON.parse(localStorage.getItem('cover_overrides')||'{}')}catch{return{}}},set coverOverrides(v){localStorage.setItem('cover_overrides',JSON.stringify(v))},
get chapterCache(){try{return JSON.parse(localStorage.getItem('chapter_cache')||'{}')}catch{return{}}},set chapterCache(v){localStorage.setItem('chapter_cache',JSON.stringify(v))},
get discoverCache(){try{return JSON.parse(localStorage.getItem('discover_cache_v1')||'{}')}catch{return{}}},set discoverCache(v){localStorage.setItem('discover_cache_v1',JSON.stringify(v))},
get customLinks(){try{return JSON.parse(localStorage.getItem('discover_custom_links_v1')||'[]')}catch{return[]}},set customLinks(v){localStorage.setItem('discover_custom_links_v1',JSON.stringify(v))},
get firstSeen(){try{return JSON.parse(localStorage.getItem((window.BookSwitchHome&&BookSwitchHome.SEEN_KEY)||'maggies_library_first_seen_v1')||'null')}catch{return null}},set firstSeen(v){localStorage.setItem((window.BookSwitchHome&&BookSwitchHome.SEEN_KEY)||'maggies_library_first_seen_v1',JSON.stringify(v))}};
let books=(window.BookSwitchScan?BookSwitchScan.normalizeLibrary(store.library):store.library),current=null,trackIdx=0,sleepAt=0,demo=false,scanning=false;
let offlineOnly=false,offlineRecords=[],objectUrl='';const downloading=new Set();
let view='home',detail=null;
let selecting=false;const selectedIds=new Set();let visibleBooks=[]; // browse: home | library | series | authors | discover
let discoverCat='trending-kids',discoverItems=[],discoverLoading=false,discoverError='',discoverDetail=null,discoverGen=0;
const audio=$('audio'),linkCache=new Map();
let loadedKey='',loadedTrackId='',loadedSrc='',loadToken=0; // single persistent <audio> (in index.html, outside routing)
const Themes=window.BookSwitchThemes,Meta=window.BookSwitchMeta,Playback=window.BookSwitchPlayback,Offline=window.BookSwitchOffline,Browse=window.BookSwitchBrowse,Chapters=window.BookSwitchChapters,Discover=window.BookSwitchDiscover,Home=window.BookSwitchHome;
function applyCoverOverrides(list){const cov=store.coverOverrides;
 for(const b of list){const url=cov[Meta.stableBookId(b)]||cov[b.id];
  if(url){b.coverUrl=url;b.coverManual=true;}}return list;}
function applyOverrides(list){const ov=store.overrides;
 for(const b of list){let o=ov[b.id]||ov[Meta.stableBookId(b)];
  if(!o){const bt=Meta.norm(b.title||'');
   // v19 changed some titles/series, breaking stable ids: fall back
   // to a unique title match so manual matches/covers are preserved.
   const hits=Object.values(ov).filter(x=>x&&Meta.norm(x.title||'')===bt);
   if(hits.length===1)o=hits[0];}
  if(o)Object.assign(b,o);}
 return applyCoverOverrides(list);}
function applyChapterCache(list){const cache=store.chapterCache;
 for(const b of list){const c=cache[Meta.stableBookId(b)]||cache[b.id];
  if(c&&c.chapters&&c.chapters.length>1&&!b.metaChapters){
   b.metaChapters=c.chapters;b.chapterSource=c.source||'';
   b.chapterExact=!!c.exact;b.chapterDurationSec=c.durationSec||0;
   if(c.asin)b.asin=c.asin;}}
 return list;}
function tidy(list){return applyChapterCache(applyOverrides(Meta.dedupeBooks(list)));}
try{books=tidy(books);}catch(e){console.warn('tidy saved library',e);}
const savedBooks=books.slice();
// Progress: version-independent slug-keyed map; migrate legacy id-keyed
// records in, never clear on update/rescan. Newest record wins.
function migrateProgressStore(){try{const merged=Playback.migrateProgress(books,store.progress,store.listeningProgress);
 store.listeningProgress=merged;return merged;}catch(e){console.warn('progress migrate',e);return store.listeningProgress;}}
function progressForBook(b){return Playback.progressFor(b,store.listeningProgress)||Playback.progressFor(b,store.progress);}
function progressById(){const m={};for(const b of books){const pr=progressForBook(b);if(pr)m[b.id]=pr;}return m;}
migrateProgressStore();
// Recently Added: first-seen per stable slug. Existing library seeds
// as older on first run; books appearing on later rescans are dated
// then. Demo books are never tracked.
function trackFirstSeen(){if(demo||!Home||!books.length)return;
 try{const r=Home.trackFirstSeen(books,store.firstSeen,Date.now(),b=>Playback.stableKey(b));
  if(r.changed)store.firstSeen=r.seen;}catch(e){console.warn('first-seen',e);}}
trackFirstSeen();
async function fetchJson(url,ms=15000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
 try{const r=await fetch(url,{signal:c.signal});return await r.json();}
 catch(e){if(e.name==='AbortError'){const x=new Error('timed out');x.code='timeout';throw x;}throw e;}
 finally{clearTimeout(t);}}
async function pmApi(path){const sep=path.includes('?')?'&':'?';
 const j=await fetchJson('https://www.premiumize.me/api/'+path+sep+'apikey='+encodeURIComponent(store.k));
 if(j.status!=='success')throw new Error(j.message||'Premiumize API error — check API key/PIN');return j;}
async function pmResolve(id){if(linkCache.has(id))return linkCache.get(id);
 const j=await pmApi('item/details?id='+encodeURIComponent(id));
 let link=j.link||j.stream_link||j.url||j.download_link||'';
 if(link.startsWith('//'))link='https:'+link;
 if(!/^https?:\/\//.test(link))throw new Error('Premiumize gave no stream link for this file');
 linkCache.set(id,link);return link;}
async function scan(){const f=store.folder;if(!f)return showSetup();if(scanning)return;scanning=true;
 $('scanbar').hidden=false;$('retryBtn').hidden=true;$('scanfill').style.width='8%';
 $('scantext').textContent='Scanning… 0 folders, '+books.length+' books so far';
 $('status').textContent=books.length?books.length+' audiobooks (saved) — scanning…':'Scanning…';
 render();
 const started=Date.now();let lastFolders=0,lastFound=books.length;
 const heartbeat=setInterval(()=>{if(scanning)$('scantext').textContent=
   'Scanning… '+lastFolders+' folders checked, '+lastFound+' books found · '+
   Math.round((Date.now()-started)/1000)+'s';},1000);
 try{const res=await BookSwitchScan.scanLibrary({rootId:f.id,rootName:f.name,concurrency:6,timeoutMs:15000,
   deadlineMs:90000,listFolder:async id=>(await pmApi('folder/list'+(id?'?id='+encodeURIComponent(id):''))).content||[],
   scanTreeFn:t=>BookSwitchScanner.scanTree(t),skipFolder:n=>BookSwitchScanner.isTimestampFolder(n),
   onProgress:p=>{lastFolders=p.folders;if(p.partial&&p.partial.length){books=tidy(p.partial);migrateProgressStore();lastFound=books.length;render();}
     $('scantext').textContent='Scanning… '+p.folders+' folders checked, '+p.books+' books found'+(p.failed?' ('+p.failed+' folders skipped)':'');
     $('scanfill').style.width=Math.min(92,8+p.folders)+'%' ;}});
  const found=tidy(res.books);
  if(found.length){books=found;store.library=books;migrateProgressStore();trackFirstSeen();}
  else if(savedBooks.length){books=savedBooks;
   $('scantext').textContent='Scan found nothing new — showing your '+books.length+' saved audiobooks. Tap Rescan to retry.';
   $('retryBtn').hidden=false;$('status').textContent=books.length+' audiobooks (saved)';render();return;}
  $('scanfill').style.width='100%';
  $('scantext').textContent=books.length+' audiobooks · '+res.folders+' folders · '+Math.round((Date.now()-started)/1000)+'s'+(res.failed?' · '+res.failed+' folders could not be read':'');
  $('status').textContent=books.length+' audiobooks';render();enrichMeta();
  setTimeout(()=>{if(!scanning)$('scanbar').hidden=true;},4000);
 }catch(e){$('scantext').textContent='Scan stopped: '+BookSwitchScan.friendlyError(e)+(books.length?' Showing '+books.length+' books already found.':'');
  $('retryBtn').hidden=false;render();}
 finally{clearInterval(heartbeat);scanning=false;}}
$('retryBtn').onclick=scan;
// Metadata: full Android matching — dedupe, series/author detection,
// Google Books + Open Library + iTunes + Audible candidates, confidence
// scoring, auto-apply only when safe, Fix matches queue for the rest.
let enriching=false;
function saveOverride(b){const ov=store.overrides;
 ov[b.id]={title:b.title,author:b.author,series:b.series,seriesNo:b.seriesNo,
  narrator:b.narrator||'',edition:b.edition||'',desc:b.desc||'',isbn:b.isbn||'',
  year:b.year||0,durationMin:b.durationMin||0,coverUrl:b.coverUrl||'',
  coverManual:!!b.coverManual,conf:b.conf||0,userConfirmed:!!b.userConfirmed,
  matchedAuto:!!b.matchedAuto,matchSource:b.matchSource||'',matchWhy:b.matchWhy||'',
  titleManual:!!b.titleManual,authorManual:!!b.authorManual,seriesManual:!!b.seriesManual};
 store.overrides=ov;ov[Meta.stableBookId(b)]=ov[b.id];store.overrides=ov;
 if(b.coverManual&&b.coverUrl){const cov=store.coverOverrides;
  cov[Meta.stableBookId(b)]=b.coverUrl;cov[b.id]=b.coverUrl;store.coverOverrides=cov;}}
async function coverOk(url){if(!url)return false;
 return new Promise(res=>{const im=new Image();const t=setTimeout(()=>res(false),5000);
  im.onload=()=>{clearTimeout(t);res(im.naturalWidth>=80&&im.naturalHeight>=80);};
  im.onerror=()=>{clearTimeout(t);res(false);};im.src=url;});}
async function enrichMeta(force){if(enriching||demo)return;enriching=true;
 try{const cache=store.metaCache;
  const todo=books.filter(b=>force||Meta.needsBetterMatch(b)||!b.coverUrl);
  let done=0;
  await BookSwitchScan.pool(todo,4,async b=>{
   if(b.coverId&&!b.coverUrl){try{b.coverUrl=await pmResolve(b.coverId);}catch{}}
   if(!force&&!Meta.needsBetterMatch(b)){done++;return;}
   const key=b.id+'|'+Meta.norm(b.title);
   let cand=(!force&&cache[key])||null;
   if(!cand){try{cand=await Meta.fetchCandidates(b,null,fetchJson);}catch{cand=[];}
    if(cand.length){cache[key]=cand.slice(0,10);store.metaCache=cache;}}
   if(cand.length&&Meta.autoApplySafe(b,cand)){
    const prevCover=b.coverUrl,prevManual=b.coverManual;
    Meta.applyMatch(b,cand[0],false);
    if(b.coverUrl&&!(await coverOk(b.coverUrl))){
     // tiny/blank fetched cover: fall back to next valid candidate cover
     let fixed=false;
     for(const c of cand.slice(1,9)){if(c.cover&&await coverOk(c.cover)){
      b.coverUrl=c.cover;fixed=true;break;}}
     if(!fixed){b.coverUrl=prevCover;if(prevManual)b.coverManual=true;}}
    saveOverride(b);
   }else if(cand.length){b.suggest=cand[0];}
   applyCoverOverrides([b]);
   if(!b.coverUrl&&cand.length){
    for(const c of cand.slice(0,8)){if(c.cover&&c.conf>=60&&await coverOk(c.cover)){
     b.coverUrl=c.cover;break;}}}
   done++;render();
   $('status').textContent=books.length+' audiobooks · matching '+done+'/'+todo.length;});
  store.library=books;trackFirstSeen();render();chapterSweep();
  const need=books.filter(b=>Meta.needsBetterMatch(b)).length;
  $('status').textContent=books.length+' audiobooks'+(need?' · '+need+' need a better match':' · all matched');
 }finally{enriching=false;}}
$('refreshMetaBtn').onclick=()=>{localStorage.removeItem('meta_cache');enrichMeta(true);};
// Fix matches queue (Android batchFixMatches): one book at a time,
// candidates with confidence + why, manual search, choose cover, edit.
let fixQueue=[],fixIdx=0,fixBook=null,fixCand=[];
function updateFixBtn(){const need=books.filter(b=>Meta.needsBetterMatch(b)).length;
 $('fixBtn').hidden=!books.length;$('refreshMetaBtn').hidden=!books.length;
 $('selectBtn').hidden=!books.length;
 $('fixBtn').textContent=need?'Fix matches ('+need+')':'Fix matches';}
function openFix(queue){fixQueue=queue;fixIdx=0;$('fixModal').hidden=false;fixStep();}
function fixStep(){while(fixIdx<fixQueue.length&&!Meta.needsBetterMatch(fixQueue[fixIdx])
   &&fixQueue.length>1)fixIdx++;
 if(fixIdx>=fixQueue.length){$('fixModal').hidden=true;render();updateFixBtn();return;}
 fixBook=fixQueue[fixIdx];$('editBox').hidden=true;
 $('fixTitle').textContent='Fix matches — '+(fixIdx+1)+' of '+fixQueue.length;
 $('fixSub').textContent=fixBook.title+' · '+(fixBook.author||'Unknown author')
  +(fixBook.series?' · '+fixBook.series+(fixBook.seriesNo?' Book '+fixBook.seriesNo:''):'')
  +(fixBook.conf?' · match '+fixBook.conf+'%':'');
 $('fixQuery').value=Meta.defaultQuery(fixBook.title,
  Meta.stripQueryNoise(fixBook.title,fixBook.author),
  Meta.isBadAuthor(fixBook.author)?'':fixBook.author,false,fixBook.series);
 fixSearch();}
async function fixSearch(){const q=$('fixQuery').value.trim();
 $('fixStatus').textContent='Searching Google Books / Open Library / iTunes / Audible…';
 $('fixResults').innerHTML='';
 const isDefault=q===Meta.defaultQuery(fixBook.title,
  Meta.stripQueryNoise(fixBook.title,fixBook.author),
  Meta.isBadAuthor(fixBook.author)?'':fixBook.author,false,fixBook.series);
 try{fixCand=await Meta.fetchCandidates(fixBook,isDefault?null:q,fetchJson);
  if(!fixCand.length){
   const broad=Meta.normalizeQuery(Meta.stripQueryNoise(fixBook.title,'')
    .replace(/\b(book|volume|vol|part)\s*\d+\b/gi,' ').replace(/\b\d{1,2}\b/g,' ')
    +' '+(fixBook.series||''));
   if(broad&&broad!==q)fixCand=await Meta.fetchCandidates(fixBook,broad,fetchJson);}}
 catch(e){fixCand=[];$('fixStatus').textContent='Search failed — check connection and retry.';return;}
 $('fixStatus').textContent=fixCand.length?fixCand.length+' matches — tap the right one'
  :'No matches found — edit keywords and search again.';
 const el=$('fixResults');
 for(const c of fixCand.slice(0,12)){const b=document.createElement('button');b.className='cand';
  b.innerHTML=(c.cover?'<img alt="">':'<img alt="">')+'<span><span class="conf"></span> <strong></strong><small></small></span>';
  if(c.cover)b.querySelector('img').src=c.cover;
  b.querySelector('.conf').textContent=c.conf+'%';
  b.querySelector('strong').textContent=c.title;
  b.querySelector('small').textContent=[c.author,c.year||'',
   Meta.editionOf(c.title,c.subtitle),c.narrator?'narrated by '+c.narrator:'',
   c.seriesNo?'Book '+c.seriesNo:'',c.source,c.why].filter(Boolean).join(' · ');
  b.onclick=async()=>{Meta.applyMatch(fixBook,c,true);
   if(fixBook.coverUrl&&!(await coverOk(fixBook.coverUrl)))fixBook.coverUrl='';
   saveOverride(fixBook);books=tidy(books);store.library=books;
   fixIdx++;render();updateFixBtn();fixStep();};
  el.appendChild(b);}}
$('fixBtn').onclick=()=>{const q=books.filter(b=>Meta.needsBetterMatch(b));
 openFix(q.length?q:[...books]);};
$('fixOneBtn').onclick=()=>{if(current)openFix([current]);};
$('fixClose').onclick=()=>{$('fixModal').hidden=true;render();updateFixBtn();};
$('fixSkip').onclick=()=>{fixIdx++;fixStep();};
$('fixSearchBtn').onclick=fixSearch;
$('fixQuery').addEventListener('keydown',e=>{if(e.key==='Enter')fixSearch();});
$('fixCoverBtn').onclick=()=>{const el=$('fixResults');el.innerHTML='';
 const grid=document.createElement('div');grid.className='covergrid';
 const seen=new Set();
 for(const c of fixCand){if(!c.cover||seen.has(c.cover))continue;seen.add(c.cover);
  const b=document.createElement('button');
  b.innerHTML='<img alt=""><small></small>';b.querySelector('img').src=c.cover;
  b.querySelector('small').textContent=c.conf+'% · '+c.source;
  b.onclick=()=>{fixBook.coverUrl=c.cover;fixBook.coverManual=true;
   const cov=store.coverOverrides;cov[Meta.stableBookId(fixBook)]=c.cover;
   cov[fixBook.id]=c.cover;store.coverOverrides=cov;
   saveOverride(fixBook);books=tidy(books);store.library=books;render();
   if(current&&Meta.stableBookId(current)===Meta.stableBookId(fixBook)){current.coverUrl=c.cover;current.coverManual=true;openBook(current);}
   $('fixStatus').textContent='Cover saved.';};
  grid.appendChild(b);}
 el.appendChild(grid);
 $('fixStatus').textContent=seen.size?'Tap a cover to use it':'No covers in these results — search first.';};
function showEdit(b){fixBook=b;$('fixModal').hidden=false;$('editBox').hidden=false;
 $('fixTitle').textContent='Edit title/author';$('fixSub').textContent=b.title;
 $('editTitle').value=b.title;$('editAuthor').value=b.author||'';
 $('editSeries').value=b.series||'';$('editNo').value=b.seriesNo||'';}
$('fixEditBtn').onclick=()=>showEdit(fixBook);
$('editBtn').onclick=()=>{if(current)showEdit(current);};
$('editSave').onclick=()=>{const b=fixBook;if(!b)return;
 b.title=$('editTitle').value.trim()||b.title;b.titleManual=true;
 b.author=$('editAuthor').value.trim();b.authorManual=true;
 b.series=$('editSeries').value.trim();b.seriesNo=parseFloat($('editNo').value)||0;
 b.seriesManual=true;b.userConfirmed=true;b.conf=Math.max(90,b.conf||0);
 saveOverride(b);books=tidy(books);store.library=books;render();updateFixBtn();
 $('editBox').hidden=true;$('fixStatus').textContent='Saved.';
 if(current===b)openBook(b);};


// Multi-select: tick many books, add them to a new/existing series
// (numbers detected from names, editable), or remove from a series.
// Saved in meta_overrides + library, so it survives reload/rescan
// and works offline. seriesManual stops auto-detection undoing it.
function selectedBooks(){
 const ordered=[...visibleBooks,...books];
 const seen=new Set(),out=[];
 for(const b of ordered)if(selectedIds.has(b.id)&&!seen.has(b.id)){seen.add(b.id);out.push(b);}
 return out;}
function updateSelectUi(){
 document.body.classList.toggle('selecting',selecting);
 $('selectBar').hidden=!selecting;
 $('selectBtn').textContent=selecting?'Done selecting':'Select books';
 $('selectBtn').setAttribute('aria-pressed',String(selecting));
 $('selectCount').textContent=selectedIds.size+' selected';
 $('addSeriesBtn').disabled=!selectedIds.size;
 $('removeSeriesBtn').disabled=!selectedIds.size;}
function setSelecting(on){selecting=on;if(!on)selectedIds.clear();updateSelectUi();render();}
function toggleSelected(b){
 if(selectedIds.has(b.id))selectedIds.delete(b.id);else selectedIds.add(b.id);
 updateSelectUi();render();}
$('selectBtn').onclick=()=>setSelecting(!selecting);
$('selectDoneBtn').onclick=()=>setSelecting(false);
$('selectClearBtn').onclick=()=>{selectedIds.clear();updateSelectUi();render();};
$('selectAllBtn').onclick=()=>{for(const b of visibleBooks)selectedIds.add(b.id);
 updateSelectUi();render();};
function guessSeriesName(list){
 const counts=new Map();
 for(const b of list){for(const v of [b.series,b.groupName]){
  const name=(v||'').replace(/\s*[-–—:]?\s*(collection|series|box set)\s*$/i,'').trim();
  if(name&&!/^(kids|my|maggie)/i.test(name))counts.set(name,(counts.get(name)||0)+1);}}
 let best='',bestN=1;
 for(const [name,n] of counts)if(n>bestN){best=name;bestN=n;}
 return best;}
let seriesRows=[];
function renderSeriesRows(){
 const name=$('seriesName').value.trim();
 seriesRows=Browse.planSeriesAssignment(books,selectedBooks(),name);
 const el=$('seriesRows');el.innerHTML='';
 for(const row of seriesRows){
  const div=document.createElement('div');div.className='series-row';
  const info=document.createElement('div');
  const strong=document.createElement('strong');strong.textContent=row.book.title;info.appendChild(strong);
  const small=document.createElement('small');
  small.textContent=[row.book.author||'Unknown author',
   row.book.series?'now: '+row.book.series+(row.book.seriesNo?' Book '+row.book.seriesNo:''):'',
   row.detected?'number spotted from its name':''].filter(Boolean).join(' · ');
  info.appendChild(small);div.appendChild(info);
  const input=document.createElement('input');
  input.type='number';input.min='0';input.step='0.5';input.value=row.seriesNo;
  input.dataset.bookId=row.book.id;
  input.setAttribute('aria-label','Book number for '+row.book.title);
  div.appendChild(input);el.appendChild(div);}}
function openSeriesModal(){
 const list=selectedBooks();if(!list.length)return;
 $('seriesSub').textContent=list.length+' book'+(list.length===1?'':'s')+' selected';
 const pick=$('seriesPick');pick.innerHTML='<option value="">New series…</option>';
 for(const name of Browse.existingSeriesNames(books)){
  const o=document.createElement('option');o.value=name;o.textContent=name;pick.appendChild(o);}
 const guess=guessSeriesName(list);
 $('seriesName').value=guess;
 pick.value=Browse.existingSeriesNames(books).includes(guess)?guess:'';
 $('seriesStatus').textContent='';
 $('seriesModal').hidden=false;renderSeriesRows();
 $('seriesName').focus();}
$('addSeriesBtn').onclick=openSeriesModal;
$('seriesPick').onchange=()=>{if($('seriesPick').value)$('seriesName').value=$('seriesPick').value;
 renderSeriesRows();};
$('seriesName').addEventListener('input',()=>{
 const names=Browse.existingSeriesNames(books);
 $('seriesPick').value=names.includes($('seriesName').value.trim())?$('seriesName').value.trim():'';});
function closeSeriesModal(){$('seriesModal').hidden=true;}
$('seriesClose').onclick=closeSeriesModal;
$('seriesCancel').onclick=closeSeriesModal;
$('seriesSave').onclick=()=>{
 const name=$('seriesName').value.trim();
 if(!name){$('seriesStatus').textContent='Give the series a name first.';$('seriesName').focus();return;}
 const inputs=[...document.querySelectorAll('#seriesRows input')];
 let saved=0;
 for(const input of inputs){
  const b=books.find(x=>x.id===input.dataset.bookId);if(!b)continue;
  b.series=name;b.seriesNo=parseFloat(input.value)||0;b.seriesManual=true;
  saveOverride(b);saved++;}
 books=tidy(books);store.library=books;
 closeSeriesModal();selectedIds.clear();selecting=false;updateSelectUi();render();updateFixBtn();
 $('status').textContent=saved+' book'+(saved===1?'':'s')+' added to '+name;};
$('removeSeriesBtn').onclick=()=>{
 const list=selectedBooks();if(!list.length)return;
 for(const b of list){b.series='';b.seriesNo=0;b.seriesManual=true;saveOverride(b);}
 books=tidy(books);store.library=books;
 selectedIds.clear();selecting=false;updateSelectUi();render();updateFixBtn();
 $('status').textContent=list.length+' book'+(list.length===1?'':'s')+' removed from their series';};

// Offline downloads (IndexedDB): download, remove, badges, filter.
function offlineState(b){return Offline.stateFor(b,offlineRecords);}
async function loadOfflineIndex(){try{offlineRecords=await Offline.listMeta();}
 catch(e){offlineRecords=[];}render();if(current)updateDownloadUi();}
function updateDownloadUi(){if(!current)return;const st=offlineState(current);
 const btn=$('downloadBtn'),rm=$('removeDownloadBtn'),msg=$('downloadStatus');
 if(downloading.has(current.id)){btn.disabled=true;btn.textContent='Downloading…';}
 else if(st.complete){btn.disabled=true;btn.textContent='Downloaded • Offline ready';}
 else{btn.disabled=false;
  btn.textContent=st.partial?'Finish download ('+st.downloaded+' of '+st.total+')':'Download for offline';}
 rm.hidden=st.downloaded===0;
 msg.className=st.complete?'ready':'';
 if(!downloading.has(current.id))
  msg.textContent=st.complete?'Saved on this Chromebook — plays with no Wi-Fi.'
   :st.partial?st.downloaded+' of '+st.total+' chapters downloaded.':'';}
async function downloadBook(b){if(!b||demo||downloading.has(b.id))return;
 downloading.add(b.id);updateDownloadUi();
 const msg=$('downloadStatus');
 try{const have=new Set(offlineRecords.filter(r=>r.bookId===b.id).map(r=>r.key));
  const plan=Offline.planDownload(b,have);
  let done=plan.done.length;
  for(const item of plan.todo){
   msg.textContent='Downloading chapter '+(done+1)+' of '+plan.total+'…';
   const link=await pmResolve(item.track.id);
   let blob;
   try{const r=await fetch(link);if(!r.ok)throw new Error('HTTP '+r.status);
    blob=await r.blob();}
   catch(e){throw e;}
   if(!blob||!blob.size)throw new Error('Premiumize sent an empty file for chapter '+(item.index+1)+'.');
   const meta=await Offline.putTrack(b,item.track,blob);
   offlineRecords=offlineRecords.filter(r=>r.key!==meta.key).concat(meta);
   done++;render();}
  msg.textContent='Downloaded • Offline ready';
 }catch(e){msg.textContent=Offline.friendlyDownloadError(e);}
 finally{downloading.delete(b.id);updateDownloadUi();render();}}
$('downloadBtn').onclick=()=>downloadBook(current);
$('removeDownloadBtn').onclick=async()=>{if(!current)return;
 try{await Offline.removeBook(current.id,offlineRecords);
  offlineRecords=offlineRecords.filter(r=>r.bookId!==current.id);
  $('downloadStatus').textContent='Download removed.';
 }catch(e){$('downloadStatus').textContent=Offline.friendlyDownloadError(e);}
 updateDownloadUi();render();};
$('offlineBtn').onclick=()=>{offlineOnly=!offlineOnly;
 $('offlineBtn').setAttribute('aria-pressed',String(offlineOnly));render();};
// Folder picker
let pickStack=[{id:'',name:'Premiumize'}];
async function showPicker(){$('folderPicker').hidden=false;const cur=pickStack[pickStack.length-1];
 $('folderPath').textContent=pickStack.map(p=>p.name).join(' / ');$('folderList').textContent='Loading…';
 try{const j=await pmApi('folder/list'+(cur.id?'?id='+encodeURIComponent(cur.id):''));
  $('folderList').innerHTML='';
  for(const x of(j.content||[]).filter(x=>x.type==='folder')){const b=document.createElement('button');
   b.textContent=x.name;b.onclick=()=>{pickStack.push({id:x.id,name:x.name});showPicker();};$('folderList').appendChild(b);}
  if(!$('folderList').children.length)$('folderList').textContent='No subfolders here.';
 }catch(e){$('setupMsg').textContent='Could not connect: '+BookSwitchScan.friendlyError(e);}}
$('connectBtn').onclick=()=>{store.k=$('apikey').value.trim();
 if(!store.k){$('setupMsg').textContent='Paste the API key / PIN first.';return;}
 pickStack=[{id:'',name:'Premiumize'}];showPicker();};
$('folderUpBtn').onclick=()=>{if(pickStack.length>1)pickStack.pop();showPicker();};
$('useFolderBtn').onclick=()=>{store.folder=pickStack[pickStack.length-1];$('setup').hidden=true;$('rescanBtn').hidden=false;demo=false;scan();};
$('disconnectBtn').onclick=()=>{saveProgress();store.k=''; // listening progress deliberately keptlocalStorage.removeItem('pm_folder');localStorage.removeItem('library');books=[];render();
 $('setupMsg').textContent='Disconnected. Key cleared from this browser.';};
function showSetup(){$('setup').hidden=false;$('apikey').value=store.k;}
$('settingsBtn').onclick=()=>{$('setup').hidden=!$('setup').hidden;$('apikey').value=store.k;};
$('rescanBtn').onclick=scan;
// Theme quick button (Android contrast icon): silent cycle, in place,
// scroll + playback untouched. Specialist themes via Settings picker.
function syncThemeUi(){const t=Themes.current();
 $('themeBtn').title='Cycle theme colour \u2014 '+Themes.themeLabel(t);
 $('themeBtn').setAttribute('aria-label','Cycle theme colour, current '+Themes.themeLabel(t));
 if($('themeSelect').options.length)$('themeSelect').value=t;}
(function initThemes(){const sel=$('themeSelect');
 for(const t of Themes.ALL){const o=document.createElement('option');o.value=t;
  o.textContent=Themes.themeLabel(t)+(Themes.SPECIALIST.includes(t)?' (specialist)':'');
  sel.appendChild(o);}
 sel.onchange=()=>{Themes.apply(sel.value);syncThemeUi();};
 $('themeBtn').onclick=()=>{Themes.cycle();syncThemeUi();};
 syncThemeUi();})();
// Library: series shelves, continue listening, dedupe already in scan
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function card(b,cont,tag){const raw=progressForBook(b);
 const p=Playback.normalizeProgress(raw);const el=document.createElement('button');el.className='card';
 const frac=Playback.progressFrac(raw,(b.tracks||[]).length);
 const st=offlineState(b);
 el.innerHTML='<span class="pick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div class="cover"></div><h3></h3><p class="au"></p><span class="badge"></span>'+
  (st.complete?' <span class="badge offline">Downloaded \u2022 Offline ready</span>'
   :st.partial?' <span class="badge offline-partial">Downloaded '+st.downloaded+'/'+st.total+'</span>':'')+
  (cont?'<span class="continue-meta"></span>':'')+(tag?' <span class="badge home-tag"></span>':'')+
  (frac>0.001&&frac<0.99?'<div class="progress"><i style="width:'+Math.round(frac*100)+'%"></i></div>':'');
 const cov=el.querySelector('.cover');
 if(b.coverUrl)cov.style.backgroundImage="url('"+b.coverUrl.replace(/'/g,'')+"')";
 else cov.innerHTML='<span>'+(b.title||'?').trim().charAt(0).toUpperCase()+'</span>';
 el.querySelector('h3').textContent=b.title;
 el.querySelector('.au').textContent=b.author||'Unknown author';
 const chN=(b.metaChapters&&b.metaChapters.length>1)?b.metaChapters.length:(b.tracks||[]).length;
 el.querySelector('.badge').textContent=(b.seriesNo?'Book '+b.seriesNo+' \u00b7 ':'')+chN+' chapter'+(chN===1?'':'s')+(b.narrator?' \u00b7 '+b.narrator.split(',')[0]:'');
 if(tag)el.querySelector('.home-tag').textContent=tag;
 if(cont){const left=Playback.timeLeftLabel(b,raw);
  el.querySelector('.continue-meta').textContent=
   Playback.chapterLabel(b,raw)+(left?' \u00b7 '+left:'');}
 if(!visibleBooks.some(x=>x.id===b.id))visibleBooks.push(b);
 el.classList.toggle('selected',selectedIds.has(b.id));
 el.setAttribute('aria-pressed',String(selectedIds.has(b.id)));
 el.onclick=()=>{if(selecting){toggleSelected(b);return;}openBook(b,!!cont);};return el;}
function shelfInto(grid,name,items){const h=document.createElement('h2');h.className='shelf';
 h.textContent=name;grid.appendChild(h);
 const g=document.createElement('div');g.className='grid';
 items.forEach(b=>g.appendChild(card(b)));grid.appendChild(g);}
function stackEl(covers,initial){const st=document.createElement('div');st.className='stack';
 const list=covers&&covers.length?covers.slice(0,3):[null];
 list.forEach((url,i)=>{const d=document.createElement('div');d.className='cover stack-cover s'+i;
  if(url)d.style.backgroundImage="url('"+url.replace(/'/g,'')+"')";
  else d.innerHTML='<span>'+(initial||'?')+'</span>';st.appendChild(d);});return st;}
function browseCard(g,kind){const el=document.createElement('button');el.className='card bcard';
 el.appendChild(stackEl(g.covers,(g.name||'?').trim().charAt(0).toUpperCase()));
 const h=document.createElement('h3');h.textContent=g.name;el.appendChild(h);
 const sub=document.createElement('p');sub.className='au';
 sub.textContent=kind==='series'?(g.author||'Unknown author')
  :(g.seriesCount?g.seriesCount+' series':'Standalone books');el.appendChild(sub);
 const badge=document.createElement('span');badge.className='badge';
 badge.textContent=g.count+' book'+(g.count===1?'':'s')
  +(g.progress.label?' \u00b7 '+g.progress.label:'');el.appendChild(badge);
 if(g.progress.frac>0.001&&g.progress.frac<0.999){
  const pr=document.createElement('div');pr.className='progress';
  pr.innerHTML='<i style="width:'+Math.round(g.progress.frac*100)+'%"></i>';el.appendChild(pr);}
 el.onclick=()=>{detail={type:kind,key:g.key};render();window.scrollTo(0,0);};
 return el;}
function detailHead(grid,title,sub,backLabel){const back=document.createElement('button');
 back.className='chip big-back';back.textContent='\u2039 '+backLabel;
 back.onclick=()=>{detail=null;render();};grid.appendChild(back);
 const h=document.createElement('h2');h.className='detail-title';h.textContent=title;grid.appendChild(h);
 if(sub){const p=document.createElement('p');p.className='detail-sub';p.textContent=sub;grid.appendChild(p);}}
function chapterHits(grid,list,q){if(!q||q.length<2)return;
 const hits=Browse.searchChapters(list,q,l=>BookSwitchScanner.cleanChapterLabel(l),30);
 if(!hits.length)return;
 const h=document.createElement('h2');h.className='shelf';h.textContent='Chapters';grid.appendChild(h);
 const wrap=document.createElement('div');wrap.className='chapter-hits';
 for(const e of hits){const b=document.createElement('button');b.className='chapter-hit';
  const t=document.createElement('strong');t.textContent=e.label;b.appendChild(t);
  const m=document.createElement('span');
  m.textContent=e.book.title+' \u00b7 Chapter '+e.number+' of '+Browse.chapterEntries(e.book,l=>l).length
   +(e.duration?' \u00b7 '+e.duration:'');b.appendChild(m);
  b.onclick=()=>openBook(e.book,true,e.index,e.startSec);wrap.appendChild(b);}
 grid.appendChild(wrap);}

// Discover: children & teens recommendations (Apple Books data,
// cached 24h). Beautiful simple shelves; owned books badged and
// playable; Settings custom links on the detail page.
async function loadDiscover(force){
 const cat=Discover.categoryById(discoverCat),gen=++discoverGen;
 const cache=store.discoverCache,entry=cache[cat.id];
 if(!force&&Discover.cacheFresh(entry,Date.now(),cat)){discoverItems=entry.items;discoverError='';discoverLoading=false;render();return;}
 discoverLoading=true;discoverError='';
 if(entry&&entry.items&&entry.items.length)discoverItems=entry.items;
 render();
 try{const items=await Discover.fetchCategory(cat,fetchJson);
  if(gen!==discoverGen)return; // tab switched: stale fetch must not overwrite
  if(items.length){discoverItems=items;
   const fresh=store.discoverCache;fresh[cat.id]={at:Date.now(),items};store.discoverCache=fresh;}
  else if(!discoverItems.length)discoverError='Could not load this chart — tap Retry.';
 }catch(e){if(gen===discoverGen&&!discoverItems.length)
  discoverError='Could not load this chart — tap Retry.';}
 finally{if(gen===discoverGen){discoverLoading=false;if(view==='discover')render();}}}
function discoverCard(it){
 const owned=Discover.matchOwned(it,books);
 const el=document.createElement('button');el.className='card discover-card';
 el.innerHTML='<span class="pick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div class="cover"></div><h3></h3><p class="au"></p><span class="badge"></span>'+
  (owned?' <span class="badge owned">In your library</span>':'');
 const cov=el.querySelector('.cover');
 if(it.cover)cov.style.backgroundImage="url('"+it.cover.replace(/'/g,'')+"')";
 else cov.innerHTML='<span>'+(it.title||'?').trim().charAt(0).toUpperCase()+'</span>';
 el.querySelector('h3').textContent=it.title;
 el.querySelector('.au').textContent=it.author||'Unknown author';
 el.querySelector('.badge').textContent=[Discover.fmtDuration(it.durationMin),
  it.genre||''].filter(Boolean).join(' · ')||'Audiobook';
 el.onclick=()=>{discoverDetail=it;render();window.scrollTo(0,0);};
 return el;}
function renderDiscover(grid,q){
 const cat=Discover.categoryById(discoverCat);
 const head=document.createElement('div');head.className='discover-head';
 const h=document.createElement('h2');h.className='detail-title';h.textContent='Discover';head.appendChild(h);
 const sub=document.createElement('p');sub.className='detail-sub';
 sub.textContent='Lovely audiobooks for children and teens — tap one to find out more.';head.appendChild(sub);
 grid.appendChild(head);
 const pills=document.createElement('div');pills.className='discover-pills';
 for(const c of Discover.CATEGORIES){const b=document.createElement('button');
  b.className='dpill';b.textContent=c.label;
  b.setAttribute('aria-pressed',String(c.id===discoverCat));
  b.onclick=()=>{discoverCat=c.id;discoverDetail=null;discoverItems=[];render();loadDiscover();};
  pills.appendChild(b);}
 grid.appendChild(pills);
 if(discoverDetail){renderDiscoverDetail(grid,discoverDetail);return;}
 const shelf=document.createElement('div');shelf.className='discover-shelf-head';
 const sh=document.createElement('h3');sh.className='shelf';sh.textContent=cat.label;shelf.appendChild(sh);
 const blurb=document.createElement('span');blurb.className='discover-blurb';blurb.textContent=cat.blurb;shelf.appendChild(blurb);
 const ref=document.createElement('button');ref.className='chip small';ref.textContent='Refresh';
 ref.onclick=()=>loadDiscover(true);shelf.appendChild(ref);
 grid.appendChild(shelf);
 if(discoverLoading&&!discoverItems.length){
  grid.insertAdjacentHTML('beforeend','<p class="empty">Finding lovely books…</p>');return;}
 if(discoverError&&!discoverItems.length){
  const p=document.createElement('p');p.className='empty';p.textContent=discoverError;grid.appendChild(p);
  const retry=document.createElement('button');retry.className='chip';retry.textContent='Retry';
  retry.onclick=()=>loadDiscover(true);grid.appendChild(retry);return;}
 const items=Discover.filterItems(discoverItems,q);
 if(!items.length){grid.insertAdjacentHTML('beforeend',
  '<p class="empty">'+(q?'No recommendations match that search.':'Nothing here yet — tap Refresh.')+'</p>');return;}
 const g=document.createElement('div');g.className='grid discover-grid';
 items.forEach(it=>g.appendChild(discoverCard(it)));grid.appendChild(g);}
function renderDiscoverDetail(grid,it){
 const owned=Discover.matchOwned(it,books);
 const back=document.createElement('button');back.className='chip big-back';
 back.textContent='\u2039 Back to Discover';
 back.onclick=()=>{discoverDetail=null;render();};grid.appendChild(back);
 const wrap=document.createElement('div');wrap.className='discover-detail';
 const cov=document.createElement('div');cov.className='cover big-cover';
 if(it.cover)cov.style.backgroundImage="url('"+it.cover.replace(/'/g,'')+"')";
 else cov.innerHTML='<span>'+(it.title||'?').trim().charAt(0).toUpperCase()+'</span>';
 wrap.appendChild(cov);
 const info=document.createElement('div');info.className='now-info';
 const h=document.createElement('h2');h.className='detail-title';h.textContent=it.title;info.appendChild(h);
 const au=document.createElement('p');au.className='now-author';au.textContent=it.author||'Unknown author';info.appendChild(au);
 const meta=document.createElement('p');meta.className='now-meta';
 meta.textContent=[Discover.fmtDuration(it.durationMin),it.genre||'',it.year||'']
  .filter(Boolean).join(' · ');info.appendChild(meta);
 if(owned){const b=document.createElement('span');b.className='badge owned big-badge';
  b.textContent='In your library';info.appendChild(b);}
 const desc=document.createElement('p');desc.className='discover-desc';
 desc.textContent=it.desc||'No description available for this one yet.';info.appendChild(desc);
 const actions=document.createElement('div');actions.className='discover-actions';
 if(owned){const play=document.createElement('button');play.className='primary big';
  play.textContent='Listen now';play.onclick=()=>openBook(owned,true);actions.appendChild(play);}
 for(const link of Discover.cleanLinks(store.customLinks)){
  const a=document.createElement('a');a.className='chip discover-link';
  a.textContent=link.name;a.href=Discover.expandLink(link.url,it);
  a.target='_blank';a.rel='noopener noreferrer';actions.appendChild(a);}
 info.appendChild(actions);
 if(!owned){const note=document.createElement('p');note.className='discover-note';
  note.textContent='Not in your library yet — ask a grown-up if you would like this one.';
  info.appendChild(note);}
 wrap.appendChild(info);grid.appendChild(wrap);}
// Settings custom links (generic templates, local only).
function renderCustomLinks(){
 const list=$('customLinksList');if(!list)return;list.innerHTML='';
 const links=Discover.cleanLinks(store.customLinks);
 if(!links.length){list.innerHTML='<p class="hint">No custom links yet.</p>';return;}
 links.forEach((link,i)=>{const row=document.createElement('div');row.className='custom-link-row';
  const t=document.createElement('span');t.textContent=link.name+' — '+link.url;row.appendChild(t);
  const rm=document.createElement('button');rm.className='chip small danger';rm.textContent='Remove';
  rm.onclick=()=>{const next=links.slice();next.splice(i,1);store.customLinks=next;
   renderCustomLinks();if(view==='discover')render();};
  row.appendChild(rm);list.appendChild(row);});}
$('customLinkAdd').onclick=()=>{
 const name=$('customLinkName').value.trim(),url=$('customLinkUrl').value.trim();
 const next=Discover.cleanLinks([...Discover.cleanLinks(store.customLinks),{name,url}]);
 if(next.length===Discover.cleanLinks(store.customLinks).length){
  $('customLinkMsg').textContent='Give the link a name and a full https:// address (names must be different).';return;}
 store.customLinks=next;$('customLinkName').value='';$('customLinkUrl').value='';
 $('customLinkMsg').textContent='Link saved — it will show on Discover book pages.';
 renderCustomLinks();if(view==='discover')render();};
renderCustomLinks();

// Home: Continue Listening (exact resume), Recently Added (books
// first seen on recent rescans), New to Try (never listened,
// Book 1s/standalones first, rotating daily).
function homeShelf(grid,title,sub,items,tagFn,cont){
 const head=document.createElement('div');head.className='home-shelf-head';
 const h=document.createElement('h2');h.className='shelf';h.textContent=title;head.appendChild(h);
 if(sub){const p=document.createElement('span');p.className='home-sub';p.textContent=sub;head.appendChild(p);}
 grid.appendChild(head);
 const row=document.createElement('div');row.className='row home-row';
 items.forEach(it=>{const b=it.book||it;
  row.appendChild(card(b,!!cont,tagFn?tagFn(it):''));});
 grid.appendChild(row);}
function renderHome(grid,base,q){
 if(q){chapterHits(grid,base,q);
  const list=Browse.filterBooks(base,q);
  if(list.length)shelfInto(grid,'Search results',list);
  else if(!grid.querySelector('.chapter-hit'))
   grid.innerHTML='<p class="empty">No books match that search.</p>';
  return;}
 if(!base.length){grid.innerHTML=offlineOnly
  ?'<p class="empty">No downloaded audiobooks yet. Open a book and tap Download for offline.</p>'
  :'<p class="empty">No audiobooks yet. Open Settings to connect Premiumize and pick the audiobooks folder.</p>';return;}
 const cont=Playback.continueList(base,store.listeningProgress,10);
 if(cont.length)homeShelf(grid,'Continue Listening','Tap to carry on where you left off',cont,null,true);
 const recent=Home?Home.recentlyAdded(base,store.firstSeen,
  b=>Playback.stableKey(b),{limit:12}):[];
 if(recent.length)homeShelf(grid,'Recently Added','New books in your library',recent,e=>e.label);
 const fresh=Home?Home.notListenedYet(base,store.listeningProgress,Playback,
  b=>Playback.stableKey(b),{limit:12,
   excludeKeys:recent.map(e=>Playback.stableKey(e.book))}):[];
 if(fresh.length)homeShelf(grid,'New to Try','Books you have not listened to yet',fresh,
  b=>b.series&&b.seriesNo===1?'Start here · Book 1':'');
 if(!cont.length&&!recent.length&&!fresh.length)
  grid.innerHTML='<p class="empty">Everything here has been listened to — browse the Library or Discover for more.</p>';}

function render(){visibleBooks=[];const q=$('search').value.trim();
 document.querySelectorAll('#browseTabs .btab').forEach(t=>
  t.setAttribute('aria-pressed',String(t.dataset.view===view)));
 $('search').placeholder=detail?'Search these books'
  :view==='series'?'Search series, authors or books'
  :view==='authors'?'Search authors or books'
  :view==='discover'?'Search these recommendations':'Search books or chapters';
 let base=books.slice();
 if(offlineOnly)base=base.filter(b=>offlineState(b).downloaded>0);
 const progById=progressById();
 $('continueWrap').hidden=true;
 const grid=$('grid');grid.innerHTML='';
 if(view==='home'){renderHome(grid,base,q);}
 else if(view==='discover'){renderDiscover(grid,q);}
 else if(detail&&detail.type==='series'){
  const g=Browse.groupSeries(base,progById,'').find(x=>x.key===detail.key);
  if(!g){detail=null;return render();}
  detailHead(grid,g.name,(g.author||'')+' \u00b7 '+g.count+' book'+(g.count===1?'':'s')
   +(g.progress.label?' \u00b7 '+g.progress.label:''),'All series');
  const items=Browse.filterBooks(g.books,q);
  if(items.length)shelfInto(grid,'Books in order',items);
  else grid.insertAdjacentHTML('beforeend','<p class="empty">No books match that search.</p>');
 }else if(detail&&detail.type==='authors'){
  const g=Browse.groupAuthors(base,progById,'').find(x=>x.key===detail.key);
  if(!g){detail=null;return render();}
  detailHead(grid,g.name,g.count+' book'+(g.count===1?'':'s')
   +(g.seriesCount?' \u00b7 '+g.seriesCount+' series':''),'All authors');
  const items=Browse.filterBooks(g.books,q);
  const sections=Browse.authorSections(items);
  if(sections.length)sections.forEach(sec=>shelfInto(grid,sec.name,sec.books));
  else grid.insertAdjacentHTML('beforeend','<p class="empty">No books match that search.</p>');
 }else if(view==='series'){
  const groups=Browse.groupSeries(base,progById,q);
  const h=document.createElement('h2');h.className='shelf';h.textContent='Series';grid.appendChild(h);
  if(groups.length){const g=document.createElement('div');g.className='grid browse-grid';
   groups.forEach(x=>g.appendChild(browseCard(x,'series')));grid.appendChild(g);}
  else grid.insertAdjacentHTML('beforeend','<p class="empty">'+(q?'No series match that search.':'No series yet — books with a series will appear here.')+'</p>');
 }else if(view==='authors'){
  const groups=Browse.groupAuthors(base,progById,q);
  const h=document.createElement('h2');h.className='shelf';h.textContent='Authors';grid.appendChild(h);
  if(groups.length){const g=document.createElement('div');g.className='grid browse-grid';
   groups.forEach(x=>g.appendChild(browseCard(x,'authors')));grid.appendChild(g);}
  else grid.insertAdjacentHTML('beforeend','<p class="empty">'+(q?'No authors match that search.':'No authors yet.')+'</p>');
 }else{
  chapterHits(grid,base,q);
  const list=Browse.filterBooks(base,q);
  const shelves=new Map();
  for(const b of list){const key=b.series||'All audiobooks';if(!shelves.has(key))shelves.set(key,[]);shelves.get(key).push(b);}
  for(const [name,items] of shelves){items.sort(Browse.bookCmp);shelfInto(grid,name,items);}
  if(!list.length&&!grid.querySelector('.chapter-hit'))
   grid.innerHTML=offlineOnly?'<p class="empty">No downloaded audiobooks yet. Open a book and tap Download for offline.</p>':'<p class="empty">No audiobooks yet. Open Settings to connect Premiumize and pick the audiobooks folder.</p>';
 }
 updateFixBtn();}
document.querySelectorAll('#browseTabs .btab').forEach(t=>t.onclick=()=>{
 view=t.dataset.view;detail=null;discoverDetail=null;render();window.scrollTo(0,0);
 if(view==='discover')loadDiscover();});
$('search').oninput=render;
// Player + mini-player
async function openBook(b,autoplay,chapterIdx,startSec){current=b;const p=progressForBook(b)||{};
 const jump=chapterIdx!==undefined&&chapterIdx!==null;
 const sameLoaded=!demo&&!!audio.src&&loadedKey===Playback.stableKey(b)&&loadedTrackId===(b.tracks[trackIdx]&&b.tracks[trackIdx].id);
 trackIdx=jump?Math.min(chapterIdx,b.tracks.length-1)
  :sameLoaded?trackIdx:Math.min(p.chapterIndex||0,b.tracks.length-1);
 $('chapterSearch').value='';
 $('library').hidden=true;$('player').hidden=false;$('mini').hidden=true;
 $('nowTitle').textContent=b.title;
 $('nowAuthor').textContent=(b.author||'Unknown author')+(b.series?' · '+b.series+(b.seriesNo?' Book '+b.seriesNo:''):'');
 $('nowMeta').textContent=[b.narrator?'Narrated by '+b.narrator:'',b.edition||'',
  b.year||'',b.durationMin?Math.floor(b.durationMin/60)+'h '+(b.durationMin%60)+'m':'',
  b.conf?'match '+b.conf+'%':'',b.matchSource||''].filter(Boolean).join(' · ');
 const desc=Meta.cleanDesc(b.desc||'');$('nowDesc').textContent=desc;
 $('nowDesc').classList.remove('expanded');$('descBtn').textContent='More';
 $('descBtn').hidden=desc.length<220;document.body.classList.add('in-player');
 window.scrollTo(0,0);
 const cov=$('nowCover');cov.style.backgroundImage=b.coverUrl?"url('"+b.coverUrl+"')":'';
 cov.innerHTML=b.coverUrl?'':'<span>'+(b.title||'?').charAt(0)+'</span>';
 renderTracks();updateDownloadUi();updateChapterUi();ensureChapters(b);
 // Already playing/loaded this exact book+track: never reload src,
 // never pause — just show the player around the live audio.
 if(sameLoaded&&!jump){syncPlayerUi();if(autoplay&&audio.paused)audio.play().catch(()=>{});return;}
 await loadTrack(trackIdx,jump?(startSec||0):(p.currentTimeSeconds||0),!!autoplay);}
function metaMode(b){return !!(b&&b.metaChapters&&b.metaChapters.length>1&&(b.tracks||[]).length===1);}
function chapterScale(){return current?Chapters.scaleFor(audio.duration,current.chapterDurationSec):1;}
function currentMetaIdx(){return metaMode(current)
 ?Chapters.chapterAt(current.metaChapters,audio.currentTime||0,chapterScale()):-1;}
async function seekChapter(e){if(!current)return;
 const target=(e.startSec||0)*chapterScale();
 updateNowTrack(e.number-1); // header updates immediately on select
 if(audio.src&&trackIdx===0&&audio.readyState>=1){
  audio.currentTime=target;audio.play();renderTracks();saveProgress();}
 else await loadTrack(0,e.startSec||0,true);}
function renderTracks(){const el=$('trackList');el.innerHTML='';
 const q=$('chapterSearch')?$('chapterSearch').value:'';
 const entries=Browse.filterChapters(current,q,l=>BookSwitchScanner.cleanChapterLabel(l));
 const total=Browse.chapterEntries(current,l=>l).length;
 $('chapterCount').textContent=q?entries.length+' of '+total+' chapters':'';
 const meta=metaMode(current),curMeta=currentMetaIdx();
 if(!entries.length)el.innerHTML='<p class="empty">No chapters match \u2014 try a number or different words.</p>';
 for(const e of entries){const b=document.createElement('button');
  const isCur=meta?(e.number-1===curMeta):(e.index===trackIdx);
  b.className='track'+(isCur?' current':'');b.dataset.number=e.number;
  if(isCur)b.setAttribute('aria-current','true');
  const t=document.createElement('span');t.textContent=e.number+'. '+e.label;b.appendChild(t);
  if(meta){const st=document.createElement('span');st.className='track-dur';
   st.textContent=(current.chapterExact?'':'about ')+Chapters.fmtStart((e.startSec||0)*chapterScale());b.appendChild(st);}
  else if(e.duration){const d=document.createElement('span');d.className='track-dur';d.textContent=e.duration;b.appendChild(d);}
  if(isCur){const n=document.createElement('span');n.className='track-now';n.textContent='Now playing';b.appendChild(n);}
  b.onclick=()=>meta?seekChapter(e):loadTrack(e.index,0,true);el.appendChild(b);}
 updateNowTrack();
 $('miniTitle').textContent=current.title;
 $('miniCover').style.backgroundImage=current.coverUrl?"url('"+current.coverUrl+"')":'';}
function updateNowTrack(metaOverride){if(!current)return;
 if(metaMode(current)){const i=Math.max(0,metaOverride!==undefined?metaOverride:currentMetaIdx());
  $('nowTrack').textContent='Chapter '+(i+1)+' of '+current.metaChapters.length+' \u2014 '+current.metaChapters[i].title;
  $('miniTrack').textContent='Chapter '+(i+1)+' of '+current.metaChapters.length;}
 else{$('nowTrack').textContent='Chapter '+(trackIdx+1)+' of '+current.tracks.length+' \u2014 '+BookSwitchScanner.cleanChapterLabel(current.tracks[trackIdx].label);
  $('miniTrack').textContent='Chapter '+(trackIdx+1)+' of '+current.tracks.length;}}
$('chapterSearch').oninput=()=>{if(current)renderTracks();};
// Online chapters for single-file books (Audible/Audnexus exact offsets,
// Open Library TOC proportional). Background, cached, never blocks play.
const chapterFetching=new Set();
function chapterStatusText(b){
 if(metaMode(b))return b.metaChapters.length+' chapters from '+(b.chapterSource||'online')
  +(b.chapterExact?' \u00b7 exact start times':' \u00b7 start times are approximate');
 if((b.tracks||[]).length>1)return '';
 const c=store.chapterCache[Meta.stableBookId(b)];
 if(c&&c.none)return 'No chapter list found online for this book \u2014 it plays as one file. Tap Find chapters online to try again.';
 return '';}
function updateChapterUi(){if(!current)return;
 $('chapterStatus').textContent=chapterStatusText(current);
 $('findChaptersBtn').hidden=!((current.tracks||[]).length===1&&!current.startFraction);}
async function ensureChapters(b,force){if(!b||demo)return;
 if(!force&&!Chapters.needsChapters(b)){if(current===b)updateChapterUi();return;}
 if((b.tracks||[]).length!==1||b.startFraction)return;
 const key=Meta.stableBookId(b);
 if(chapterFetching.has(key))return;
 const cache=store.chapterCache,cached=cache[key];
 if(!force&&cached&&cached.none&&Date.now()-(cached.at||0)<7*864e5){
  if(current===b)updateChapterUi();return;}
 chapterFetching.add(key);
 if(current===b)$('chapterStatus').textContent='Finding chapters online\u2026';
 try{const r=await Chapters.fetchChapters(b,fetchJson);
  const fresh=store.chapterCache;
  if(r.chapters&&r.chapters.length>1){
   fresh[key]={chapters:r.chapters,source:r.source,exact:r.exact,
    asin:r.asin||'',durationSec:r.durationSec||0,at:Date.now()};
   for(const x of books)if(Meta.stableBookId(x)===key){
    x.metaChapters=r.chapters;x.chapterSource=r.source;
    x.chapterExact=r.exact;x.chapterDurationSec=r.durationSec||0;
    if(r.asin)x.asin=r.asin;}
   store.library=books;render();
  }else fresh[key]={none:true,at:Date.now()};
  store.chapterCache=fresh;
 }catch(e){/* offline/CORS: leave uncached so a later open retries */}
 finally{chapterFetching.delete(key);
  if(current&&Meta.stableBookId(current)===key){renderTracks();updateChapterUi();}}}
$('findChaptersBtn').onclick=()=>{if(current)ensureChapters(current,true);};
let chapterSweepStarted=false;
async function chapterSweep(){if(chapterSweepStarted||demo)return;chapterSweepStarted=true;
 const todo=books.filter(b=>Chapters.needsChapters(b)).slice(0,60);
 for(const b of todo){await ensureChapters(b);
  await new Promise(r=>setTimeout(r,800));}}
async function loadTrack(i,pos,autoplay){trackIdx=i;renderTracks();updateNowTrack();
 if(demo){$('nowTrack').textContent+=' (demo \u2014 connect Premiumize to listen)';return;}
 const track=current.tracks[i],bookKey=Playback.stableKey(current);
 // Same book+track already loaded: seek/play only, never reload src.
 if(!Playback.shouldReloadAudio({loadedSrc:audio.src,loadedKey,loadedTrackId,
    bookKey,trackId:track.id,explicitJump:false})){
  if(pos!==undefined&&pos!==null&&Math.abs((audio.currentTime||0)-pos)>2)
   audio.currentTime=current.metaChapters?pos*Chapters.scaleFor(audio.duration,current.chapterDurationSec):pos;
  if(autoplay&&audio.paused)audio.play().catch(()=>{});
  saveProgress();return;}
 const token=++loadToken;
 try{let src='';
  try{const blob=await Offline.getBlob(current.id,track.id);
   if(blob){if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl=URL.createObjectURL(blob);src=objectUrl;}}catch(e){}
  if(!src)src=await pmResolve(track.id);
  if(token!==loadToken)return; // a newer load superseded this one
  audio.src=src;loadedKey=bookKey;loadedTrackId=track.id;loadedSrc=src;
  audio.addEventListener('loadedmetadata',()=>{
   if(pos)audio.currentTime=current.metaChapters?pos*Chapters.scaleFor(audio.duration,current.chapterDurationSec):pos;
   else if(current.startFraction&&audio.duration&&!progressForBook(current))
    audio.currentTime=audio.duration*current.startFraction;
   saveProgress();},{once:true});
  if(autoplay)audio.play().catch(()=>{});
  saveProgress();
 }catch(e){$('nowTrack').textContent='Could not load: '+BookSwitchScan.friendlyError(e);}}
function currentChapterTitle(){if(!current)return '';
 if(metaMode(current)){const i=Math.max(0,currentMetaIdx());
  return current.metaChapters[i]?current.metaChapters[i].title:'';}
 return current.tracks[trackIdx]?BookSwitchScanner.cleanChapterLabel(current.tracks[trackIdx].label):'';}
function saveProgress(){if(!current||demo)return;
 const rec=Playback.makeProgress(current.tracks.length,trackIdx,
  audio.currentTime||0,audio.duration||0,Date.now(),currentChapterTitle());
 store.listeningProgress=Playback.recordProgress(store.listeningProgress,current,rec);
 const prog=store.progress;prog[current.id]=rec;store.progress=prog;} // legacy sync
setInterval(()=>{if(current&&!audio.paused)saveProgress();},3000);
window.addEventListener('beforeunload',saveProgress);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveProgress();});
audio.addEventListener('seeked',()=>{updateNowTrack();syncChapterHighlight();saveProgress();});
function syncPlayerUi(){if(audio.duration)$('seek').value=Math.round(audio.currentTime/audio.duration*1000);
 $('elapsed').textContent=fmt(audio.currentTime);
 $('remaining').textContent=audio.duration?'-'+fmt(audio.duration-audio.currentTime):'';
 $('playBtn').classList.toggle('playing',!audio.paused);
 $('miniPlay').classList.toggle('playing',!audio.paused);updateNowTrack();}
function syncChapterHighlight(){const curNum=metaMode(current)?currentMetaIdx()+1:trackIdx+1;
 document.querySelectorAll('#trackList .track').forEach(el=>{
  const on=Number(el.dataset.number)===curNum;
  el.classList.toggle('current',on);
  if(on)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
  const tag=el.querySelector('.track-now');
  if(on&&!tag){const n=document.createElement('span');n.className='track-now';n.textContent='Now playing';el.appendChild(n);}
  if(!on&&tag)tag.remove();});}
const toggle=()=>audio.paused?audio.play():audio.pause();
$('playBtn').onclick=toggle;$('miniPlay').onclick=toggle;
audio.onplay=()=>{$('playBtn').classList.add('playing');$('miniPlay').classList.add('playing');};
audio.onpause=()=>{$('playBtn').classList.remove('playing');$('miniPlay').classList.remove('playing');saveProgress();};
let lastMetaIdx=-1,lastTrackIdx=-1;
audio.ontimeupdate=()=>{if(current){const i=metaMode(current)?currentMetaIdx():trackIdx;
  if(i!==lastMetaIdx||trackIdx!==lastTrackIdx){lastMetaIdx=i;lastTrackIdx=trackIdx;
   updateNowTrack();syncChapterHighlight();}}
 if(audio.duration)$('seek').value=Math.round(audio.currentTime/audio.duration*1000);
 $('elapsed').textContent=fmt(audio.currentTime);
 $('remaining').textContent=audio.duration?'-'+fmt(audio.duration-audio.currentTime):'';
 if(sleepAt&&Date.now()>sleepAt){audio.pause();sleepAt=0;$('sleepBtn').textContent='Sleep timer off';}
};
audio.onended=()=>{if(trackIdx+1<current.tracks.length)loadTrack(trackIdx+1,0,true);saveProgress();};
$('seek').oninput=e=>{if(audio.duration)audio.currentTime=e.target.value/1000*audio.duration;};
$('back30Btn').onclick=()=>audio.currentTime=Math.max(0,audio.currentTime-30);
$('fwd30Btn').onclick=()=>audio.currentTime+=30;
$('prevBtn').onclick=()=>{if(metaMode(current)){const i=currentMetaIdx();const e=Browse.chapterEntries(current,l=>l)[Math.max(0,i-1)];if(e)seekChapter(e);}else if(trackIdx>0)loadTrack(trackIdx-1,0,true);};
$('nextBtn').onclick=()=>{if(metaMode(current)){const i=currentMetaIdx();const e=Browse.chapterEntries(current,l=>l)[Math.min(current.metaChapters.length-1,i+1)];if(e)seekChapter(e);}else if(trackIdx+1<current.tracks.length)loadTrack(trackIdx+1,0,true);};
const SPEEDS=[1,1.25,1.5,0.75];let speedIdx=0;
$('speedBtn').onclick=()=>{speedIdx=(speedIdx+1)%SPEEDS.length;audio.playbackRate=SPEEDS[speedIdx];
 $('speedBtn').textContent='Speed '+SPEEDS[speedIdx]+'x';};
const SLEEPS=[0,15,30,45,60];let sleepIdx=0;
$('sleepBtn').onclick=()=>{sleepIdx=(sleepIdx+1)%SLEEPS.length;const m=SLEEPS[sleepIdx];
 sleepAt=m?Date.now()+m*60000:0;$('sleepBtn').textContent=m?'Sleep in '+m+' min':'Sleep timer off';};
$('backBtn').onclick=()=>{saveProgress();$('player').hidden=true;$('library').hidden=false;document.body.classList.remove('in-player');
 if(current)$('mini').hidden=false;render();};
$('descBtn').onclick=()=>{const ex=$('nowDesc').classList.toggle('expanded');$('descBtn').textContent=ex?'Less':'More';};
$('mini').onclick=e=>{if(e.target.id!=='miniPlay'&&current)openBook(current);};
$('demoBtn').onclick=()=>{demo=true;
 const F=(name,children)=>({name,type:'folder',id:'demo-'+name,children});
 const f=name=>({name,type:'file',id:'demo-'+name});
 books=BookSwitchScanner.scanTree(F("Audiobooks",[
  F('J K Rowling - Harry Potter',[F("Book 01 - Philosopher's Stone",[f('01 - Chapter 1.mp3'),f('02 - Chapter 2.mp3')]),
   F('Book 02 - Chamber of Secrets',[f('01 - Chapter 1.mp3')])]),
  F('Katherine Rundell',[F('Impossible Creatures',[f('Impossible Creatures - 001 - The Archipelago.mp3'),f('Impossible Creatures - 002 - The Sphinx.mp3')])])]));
 $('setup').hidden=true;$('status').textContent='Demo library — connect Premiumize for real books';books=tidy(books);render();};
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js?v=20').then(r=>r.update()).catch(()=>{}).catch(()=>{});
// First-open disclaimer (v16): shown once, dismissed flag is
// version-independent so updates never re-show it.
(function initDisclaimer(){const KEY='bookswitch_web_disclaimer_seen_v1';let seen=false;
 try{seen=localStorage.getItem(KEY)==='1';}catch(e){}
 if(!seen)$('disclaimerModal').hidden=false;
 $('disclaimerBtn').onclick=()=>{try{localStorage.setItem(KEY,'1');}catch(e){}
  $('disclaimerModal').hidden=true;};})();
render();loadOfflineIndex();
(function restoreLast(){const cont=Playback.continueList(books,store.listeningProgress,1);
 if(cont.length){current=cont[0];
  const p=progressForBook(current)||{};
  trackIdx=Math.min(p.chapterIndex||0,current.tracks.length-1);
  renderTracks();$('mini').hidden=false;}})();
if(store.k&&store.folder){$('rescanBtn').hidden=false;$('status').textContent=books.length?books.length+' audiobooks (saved) — rescanning…':'';scan();}
else if(!books.length)showSetup();
if(books.length)$('status').textContent=books.length+' audiobooks (saved)';
setTimeout(()=>{if(books.length&&store.k&&!scanning)enrichMeta();},3000);
setTimeout(()=>{if(books.length)chapterSweep();},6000);
