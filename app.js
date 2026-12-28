'use strict';
const $=id=>document.getElementById(id);
const store={get k(){return localStorage.getItem('pm_apikey')||''},set k(v){v?localStorage.setItem('pm_apikey',v):localStorage.removeItem('pm_apikey')},
get folder(){try{return JSON.parse(localStorage.getItem('pm_folder')||'null')}catch{return null}},set folder(v){localStorage.setItem('pm_folder',JSON.stringify(v))},
get progress(){try{return JSON.parse(localStorage.getItem('progress')||'{}')}catch{return{}}},set progress(v){localStorage.setItem('progress',JSON.stringify(v))},
get library(){try{return JSON.parse(localStorage.getItem('library')||'[]')}catch{return[]}},set library(v){localStorage.setItem('library',JSON.stringify(v))},
get covers(){try{return JSON.parse(localStorage.getItem('covers')||'{}')}catch{return{}}},set covers(v){localStorage.setItem('covers',JSON.stringify(v))}};
let books=store.library,current=null,trackIdx=0,sleepAt=0,demo=false,scanning=false;
const audio=$('audio'),linkCache=new Map();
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
 const started=Date.now();
 try{const res=await BookSwitchScan.scanLibrary({rootId:f.id,rootName:f.name,concurrency:6,timeoutMs:15000,
   listFolder:async id=>(await pmApi('folder/list'+(id?'?id='+encodeURIComponent(id):''))).content||[],
   scanTreeFn:t=>BookSwitchScanner.scanTree(t),
   onProgress:p=>{books=p.partial;render();
     $('scantext').textContent='Scanning… '+p.folders+' folders checked, '+p.books+' books found'+(p.failed?' ('+p.failed+' folders skipped)':'');
     $('scanfill').style.width=Math.min(92,8+p.folders)+'%' ;}});
  books=res.books;store.library=books;
  $('scanfill').style.width='100%';
  $('scantext').textContent=books.length+' audiobooks · '+res.folders+' folders · '+Math.round((Date.now()-started)/1000)+'s'+(res.failed?' · '+res.failed+' folders could not be read':'');
  $('status').textContent=books.length+' audiobooks';render();enrichCovers();
  setTimeout(()=>{if(!scanning)$('scanbar').hidden=true;},4000);
 }catch(e){$('scantext').textContent='Scan stopped: '+BookSwitchScan.friendlyError(e)+(books.length?' Showing '+books.length+' books already found.':'');
  $('retryBtn').hidden=false;render();}
 finally{scanning=false;}}
$('retryBtn').onclick=scan;
// Covers: folder cover first (resolved lazily, parallel), then iTunes/OpenLibrary like Android matching.
async function enrichCovers(){const cache=store.covers;let dirty=false;
 const todo=books.filter(b=>!b.coverUrl);
 await BookSwitchScan.pool(todo,4,async b=>{
  if(cache[b.id]){b.coverUrl=cache[b.id];return;}
  if(b.coverId&&!demo){try{b.coverUrl=await pmResolve(b.coverId);}catch{}}
  if(!b.coverUrl){try{const q=encodeURIComponent((b.title+' '+(b.author||'')).trim());
    const j=await fetchJson('https://itunes.apple.com/search?limit=5&country=GB&media=audiobook&term='+q,6000);
    const hit=(j.results||[])[0];if(hit&&hit.artworkUrl100)b.coverUrl=hit.artworkUrl100.replace('100x100','600x600');}catch{}}
  if(!b.coverUrl){try{const j=await fetchJson('https://openlibrary.org/search.json?limit=3&fields=cover_i&title='+encodeURIComponent(b.title)+(b.author?'&author='+encodeURIComponent(b.author):''),6000);
    const hit=(j.docs||[]).find(x=>x.cover_i);if(hit)b.coverUrl='https://covers.openlibrary.org/b/id/'+hit.cover_i+'-L.jpg';}catch{}}
  if(b.coverUrl){cache[b.id]=b.coverUrl;dirty=true;render();}});
 if(dirty){store.covers=cache;store.library=books;}}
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
$('disconnectBtn').onclick=()=>{store.k='';localStorage.removeItem('pm_folder');localStorage.removeItem('library');books=[];render();
 $('setupMsg').textContent='Disconnected. Key cleared from this browser.';};
