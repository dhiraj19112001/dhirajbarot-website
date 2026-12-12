'use strict';
// Private per-process cache for non-personal railway data only. Never cache PNR.
function createRequestCache({ttlMs=60000,maxEntries=200,now=()=>Date.now()}={}) {
  const cache=new Map(), inflight=new Map();
  async function get(key, load) {
    const current=now(), entry=cache.get(key);
    if(entry && entry.expires>current) return entry.value;
    if(entry) cache.delete(key);
    if(inflight.has(key)) return inflight.get(key);
    const work=Promise.resolve().then(load).then(value=>{
      if(value && value.success !== false){
        for(const [k,v] of cache) if(v.expires<=now()) cache.delete(k);
        while(cache.size>=maxEntries) cache.delete(cache.keys().next().value);
        cache.set(key,{value,expires:now()+ttlMs});
      }
      return value;
    }).finally(()=>inflight.delete(key));
    inflight.set(key,work);return work;
  }
  return {get};
}
module.exports={createRequestCache};
