const {test} = require('node:test');
const assert = require('node:assert/strict');
const {available, candidates, findSplits} = require('./split');
test('only recognizes exact-date confirmed availability',()=>{
 const r={success:true,data:{availability:[{date:'1-9-2026',availabilityText:'AVAILABLE 3'},{date:'2-9-2026',availabilityText:'RAC 3'}]}};
 assert.equal(available(r,'2026-09-01'),'AVAILABLE 3');
 assert.equal(available(r,'2026-09-02'),null);assert.equal(available(r,'2026-09-03'),null);
});
test('finds two legs with adjusted intermediate date',async()=>{
 const route=[{stnCode:'AAA',day:'1'},{stnCode:'BBB',day:'2'},{stnCode:'CCC',day:'2'}];
 const calls=[];const api={getTrainInfo:async()=>({success:true,data:{route}}),getAvailability:async (...args)=>{calls.push(args);return {success:true,data:{availability:[{date:args[3],availabilityText:'AVAILABLE 4'}]}}}};
 const found=await findSplits(api,{train:'12345',from:'AAA',to:'CCC',date:'2026-09-01',class:'3A'});
 assert.equal(found.results[0].legs[1].date,'2026-09-02');assert.equal(calls.length,2);assert.equal(found.incomplete,false);
 assert.deepEqual(candidates(route,'CCC','AAA'),[]);
});
test('reports incomplete provider errors without fabricating seats',async()=>{
 const api={getTrainInfo:async()=>({success:true,data:{route:[{stnCode:'AAA',day:'1'},{stnCode:'BBB',day:'1'},{stnCode:'CCC',day:'1'}]}}),getAvailability:async()=>{throw Error('offline')}};
 const r=await findSplits(api,{train:'12345',from:'AAA',to:'CCC',date:'2026-09-01',class:'3A'});assert.equal(r.incomplete,true);assert.equal(r.results.length,0);
});
