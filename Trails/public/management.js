import {bankHtml,loanRemaining} from './bank.js';
// Server-authoritative operation policy and bounded incident history. The
// module has no dependency on the map or rendering modules.
export const POLICIES=Object.freeze({
 marketing:{name:'Propagace',levels:[
  {name:'Bez kampaně',cost:0,demand:1,desc:'Bez dalších nákladů'},
  {name:'Regionální',cost:6,demand:1.25,desc:'+25 % zájem při stejných podmínkách'},
  {name:'Intenzivní',cost:14,demand:1.55,desc:'+55 % zájem při stejných podmínkách'}
 ]},
 service:{name:'Péče o hosty',levels:[
  {name:'Základní',cost:0,bonus:0,desc:'Standardní hodnocení'},
  {name:'Komfort',cost:5,bonus:.32,desc:'+0,32 bodu k hodnocení před zaokrouhlením'},
  {name:'Premium',cost:12,bonus:.60,desc:'+0,60 bodu k hodnocení před zaokrouhlením'}
 ]},
 maintenance:{name:'Údržba',levels:[
  {name:'Reaktivní',cost:0,interval:128,desc:'Častější provozní závady'},
  {name:'Pravidelná',cost:4,interval:224,desc:'Méně závad'},
  {name:'Preventivní',cost:9,interval:352,desc:'Výrazně méně závad'}
 ]}
});
export const DISPATCH_MODES=Object.freeze({
 standard:{name:'Vyvážený',desc:'Volný minibus vyjede po naplnění nebo po 2 s čekání.'},
 priority:{name:'Prioritní',desc:'Vyráží i předem podle odhadovaného dojezdu hostů.'},
 economy:{name:'Úsporný',desc:'Volný minibus čeká na naplnění nejvýše 8 s.'}
});
export const INCIDENTS=Object.freeze({
 equipment:{name:'Opotřebená výbava',desc:'Půjčovna musí zkontrolovat a opravit vybavení. Nové rezervace jsou pozastavené; stávající výlety pokračují.',blocking:true,options:[
  {id:'self',name:'Opravit svépomocí',cost:0,ticks:48},
  {id:'service',name:'Objednat servis',cost:90,ticks:16},
  {id:'express',name:'Expresní výměna',cost:210,ticks:4}
 ]},
 trail:{name:'Údržba trasy',desc:'Trasa potřebuje úklid nebo drobnou opravu značení. Nové rezervace jsou pozastavené.',blocking:true,options:[
  {id:'self',name:'Vlastní údržba',cost:0,ticks:40},
  {id:'service',name:'Povolat údržbáře',cost:75,ticks:14},
  {id:'express',name:'Expresní zásah',cost:170,ticks:4}
 ]},
 complaint:{name:'Stížnost zákazníka',desc:'Skutečný host udělil nejvýše 2 hvězdičky. Nevyřešená stížnost snižuje zájem o trasu o 30 %; původní recenze zůstane.',blocking:false,options:[
  {id:'self',name:'Prošetřit a odpovědět',cost:0,ticks:36},
  {id:'service',name:'Individuální řešení',cost:45,ticks:12},
  {id:'express',name:'Kompenzovat hosta',cost:100,ticks:2}
 ]}
});
export const INCIDENT_HISTORY_LIMIT=5;
export function newManagement(tick=0){
 return {policies:{marketing:0,service:0,maintenance:0},suspended:false,spent:0,resolved:0,incident:null,history:[],nextIncidentAt:tick+112,lastComplaintVisitor:0};
}
const ensure=(p,tick)=>p.management??=newManagement(tick);
const level=(p,key)=>p?.management?.policies?.[key]??0;
export function selectedPolicyCost(p){
 return Object.entries(POLICIES).reduce((sum,[key,policy])=>sum+policy.levels[level(p,key)].cost,0);
}
export function effectivePolicy(p,key){
 return POLICIES[key].levels[p?.management?.suspended?0:level(p,key)];
}
export const marketingFactor=p=>effectivePolicy(p,'marketing').demand;
export const serviceFactor=p=>effectivePolicy(p,'service').bonus;
const playerFor=(s,r)=>s.players.find(p=>p.id===r.owner);
export function routeIncident(s,r){
 const i=playerFor(s,r)?.management?.incident;
 return i?.route===r.id?i:null;
}
export function managementReason(s,r){
 if(r.paused)return 'Pozastaveno hráčem';
 const issue=routeIncident(s,r);
 return issue&&INCIDENTS[issue.type].blocking?(issue.status==='repair'?'Probíhá oprava':'Incident: '+INCIDENTS[issue.type].name):'';
}
export const managementOpen=(s,r)=>!managementReason(s,r);
export const incidentDemandFactor=(s,r)=>routeIncident(s,r)?.type==='complaint'?.70:1;
export const activeEvent=(s,r)=>Boolean((s.events||[]).some(e=>e.route===r.id&&['active','closing'].includes(e.status)));
export const dispatchMode=depot=>Object.hasOwn(DISPATCH_MODES,depot?.dispatchMode)?depot.dispatchMode:'standard';
function adjustMaintenanceSchedule(s,p,oldInterval){
 const m=p.management;if(m.incident)return;
 const ratio=effectivePolicy(p,'maintenance').interval/oldInterval;
 if(ratio!==1)m.nextIncidentAt=s.tick+Math.round(Math.max(0,m.nextIncidentAt-s.tick)*ratio);
}
function payPolicyOrIncident(p,m,cost){
 if(p.cash<cost)throw Error('Nedostatek peněz.');
 p.cash-=cost;m.spent+=cost;p.periodIncome=(p.periodIncome||0)-cost;
}
// Policy upkeep is charged every 4 seconds alongside normal maintenance;
// if the budget cannot cover the full selection, all paid bonuses stop.
export function chargePolicies(s,p,available){
 if(!p.management||!s.routes.some(r=>r.owner===p.id)){if(p.management)p.management.suspended=false;return 0;}
 const m=p.management,cost=selectedPolicyCost(p),oldInterval=effectivePolicy(p,'maintenance').interval;
 m.suspended=cost>available;
 adjustMaintenanceSchedule(s,p,oldInterval);
 if(m.suspended)return 0;
 m.spent+=cost;return cost;
}
function hash(id){let n=0;for(const c of String(id))n=(Math.imul(n,31)+c.charCodeAt(0))|0;return n>>>0;}
function archive(s,p,issue,cancelled=false){
 const m=p.management;
 m.history.unshift({...issue,status:cancelled?'cancelled':'resolved',finished:s.tick});m.history.length=Math.min(m.history.length,INCIDENT_HISTORY_LIMIT);
 if(!cancelled)m.resolved++;
 m.incident=null;
 const interval=effectivePolicy(p,'maintenance').interval;
 m.nextIncidentAt=s.tick+interval+(hash(p.id)%32);
 s.version++;
}
// One actionable incident per company, so the player is not overwhelmed.
// Customer complaints originate exclusively in actual reviews; other issues
// affect physically usable, open routes and never strand a booked tourist.
export function advanceManagement(s,physical,random){
 for(const p of s.players){
  const m=p.management;if(!m)continue;
  const issue=m.incident;
  if(issue){
   if(!s.routes.some(r=>r.id===issue.route&&r.owner===p.id))archive(s,p,issue,true);
   else if(issue.status==='repair'&&s.tick>=issue.until)archive(s,p,issue);
   continue;
  }
  if(s.tick<m.nextIncidentAt||(p.stats?.visits??0)<3)continue;
  const open=s.routes.filter(r=>r.owner===p.id&&managementOpen(s,r)&&!activeEvent(s,r)&&physical(r));
  if(!open.length){m.nextIncidentAt=s.tick+16;continue;}
  // Recent low ratings are handled once; never rewrite or invent reviews.
  const complaint=open.flatMap(r=>(s.reviews?.[r.id]?.recent||[]).filter(q=>q.stars<=2&&q.visitor>m.lastComplaintVisitor).map(q=>({r,q}))).sort((a,b)=>b.q.visitor-a.q.visitor)[0];
  const salt=hash(p.id),roll=random(s.demandSeed??1,s.tick,salt),route=complaint?.r||open[Math.floor(roll*open.length)];
  const type=complaint?'complaint':random(s.demandSeed??1,s.tick,salt+1)<.5?'equipment':'trail';
  if(complaint)m.lastComplaintVisitor=complaint.q.visitor;
  m.incident={id:s.nextId++,route:route.id,routeType:route.type,location:route.path[0],type,status:'open',created:s.tick,...(complaint?{stars:complaint.q.stars,reason:complaint.q.reason,visitor:complaint.q.visitor}:{})};
  s.version++;
 }
}
export function managementAction(s,p,a){
 const m=ensure(p,s.tick);
 if(a.kind==='managementPolicy'){
  const spec=Object.hasOwn(POLICIES,a.policy)?POLICIES[a.policy]:null;
  if(!spec||!Number.isInteger(a.level)||a.level<0||a.level>=spec.levels.length)throw Error('Neplatné nastavení provozu.');
  const oldInterval=effectivePolicy(p,'maintenance').interval;
  m.policies[a.policy]=a.level;
  m.suspended=selectedPolicyCost(p)>p.cash;
  adjustMaintenanceSchedule(s,p,oldInterval);
  return;
 }
 if(a.kind==='managementDispatch'){
  const b=s.buildings.find(b=>b.id===a.depotId&&b.type==='depot'&&b.owner===p.id);
  if(!b)throw Error('Režim svozu může měnit jen majitel depa.');
  if(!Object.hasOwn(DISPATCH_MODES,a.mode))throw Error('Neplatný režim svozu.');
  b.dispatchMode=a.mode;return;
 }
 if(a.kind==='managementRoute'){
  const r=s.routes.find(r=>r.id===a.routeId&&r.owner===p.id);
  if(!r||typeof a.paused!=='boolean')throw Error('Trasu může spravovat jen její majitel.');
  if(a.paused&&activeEvent(s,r))throw Error('Nelze pozastavit trasu během sportovní akce.');
  r.paused=a.paused;return;
 }
 if(a.kind==='managementResolve'){
  const i=m.incident;
  if(!i||i.id!==a.incidentId||i.status!=='open'||!s.routes.some(r=>r.id===i.route&&r.owner===p.id))throw Error('Incident již není k dispozici.');
  const option=INCIDENTS[i.type].options.find(o=>o.id===a.option);
  if(!option)throw Error('Neplatné řešení incidentu.');
  payPolicyOrIncident(p,m,option.cost);
  i.status='repair';i.option=option.id;i.cost=option.cost;i.started=s.tick;i.until=s.tick+option.ticks;return;
 }
 throw Error('Neznámá akce managementu.');
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Math.round(v).toLocaleString('cs-CZ')+' Kč';
const sec=t=>Math.max(0,Math.ceil(t*.5))+' s';
const buttons=(choices,value,attr)=>'<div class="manage-choices">'+choices.map(([key,name])=>'<button type="button" class="'+(key===value?'selected':'')+'" aria-pressed="'+String(key===value)+'" '+attr(key)+'>'+esc(name)+'</button>').join('')+'</div>';
export function managementHtml(s,p,section,routeName,coords,routeStatus,busLabels){
 if(!p)return '';
 const m=p.management||newManagement(s.tick),cost=selectedPolicyCost(p),issue=m.incident,
  tabs=[['operations','Provoz'],['incidents','Incidenty'+(issue?' •':'')],['transport','Svoz'],['routes','Trasy'],['bank','Banka']];
 let html='<div class="panel-title">Management</div>'+buttons(tabs,section,key=>'data-management-section="'+key+'"');
 if(section==='operations'){
  if(p.cash<500||p.bank?.loan)html+='<button class="manage-card manage-action '+(p.cash<500?'manage-alert':'')+'" data-management-section="bank"><span>'+(p.cash<500?'Dochází hotovost · Banka':'Bankovní úvěr')+'</span><b>'+(p.bank?.loan?money(loanRemaining(p.bank.loan)):'Otevřít')+'</b></button>';
  html+='<div class="manage-card manage-summary"><b>'+money(cost)+' / 4 s</b><small>Rozpočet provozu navíc k běžné údržbě (částky v Kč). Uhrazeno celkem '+money(m.spent)+'.</small>'+(m.suspended?'<small class="manage-warning">Nedostatek peněz – placené bonusy pozastaveny.</small>':'')+(issue?'<button class="manage-action manage-alert" data-management-section="incidents">Nevyřešený incident: '+esc(INCIDENTS[issue.type].name)+'</button>':'')+'</div>';
  for(const [key,policy] of Object.entries(POLICIES)){
   const current=policy.levels[level(p,key)];
   html+='<article class="manage-card"><div class="manage-row"><b>'+policy.name+'</b><strong>'+money(current.cost)+'/4 s</strong></div>'+buttons(policy.levels.map((o,i)=>[i,o.name+' · '+o.cost]),level(p,key),i=>'data-management-action="managementPolicy" data-policy="'+key+'" data-level="'+i+'"')+'<small>'+esc(current.desc)+'</small></article>';
  }
  html+='<div class="guide">Placená nastavení se uplatní, až máš alespoň jednu trasu. Vyšší propagace nezaručuje plnou obsazenost.</div>';
 }else if(section==='bank'){
  html+=bankHtml(p,s.day);
 }else if(section==='incidents'){
  if(!issue)html+='<article class="manage-card"><b>Žádný otevřený incident</b><small>Po prvních návštěvnících mohou nastat závady a skutečné stížnosti. Preventivní údržba prodlužuje interval závad.</small></article>';
  else{
   const spec=INCIDENTS[issue.type],r=s.routes.find(r=>r.id===issue.route);
   html+='<article class="manage-card incident-card"><div class="manage-row"><b>'+esc(spec.name)+'</b><span class="manage-warning">'+(issue.status==='repair'?'Řeší se':'Vyžaduje řešení')+'</span></div><small>'+esc(routeName(issue.routeType))+' · '+coords(issue.location).map(x=>x+1).join(' / ')+'</small><button class="manage-locate" data-management-locate="'+issue.location+'">⌖ Najít na mapě</button><small>'+esc(spec.desc)+'</small>'+(issue.reason?'<small class="manage-review">Recenze '+issue.stars+'/5: '+esc(issue.reason)+'</small>':'');
   if(issue.status==='repair'){
    const option=spec.options.find(x=>x.id===issue.option),fraction=Math.max(0,Math.min(1,(s.tick-issue.started)/Math.max(1,issue.until-issue.started)));
    html+='<div class="manage-row"><span>'+esc(option.name)+'</span><b>'+sec(issue.until-s.tick)+'</b></div><div class="manage-progress"><i style="width:'+Math.round(fraction*100)+'%"></i></div>';
   }else if(r)html+=spec.options.map(o=>'<button class="manage-action" data-management-action="managementResolve" data-incident="'+issue.id+'" data-option="'+o.id+'" '+(p.cash<o.cost?'disabled':'')+'><span>'+esc(o.name)+'</span><b>'+money(o.cost)+' · '+sec(o.ticks)+'</b></button>').join('');
   html+='</article>';
  }
  html+='<div class="panel-title">Vyřešeno celkem: '+m.resolved+'</div>'+m.history.map(i=>'<article class="manage-card"><b>'+esc(INCIDENTS[i.type].name)+'</b><small>'+esc(routeName(i.routeType))+' · '+(i.status==='cancelled'?'Trasa odstraněna':'Vyřešeno · '+money(i.cost??0))+'</small></article>').join('');
 }else if(section==='transport'){
  const depots=s.buildings.filter(b=>b.owner===p.id&&b.type==='depot');
  if(!depots.length)html+='<div class="guide">Postav dopravní depo pro řízení svozu vodáků nebo zipline.</div>';
  for(const b of depots){
   const bus=s.shuttles.find(q=>q.depot===b.id),queue=s.tourists.filter(t=>t.phase==='waiting'&&t.plan.depot===b.id),longest=Math.max(0,...queue.map(t=>s.tick-t.waitSince)),metrics=bus?.metrics||{},selected=dispatchMode(b);
   html+='<article class="manage-card"><div class="manage-row"><b>Depo '+coords(b.i).map(x=>x+1).join(' / ')+'</b><small>'+esc(busLabels[bus?.phase||'idle'])+'</small></div><div class="manage-row"><span>Čeká '+queue.length+' · ve voze '+(bus?.passengers.length||0)+'/4</span><strong class="'+(longest>=20?'manage-warning':'')+'">nejdéle '+sec(longest)+'</strong></div><small>Průměr od zastávky po nástup: '+(metrics.boarded?sec(metrics.waitTicks/metrics.boarded):'—')+' · maximum '+(metrics.boarded?sec(metrics.maxWait):'—')+'</small>'+buttons(Object.entries(DISPATCH_MODES).map(([k,v])=>[k,v.name]),selected,key=>'data-management-action="managementDispatch" data-depot="'+b.id+'" data-mode="'+key+'"')+'<small>'+esc(DISPATCH_MODES[selected].desc)+'</small></article>';
  }
 }else if(section==='routes'){
  const routes=s.routes.filter(r=>r.owner===p.id);
  if(!routes.length)html+='<div class="guide">Zde budeš moci dočasně uzavřít jednotlivé atrakce.</div>';
  for(const r of routes){
   const status=routeStatus(r),paused=!!r.paused,event=activeEvent(s,r);
   html+='<article class="manage-card"><div class="manage-row"><b>'+esc(routeName(r.type))+'</b><small>'+coords(r.path[0]).map(x=>x+1).join(' / ')+'</small></div><small>'+esc(status.reason)+' · '+status.visitors+' návštěvníků</small><button class="manage-locate" data-management-locate="'+r.path[0]+'">⌖ Najít na mapě</button><button class="manage-action" data-management-action="managementRoute" data-route="'+r.id+'" data-paused="'+(!paused)+'" '+(event&&!paused?'disabled':'')+'>'+ (paused?'Obnovit rezervace':'Pozastavit nové rezervace')+'</button></article>';
  }
  html+='<div class="guide">Už přijatí hosté dokončí výlet. Pozastavení nezruší technický incident ani běžné náklady.</div>';
 }
 return html;
}
