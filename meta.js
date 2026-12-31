// BookSwitch metadata matching — JS port of Android MatchLogic.java,
// CoverMatchLogic.java and MainActivity candidatesFor/scoreCandFor/
// autoApplySafe/applyMatch/dedupeItems/detectSeries (audiobook side only).
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.BookSwitchMeta=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const STOP=new Set('the a an and of to in on for with by at from book part volume vol edition unabridged abridged audiobook full cast dramatised dramatized complete'.split(' '));
function norm(s){return (s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 .replace(/&/g,' and ').replace(/['’‘`´]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/ +/g,' ').trim();}
function normalizeQuery(q){return (q||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 .replace(/&/g,' and ').replace(/['’‘`´]/g,'').replace(/\bunknown author\b/gi,' ')
 .replace(/[^\p{L}\p{N}. ]/gu,' ').replace(/ +/g,' ').trim();}
const tokens=s=>new Set(norm(s).split(' ').filter(Boolean));
function distinctiveTokens(title,series){const o=tokens(title);
 for(const w of tokens(series))o.delete(w);for(const w of STOP)o.delete(w);
 for(const w of[...o])if(/^\d+$/.test(w))o.delete(w);return o;}
function volumeCappedScore(score,target,candidate,series,author,narrator,localSpecifies){
 const want=distinctiveTokens(stripAuthorFromTitle(target,author),series);
 for(const w of tokens(author))want.delete(w);
 for(const w of tokens(narrator))want.delete(w);
 for(const w of tokens('BBC Radio Audible Full Cast'))want.delete(w);
 if(!want.size)return score;
 const have=tokens(candidate);let present=0;for(const w of want)if(have.has(w))present++;
 if(present===want.size)return score;
 const candD=distinctiveTokens(candidate,series);let extra=0;
 for(const w of candD)if(!want.has(w))extra++;
 let capped;
 if(present===0)capped=Math.min(score,extra>0?45:55);
 else if(present/want.size<0.5)capped=Math.min(score,55);
 else if(extra>0)capped=Math.min(score,55);
 else capped=Math.min(score,75);
 if(localSpecifies===false)return Math.max(capped,Math.min(score,82));
 return capped;}
const localSpecifiesVolume=(title,series,no)=>no>0||distinctiveTokens(title,series).size>=2;
function collapsedToSeries(cleaned,title,series){
 if(!cleaned||!cleaned.trim())return true;const c=tokens(cleaned);
 const want=distinctiveTokens(title,series);if(!want.size)return false;
 for(const w of want)if(c.has(w))return false;return true;}
function editionOf(...texts){const x=' '+norm(texts.filter(Boolean).join(' '))+' ';
 if(x.includes(' full cast ')||x.includes(' fullcast '))return 'Full-Cast Edition';
 if(/ dramatis(ed|ation) /.test(x))return 'Dramatised Edition';
 if(x.includes(' bbc '))return 'BBC Edition';return '';}
const editionQueryTerms=e=>!e?'':/full/i.test(e)?'full cast':/dramat/i.test(e)?'dramatised':'';
function stripAuthorFromTitle(title,author){
 if(!title)return '';const t=title.trim();if(!author||!author.trim())return t;
 const na=norm(author);if(!na)return t;
 const collapsed=na.replace(/^(\w) (\w) /,'$1$2 ');const nt=norm(t);
 for(const variant of[na,collapsed]){
  if(nt===variant)return t;
  if(nt.startsWith(variant+' ')){const words=t.split(/\s+/);
   for(let drop=1;drop<words.length;drop++){
    const dropped=norm(words.slice(0,drop).join(' ')),rest=words.slice(drop).join(' ');
    if((dropped===variant||dropped.replace(/ /g,'')===variant.replace(/ /g,''))
      &&norm(rest).length>=3)return rest.replace(/^[-–—:,]+\s*/,'').trim();}}
  if(nt.endsWith(' '+variant)){const words=t.split(/\s+/);
   for(let keep=words.length-1;keep>=1;keep--){
    const tail=norm(words.slice(keep).join(' ')),head=words.slice(0,keep).join(' ');
    if((tail===variant||tail.replace(/ /g,'')===variant.replace(/ /g,''))
      &&norm(head).length>=3){
     const nh=norm(head),last=nh.includes(' ')?nh.slice(nh.lastIndexOf(' ')+1):nh;
     if(/^(of|about|with|for|from|in|on)$/.test(last))return t;
     return head.replace(/\s+by\s*$/i,'').replace(/\s*[-–—:,]+$/,'').trim();}}}}
 return t;}
function stripQueryNoise(raw,knownAuthor){
 if(!raw)return '';const original=raw.trim();let x=original.replace(/_/g,' ')
  .replace(/\.(epub|kepub|mobi|azw3?|pdf|fb2|txt|mp3|m4b|m4a|flac|aac|ogg|opus)$/i,'').trim();
 const brackets=s=>{const t=s.trim();if(/^\[[^\]]+\]$/.test(t))return t.slice(1,-1).trim();
  const y=t.replace(/\[[^\]]*\]/g,' ').replace(/ +/g,' ').trim();
  return y.replace(/[^\p{L}]/gu,'').length>=2?y:t;};
 const parens=s=>s.replace(/\(([^)]*)\)/g,(m,inside)=>{const c=norm(inside);
  const tag=!c||/^(19|20)\d\d$/.test(c)
   ||/\b(unabridged|abridged|audiobook|ebook|kindle|paperback|hardcover|full cast|dramatised|dramatized|read by|narrated by|mp3|m4b|m4a|epub|kbps|edition|illustrated|large print|reprint)\b/.test(c)
   ||/#\s*\d+/.test(inside)||/^(book|volume|vol|part)\s+\d+/.test(c)
   ||c.includes(' series')||c==='a novel'||c==='novel'
   ||(knownAuthor&&c&&c===norm(knownAuthor));return tag?' ':m;}).replace(/ +/g,' ').trim();
 const catalog=s=>{const pats=[
   /^(?:#\s*\d+(?:\.\d+)?|book\s+\d+(?:\.\d+)?)\s*(?:[-–—:.)\]]\s*|\s+)(.+)$/i,
   /^(?:volume|vol\.?|part)\s+\d+(?:\.\d+)?\s*[-–—:]\s*(.+)$/i,
   /^\d{1,3}\.\d+\s*[-–—:]\s*(.+)$/,/^\d{1,3}\s*[-–—:.)]\s*(.+)$/,/^0\d{1,3}\s+(.+)$/];
  for(const p of pats){const m=s.trim().match(p);if(!m)continue;const rest=m[1].trim();
   if(rest.replace(/[^\p{L}]/gu,'').length<2)continue;
   if(/^(of|in|on|for|the complete|complete)\b/.test(norm(rest))&&/^book/i.test(s.trim()))continue;
   return rest;}return s;};
 x=parens(brackets(x));for(let i=0;i<2;i++){const y=catalog(x);if(y===x)break;x=y;}
 x=parens(brackets(x));
 if(knownAuthor&&knownAuthor.trim()&&!/^unknown author$/i.test(knownAuthor))
  x=stripAuthorFromTitle(x,knownAuthor);
 for(let i=0;i<3;i++){const y=x.replace(/\s+(unabridged|abridged|audiobook|ebook|kindle edition|paperback|hardcover|mp3|m4b|m4a|flac|\d{2,3}\s*kbps)\s*$/i,'').trim();
  if(y===x)break;x=y;}
 x=x.replace(/ +/g,' ').replace(/^[-–—:,]+\s*/,'').replace(/\s*[-–—:,]+$/,'').trim();
 if(x.replace(/[^\p{L}]/gu,'').length<2)
  return original.replace(/\.(epub|kepub|mobi|azw3?|pdf|fb2|txt|mp3|m4b|m4a|flac|aac|ogg|opus)$/i,'').trim();
 return x;}
function defaultQuery(title,cleaned,author,authorIsNarrator,series){
 let t=(cleaned||'').trim();
 if(title&&t){const nt=norm(title),nc=norm(t);
  if(nt.startsWith(nc+' ')&&nt.slice(nc.length+1).split(' ').length<=2)t=title.trim();}
 if(collapsedToSeries(t,title,series))
  t=(title||'').trim().replace(/\s*\((full[- ]cast|unabridged|abridged)[^)]*\)\s*$/i,'').trim();
 let a=(!author||authorIsNarrator)?'':author.trim();
 if(/^unknown author$/i.test(a))a='';
 t=stripQueryNoise(t,author);if(a)t=stripAuthorFromTitle(t,a);
 if(a&&norm(t).includes(norm(a)))a='';
 let ser=(series||'').trim();
 if(ser&&norm(t).includes(norm(ser).replace(/^the /,'')))ser='';
 return normalizeQuery((t+' '+ser+' '+a).trim());}
function narratorAfterMatch(existing,id3,itemEd,candNar,candEd){
 if(existing&&existing.trim())return existing.trim();
 const hasEd=!!(itemEd&&itemEd.trim());
 const candMatches=!hasEd||norm(candEd)===norm(itemEd);
 if(id3&&id3.trim())return id3.trim();
 if(hasEd&&!candMatches)return itemEd.replace(' Edition','');
 if(candNar&&candNar.trim())return candNar.trim();
 if(hasEd)return itemEd.replace(' Edition','');return '';}
const appliedTitle=t=>(t||'').replace(/\s*\((full[- ]cast|dramatised|dramatized|unabridged|abridged)[^)]*\)\s*$/i,'')
 .replace(/,\s*book\s+\d+\s*$/i,'').replace(/ +/g,' ').trim();
function candidateKey(title,author,narrator,edition){
 const ed=norm(edition);let nar='';
 if(narrator&&narrator.trim()){const w=norm(narrator.split(',')[0]).split(' ');
  if(w.length)nar=w[w.length-1];}
 return norm(appliedTitle(title))+'|'+norm(author)+'|'+(ed||nar);}
function isCommentary(cand,target){const x=' '+norm(cand)+' ',t=' '+norm(target)+' ';
 const marks=[' ethos in ',' analysis ',' summary ',' study guide ',' book analysis ',
  ' bright summaries ',' trivia ',' unofficial ',' summary of ',' summaries ',
  ' companion guide ',' unofficial guide ',' book notes ',' notes on ',' criticism ',
  ' critical ',' essays ',' essay ',' themes in ',' discussion guide ',' sparknotes ',
  ' cliffsnotes ',' bookrags ',' selected themes ',' reading of ',' companion to ',
  ' guide to the ',' blooms ',' bloom s ',' poster book ',' sticker book ',
  ' coloring book ',' colouring book ',' activity book '];
 return marks.some(m=>x.includes(m)&&!t.includes(m));}
function hardExcludeCommentary(title,subtitle,author,target,explicitQuery){
 const q=' '+norm(explicitQuery)+' ';
 if([' analysis ',' summary ',' summaries ',' study guide ',' trivia ',' unofficial ',
  ' companion ',' ethos ',' sparknotes ',' cliffsnotes '].some(m=>q.includes(m)))return false;
 if(isCommentary((title||'')+' '+(subtitle||''),target))return true;
 const au=' '+norm(author)+' ';
 return [' bright summaries ',' book analysis ',' sparknotes ',' cliffsnotes ',
  ' bookrags ',' study guide ',' summaries ',' trivia '].some(m=>au.includes(m));}
function isDerivativeWork(candTitle,candSub,target,targetAuthor,explicitQuery){
 const q=' '+norm(explicitQuery)+' ';
 if(/\b(summary|summarised|summarized|review|interview)\b/.test(q))return false;
 const cand=norm((candTitle||'')+' '+(candSub||'')),tgt=norm(target);
 if(!cand||!tgt||cand===tgt)return false;
 if(cand.startsWith(tgt+' ')){const rest=cand.slice(tgt.length+1);
  if(/^(a novel|novel|unabridged|abridged|full cast|dramatised|dramatized|edition|illustrated|complete|audiobook)( edition)?$/.test(rest))return false;}
 const pat=/^(summary|summarised|summarized)\b/.test(cand)||/\bsummary of\b/.test(cand)
  ||/\b(summarised|summarized)\b/.test(cand)||/\bsummary$/.test(cand)
  ||/^(a |the )?review\b/.test(cand)||/\bbook review\b/.test(cand)||/\breview of\b/.test(cand)
  ||/\b(a|an|the) review$/.test(cand)||/^reviewing\b/.test(cand)
  ||/^interviews? with\b/.test(cand)||/\binterviews? with\b/.test(cand)
  ||/\b(a|an|the) interview$/.test(cand);
 if(!pat)return false;
 const surname=targetAuthor?norm(targetAuthor).split(' ').pop():'';
 if(cand.includes(tgt)){const rest=cand.replace(tgt,' ').replace(/ +/g,' ').trim();
  if(surname&&tokens(rest).has(surname))return true;
  if(!/\b(summary|summarised|summarized|review|interview|of|a|an|the|with|author)\b/.test(rest)
   ||rest.replace(/\b(summary|summarised|summarized|review|interview|of|a|an|the|with|author)\b/g,' ')
     .replace(/ +/g,' ').trim().length>2)return false;
  return true;}
 const want=distinctiveTokens(target,'');
 for(const w of['summary','summarised','summarized','review','interview'])want.delete(w);
 const have=tokens(cand);let present=0;for(const w of want)if(have.has(w))present++;
 if(want.size&&present>=Math.max(1,(want.size+1)/2)&&present/want.size>=0.5)return true;
 return surname.length>=3&&have.has(surname);}
const derivativeDownRanked=(score,d)=>d?Math.min(Math.max(0,score-35),54):score;
function autoApplyDecision(conf,titleConf,secondConf,secondDifferent,authorOk){
 if(!authorOk)return false;
 if(secondDifferent&&secondConf>=conf-3&&conf<98)return false;
 return (conf>=90&&titleConf>=70)||(conf>=88&&titleConf>=80)
  ||(titleConf>=92&&conf>=85)||(titleConf>=100&&conf>=80);}
const exactTitleFloor=(score,tc,capped,trusted,surname,audio)=>
 (capped||tc<92||(trusted&&!surname))?score:Math.max(score,audio?88:85);
function confidence(a,b){const x=tokens(a),y=tokens(b);if(!x.size||!y.size)return 0;
 let hit=0;for(const s of x)if(y.has(s))hit++;return Math.floor(hit*100/Math.max(x.size,y.size));}
function stripNoise(s){return stripQueryNoise(s||'','')
 .replace(/\b(bbc radio|bbc audio|audible studios|full cast|unabridged|abridged)\b/gi,' ');}
function titleTokenScore(a,b){const x=norm(stripNoise(a)),y=norm(stripNoise(b));
 if(!x||!y)return 0;if(x===y)return 100;
 const xs=tokens(x),ys=tokens(y);if(!xs.size||!ys.size)return 0;
 let hit=0;for(const t of xs)if(ys.has(t))hit++;
 let f1=Math.round(200*hit/(xs.size+ys.size));const mn=Math.min(xs.size,ys.size);
 if(hit===mn&&mn>=2)f1=Math.max(f1,88);else if(hit===mn&&mn===1)f1=Math.max(f1,70);
 if((' '+y+' ').includes(' '+x+' ')||(' '+x+' ').includes(' '+y+' '))f1=Math.max(f1,92);
 return Math.min(100,f1);}
const primaryAuthor=a=>(a||'').split(/\s*(?:,|;| and | & )\s*/i)[0].trim();
function authorScore(aa,ba){if(!aa||!ba||!aa.trim()||!ba.trim())return -1;
 return confidence(primaryAuthor(aa),primaryAuthor(ba));}
function authorSurnameMatch(aa,ba){if(!aa||!ba)return false;
 const sa=norm(primaryAuthor(aa)).split(' ').pop(),sb=norm(primaryAuthor(ba)).split(' ').pop();
 return !!sa&&sa===sb;}
const isPlaceholderAuthor=a=>{const x=norm(a);return !x||['unknown','unknown author',
 'various','various authors','narrator','anonymous','author'].includes(x)
 ||x.startsWith('narrated by');};
const PUBLISHERS=['pottermore','audible studios','audible','penguin audio','penguin books',
 'harperaudio','harpercollins','bbc radio','bbc audio','bbc','random house audio',
 'random house','simon schuster audio','simon and schuster audio','macmillan audio',
 'hachette audio','full cast','recorded books','blackstone audio','tantor audio',
 'brilliance audio','listening library','scholastic audio','bloomsbury publishing',
 'knopf doubleday','doubleday','puffin books','ladybird books'];
const isPublisherAuthor=a=>PUBLISHERS.includes(norm(a));
const isBadAuthor=a=>isPlaceholderAuthor(a)||isPublisherAuthor(a)
 ||norm(a).split(' ').filter(Boolean).length>5;
function cleanDesc(s){if(!s)return '';
 let x=String(s).replace(/<br\s*\/?>/gi,' ').replace(/<\/(p|div|li)>/gi,' ')
  .replace(/<[^>]*>/g,' ');
 x=x.replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCodePoint(parseInt(h,16)))
  .replace(/&#(\d+);/g,(m,d)=>String.fromCodePoint(parseInt(d,10)))
  .replace(/&nbsp;/gi,' ').replace(/&quot;/gi,'"').replace(/&apos;/gi,"'")
  .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&amp;/gi,'&');
 return x.replace(/\s+/g,' ').trim();}
const cleanBookTitle=t=>(t||'').replace(/\s*\((various artists|various|unabridged|abridged|audiobook|full cast|dramatised|dramatized|\d{4})\)\s*/gi,' ').replace(/ +/g,' ').trim();
const JUNK_AUTHORS=['john williams','aristides ruiz','dena neusner','mary grandpre','jim kay','brian selznick','douglas carrel'];
const isJunkAuthor=a=>JUNK_AUTHORS.includes(norm(a))||/\b(illustrator|illustrated by|composer|music by|adapted by|translator|editor)\b/i.test(a||'');
function pickAuthor(list,book){const arr=(list||[]).map(x=>typeof x==='string'?x:(x&&x.name)||'').filter(Boolean);
 if(!arr.length)return '';
 const want=book&&!isBadAuthor(book.author)?book.author:'';
 if(want){const hit=arr.find(a=>authorSurnameMatch(want,a));if(hit)return hit;}
 const known=KNOWN_SERIES.find(k=>book&&norm(book.series||'').includes(norm(k.series).replace(/^the /,'')));
 if(known){const hit=arr.find(a=>authorSurnameMatch(known.author,a));if(hit)return hit;}
 return arr.find(a=>!isJunkAuthor(a)&&!isBadAuthor(a))||arr[0];}
const sourceRank=src=>/audible/i.test(src||'')?12:/apple|itunes/i.test(src||'')?10:/google/i.test(src||'')?8:/open library/i.test(src||'')?0:4;
function stableBookId(b){const t=norm(cleanBookTitle(b.title||''));
 const known=KNOWN_SERIES.flatMap(k=>k.books.map(([f,no])=>({k,f,no}))).find(x=>t.includes(x.f));
 if(known)return norm(known.k.series)+'|'+known.no+'|'+norm(known.k.author);
 return [isGenericSeries(b.series)?'':norm(b.series||''),isGenericSeries(b.series)?'':(b.seriesNo||''),t,norm(isBadAuthor(b.author)?'':b.author)].join('|');}
const isbnNorm=v=>{const x=(v||'').replace(/[^0-9Xx]/g,'').toUpperCase();
 return(x.length===13||x.length===10)?x:'';};
function extractIsbn(...texts){for(const t of texts){if(!t)continue;
 const m=String(t).match(/(?:urn:isbn:|isbn[:\s]*)?([0-9][0-9\- ]{8,}[0-9Xx])/i);
 if(m&&isbnNorm(m[1]))return isbnNorm(m[1]);}return '';}
function titleQueryVariants(raw){
 const out=[];const add=v=>{v=(v||'').replace(/ +/g,' ').trim();
  if(v&&!out.includes(v))out.push(v);};
 if(!raw)return out;
 const full=raw.trim().replace(/^\[?\s*(?:0\d{1,2}(?=[\s\-–—.)\]:])|0(?=\s)|\d{1,3}\s*[.)\]:](?=\s|[-–—]))\]?\s*(?:[-–—]\s*)?/,'')
  .replace(/^\d{1,3}\s+[-–—]\s+(?=[A-Za-z])/,'').trim()||raw.trim();
 add(full);
 let sep=-1;for(let i=0;i<full.length;i++){const ch=full[i];
  if(ch===':'||ch==='：'){sep=i;break;}
  if((ch==='-'||ch==='–'||ch==='—')&&i>0&&i<full.length-1
   &&/\s/.test(full[i-1])&&/\s/.test(full[i+1])){sep=i;break;}}
 if(sep>0){const main=full.slice(0,sep).trim().replace(/[-–—:,]+$/,'').trim();
  const sub=full.slice(sep+1).trim().replace(/^[-–—:,]+/,'').trim();
  const bookPrefix=/^(book|part|volume|vol\.?|chapter|disc|cd|track)\s*\d+(\.\d+)?$/i.test(main);
  if(/^[0-9]+$/.test(main))return out;
  if(main.length>=2&&!bookPrefix)add(main);
  if(sub.length>=2&&!/^(book|part|volume|vol\.?)\s*\d+(\.\d+)?$/i.test(sub)){
   add(sub);if(main&&!bookPrefix)add(main+' '+sub);}}
 return out;}
