import {recentSportEvents,SPORT_EVENTS,EVENT_DURATION,sportEventType,sportEventForRoute,eventBuildReason,geometry,MONUMENTS,N,DEFAULT_MAP_SIZE,EXPEDITION_CAPACITY,EXPEDITION_COST,TYPES,ROUTES,createWorld,flow,snowy,routePath,routeStats,canBuild,ROAD,roadPath,roadNetwork,parkingUsed,PARK_CAPACITY,roadToParking,SHUTTLE_CAPACITY,SHUTTLE_FEE,SHUTTLE_COST,SHUTTLE_LABELS,LIFT,LIFT_CAPACITY,LIFT_FEE,liftPath,liftCost,liftRiders,liftQueue,routeUnits,lakeShore,rentalType,rentalProducts,rentalPrice,MIN_RENT_PRICE,MAX_RENT_PRICE,usesShuttle,usesLift,rentalServesRoute,tripOptions,ACCESS,liftRoutes} from './world.js';
import {Renderer,terrainPalette} from './render.js';
import {defaultQuality,readQuality,storeQuality,isQuality} from './graphics.js';
import {careerHtml,careerReady,RANKS} from './career.js';
import {statisticsHtml} from './statistics.js';
import {priceDraft,stepRentalPrice,priceSteppersHtml,RATE_NAMES} from './pricing.js';
import {GameAudio,soundMix,DEFAULT_VOLUME} from './audio.js';
import {managementHtml,INCIDENTS} from './management.js';
import {loanRemaining} from './bank.js';
const $=id=>document.getElementById(id);
let renderer,graphicQuality=defaultQuality();
try{graphicQuality=readQuality(window.localStorage,graphicQuality);}catch{}
try{renderer=new Renderer($('map'),{quality:graphicQuality})}catch(e){$('menuError').textContent='Pro zobrazení hry je nutné aktivní WebGL: '+e.message;throw e}
let state=createWorld(undefined,{size:DEFAULT_MAP_SIZE}),session=null,tab='build',mode={kind:'inspect'},start=null,radius=1,busy=false,polling=false,selected=null,noticeTimer,tabStamp='',careerStamp='',careerSection='contracts',managementSection='operations';
renderer.setState(state);
// This setting is local to the device and does not change the room, map,
// camera, or tourist simulation. The same menu is available during play.
$('graphicsQuality').value=graphicQuality;
$('graphicsQuality').addEventListener('change',()=>{
 const next=$('graphicsQuality').value;
 if(!isQuality(next)){$('graphicsQuality').value=graphicQuality;return;}
 renderer.setQuality(next);graphicQuality=next;
 try{storeQuality(window.localStorage,graphicQuality);}catch{}
});
const fmt=x=>Math.round(x).toLocaleString('cs-CZ');
const money=x=>fmt(x)+' Kč';
const coords=i=>geometry(state).coords(i),dist=(a,b)=>geometry(state).dist(a,b);
const me=()=>state.players.find(p=>p.id===session?.you);
let preferences={};
try{preferences=JSON.parse(localStorage.getItem('pohoda-audio'))||{}}catch{}
const sound=new GameAudio({enabled:preferences.enabled!==false,volume:preferences.volume});
function refreshSoundControl(){
 const on=sound.available&&sound.enabled&&sound.volume>0,button=$('soundToggle');
 button.disabled=!sound.available;button.textContent=on?'🔊':'🔇';
 button.setAttribute('aria-pressed',String(on));
 button.title=sound.available?(on?'Vypnout zvuk':'Zapnout zvuk'):'Zvuk v tomto prohlížeči není dostupný';
 button.setAttribute('aria-label',button.title);
 $('soundVolume').disabled=!sound.available;
 $('soundVolume').value=Math.round(sound.volume*100);
 $('soundPercent').textContent=Math.round(sound.volume*100)+' %';
}
function saveSound(){
 try{localStorage.setItem('pohoda-audio',JSON.stringify({enabled:sound.enabled,volume:sound.volume}));}catch{}
 refreshSoundControl();
}
function unlockSound(){const available=sound.available;sound.unlock();if(available!==sound.available)refreshSoundControl();}
function updateAudio(){
 const active=Boolean(session&&$('menu').hidden&&!document.hidden);
 sound.setActive(active);if(active&&sound.audible())sound.update(soundMix(state,renderer.water,renderer.camera().target,renderer.followId===null?renderer.zoom:3));
}
$('soundToggle').onclick=()=>{
 const on=sound.enabled&&sound.volume>0;
 if(on)sound.setEnabled(false);
 else{if(sound.volume===0)sound.setVolume(DEFAULT_VOLUME);sound.setEnabled(true);unlockSound();}
 saveSound();updateAudio();
};
$('soundVolume').addEventListener('input',()=>{
 sound.setVolume(Number($('soundVolume').value)/100);sound.setEnabled(sound.volume>0);
 unlockSound();saveSound();updateAudio();
});
document.addEventListener('pointerdown',unlockSound,{passive:true});
document.addEventListener('keydown',unlockSound);
document.addEventListener('visibilitychange',updateAudio);
setInterval(updateAudio,220);
refreshSoundControl();