function showSetup(){$('setup').hidden=false;$('apikey').value=store.k;}
$('settingsBtn').onclick=()=>{$('setup').hidden=!$('setup').hidden;$('apikey').value=store.k;};
$('rescanBtn').onclick=scan;
// Library: series shelves, continue listening, dedupe already in scan
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function card(b){const p=store.progress[b.id];const el=document.createElement('button');el.className='card';
 el.innerHTML='<div class="cover"></div><h3></h3><p class="au"></p><span class="badge"></span>'+
  (p&&p.frac>0.01&&p.frac<0.99?'<div class="progress"><i style="width:'+Math.round(p.frac*100)+'%"></i></div>':'');
 const cov=el.querySelector('.cover');
 if(b.coverUrl)cov.style.backgroundImage="url('"+b.coverUrl.replace(/'/g,'')+"')";
 else cov.innerHTML='<span>'+(b.title||'?').trim().charAt(0).toUpperCase()+'</span>';
 el.querySelector('h3').textContent=b.title;
 el.querySelector('.au').textContent=b.author||'Unknown author';
 el.querySelector('.badge').textContent=(b.seriesNo?'Book '+b.seriesNo+' · ':'')+b.tracks.length+' chapter'+(b.tracks.length===1?'':'s');
 el.onclick=()=>openBook(b);return el;}
function render(){const q=$('search').value.trim().toLowerCase();
 const list=books.filter(b=>!q||(b.title+' '+b.author+' '+b.series).toLowerCase().includes(q));
 const prog=store.progress;
 const cont=books.filter(b=>prog[b.id]&&prog[b.id].frac>0.01&&prog[b.id].frac<0.99)
   .sort((a,b)=>(prog[b.id].at||0)-(prog[a.id].at||0)).slice(0,10);
 $('continueWrap').hidden=!cont.length||!!q;
 const row=$('continueRow');row.innerHTML='';cont.forEach(b=>row.appendChild(card(b)));
 const grid=$('grid');grid.innerHTML='';
 const shelves=new Map();
 for(const b of list){const key=b.series||'All audiobooks';if(!shelves.has(key))shelves.set(key,[]);shelves.get(key).push(b);}
 for(const [name,items] of shelves){items.sort((a,b)=>(a.seriesNo||0)-(b.seriesNo||0)||a.title.localeCompare(b.title));
  const h=document.createElement('h2');h.className='shelf';h.textContent=name;grid.appendChild(h);
  const g=document.createElement('div');g.className='grid';items.forEach(b=>g.appendChild(card(b)));grid.appendChild(g);}
 if(!list.length)grid.innerHTML='<p class="empty">No audiobooks yet. Grown-ups: connect Premiumize and pick the audiobooks folder.</p>';}
$('search').oninput=render;
// Player + mini-player
async function openBook(b){current=b;const p=store.progress[b.id]||{};
 trackIdx=Math.min(p.track||0,b.tracks.length-1);
 $('library').hidden=true;$('player').hidden=false;$('mini').hidden=true;
 $('nowTitle').textContent=b.title;
 $('nowAuthor').textContent=(b.author||'')+(b.series?' · '+b.series+(b.seriesNo?' Book '+b.seriesNo:''):'');
 const cov=$('nowCover');cov.style.backgroundImage=b.coverUrl?"url('"+b.coverUrl+"')":'';
 cov.innerHTML=b.coverUrl?'':'<span>'+(b.title||'?').charAt(0)+'</span>';
 renderTracks();await loadTrack(trackIdx,p.pos||0,false);}
function renderTracks(){const el=$('trackList');el.innerHTML='';
 current.tracks.forEach((t,i)=>{const b=document.createElement('button');
  b.className='track'+(i===trackIdx?' current':'');b.textContent=(i+1)+'. '+t.label;
  b.onclick=()=>loadTrack(i,0,true);el.appendChild(b);});
 $('nowTrack').textContent='Chapter '+(trackIdx+1)+' of '+current.tracks.length+' — '+current.tracks[trackIdx].label;
 $('miniTitle').textContent=current.title;$('miniTrack').textContent='Chapter '+(trackIdx+1)+' of '+current.tracks.length;
 $('miniCover').style.backgroundImage=current.coverUrl?"url('"+current.coverUrl+"')":'';}