function seriesIndexFromName(n){if(!n)return 0;
 const x=String(n).replace(/\bBBC\s+Radio\s*#?\s*\d+\b/i,'BBC Radio');
 let m=x.match(/\b(?:book|part|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\b/i);
 if(m)return parseFloat(m[1]);
 m=x.match(/^\s*0*(\d{1,3})(?:\.\d+)?\s*[-.:)]/);if(m)return parseFloat(m[1]);
 m=x.match(/^\s*0*(\d{1,3})\s+-\s+/);if(m)return parseFloat(m[1]);
 m=x.match(/^.+?\s+(?:book\s*)?#?\s*(0\d|\d{1,2}(?:\.\d+)?)\s*[-–—:]\s+\S/);
 if(m&&parseFloat(m[1])<=99)return parseFloat(m[1]);return 0;}


// Parent folder as series hint: "The Boxcar Children Mysteries
// Books 0.5-25" -> The Boxcar Children Mysteries; "The Find-Outers
// Series (Books 1-15) by Enid Blyton" -> The Find-Outers + author;
// "SPY SCHOOL SERIES" -> Spy School. Range/by-author/series words
// are folder packaging, not part of the series name.
const GENERIC_SERIES=/^(chapter|part|disc|cd|track|book|volume|vol|section|episode)(\s*\d+(\.\d+)?)?$/i;
const isGenericSeries=v=>GENERIC_SERIES.test(norm(v||''));
function cleanSeriesHint(raw){
 if(!raw)return {series:'',author:''};
 let x=cleanBookTitle(String(raw).replace(/_/g,' ').replace(/\s+/g,' ').trim());
 let author='';
 const by=x.match(/\s+by\s+((?:\p{Lu}\.?\s*){0,3}\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,2})\s*$/u);
 if(by){author=by[1].trim();x=x.slice(0,by.index).trim();}
 x=x.replace(/\s*[\[(][^\])]*\bbooks?\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?[^\])]*[\])]\s*/gi,' ')
    .replace(/\s*[\[(]\s*$/,'')
    .replace(/\s*[-–—:]?\s*\bbooks?\s*\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?\s*$/i,'')
    .replace(/\s*[-–—:]?\s*(complete|full|entire)?\s*(series|collection|box set|saga|trilogy|quartet)\s*$/i,'')
    .replace(/\s+/g,' ').replace(/\s*[-–—:,]+$/,'').trim();
 if(x&&x===x.toUpperCase()&&/[A-Z]/.test(x))
  x=x.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())
     .replace(/\bAnd\b/g,'and').replace(/\bOf\b/g,'of').replace(/\bThe\b/g,'The');
 if(/^(kids|my|maggie|audiobooks?|books|library|downloads?)\b/i.test(x)||isGenericSeries(x))x='';
 return {series:x,author};}

