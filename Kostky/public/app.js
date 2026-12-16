'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initials=name=>esc(Array.from(name||'?')[0].toUpperCase());
const cat=id=>Rules.categories.find(c=>c.id===id);
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
let token=store.get('summits_token')||'',current=null,cap=2,busy=false,view='',selected=null,seenRoll=null,seenTurn=null,rollingUntil=0,offset=0,toastTimer,online=false;
let soundOn=store.get('summits_sound')!=='off',audioCtx=null;
const smallScreen=matchMedia('(max-width:760px)');
let showAllScores=false,pageActive=true,pollGeneration=0,pollController=null,sessionPromise=null;
function newClientId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')}
let clientId=newClientId();
smallScreen.addEventListener('change',()=>{if(current?.room&&view==='game'){renderScores(current.room);updateControls()}});

const pipMap={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
const poses={1:'',2:' rotateY(-90deg)',3:' rotateX(-90deg)',4:' rotateX(90deg)',5:' rotateY(90deg)',6:' rotateY(180deg)'};
function pose(n){return 'rotateX(-21deg) rotateY(26deg)'+poses[n]}
function cube(n){
  const el=document.createElement('div');el.className='cube';el.style.transform=pose(n);
  for(let f=1;f<=6;f++){
    const face=document.createElement('div');face.className='face';
    for(let i=0;i<9;i++){const p=document.createElement('span');if(pipMap[f].includes(i))p.className='pip';face.append(p)}el.append(face);
  }return el;
}
document.querySelectorAll('[data-hero]').forEach(x=>x.append(cube(Number(x.dataset.hero))));
for(let i=0;i<6;i++){
  const b=document.createElement('button');b.type='button';b.className='die-button';b.dataset.index=i;b.disabled=true;
  const shadow=document.createElement('span');shadow.className='die-shadow';
  const stage=document.createElement('span');stage.className='die-stage';stage.append(cube(i+1));
  const label=document.createElement('span');label.className='die-label';label.textContent='KOSTKA '+(i+1);
  b.append(shadow,stage,label);b.addEventListener('click',()=>act('hold',{index:i,turnId:current.room.turnId}));$('diceGrid').append(b);
}
$('ruleCategories').innerHTML=Rules.categories.map(c=>'<div class="rule-item"><span class="category-icon">'+esc(c.icon)+'</span><div><strong>'+esc(c.name)+'</strong><small>'+esc(c.desc)+'</small></div></div>').join('');
$('rulesBtn').onclick=()=>$('rulesDialog').showModal();document.querySelectorAll('.close-dialog').forEach(b=>b.onclick=()=>$('rulesDialog').close());
function setSound(){ $('sound').textContent=soundOn?'♪':'♩';$('sound').setAttribute('aria-pressed',String(soundOn));$('sound').title=soundOn?'Vypnout zvuk':'Zapnout zvuk';}
function unlockSound(){try{if(soundOn){audioCtx??=new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().catch(()=>{})}}catch{}}
document.addEventListener('pointerdown',unlockSound,{once:true});$('sound').onclick=()=>{soundOn=!soundOn;store.set('summits_sound',soundOn?'on':'off');setSound();unlockSound()};setSound();
function playRoll(){if(!soundOn||!audioCtx||audioCtx.state!=='running')return;for(let i=0;i<5;i++){const o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=audioCtx.currentTime+i*.09;o.type='triangle';o.frequency.setValueAtTime(165+i*13,t);o.frequency.exponentialRampToValueAtTime(54,t+.055);g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.0001,t+.065);o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+.075)}}
function toast(msg,error=false){clearTimeout(toastTimer);const t=$('toast');t.hidden=false;t.textContent=msg;t.classList.toggle('error',error);toastTimer=setTimeout(()=>t.hidden=true,3700)}
function connection(ok){const changed=online!==ok;online=ok;const c=$('connection');c.classList.toggle('online',ok);c.lastElementChild.textContent=ok?'Online':'Připojování…';if(changed)updateControls()}
async function api(url,body,auth=true,signal){
  const headers={'X-Client-Id':clientId};if(auth&&token)headers.Authorization='Bearer '+token;if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(url,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal});
  const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||'Chyba spojení.'),{status:response.status});return data;
}
function accept(s){
  if(current&&s.revision<current.revision)return;
  offset=s.serverTime-Date.now();const previous=current;current=s;connection(true);
  if(!previous||s.revision!==previous.revision||!view||s.room?.players.some((p,i)=>p.online!==previous.room?.players[i]?.online))render();
  updateClock();updateControls();
}
async function createSession(){
  if(!sessionPromise)sessionPromise=(async()=>{
    const data=await api('/api/session',{name:store.get('summits_name')||''},false);
    token=data.token;store.set('summits_token',token);current=null;
    if(pageActive)accept(data.state);
  })().finally(()=>sessionPromise=null);
  return sessionPromise;
}
async function poll(){
  const generation=++pollGeneration;
  while(pageActive&&generation===pollGeneration){
    try{
      pollController=new AbortController();
      if(!token)await createSession();
      else {
        const data=await api('/api/state'+(current?'?rev='+current.revision:''),undefined,true,pollController.signal);
        if(pageActive&&generation===pollGeneration)accept(data);
      }
    }catch(e){
      if(!pageActive||generation!==pollGeneration)return;
      connection(false);
      if(e.status===401){token='';current=null;store.set('summits_token','');toast('Relace vypršela. Obnovuji připojení.')}
      if(e.status===409){clientId=newClientId()}
      await new Promise(r=>setTimeout(r,900));
    }
  }
}
function disconnectTab(){
  if(!pageActive)return;
  pageActive=false;pollGeneration++;pollController?.abort();
  if(!token)return;
  const data=JSON.stringify({token,clientId});
  try{if(navigator.sendBeacon?.('/api/disconnect',new Blob([data],{type:'application/json'})))return}catch{}
  fetch('/api/disconnect',{method:'POST',headers:{'Content-Type':'application/json'},body:data,keepalive:true}).catch(()=>{});
}
window.addEventListener('pagehide',disconnectTab);
window.addEventListener('pageshow',()=>{
  if(!pageActive){pageActive=true;clientId=newClientId();connection(false);poll()}
});
window.addEventListener('offline',()=>connection(false));
async function act(type,data={}){
  if(busy||!pageActive)return false;
  busy=true;updateControls();
  try{
    if(!token)await createSession();
    const s=await api('/api/action',{type,...data});accept(s);return true;
  }catch(e){toast(e.message||'Spojení se nezdařilo.',true);return false}
  finally{busy=false;updateControls()}
}
async function setName(){let n=$('nickname').value.trim();if(!n){$('nickname').focus();toast('Zadej svou přezdívku.',true);return false}
  if(n===current?.me.name)return true;
  if(await act('name',{name:n})){store.set('summits_name',n);toast('Přezdívka uložena.');return true}return false
}
$('profileForm').onsubmit=async e=>{e.preventDefault();await setName()};
$('capacity').querySelectorAll('button').forEach(b=>b.onclick=()=>{cap=Number(b.dataset.cap);$('capacity').querySelectorAll('button').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(x===b))});if(cap===1)$('privateRoom').checked=true;$('privateRoom').disabled=cap===1});
$('createForm').onsubmit=async e=>{e.preventDefault();if(await setName())await act('create',{title:$('roomTitle').value,capacity:cap,private:$('privateRoom').checked})};
$('joinForm').onsubmit=async e=>{e.preventDefault();if(await setName())await act('join',{code:$('joinCode').value})};
$('roomsList').onclick=async e=>{const b=e.target.closest('button[data-code]');if(b&&await setName())await act('join',{code:b.dataset.code})};
document.querySelectorAll('.leave').forEach(b=>b.onclick=async()=>{if(current?.room?.phase==='game'&&!confirm('Opravdu odejít? Tvoje rozehraná účast skončí.'))return;if(await act('leave')){history.replaceState(null,'','/');$('joinCode').value=''}});
$('startGame').onclick=()=>act('start');
$('copyInvite').onclick=async()=>{let u=new URL(location.href);u.search='';u.searchParams.set('room',current.room.code);try{await navigator.clipboard.writeText(u.href);toast('Odkaz zkopírován.')}catch{prompt('Zkopíruj tento odkaz:',u.href)}};
$('rollButton').onclick=()=>{unlockSound();act('roll',{turnId:current.room.turnId})};
$('scoreTable').onclick=e=>{
  if(e.target.closest('button[data-score-toggle]')){
    showAllScores=!showAllScores;
    if(current?.room&&view==='game'){renderScores(current.room);updateControls()}
    return;
  }
  const b=e.target.closest('button[data-category]');if(!b||!canScore())return;
  selected=b.dataset.category;renderScores(current.room);updateControls();
};
$('scoreConfirm').onclick=async()=>{if(!selected||!canScore())return;const id=selected;const val=Rules.score(id,current.room.dice);if(val===0&&!confirm('Zapsat 0 bodů do kategorie „'+cat(id).name+'“?'))return;await act('score',{turnId:current.room.turnId,category:id})};
function switchView(name){
  if(view===name)return;for(const id of ['lobby','waiting','game'])$(id).hidden=id!==name;
  view=name;window.scrollTo(0,0);
}
function render(){
  const {me,room:r}=current;
  if(!r){
    switchView('lobby');
    if(!$('nickname').value)$('nickname').value=me.name||store.get('summits_name')||'';
    $('roomCount').textContent=current.rooms.length;
    $('roomsList').innerHTML=current.rooms.length?current.rooms.map(r=>'<div class="room-card"><div><strong>'+esc(r.title)+'</strong><small>'+r.players+' / '+r.capacity+' hráčů · '+esc(r.code)+'</small></div><button class="subtle small" data-code="'+esc(r.code)+'" '+(r.players>=r.capacity?'disabled':'')+'>Připojit</button></div>').join(''):'<p class="empty">Zatím tu nikdo nečeká. Založ novou hru!</p>';
    seenRoll=null;seenTurn=null;selected=null;return;
  }
  if(r.phase==='lobby'){
    switchView('waiting');
    $('waitingTitle').textContent=r.title;$('waitingDescription').textContent=r.private?'Soukromá místnost · pouze přes kód':'Veřejná místnost · přístupná z lobby';
    $('waitingCode').textContent=r.code;$('waitingCount').textContent=r.players.length+' / '+r.capacity;
    $('waitingPlayers').innerHTML=r.players.map(p=>'<div class="waiting-player"><span class="avatar" style="--avatar:'+p.color+'">'+initials(p.name)+'</span><strong class="player-name">'+esc(p.name)+(p.id===me.id?' (ty)':'')+'</strong><span class="muted">'+(p.id===r.host?'Zakladatel':p.online?'Připraven':'Odpojen')+'</span></div>').join('')+Array.from({length:r.capacity-r.players.length},()=>'<div class="waiting-player empty-slot"><span class="avatar" style="--avatar:#35494b">+</span> Volné místo</div>').join('');
    $('startGame').hidden=r.host!==me.id;$('startGame').disabled=r.players.length<(r.capacity===1?1:2)||busy||!online||r.players.some(p=>!p.online);
    $('startHint').textContent=r.host===me.id?(r.players.length<(r.capacity===1?1:2)?'Čeká se na dalšího hráče.':r.players.some(p=>!p.online)?'Čeká se na připojení všech hráčů.':'Hru můžeš spustit, i když ještě není plno.'):'Čekáme, až zakladatel spustí hru.';return;
  }
  const wasGame=view==='game';switchView('game');$('game').dataset.phase=r.phase;
  if(seenTurn!==r.turnId||!wasGame){selected=null;seenTurn=r.turnId}
  $('gameRoomTitle').textContent=r.title;$('gameCode').textContent='Místnost '+r.code;
  $('roundLabel').textContent=r.phase==='finished'?'Hra dokončena':'Kolo '+r.round+' / '+Rules.categories.length;
  $('roundBar').style.width=(r.phase==='finished'?100:100*(r.round-1)/Rules.categories.length)+'%';
  $('playersStrip').innerHTML=r.players.map(p=>'<div class="player-card '+(p.id===r.turn?'active ':'')+(p.resigned?'resigned ':'')+(p.online?'online':'')+'"><span class="avatar" style="--avatar:'+p.color+'">'+initials(p.name)+'</span><div class="player-details"><strong>'+esc(p.name)+(p.id===me.id?' (ty)':'')+'</strong><small>'+(p.resigned?'Odstoupil':p.id===r.turn?'Na tahu':p.online?'Čeká':'Odpojen')+'</small></div><span class="player-total">'+p.total+'</span></div>').join('');
  const active=r.players.find(p=>p.id===r.turn), mine=r.turn===me.id;
  $('turnAvatar').style.setProperty('--avatar',active?.color||'#efc58d');$('turnAvatar').innerHTML=active?initials(active.name):'★';
  $('turnTitle').textContent=r.phase==='finished'?'Konec hry':mine?'Tvůj tah':active?.name+' hraje';
  $('pauseNotice').hidden=!r.paused;
  $('pauseMessage').textContent=r.paused?'Čekáme na návrat: '+(r.missing?.join(', ')||'hráčů')+'. Čas je zastaven.':'';
  $('turnDesc').textContent=r.phase==='finished'?'Výsledky jsou níže.':!r.rolls?'První hod se šesti kostkami':r.rolls<3?'Ponech vhodné kostky nebo zapiš body.':'Zapiš vybranou kombinaci.';
  const animate=wasGame&&seenRoll!==null&&r.rollId!==seenRoll&&r.rolls>0;
  if(animate){rollingUntil=Date.now()+685;playRoll();setTimeout(updateControls,710)}
  const buttons=$('diceGrid').children;
  for(let i=0;i<6;i++){
    const b=buttons[i],c=b.querySelector('.cube'),val=r.dice[i],target=pose(val);
    if(animate&&r.rolled.includes(i)){
      c.style.setProperty('--from',c.style.transform||target);c.style.setProperty('--to',target);c.classList.remove('rolling');void c.offsetWidth;c.classList.add('rolling');
      c.addEventListener('animationend',()=>c.classList.remove('rolling'),{once:true});
    }
    c.style.transform=target;b.classList.toggle('held',r.held[i]);b.setAttribute('aria-label','Kostka '+(i+1)+': '+val+(r.held[i]?', ponechána':''));b.setAttribute('aria-pressed',String(r.held[i]));b.querySelector('.die-label').textContent=r.held[i]?'✓ Držím':r.rolls?String(val):'—';
  }
  seenRoll=r.rollId;
  $('rollPips').innerHTML=Array.from({length:3},(_,i)=>'<i class="roll-pip '+(i<r.rolls?'done':'')+'"></i>').join('');
  $('rollHint').textContent=r.phase==='finished'?'Všechny tahy dokončeny.':r.rolls===0?'Maximálně 3 hody za tah':r.rolls===3?'Všechny hody využity':r.held.filter(Boolean).length+' ze 6 kostek ponecháno';
  $('lastAction').textContent=r.lastScore?r.lastScore.player+' zapsal/a '+r.lastScore.value+' b. · '+cat(r.lastScore.category).name:'Každou kategorii můžeš použít jen jednou.';
  $('results').hidden=r.phase!=='finished';
  if(r.phase==='finished'){
    const ranked=[...r.players].sort((a,b)=>Number(a.resigned)-Number(b.resigned)||b.total-a.total);
    $('results').innerHTML='<p class="eyebrow">VÝSLEDKY</p><h2>'+esc(r.players.filter(p=>r.winners?.includes(p.id)).map(p=>p.name).join(' a ')||'Hra skončila')+(r.winners?.length>1?' vítězí!':' vítězí!')+'</h2>'+ranked.map((p,i)=>'<div class="rank-row"><span>'+ (p.resigned?'—':(i+1)+'.')+'</span><span class="avatar" style="--avatar:'+p.color+'">'+initials(p.name)+'</span><span>'+esc(p.name)+(p.resigned?' (odstoupil)':'')+'</span><strong>'+p.total+' b.</strong></div>').join('')+'<button id="backLobby" class="primary wide">Zpět do lobby <span>↗</span></button>';
    $('backLobby').onclick=()=>act('leave');
  }
  renderScores(r);updateControls();
}
function canScore(){const r=current?.room;return r?.phase==='game'&&!r.paused&&online&&r.turn===current.me.id&&r.rolls>0&&!busy&&Date.now()>=rollingUntil}
function renderScores(r){
  const me=current.me.id;
  const displayPlayers=smallScreen.matches&&!showAllScores?r.players.filter(p=>p.id===me):r.players;
  const table=$('scoreTable');
  const oldScroll=table.parentElement.scrollTop,oldHorizontalScroll=table.parentElement.scrollLeft;
  // Explicit equal player columns; their widths depend only on the player count
  // and viewport, never on whether a score button is present.
  table.style.setProperty('--score-player-count',String(displayPlayers.length));

  const toggle=smallScreen.matches&&r.players.length>1?'<button id="scoreToggle" type="button" class="subtle small" data-score-toggle aria-pressed="'+showAllScores+'" aria-label="'+(showAllScores?'Zobrazit pouze vlastní skóre':'Zobrazit skóre všech hráčů')+'">'+(showAllScores?'Jen já':'Všichni')+'</button>':'';
  let html='<colgroup><col class="score-category-col">'+displayPlayers.map(()=>'<col class="score-player-col">').join('')+'</colgroup><thead><tr><th scope="col"><div class="score-label"><span>Bodovací karta</span>'+toggle+'</div></th>'+displayPlayers.map(p=>'<th class="'+(p.id===me?'is-me':'')+'" title="'+esc(p.name)+'">'+esc(p.id===me?'Ty':p.name)+'</th>').join('')+'</tr></thead><tbody>';
  let group='';
  for(const c of Rules.categories){
    if(group&&c.group!==group)html+='<tr class="group-gap" aria-hidden="true"><td colspan="'+(1+displayPlayers.length)+'"></td></tr>';
    group=c.group;
    html+='<tr class="category-row"><td title="'+esc(c.desc)+'"><span class="category-icon" aria-hidden="true">'+esc(c.icon)+'</span>'+esc(c.name)+'</td>'+
      displayPlayers.map(p=>{
        if(Object.hasOwn(p.scores,c.id))return '<td class="filled">'+p.scores[c.id]+'</td>';
        if(p.id===me&&r.phase==='game'&&r.turn===me&&r.rolls>0){const v=c.score(r.dice);return '<td><button class="score-choice '+(v===0?'zero ':'')+(selected===c.id?'selected':'')+'" data-category="'+c.id+'" title="'+esc(c.name+': '+v+' bodů')+'">'+v+'</button></td>'}
        return '<td class="empty-score">—</td>'
      }).join('')+'</tr>';
  }
  html+='<tr class="total-row"><td>Celkem</td>'+displayPlayers.map(p=>'<td>'+p.total+'</td>').join('')+'</tr></tbody>';
  table.innerHTML=html;
  table.parentElement.scrollTop=oldScroll;
  table.parentElement.scrollLeft=oldHorizontalScroll;
}
function updateControls(){
  const r=current?.room;if(!r)return;
  if(r.phase==='lobby'){if(r.host===current.me.id)$('startGame').disabled=busy||!online||r.players.some(p=>!p.online)||r.players.length<(r.capacity===1?1:2);return}
  const mine=r.phase==='game'&&r.turn===current.me.id,rolling=Date.now()<rollingUntil,available=mine&&!busy&&!rolling&&!r.paused&&online;
  for(const b of $('diceGrid').children)b.disabled=!(available&&r.rolls>0&&r.rolls<3);
  $('rollButton').disabled=!(available&&r.rolls<3&&!r.held.every(Boolean));
  $('rollButton').firstChild.textContent=r.paused?'Pozastaveno ':!online?'Připojování… ':rolling?'Házím… ':r.rolls===3?'Hody vyčerpány ':r.rolls?'Hodit znovu ':'Hodit kostkami ';
  $('scoreTable').querySelectorAll('button.score-choice').forEach(b=>b.disabled=!canScore());
  $('scoreConfirm').disabled=!(canScore()&&selected);
  $('selectionName').textContent=selected?cat(selected).name:'Vyber kategorii';
  $('selectionPoints').textContent=selected?' · '+Rules.score(selected,r.dice)+' bodů':'';
}
function updateClock(){
  const r=current?.room;
  if(!r||view!=='game')return;
  const sec=r.phase==='game'?Math.max(0,Math.ceil((r.paused?r.remainingMs:r.deadline-Date.now()-offset)/1000)):0;
  $('timerLabel').textContent=r.phase==='game'?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'—';
  $('timerFill').style.width=(Math.min(120,sec)/120*100)+'%';$('timerLabel').parentElement.classList.toggle('urgent',sec<20&&r.phase==='game'&&!r.paused);$('timerLabel').parentElement.classList.toggle('paused',!!r.paused);
}
setInterval(updateClock,250);
const linkCode=new URLSearchParams(location.search).get('room');if(linkCode)$('joinCode').value=linkCode.toUpperCase().slice(0,5);
$('nickname').value=store.get('summits_name')||'';poll();