async function loadTrack(i,pos,autoplay){trackIdx=i;renderTracks();
 if(demo){$('nowTrack').textContent+=' (demo — connect Premiumize to listen)';return;}
 try{audio.src=await pmResolve(current.tracks[i].id);
  audio.addEventListener('loadedmetadata',()=>{if(pos)audio.currentTime=pos;},{once:true});
  if(autoplay)audio.play();
 }catch(e){$('nowTrack').textContent='Could not load: '+BookSwitchScan.friendlyError(e);}}
function saveProgress(){if(!current||demo)return;const prog=store.progress;
 const frac=current.tracks.length?(trackIdx+(audio.duration?audio.currentTime/audio.duration:0))/current.tracks.length:0;
 prog[current.id]={track:trackIdx,pos:audio.currentTime||0,frac,at:Date.now()};store.progress=prog;}
const toggle=()=>audio.paused?audio.play():audio.pause();
$('playBtn').onclick=toggle;$('miniPlay').onclick=toggle;
audio.onplay=()=>{$('playBtn').classList.add('playing');$('miniPlay').classList.add('playing');};
audio.onpause=()=>{$('playBtn').classList.remove('playing');$('miniPlay').classList.remove('playing');saveProgress();};
audio.ontimeupdate=()=>{if(audio.duration)$('seek').value=Math.round(audio.currentTime/audio.duration*1000);
 $('elapsed').textContent=fmt(audio.currentTime);
 $('remaining').textContent=audio.duration?'-'+fmt(audio.duration-audio.currentTime):'';
 if(sleepAt&&Date.now()>sleepAt){audio.pause();sleepAt=0;$('sleepBtn').textContent='Sleep timer off';}
 if(Math.floor(audio.currentTime)%5===0)saveProgress();};
audio.onended=()=>{if(trackIdx+1<current.tracks.length)loadTrack(trackIdx+1,0,true);saveProgress();};
$('seek').oninput=e=>{if(audio.duration)audio.currentTime=e.target.value/1000*audio.duration;};
$('back30Btn').onclick=()=>audio.currentTime=Math.max(0,audio.currentTime-30);
$('fwd30Btn').onclick=()=>audio.currentTime+=30;
$('prevBtn').onclick=()=>trackIdx>0&&loadTrack(trackIdx-1,0,true);
$('nextBtn').onclick=()=>trackIdx+1<current.tracks.length&&loadTrack(trackIdx+1,0,true);
const SPEEDS=[1,1.25,1.5,0.75];let speedIdx=0;
$('speedBtn').onclick=()=>{speedIdx=(speedIdx+1)%SPEEDS.length;audio.playbackRate=SPEEDS[speedIdx];
 $('speedBtn').textContent='Speed '+SPEEDS[speedIdx]+'x';};
const SLEEPS=[0,15,30,45,60];let sleepIdx=0;
$('sleepBtn').onclick=()=>{sleepIdx=(sleepIdx+1)%SLEEPS.length;const m=SLEEPS[sleepIdx];
 sleepAt=m?Date.now()+m*60000:0;$('sleepBtn').textContent=m?'Sleep in '+m+' min':'Sleep timer off';};
$('backBtn').onclick=()=>{saveProgress();$('player').hidden=true;$('library').hidden=false;
 if(current)$('mini').hidden=false;render();};
$('mini').onclick=e=>{if(e.target.id!=='miniPlay'&&current)openBook(current);};
$('demoBtn').onclick=()=>{demo=true;
 const F=(name,children)=>({name,type:'folder',id:'demo-'+name,children});
 const f=name=>({name,type:'file',id:'demo-'+name});
 books=BookSwitchScanner.scanTree(F("Maggie's audiobooks",[
  F('J K Rowling - Harry Potter',[F("Book 01 - Philosopher's Stone",[f('01 - Chapter 1.mp3'),f('02 - Chapter 2.mp3')]),
   F('Book 02 - Chamber of Secrets',[f('01 - Chapter 1.mp3')])]),
  F('Katherine Rundell',[F('Impossible Creatures',[f('Impossible Creatures - 001 - The Archipelago.mp3'),f('Impossible Creatures - 002 - The Sphinx.mp3')])])]));
 $('setup').hidden=true;$('status').textContent='Demo library — connect Premiumize for real books';render();enrichCovers();};
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
render();
if(store.k&&store.folder){$('rescanBtn').hidden=false;$('status').textContent=books.length?books.length+' audiobooks (saved) — rescanning…':'';scan();}
else if(!books.length)showSetup();
