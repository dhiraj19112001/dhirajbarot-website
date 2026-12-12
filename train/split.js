'use strict';
// Only report availability for the exact requested date, never a forecast or a different day.
function dateKey(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s.trim());
  return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : null;
}
function available(result, date) {
  if (!result || result.success === false || !Array.isArray(result.data?.availability)) return null;
  const item = result.data.availability.find(x => dateKey(x.date) === date);
  if (!item || typeof item.availabilityText !== 'string') return null;
  const text = item.availabilityText.trim();
  // Exclude RAC, waitlists, forecasts, and unknown formats. Do not infer from canBook.
  return /^AVAILABLE\s*[- ]?\s*[1-9]\d*$/i.test(text) ? text : null;
}
function addDays(date, n) {
  const d = new Date(date+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);
}
function candidates(route, from, to) {
  if (!Array.isArray(route)) return [];
  const a = route.findIndex(x => x.stnCode?.toUpperCase() === from);
  const b = route.findIndex(x => x.stnCode?.toUpperCase() === to);
  if (a < 0 || b <= a + 1) return [];
  const startDay = Number(route[a].day);
  if (!Number.isInteger(startDay) || startDay < 1) return [];
  const choices = route.slice(a+1,b).filter(x => /^[A-Za-z]{2,6}$/.test(x.stnCode || '') && Number.isInteger(Number(x.day)) && Number(x.day) >= startDay);
  // Limit API use: test at most three evenly spaced split stations.
  if (choices.length > 3) return [choices[0], choices[Math.floor(choices.length/2)], choices[choices.length-1]].map(x => ({code:x.stnCode.toUpperCase(),offset:Number(x.day)-startDay}));
  return choices.map(x => ({code:x.stnCode.toUpperCase(),offset:Number(x.day)-startDay}));
}
async function findSplits(api, args) {
  const info = await api.getTrainInfo(args.train);
  if (!info || info.success === false || !Array.isArray(info.data?.route)) throw new Error('route unavailable');
  const options = candidates(info.data.route,args.from,args.to), results = [];
  const cache = new Map(); let incomplete = false, requestsUsed = 1;
  // At most 3 split stations: at most 9 unique availability checks + 1 route request.
  async function leg(from, to) {
    const date = addDays(args.date,from.offset);
    const cacheKey = `${from.code}:${to.code}:${date}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    let response;
    try { requestsUsed++; response = await api.getAvailability(args.train,from.code,to.code,date.split('-').reverse().join('-'),args.class,'GN'); }
    catch { incomplete = true; cache.set(cacheKey,null); return null; }
    const item = Array.isArray(response?.data?.availability) ? response.data.availability.find(x=>dateKey(x.date)===date) : null;
    if (!response || response.success === false || !item || typeof item.availabilityText !== 'string') incomplete = true;
    const status = available(response,date);
    const result = status ? {from:from.code,to:to.code,date,status} : null;
    cache.set(cacheKey,result); return result;
  }
  const origin={code:args.from,offset:0}, destination={code:args.to};
  for (let i=0;i<options.length;i++) {
    const first=await leg(origin,options[i]);
    if (!first) continue;
    const last=await leg(options[i],destination);
    if (last) results.push({via:options[i].code,legs:[first,last]});
    for (let j=i+1;j<options.length;j++) {
      const middle=await leg(options[i],options[j]);
      if (!middle) continue;
      const third=await leg(options[j],destination);
      if (third) results.push({via:`${options[i].code} → ${options[j].code}`,legs:[first,middle,third]});
    }
  }
  return {options,results,incomplete,requestsUsed};
}
module.exports = {dateKey, available, addDays, candidates, findSplits};
