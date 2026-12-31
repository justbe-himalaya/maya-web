/* Fly the trail in 3D: the camera follows the route over real terrain, and
   the first expedition's photos appear where they were taken.
   MapLibre GL 5.6.0 is self-hosted next to this file and only loaded when
   the section comes near the screen. Imagery: Esri World Imagery.
   Elevation: Terrain Tiles on AWS Open Data (terrarium encoding). */
(function(){
'use strict';
const root=document.getElementById('fly');if(!root)return;
const $=s=>root.querySelector(s);
const lang=()=>document.documentElement.dataset.lang==='ko'?'ko':'en';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('en-US');

// overnight stops: end of each day
const STOP=[['Panchase Bhanjyang','판차세 반장'],['Khaula','카울라'],['Sirubari','시루바리'],['Thaple','타플레'],['Rangkhola','랑콜라'],['Chandrakot','찬드라콧'],['Budhakot','부다콧'],['Suntalabari','순탈라바리'],['Waling','왈링'],['Galyang','갈리앙'],['Ramdi','람디'],['Yamgha','얌가'],['Tansen','탄센'],['Gaunko Ghar','가운코 가르'],['Dobhan','도반'],['Belbas','벨바스'],['Shakhiya','샤키야'],['Maya Devi Temple','마야데비 사원']];
const START=['JustBe Himalaya','저스트비 히말라야'];
const PEAKS=[[28.5961,83.8203,'Annapurna I','안나푸르나 I',8091],[28.4947,83.9494,'Machhapuchhre','마차푸차레',6993],[28.6967,83.4931,'Dhaulagiri','다울라기리',8167]];
const T={
  en:{play:'Fly the trail',pause:'Pause',resume:'Continue',again:'Fly again',day:d=>'Day '+d,all:'Whole trail',km:'km',of:'of',
      speed:'Speed',full:'Full screen',exitfull:'Exit full screen',close:'Close',loading:'Loading the mountains…',nogl:'Your browser cannot show the 3D map. The day-by-day guide below has everything you need.',
      end:'Maya Devi Temple, Lumbini. 245 km on foot.',coop:{'CooperativeGesturesHandler.WindowsHelpText':'Use Ctrl + scroll to zoom the map','CooperativeGesturesHandler.MacHelpText':'Use ⌘ + scroll to zoom the map','CooperativeGesturesHandler.MobileHelpText':'Use two fingers to move the map'}},
  ko:{play:'3D로 날아가기',pause:'멈춤',resume:'계속',again:'다시 날기',day:d=>d+'일차',all:'전체 길',km:'km',of:'/',
      speed:'속도',full:'전체 화면',exitfull:'전체 화면 끄기',close:'닫기',loading:'산을 불러오는 중…',nogl:'이 브라우저에서는 3D 지도를 볼 수 없습니다. 아래 일정 안내에 필요한 내용이 모두 있습니다.',
      end:'룸비니 마야데비 사원. 두 발로 245 km.',coop:{'CooperativeGesturesHandler.WindowsHelpText':'Ctrl 키를 누른 채 스크롤하면 확대됩니다','CooperativeGesturesHandler.MacHelpText':'⌘ 키를 누른 채 스크롤하면 확대됩니다','CooperativeGesturesHandler.MobileHelpText':'두 손가락으로 지도를 움직이세요'}}
};
const t=k=>T[lang()][k];

function hasGL(){try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}catch(e){return false}}

let booted=false,pendingPlay=false,pendingDay=0,api=null;
window.flyPlay=()=>{if(api)api.play();else{pendingPlay=true;boot()}};
window.flyPickDay=n=>{if(api)api.pickDay(n,true);else{pendingDay=n;pendingPlay=false;boot()}};
function boot(){
  if(booted)return;booted=true;
  if(!hasGL()){root.classList.add('nogl');$('.fl-msg').textContent=t('nogl');return}
  root.classList.add('loading');$('.fl-msg').textContent=t('loading');
  const l=document.createElement('link');l.rel='stylesheet';l.href='fly/maplibre-gl.css';document.head.appendChild(l);
  const s=document.createElement('script');s.src='fly/maplibre-gl.js';
  s.onload=()=>Promise.all([
    fetch('walk/route.json').then(r=>r.json()),
    fetch('fly/photos.json').then(r=>r.ok?r.json():[]).catch(()=>[])
  ]).then(([R,P])=>init(R,P)).catch(fail);
  s.onerror=fail;document.head.appendChild(s);
}
function fail(e){if(e)console.error('fly:',e);root.classList.remove('loading');root.classList.add('nogl');$('.fl-msg').textContent=t('nogl')}

if('IntersectionObserver' in window){
  const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();boot()}},{rootMargin:'700px 0px'});io.observe(root);
}else boot();
$('.fl-go').addEventListener('click',()=>window.flyPlay());

