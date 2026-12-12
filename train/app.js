'use strict';
const $ = id => document.getElementById(id);
const tabs = document.querySelectorAll('.tab'), forms = document.querySelectorAll('form');
const panels = [...forms];
const message = $('message'), results = $('results');
function element(tag, className, value) {
  const el = document.createElement(tag); if (className) el.className = className;
  if (value !== undefined && value !== null) el.textContent = String(value); return el;
}
function append(parent, tag, className, value) { const el=element(tag,className,value); parent.append(el); return el; }
function showTab(id) {
  tabs.forEach(t=>{ const active=t.dataset.tab===id; t.classList.toggle('active',active); t.setAttribute('aria-selected',String(active)); });
  panels.forEach(f=>f.classList.toggle('hidden',f.id!==id));
  message.classList.add('hidden'); results.classList.add('hidden'); results.replaceChildren();
}
tabs.forEach(tab=>tab.addEventListener('click',()=>showTab(tab.dataset.tab)));
function val(v, fallback='Not provided') { return v === undefined || v === null || v === '' ? fallback : String(v); }
function dateKey(s) { const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(s||'')); return m ? `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}` : null; }
function badge(parent, text) { return append(parent,'span', /^AVAILABLE\s*[- ]?\s*[1-9]\d*$/i.test(text||'') ? 'badge good':'badge',val(text,'Status unavailable')); }
function heading(title,sub) { append(results,'h2','result-title',title); if(sub) append(results,'p','result-subtitle',sub); }
function journey(card, from, to) { const row=append(card,'div','result-journey'); append(row,'span','',val(from)); append(row,'em','','→'); append(row,'span','',val(to)); }
function renderRoute(data, request) {
  if (!Array.isArray(data)) return unknown();
  heading(`${data.length} trains found`, `Showing route schedules for ${request.from.toUpperCase()} → ${request.to.toUpperCase()}. Running day and availability for ${request.date} are not checked yet; select a train below.`);
  if (!data.length) append(results,'div','result-note','No trains were returned for these station codes.');
  data.forEach(t=>{
    const card=append(results,'article','result-card'), top=append(card,'div','result-top');
    const title=append(top,'div'); append(title,'div','result-name',`${val(t.train_name,'Train')} · ${val(t.train_no,'—')}`);
    append(title,'div','result-meta',`Running days: ${val(t.running_days,'Check with IRCTC')}`);
    const button=append(top,'button','result-action','Check seats →'); button.type='button';
    button.addEventListener('click',()=>{ $('train').value=t.train_no||''; $('seatfrom').value=request.from.toUpperCase(); $('seatto').value=request.to.toUpperCase(); $('date').value=request.date; $('class').value=request.class; showTab('chart'); $('date').focus(); });
    journey(card,`${val(t.from_stn_code,request.from.toUpperCase())} · ${val(t.from_time,'—')}`,`${val(t.to_stn_code,request.to.toUpperCase())} · ${val(t.to_time,'—')}`);
    append(card,'div','result-meta',`${val(t.from_stn_name,request.from.toUpperCase())} → ${val(t.to_stn_name,request.to.toUpperCase())}  ·  Duration: ${val(t.travel_time,'—')}`);
  });
}
function renderAvailability(data, request) {
  if (!data || typeof data!=='object' || !Array.isArray(data.availability)) return unknown();
  const train=data.train||{}, fare=data.fare||{};
  heading('Seat availability','General quota · Results may be cached for up to 60 seconds and can change. Verify on IRCTC before booking.');
  const card=append(results,'article','result-card');
  append(card,'div','result-name',`${val(train.trainName,'Train')} · ${val(train.trainNo,request.train)}`);
  journey(card,`${val(train.fromStationName,request.from)} (${val(train.from,request.from)})`,`${val(train.toStationName,request.to)} (${val(train.to,request.to)})`);
  append(card,'div','result-meta',`Class: ${val(train.travelClass,request.class)}  ·  Quota: ${val(train.quota,'GN')}  ·  Fare: ${fare.totalFare == null ? 'Not provided' : '₹'+fare.totalFare}`);
  const exact=data.availability.some(x=>dateKey(x.date)===request.date);
  if (!exact) append(card,'div','result-note',`No result was returned for your selected date (${request.date}). The dates below are other dates from the provider; do not assume availability on your selected date.`);
  if (!data.availability.length) append(card,'div','result-note','The provider returned no availability dates.');
  const grid=append(card,'div','result-grid');
  data.availability.forEach(item=>{
    const selected=dateKey(item.date)===request.date, box=append(grid,'div',selected?'date-card selected':'date-card');
    append(box,'div','result-meta',`${val(item.date)}${selected?' · Selected date':''}`); badge(box,item.availabilityText||item.status);
    if(item.prediction) append(box,'div','result-meta',`Prediction: ${item.prediction}`);
  });
}
function renderSplit(data) {
  if (!data || !Array.isArray(data.results) || !Array.isArray(data.options)) return unknown();
  heading('Split-seat search','Up to three intermediate stations checked for two or three tickets on the same train. Results may be cached for up to 60 seconds.');
  if(!data.results.length) append(results,'div','result-note','No available two- or three-leg option was found among the checked stations. Other options may still exist.');
  data.results.forEach(option=>{
    const card=append(results,'article','result-card'); append(card,'div','result-name',`Via ${val(option.via)}`);
    (option.legs||[]).forEach((leg,i)=>{const line=append(card,'div','result-top'); const info=append(line,'div'); append(info,'div','result-meta',`TICKET ${i+1} · ${val(leg.date)}`); append(info,'strong','',`${val(leg.from)} → ${val(leg.to)}`); badge(line,leg.status);});
    append(card,'p','result-meta','Each leg needs a separate valid ticket; your coach or berth may change. Book only after confirming every leg.');
  });
  if(data.incomplete) append(results,'div','result-note','Some provider checks failed; results are incomplete.');
  append(results,'p','result-subtitle',`Stations considered: ${data.options.map(x=>x.code).join(', ')||'None available in the supported route data'}. Up to 10 provider requests per search; results are not exhaustive. Verify and book each leg with IRCTC.`);
}
function renderVacancy(data) {
  const v=data?.data && typeof data.data==='object' ? data.data : data;
  if (!v || typeof v!=='object' || !v.chartStatus || typeof v.chartStatus.isChartPrepared!=='boolean') return unknown();
  heading('Chart vacancy','Post-chart data is provided by an independent provider. Verify with official IRCTC before booking.');
  const card=append(results,'article','result-card');
  append(card,'div','result-name',`${val(v.trainName,'Train')} · ${val(v.trainNumber,'—')}`);
  append(card,'div','result-meta',`Boarding: ${val(v.boardingStation)} · Date: ${val(v.date)}`);
  append(card,'p','result-note',v.chartStatus.isChartPrepared ? 'Provider reports the chart is prepared. Vacancies can change at any time.' : 'Provider reports the chart is not yet prepared; post-chart vacancy is not available.');
  if (v.chartStatus.firstChartTime) append(card,'div','result-meta',`First chart time reported: ${v.chartStatus.firstChartTime}`);
  if (v.chartStatus.isChartPrepared && Number.isFinite(v.totalVacantBerths)) append(card,'p','result-name',`Reported vacant berths: ${v.totalVacantBerths}`);
  if (v.chartStatus.isChartPrepared && v.summaryByClass && typeof v.summaryByClass==='object') {
    const grid=append(card,'div','result-grid'); Object.entries(v.summaryByClass).forEach(([name,count])=>{const box=append(grid,'div','date-card'); append(box,'div','result-meta',name);append(box,'strong','',String(count));});
  }
}
function renderPnr(data) {
  if(!data || typeof data!=='object' || !data.train || !data.journey) return unknown();
  heading('PNR status','This information may change. Please verify on the official railway service.');
  const card=append(results,'article','result-card'), j=data.journey;
  append(card,'div','result-name',`${val(data.train.name,'Train')} · ${val(data.train.number,'—')}`);
  journey(card,`${val(j.source?.name)} (${val(j.source?.code,'—')})`,`${val(j.destination?.name)} (${val(j.destination?.code,'—')})`);
  append(card,'div','result-meta',`Date: ${val(j.dateOfJourney)} · Class: ${val(j.class)} · Chart: ${val(data.chart?.status)}`);
  if(Array.isArray(data.passengers)) data.passengers.forEach(p=>{const row=append(card,'div','result-top'); append(row,'div','result-meta',val(p.serialNumber,'Passenger')); badge(row,p.current?.details || p.current?.status);});
  if (/^\d{5}$/.test(data.train.number||'') && /^[A-Za-z]{2,6}$/.test(j.source?.code||'') && /^[A-Za-z]{2,6}$/.test(j.destination?.code||'')) {
    const button=append(card,'button','result-action','Explore alternate legs →'); button.type='button';
    button.addEventListener('click',()=>{ $('train').value=data.train.number; $('seatfrom').value=j.source.code; $('seatto').value=j.destination.code; $('date').value=''; if ([...$('class').options].some(o=>o.value===j.class)) $('class').value=j.class; showTab('chart'); $('date').focus(); });
    append(card,'p','result-meta','Select your journey date before searching. The date is not automatically taken from your PNR.');
  }
}
function unknown(){ heading('Unable to display this result','The provider returned an unexpected format. Please try again or check with IRCTC.'); }
forms.forEach(form=>form.addEventListener('submit',async e=>{
  e.preventDefault(); message.classList.remove('hidden'); message.textContent='Searching…'; results.classList.add('hidden'); results.replaceChildren();
  const buttons=form.querySelectorAll('button'); buttons.forEach(b=>b.disabled=true);
  let endpoint,body;
  if(form.id==='route'){endpoint='route';body={from:$('from').value,to:$('to').value,date:$('route-date').value,class:$('route-class').value};}
  else if(form.id==='pnr'){endpoint='pnr';body={pnr:$('pnrnumber').value};}
  else if(form.id==='chart-times'){endpoint='chart-vacancy';body={train:$('vacancy-train').value,boarding:$('vacancy-station').value,date:$('vacancy-date').value,class:$('vacancy-class').value};}
  else{endpoint=e.submitter?.value==='split'?'split':'availability';body={train:$('train').value,from:$('seatfrom').value,to:$('seatto').value,date:$('date').value,class:$('class').value};}
  try {
    const response=await fetch('/api/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json(); if(!response.ok) throw new Error(data.error||'Request failed.');
    message.classList.add('hidden'); results.classList.remove('hidden');
    if(endpoint==='route') renderRoute(data.data,body); else if(endpoint==='pnr') renderPnr(data.data); else if(endpoint==='split') renderSplit(data.data); else if(endpoint==='chart-vacancy') renderVacancy(data.data); else renderAvailability(data.data,body);
  } catch(error){ message.textContent=error.message||'Service unavailable. Please try again later.'; }
  finally{buttons.forEach(b=>b.disabled=false);}
}));
const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());const today=d.toISOString().slice(0,10); for(const id of ['date','route-date','vacancy-date']) { $(id).min=today; $(id).value=today; }
