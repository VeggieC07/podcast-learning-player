import {lookup} from './dictionary.js?v=4'
import * as db from './storage.js?v=4'
import {load} from './importer.js?v=4'
import {glossary,$,icon,el,openEpisode,exit,toast,time,save} from './player.js?v=4'
for(const e of document.querySelectorAll('[data-icon]'))icon(e,e.dataset.icon)
const modal=$('modal'),detail=$('detail')
function sheet(title,options=false){
 $('label').textContent=title;detail.replaceChildren();$('options').hidden=!options
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
$('close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal&&e.clientY<modal.getBoundingClientRect().top)modal.close()}
$('settings').onclick=()=>sheet('设置',true)
const dark=matchMedia('(prefers-color-scheme: dark)')
$('theme').value=localStorage.theme||'auto'
function theme(){
 const choice=$('theme').value
 document.documentElement.dataset.theme=choice==='auto'?(dark.matches?'dark':'light'):choice
}
dark.onchange=theme;$('theme').onchange=()=>{localStorage.theme=$('theme').value;theme()};theme()
$('pause').checked=localStorage.pause==='true'
$('pause').onchange=()=>localStorage.pause=$('pause').checked
let queryNumber=0
modal.addEventListener('close',()=>{queryNumber++})
async function explain(m,row,term){
 const turn=++queryNumber
 sheet(term.word)
 const word=term.word
 const id=JSON.stringify([m.episode_id,row.id,word])
 let has=await db.get('words',id)
 let missing=false
 if(term.dictionary){
  if(turn!==queryNumber||!modal.open)return
  detail.append(el('p','','正在查本机词典…'))
  try{term=await lookup(word)}catch{
   if(turn===queryNumber)detail.replaceChildren(el('p','','离线词典未就绪，请联网重新打开播放器，等缓存完成后再试。'))
   return
  }
  if(!term){
   missing=true
   term=has||{word,lemma:word,dictionary:true,pos:'个人笔记',translation:'',context_meaning:''}
  }
 }
 if(turn!==queryNumber||!modal.open)return
 detail.replaceChildren()
 const btn=el('button','primary')
 const note=el('input','lookup')
 note.placeholder='写下自己的中文释义'
 note.setAttribute('aria-label',note.placeholder)
 function update(){
  btn.textContent=has?'取消收藏':'收藏到生词本'
  note.hidden=!missing||!!has
  btn.disabled=!has&&missing&&!note.value.trim()
 }
 note.oninput=update
 update()
 btn.onclick=async()=>{
  btn.disabled=true
  try{
   if(has)await db.forget('words',id)
   else{
    if(missing)term.translation=note.value.trim()
    await db.put('words',{...term,id,episode_id:m.episode_id,title:m.title,sentence:row.text,start:row.start,segment_id:row.id})
   }
   has=!has
  }catch{alert('收藏写入失败，请检查可用空间。')}
  finally{update()}
 }
 if(term.dictionary){
  const tag=[term.pos,term.lemma.toLowerCase()!==word.toLowerCase()?'原形 '+term.lemma:'',term.ipa?'/'+term.ipa+'/':''].filter(Boolean).join('  ·  ')
  detail.append(el('small','dict-tag',tag))
  detail.append(el('p','senses',term.translation||'未找到这个拼写。你可以记下释义，或在词典里试试其他拼写。'))
 }else{
  detail.append(el('strong','',term.pos+' · '+term.translation),el('p','',term.context_meaning))
 }
 detail.append(el('p','example',row.text),el('p','translation',row.translation),el('small','',time(row.start)),note,btn)
 const words=word.split(/[ ‑-]+/).filter(Boolean)
 if(words.length>1){
  const choices=el('section','parts')
  choices.append(el('small','','单独查词'))
  for(const part of new Set(words)){
   const chip=el('button','chip',part)
   chip.onclick=()=>explain(m,row,{word:part,dictionary:true})
   choices.append(chip)
  }
  detail.append(choices)
 }
 const more=el('button','more','在离线词典中搜索')
 more.onclick=()=>dictionary(word,m,row)
 detail.append(more)
}
$('dictionary').onclick=()=>dictionary('')
function dictionary(initial,m,row){
 const entries=glossary()
 const input=el('input','lookup'),results=el('div','results')
 input.type='search';input.placeholder='查英文单词、短语或本集中文释义';input.setAttribute('aria-label',input.placeholder)
 input.value=initial
 sheet('离线词典')
 detail.append(input,results)
 let timer
 function refreshTerms(){
  const q=input.value.trim().toLowerCase()
  const seen=new Set()
  results.replaceChildren()
  for(const {v,row,meta} of entries){
   const key=v.lemma+' '+v.translation
   if(seen.has(key)||!(key+' '+v.word).toLowerCase().includes(q))continue
   seen.add(key)
   const b=el('button','definition')
   b.append(el('strong','',v.word),el('span','',v.translation))
   b.onclick=()=>explain(meta,row,v)
   results.append(b)
  }
  const general=el('section','general')
  results.prepend(general)
  clearTimeout(timer)
  if(!q){general.append(el('small','','本集重点词 · 可输入其他英文查通用词典'));return}
  timer=setTimeout(async()=>{
   try{
    const hit=await lookup(q)
    if(!hit){
     if(!seen.size)general.append(el('p','','暂未收录，请尝试单词原形或其他拼写。'))
     return
    }
    general.append(el('small','dict-tag','英汉词典'+(hit.lemma!==q?'  ·  '+hit.lemma:'')+(hit.ipa?'  /'+hit.ipa+'/':'')),el('p','senses',hit.translation))
    if(m&&row){
     const button=el('button','more','查看原句并收藏')
     button.onclick=()=>explain(m,row,hit)
     general.append(button)
    }
   }catch{general.append(el('p','','离线词典未就绪，请联网更新播放器。'))}
  },140)
 }
 input.oninput=refreshTerms;refreshTerms()
}
$('saved').onclick=async()=>{
 const words=await db.all('words')
 sheet('生词本 · '+words.length)
 if(!words.length)detail.append(el('p','','展开翻译后，点带下划线的词即可收藏。'))
 for(const v of words){
  const item=el('div'),del=el('button','','移除')
  del.onclick=async()=>{await db.forget('words',v.id);$('saved').click()}
  item.append(el('strong','',v.word+' · '+v.translation),el('p','',v.context_meaning),el('p','',v.sentence),el('small','',v.title+' · '+time(v.start)),del)
  detail.append(item)
 }
}
$('backup').onclick=async()=>{
 await save()
 const data={version:1,progress:await db.all('progress'),words:await db.all('words')}
 const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download='podcast-records-'+new Date().toISOString().slice(0,10)+'.json'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('restore').onclick=()=>{if(!$('reader').hidden)return alert('请先返回节目库，再恢复记录。');$('data').click()}
$('data').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
  const d=JSON.parse(await f.text())
  if(d.version!==1||!Array.isArray(d.progress)||!Array.isArray(d.words)||!d.progress.every(x=>typeof x.id==='string'&&Number.isFinite(x.seconds)&&x.seconds>=0)||!d.words.every(x=>['id','word','sentence','translation','context_meaning','title'].every(k=>typeof x[k]==='string')&&Number.isFinite(x.start)))throw Error()
  if(confirm('合并生词并覆盖备份中同名节目的进度？')){await db.restore(d);localStorage.removeItem("latest");modal.close();await refresh();toast('学习记录已恢复')}
 }catch{alert('无法读取学习记录，请检查备份文件。')}finally{e.target.value=''}
}
async function refresh(){
 const [items,records]=await Promise.all([db.all('library'),db.all('progress')])
 const index=new Map(records.map(r=>[r.id,r]))
 $('empty').hidden=!!items.length;$('list').replaceChildren()
 items.sort((a,b)=>(index.get(b.episode_id)?.updated||0)-(index.get(a.episode_id)?.updated||0))
 for(const m of items){
  const id=m.episode_id,sec=index.get(id)?.seconds||0
  const card=el('div','episode'),open=el('button','open'),del=el('button'),track=el('progress')
  track.max=m.duration_seconds;track.value=sec
  open.append(el('small','',m.podcast+(m.episode_number?' · '+m.episode_number:'')),el('strong','',m.title),el('p','',time(sec)+' / '+time(m.duration_seconds)+'　'+Math.round(track.position*100)+'%'),track)
  open.onclick=()=>openEpisode(m,explain)
  del.setAttribute('aria-label','删除节目');icon(del,'trash')
  del.onclick=async()=>{if(confirm('删除《'+m.title+'》的音频和逐字稿？进度和收藏会保留。')){await db.remove(id);refresh()}}
  card.append(open,del);$('list').append(card)
 }
 const info=await navigator.storage?.estimate?.().catch(()=>null)
 $('space').textContent=info?'本机可用空间约 '+((info.quota-info.usage)/1024**3).toFixed(2)+' GB':'请保留原始 ZIP 作为备份'
}
$('back').onclick=()=>{exit();refresh()}
$('add').onclick=()=>{
 $('file').click()
 navigator.storage?.persist?.().catch(()=>{})
}
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 $('toast').hidden=true;const btn=$('add'),orig=btn.innerHTML;btn.disabled=true;btn.textContent='正在导入…'
 try{
  const m=await load(file);await refresh();await openEpisode(m,explain);if(m.supplement)toast("已更新字幕和词条，保留进度与收藏")
 }catch(err){toast(err.name==='QuotaExceededError'?'存储空间不足':err instanceof SyntaxError?'节目 JSON 格式错误':err.message)}
 finally{btn.disabled=false;btn.innerHTML=orig;e.target.value=''}
}
async function start(){
 const checkpoint=JSON.parse(localStorage.getItem('latest')||'null')
 if(checkpoint){
  const last=await db.get('progress',checkpoint.id)
  if(!last||last.updated<checkpoint.updated)await db.put('progress',checkpoint)
 }
 await refresh()
}
start().catch(()=>toast('本地存储不可用，请检查浏览器设置'))
async function offline(){
 try{
  await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
  await navigator.serviceWorker.ready
  $('offline').textContent='✓ 已可离线使用 · 含英汉词典'
 }catch{$('offline').textContent='离线资源未就绪，请联网后重新打开'}
}
offline()
