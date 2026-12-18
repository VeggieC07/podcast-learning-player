import * as db from './storage.js?v=4'
export const $=id=>document.getElementById(id)
export function el(tag,cls='',str=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=str;return e
}
export function time(n){
 n=Math.max(0,Math.floor(n)||0)
 return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n%3600/60)).padStart(n>=3600?2:1,'0')+':'+String(n%60).padStart(2,'0')
}
const paths={
 back:'M15 5l-7 7 7 7',close:'M6 6l12 12M18 6L6 18',plus:'M12 4v16M4 12h16',
 settings:'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4 0v7',
 play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',
 prev:'M10 1L6 5l4 4M6 5h7a8.5 8.5 0 1 1-8.3 6',next:'M14 1l4 4-4 4m4-4h-7a8.5 8.5 0 1 0 8.3 6',
 loop:'M17 2l4 4-4 4m4-4H8Q3 6 3 11M7 22l-4-4 4-4m-4 4h13q5 0 5-5M11 11l1-1v4'
}
export function icon(e,k){
 const solid=['play','pause'].includes(k)
 e.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[k]+'" '+(solid?'fill="currentColor"':'fill="none" stroke="currentColor"')+'/>'+(['prev','next'].includes(k)?'<text x="12" y="16" text-anchor="middle" fill="currentColor" font-size="8" font-weight="bold">10</text>':'')+'</svg>'
}
const audio=$('audio'),bar=$('seek'),reader=$('reader'),footer=document.querySelector('footer')
let vocabulary=[]
let m,rows=[],idx=-1,loop=-1,browsing=false,drag=false,last=0,tick,ready=false,url
let notice
export function toast(msg){
 clearTimeout(notice);$('toast').textContent=msg;$('toast').hidden=false
 notice=setTimeout(()=>$('toast').hidden=true,4000)
}
export function save(){
 if(!m||!ready)return
 last=Date.now()
 const record={id:m.episode_id,title:m.title,seconds:audio.currentTime,updated:last}
 try{localStorage.setItem('latest',JSON.stringify(record))}catch{}
 return db.put('progress',record).catch(()=>toast('进度写入失败，请检查空间'))
}
function follow(){
 if(idx<0)return
 const a=reader.children[idx],delta=a.getBoundingClientRect().top-reader.getBoundingClientRect().top
 reader.scrollTop+=delta-Math.max(12,Math.min(reader.clientHeight*.27,(reader.clientHeight-a.offsetHeight)/2))
}
function browse(value){$('follow').hidden=!(browsing=value)}
for(const evt of ['touchmove','wheel','keydown'])reader.addEventListener(evt,()=>browse(true),{passive:true})
$('follow').onclick=()=>{browse(false);follow()}
function sync(){
 if(!ready)return
 let t=audio.currentTime
 if(loop>=0&&t>=rows[loop].end&&!audio.paused)t=audio.currentTime=rows[loop].start
 if(!drag){bar.value=t;$('current').textContent=time(t)}
 let l=0,r=rows.length
 while(l<r){let mid=(l+r)>>1;if(rows[mid].start<=t)l=mid+1;else r=mid}
 const i=l&&t<rows[l-1].end?l-1:-1
 if(i!==idx){
  reader.children[idx]?.classList.remove('active')
  idx=i;reader.children[i]?.classList.add('active')
  if(!browsing)follow()
 }
 if(Date.now()-last>3000)save()
}
function repeat(i){
 loop=i;$('repeat').setAttribute('aria-pressed',String(loop>=0))
}
function seek(t){
 if(!ready)return
 repeat(-1);browse(false);audio.currentTime=Math.max(0,Math.min(audio.duration,t));sync();follow();save()
}
function play(){audio.play().catch(()=>toast('播放失败，请再次点击播放'))}
$('repeat').onclick=()=>{
 if(loop>=0){repeat(-1);return}
 if(idx<0)return toast('请先选择一句英文')
 repeat(idx);audio.currentTime=rows[idx].start;play()
}
$('prev').onclick=()=>seek(audio.currentTime-10)
$('next').onclick=()=>seek(audio.currentTime+10)
$('play').onclick=()=>audio.paused?play():(audio.pause(),save())
bar.oninput=()=>{drag=true;$('current').textContent=time(+bar.value)}
bar.onchange=()=>{drag=false;seek(+bar.value)}
bar.onpointercancel=()=>{drag=false}
$('speed').onclick=()=>{
 const speeds=[.75,1,1.25,1.5,1.75,2]
 audio.playbackRate=speeds[(speeds.indexOf(audio.playbackRate)+1)%speeds.length]
 $('speed').textContent=audio.playbackRate+'×'
}
audio.ontimeupdate=sync
audio.onplay=()=>{icon($('play'),'pause');$('play').ariaLabel='暂停';clearInterval(tick);tick=setInterval(sync,75)}
audio.onpause=()=>{clearInterval(tick);icon($('play'),'play');$('play').ariaLabel='播放';save()}
audio.onended=()=>{if(loop>=0){audio.currentTime=rows[loop].start;play()}}
audio.onerror=()=>{if(m)toast('音频读取失败，请重新导入节目')}
document.addEventListener('visibilitychange',()=>document.hidden?save():sync())
window.addEventListener('pagehide',save)
function media(meta){
 const s=navigator.mediaSession
 if(!s)return
 try{
  s.metadata=meta?new MediaMetadata({title:meta.title,artist:meta.podcast,artwork:[{src:'icons/512.png',sizes:'512x512',type:'image/png'}]}):null
 }catch{}
 for(const [k,fn] of Object.entries({play,pause:()=>audio.pause(),seekbackward:$('prev').onclick,seekforward:$('next').onclick,seekto:e=>seek(e.seekTime)})){
  try{s.setActionHandler(k,meta?fn:null)}catch{}
 }
}
export function glossary(){
 const index=new Map(rows.map(r=>[r.id,r]))
 return vocabulary.map(v=>({v,row:index.get(v.segment_id),meta:m}))
}
export function exit(){
 audio.pause();save();ready=false;clearInterval(tick);m=null;rows=[];idx=-1;drag=false;repeat(-1);media(null)
 audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url)
 vocabulary=[];$('dictionary').hidden=true;reader.replaceChildren();screen(false)
}
function screen(open){
 for(const e of [reader,footer,$('back'),$('heading')])e.hidden=!open
 $('brand').hidden=$('library').hidden=open
}
function render(row,terms,show){
 const a=el('article'),b=el('button','stamp',time(row.start)),en=el('button','en'),zh=el('p','zh',row.translation)
 b.append(el('span','',row.speaker));b.onclick=()=>seek(row.start)
 en.lang='en';en.setAttribute('aria-expanded','false');zh.hidden=true
 const ranges=[]
 for(const term of terms.sort((x,y)=>y.word.length-x.word.length)){
  const re=new RegExp('(?<![a-zA-Z])'+term.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![a-zA-Z])','gi')
  for(const hit of row.text.matchAll(re)){
   const start=hit.index,end=start+hit[0].length
   if(!ranges.some(r=>r.start<end&&r.end>start))ranges.push({start,end,term})
  }
 }
 // Only create word targets for an expanded sentence. Keep the full reader light.
 const hide=el('button','hide-zh','收起译文')
 const note=el('div','note')
 note.append(zh,hide);note.hidden=true
 en.textContent=row.text
 function expand(on){
  en.setAttribute('aria-expanded',String(on))
  zh.hidden=note.hidden=!on
  if(!on){en.textContent=row.text;return}
  en.replaceChildren()
  function plain(str){
   let at=0
   for(const hit of str.matchAll(/[a-zA-ZÀ-ÖØ-öø-ÿ]+(?:[’'‑-][a-zA-ZÀ-ÖØ-öø-ÿ]+)*/g)){
    en.append(str.slice(at,hit.index),el('span','token',hit[0]))
    at=hit.index+hit[0].length
   }
   en.append(str.slice(at))
  }
  let pos=0
  for(const {start,end,term} of ranges.sort((x,y)=>x.start-y.start)){
   const span=el('span','term',row.text.slice(start,end))
   span.onclick=e=>{e.stopPropagation();show(m,row,term)}
   plain(row.text.slice(pos,start));en.append(span);pos=end
  }
  plain(row.text.slice(pos))
  if($('pause').checked)audio.pause()
  const cut=note.getBoundingClientRect().bottom-reader.getBoundingClientRect().bottom
  if(cut>0)reader.scrollTop+=cut+12
 }
 hide.onclick=()=>expand(false)
 zh.onclick=()=>expand(false)
 en.onclick=e=>{
  if(!note.hidden&&e.target.classList.contains('token')){
   show(m,row,{word:e.target.textContent,dictionary:true})
  }else expand(note.hidden)
 }
 a.append(b,en,note);return a
}
export async function openEpisode(meta,show){
 const [data,p]=await Promise.all([db.get('media',meta.episode_id),db.get('progress',meta.episode_id)])
 if(!data)return toast('本机缺少音频，请重新导入')
 if(m)exit()
 m=meta;rows=meta.supplement?.rows||data.rows;vocabulary=meta.supplement?.vocab||data.vocab;$('dictionary').hidden=false;browse(false)
 const dict=new Map()
 for(const v of vocabulary){if(!dict.has(v.segment_id))dict.set(v.segment_id,[]);dict.get(v.segment_id).push(v)}
 reader.replaceChildren(...rows.map(row=>render(row,dict.get(row.id)||[],show)))
 $('show').textContent=m.podcast+(m.episode_number?' · '+m.episode_number:'')
 $('title').textContent=m.title;$('title').title=m.title
 $('speed').textContent='1×';screen(true);reader.scrollTop=0
 $('total').textContent='';$('current').textContent=time(p?.seconds||0)
 $('play').disabled=true
 audio.onloadedmetadata=()=>{
  $('play').disabled=false
  bar.max=audio.duration;$('total').textContent=time(audio.duration)
  audio.currentTime=p&&p.seconds<audio.duration-.2?p.seconds:0
  ready=true;last=Date.now();sync();follow()
 }
 audio.src=url=URL.createObjectURL(data.blob||new Blob([data.bytes],{type:'audio/mpeg'}));audio.load();media(meta)
}