function init(R,P){
  const ml=window.maplibregl;
  // ---- route geometry
  const pts=[];
  R.forEach(d=>d.p.forEach(p=>pts.push({lat:p[0],lon:p[1],g:d.base+p[2],e:p[3],day:d.day})));
  const rad=Math.PI/180;
  const hav=(a,b)=>{const dl=(b.lat-a.lat)*rad,dn=(b.lon-a.lon)*rad,x=Math.sin(dl/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dn/2)**2;return 12742*Math.asin(Math.sqrt(x))};
  let acc=0;pts.forEach((p,i)=>{if(i)acc+=hav(pts[i-1],p);p.l=acc});
  const PL=acc,TOTAL=pts[pts.length-1].g;
  const DAYS=R.map(d=>({n:d.day,base:d.base,km:d.km}));
  function idx(g){let lo=0,hi=pts.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].g<=g)lo=m;else hi=m}return lo}
  function at(g){g=Math.max(0,Math.min(TOTAL,g));const i=idx(g),a=pts[i],b=pts[Math.min(i+1,pts.length-1)];const f=b.g>a.g?(g-a.g)/(b.g-a.g):0;
    return{lat:a.lat+(b.lat-a.lat)*f,lon:a.lon+(b.lon-a.lon)*f,e:a.e+(b.e-a.e)*f,l:a.l+(b.l-a.l)*f,day:a.day}}
  const brg=(a,b)=>{const y=Math.sin((b.lon-a.lon)*rad)*Math.cos(b.lat*rad),x=Math.cos(a.lat*rad)*Math.sin(b.lat*rad)-Math.sin(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos((b.lon-a.lon)*rad);return Math.atan2(y,x)/rad};
  const adiff=(a,b)=>((a-b+540)%360)-180;
  const dayOf=g=>{for(let i=DAYS.length-1;i>=0;i--)if(g>=DAYS[i].base-1e-6)return DAYS[i];return DAYS[0]};

  // ---- photos: global km along the route
  P=P.filter(p=>!p.x); // x: shown only in the day guides
  P.forEach(p=>{if(p.g==null){const d=DAYS[p.day-1];p.g=d.base+Math.min(p.km||0,d.km)}});
  P.sort((a,b)=>a.g-b.g);

  const mob=()=>root.clientWidth<700;
  const OVER=()=>({center:[83.62,27.84],zoom:mob()?8.2:9.05,pitch:mob()?64:70,bearing:24});

  const style={version:8,
    sources:{
      sat:{type:'raster',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,maxzoom:17,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'},
      dem:{type:'raster-dem',tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,maxzoom:12,attribution:'Elevation: Terrain Tiles, AWS Open Data'}
    },
    layers:[
      {id:'bg',type:'background',paint:{'background-color':'#d9d2c0'}},
      {id:'sat',type:'raster',source:'sat',paint:{'raster-saturation':-0.12,'raster-contrast':0.06,'raster-brightness-max':0.96,'raster-fade-duration':200}}
    ],
    terrain:{source:'dem',exaggeration:1.35},
    sky:{'sky-color':'#9fbfd8','horizon-color':'#efe3cc','fog-color':'#e9dfca','sky-horizon-blend':0.55,'horizon-fog-blend':0.7,'fog-ground-blend':0.82,'atmosphere-blend':['interpolate',['linear'],['zoom'],6,1,12,0.4]}
  };
  let map;try{map=new ml.Map({container:$('.fl-map'),style,...OVER(),maxPitch:78,minZoom:6.5,maxZoom:16,
    attributionControl:{compact:true},cooperativeGestures:true,locale:T[lang()].coop,fadeDuration:0,pixelRatio:Math.min(devicePixelRatio,2)})}catch(e){fail();return}
  map.addControl(new ml.NavigationControl({visualizePitch:true,showZoom:true}),'bottom-right');

  // ---- DOM markers
  const mk=(html,cls,ll,anchor)=>{const el=document.createElement('div');el.className=cls;el.innerHTML=html;return new ml.Marker({element:el,anchor:anchor||'center'}).setLngLat(ll).addTo(map)};
  const L2=(en,ko)=>`<span lang="en">${esc(en)}</span><span lang="ko">${esc(ko)}</span>`;
  const STOPM=[];
  PEAKS.forEach(p=>mk(`<b>${L2(p[2],p[3])}</b><i>${fmt(p[4])} m</i>`,'fl-peak',[p[1],p[0]],'bottom'));
  mk(`<span>${L2(START[0],START[1])}</span>`,'fl-stop start',[pts[0].lon,pts[0].lat],'left');
  DAYS.forEach((d,i)=>{const e=at(d.base+d.km);STOPM[i]=mk(`<em>${d.n}</em><span>${L2(STOP[i][0],STOP[i][1])}</span>`,'fl-stop'+(i==17?' last':''),[e.lon,e.lat],'left')});
  const walker=mk('<i></i>','fl-walker',[pts[0].lon,pts[0].lat]);
  P.forEach((p,i)=>{const m=mk(`<button type="button" aria-label="${esc(p[lang()]||'')}"><img src="${esc(p.thumb)}" alt="" loading="lazy"></button>`,'fl-pin',[p.lon,p.lat]);
    m.getElement().addEventListener('click',e=>{e.stopPropagation();showCard(p,true)});p.m=m});

  map.on('load',()=>{
    map.addSource('route',{type:'geojson',lineMetrics:true,data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:pts.map(p=>[p.lon,p.lat])}}});
    const lw=(a,b)=>['interpolate',['linear'],['zoom'],8,a,14,b];
    map.addLayer({id:'route-case',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#14211a','line-width':lw(3.4,8),'line-opacity':0.45,'line-blur':1}});
    map.addLayer({id:'route',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#fbf3e2','line-width':lw(1.3,3),'line-opacity':0.9}});
    map.addLayer({id:'route-done',type:'line',source:'route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-width':lw(2.6,5.5),'line-gradient':grad(0)}});
    root.classList.remove('loading');root.classList.add('ready');
    api={play,pickDay};if(pendingDay)pickDay(pendingDay,true);else if(pendingPlay)play();
    setTimeout(()=>{const a=root.querySelector('.maplibregl-ctrl-attrib');a&&a.classList.remove('maplibregl-compact-show')},1500);
  });
  map.on('webglcontextlost',()=>{pause();$('.fl-msg').textContent=t('nogl');root.classList.add('nogl')});

  let flightId=0;
  function flight(c,dur,done){const id=++flightId;map.flyTo({...c,duration:dur,essential:true,curve:1.5});
    const h=()=>{if(map.isMoving())return;map.off('moveend',h);if(id===flightId)done()};map.on('moveend',h)}
  function grad(f){f=Math.max(1e-6,Math.min(1,f));return ['step',['line-progress'],'#E7B862',f,'rgba(231,184,98,0)']}

  // ---- HUD + profile
  const hud=$('.fl-hud'),card=$('.fl-card'),prof=$('.fl-prof'),cv=prof.querySelector('canvas'),ctx=cv.getContext('2d');
  let camZ=null,s=0,playing=false,raf=0,last=0,hold=0,speed=3,camB=OVER().bearing,curDay=0,pi=0,gradTick=0,mode='over';
  const BASE=0.5; // km per second at 1x
  function hudSet(g){
    const d=dayOf(g),p=at(g),i=d.n-1;const from=i?STOP[i-1]:START,to=STOP[i];
    hud.innerHTML=`<b>${esc(t('day')(d.n))}</b><span class="r">${L2(from[0]+' → '+to[0],from[1]+' → '+to[1])}</span><span class="n"><span>${g.toFixed(1)} <small>${t('km')}</small></span><span>${fmt(p.e)} <small>m</small></span></span>`;
    hud.hidden=false;
  }
  function drawProf(){
    const w=prof.clientWidth,h=prof.clientHeight;if(!w)return;const r=Math.min(devicePixelRatio,2);if(cv.width!==Math.round(w*r)||cv.height!==Math.round(h*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}ctx.setTransform(r,0,0,r,0,0);
    ctx.clearRect(0,0,w,h);const X=g=>g/TOTAL*w,Y=e=>h-4-(e/2600)*(h-10);
    ctx.beginPath();ctx.moveTo(0,h);pts.forEach((p,i)=>{if(i%3==0)ctx.lineTo(X(p.g),Y(p.e))});ctx.lineTo(w,h);ctx.closePath();
    ctx.fillStyle='rgba(251,243,226,.16)';ctx.fill();
    ctx.save();ctx.beginPath();ctx.rect(0,0,X(s),h);ctx.clip();ctx.fillStyle='rgba(231,184,98,.55)';ctx.fill(new Path2D(profPath(X,Y,w,h)));ctx.restore();
    ctx.strokeStyle='rgba(251,243,226,.18)';ctx.lineWidth=1;DAYS.forEach(d=>{if(d.base){const x=Math.round(X(d.base))+.5;ctx.beginPath();ctx.moveTo(x,h*.25);ctx.lineTo(x,h);ctx.stroke()}});
    ctx.fillStyle='#fbf3e2';P.forEach(p=>{ctx.fillRect(Math.round(X(p.g)),h-3,1.5,3)});
    const x=X(s);ctx.fillStyle='#E7B862';ctx.fillRect(x-1,0,2,h);
  }
  let _pp=null;function profPath(X,Y,w,h){if(_pp&&_pp.w===w)return _pp.d;let d='M0 '+h;pts.forEach((p,i)=>{if(i%3==0)d+='L'+X(p.g).toFixed(1)+' '+Y(p.e).toFixed(1)});d+='L'+w+' '+h+'Z';_pp={w,d};return d}
  new ResizeObserver(()=>{_pp=null;drawProf()}).observe(prof);

  // ---- day chips
  const chips=$('.fl-days');
  chips.innerHTML=`<button data-d="0" aria-pressed="true">${L2(T.en.all,T.ko.all)}</button>`+DAYS.map(d=>`<button data-d="${d.n}" aria-pressed="false" aria-label="${esc(t('day')(d.n))}">${d.n}</button>`).join('');
  chips.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const n=+b.dataset.d;if(!n){overview();return}pickDay(n,true)});
  function chipSet(n){chips.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.d===n))}

  // ---- camera
  const Z=()=>(mob()?12.1:12.7)-Math.log2(speed)*0.45;
  const PITCH=()=>mob()?62:68;
  function tgtBearing(g){const a=at(g-0.9),b=at(g+2.2);return brg(a,b)}
  function camAt(g){const p=at(g);return{center:[p.lon,p.lat],zoom:camZ==null?Z():camZ,pitch:PITCH(),bearing:camB}}
  function place(g,dt,snap){
    const p=at(g);const tb=tgtBearing(g);
    camB=snap?tb:camB+adiff(tb,camB)*Math.min(1,dt*0.9);
    camZ=(snap||camZ==null)?Z():camZ+(Z()-camZ)*Math.min(1,dt*1.5);
    map.jumpTo(camAt(g));walker.setLngLat([p.lon,p.lat]);
    if(snap||++gradTick%3==0)map.setPaintProperty('route-done','line-gradient',grad(p.l/PL));
    const d=dayOf(g).n;if(d!==curDay){curDay=d;chipSet(d);dayFlash(d)}
    hudSet(g);drawProf();
    prof.setAttribute('aria-valuenow',g.toFixed(1));prof.setAttribute('aria-valuetext',t('day')(d)+', '+g.toFixed(1)+' km');
    if(snap||gradTick%15==0)near(g);
  }
  // only what is close to the walker stays on screen while flying
  function near(g){const R=mode==='over'?1e9:12;P.forEach(p=>p.m&&p.m.getElement().classList.toggle('far',Math.abs(p.g-g)>R));STOPM.forEach((m,i)=>{const e=DAYS[i].base+DAYS[i].km;m.getElement().classList.toggle('far',mode!=='over'&&Math.abs(e-g)>R*2.4)})}
  map.on('zoom',()=>root.classList.toggle('zlo',map.getZoom()<10.2));root.classList.toggle('zlo',map.getZoom()<10.2);
  function dayFlash(n){const f=$('.fl-flash');const i=n-1,from=i?STOP[i-1]:START,to=STOP[i];
    f.innerHTML=`<span class="k">${esc(t('day')(n))}</span><span class="v">${L2(to[0],to[1])}</span><span class="m">${DAYS[i].km.toFixed(1)} km</span>`;
    f.classList.remove('on','fl-end');void f.offsetWidth;f.classList.add('on');if(reduce){clearTimeout(f._t);f._t=setTimeout(()=>f.classList.remove('on'),2500)}}

  function frame(now){
    if(!playing)return;const dt=Math.min(0.05,(now-last)/1000);last=now;
    if(hold>0)hold-=dt;else s+=dt*BASE*speed;
    if(s>=TOTAL){s=TOTAL;place(s,dt);finish();return}
    while(pi<P.length&&P[pi].g<=s){showCard(P[pi]);if(speed<8&&!reduce)hold=Math.max(hold,speed>1?1.2:2.4);pi++}
    place(s,dt);raf=requestAnimationFrame(frame);
  }
  function setPlaying(v){playing=v;root.classList.toggle('playing',v);const b=$('.fl-play');b.innerHTML=v?L2(T.en.pause,T.ko.pause):L2(s>0&&s<TOTAL?T.en.resume:s>=TOTAL?T.en.again:T.en.play,s>0&&s<TOTAL?T.ko.resume:s>=TOTAL?T.ko.again:T.ko.play);b.setAttribute('aria-pressed',v)}
  function run(){cancelAnimationFrame(raf);mode='fly';setPlaying(true);last=performance.now();raf=requestAnimationFrame(frame)}
  function play(){
    pendingPlay=false;root.classList.add('started');
    if(s>=TOTAL){s=0;pi=0;hold=0;mode='over'}
    if(mode==='over'||reduce){
      camB=tgtBearing(s);camZ=Z();const c=camAt(s);
      if(reduce){mode='fly';map.jumpTo(c);place(s,0,true);run();return}
      setPlaying(true);mode='intro';
      flight(c,4200,()=>{if(playing){place(s,0,true);run()}});
    }else run();
  }
  function pause(){cancelAnimationFrame(raf);setPlaying(false)}
  function interrupt(){flightId++;if(mode==='intro')mode='fly'}
  function finish(){pause();cardHide();mode='over';const f=$('.fl-flash');f.innerHTML=`<span class="v">${esc(t('end'))}</span>`;f.classList.remove('on');void f.offsetWidth;f.classList.add('on','fl-end');
    if(!reduce){const end=at(TOTAL);map.easeTo({center:[end.lon,end.lat],zoom:14.6,pitch:60,bearing:camB+140,duration:9000,easing:x=>x*(2-x)})}}
  function pickDay(n,go){pause();root.classList.add('started');s=DAYS[n-1].base+0.001;pi=P.findIndex(p=>p.g>=s);if(pi<0)pi=P.length;hold=0;curDay=0;cardHide();
    camB=tgtBearing(s);camZ=Z();const c=camAt(s);
    if(reduce){mode='fly';map.jumpTo(c);place(s,0,true);if(go)run();return}
    mode='intro';setPlaying(!!go);
    flight(c,2600,()=>{mode='fly';place(s,0,true);if(go&&playing)run()})}
  function overview(){pause();flightId++;mode='over';root.classList.remove('started');near(0);chipSet(0);cardHide();hud.hidden=true;$('.fl-flash').classList.remove('on','fl-end');
    s=0;pi=0;hold=0;curDay=0;map.flyTo({...OVER(),duration:reduce?0:2800,essential:true});drawProf();setPlaying(false)}
  function seek(g){interrupt();root.classList.add('started');s=Math.max(0,Math.min(TOTAL,g));pi=P.findIndex(p=>p.g>s);if(pi<0)pi=P.length;hold=0;mode='fly';place(s,0,true)}

  $('.fl-play').addEventListener('click',()=>playing?pause():play());
  $('.fl-speed').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;speed=+b.dataset.s;$('.fl-speed').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))});
  // scrub on the profile
  let drag=false;
  const scrub=e=>{const r=prof.getBoundingClientRect();seek((e.clientX-r.left)/r.width*TOTAL)};
  prof.addEventListener('pointerdown',e=>{drag=true;prof.setPointerCapture(e.pointerId);if(playing)pause();if(!s)setPlaying(false);scrub(e)});
  prof.addEventListener('pointermove',e=>{if(drag)scrub(e)});
  const up=()=>{if(drag){drag=false;setPlaying(false)}};
  prof.addEventListener('pointerup',up);prof.addEventListener('pointercancel',up);prof.addEventListener('lostpointercapture',up);
  prof.addEventListener('keydown',e=>{const k={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:10,PageDown:-10}[e.key];let g=null;
    if(k)g=s+k*(e.shiftKey&&Math.abs(k)==1?10:1);else if(e.key==='Home')g=0;else if(e.key==='End')g=TOTAL;if(g==null)return;
    e.preventDefault();if(playing)pause();seek(g);setPlaying(false)});
  // user grabs the map: stop flying
  map.on('dragstart',()=>{if(playing||mode==='intro'){interrupt();pause()}});
  map.on('wheel',e=>{const o=e.originalEvent;if((o.ctrlKey||o.metaKey||document.fullscreenElement)&&(playing||mode==='intro')){interrupt();pause()}});
  // full screen
  const fsb=$('.fl-fs'),stage=$('.fl-stage'),box=$('.fl-box')||stage;
  if(!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)fsb.hidden=true;
  fsb.addEventListener('click',()=>{const d=document;if(d.fullscreenElement||d.webkitFullscreenElement)(d.exitFullscreen||d.webkitExitFullscreen).call(d);else(box.requestFullscreen||box.webkitRequestFullscreen).call(box)});
  const fsc=()=>{const on=!!(document.fullscreenElement||document.webkitFullscreenElement);fsb.setAttribute('aria-pressed',on);fsb.setAttribute('aria-label',t(on?'exitfull':'full'));on?map.cooperativeGestures.disable():map.cooperativeGestures.enable();setTimeout(()=>map.resize(),60)};
  document.addEventListener('fullscreenchange',fsc);document.addEventListener('webkitfullscreenchange',fsc);
  // pause when scrolled away or tab hidden
  new IntersectionObserver(es=>{es.forEach(e=>{if(!e.isIntersecting&&playing)pause()})},{threshold:0.15}).observe(stage);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()});

  // ---- photo card
  let cardT=0;
  function showCard(p,manual){
    clearTimeout(cardT);
    card.innerHTML=`<button class="x" aria-label="${esc(t('close'))}">×</button><img src="${esc(p.src)}" alt="${esc(p[lang()]||'')}" width="${p.w||800}" height="${p.h||600}"><p><span class="k">${esc(t('day')(p.day))}</span>${L2(p.en||'',p.ko||'')}</p>`;
    card.classList.toggle('tall',(p.h||0)>(p.w||1));
    card.hidden=false;requestAnimationFrame(()=>card.classList.add('on'));
    card.querySelector('.x').onclick=cardHide;
    if(!manual)cardT=setTimeout(cardHide,speed>=8?2600:6500);
    P.forEach(q=>q.m&&q.m.getElement().classList.toggle('cur',q===p));
  }
  function cardHide(){card.classList.remove('on');clearTimeout(cardT);cardT=setTimeout(()=>{card.hidden=true},320)}
  card.addEventListener('mouseenter',()=>clearTimeout(cardT));
  card.addEventListener('mouseleave',()=>{if(!card.hidden&&playing){clearTimeout(cardT);cardT=setTimeout(cardHide,2500)}});

  new MutationObserver(()=>{if(!hud.hidden)hudSet(s);setPlaying(playing)}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
  function labels(){prof.setAttribute('aria-label',lang()==='ko'?'길 위의 위치':'Position on the trail');$('.fl-speed').setAttribute('aria-label',t('speed'));
    fsb.setAttribute('aria-label',t(document.fullscreenElement?'exitfull':'full'));$('.fl-map').setAttribute('aria-label',lang()==='ko'?'길 전체 3D 지도':'3D map of the trail');
    chips.querySelectorAll('button[data-d]').forEach(b=>{const n=+b.dataset.d;if(n)b.setAttribute('aria-label',t('day')(n))});
    P.forEach(p=>{const b=p.m&&p.m.getElement().querySelector('button');b&&b.setAttribute('aria-label',p[lang()]||'')})}
  new MutationObserver(labels).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
  labels();setPlaying(false);drawProf();
}
})();