// General series patterns in a title/folder/file name, e.g.
// "The Boxcar Children 02 - Surprise Island", "Boxcar Children #2 -
// Surprise Island", "Surprise Island (The Boxcar Children, Book 2)",
// "Magic Tree House Book 3: Mummies in the Morning". Returns
// {series, seriesNo, title} or null. Guards stop quantity titles
// ("12 Years a Slave"), chapter files and years being read as series.
function parseSeriesPattern(raw){
 if(!raw)return null;
 let x=cleanBookTitle(String(raw).replace(/_/g,' ')
  .replace(/\.(mp3|m4b|m4a|aac|flac|ogg|opus|wav|epub|kepub|pdf)$/i,'')
  .replace(/\s+/g,' ').trim());
 const cleanSeries=v=>v.replace(/\s*[-–—:,]+$/,'').replace(/^[-–—:,]+\s*/,'')
  .replace(/,\s*$/,'').trim();
 const ok=(series,no,title)=>{
  series=cleanSeries(series||'');title=(title||'').trim()
   .replace(/^[-–—:,]+\s*/,'').trim();
  if(!series||series.length<3||!(no>0)||no>99||!title||title.length<2)return null;
  if(/^(chapter|part|disc|cd|track|book|volume|vol)\b/i.test(title))return null;
  if(isGenericSeries(series)||/^(chapter|part|disc|cd|track|section|episode)\b/i.test(series))return null;
  if(/^\d+(?:\.\d+)?\)?$/.test(title))return null; // "Books 0.5-25" range
  if(/\b(books|series)\s*\(?$/i.test(series))return null;
  if(/^(the\s+)?(complete|collection|omnibus)$/i.test(series))return null;
  if(/^(19|20)\d\d$/.test(String(no)))return null;
  return {series,seriesNo:no,title};};
 // Title-first, series-after: "Surprise Island The Boxcar Children
 // Mysteries, Book 2", "The Caboose Mystery The Boxcar Children
 // Mysteries, Vol. 11", "The Lighthouse Mystery The Boxcar
 // Children Mysteries #8". Marker at the end; split title/series
 // at a dash or at the series' leading "The".
 let m=x.match(/^(.+?)(?:\s*,\s*|\s+)(?:book|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\s*$/i);
 if(m){
  const head=m[1].trim(),no=parseFloat(m[2]);
  const dash=head.split(/\s+[-–—]\s+/);
  if(dash.length>=2){const r=ok(dash.slice(1).join(' - '),no,dash[0]);if(r)return r;}
  let split=-1,idx=0;
  while(true){const i=head.toLowerCase().indexOf(' the ',idx);
   if(i<0)break;if(i>0)split=i;idx=i+1;}
  if(split>0){const r=ok(head.slice(split+1),no,head.slice(0,split));if(r)return r;}
 }
 m=x.match(/^(.+?)\s*\(([^()]+?)(?:,|\s+)?\s*(?:book|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\)\s*$/i);
 if(m)return ok(m[2],parseFloat(m[3]),m[1]);
 m=x.match(/^(.+?)\s*\(([^()]+?)\s+#\s*(\d+(?:\.\d+)?)\)\s*$/i);
 if(m)return ok(m[2],parseFloat(m[3]),m[1]);
 m=x.match(/^(.+?)\s*[-–—:]\s*(?:book|volume|vol\.?|part|#)\s*(\d+(?:\.\d+)?)\s*(?:[-–—:]\s*|\s+)(.+)$/i);
 if(m)return ok(m[1],parseFloat(m[2]),m[3]);
 m=x.match(/^(.+?)\s+(?:book|volume|vol\.?|part|#)\s*(\d+(?:\.\d+)?)\s*(?:[-–—:]\s*|\s+)(.+)$/i);
 if(m&&!/^(book|part|chapter)$/i.test(m[1].trim()))return ok(m[1],parseFloat(m[2]),m[3]);
 // Plain number: "Series Name 02 - Volume Title". Require a
 // multi-word series or a zero-padded number, so "Apollo 13 - ..."
 // style one-word names and quantity titles stay untouched.
 m=x.match(/^(.+?)\s+(0\d|\d{1,2}(?:\.\d+)?)\s*[-–—:]\s*(.+)$/);
 if(m){const series=m[1].trim(),words=series.split(/\s+/).length;
  const last=norm(series).split(' ').pop();
  if((words>=2||/^0\d$/.test(m[2]))&&!/^(years|year|men|women|days|hours|ways|things|steps|rules|secrets)$/.test(last))
   return ok(series,parseFloat(m[2]),m[3]);}
 m=x.match(/^(.+?)\s+#\s*(\d+(?:\.\d+)?)\s+(.+)$/);
 if(m)return ok(m[1],parseFloat(m[2]),m[3]);
 return null;}

// Known series order (reading order) — Android gets this from Audible
// relationships; offline fallback so shelves sort correctly pre-match.
const KNOWN_SERIES=[
 {series:'The Chronicles of Narnia',author:'C. S. Lewis',books:[
  ['magicians nephew',1],['lion the witch and the wardrobe',2],['horse and his boy',3],
  ['prince caspian',4],['voyage of the dawn treader',5],['silver chair',6],['last battle',7]]},
 {series:'Magic Tree House',author:'Mary Pope Osborne',books:[
  ['dinosaurs before dark',1],['knight at dawn',2],['mummies in the morning',3],
  ['pirates past noon',4],['night of the ninjas',5],['afternoon on the amazon',6],
  ['sunset of the sabertooth',7],['midnight on the moon',8],
  ['dolphins at daybreak',9],['ghost town at sundown',10],['lions at lunchtime',11],
  ['polar bears past bedtime',12]]},
 {series:'The Boxcar Children',author:'Gertrude Chandler Warner',books:[
  ['boxcar children',1],['surprise island',2],['yellow house mystery',3],
  ['mystery ranch',4],['mikes mystery',5],['blue bay mystery',6],
  ['woodshed mystery',7],['lighthouse mystery',8],['mountain top mystery',9],
  ['schoolhouse mystery',10],['caboose mystery',11],['houseboat mystery',12],
  ['snowbound mystery',13],['tree house mystery',14],['bicycle mystery',15],
  ['mystery in the sand',16],['mystery behind the wall',17],
  ['bus station mystery',18],['benny uncovers a mystery',19],['aldens of fair meadow farm',0.5]]},
 {series:'Harry Potter',author:'J. K. Rowling',books:[
  ['philosophers stone',1],['chamber of secrets',2],['prisoner of azkaban',3],
  ['goblet of fire',4],['order of the phoenix',5],['half blood prince',6],['deathly hallows',7]]}];
function detectSeries(book){
 if(book.seriesManual)return book;
 let title=cleanBookTitle(book.title||'');book.title=title;
 // Repair v18/v19 over-triggering on saved libraries: a generic
 // "series" (Chapter/Part/...) or the book's own title as series
 // (its folder) is not a series. Manual assignments untouched above.
 if(isGenericSeries(book.series)||(book.series&&norm(book.series)===norm(title)&&!(book.seriesNo>0)&&!/\b(series|collection|box set|books?\s*\d)/i.test(book.groupName||''))){
  book.series='';book.seriesNo=0;}
 if(isBadAuthor(book.author)&&!book.authorManual){
  let by=title.match(/^(.+?)\s+by\s+((?:\p{Lu}\.?\s*){0,3}\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){0,2})$/u);
  if(by&&by[1].trim().split(/\s+/).length>=2){book.author=by[2].trim();book.title=title=by[1].trim();}
  else{let at=title.match(/^((?:\p{Lu}\.\s*){0,2}\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){1,2})\s+[-–—]\s+(.+)$/u);
   if(at&&!/\b(the|of|and|mysteries|adventures)\b/i.test(at[1])&&at[2].trim().split(/\s+/).length>=2){
    book.author=at[1].trim();book.title=title=at[2].trim();}}}
 let parsedNo=false;
 // Folder hint first when the title contains it (series-after
 // titles): "The Lightning Thief Percy Jackson and the Olympians,
 // Book 1" inside "Percy Jackson & the Olympians" must split at the
 // hint, not at the last "the".
 const earlyHint=cleanSeriesHint(book.groupName);
 if(earlyHint.series){
  const nt0=norm(title),nh0=norm(earlyHint.series);
  const at=nt0.indexOf(nh0);
  if(at>0){
   const marker0=title.match(/\b(?:book|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\s*$/i);
   if(marker0){
    // map normalized index back approximately via word count
    const beforeWords=nt0.slice(0,at).trim().split(' ').filter(Boolean).length;
    const before=title.split(/\s+/).slice(0,beforeWords).join(' ')
     .replace(/\s*[-–—:,]+$/,'').trim();
    if(before){book.title=title=before;book.series=earlyHint.series;
     book.seriesNo=parseFloat(marker0[1]);parsedNo=true;}
   }
  }
 }
 // "Series 02 - Volume" / "Volume (Series, Book 2)" in title, folder
 // or file name: split into series + number + clean volume title so
 // matching searches the volume, not the whole collection string.
 const trackName=(book.tracks&&book.tracks[0])?book.tracks[0].name:'';
 const trackIsChapter=/^(chapter|part|disc|cd|track|ch)\b/i.test(cleanBookTitle(trackName||''));
 for(const srcText of parsedNo?[]:[title,trackIsChapter?'':trackName]){
  const pat=parseSeriesPattern(srcText);
  if(pat){book.series=pat.series;book.seriesNo=pat.seriesNo;
   if(norm(pat.title)!==norm(title)||srcText===title){book.title=pat.title;title=pat.title;}
   parsedNo=true;break;}}
 // Leading number + a series folder: "02 - Surprise Island" inside
 // "The Boxcar Children" (scanner also assigns this; saved libraries
 // from older scans get fixed here without a rescan).
 if(book.groupName&&!book.series){
  const lead=title.match(/^0*(\d{1,2}(?:\.\d+)?)\s*[-–—:.]\s*(.+)$/);
  const g=cleanBookTitle(book.groupName)
   .replace(/\s*[-–—:]?\s*(collection|series|box set)\s*$/i,'').trim();
  if(lead&&g&&norm(g)!==norm(lead[2])&&!/^(chapter|part|disc|cd|track)\b/i.test(lead[2])
   &&!isBadAuthor(g)&&norm(g)!==norm(book.author)){
   book.series=g;book.seriesNo=parseFloat(lead[1]);book.title=lead[2].trim();title=book.title;parsedNo=true;}}
 const src=title+' '+(book.groupName||'');
 const knownTitle=norm(title).replace(/^(the )?chronicles of narnia /,'')
  .replace(/^chronicles of narnia /,'');
 for(const k of KNOWN_SERIES){
  const inTitle=norm(title).includes(norm(k.series).replace(/^the /,''))
   ||norm(book.series||'').includes(norm(k.series).replace(/^the /,''));
  for(const [frag,no] of [...k.books].sort((a,b)=>b[0].length-a[0].length)){
   if(knownTitle.includes(frag)||norm(title).includes(frag)){
    if(inTitle||knownTitle.includes(frag)){
     if(!book.series||norm(book.series).includes(norm(k.series).replace(/^the /,''))
        ||norm(k.series).includes(norm(book.series).replace(/^the /,'')))
      book.series=k.series;
     if(!book.seriesManual&&!parsedNo&&!(book.seriesNo>0&&norm(title)===norm(k.series)))book.seriesNo=no;book.authorTrusted=true;
     if((isBadAuthor(book.author)||authorSurnameMatch(book.author,k.author))&&!book.authorManual)book.author=k.author;
     // Volume title without series prefix, like Android applied title.
     const seg=title.split(/\s+[-–—:]\s+/);
     if(seg.length>=2&&norm(seg[0]).includes(norm(k.series).replace(/^the /,'')))
      book.title=seg.slice(1).join(' - ').trim();
     return book;}}}}
 // Parent folder hint: series folder packaging cleaned off; books
 // inside inherit it (title-only files, "Beginning" prequel with no
 // number, series-after titles without a "The" to split on).
 const hint=cleanSeriesHint(book.groupName);
 if(hint.author&&isBadAuthor(book.author)&&!book.authorManual)book.author=hint.author;
 if(hint.series&&!book.series&&(norm(hint.series)!==norm(title)||/\b(series|collection|box set|books?\s*\d)/i.test(book.groupName||''))&&!(book.author&&norm(hint.series).includes(norm(book.author))&&norm(hint.series).includes(norm(title)))){
  const nt=norm(title),nh=norm(hint.series);
  const marker=title.match(/\b(?:book|volume|vol\.?|#)\s*(\d+(?:\.\d+)?)\s*$/i);
  if(nt!==nh&&nt.includes(nh)){
   book.series=hint.series;
   if(marker)book.seriesNo=parseFloat(marker[1]);
   const before=title.slice(0,nt.indexOf(nh)).replace(/\s*[-–—:,]+$/,'').trim();
   // title-first: volume title sits before the series name
   const wordsBefore=before.split(/\s+/).filter(Boolean).length;
   if(before&&wordsBefore>=1&&norm(before)!==nh&&marker)book.title=title=before;
   parsedNo=!!marker;
  }else if(book.tracks&&book.tracks.length===1&&
   !(/^(\p{Lu}[\p{L}'’.-]*\s+){1,3}\p{Lu}[\p{L}'’.-]*$/u.test(hint.series)
     &&!/\b(the|of|and|mysteries|adventures)\b/i.test(hint.series))){
   // One file per book inside a named series folder (not an author
   // folder of standalones: person-like hint, no number evidence).
   book.series=hint.series;
   if(marker)book.seriesNo=parseFloat(marker[1]);
   else if(/\b(beginning|prequel)\b/i.test(title))book.seriesNo=0.5;
   parsedNo=!!book.seriesNo;
  }
 }
 const rules=[[/^Harry Potter\\b/i,'Harry Potter'],[/^Adrian Mole\b/i,'Adrian Mole'],
  [/\bMalory Towers\b/i,'Malory Towers'],[/\bNaughtiest Girl\b/i,'The Naughtiest Girl'],
  [/^The Mystery of\b/i,'The Five Find-Outers'],
  [/^(The )?Chronicles of Narnia\b/i,'The Chronicles of Narnia']];
 for(const [re,name] of rules)if(re.test(title)){book.series=name;
  if(!book.seriesNo)book.seriesNo=seriesIndexFromName(src);return book;}
 let m=src.match(/\(([^()#]+?)(?:,|\s+#|\s+book)\s*#?(\d+(?:\.\d+)?)\)/i);
 if(m&&m[1].trim().length>2){book.series=m[1].replace(/,\s*$/,'').trim();book.seriesNo=parseFloat(m[2]);return book;}
 m=title.match(/^(.+?)\s+(?:book|#)\s*(\d+(?:\.\d+)?)\s*[-:]\s*(.+)$/i);
 if(m){book.series=m[1].trim();book.seriesNo=parseFloat(m[2]);return book;}
 m=src.match(/\bbook\s+(\d+(?:\.\d+)?)\s+of\s+(?:the\s+)?(.+?)(?:\s+series)?$/i);
 if(m){book.series=m[2].trim();book.seriesNo=parseFloat(m[1]);return book;}
 // "Series Name - Volume Title" where series already known from folder
 if(book.series){const seg=title.split(/\s+[-–—:]\s+/);
  if(seg.length>=2&&norm(seg[0])===norm(book.series))
   book.title=seg.slice(1).join(' - ').trim();
  if(!book.seriesNo)book.seriesNo=seriesIndexFromName(src);}
 return book;}
function editionOfBook(b){return b.edition||editionOf(b.title,b.groupName,b.series,
 (b.tracks||[]).map(t=>t.name).join(' '));}
function differentEdition(narA,edA,narB,edB){
 if(edA&&edB&&norm(edA)!==norm(edB))return true;
 if(narA&&narB&&!authorSurnameMatch(narA,narB)
  &&norm(narA.split(',')[0])!==norm(narB.split(',')[0]))return true;
 return false;}
function richness(b){return (b.userConfirmed?1000:0)+(b.conf||0)
 +(isBadAuthor(b.author)?0:50)+(b.coverUrl||b.coverId?20:0)
 +(b.desc?10:0)+(b.narrator?10:0);}
function mergeTracks(keep,other){
 const nameKey=t=>norm(stripQueryNoise(t.name||t.label||'',''));
 const kNames=new Set(keep.tracks.map(nameKey)),oNames=new Set(other.tracks.map(nameKey));
 let overlap=0;for(const n of oNames)if(kNames.has(n))overlap++;
 const sameSet=overlap>=Math.max(1,Math.ceil(Math.min(kNames.size,oNames.size)*0.5));
 if(sameSet){ // duplicate copies of same chapters: keep richer/larger set
  if(other.tracks.length>keep.tracks.length
   ||(other.tracks.length===keep.tracks.length&&richness(other)>richness(keep)))
   keep.tracks=other.tracks;
  return;}
 const ids=new Set(keep.tracks.map(t=>t.id));
 for(const t of other.tracks)if(!ids.has(t.id)&&!kNames.has(nameKey(t)))keep.tracks.push(t);
 keep.tracks.sort((a,b)=>(a.name||'').localeCompare(b.name||'','en-GB',{numeric:true}));}
function mayMergeBooks(a,b){
 // TidyLogic safeguards: distinct numbered volumes never merge on
 // series+number alone; different narrator/edition stays separate.
 if(a.seriesNo>0&&b.seriesNo>0&&Math.abs(a.seriesNo-b.seriesNo)>0.01
  &&norm(a.series)===norm(b.series)&&a.series)return false;
 if(differentEdition(a.narrator,editionOfBook(a),b.narrator,editionOfBook(b))
  &&a.tracks[0]&&b.tracks[0]&&a.tracks[0].id!==b.tracks[0].id)return false;
 const ta=norm(appliedTitle(a.title)),tb=norm(appliedTitle(b.title));
 const stripSeries=(t,s)=>{let x=t;const sn=norm(s).replace(/^the /,'');
  if(sn&&x.startsWith(sn+' '))x=x.slice(sn.length+1);
  if(sn&&x.startsWith('the '+sn+' '))x=x.slice(sn.length+5);return x;};
 const ca=stripSeries(ta,a.series),cb=stripSeries(tb,b.series);
 const titleSame=ta===tb||ca===cb||ca===tb||ta===cb;
 if(!titleSame)return false;
 const authOk=isBadAuthor(a.author)||isBadAuthor(b.author)
  ||authorSurnameMatch(a.author,b.author);
 if(!authOk)return false;
 // Same volume number (or one unknown) + same title = duplicate.
 return true;}

const COLLECTION_TITLES={'magic tree house':['Dinosaurs Before Dark','The Knight at Dawn','Mummies in the Morning','Pirates Past Noon','Night of the Ninjas','Afternoon on the Amazon','Sunset of the Sabertooth','Midnight on the Moon','Dolphins at Daybreak','Ghost Town at Sundown','Lions at Lunchtime','Polar Bears Past Bedtime']};
function collectionRangeOf(b){
 // Only the book's own title/file can make it a collection; a range
 // in the parent folder ("(Books 1-15)") describes the folder.
 for(const src of [b.title,(b.tracks&&b.tracks.length===1)?b.tracks[0].name:'']){
  if(!src)continue;
  const m=String(src).match(/\bbooks?\s*(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\b/i);
  if(!m)continue;
  const from=+m[1],to=+m[2];if(!(to>from)||to-from>30)continue;
  let series=String(src).slice(0,m.index).replace(/\s*[-–—:]?\s*(collection|omnibus|box set|complete|full)?\s*$/i,'').replace(/\s*[-–—:]\s*$/,'').trim();
  series=cleanSeriesHint(cleanBookTitle(series)).series;
  if(series)return{from,to,count:to-from+1,series};}
 return null;}
function expandCollections(list){
 const out=[];
 for(const b of list||[]){
  if(b.collectionPart){out.push(b);continue;}
  const r=collectionRangeOf(b);
  if(!r||!(b.tracks||[]).length){out.push(b);continue;}
  const known=COLLECTION_TITLES[norm(r.series)]||[];
  const mk=n=>known[n-1]||(r.series+' Book '+n);
  if(b.tracks.length>1){
   const parts=b.tracks.map((t,i)=>{
    let title=cleanBookTitle(String(t.name||t.label||'').replace(/\.(mp3|m4b|m4a|aac|flac|ogg|opus|wav)$/i,'')
      .replace(/^(?:book\s*)?0*\d{1,2}\s*[-–—:.\)]\s*/i,'').trim());
    const no=seriesIndexFromName(t.name)||(r.from+i);
    return{t,title,no};});
   if(parts.some(p=>!p.title||/^(chapter|part|disc|cd|track)\b/i.test(p.title))
    ||new Set(parts.map(p=>norm(p.title))).size<2){out.push(b);continue;}
   for(const p of parts)out.push({...b,id:b.id+'|book'+p.no,title:p.title,
    series:r.series,seriesNo:p.no,collectionPart:p.no,collectionOf:r.count,
    desc:cleanDesc(b.desc),tracks:[{...p.t,label:p.title}]});
   continue;}
  for(let n=r.from;n<=r.to;n++)out.push({...b,id:b.id+'|book'+n,title:mk(n),
   series:r.series,seriesNo:n,collectionPart:n,collectionOf:r.count,
   startFraction:(n-r.from)/r.count,desc:cleanDesc(b.desc),
   tracks:[{...b.tracks[0],label:mk(n)+' (in collection file, books '+r.from+'-'+r.to+')'}]});}
 return out;}
function dedupeBooks(input){
 const out=[];
 for(const raw of expandCollections(input)){
  const b=detectSeries({...raw,desc:cleanDesc(raw.desc),tracks:[...(raw.tracks||[])]});
  if(!b.isbn)b.isbn=extractIsbn(b.title,b.groupName,
   ...(b.tracks||[]).map(t=>t.name));
  const keep=out.find(x=>mayMergeBooks(x,b));
  if(!keep){out.push(b);continue;}
  const richer=richness(b)>richness(keep)?b:keep,poorer=richer===b?keep:b;
  if(!keep.titleManual&&!keep.userConfirmed)keep.title=richer.title;
  if(isBadAuthor(keep.author)&&!isBadAuthor(b.author))keep.author=b.author;
  for(const f of['series','narrator','edition','desc','isbn','coverUrl','coverId',
   'year','durationMin','matchSource','matchWhy'])
   if(!keep[f]&&b[f])keep[f]=b[f];
  if(!keep.seriesNo&&b.seriesNo)keep.seriesNo=b.seriesNo;
  if((b.conf||0)>(keep.conf||0))keep.conf=b.conf;
  if(b.userConfirmed&&!keep.userConfirmed){keep.userConfirmed=true;
   keep.title=b.title;keep.author=b.author;keep.conf=Math.max(90,b.conf||0);
   if(b.coverUrl&&!keep.coverManual)keep.coverUrl=b.coverUrl;}
  mergeTracks(keep,b);
  keep.mergedFrom=(keep.mergedFrom||1)+1;}
 out.sort((a,b)=>(a.series||'').localeCompare(b.series||'')
  ||(a.seriesNo||0)-(b.seriesNo||0)||a.title.localeCompare(b.title));
 return out;}
function needsBetterMatch(b){
 if(!b||b.userConfirmed)return false;
 const titleOk=!!b.title&&b.title.trim().length>=3&&!/^\d+$/.test(b.title.trim());
 const authorOk=!isBadAuthor(b.author);
 if(titleOk&&authorOk&&(b.conf||0)>=70)return false;
 if(titleOk&&authorOk&&b.coverUrl&&(b.conf||0)>=50)return false;
 return !authorOk||!titleOk||(b.conf||0)<70||!b.coverUrl;}
function scoreCandidate(book,c,explicitQuery){detectSeries(book);
 const structured=!explicitQuery;
 const ct=(c.title||'')+(c.subtitle?' '+c.subtitle:'');
 let tc=0;
 const variants=structured?[book.title,...titleQueryVariants(book.title),
   stripQueryNoise(book.title,book.author)]:[explicitQuery,...titleQueryVariants(explicitQuery)];
 for(const v of variants)if(v)tc=Math.max(tc,titleTokenScore(v,ct));
 const tcRaw=tc;
 tc=volumeCappedScore(tc,book.title,ct,book.series,
  isBadAuthor(book.author)?'':book.author,book.narrator||'',
  localSpecifiesVolume(book.title,book.series,book.seriesNo||0));
 const trusted=book.authorManual||book.userConfirmed||book.authorTrusted||(book.conf||0)>=85;
 const effA=trusted&&!isBadAuthor(book.author)?book.author:'';
 const ac=effA?authorScore(effA,c.author):0;
 const isbnHit=!!isbnNorm(book.isbn)&&isbnNorm(book.isbn)===isbnNorm(c.isbn);
 let sc=isbnHit?100:!effA?tc:!c.author?Math.round(tc*0.9)
  :Math.round(tc*0.72+Math.max(0,ac)*0.28);
 const why=[];
 if(isbnHit)why.push('ISBN match');
 if(tc<tcRaw&&norm(cleanBookTitle(ct))!==norm(cleanBookTitle(book.title)))why.push('different volume');
 if(tc>=100)why.push('exact title');else if(tc>=85)why.push('title match');
 else if(tc>=65)why.push('similar title');
 if(effA&&c.author){
  if(authorSurnameMatch(effA,c.author)){why.push('author match');
   if(tc>=80)sc=Math.max(sc,90);}
  else if(ac<40&&!isbnHit){sc=Math.min(sc,49);why.push('different author');}}
 if(isJunkAuthor(c.author)&&!isbnHit){sc=Math.min(sc,effA&&authorSurnameMatch(effA,c.author)?sc:49);why.push('illustrator/composer, not author');}
 if(book.series&&norm(ct).includes(norm(book.series).replace(/^the /,''))){
  sc=Math.min(100,sc+3);why.push('series match');}
 if(book.series&&c.candSeries&&norm(c.candSeries).replace(/^the /,'')===norm(book.series).replace(/^the /,'')){
  sc=Math.min(100,sc+3);why.push('series match');}
 let cn=c.seriesNo||seriesIndexFromName(c.title);
 if(!cn){const ctN=norm(ct);for(const k of KNOWN_SERIES)for(const [frag,no] of k.books)if(ctN.includes(frag)){cn=no;break;}}
 if(book.seriesNo>0&&cn>0&&Math.abs(book.seriesNo-cn)>0.01&&!isbnHit&&tc<92){
  sc=Math.min(sc,45);why.push('different book number');}
 else if(book.seriesNo>0&&cn>0&&Math.abs(book.seriesNo-cn)<0.01){
  sc=Math.min(100,sc+3);why.push('book number match');}
 if(isJunkAuthor(c.author)&&!isbnHit&&!(effA&&authorSurnameMatch(effA,c.author)))sc=Math.min(sc,49);
 if(/podcast/i.test((c.title||'')+' '+(c.author||'')+' '+(c.source||'')))sc=Math.max(0,sc-60);
 const excluded=hardExcludeCommentary(c.title,c.subtitle,c.author,book.title,
  structured?'':explicitQuery);
 if(excluded){sc=0;tc=0;why.push('commentary/guide — excluded');}
 const floored=(excluded||isJunkAuthor(c.author))?0:exactTitleFloor(sc,tc,tc<tcRaw,trusted,
  !!effA&&authorSurnameMatch(effA,c.author),
  /audible|audio/i.test(c.source||''));
 if(floored>sc){sc=floored;why.push('exact title — dirty local author ignored');}
 if(!excluded&&/apple|itunes/i.test(c.source||'')&&/audio/i.test(c.source||'')
  &&sc>=50){const boosted=Math.min(100,sc+5);
  if(boosted>sc){sc=boosted;why.push('Apple Books audio');}}
 if(!excluded&&isDerivativeWork(c.title,c.subtitle,book.title,book.author,
  structured?'':explicitQuery)){
  sc=derivativeDownRanked(sc,true);why.push('summary/review/interview — down-ranked');}
 return {...c,conf:Math.max(0,Math.min(100,sc)),titleConf:tc,
  authorConf:Math.max(0,ac),why:why.join(' · ')};}
function autoApplySafe(book,cand){
 if(!cand||!cand.length||book.userConfirmed)return false;
 const c=cand[0];
 if(hardExcludeCommentary(c.title,c.subtitle,c.author,book.title,''))return false;
 if(isDerivativeWork(c.title,c.subtitle,book.title,book.author,''))return false;
 if(isbnNorm(book.isbn)&&isbnNorm(book.isbn)===isbnNorm(c.isbn))return true;
 const ja=isBadAuthor(book.author)?'':book.author.trim(),ca=(c.author||'').trim();
 const trusted=book.authorManual||book.userConfirmed||book.authorTrusted||(book.conf||0)>=85;
 const authorOk=!ja||!ca||!trusted||authorSurnameMatch(ja,ca);
 if(!authorOk)return false;
 let secondConf=0,secondDifferent=false;
 if(cand.length>1){const d=cand[1];secondConf=d.conf;
  secondDifferent=norm(d.title)!==norm(c.title)
   ||(!!d.author&&!!ca&&!authorSurnameMatch(ca,d.author));}
 if(autoApplyDecision(c.conf,c.titleConf,secondConf,secondDifferent,true))return true;
 return !ja&&c.titleConf>=90&&!!ca&&c.conf>=85;}
function applyMatch(book,c,user){
 if(!user&&book.userConfirmed)return book;
 if(!user&&(isCommentary(c.title,'')||isBadAuthor(c.author)&&isPublisherAuthor(c.author)))
  return book;
 if(!book.titleManual||user)book.title=appliedTitle(c.title);
 const ca=primaryAuthor(c.author);
 if(ca&&!isBadAuthor(ca)&&(!book.authorManual||user))book.author=ca;
 const ed=editionOfBook(book)||c.edition||'';
 if(ed)book.edition=ed;
 const nar=narratorAfterMatch(book.narrator,'',editionOfBook(book),c.narrator,c.edition);
 if(nar)book.narrator=nar;
 if(c.cover&&(!book.coverManual||user)){book.coverUrl=c.cover;
  book.coverAlt=c.coverAlt||'';book.coverManual=false;book.coverMatched=true;}
 if(isbnNorm(c.isbn))book.isbn=isbnNorm(c.isbn);
 if(c.desc)book.desc=cleanDesc(c.desc);
 if(c.year)book.year=c.year;
 if(c.durationMin)book.durationMin=c.durationMin;
 if(c.candSeries&&!book.seriesManual)book.series=c.candSeries;
 if(c.seriesNo&&!book.seriesManual)book.seriesNo=c.seriesNo;
 book.conf=user?Math.max(90,c.conf||0):(c.conf||0);
 if(user)book.userConfirmed=true;else book.matchedAuto=true;
 book.matchedAt=Date.now();book.matchSource=c.source||'';
 book.matchWhy=user?'you confirmed this match':(c.why||'');
 delete book.suggest;
 return detectSeries(book);}
// Candidate fetching: Google Books + Open Library + iTunes (audio+ebook)
// + Audible UK/US, parallel, like Android. fetchJson injected for tests.
async function fetchCandidates(book,explicitQuery,fetchJson){
 const structured=!explicitQuery;
 detectSeries(book);const cleanT=stripQueryNoise(cleanBookTitle(book.title),isBadAuthor(book.author)?'':book.author);
 const qTitle=normalizeQuery(structured?cleanT:explicitQuery.trim());
 const trusted=book.authorManual||book.userConfirmed||book.authorTrusted||(book.conf||0)>=85;
 const qAuthor=structured&&trusted&&!isBadAuthor(book.author)
  ?normalizeQuery(primaryAuthor(book.author)):'';
 const surname=qAuthor?norm(qAuthor).split(' ').pop():'';
 const isbn=isbnNorm(book.isbn);
 const altTitles=titleQueryVariants(book.title).filter(v=>norm(v)!==norm(qTitle)).slice(0,2)
  .map(normalizeQuery);
 const jobs=[];
 jobs.push(async()=>{const out=[];let queries;
  if(structured){queries=[];
   if(isbn)queries.push('isbn:'+isbn);
   queries.push(qAuthor?'intitle:"'+qTitle+'" inauthor:"'+qAuthor+'"':'intitle:"'+qTitle+'"');
   for(const a of altTitles)queries.push(qAuthor?'intitle:"'+a+'" inauthor:"'+qAuthor+'"':'intitle:"'+a+'"');
   queries.push(('"'+qTitle+'" '+surname).trim());
   if(book.series)queries.push('"'+qTitle+'" "'+normalizeQuery(book.series)+'"');
   if(book.series&&book.seriesNo)queries.push(normalizeQuery(book.series)+' book '+book.seriesNo+' '+qTitle);
   for(const a of altTitles)queries.push(a);
   queries.push(qTitle);}
  else queries=[explicitQuery];
  queries=[...new Set(queries.filter(Boolean))];
  for(const q of queries){try{
   const j=await fetchJson('https://www.googleapis.com/books/v1/volumes?maxResults=20&printType=books&country=GB&orderBy=relevance&fields=items(volumeInfo(title,subtitle,authors,imageLinks,publishedDate,description,industryIdentifiers))&q='+encodeURIComponent(q),6000);
   for(const it of j.items||[]){const v=it.volumeInfo||{};const c={title:v.title||'',
     subtitle:v.subtitle||'',author:pickAuthor(v.authors,book),desc:v.description||'',
     source:'Google Books'};
    for(const idf of v.industryIdentifiers||[])
     if(isbnNorm(idf.identifier)){c.isbn=isbnNorm(idf.identifier);break;}
    const th=(v.imageLinks||{}).thumbnail||(v.imageLinks||{}).smallThumbnail||'';
    if(th){c.cover=th.replace(/^http:/,'https:').replace('zoom=1','zoom=3').replace('&edge=curl','');
     c.coverAlt=th.replace(/^http:/,'https:').replace('&edge=curl','');}
    if((v.publishedDate||'').length>=4)c.year=parseInt(v.publishedDate.slice(0,4),10);
    out.push(c);}}catch(e){}
   if(out.some(c=>scoreCandidate(book,c,explicitQuery).conf>=92&&c.author))break;}
  return out;});
 jobs.push(async()=>{const out=[];let urls;
  const base='https://openlibrary.org/search.json?limit=20&language=eng&fields=title,subtitle,author_name,cover_i,first_publish_year,isbn';
  if(structured){urls=[];
   if(isbn)urls.push('https://openlibrary.org/search.json?limit=5&fields=title,author_name,cover_i,first_publish_year,isbn&q=isbn:'+encodeURIComponent(isbn));
   urls.push(base+'&title='+encodeURIComponent(qTitle)+(qAuthor?'&author='+encodeURIComponent(qAuthor):''));
   for(const a of altTitles)urls.push(base+'&title='+encodeURIComponent(a));
   urls.push(base+'&title='+encodeURIComponent(qTitle));
   urls.push(base+'&q='+encodeURIComponent((qTitle+' '+qAuthor).trim()));}
  else urls=[base+'&q='+encodeURIComponent(explicitQuery)];
  for(const u of urls){try{const j=await fetchJson(u,6000);
   for(const d of j.docs||[]){const c={title:d.title||'',subtitle:d.subtitle||'',
     author:pickAuthor(d.author_name,book),year:d.first_publish_year||0,source:'Open Library'};
    for(const v of d.isbn||[])if(isbnNorm(v)){c.isbn=isbnNorm(v);break;}
    if(d.cover_i>0){c.cover='https://covers.openlibrary.org/b/id/'+d.cover_i+'-L.jpg';
     c.coverAlt=c.cover;}
    else if(c.isbn)c.cover='https://covers.openlibrary.org/b/isbn/'+c.isbn+'-L.jpg?default=false';
    out.push(c);}}catch(e){}}
  return out;});
 jobs.push(async()=>{const out=[];let terms;
  if(!structured)terms=[explicitQuery];
  else{const fullT=defaultQuery(book.title,cleanT,book.author,true,book.series);
   terms=[];const edT=editionQueryTerms(editionOfBook(book));
   if(edT)terms.push((fullT+' '+edT).trim());
   terms.push((fullT+' '+qAuthor).trim());
   if(book.series)terms.push((qTitle+' '+normalizeQuery(book.series)).trim());
   if(book.series&&qAuthor)terms.push((normalizeQuery(book.series)+' '+qAuthor).trim());
   for(const v of titleQueryVariants(book.title))if(!terms.includes(v))terms.push(v);
   terms=[...new Set(terms.filter(Boolean))].slice(0,5);}
  for(const term of terms){let exact=false;
   for(const media of['audiobook','ebook']){try{
    const j=await fetchJson('https://itunes.apple.com/search?limit=15&country=GB&media='+media+'&term='+encodeURIComponent(term),6000);
    for(const x of j.results||[]){const t=x.collectionName||x.trackName||'';
     if(!t)continue;const art=x.artworkUrl100||x.artworkUrl60||'';
     const c={title:t,author:x.artistName||'',
      source:media==='audiobook'?'Apple Books audio':'Apple Books',
      cover:art.replace('100x100','600x600').replace('60x60','600x600'),coverAlt:art,
      desc:x.description||''};
     if((x.releaseDate||'').length>=4)c.year=parseInt(x.releaseDate.slice(0,4),10);
     if(x.trackTimeMillis)c.durationMin=Math.round(x.trackTimeMillis/60000);
     out.push(c);
     if(titleTokenScore(cleanT,t)>=92)exact=true;}}catch(e){}}
   if(exact)break;}
  return out;});
 jobs.push(async()=>{const out=[];
  const term=structured?(qTitle+' '+qAuthor).trim():explicitQuery;
  const edTerms=editionQueryTerms(editionOfBook(book));
  const queries=[];
  if(structured&&edTerms)queries.push('&keywords='+encodeURIComponent((qTitle+' '+edTerms).trim()));
  queries.push(structured?'&title='+encodeURIComponent(qTitle)
   +(qAuthor?'&author='+encodeURIComponent(qAuthor):'')
   :'&keywords='+encodeURIComponent(term));
  if(structured)queries.push('&keywords='+encodeURIComponent(term));
  if(structured&&book.series)queries.push('&keywords='+encodeURIComponent((qTitle+' '+book.series).trim()));
  for(const host of['https://api.audible.co.uk','https://api.audible.com']){
   for(const aq of queries){try{
    const j=await fetchJson(host+'/1.0/catalog/products?num_results=15&products_sort_by=Relevance&response_groups=product_desc,product_attrs,contributors,media,relationships&image_sizes=500'+aq,6000);
    for(const pr of j.products||[]){const c={title:pr.title||'',
      subtitle:pr.subtitle||'',author:((pr.authors||[])[0]||{}).name||'',
      source:'Audible',desc:((pr.product_desc||{}).blurb)||pr.merchandising_summary||''};
     const nar=(pr.narrators||[]).map(n=>n.name).filter(Boolean).join(', ');
     if(nar)c.narrator=nar;
     let ced=editionOf(pr.title,pr.subtitle);
     for(const rr of pr.relationships||[])
      if(rr.relationship_type==='series'){
       if(!ced)ced=editionOf(rr.title);
       const no=parseFloat(rr.sequence);if(no)c.seriesNo=no;
       c.candSeries=rr.title;}
     if(ced)c.edition=ced;
     const imgs=pr.product_images||{};let best='',bestN=0;
     for(const k of Object.keys(imgs)){const n=parseInt(k,10)||0;
      if(imgs[k]&&n>=bestN){bestN=n;best=imgs[k];}}
     c.cover=(best||pr.image_url||'').replace(/^http:/,'https:');
     if((pr.release_date||'').length>=4)c.year=parseInt(pr.release_date.slice(0,4),10);
     if(pr.runtime_length_min)c.durationMin=pr.runtime_length_min;
     if(c.title)out.push(c);}}catch(e){}}
   if(out.some(c=>c.cover&&norm(appliedTitle(c.title))===norm(cleanT)))break;}
  return out;});
 const parts=await Promise.all(jobs.map(j=>j().catch(()=>[])));
 const byKey=new Map();
 for(const part of parts)for(const raw of part){
  if(/podcast/i.test((raw.title||'')+' '+(raw.author||'')+' '+(raw.source||'')))continue;
  if(hardExcludeCommentary(raw.title,raw.subtitle,raw.author,book.title,
   structured?'':explicitQuery))continue;
  if(isPublisherAuthor(raw.author))continue;
  const c=scoreCandidate(book,raw,explicitQuery);
  const key=candidateKey(c.title,primaryAuthor(c.author),c.narrator,c.edition);
  const old=byKey.get(key);
  if(!old){byKey.set(key,c);continue;}
  const keep=old.conf>=c.conf?old:c,other=keep===old?c:old;
  for(const f of['cover','coverAlt','isbn','desc','narrator','edition','candSeries'])
   if(!keep[f]&&other[f])keep[f]=other[f];
  if(!keep.year&&other.year)keep.year=other.year;
  if(!keep.seriesNo&&other.seriesNo)keep.seriesNo=other.seriesNo;
  if(!keep.durationMin&&other.durationMin)keep.durationMin=other.durationMin;
  keep.conf=Math.max(old.conf,c.conf);
  if(other.source&&!keep.source.includes(other.source))
   keep.source=keep.source+' + '+other.source;
  byKey.set(key,keep);}
 const cand=[...byKey.values()].sort((a,b)=>
  (b.conf+sourceRank(b.source)+(b.cover?5:0)+(b.narrator?2:0)-(isJunkAuthor(b.author)?15:0))
 -(a.conf+sourceRank(a.source)+(a.cover?5:0)+(a.narrator?2:0)-(isJunkAuthor(a.author)?15:0)));
 return cand.slice(0,24);}
return {cleanDesc,expandCollections,cleanBookTitle,isJunkAuthor,pickAuthor,sourceRank,stableBookId,norm,normalizeQuery,distinctiveTokens,volumeCappedScore,localSpecifiesVolume,
 collapsedToSeries,editionOf,editionQueryTerms,stripAuthorFromTitle,stripQueryNoise,
 defaultQuery,narratorAfterMatch,appliedTitle,candidateKey,isCommentary,
 hardExcludeCommentary,isDerivativeWork,derivativeDownRanked,autoApplyDecision,
 exactTitleFloor,confidence,titleTokenScore,primaryAuthor,authorScore,
 authorSurnameMatch,isPlaceholderAuthor,isPublisherAuthor,isBadAuthor,isbnNorm,
 extractIsbn,titleQueryVariants,seriesIndexFromName,parseSeriesPattern,cleanSeriesHint,detectSeries,editionOfBook,
 differentEdition,dedupeBooks,needsBetterMatch,scoreCandidate,autoApplySafe,
 applyMatch,fetchCandidates,KNOWN_SERIES};
});