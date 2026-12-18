// The career belongs to the company, not to the map. All progress is based on
// server-owned cumulative counters; accepting a contract records a fresh baseline.
import {routeActive,sportEventType} from './world.js';
export const RANKS=[
 {name:'Začínající kancelář'},
 {name:'Místní průvodce',trips:8,positive:2,contracts:0,grant:500},
 {name:'Regionální cestovka',trips:30,positive:10,contracts:1,grant:1000},
 {name:'Outdoorový specialista',trips:70,positive:25,contracts:3,grant:1800},
 {name:'Horský resort',trips:150,positive:55,contracts:6,grant:3000},
 {name:'Legenda Pohody',trips:320,positive:120,contracts:11,grant:5000}
];
export const UPGRADES={
 marketing:{name:'Marketing',rank:1,description:'O 5 % vyšší zájem o vlastní atrakce za úroveň.',bonus:n=>'+'+n*5+' % zájmu'},
 service:{name:'Péče o zákazníky',rank:2,description:'O 0,10 bodu lepší výchozí spokojenost za úroveň. Cena, čekání a kvalita stále rozhodují.',bonus:n=>'+'+(n*.1).toFixed(2).replace('.',',')+' bodu spokojenosti'},
 operations:{name:'Efektivní provoz',rank:3,description:'O 10 % nižší pravidelná údržba budov a lanovek za úroveň.',bonus:n=>'−'+n*10+' % údržby'}
};
export const newCareer=()=>({rank:0,points:0,contractsDone:0,contract:null,upgrades:{marketing:0,service:0,operations:0},positive:0,byType:{}});
const fail=message=>{throw Error(message);};
const metric=(p,key)=>key==='trips'?(p.stats?.reviews||0):key==='positive'?(p.career?.positive||0):key==='events'?(p.sportEventCompleted||0):key==='contracts'?(p.career?.contractsDone||0):(p.career?.byType?.[key]||0);
const names={trips:'Dokončené výlety',positive:'Hodnocení 4–5 hvězd',contracts:'Splněné zakázky',events:'Účastníci akce v cíli'};
const sportNames={boat:'Řeka',lake:'Jezero',bike:'Cyklistika',ski:'Lyžování',expedition:'Expedice',zipline:'Zipline',downhill:'Downhill'};
export const rankGoals=(p,rank)=>['trips','positive','contracts'].filter(k=>rank[k]>0).map(k=>({label:names[k],value:metric(p,k),target:rank[k]}));
export const goalsMet=goals=>goals.every(g=>g.value>=g.target);
function offer(id,name,description,requirements,grant){return {id,name,description,requirements,grant};}

