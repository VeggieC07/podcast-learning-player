// ECDICT, https://github.com/skywind3000/ECDICT, MIT (vendor/ECDICT-LICENSE.txt).
// Only load the bundled archive. A query never becomes a request URL.
let archive
const pages=new Map()
const normal=s=>s.toLowerCase().trim().replace(/[’‘]/g,"'").replace(/[‑–]/g,'-').replace(/\s+/g,' ')
async function entry(word){
 const letter=word[0]?.normalize('NFD')[0]
 if(!/^[a-z]$/.test(letter||''))return null
 archive??=fetch('./vendor/ecdict.zip').then(async res=>{
  if(!res.ok)throw Error('Missing dictionary')
  return JSZip.loadAsync(await res.arrayBuffer())
 }).catch(e=>{archive=null;pages.clear();throw e})
 if(!pages.has(letter)){
  if(pages.size>=4)pages.delete(pages.keys().next().value)
  pages.set(letter,archive.then(z=>z.file(letter+'.json').async('string')).then(JSON.parse))
 }
 const page=await pages.get(letter)
 return Object.prototype.hasOwnProperty.call(page,word)?page[word]:null
}
export async function lookup(word){
 const key=normal(word)
 if(!key||key.length>70)return null
 let base=key
 let info=await entry(key)
 if(!info&&key.endsWith("'s")){
  base=key.slice(0,-2)
  info=await entry(base)
 }
 if(!info){
  for(const [ending,replacement] of [[/ies$/,'y'],[/ves$/,'f'],[/ves$/,'fe'],[/ied$/,'y'],[/(s|x|z|ch|sh)es$/,'$1'],[/s$/,''],[/([bdgmnprt])\1(ing|ed)$/,'$1'],[/(ed|ing)$/,''],[/(ed|ing)$/,'e'],[/est$/,''],[/er$/,'']]){
   if(base.length<5||!ending.test(base))continue
   const guess=base.replace(ending,replacement)
   const hit=await entry(guess)
   if(hit){info=hit;base=guess;break}
  }
 }
 if(!info)return null
 const [meaning,ipa,root]=info
 const parent=root?await entry(root):null
 const lemma=parent?.[0]?root:base
 const senses=[...new Set([parent?.[0],meaning].filter(Boolean))]
 if(!senses.length)return null
 const translation=senses.join('\n')
 return {word,lemma,pos:'英汉词典',ipa:ipa||(!root?parent?.[1]:''),translation,context_meaning:'',dictionary:true}
}
