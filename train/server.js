'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const railkit = require('railkit');
const { IrctcApi } = require('irctc-api');
const chartClient = process.env.IRCTC_API_KEY ? new IrctcApi({apiKey:process.env.IRCTC_API_KEY,baseUrl:'https://api.irctc.dev',timeout:15000}) : null;
const { findSplits } = require('./split');
const { createRequestCache } = require('./request-cache');
const cache = createRequestCache();
const cachedRail = {
  getTrainInfo: train => cache.get(JSON.stringify(['schedule',train]), () => railkit.getTrainInfo(train)),
  getAvailability: (...args) => cache.get(JSON.stringify(['availability',...args]), () => railkit.getAvailability(...args)),
};
const key = process.env.RAILKIT_API_KEY;
if (key) railkit.configure(key);
const requests = new Map();
const station = s => typeof s === 'string' && /^[A-Za-z]{2,6}$/.test(s);
const validDate = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === s;
};
const json = (res, status, data) => { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(JSON.stringify(data)); };
const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'}); return fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);
  }
  if (req.method === 'GET' && req.url === '/app.js') {
    res.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8','X-Content-Type-Options':'nosniff'}); return fs.createReadStream(path.join(__dirname,'app.js')).pipe(res);
  }
  if (req.method !== 'POST' || !['/api/route','/api/pnr','/api/availability','/api/split','/api/chart-vacancy'].includes(req.url)) return json(res,404,{error:'Not found.'});
  // Same-origin requests only; avoid exposing a quota-limited key to third-party sites.
  if (req.headers.origin && req.headers.origin !== `https://${req.headers.host}` && req.headers.origin !== `http://${req.headers.host}`) return json(res,403,{error:'Cross-origin requests are not allowed.'});
  const ip = req.socket.remoteAddress || 'unknown', now = Date.now();
  for (const [address, entry] of requests) if (entry.reset < now) requests.delete(address);
  let limit = requests.get(ip); if (!limit) { limit = {count:0,reset:now+60000}; requests.set(ip,limit); }
  if (++limit.count > 10) return json(res,429,{error:'Too many requests. Please try again in a minute.'});
  let body = ''; try {
    for await (const chunk of req) { body += chunk; if (body.length > 4096) return json(res,413,{error:'Request too large.'}); }
    body = JSON.parse(body);
  } catch { return json(res,400,{error:'Invalid request.'}); }
  if (!body || typeof body !== 'object') return json(res,400,{error:'Invalid request.'});
  if (req.url === '/api/chart-vacancy' && !chartClient) return json(res,503,{error:'Chart vacancy data is not configured yet. Please contact the site owner.'});
  if (req.url !== '/api/chart-vacancy' && !key) return json(res,503,{error:'Railway data is not configured yet. Please contact the site owner.'});
  try {
    let result;
    if (req.url === '/api/chart-vacancy') {
      if (typeof body.train !== 'string' || !/^\d{5}$/.test(body.train) || !station(body.boarding) || !validDate(body.date) || !['ALL','SL','3A','2A','1A','CC','2S','3E','EC'].includes(body.class)) return json(res,400,{error:'Check the train number, boarding station, date and class.'});
      result = await chartClient.trains.getChartVacant(body.train,{boardingStation:body.boarding.toUpperCase(),date:body.date,class:body.class});
    } else if (req.url === '/api/route') {
      if (!station(body.from) || !station(body.to) || body.from.toUpperCase() === body.to.toUpperCase()) return json(res,400,{error:'Enter two different station codes (2–6 letters).'});
      const from=body.from.toUpperCase(), to=body.to.toUpperCase();
      result = await cache.get(JSON.stringify(['route',from,to]), () => railkit.searchTrainBetweenStations(from,to));
    } else if (req.url === '/api/pnr') {
      if (typeof body.pnr !== 'string' || !/^\d{10}$/.test(body.pnr)) return json(res,400,{error:'Enter a valid 10-digit PNR.'});
      result = await railkit.checkPNRStatus(body.pnr);
    } else {
      if (typeof body.train !== 'string' || !/^\d{5}$/.test(body.train) || !station(body.from) || !station(body.to) || body.from.toUpperCase() === body.to.toUpperCase() || !validDate(body.date) || !['SL','3A','2A','1A','CC','2S','3E','EC'].includes(body.class)) return json(res,400,{error:'Check the train number, station codes, date and class.'});
      if (req.url === '/api/split') {
        const split = await findSplits(cachedRail,{train:body.train,from:body.from.toUpperCase(),to:body.to.toUpperCase(),date:body.date,class:body.class});
        return json(res,200,{data:split});
      }
      result = await cachedRail.getAvailability(body.train,body.from.toUpperCase(),body.to.toUpperCase(),body.date.split('-').reverse().join('-'),body.class,'GN');
    }
    if (!result || result.success === false) return json(res,502,{error:'The railway data provider could not complete this request. Please try again later.'});
    return json(res,200,{data:result.data ?? result});
  } catch { return json(res,502,{error:'The railway data provider is unavailable. Please try again later.'}); }
});
if (require.main === module) server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Berthway server listening'));
module.exports = server;