// General and quality contracts are always available. Specialist contracts
// appear when their service is operational. Choose the business strategy,
// without forced deadlines, random loot, or any penalty for taking a break.
export function contractOffers(s,p){
 const n=p.career?.contractsDone||0,scale=1+Math.min(3,Math.floor(n/3)*.35);
 const count=base=>Math.ceil(base*scale);
 const active=s.routes.filter(r=>r.owner===p.id&&routeActive(s,r));
 const types=[...new Set(active.map(r=>r.type))];
 const result=[
  offer('guests','Skupinový zájezd','Přivez a obsluž další turisty libovolného sportu.',{trips:count(8)},count(400)),
  offer('quality','Doporučují nás','Získej další hodnocení se 4 nebo 5 hvězdami.',{positive:count(5)},count(500))
 ];
 for(const type of types){
  if(!Object.hasOwn(sportNames,type))continue;
  result.push(offer(type,sportNames[type]+' na míru','Dokonči zájezdy z této nabídky.',{[type]:count(7)},count(460)));
 }
 if(active.some(r=>sportEventType(r.type)))result.push(offer('event','Sportovní víkend','Doveď závodníky a účastníky akce do cíle.',{events:count(6)},count(650)));
 if(types.length>=2)result.push(offer('mix','Pestrá dovolená','Dokonči výlety nejméně dvou různých sportů.',{trips:count(12),variety:count(4)},count(800)));
 return result;
}
export function contractGoals(p,c){
 const baseline=c.baseline||{};
 return Object.entries(c.requirements).map(([key,target])=>{
  if(key==='variety'){
   const byType=Object.keys(sportNames).map(type=>Math.max(0,metric(p,type)-(baseline[type]||0))).sort((a,b)=>b-a);
   return {label:'Alespoň '+target+' výletů ve 2 sportech',value:byType.filter(n=>n>=target).length,target:2};
  }
  return {label:names[key]||sportNames[key]||key,value:Math.max(0,metric(p,key)-(baseline[key]||0)),target};
 });
}
export function careerAction(s,p,a){
 const c=p.career??=newCareer();
 if(a.kind==='careerPromote'){
  const next=RANKS[c.rank+1];
  if(!next||!goalsMet(rankGoals(p,next)))fail('Podmínky další úrovně zatím nejsou splněny.');
  c.rank++;c.points++;p.cash+=next.grant;return;
 }
 if(a.kind==='contractAccept'){
  if(c.contract)fail('Nejprve dokonči nebo zruš současnou zakázku.');
  const chosen=contractOffers(s,p).find(o=>o.id===a.offerId);
  if(!chosen)fail('Tato zakázka není dostupná.');
  const keys=['trips','positive','events',...Object.keys(sportNames)];
  c.contract={...chosen,baseline:Object.fromEntries(keys.map(k=>[k,metric(p,k)]))};return;
 }
 if(a.kind==='contractCancel'){
  if(!c.contract)fail('Nemáš rozpracovanou zakázku.');
  c.contract=null;return;
 }
 if(a.kind==='contractClaim'){
  if(!c.contract||!goalsMet(contractGoals(p,c.contract)))fail('Zakázka ještě není splněna.');
  p.cash+=c.contract.grant;c.contractsDone++;c.points++;c.contract=null;return;
 }
 if(a.kind==='careerUpgrade'){
  const key=a.upgrade,spec=Object.hasOwn(UPGRADES,key)?UPGRADES[key]:null;
  if(!spec||c.rank<spec.rank)fail('Vylepšení zatím není odemčené.');
  const level=c.upgrades[key]||0;
  if(level>=3)fail('Vylepšení je na maximální úrovni.');
  if(c.points<level+1)fail('Potřebuješ více rozvojových bodů.');
  c.points-=level+1;c.upgrades[key]=level+1;return;
 }
 fail('Neznámá kariérní akce.');
}
export function careerReady(p){
 const c=p?.career;if(!c)return false;
 return !!(RANKS[c.rank+1]&&goalsMet(rankGoals(p,RANKS[c.rank+1]))||c.contract&&goalsMet(contractGoals(p,c.contract)));
}
const fmt=n=>n.toLocaleString('cs-CZ');
const money=n=>fmt(n)+' Kč';
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function careerRanking(s){
 return [...s.players].sort((a,b)=>(b.career?.rank||0)-(a.career?.rank||0)||(b.career?.contractsDone||0)-(a.career?.contractsDone||0)||(b.career?.positive||0)-(a.career?.positive||0));
}
function progress(goals){
 return goals.map(g=>'<div class="career-goal"><div><span>'+g.label+'</span><b>'+fmt(Math.min(g.value,g.target))+'/'+fmt(g.target)+'</b></div><div class="career-track"><i style="width:'+Math.min(100,Math.max(0,g.value/g.target*100))+'%"></i></div></div>').join('');
}
function button(kind,label,value='',disabled=false){
 return '<button class="career-action" data-career-action="'+kind+'" data-career-value="'+value+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
}
export function careerHtml(s,p,section='contracts'){
 const c=p.career||newCareer(),rank=RANKS[c.rank],next=RANKS[c.rank+1];
 let html='<div class="career-heading"><small>ÚROVEŇ '+(c.rank+1)+' / '+RANKS.length+'</small><b>'+rank.name+'</b><div class="career-meta"><span>Zakázky <strong>'+fmt(c.contractsDone)+'</strong></span><span>Rozvojové body <strong>'+fmt(c.points)+'</strong></span></div></div>';
 if(next){
  const goals=rankGoals(p,next);
  html+='<div class="panel-title">Další kariérní úroveň</div><article class="career-card"><b>'+next.name+'</b>'+progress(goals)+'<small>Odměna '+money(next.grant)+' + 1 rozvojový bod</small>'+button('careerPromote','Postoupit', '',!goalsMet(goals))+'</article>';
 }else html+='<div class="career-card"><b>Legenda Pohody!</b><small>Nejvyšší úroveň. Pokračuj v zakázkách a zvyšuj počet dokončených zájezdů.</small></div>';
 html+='<div class="career-switch"><button data-career-section="contracts" class="'+(section==='contracts'?'active':'')+'">Zakázky'+(c.contract&&goalsMet(contractGoals(p,c.contract))?' · ✓':'')+'</button><button data-career-section="upgrades" class="'+(section==='upgrades'?'active':'')+'">Rozvoj · '+fmt(c.points)+' b.</button>'+(s.players.length>1?'<button data-career-section="ranking" class="'+(section==='ranking'?'active':'')+'">Žebříček</button>':'')+'</div>';
 if(section==='contracts'){
 if(c.contract){
  const a=c.contract,g=contractGoals(p,a),done=goalsMet(g);
  html+='<article class="career-card"><b>'+a.name+'</b><small>'+a.description+'</small>'+progress(g)+'<small>Odměna '+money(a.grant)+' + 1 rozvojový bod</small>'+button('contractClaim','Převzít odměnu','',!done)+'<button class="career-cancel" data-career-action="contractCancel">Zrušit zakázku (zahodí postup)</button></article>';
 }else {
  html+='<div class="guide">Vyber si jednu zakázku. Po přijetí se počítají jen nově dokončené výlety; bez časového limitu.</div>';
  for(const a of contractOffers(s,p))html+='<article class="career-card"><b>'+a.name+'</b><small>'+a.description+'</small>'+Object.entries(a.requirements).map(([k,n])=>'<small class="career-target"> '+(k==='variety'?'Min. '+n+' výletů ve dvou sportech':(names[k]||sportNames[k])+': '+fmt(n))+'</small>').join('')+'<small>Odměna '+money(a.grant)+' + 1 rozvojový bod</small>'+button('contractAccept','Přijmout',a.id)+'</article>';
 }
 }else if(section==='ranking'){
  html+='<div class="panel-title">Nejlepší cestovní kanceláře</div><div class="guide">Pořadí podle kariérní úrovně, splněných zakázek a pozitivních recenzí.</div>';
  for(const [place,q] of careerRanking(s).entries()){
   const c=q.career||newCareer();
   html+='<article class="career-card"><div class="career-upgrade-title"><b>'+(place+1)+'. '+safe(q.name)+(q.id===p.id?' (ty)':'')+'</b><span>Úr. '+(c.rank+1)+'</span></div><small>'+RANKS[c.rank].name+' · '+fmt(c.contractsDone)+' zakázek</small><small>'+fmt(c.positive)+' pozitivních recenzí</small></article>';
  }
 }else{
 html+='<div class="panel-title">Rozvoj kanceláře</div>';
 for(const [key,u] of Object.entries(UPGRADES)){
  const level=c.upgrades[key]||0,locked=c.rank<u.rank;
  html+='<article class="career-card"><div class="career-upgrade-title"><b>'+u.name+'</b><span>'+level+'/3</span></div><small>'+u.description+'</small>'+(level?'<small class="career-bonus">Aktuálně: '+u.bonus(level)+'</small>':'')+(locked?'<small>Odemkne: '+RANKS[u.rank].name+'</small>':level===3?'<small>Maximální úroveň</small>':button('careerUpgrade','Vylepšit za '+(level+1)+' b.',key,c.points<level+1))+'</article>';
 }
 }
 return html;
}
