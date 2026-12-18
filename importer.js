import * as db from './storage.js?v=4'
const requireOK=(x,msg='节目包格式错误或内容不完整')=>{if(!x)throw Error(msg)}
const text=x=>typeof x==='string'&&x.trim().length>0
export async function load(file){
 requireOK(file.size>100 && file.size<512*1024**2,'请选择小于 512 MB 的节目 ZIP 包')
 const space=await navigator.storage?.estimate?.().catch(()=>null)

 const zip=await JSZip.loadAsync(await file.arrayBuffer()).catch(()=>null)
 const names=['metadata.json','transcript.json','vocabulary.json','audio.mp3']
 requireOK(zip&&names.every(n=>zip.file(n)&&zip.file(n).unsafeOriginalName===n))
 const sizes=names.map(n=>zip.file(n)._data.uncompressedSize)
 requireOK(sizes.every((v,i)=>v>0&&v<(i===3?512:16)*1024**2))
 const read=async n=>JSON.parse(await zip.file(n).async('string'))
 const m=await read(names[0]),id=m.episode_id
 requireOK(m.schema_version===1&&[id,m.title,m.podcast,m.language].every(text)&&Number.isFinite(m.duration_seconds)&&m.duration_seconds>0)
 const prior=await db.get('library',id)
 const revision=Number.isSafeInteger(m.content_revision)?m.content_revision:1
 const upgrade=prior&&m.audio_sha256&&prior.audio_sha256===m.audio_sha256&&revision>(prior.content_revision||1)
 requireOK(!prior||upgrade,'该节目已在节目库中。若要更换录音版本，请先删除原节目。')
 if(space&&!upgrade)requireOK(space.quota-space.usage>file.size,'可用空间不足，请先清理本机空间')
 const rows=await read(names[1]),vocab=await read(names[2])
 const ids=new Map()
 requireOK(Array.isArray(rows)&&rows.length&&rows.length<=15000&&Array.isArray(vocab))
 let end=0
 for(const r of rows){
  requireOK(Number.isInteger(r.id)&&!ids.has(r.id)&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=end&&r.end>r.start&&r.end<=m.duration_seconds+.2&&typeof r.speaker==='string'&&text(r.text)&&text(r.translation),'字幕时间或译文无效')
  ids.set(r.id,r);end=r.end
 }
 for(const v of vocab)requireOK(ids.has(v.segment_id)&&[v.word,v.translation,v.pos,v.context_meaning,v.lemma].every(text)&&ids.get(v.segment_id).text.toLowerCase().includes(v.word.toLowerCase()),'词汇与原句不匹配')
 // JSZip 3.10 STORE delivers a view of the archive. Avoid extra base64 copies.
 const entry=zip.file(names[3])
 const bytes=entry._data.compression.magic==='\x00\x00'?entry._data.compressedContent:await entry.async('uint8array')
 requireOK(bytes.length===sizes[3]&&((bytes[0]===73&&bytes[1]===68&&bytes[2]===51)||(bytes[0]===255&&(bytes[1]&224)===224)),'音频无效')
 if(m.audio_sha256){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  requireOK(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===m.audio_sha256,'音频校验失败')
 }
 if(upgrade){
  requireOK(Math.abs(prior.duration_seconds-m.duration_seconds)<0.2,'新版时长不匹配')
  const item={...m,supplement:{rows,vocab}}
  await db.updateEdition(item)
  return item
 }
 delete m.supplement
 const blob=new Blob([bytes],{type:'audio/mpeg'})
 const probe=new Audio(),url=URL.createObjectURL(blob)
 try{
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error('音频读取超时')),20000)
   probe.onloadedmetadata=()=>{clearTimeout(timer);ok()}
   probe.onerror=()=>{clearTimeout(timer);fail(Error('无法读取音频'))}
   probe.preload='metadata';probe.src=url;probe.load()
  })
  requireOK(Math.abs(probe.duration-m.duration_seconds)<Math.max(3,m.duration_seconds*.003),'音频时长与节目包不符')
 }finally{probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url)}
 // Some WebKit environments stall while committing a large Blob to IndexedDB.
 // Store its raw binary payload and reconstruct the Blob at playback.
 await db.add(m,{rows,vocab,bytes:bytes.slice().buffer})
 return m
}
