/* Day detail sheet: stage map + km waypoint table + practical notes, opened from each day card. */
(function(){
'use strict';
const dlg=document.getElementById('dd');if(!dlg)return;
const lang=()=>document.documentElement.dataset.lang==='ko'?'ko':'en';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let DATA=null,PHOTOS=[],cur=0;
const L={
 en:{photos:'Photos from this day',km:'km',place:'Place',note:'Good to know',lunch:'Lunch',water:'Water',surface:'Underfoot',unwalked:'Not yet walked',cautions:'Take care',lodging:'Where to sleep',walk:'Fly this day in 3D',map:'map only',unv:'to be checked',
     st:{stayed:'first team stayed',recommended:'recommended',unverified:'unverified',alternative:'alternative',local:'confirmed by locals'},prev:'Previous day',next:'Next day',close:'Close',alt:n=>`Map and elevation profile of day ${n}`,zoom:'Tap the map to open it full size.'},
 ko:{photos:'이 날의 사진',km:'km',place:'지점',note:'알아둘 것',lunch:'점심',water:'물',surface:'길 바닥',unwalked:'안 걸어본 구간',cautions:'주의',lodging:'숙소',walk:'이 날을 3D로 날아보기',map:'지도 정보',unv:'미확인',
     st:{stayed:'탐사대 숙박',recommended:'추천',unverified:'미확인',alternative:'대안',local:'현지 확인'},prev:'전날',next:'다음 날',close:'닫기',alt:n=>`${n}일차 지도와 고도`,zoom:'지도를 누르면 크게 볼 수 있어요.'}
};
function render(){
  const d=DATA[cur-1],l=lang(),t=L[l],i=l==='ko'?0:1,n=d.day;
  const card=document.querySelectorAll('#cards .day')[n-1],title=card&&card.querySelector(`h3 [lang=${l}]`);
  const shots=PHOTOS.filter(p=>p.day===n).sort((a,b)=>a.g-b.g).map(p=>`<li><a href="${esc(p.src.replace('-800.','-1600.'))}" target="_blank" rel="noopener"><img src="${esc(p.src)}" width="${+p.w}" height="${+p.h}" alt="${esc(p[l])}" loading="lazy"></a><span>${esc(p[l])}</span></li>`).join('');
  const tag=c=>c==='map'?` <small class="dd-q">${t.map}</small>`:c==='unverified'?` <small class="dd-q">${t.unv}</small>`:'';
  const rows=d.wp.map(w=>`<tr><td class="k">${w[0].toFixed(1)}</td><td><b>${esc(w[2+i])}</b>${tag(w[6])}</td><td>${esc(w[4+i])}</td></tr>`).join('');
  const item=(h,v)=>v?`<div><h4>${h}</h4><p>${esc(v)}</p></div>`:'';
  dlg.querySelector('.dd-body').innerHTML=`
   <p class="dd-day">${l==='ko'?n+'일차':'Day '+n}</p><h3 id="dd-h">${title?esc(title.textContent):''}</h3>
   <a href="img/stage/day${String(n).padStart(2,'0')}_${l}.webp" target="_blank" rel="noopener"><img src="img/stage/day${String(n).padStart(2,'0')}_${l}.webp" alt="${esc(t.alt(n))}" loading="lazy"></a><p class="dd-zoom">${t.zoom}</p>
   ${shots?`<ul class="dd-ph" tabindex="0" aria-label="${t.photos}">${shots}</ul>`:''}
   <div class="dd-grid">${item(t.lunch,d.lunch[i])}${item(t.water,d.water[i])}${item(t.surface,d.surface[i])}${item(t.unwalked,d.unwalked[i])}</div>
   <div class="dd-tw"><table><thead><tr><th>${t.km}</th><th>${t.place}</th><th>${t.note}</th></tr></thead><tbody>${rows}</tbody></table></div>
   ${d.cautions.length?`<h4>${t.cautions}</h4><ul>${d.cautions.map(c=>`<li>${esc(c[i])}</li>`).join('')}</ul>`:''}
   ${d.lodging.length?`<h4>${t.lodging}</h4><ul>${d.lodging.map(x=>`<li><b>${esc(x[0])}</b>${x[1]?` · <a href="tel:+977${esc(x[1].split('/')[0].replace(/^\s*\+?977-?/,'').replace(/\D/g,''))}">${esc(x[1])}</a>`:''} · ${esc(t.st[x[2]]||x[2])}${x[3+i]?`<br><span>${esc(x[3+i])}</span>`:''}</li>`).join('')}</ul>`:''}
   <p><a class="dd-walk" href="#fly" data-d="${n}">▶ ${t.walk}</a></p>`;
  dlg.querySelector('.dd-prev').disabled=n===1;dlg.querySelector('.dd-next').disabled=n===18;
  dlg.querySelector('.dd-prev').textContent='← '+t.prev;dlg.querySelector('.dd-next').textContent=t.next+' →';
  dlg.querySelector('.dd-x').setAttribute('aria-label',t.close);
  dlg.querySelector('.dd-walk').onclick=e=>{e.preventDefault();dlg.close();window.flyPickDay&&window.flyPickDay(n);document.getElementById('fly').scrollIntoView({behavior:'smooth'})};
  dlg.querySelector('.dd-body').scrollTop=0;
}
async function open(n){
  if(!DATA)[DATA,PHOTOS]=await Promise.all([fetch('walk/days.json').then(r=>r.json()),fetch('fly/photos.json').then(r=>r.ok?r.json():[]).catch(()=>[])]);
  cur=n;render();if(!dlg.open)dlg.showModal();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-dd]');if(b){e.preventDefault();open(+b.dataset.dd)}});
dlg.querySelector('.dd-x').onclick=()=>dlg.close();
dlg.querySelector('.dd-prev').onclick=()=>{if(cur>1){cur--;render()}};
dlg.querySelector('.dd-next').onclick=()=>{if(cur<18){cur++;render()}};
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
new MutationObserver(()=>{if(dlg.open)render()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
})();
