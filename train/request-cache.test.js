'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createRequestCache}=require('./request-cache');
test('caches successful result and expires after ttl',async()=>{
 let time=0,calls=0;const cache=createRequestCache({ttlMs:60,now:()=>time});
 const load=async()=>({success:true,n:++calls});
 assert.equal((await cache.get('a',load)).n,1);assert.equal((await cache.get('a',load)).n,1);
 time=60;assert.equal((await cache.get('a',load)).n,2);
});
test('deduplicates concurrent work without caching errors',async()=>{
 let calls=0;const cache=createRequestCache();
 const load=async()=>{calls++; await new Promise(resolve=>setTimeout(resolve,5)); return {success:true};};
 await Promise.all([cache.get('a',load),cache.get('a',load)]); assert.equal(calls,1);
 let failures=0;const fail=async()=>{failures++;return {success:false}};
 await cache.get('b',fail);await cache.get('b',fail);assert.equal(failures,2);
 await assert.rejects(cache.get('c',async()=>{throw Error('offline')}));
 assert.equal((await cache.get('c',async()=>({success:true}))).success,true);
});
test('bounds number of entries',async()=>{
 const cache=createRequestCache({maxEntries:1});let calls=0;
 const load=async()=>({success:true,n:++calls});
 await cache.get('a',load);await cache.get('b',load);await cache.get('a',load);assert.equal(calls,3);
});
