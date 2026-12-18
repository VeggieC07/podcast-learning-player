const opened=new Promise((resolve,reject)=>{
 const req=indexedDB.open('podcast-learning-v1',1)
 req.onupgradeneeded=()=>{for(const k of ['library','media','progress','words'])req.result.createObjectStore(k)}
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
async function tx(names,mode,action){
 const db=await opened
 return new Promise((resolve,reject)=>{
  const t=db.transaction(names,mode)
  t.onabort=()=>reject(t.error||Error('保存失败'))
  let r
  try{r=action(k=>t.objectStore(k))}catch(e){t.abort();reject(e);return}
  t.oncomplete=()=>resolve(r?.result)
 })
}
export const all=k=>tx(k,'readonly',s=>s(k).getAll())
export const get=(k,id)=>tx(k,'readonly',s=>s(k).get(id))
export const put=(k,item)=>tx(k,'readwrite',s=>s(k).put(item,item.id))
export const forget=(k,id)=>tx(k,'readwrite',s=>s(k).delete(id))
// Keep each IndexedDB value small even with long, high-bitrate MP3s.
// The legacy single-record shape remains readable, so no database migration is needed.
const audioRange=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
const BLOCK=16*1024*1024
export const add=(m,{rows,vocab,bytes})=>tx(['library','media'],'readwrite',s=>{
 const id=m.episode_id,store=s('media')
 s('library').add(m,id)
 const blocks=Math.ceil(bytes.byteLength/BLOCK)
 store.add({rows,vocab,blocks,size:bytes.byteLength},id)
 for(let part=0;part<blocks;part++){
  store.add(bytes.slice(part*BLOCK,(part+1)*BLOCK).buffer,[id,part])
 }
})
export async function media(id){
 const data=await get('media',id)
 if(!data||!data.blocks)return data
 const parts=await tx('media','readonly',s=>s('media').getAll(audioRange(id)))
 if(parts.length!==data.blocks||parts.reduce((sum,b)=>sum+b.byteLength,0)!==data.size)return null
 data.blob=new Blob(parts,{type:'audio/mpeg'})
 return data
}
export const remove=id=>tx(['library','media'],'readwrite',s=>{
 s('library').delete(id);s('media').delete(id);s('media').delete(audioRange(id))
})
export const restore=data=>tx(['words','progress'],'readwrite',s=>{
 for(const k of ['words','progress'])for(const item of data[k])s(k).put(item,item.id)
})

export const updateEdition=item=>tx(['library'],'readwrite',s=>{
 const store=s('library')
 const request=store.get(item.episode_id)
 request.onsuccess=()=>{
  const current=request.result
  if(current?.audio_sha256!==item.audio_sha256||(current.content_revision||1)>=item.content_revision){
   store.transaction.abort();return
  }
  store.put(item,item.episode_id)
 }
})
