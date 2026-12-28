// Parallel Premiumize scan: timeouts, progress, partial results, never hangs.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.BookSwitchScan=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
function withTimeout(promise,ms,label){return Promise.race([promise,new Promise((_,rej)=>setTimeout(()=>{const e=new Error((label||'Request')+' timed out after '+Math.round(ms/1000)+'s');e.code='timeout';rej(e);},ms))]);}
async function pool(items,limit,fn){const out=new Array(items.length);let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){const k=i++;out[k]=await fn(items[k],k);}}));return out;}
// listFolder(id)->content[] ; scanTreeFn(tree)->books ; onProgress({folders,books,partial})
async function scanLibrary(opts){
 const {rootId,rootName,listFolder,scanTreeFn,onProgress,concurrency=6,timeoutMs=15000,maxDepth=7,deadlineMs=90000,skipFolder}=opts;
 const deadline=Date.now()+deadlineMs;let timedOut=false;
 if(onProgress)onProgress({folders:0,books:0,partial:[],failed:0,started:true});
 const cache=new Map();let folders=0,failed=0;const errors=[];
 async function list(id){if(Date.now()>deadline){timedOut=true;const e=new Error('Scan watchdog: overall time limit reached');e.code='watchdog';throw e;}if(cache.has(id))return cache.get(id);
  const p=withTimeout(Promise.resolve().then(()=>listFolder(id)),timeoutMs,'Premiumize folder list')
   .catch(e=>{cache.delete(id);throw e;});cache.set(id,p);return p;}
 async function tree(id,name,depth){
  let content;try{content=await list(id);}catch(e){failed++;errors.push(e);
   if(depth===0)throw e;return{name,type:'folder',id,children:[]};}
  folders++;const node={name,type:'folder',id:id||'root',children:[]};
  const subs=[];
  for(const x of content||[]){if(!x.id||!x.name)continue;
   if(x.type==='folder'){if(depth<maxDepth&&!(skipFolder&&skipFolder(x.name)))subs.push(x);}
   else node.children.push({name:x.name,type:'file',id:x.id});}
  const childTrees=await pool(subs,concurrency,x=>tree(x.id,x.name,depth+1));
  node.children.push(...childTrees);return node;}
 // Partial: scan each top-level child as it completes, render immediately.
 const rootContent=await list(rootId);folders++;
 const topFolders=(rootContent||[]).filter(x=>x.type==='folder'&&x.id&&x.name&&!(skipFolder&&skipFolder(x.name)));
 const topFiles=(rootContent||[]).filter(x=>x.type!=='folder'&&x.id&&x.name)
   .map(x=>({name:x.name,type:'file',id:x.id}));
 let books=[];
 // Partial results re-scan the growing root tree so scanner sibling/series
 // context is identical to a full scan (nothing different from Android).
 const rootNode={name:rootName,type:'folder',id:rootId||'root',children:topFiles.slice()};
 const emit=()=>{const seen=new Set();
  books=scanTreeFn(rootNode).filter(b=>{const k=b.id||(b.title+'|'+b.author);if(seen.has(k))return false;seen.add(k);return true;});
  if(onProgress)onProgress({folders,books:books.length,partial:books.slice(),failed});};
 if(topFiles.length)emit();
 await pool(topFolders,concurrency,async x=>{
  const t=await tree(x.id,x.name,1);rootNode.children.push(t);emit();});
 emit();
 return{books,folders,failed,errors,timedOut};
}
function friendlyError(e){
 const m=(e&&e.message)||String(e);
 if(e&&e.code==='watchdog')return 'Scan took too long and was stopped — showing books already found. Tap Rescan to retry.';
 if(e&&e.code==='timeout')return 'Premiumize took too long to reply. Check the connection and tap Rescan.';
 if(/failed to fetch|networkerror|load failed/i.test(m))
  return 'Premiumize blocked the browser call (CORS/network). Folder list may work but scanning cannot finish from this page — a proxy is needed. Tap Rescan to retry.';
 return m;}

function normalizeLibrary(raw){
 let list=raw;
 if(typeof raw==='string'){try{list=JSON.parse(raw);}catch{return[];}}
 if(list&&!Array.isArray(list))list=list.books||list.library||list.items||[];
 if(!Array.isArray(list))return[];
 return list.filter(b=>b&&(b.title||b.name)).map((b,i)=>{
  let tracks=b.tracks||b.chapters||b.files||b.trackList||[];
  if(!Array.isArray(tracks))tracks=[tracks];
  tracks=tracks.map((t,j)=>typeof t==='string'?{id:t,name:t,label:t}:
   {id:t.id||t.fileId||t.url||'',name:t.name||t.title||t.label||('Chapter '+(j+1)),label:t.label||t.name||t.title||('Chapter '+(j+1))})
   .filter(t=>t.id||t.name);
  return{...b,id:b.id||b.bookId||('saved-'+i+'-'+(b.title||b.name)),
   title:b.title||b.name,author:b.author||'',series:b.series||'',
   seriesNo:b.seriesNo||b.bookNumber||b.volume||0,
   coverUrl:b.coverUrl||b.cover||b.image||'',tracks};
 }).filter(b=>b.tracks.length);
}
return{scanLibrary,pool,withTimeout,friendlyError,normalizeLibrary};
});
