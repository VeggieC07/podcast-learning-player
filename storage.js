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
export const add=(m,data)=>tx(['library','media'],'readwrite',s=>{
 s('library').add(m,m.episode_id);s('media').add(data,m.episode_id)
})
export const remove=id=>tx(['library','media'],'readwrite',s=>{
 s('library').delete(id);s('media').delete(id)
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
