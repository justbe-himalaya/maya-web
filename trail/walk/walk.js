/* Walk the trail: a walker moves along the route and photos pop up where they were taken.
   Data: route.json (per day: points [lat,lon,dayKm,ele]) and photos.json
   ([{day, km, src, ko, en, demo?}]). Leaflet 1.9.4 is self-hosted next to this file. */
(function(){
'use strict';
const root=document.getElementById('walk');if(!root||!window.L)return;
const $=s=>root.querySelector(s);
const lang=()=>document.documentElement.dataset.lang==='ko'?'ko':'en';
const T={
  en:{day:'Day',all:'All',play:'Play',pause:'Pause',close:'Close',demo:'Photo coming soon',pts:'photos'},
  ko:{day:'',all:'전체',play:'걷기',pause:'멈춤',close:'닫기',demo:'사진 준비 중',pts:'장'}
};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

Promise.all([fetch('walk/route.json').then(r=>r.json()),fetch('walk/photos.json').then(r=>r.ok?r.json():[]).catch(()=>[])]).then(([R,P])=>init(R,P));

function init(R,P){
  // flatten route into one array with global km
  const pts=[];R.forEach(d=>d.p.forEach(p=>pts.push({lat:p[0],lon:p[1],day:d.day,dk:p[2],g:d.base+p[2],e:p[3]})));
  const TOTAL=pts[pts.length-1].g;
  const dayOf=n=>R[n-1];
  // photos: global km
  P.forEach((p,i)=>{p.i=i;const d=dayOf(p.day);p.g=d.base+Math.min(p.km,d.km);const q=at(p.g);p.lat=p.lat??q.lat;p.lon=p.lon??q.lon});
  P.sort((a,b)=>a.g-b.g);

  const map=L.map('wk-map',{zoomControl:false,scrollWheelZoom:false,attributionControl:true});
  const topo=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,subdomains:'abc',attribution:'© OpenStreetMap contributors, SRTM · © OpenTopoMap (CC-BY-SA)'});
  const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});
  L.control.zoom({position:'bottomright'}).addTo(map);
  topo.addTo(map);
  root.querySelectorAll('.wk-layers button').forEach(b=>b.onclick=()=>{
    const s=b.dataset.l==='sat';map.removeLayer(s?topo:sat);(s?sat:topo).addTo(map);
    root.querySelectorAll('.wk-layers button').forEach(x=>x.setAttribute('aria-pressed',x===b));
  });
  const ll=pts.map(p=>[p.lat,p.lon]);
  L.polyline(ll,{color:'#fff',weight:7,opacity:.85}).addTo(map);
  L.polyline(ll,{color:'#c0392b',weight:3.5}).addTo(map);
  const done=L.polyline([],{color:'#7a1f14',weight:4}).addTo(map);
  R.forEach(d=>{const p=d.p[0];L.marker([p[0],p[1]],{icon:L.divIcon({className:'',html:`<div class="wk-daylbl">${d.day}</div>`,iconSize:[20,20]}),keyboard:false,interactive:false}).addTo(map)});
  const end=R[R.length-1].p.slice(-1)[0];
  L.circleMarker([end[0],end[1]],{radius:8,color:'#fff',weight:3,fillColor:'#A9793A',fillOpacity:1}).addTo(map);
  const fullBounds=L.latLngBounds(ll).pad(.05);map.fitBounds(fullBounds);

  // photo pins
  const pins=P.map(p=>{
    const thumb=p.demo?'':`background-image:url('${esc(p.thumb||p.src)}')`;
    const m=L.marker([p.lat,p.lon],{icon:L.divIcon({className:'',html:`<div class="wk-pin" style="${thumb}"></div>`,iconSize:[30,30],iconAnchor:[15,15]}),title:cap(p)});
    m.on('click',()=>{stop();seek(p.g,true);show(p)});m.addTo(map);return m;
  });

  const walker=L.marker([pts[0].lat,pts[0].lon],{icon:L.divIcon({className:'',html:'<div class="wk-walker"></div>',iconSize:[18,18]}),interactive:false,zIndexOffset:2000}).addTo(map);

  // state
  let pos=0,lo=0,hi=TOTAL,playing=false,speed=1,last=0,shown=null,hideT=0,holdUntil=0,cur=0;
  const BASE=0.35; // km per second at 1x

  function at(g){
    let a=0,b=pts.length-1;while(b-a>1){const m=(a+b)>>1;if(pts[m].g<=g)a=m;else b=m}
    const p=pts[a],q=pts[b],f=q.g>p.g?(g-p.g)/(q.g-p.g):0;
    return {lat:p.lat+(q.lat-p.lat)*f,lon:p.lon+(q.lon-p.lon)*f,day:p.day,dk:p.dk+(q.dk-p.dk)*f,e:Math.round(p.e+(q.e-p.e)*f),idx:a};
  }
  function cap(p){return (lang()==='ko'?p.ko:p.en)||p.ko||p.en||''}
  function demoImg(p){
    const t=T[lang()].demo;
    const svg=`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 400'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#c9d4cf'/><stop offset='1' stop-color='#e9dfc8'/></linearGradient></defs><rect width='600' height='400' fill='url(#g)'/><path d='M0 300 L110 190 L190 250 L300 120 L420 240 L500 180 L600 260 L600 400 L0 400Z' fill='#9fae9a'/><path d='M0 340 L140 270 L260 320 L380 260 L600 330 L600 400 L0 400Z' fill='#7f9479'/><text x='300' y='380' font-family='sans-serif' font-size='22' fill='#2b3a30' text-anchor='middle'>${t} · Day ${p.day} · ${p.km.toFixed(1)} km</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  }
  const card=$('.wk-card'),cimg=card.querySelector('img'),ctxt=card.querySelector('.t');
  function show(p){
    shown=p;
    cimg.src=p.demo?demoImg(p):p.src;cimg.alt=cap(p);
    const d=lang()==='ko'?`${p.day}일차 · ${p.km.toFixed(1)} km`:`Day ${p.day} · km ${p.km.toFixed(1)}`;
    ctxt.innerHTML=`<b>${esc(d)}</b>${esc(cap(p))}`;
    card.classList.add('on');
    pins.forEach((m,i)=>{const el=m.getElement();el&&el.firstChild.classList.toggle('hot',P[i]===p)});
    clearTimeout(hideT);
  }
  function hide(){card.classList.remove('on');shown=null;pins.forEach(m=>{const el=m.getElement();el&&el.firstChild.classList.remove('hot')})}
  card.querySelector('.x').onclick=hide;

  // elevation profile for current range
  const prof=$('.wk-prof');
  function drawProf(){
    const W=1000,H=64,sel=pts.filter(p=>p.g>=lo-1e-6&&p.g<=hi+1e-6);
    let mn=Infinity,mx=-Infinity;sel.forEach(p=>{mn=Math.min(mn,p.e);mx=Math.max(mx,p.e)});
    if(mx-mn<200){const c=(mx+mn)/2;mn=c-100;mx=c+100}
    const X=g=>(g-lo)/(hi-lo)*W,Y=e=>H-4-(e-mn)/(mx-mn)*(H-16);
    const step=Math.max(1,Math.floor(sel.length/400));
    let d='';sel.forEach((p,i)=>{if(i%step&&i!==sel.length-1)return;d+=(d?'L':'M')+X(p.g).toFixed(1)+','+Y(p.e).toFixed(1)});
    const dl=R.filter(r=>r.base>lo&&r.base<hi).map(r=>`<line x1="${X(r.base)}" x2="${X(r.base)}" y1="0" y2="${H}" stroke="rgba(255,255,255,.18)"/>`).join('');
    const ph=P.filter(p=>p.g>=lo&&p.g<=hi).map(p=>`<circle cx="${X(p.g)}" cy="${Y(at(p.g).e)}" r="4" fill="#C99A55" stroke="#fff" stroke-width="1"/>`).join('');
    prof.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${dl}<path d="${d}L${W},${H}L0,${H}Z" fill="rgba(201,154,85,.25)"/><path d="${d}" fill="none" stroke="#C99A55" stroke-width="2" vector-effect="non-scaling-stroke"/>${ph}<line class="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
    prof._X=X;
  }
  function seekFromEvent(ev){const r=prof.getBoundingClientRect();const f=Math.min(1,Math.max(0,(ev.clientX-r.left)/r.width));seek(lo+f*(hi-lo),true)}
  prof.addEventListener('pointerdown',ev=>{stop();prof.setPointerCapture(ev.pointerId);seekFromEvent(ev);prof.onpointermove=seekFromEvent});
  prof.addEventListener('pointerup',()=>{prof.onpointermove=null;const near=P.find(p=>Math.abs(p.g-pos)<.3);near?show(near):hide()});

  const read=$('.wk-read');
  function seek(g,center){
    pos=Math.min(hi,Math.max(lo,g));const q=at(pos);
    walker.setLatLng([q.lat,q.lon]);
    const upto=pts.slice(0,q.idx+1).filter(p=>p.g>=lo).map(p=>[p.lat,p.lon]);upto.push([q.lat,q.lon]);done.setLatLngs(upto);
    const X=prof._X;if(X){const l=prof.querySelector('.cur');const x=X(pos);l.setAttribute('x1',x);l.setAttribute('x2',x)}
    const ko=lang()==='ko';
    read.innerHTML=ko?`<b>${q.day}일차</b> · ${q.dk.toFixed(1)} km · 고도 ${q.e.toLocaleString()} m <span style="opacity:.7">· 전체 ${pos.toFixed(0)} / ${Math.floor(TOTAL)} km</span>`
                     :`<b>Day ${q.day}</b> · km ${q.dk.toFixed(1)} · ${q.e.toLocaleString()} m <span style="opacity:.7">· ${pos.toFixed(0)} / ${Math.floor(TOTAL)} km</span>`;
    // keep walker in view
    const b=map.getBounds().pad(-.25);
    if(center||!b.contains([q.lat,q.lon]))map.panTo([q.lat,q.lon],{animate:!reduce,duration:.6});
    cur=pos;
  }

  function frame(t){
    if(!playing)return;
    const dt=Math.min(.1,(t-last)/1000);last=t;
    if(t<holdUntil){requestAnimationFrame(frame);return}
    const prev=pos;let next=pos+BASE*speed*dt*(lo===0&&hi===TOTAL?3:1);
    const hit=P.find(p=>p.g>prev&&p.g<=next);
    if(hit){next=hit.g;seek(next);show(hit);holdUntil=t+(reduce?4000:2600);hideT=setTimeout(()=>{if(playing&&shown===hit)hide()},reduce?4200:3000)}
    else seek(next);
    if(next>=hi){stop();return}
    requestAnimationFrame(frame);
  }
  const btn=$('.wk-play');
  function setBtn(){btn.textContent=playing?'❚❚':'▶';btn.setAttribute('aria-label',T[lang()][playing?'pause':'play'])}
  function play(){if(pos>=hi-1e-3)seek(lo,true);playing=true;last=performance.now();setBtn();
    if(map.getZoom()<12)map.setView([at(pos).lat,at(pos).lon],lo===0&&hi===TOTAL?11:13,{animate:!reduce});
    requestAnimationFrame(frame)}
  function stop(){playing=false;setBtn()}
  btn.onclick=()=>playing?stop():play();

  root.querySelectorAll('.wk-speed button').forEach(b=>b.onclick=()=>{speed=+b.dataset.s;root.querySelectorAll('.wk-speed button').forEach(x=>x.setAttribute('aria-pressed',x===b))});

  // day chips
  const days=$('.wk-days');
  function chips(){
    const t=T[lang()];
    days.innerHTML=`<button data-d="0" aria-pressed="${lo===0&&hi===TOTAL}">${t.all}</button>`+R.map(r=>{
      const on=lo===r.base&&Math.abs(hi-(r.base+r.km))<1e-6;
      return `<button data-d="${r.day}" aria-pressed="${on}">${lang()==='ko'?r.day+'일':'Day '+r.day}</button>`}).join('');
    days.querySelectorAll('button').forEach(b=>b.onclick=()=>pick(+b.dataset.d));
  }
  function pick(d){
    stop();hide();
    if(!d){lo=0;hi=TOTAL;map.fitBounds(fullBounds,{animate:!reduce})}
    else{const r=dayOf(d);lo=r.base;hi=r.base+r.km;map.fitBounds(L.latLngBounds(r.p.map(p=>[p[0],p[1]])).pad(.08),{animate:!reduce})}
    drawProf();chips();seek(lo);
  }
  // keyboard: space play/pause, arrows step
  root.addEventListener('keydown',e=>{
    if(e.target.closest('button')&&e.key===' ')return;
    if(e.key==='ArrowRight'){stop();seek(pos+(hi-lo)/50)}else if(e.key==='ArrowLeft'){stop();seek(pos-(hi-lo)/50)}
  });
  new MutationObserver(()=>{chips();setBtn();seek(pos);if(shown)show(shown)}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});

  const n=P.filter(p=>!p.demo).length,note=$('.wk-note');
  if(note&&!n)note.hidden=false;
  drawProf();chips();setBtn();seek(0);
  window.walkPickDay=pick;
  // start a day from the day cards: #walk-day-7
  const m=location.hash.match(/^#walk-day-(\d+)$/);if(m)pick(+m[1]);
}
})();
