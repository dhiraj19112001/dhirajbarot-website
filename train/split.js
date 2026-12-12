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
  let incomplete = false;
  for (const option of options) {
    const date2 = addDays(args.date,option.offset);
    const check = async (from,to,date) => {
      try { return await api.getAvailability(args.train,from,to,date.split('-').reverse().join('-'),args.class,'GN'); }
      catch { incomplete = true; return null; }
    };
    const first = await check(args.from,option.code,args.date);
    const firstText = available(first,args.date);
    if (!first || first.success === false || !Array.isArray(first.data?.availability)) incomplete = true;
    if (!firstText) continue;
    const second = await check(option.code,args.to,date2);
    const secondText = available(second,date2);
    if (!second || second.success === false || !Array.isArray(second.data?.availability)) incomplete = true;
    if (secondText) results.push({via:option.code,legs:[{from:args.from,to:option.code,date:args.date,status:firstText},{from:option.code,to:args.to,date:date2,status:secondText}]});
  }
  return {options,results,incomplete};
}
module.exports = {dateKey, available, addDays, candidates, findSplits};