const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url,data){const res=await fetch(url,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});const j=await res.json();if(!res.ok)throw Error(j.error||'Server není dostupný.');return j}
function message(text,bad=false){$('notice').className='notice show'+(bad?' bad':'');$('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').className='notice',3200)}
function accept(j,newRoom=false){
 if(!newRoom&&session&&(session.code!==j.code||session.you!==j.you))return;
 if(!newRoom&&(j.state.version<state.version||j.state.tick<state.tick))return;
 const previousRevenue=me()?.total,previousIncident=me()?.management?.incident?.id;
 const next=j.state,changed=newRoom||next.version!==state.version,ticked=next.tick!==state.tick;
 session={code:j.code,you:j.you,token:j.token};
 if(changed){state={...next};if(newRoom){careerSection='contracts';managementSection='operations';exitFPS();renderer.state=null;renderer.hover=null;selected=null;lastPreview={};}}
 else if(ticked){
  // Keep the static world object so flow and trip-planning caches survive ticks.
  // Motion history retains the old arrays instead of changing them in place.
  for(const k of ['tick','day','tourists','shuttles','players','nextId','events','eventCooldowns','reviews'])state[k]=next[k];
 }
 if(changed||ticked){renderer.setState(state);update();if(!newRoom&&Number.isFinite(previousRevenue)&&me()?.total>previousRevenue)sound.effect('income');const incident=me()?.management?.incident;if(!newRoom&&incident&&incident.id!==previousIncident)message('Nový incident: '+INCIDENTS[incident.type].name+' · otevři Řízení.',true);else if(!newRoom&&previousIncident&&!incident&&me()?.management?.history?.[0]?.status==='resolved')message('Incident vyřešen.');}
 else $('connection').textContent='Online · aktivní svět';
 if(newRoom)try{sessionStorage.setItem('pohoda-session',JSON.stringify(session))}catch{}
}
function update(){
 const p=me();if(!p)return;
 $('cash').title='Otevřít banku';$('cash').textContent=money(p.cash);$('income').textContent=(p.lastIncome>=0?'+':'')+fmt(p.lastIncome);$('income').style.color=p.lastIncome<0?'#ffc49f':'#a6e2ae';$('visitors').textContent=fmt(p.visitors);$('day').textContent=state.day;
 $('companyName').textContent=p.name;$('companyName').previousElementSibling.style.background=p.color;$('roomCode').textContent=session.code;$('playerCount').textContent=state.players.length+'/6';
 const net=q=>q.cash-loanRemaining(q.bank?.loan);
 $('players').innerHTML=[...state.players].sort((a,b)=>net(b)-net(a)).map(q=>'<div class="rank-line"><i class="rank-color" style="background:'+q.color+'"></i><span class="rank-name">'+escape(q.name)+(q.id===p.id?' (ty)':'')+'</span><strong title="Hotovost '+money(q.cash)+' · dluh '+money(loanRemaining(q.bank?.loan))+'">'+fmt(net(q))+'</strong></div>').join('');
 $('connection').textContent='Online · aktivní svět';
 const careerButton=$('tabs').querySelector('[data-tab="career"]'),ready=careerReady(p);
 careerButton.classList.toggle('career-ready',ready);
 careerButton.title=ready?'Kariéra · odměna k vyzvednutí':'Kariéra';
 const managementButton=$('tabs').querySelector('[data-tab="management"]'),incident=p.management?.incident;
 managementButton.classList.toggle('incident-ready',Boolean(incident&&incident.status==='open'));managementButton.title=incident?'Management · '+INCIDENTS[incident.type].name:'Management';
 const nextCareerStamp=JSON.stringify([state.version,p.stats?.reviews,p.sportEventCompleted,p.career,careerSection==='ranking'?state.players.map(q=>[q.career?.rank,q.career?.contractsDone,q.career?.positive]):null]);
 const careerChanged=careerStamp!==nextCareerStamp;careerStamp=nextCareerStamp;
 const stamp=(p.stats?.visits??0)+':'+state.buildings.filter(b=>b.owner===p.id&&MONUMENTS[b.type]).map(b=>b.id).join(',');
 if(tab==='overview'||tab==='events'||tab==='management'||(tab==='career'&&careerChanged)||(tab==='build'&&tabStamp!==stamp)){tabStamp=stamp;drawTools();}
 if(selected!==null&&mode.kind==='inspect')detail(selected);
 updateFPS();
}
let mapSeed=null;
const rollSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
function previewMap(){
 const size=Number($('mapSize').value),generated=$('mapMode').value==='generated';
 if(generated&&mapSeed===null)mapSeed=rollSeed();
 const seed=generated?mapSeed:null,s=createWorld(1,{size,mapSeed:seed}),water=flow(s),g=geometry(s);
 const canvas=$('mapPreview'),ctx=canvas.getContext('2d'),scale=canvas.width/size,lakeCells=new Set(water.lakes.filter(l=>l.cells.length>=9).flatMap(l=>l.cells));
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const i=g.idx(x,z),h=s.heights[i];
  const north=s.heights[g.idx(x,Math.max(0,z-1))],west=s.heights[g.idx(Math.max(0,x-1),z)];
  const slope=Math.hypot(h-north,h-west),shade=Math.max(.76,Math.min(1.14,1+(h-north+h-west)*.13));
  const color=terrainPalette(h,x-g.mid,z-g.mid,slope,s.snowline).map(v=>Math.round(Math.max(0,Math.min(1,v*shade))*255));
  ctx.fillStyle=z===g.GATE_Z?'#4a5355':water.wet.has(i)?(lakeCells.has(i)?'#3f9eaa':'#54c0b9'):'rgb('+color.join(',')+')';
  ctx.fillRect(Math.floor(x*scale),Math.floor(z*scale),Math.ceil((x+1)*scale)-Math.floor(x*scale),Math.ceil((z+1)*scale)-Math.floor(z*scale));
 }
 $('mapSeedLabel').textContent=generated?'Mapa č. '+mapSeed:'Původní krajina';
}
$('mapSize').onchange=previewMap;
$('mapMode').onchange=previewMap;
$('generateMap').onclick=()=>{$('mapMode').value='generated';mapSeed=rollSeed();previewMap();};
previewMap();
async function connect(kind){
 if(busy)return;busy=true;$('create').disabled=$('join').disabled=true;$('menuError').textContent='';
 try{const name=$('name').value;const j=await api('/api/'+kind,{name,code:$('joinCode').value,...(kind==='create'?{size:Number($('mapSize').value),mapSeed:$('mapMode').value==='generated'?mapSeed:null}:{})});accept(j,true);start=null;renderer.start=null;renderer.preview=[];renderer.reset();setMode({kind:'inspect'});$('menu').hidden=true;$('resume').hidden=false;updateAudio();message('Vítej v údolí! Připoj hlavní silnici k parkovišti a zázemí.');}
 catch(e){$('menuError').textContent=e.message}
 finally{busy=false;$('create').disabled=$('join').disabled=false;}
}
$('create').onclick=()=>connect('create');$('join').onclick=()=>connect('join');$('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter')connect('join')});
$('leave').onclick=()=>{$('menu').hidden=false;$('resume').hidden=!session;updateAudio();};
$('resume').onclick=()=>{$('menu').hidden=true;updateAudio();};
$('copyRoom').onclick=async()=>{if(!session)return;try{await navigator.clipboard.writeText(session.code);message('Kód místnosti zkopírován.')}catch{message('Kód pro spoluhráče: '+session.code)}};
async function poll(){if(!session||polling||busy)return;polling=true;try{accept(await api('/api/state?'+new URLSearchParams(session)))}catch{$('connection').textContent='Spojení přerušeno · zkouším znovu'}finally{polling=false}}
setInterval(poll,280);
try{const saved=JSON.parse(sessionStorage.getItem('pohoda-session'));if(saved){api('/api/state?'+new URLSearchParams(saved)).then(j=>{if(session||busy)return;accept(j,true);$('menu').hidden=true;$('resume').hidden=false;setMode({kind:'inspect'})}).catch(()=>sessionStorage.removeItem('pohoda-session'));}}catch{}
async function action(a){
 if(!session||busy)return false;busy=true;
 try{const j=await api('/api/action',{...session,...a});accept(j);sound.effect(a.kind);return true;}
 catch(e){message(e.message,true);return false;}
 finally{busy=false;}
}
const terrains={raise:{name:'Zvednout terén',icon:'↟',desc:'Vytvoř kopce, hráze a horské svahy.',cost:25,color:'#aad59c'},lower:{name:'Snížit terén',icon:'↡',desc:'Vyhlub údolí a koryto řeky.',cost:25,color:'#c0d0a6'},spring:{name:'Nový pramen',icon:'≈',desc:'Voda poteče po největším spádu.',cost:260,color:'#6cd9e5'}};
function toolButton(k,d,kind,unit='',disabled=false){
 const active=mode.kind===kind&&(mode.type===k||kind===k),label=formatCost(d,kind);
 return '<button '+(disabled?'disabled ':'')+'class="tool '+(active?'active':'')+'" data-kind="'+kind+'" data-type="'+k+'"><span class="toolicon" style="color:'+d.color+'">'+(d.icon||({boat:'≈',bike:'◉',ski:'❄'}[k]))+'</span><span class="tooltext"><b>'+d.name+'</b><small>'+d.desc+'</small></span><span class="cost">'+label+unit+'</span></button>';
}
function formatCost(d,kind){if(kind==='lift')return '350+'+LIFT.cost;return fmt(['raise','lower'].includes(kind)?(radius===2?55:25):d.cost)}
const decimal=x=>x.toLocaleString('cs-CZ',{minimumFractionDigits:1,maximumFractionDigits:1});
function ratingHtml(st,limit=1){
 const q=st.reviews,d=st.demand,n=q.average===null?0:Math.round(q.average),pct=Math.round(d.share*100);
 const stars='<span class="rating-stars" aria-hidden="true">'+'★'.repeat(n)+'<span>'+'☆'.repeat(5-n)+'</span></span>';
 const score=q.average===null?'<small>Zatím bez recenzí</small>':'<b class="rating-score">'+decimal(q.average)+'/5</b> <small>('+fmt(q.count)+' hodn.)</small>';
 const recent=q.recent.slice(0,limit).map(r=>'<div class="review-comment"><span>'+r.stars+'/5</span> '+escape(r.reason)+'</div>').join('');
 return '<div class="attraction-rating"><div class="rating-line">'+stars+score+'</div>'+
 (q.count>24?'<small class="review-window">Průměr z posledních 24 hodnocení</small>':'')+
 (st.monumentBonus?'<small class="monument-boost">Monumenty: +'+Math.round(st.monumentBonus*100)+' % zájmu</small>':'')+'<div class="demand-label" title="Podíl mezi zájemci o stejný sport, včetně těch, kteří nikam nejedou. Bez ohledu na volná místa."><span>Zájem: <b>'+d.label+'</b></span><b>'+pct+' %</b></div><div class="demand-track" aria-hidden="true"><i style="width:'+pct+'%;background:'+(pct<16?'#dca47b':pct<34?'#e4c078':'#a8d7a4')+'"></i></div>'+recent+'</div>';
}
const rateNames=RATE_NAMES;
function priceLines(b){
 return rentalProducts(b.type).map(type=>rateNames[type]+': '+money(rentalPrice(state,type,b.id))).join(' · ');
}
function priceButton(b){return b.owner===session?.you?'<button class="price-edit" data-price-id="'+b.id+'">Upravit ceny</button>':'';}
function rentalPricingHtml(b){return rentalProducts(b.type).length?'<div class="rental-price"><small>Cena / osoba</small><b>'+priceLines(b)+'</b>'+priceButton(b)+'</div>':'';}
function priceRangeLabel(p){return (p.min===p.max?fmt(p.min):fmt(p.min)+'–'+fmt(p.max))+' Kč/os.';}
function ziplineAccessHtml(st){
 const mode=st.liftMode&&st.directMode?'Příjezd autem nebo lanovkou':st.liftMode?'Výjezd lanovkou z parkoviště dole':'Příjezd autem k hornímu startu';
 return mode+'<br>Celkem '+priceRangeLabel(st.totalPrice)+' včetně svozu'+(st.liftMode?(st.directMode?' a případné lanovky':' a lanovky'):'');
}
function routeTravelHtml(r,st){
 if(r.type==='zipline')return ziplineAccessHtml(st)+'<br>Čeká na startu: '+st.ziplineWaiting+' · na svoz '+st.waiting+' · v minibusu '+st.onboard+(st.liftMode?'<br>Lanovka: čeká '+st.liftWaiting+' · jede '+st.liftRiding:'');
 return priceRangeLabel(st.price)+(usesShuttle(r.type)?' + svoz '+SHUTTLE_FEE+' Kč<br>Čeká '+st.waiting+' · v minibusu '+st.onboard:usesLift(r.type)?' + lanovka '+LIFT_FEE+' Kč<br>Čeká '+st.liftWaiting+' · jede '+st.liftRiding:r.type==='expedition'?'<br>Čeká '+st.expeditionWaiting+' · na výpravě '+st.expeditionRiding:'');
}
let editingRental=null;
function openPriceEditor(id){
 const b=state.buildings.find(b=>b.id===id&&b.owner===session?.you);
 if(!b||!rentalProducts(b.type).length)return;
 editingRental={id:b.id,i:b.i,prices:priceDraft(state,b)};
 $('priceName').textContent=TYPES[b.type].name+' · '+coords(b.i).map(x=>x+1).join(' / ');
 $('priceInputs').innerHTML=priceSteppersHtml(editingRental.prices);
 $('priceError').textContent='';
 if(!$('priceDialog').open)$('priceDialog').showModal();
}
function refreshPriceSteppers(){
 if(!editingRental)return;
 const locked=$('priceSave').disabled,prices=editingRental.prices;
 for(const out of $('priceInputs').querySelectorAll('[data-price-value]'))out.textContent=money(prices[out.dataset.priceValue]);
 for(const button of $('priceInputs').querySelectorAll('[data-direction]')){
  const price=prices[button.dataset.rate],change=Number(button.dataset.direction);
  button.disabled=locked||(change<0?price<=MIN_RENT_PRICE:price>=MAX_RENT_PRICE);
 }
}
$('priceInputs').addEventListener('click',e=>{
 const button=e.target.closest('button[data-direction]');
 if(!button||button.disabled||!editingRental||$('priceSave').disabled)return;
 const rate=button.dataset.rate;
 if(!Object.hasOwn(editingRental.prices,rate))return;
 editingRental.prices[rate]=stepRentalPrice(editingRental.prices[rate],Number(button.dataset.direction));
 refreshPriceSteppers();
});
for(const panel of [$('tools'),$('detail')])panel.addEventListener('click',e=>{
 const button=e.target.closest('[data-price-id]');if(button)openPriceEditor(Number(button.dataset.priceId));
});
$('priceCancel').onclick=()=>$('priceDialog').close();
$('priceDialog').addEventListener('cancel',e=>{if($('priceSave').disabled)e.preventDefault();});
$('priceForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!editingRental||$('priceSave').disabled)return;
 const prices={...editingRental.prices};
 if(Object.values(prices).some(p=>!Number.isInteger(p)||p<MIN_RENT_PRICE||p>MAX_RENT_PRICE)){ $('priceError').textContent='Cena musí být od '+MIN_RENT_PRICE+' do '+MAX_RENT_PRICE+' Kč.';return; }
 $('priceError').textContent='';$('priceSave').disabled=$('priceCancel').disabled=true;refreshPriceSteppers();
 try{
  if(await action({kind:'price',i:editingRental.i,buildingId:editingRental.id,prices})){$('priceDialog').close();message('Ceník uložen.');}
  else $('priceError').textContent='Ceník se nepodařilo uložit. Zkus to znovu.';
 }finally{$('priceSave').disabled=$('priceCancel').disabled=false;refreshPriceSteppers();}
});
function eventCard(e,other=false){
 const spec=SPORT_EVENTS[e.type],r=state.routes.find(r=>r.id===e.route);
 const labels={active:'Probíhá',closing:'Dobíhají účastníci',finished:'Dokončeno',cancelled:'Zrušeno'};
 const remain=Math.max(0,Math.ceil((e.endTick-state.tick)*.5)),progress=Math.max(0,Math.min(100,(state.tick-e.startTick)/EVENT_DURATION*100));
 const results=spec.race&&e.results.length?'<div class="event-race-result"><b>Nejlepší časy</b><br>'+e.results.map((q,i)=>(i+1)+'. #'+q.bib+' · '+q.seconds.toLocaleString('cs-CZ',{maximumFractionDigits:2})+' s').join('<br>')+'</div>':'';
 return '<article class="event-card"><header><b style="color:'+spec.color+'">'+spec.icon+' '+spec.name+'</b><small>'+labels[e.status]+'</small></header>'+
 '<small>'+(other?escape(state.players.find(p=>p.id===e.owner)?.name||'')+' · ':'')+(r?ROUTES[r.type].name+' · '+coords(r.path[0]).map(x=>x+1).join(' / '):'Odstraněná trasa')+'</small>'+
 (e.status==='active'?'<div class="event-track"><i style="width:'+progress+'%;background:'+spec.color+'"></i></div><small>Registrace zbývá '+remain+' s</small>':'')+
 '<div class="event-meta"><span>Přihlášeno <b>'+e.booked+'</b></span><span>Startovné <b>'+e.paid+'</b></span><span>Dokončilo <b>'+e.completed+'</b></span><span>Tržby <b>'+money(e.revenue)+'</b></span></div>'+
 (!other?'<small>Bilance startovného: '+money(e.revenue-e.cost)+' · organizace '+money(e.cost)+'</small>':'')+
 (e.reviews?'<small>Hodnocení: ★ '+decimal(e.stars/e.reviews)+' / 5 ('+e.reviews+')</small>':'')+results+'</article>';
}
function eventPanel(){
 const p=me(),all=state.events||[],own=all.filter(e=>e.owner===p?.id),running=own.filter(e=>['active','closing'].includes(e.status));
 const routes=state.routes.filter(r=>r.owner===p?.id&&sportEventType(r.type));
 let html='<div class="panel-title">Sportovní akce</div><div class="guide">Akce přiláká více zájemců po dobu čtyř herních dnů. Účastníci platí startovné navíc, využívají stávající půjčovnu, parkoviště a dopravu.</div>';
 if(running.length)html+='<div class="panel-title">Probíhající akce</div>'+running.map(e=>eventCard(e)).join('');
 html+='<div class="panel-title">Uspořádat akci</div>';
 if(!routes.length)html+='<div class="guide">Postav cyklookruh, vodáckou trasu, projížďku po jezeře sjezdovku nebo downhill.</div>';
 for(const r of routes){
  const spec=SPORT_EVENTS[sportEventType(r.type)],why=eventBuildReason(state,r,p?.id);
  html+='<article class="event-card"><header><b style="color:'+spec.color+'">'+spec.icon+' '+spec.name+'</b></header><small>'+ROUTES[r.type].name+' · '+coords(r.path[0]).map(x=>x+1).join(' / ')+' · '+routeUnits(r.type,r.path)+' p</small><div class="event-meta"><span>Organizace <b>'+money(spec.cost)+'</b></span><span>Startovné <b>'+money(spec.fee)+'</b></span></div><small>Zvýšený zájem ×'+decimal(spec.boost)+(spec.race?' · časovka':' · festival')+'</small><button data-event-route="'+r.id+'" '+(why?'disabled':'')+'>Uspořádat akci</button>'+(why?'<small>'+escape(why)+'</small>':'')+'</article>';
 }
 const other=all.filter(e=>e.owner!==p?.id&&['active','closing'].includes(e.status));
 if(other.length)html+='<div class="panel-title">Akce spoluhráčů</div>'+other.map(e=>eventCard(e,true)).join('');
 const done=recentSportEvents(state,p?.id);
 if(done.length)html+='<div class="panel-title">Poslední akce</div>'+done.map(e=>eventCard(e)).join('');
 return html;
}
function drawTools(){
 const panel=$('tools'),scroll=panel.scrollTop;let html='';
 if(tab==='build'){html='<div class="panel-title">Služby pro turisty</div>'+Object.entries(TYPES).filter(([k])=>!['depot','pickup'].includes(k)&&!MONUMENTS[k]).map(([k,d])=>toolButton(k,d,'build')).join('')+'<div class="guide"><b>Tip:</b> Půjčovnu lodí dej k řece nebo k nástupu na jezero. Půjčovnu kol k začátku okruhu nebo dolní stanici downhill lanovky. Zázemí zipline dej nahoru k parkovišti, nebo dolů k lanovce. Půjčovnu lyží a parkoviště k dolní stanici lanovky. Expediční základnu postav u nástupu a parkoviště. Vše připoj k hlavní silnici.</div>';
 const p=me(),visits=p?.stats?.visits??0;
 html+='<div class="panel-title">Monumenty · '+fmt(visits)+' návštěv</div>'+Object.entries(MONUMENTS).map(([k,m])=>{
 const built=state.buildings.some(b=>b.type===k&&b.owner===p?.id),locked=visits<m.unlock;
 const desc=built?'Postaveno · '+m.desc:locked?'🔒 '+fmt(visits)+' / '+m.unlock+' návštěv · '+m.desc:m.desc;
 return toolButton(k,{...m,desc},'build','',built||locked);
 }).join('')+'<div class="guide">Každý monument můžeš postavit jednou. Zvyšuje zájem o vlastní blízké trasy, dohromady až o 50 %.</div>';
 }
 if(tab==='route'){html='<div class="panel-title">Doprava</div>'+toolButton('road',ROAD,'road','/p')+toolButton('depot',TYPES.depot,'build')+toolButton('pickup',TYPES.pickup,'build')+toolButton('lift',LIFT,'lift','/p')+'<div class="guide"><b>Svoz:</b> Depo umísti k půjčovně a parkovišti (zipline nahoře nebo pod lanovkou); zastávku k cíli trasy. Spoj je silnicí. Jeden minibus může svážet obojí. '+SHUTTLE_CAPACITY+' míst, '+SHUTTLE_FEE+' Kč za cestujícího.</div><div class="panel-title">Sportovní trasy a expedice · cena za pole</div>'+Object.entries(ROUTES).map(([k,d])=>toolButton(k,d,'route','/p')).join('')+'<div class="guide">Silnice: klikni na hlavní silnici a potom k plánované půjčovně. Vodáckou trasu, sjezdovku, zipline i downhill postav shora dolů. Zipline potřebuje volný průlet nad terénem; výjezd lanovkou je volitelný, svoz míří k parkovišti. Downhill potřebuje půjčovnu kol a lanovku u cíle. Lanovku postav opačně, zdola nahoru. Jedna lanovka obslouží všechny vlastní sjezdovky a downhill trasy se začátkem i koncem do '+decimal(ACCESS.liftRoute)+' pole od příslušné stanice. Kapacita je společná. Cyklostezka: vyber start a vzdálený bod okruhu. Jezero: vyber nástup u břehu a vzdálený bod na jezeře; bez svozu. Expedice: vyber nástup a cíl (4–32 polí od sebe). Průvodce se skupinou se vrátí stejnou cestou.</div>';}
 if(tab==='terrain'){html='<div class="panel-title">God mode · společný terén</div>'+Object.entries(terrains).map(([k,d])=>toolButton(k,d,k)).join('')+'<div class="brush"><span>Velikost štětce</span><div><button data-radius="1" class="'+(radius===1?'active':'')+'">Malý</button> <button data-radius="2" class="'+(radius===2?'active':'')+'">Velký</button></div></div><div class="guide">Silnice se při zvedání a snižování přizpůsobí terénu. Budovy a stanice lanovky jsou chráněné. Přesměrování vody může vyřadit sportovní trasu; terén je společný pro všechny.</div>';}
 if(tab==='events')html=eventPanel();
 if(tab==='career'&&me())html=careerHtml(state,me(),careerSection);
 if(tab==='management'&&me())html=managementHtml(state,me(),managementSection,type=>ROUTES[type]?.name||'Trasa',coords,r=>routeStats(state,r),SHUTTLE_LABELS);
 if(tab==='overview'){
  const p=me(),b=state.buildings.filter(b=>b.owner===p?.id),rs=state.routes.filter(r=>r.owner===p?.id);
  html='<div class="panel-title">Tvoje podnikání · '+RANKS[p?.career?.rank||0].name+'</div>'+statisticsHtml(p,state.day)+'<div class="business-meta"><span>Budovy <b>'+b.length+'</b> · Trasy <b>'+rs.length+'</b></span><span>Bilance / 4 s <b>'+fmt(p?.lastIncome||0)+' Kč</b></span></div>';
  const lots=b.filter(x=>x.type==='parking'),used=lots.reduce((a,l)=>a+parkingUsed(state,l.id),0);
  html+='<div class="guide"><b>Parkování:</b> '+used+' / '+(lots.length*PARK_CAPACITY)+' rezervovaných míst · '+lots.filter(l=>roadToParking(state,l)).length+'/'+lots.length+' připojeno</div>';
  const rentals=b.filter(x=>rentalProducts(x.type).length);
  if(rentals.length)html+='<div class="panel-title rental-title">Ceníky služeb</div>'+rentals.map(x=>'<div class="route-info rental-row"><b>'+TYPES[x.type].name+'</b> <small>'+coords(x.i).map(v=>v+1).join(' / ')+'</small>'+rentalPricingHtml(x)+'</div>').join('');
  const buses=(state.shuttles||[]).filter(bus=>bus.owner===p?.id),queue=state.tourists.filter(t=>t.owner===p?.id&&t.phase==='waiting').length,onboard=buses.reduce((a,b)=>a+b.passengers.length,0);
  if(buses.length||rs.some(r=>usesShuttle(r.type))){html+='<div class="guide"><b>Společný svoz:</b> '+buses.length+' × minibus · čeká '+queue+' · ve voze '+onboard+'<br>Odvezeno: '+fmt(p?.shuttlePassengers||0)+' · tržby svozu: '+money(p?.shuttleRevenue||0)+'<br>Náklady na jízdy: '+money(p?.shuttleCost||0)+'</div>';
   html+=buses.map(bus=>'<div class="route-info"><b style="color:#f9ba63">Minibus'+(bus.withTrailer!==false?' s přívěsem':'')+'</b><br><span class="status">'+SHUTTLE_LABELS[bus.phase]+'</span><br><small>'+bus.passengers.length+'/'+SHUTTLE_CAPACITY+' osob · '+bus.trips+' jízd</small></div>').join('');
  }
  const lifts=state.lifts.filter(l=>l.owner===p?.id);
  if(lifts.length||rs.some(r=>usesLift(r.type))){html+='<div class="guide"><b>Lanovky:</b> '+lifts.length+' · vyvezeno '+fmt(p?.liftPassengers||0)+' · tržby '+money(p?.liftRevenue||0)+'</div>';
   html+=lifts.map(l=>'<div class="route-info"><b style="color:#f9e3b4">Lanovka</b><br><small>Obsluhované trasy: '+liftRoutes(state,l.id).length+'</small><br><span class="status">'+liftRiders(state,l.id)+'/'+LIFT_CAPACITY+' na lanovce · '+liftQueue(state,l.id)+' čeká</span><br><small>'+LIFT_FEE+' Kč / osoba</small></div>').join('');
  }
  const camps=b.filter(x=>x.type==='expedition');
  if(camps.length||rs.some(r=>r.type==='expedition')){
   const guides=new Set(state.tourists.filter(t=>t.owner===p?.id&&t.type==='expedition'&&t.phase==='activity').map(t=>t.groupId));
   html+='<div class="guide"><b>Vedené expedice:</b> '+camps.length+' základen · '+guides.size+' průvodců v terénu<br>Výpravy: '+fmt(p?.expeditionTrips||0)+' · účastníci: '+fmt(p?.expeditionPassengers||0)+'<br>Tržby: '+money(p?.expeditionRevenue||0)+' · průvodce '+money(EXPEDITION_COST)+' / výprava</div>';
  }
  if(p?.sportEvents)html+='<div class="guide"><b>Sportovní akce:</b> '+fmt(p.sportEvents)+' · účastníci '+fmt(p.sportEventParticipants||0)+' · dokončili '+fmt(p.sportEventCompleted||0)+'<br>Startovné '+money(p.sportEventRevenue||0)+' · organizace '+money(p.sportEventCost||0)+'</div>';
  if(rs.length)html+='<div class="guide">Zájem kolísá podle cen, recenzí, kvality trasy, reklamy a konkurence. Procenta ukazují odhad podílu zájemců, ne obsazenost.</div>';
  if(!rs.length)html+='<div class="guide"><b>První úkol:</b> Propoj hlavní silnici s parkovištěm u půjčovny. Pro vodáky přidej svoz, pro lyžaře lanovku.</div>';
  html+=rs.map(r=>{let st=routeStats(state,r);return '<div class="route-info"><b style="color:'+ROUTES[r.type].color+'">'+ROUTES[r.type].name+'</b> · '+routeUnits(r.type,r.path)+' p<br><span class="status '+(st.active?'':'off')+'">'+(st.active?'● '+st.reason:'● Mimo provoz')+'</span>'+(sportEventForRoute(state,r)?'<br><b style="color:#f2c56e">🏆 '+SPORT_EVENTS[sportEventType(r.type)].name+'</b>':'')+'<br><small>'+(st.active?'Turisté: '+st.visitors+' · volných míst: '+st.free+' · '+routeTravelHtml(r,st):escape(st.reason))+'</small>'+ratingHtml(st)+'</div>'}).join('');
 }
 panel.innerHTML=html;panel.scrollTop=scroll;
 panel.querySelectorAll('[data-management-locate]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.managementLocate);if(Number.isInteger(i)&&i>=0&&i<state.heights.length){renderer.focus(i);renderer.hover=i;}});
 panel.querySelectorAll('[data-management-section]').forEach(b=>b.onclick=()=>{managementSection=b.dataset.managementSection;panel.scrollTop=0;drawTools();});
 panel.querySelectorAll('[data-management-action]').forEach(b=>b.onclick=async()=>{
  const d=b.dataset,kind=d.managementAction;let args={kind};
  if(kind==='managementPolicy')args={...args,policy:d.policy,level:Number(d.level)};
  if(kind==='managementDispatch')args={...args,depotId:Number(d.depot),mode:d.mode};
  if(kind==='managementRoute')args={...args,routeId:Number(d.route),paused:d.paused==='true'};
  if(kind==='managementResolve')args={...args,incidentId:Number(d.incident),option:d.option};
  if(kind==='bankBorrow'||kind==='bankRepay')args={...args,amount:d.amount==='all'?'all':Number(d.amount)};
  if(await action(args))message(kind==='managementResolve'?'Řešení incidentu zahájeno.':kind==='bankBorrow'?'Úvěr připsán na účet.':kind==='bankRepay'?'Splátka uhrazena.':'Nastavení uloženo.');
 });
 panel.querySelectorAll('[data-career-section]').forEach(b=>b.onclick=()=>{careerSection=b.dataset.careerSection;panel.scrollTop=0;drawTools();});
 panel.querySelectorAll('[data-career-action]').forEach(b=>b.onclick=async()=>{
  const kind=b.dataset.careerAction,value=b.dataset.careerValue,labels={careerPromote:'Nová kariérní úroveň!',contractAccept:'Zakázka přijata.',contractCancel:'Zakázka zrušena.',contractClaim:'Zakázka splněna! Připsána odměna a rozvojový bod.',careerUpgrade:'Kancelář vylepšena!'};
  if(await action({kind,offerId:value,upgrade:value}))message(labels[kind]);
 });
 panel.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>setMode({kind:b.dataset.kind,type:b.dataset.type}));panel.querySelectorAll('[data-event-route]').forEach(b=>b.onclick=async()=>{if(await action({kind:'sportEvent',routeId:Number(b.dataset.eventRoute)}))message('Sportovní akce zahájena!');});panel.querySelectorAll('[data-radius]').forEach(b=>b.onclick=()=>{radius=Number(b.dataset.radius);drawTools()});
}
$('cash').onclick=()=>{if(!me())return;if($('panelBody').hidden)$('collapse').click();tab='management';managementSection='bank';$('tabs').querySelectorAll('button').forEach(q=>q.classList.toggle('active',q.dataset.tab==='management'));setMode({kind:'inspect'});};
function hint(){
 const k=mode.kind,d=TYPES[mode.type]||ROUTES[mode.type]||(mode.kind==='road'?ROAD:mode.kind==='lift'?LIFT:null);
 $('hint').textContent=k==='inspect'?'Klikni na mapu pro detail místa.':k==='delete'?'Vyber vlastní budovu, silnici, lanovku nebo trasu k odstranění.':(k==='route'||k==='road'||k==='lift')?(start===null?d.name+(k==='lift'?': vyber dolní stanici.':mode.type==='bike'?': vyber start okruhu u půjčovny.':mode.type==='lake'?': vyber nástup na vodě u břehu.':mode.type==='expedition'?': vyber nástup u základny.':mode.type==='zipline'||mode.type==='downhill'?': vyber horní start.':': vyber začátek.'):(k==='lift'?'Vyber horní stanici. ESC zruší.':mode.type==='bike'?'Vyber vzdálený bod (4–23 polí od startu). Vytvoří se uzavřený okruh.':mode.type==='lake'?'Vyber vzdálený bod na stejném jezeře. Loď se vrátí na start.':mode.type==='expedition'?'Vyber cíl expedice. Skupina se vrátí na start.':mode.type==='zipline'?'Vyber dolní konec, 5–30 polí od startu.':mode.type==='downhill'?'Vyber dolní konec na suchém svahu.':'Vyber konec. ESC výběr zruší.')):k==='build'?d.name+': vyber místo na mapě.':terrains[k]?.name+': klikni na mapu.';
 $('map').style.cursor=k==='inspect'?'grab':'crosshair';
}
function setMode(m){if(renderer.followId!==null)exitFPS();mode=m;renderer.previewType=m.kind==='road'?'road':m.type;start=null;renderer.start=null;renderer.preview=[];selected=null;$('detail').hidden=true;$('inspect').classList.toggle('active',m.kind==='inspect');$('remove').classList.toggle('active',m.kind==='delete');drawTools();hint();}
$('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;if(tab==='management'&&me()?.management?.incident?.status==='open')managementSection='incidents';$('tabs').querySelectorAll('button').forEach(q=>q.classList.toggle('active',q===b));setMode({kind:'inspect'});});
$('inspect').onclick=()=>setMode({kind:'inspect'});$('remove').onclick=()=>setMode({kind:'delete'});
$('collapse').onclick=()=>{const p=$('panelBody');p.hidden=!p.hidden;$('collapse').textContent=p.hidden?'+':'−';if(innerWidth<=640){document.querySelector('.map-bottom').style.bottom=p.hidden?'48px':'42%';}}
function shuttleDetail(b){
 if(b.type==='expedition'){
  const waiting=state.tourists.filter(t=>t.rental===b.id&&t.phase==='expeditionWaiting').length,group=state.tourists.filter(t=>t.rental===b.id&&t.phase==='activity').length;
  return '<br>Průvodce: '+(group?'na výpravě':'připraven')+'<br>Čeká: '+waiting+' · skupina '+group+'/'+EXPEDITION_CAPACITY;
 }
 if(b.type==='depot'){
  const bus=(state.shuttles||[]).find(q=>q.depot===b.id),waiting=state.tourists.filter(t=>t.phase==='waiting'&&t.plan.depot===b.id).length;
  return '<br>'+SHUTTLE_LABELS[bus?.phase||'idle']+'<br>Kapacita: '+(bus?.passengers.length||0)+'/'+SHUTTLE_CAPACITY+' osob<br>Dosah od parkoviště: '+decimal(ACCESS.depotParking)+' p.<br>Čeká: '+waiting+' · Jízd: '+(bus?.trips||0)+'<br>Svoz: '+SHUTTLE_FEE+' Kč/os. · jízda '+SHUTTLE_COST+' Kč';
 }
 if(b.type==='pickup'){const waiting=state.tourists.filter(t=>t.phase==='waiting'&&t.plan.pickup===b.id).length,bus=(state.shuttles||[]).find(q=>q.pickup===b.id);return '<br>Dosah od cíle: '+decimal(ACCESS.pickupFinish)+' p.<br>Čeká turistů: '+waiting+'<br>'+(bus?SHUTTLE_LABELS[bus.phase]:'Čeká na minibus');}
 return '';
}
function detail(i){
 const h=state.heights[i],water=flow(state),wet=water.wet.has(i),b=state.buildings.find(b=>b.i===i),graph=roadNetwork(state),road=graph.has(i),lift=state.lifts.find(l=>l.bottom===i||l.top===i);
 const rs=state.routes.filter(r=>r.path.includes(i)||(b&&rentalServesRoute(state,r,b,water))||
  ((b&&['parking','depot','pickup'].includes(b.type)||lift)&&tripOptions(state,r,water,graph).some(o=>b&&(o.parking===b.id||o.depot===b.id||o.pickup===b.id)||lift&&o.lift===lift.id)));
 $('detail').hidden=false;
 const land=lift?(lift.bottom===i?'⇧ Dolní stanice lanovky':'⇧ Horní stanice lanovky'):road?'▰ Silnice'+(wet?' / most':''):snowy(state,i)?'❄ Sníh a mráz':wet?'≈ Řeka / jezero':'▲ Horská krajina';
 $('detail').innerHTML='<button aria-label="Zavřít">×</button><h3>'+land+'</h3><p>Výška: <b>'+Math.round(250+h*110)+' m n. m.</b><br>Souřadnice: '+coords(i).map(x=>x+1).join(' / ')+'</p>'+(b?'<p><b>'+TYPES[b.type].name+'</b><br>'+escape(state.players.find(q=>q.id===b.owner)?.name||'')+(b.type==='parking'?'<br>Rezervováno: '+parkingUsed(state,b.id)+'/'+PARK_CAPACITY+'<br>Dosah od zázemí: '+decimal(ACCESS.parkingRental)+' p.<br>'+(roadToParking(state,b)?'Připojeno k hlavní silnici':'Bez příjezdu od hlavní silnice'):'') +(MONUMENTS[b.type]?'<br>'+MONUMENTS[b.type].desc:'')+shuttleDetail(b)+'</p>'+rentalPricingHtml(b):'')+(lift?'<p><b>Lanovka</b><br>Obsluhované trasy: '+liftRoutes(state,lift.id,water,graph).length+'<br>Dosah pro sjezdovky a downhill: '+decimal(ACCESS.liftRoute)+' p.<br>'+liftRiders(state,lift.id)+'/'+LIFT_CAPACITY+' cestujících · čeká '+liftQueue(state,lift.id)+'</p>':'')+rs.map(r=>{const st=routeStats(state,r);return '<div class="detail-attraction"><p><b>'+ROUTES[r.type].name+'</b><br>'+escape(state.players.find(q=>q.id===r.owner)?.name||'')+' · '+escape(st.reason)+'</p>'+(st.active&&r.type==='zipline'?'<p><small>'+ziplineAccessHtml(st)+'</small></p>':'')+ratingHtml(st,3)+'</div>';}).join('');
 $('detail').querySelector('button').onclick=()=>{selected=null;$('detail').hidden=true};
}
function snap(i){
 if(i===null||mode.kind!=='route'||!['boat','lake'].includes(mode.type))return i;
 const water=flow(state);
 const paths=mode.type==='boat'?water.rivers:water.lakes.filter(l=>start===null||l.cells.includes(start)).map(l=>l.cells);
 let closest=i,best=1.65;
 for(const p of paths)for(const j of p){if(mode.type==='lake'&&start===null&&!lakeShore(state,j,water))continue;const d=dist(i,j);if(d<best){best=d;closest=j;}}
 return closest;
}
let lastPreview={};
function plannedPath(a,b){const key=[state.version,mode.kind,mode.type,a,b].join(':');if(lastPreview.key===key)return lastPreview.path;const path=mode.kind==='road'?roadPath(state,a,b):mode.kind==='lift'?liftPath(state,a,b):routePath(state,mode.type,a,b,me()?.id);lastPreview={key,path};return path;}
async function clickMap(i){
 i=snap(i);
 if(!session||i===null||busy)return;
 if(mode.kind==='inspect'){selected=i;detail(i);return}
 if(mode.kind==='build'){const why=canBuild(state,mode.type,i,session?.you);if(why)return message(why,true);if(await action({kind:'build',i,type:mode.type}))message('Postaveno: '+TYPES[mode.type].name);}
 else if(mode.kind==='route'||mode.kind==='road'||mode.kind==='lift'){
  if(start===null){if(mode.type==='lake'&&!lakeShore(state,i))return message('Zvol vodu těsně u břehu jezera.',true);start=i;renderer.start=i;hint();return;}
  if(i===start){start=null;renderer.start=null;renderer.preview=[];hint();return;}
  const path=plannedPath(start,i);if(!path||path.length<(mode.kind==='road'?2:mode.kind==='lift'?4:3))return message(mode.type==='bike'?'Okruh zde nelze uzavřít. Vyber jiný bod na mírném terénu.':mode.type==='lake'?'Vyber vzdálenější bod na stejném nezamrzlém jezeře.':mode.type==='zipline'?'Lano musí vést nad terénem z vyššího bodu dolů (5–30 polí).':mode.type==='downhill'?'Vyber průjezdný svah shora dolů, 4–27 polí od startu.':'Nelze propojit. Vyber jiný konec.',true);
  if(await action({kind:mode.kind,i:start,end:i,type:mode.type})){message((mode.kind==='road'?'Silnice':mode.kind==='lift'?'Lanovka':mode.type==='bike'?'Cyklostezka':'Trasa')+' postavena · '+routeUnits(mode.type,path)+' polí');start=null;renderer.start=null;renderer.preview=[];hint();}
 }else if(await action({kind:mode.kind,i,radius})){message(mode.kind==='spring'?'Pramen vytvořen.':mode.kind==='delete'?'Odstraněno.':'Terén upraven.');}
}
const canvas=$('map');let pointers=new Map(),gesture=null,hoverAt=0;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.button>2)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){gesture={x:e.clientX,y:e.clientY,button:e.button,drag:false};}else{gesture.drag=true;gesture.touch=true;}});
canvas.addEventListener('pointermove',e=>{
 const old=pointers.get(e.pointerId);if(old&&gesture){
  let dx=e.clientX-old.x,dy=e.clientY-old.y;
  if(renderer.followId!==null){if(pointers.size===1){renderer.look(dx,dy);gesture.drag=true;}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});return;}
  if(pointers.size===2){let other=[...pointers.entries()].find(([id])=>id!==e.pointerId)[1];let d0=Math.hypot(old.x-other.x,old.y-other.y),d1=Math.hypot(e.clientX-other.x,e.clientY-other.y);if(d0>5)renderer.zoom=Math.max(.65,Math.min(5*geometry(state).N/N,renderer.zoom*d1/d0));renderer.move(dx*.5,dy*.5);gesture.drag=true;}
  else if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>5||gesture.drag){gesture.drag=true;if(gesture.button===2||e.shiftKey){renderer.yaw-=dx*.009;renderer.pitch=Math.max(.35,Math.min(1.36,renderer.pitch+dy*.006));}else renderer.move(dx,dy);}
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 }
 if(renderer.followId===null&&!gesture?.drag&&performance.now()-hoverAt>80){hoverAt=performance.now();const i=snap(renderer.pick(e.clientX,e.clientY));renderer.hover=i;
  if(i!==null)$('altitude').textContent=Math.round(250+state.heights[i]*110)+' m · '+(Math.round(11.16-state.heights[i]*1.2)+' °C');
  if(start!==null&&i!==null){renderer.preview=plannedPath(start,i)||[];let p=renderer.preview;if(p.length)$('hint').textContent=(mode.type==='bike'||mode.type==='lake'?'Okruh · ':'Délka ')+routeUnits(mode.type,p)+' polí · '+money(mode.kind==='lift'?liftCost(p):routeUnits(mode.type,p)*(mode.kind==='road'?ROAD.cost:ROUTES[mode.type].cost))+' · klikni pro stavbu';else hint();}
 }
});
canvas.addEventListener('pointerup',e=>{let was=gesture;pointers.delete(e.pointerId);if(!pointers.size){gesture=null;if(renderer.followId===null&&was&&!was.drag&&was.button===0){const i=snap(renderer.pick(e.clientX,e.clientY));renderer.hover=i;clickMap(i);}}});
canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);if(!pointers.size)gesture=null});
canvas.addEventListener('pointerleave',()=>{if(!gesture){renderer.hover=null;renderer.preview=[];if(start!==null)hint()}});
canvas.addEventListener('wheel',e=>{e.preventDefault();if(renderer.followId!==null){renderer.fpsFov=Math.max(42,Math.min(90,renderer.fpsFov+e.deltaY*.035));return;}renderer.zoom=Math.max(.65,Math.min(5*geometry(state).N/N,renderer.zoom*Math.exp(-e.deltaY*.0012)))},{passive:false});
$('rotateL').onclick=()=>renderer.yaw-=.30;$('rotateR').onclick=()=>renderer.yaw+=.30;$('zoomIn').onclick=()=>renderer.zoom=Math.min(5*geometry(state).N/N,renderer.zoom*1.25);$('zoomOut').onclick=()=>renderer.zoom=Math.max(.65,renderer.zoom/1.25);$('resetCam').onclick=()=>renderer.reset();
const fpsNames={carIn:'Příjezd autem',walkToRental:'Cesta do půjčovny',walkToStart:'Cesta na start',walkToLift:'Cesta k lanovce',liftWaiting:'Čekání na lanovku',liftRide:'Jízda lanovkou',expeditionWaiting:'Čekání na průvodce',ziplineWaiting:'Čekání na zipline',walkToPickup:'Cesta na svozovou zastávku',waiting:'Čekání na minibus',shuttle:'Jízda minibusem',lakeReturn:'Vrácení lodě',walkBack:'Návrat k autu',expeditionDeparture:'Čekání na odjezd',carOut:'Odjezd autem'};
const activityNames={boat:'Splouvání řeky',lake:'Plavba po jezeře',bike:'Jízda na kole',ski:'Lyžování',expedition:'Vedená expedice',zipline:'Jízda na zipline',downhill:'Downhill MTB'};
function touristPhase(t){return t.phase==='activity'?(activityNames[t.type]||'Výlet'):fpsNames[t.phase]||'Na výletě';}
function fpsTourists(){return [...state.tourists].sort((a,b)=>(b.owner===session?.you)-(a.owner===session?.you)||Number(b.phase==='activity')-Number(a.phase==='activity')||a.id-b.id);}
let fpsOptionsStamp='';
function updateFPS(){
 const id=renderer.followId;if(id===null)return;
 const t=state.tourists.find(t=>t.id===id);
 if(!t){exitFPS();message('Turista ukončil výlet. Návrat do Tycoon pohledu.');return;}
 const tourists=fpsTourists(),stamp=tourists.map(q=>q.id+':'+q.phase).join(',');
 if(stamp!==fpsOptionsStamp){
  fpsOptionsStamp=stamp;
  const select=$('touristSelect');
  select.replaceChildren(...tourists.map(q=>{const option=document.createElement('option');option.value=q.id;option.textContent='#'+q.id+' · '+touristPhase(q);return option;}));
  select.value=id;
 }
 $('touristSelect').value=id;
 const owner=state.players.find(p=>p.id===t.owner);
 $('fpsStatus').textContent=touristPhase(t)+(owner?' · '+owner.name:'');
 $('nextTourist').disabled=tourists.length<2;
}
function enterFPS(id){
 if(!session||!$('menu').hidden)return;
 const chosen=id??fpsTourists()[0]?.id;
 if(chosen==null){message('V údolí zatím nejsou žádní turisté. Nejprve zprovozni atrakci.',true);return;}
 setMode({kind:'inspect'});
 if(!renderer.followTourist(chosen))return;
 document.querySelector('.world').classList.add('fps-mode');
 $('fpsPanel').hidden=false;$('viewToggle').textContent='Tycoon';$('viewToggle').setAttribute('aria-pressed','true');$('viewToggle').title='Zpět do Tycoon pohledu (F / Esc)';$('viewToggle').setAttribute('aria-label','Zpět do Tycoon pohledu');
 fpsOptionsStamp='';updateFPS();updateAudio();
}
function exitFPS(){
 renderer.stopFollowing();document.querySelector('.world').classList.remove('fps-mode');
 $('fpsPanel').hidden=true;$('viewToggle').textContent='FPS';$('viewToggle').setAttribute('aria-pressed','false');$('viewToggle').title='Pohled očima turisty (F)';$('viewToggle').setAttribute('aria-label','Pohled očima turisty');
 fpsOptionsStamp='';
}
function toggleFPS(){if(renderer.followId!==null)exitFPS();else enterFPS();}
$('viewToggle').onclick=toggleFPS;
$('touristSelect').onchange=()=>{const id=Number($('touristSelect').value);if(renderer.followTourist(id))updateFPS();};
$('nextTourist').onclick=()=>{const list=fpsTourists(),i=list.findIndex(t=>t.id===renderer.followId);if(list.length>1&&renderer.followTourist(list[(i+1)%list.length].id))updateFPS();};
canvas.addEventListener('dblclick',e=>{if(mode.kind!=='inspect'||renderer.followId!==null)return;const id=renderer.pickTourist(e.clientX,e.clientY);if(id!==null)enterFPS(id);});
window.addEventListener('keydown',e=>{
 if($('priceDialog').open||!$('menu').hidden)return;
 if(e.key==='Escape'){if(renderer.followId!==null)exitFPS();else setMode({kind:'inspect'});return;}
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
 if(e.key.toLowerCase()==='f'){if(!e.repeat)toggleFPS();return;}
 if(renderer.followId!==null){if(e.key==='q'||e.key==='ArrowLeft')renderer.look(-22,0);if(e.key==='e'||e.key==='ArrowRight')renderer.look(22,0);if(e.key==='ArrowUp')renderer.look(0,-18);if(e.key==='ArrowDown')renderer.look(0,18);return;}
 if(e.key==='q')renderer.yaw-=.17;if(e.key==='e')renderer.yaw+=.17;if(e.key==='+'||e.key==='=')$('zoomIn').click();if(e.key==='-')$('zoomOut').click()
});
drawTools();hint();
