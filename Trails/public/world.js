import {collectLoan} from './bank.js';
import {managementOpen,managementReason,incidentDemandFactor,marketingFactor,serviceFactor,chargePolicies,advanceManagement,dispatchMode} from './management.js';
export const N=66;
export const MAP_SIZES=[60,84,100];
export const DEFAULT_MAP_SIZE=84;
export const MONUMENTS={
 lookout:{name:'Rozhledna',cost:500,icon:'♜',color:'#e4c28e',unlock:30,bonus:.10,radius:8},
 viewdeck:{name:'Vyhlídková plošina',cost:900,icon:'◭',color:'#a9ddc9',unlock:75,bonus:.15,radius:10},
 windmill:{name:'Větrný mlýn',cost:1500,icon:'✣',color:'#f0d7ae',unlock:150,bonus:.20,radius:12},
 mountainTower:{name:'Horská věž',cost:2300,icon:'♜',color:'#d2c4fa',unlock:300,bonus:.25,radius:14}
};
for(const m of Object.values(MONUMENTS))m.desc='+'+Math.round(m.bonus*100)+' % zájem v okruhu '+m.radius+' polí.';
export const TYPES={
 ...MONUMENTS,
 office:{name:'Cestovní kancelář',cost:900,icon:'✦',color:'#f4b65b',desc:'Přitahuje turisty a zvyšuje návštěvnost vlastních tras.'},
 boat:{name:'Půjčovna lodí',cost:650,icon:'≈',color:'#44bfeb',desc:'Postav ji u řeky nebo jezera.'},
 bike:{name:'Půjčovna kol',cost:550,icon:'◉',color:'#e4ae4f',desc:'Půjčuje kola pro okruhy i downhill. Pro downhill ji postav dole u lanovky.'},
 ski:{name:'Půjčovna lyží',cost:800,icon:'❄',color:'#b8dcff',desc:'Postav dole u parkoviště a dolní stanice lanovky.'},
 parking:{name:'Parkoviště (4 místa)',cost:320,icon:'P',color:'#b8ccd2',desc:'Musí sousedit se silnicí; do 5,2 pole od zázemí.'},
 depot:{name:'Dopravní depo',cost:850,icon:'▣',color:'#f9ba63',desc:'4 místa; do 7 polí od zázemí a 6,2 od parkoviště.'},
 pickup:{name:'Svozová zastávka',cost:240,icon:'⚑',color:'#ffd59a',desc:'U silnice, do 4,2 pole od konce řeky nebo zipline.'},
 expedition:{name:'Expediční základna',cost:700,icon:'⚑',color:'#f4c97b',desc:'Jeden průvodce, až čtyři turisté. Postav u nástupu expedice a parkoviště.'},
 zipline:{name:'Zázemí zipline',cost:660,icon:'↘',color:'#dda06d',desc:'Vstupné a výbava. U startu zipline nebo dole u lanovky, parkoviště a depa.'},
 lodge:{name:'Penzion',cost:780,icon:'⌂',color:'#de9bcf',desc:'Ubytování zvyšuje návštěvnost.'}
};
export const ROUTES={
 boat:{name:'Vodácká trasa',cost:36,price:180,color:'#53dcff',desc:'Vyber začátek a konec na stejné řece po proudu.'},
 lake:{name:'Projížďka po jezeře',cost:23,price:135,icon:'◒',color:'#65e6cb',desc:'Vyber nástup u břehu a bod na stejném jezeře. Loď se vrátí do půjčovny bez svozu.'},
 bike:{name:'Cyklostezka (okruh)',cost:25,price:145,color:'#e9ae77',desc:'Vyber start u půjčovny a vzdálený bod. Hra automaticky vytvoří uzavřený okruh.'},
 expedition:{name:'Vedená expedice',cost:22,price:240,icon:'⚑',color:'#ebcf72',desc:'Vyber start u expediční základny a cíl. Skupina s průvodcem se vrátí stejnou cestou.'},
 ski:{name:'Sjezdovka',cost:32,price:210,color:'#e6f4ff',desc:'Vyber body na sněhu shora dolů; nahoru vozí lyžaře lanovka.'},
 zipline:{name:'Zipline',cost:58,price:245,icon:'↘',color:'#f1ca68',desc:'Natáhni lano z vyššího bodu do nižšího (5–30 polí). Zázemí a depo u startu nebo dolní stanice lanovky; zastávka u dojezdu.'},
 downhill:{name:'Downhill MTB',cost:35,price:195,icon:'◉',color:'#d89161',desc:'Horská cyklojízda shora dolů. Půjčovna kol, parkoviště a lanovka dole.'}
};
export const SPORT_EVENTS={
 bike:{name:'Cyklistický závod',icon:'🏁',color:'#f1bc49',cost:320,fee:80,boost:2.4,race:true},
 boat:{name:'Vodácký festival',icon:'⚑',color:'#55d6e8',cost:380,fee:90,boost:2.5,race:false},
 ski:{name:'Lyžařský pohár',icon:'🏆',color:'#bd9af6',cost:450,fee:110,boost:2.5,race:true},
 downhill:{name:'Downhill Cup',icon:'🏁',color:'#e4a36f',cost:380,fee:95,boost:2.4,race:true}
};
export const EVENT_DURATION=256,EVENT_COOLDOWN=64,EVENT_HISTORY_LIMIT=5;
export const sportEventType=type=>type==='lake'?'boat':Object.hasOwn(SPORT_EVENTS,type)?type:null;
export function sportEventForRoute(s,r){
 return (s.events||[]).find(e=>e.route===r.id&&e.status==='active'&&s.tick<e.endTick);
}
export function eventBuildReason(s,r,owner){
 if(!r||r.owner!==owner)return 'Akci může pořádat jen majitel trasy.';
 if(!sportEventType(r.type))return 'Tady nelze pořádat sportovní akci.';
 if((s.events||[]).some(e=>e.route===r.id&&(e.status==='active'||e.status==='closing')))return 'Na trase už probíhá akce.';
 const cooldown=s.eventCooldowns?.[r.id]??0;
 if(s.tick<cooldown)return 'Další akci lze uspořádat po jednom herním dni.';
 if(!routeActive(s,r))return 'Nejdřív zprovozni trasu a její zázemí.';
 if((s.players.find(p=>p.id===owner)?.cash??0)<SPORT_EVENTS[sportEventType(r.type)].cost)return 'Nedostatek peněz.';
 return '';
}
export function startSportEvent(s,p,routeId){
 const r=s.routes.find(r=>r.id===routeId),why=eventBuildReason(s,r,p.id);
 if(why)throw Error(why);
 const type=sportEventType(r.type),spec=SPORT_EVENTS[type];
 p.cash-=spec.cost;p.periodIncome=(p.periodIncome||0)-spec.cost;
 p.sportEvents=(p.sportEvents||0)+1;p.sportEventCost=(p.sportEventCost||0)+spec.cost;
 // Active and closing events are separate from the bounded history.
 s.events??=[];
 const e={id:s.nextId++,route:r.id,owner:p.id,type,routeType:r.type,startTick:s.tick,endTick:s.tick+EVENT_DURATION,status:'active',cost:spec.cost,fee:spec.fee,booked:0,paid:0,completed:0,revenue:0,results:[],reviews:0,stars:0};
 s.events.push(e);return e;
}
// Keep only the most recent completed/cancelled events per owner. The
// cooldown is independent of the archive and expires automatically, so deleting
// an old result never allows an immediate repeat event.
export function recentSportEvents(s,owner){
 return (s.events||[]).filter(e=>e.owner===owner&&['finished','cancelled'].includes(e.status))
  .sort((a,b)=>(b.finishedTick??b.endTick)-(a.finishedTick??a.endTick)||b.id-a.id).slice(0,EVENT_HISTORY_LIMIT);
}
function trimSportEvents(s){
 const events=s.events||[],owners=new Set(events.map(e=>e.owner)),keep=new Set();
 for(const owner of owners)for(const e of recentSportEvents(s,owner))keep.add(e.id);
 s.events=events.filter(e=>['active','closing'].includes(e.status)||keep.has(e.id));
}
export function updateSportEvents(s,water=flow(s)){
 const cooldowns=s.eventCooldowns??={};
 for(const [id,until] of Object.entries(cooldowns))if(s.tick>=until||!s.routes.some(r=>r.id===Number(id)))delete cooldowns[id];
 let changed=false;
 for(const e of s.events||[]){
  if(!['active','closing'].includes(e.status))continue;
  const r=s.routes.find(r=>r.id===e.route&&r.owner===e.owner);
  if(!r||!routeActive(s,r,water)){
   e.status='cancelled';e.finishedTick=s.tick;changed=true;
   if(r)cooldowns[e.route]=s.tick+EVENT_COOLDOWN;
   continue;
  }
  if(s.tick>=e.endTick)e.status='closing';
  if(e.status==='closing'&&!s.tourists.some(t=>t.eventId===e.id&&!t.eventCompleted)){
   e.status='finished';e.finishedTick=s.tick;cooldowns[e.route]=s.tick+EVENT_COOLDOWN;changed=true;
  }
 }
 if(changed)trimSportEvents(s);
}
function paySportEntry(s,p,t,earns){
 if(!t.eventId||t.eventPaid)return;
 const e=s.events.find(e=>e.id===t.eventId&&['active','closing'].includes(e.status));if(!e)return;
 t.eventPaid=true;e.paid++;e.revenue+=e.fee;income(s,p,e.fee,earns);
 p.sportEventRevenue=(p.sportEventRevenue||0)+e.fee;p.sportEventParticipants=(p.sportEventParticipants||0)+1;
}
function finishSportEntry(s,p,t){
 if(!t.eventPaid||t.eventCompleted)return;
 const e=s.events.find(e=>e.id===t.eventId&&['active','closing'].includes(e.status));if(!e)return;
 t.eventCompleted=true;e.completed++;
 p.sportEventCompleted=(p.sportEventCompleted||0)+1;
 if(SPORT_EVENTS[e.type].race){
  const seconds=Math.max(.1,(s.tick-t.eventStartTick-Math.max(0,t.progress-(t.path.length-1))/touristSpeed(t))*.5);
  e.results.push({bib:t.eventBib,seconds:Math.round(seconds*100)/100});
  e.results.sort((a,b)=>a.seconds-b.seconds||a.bib-b.bib);e.results.length=Math.min(3,e.results.length);
 }
}
export const ROAD={name:'Silnice / most',cost:20,icon:'▰',color:'#c6d0cf',desc:'Připoj dolní hlavní silnici k parkovišti.'};
export const LIFT={name:'Lanovka',cost:55,baseCost:350,icon:'⇧',color:'#f9e3b4',desc:'Postav zdola nahoru. Jedna lanovka obslouží více blízkých tratí.'};
export const LIFT_CAPACITY=4,LIFT_FEE=75,LIFT_SPEED=.68;
export const PARK_CAPACITY=4;
// Distances are in map cells, not vehicle capacity. All vehicle pads still
// require an actual road connection, and passengers need walkable access.
export const ACCESS=Object.freeze({
 rentalRoute:4.2,parkingRental:5.2,depotRental:7,depotParking:6.2,pickupFinish:4.2,
 liftRoute:4.2,liftRental:4.5,liftParking:6.2,ziplineLiftTop:3.2
});
export const EXPEDITION_CAPACITY=4,EXPEDITION_WAIT=30,EXPEDITION_COST=40,EXPEDITION_SPEED=.72;
export const SHUTTLE_CAPACITY=4,SHUTTLE_FEE=65,SHUTTLE_COST=15,SHUTTLE_SPEED=1.35;
export const SHUTTLE_LABELS={idle:'Připraven v depu',outbound:'Jede pro turisty',loading:'Nastupují turisté',turning:'Otáčí se na odjezd',returning:'Sváží turisty do depa',unloading:'Turisté vystupují'};
export const ZIPLINE_MIN_LENGTH=5,ZIPLINE_MAX_LENGTH=30,ZIPLINE_MIN_DROP=1.2,ZIPLINE_CABLE_HEIGHT=1.65;
export const usesShuttle=type=>type==='boat'||type==='zipline';
export const usesLift=type=>type==='ski'||type==='downhill';
export const rentalBase=r=>usesLift(r.type)?r.path.at(-1):r.path[0];
export const GATE_Z=N-3;
export const COLOR=['#f5ba66','#63d4e5','#f18ab3','#a9dc76','#be9bff','#ff856a'];
export const idx=(x,z,size=N)=>z*size+x;
export const coords=(i,size=N)=>[i%size,Math.floor(i/size)];
export const inside=(x,z,size=N)=>x>=0&&z>=0&&x<size&&z<size;
const geometries=new Map();
export function geometry(s=N){
 const n=typeof s==='number'?s:(s?.size??N);
 if(!geometries.has(n))geometries.set(n,{
  N:n,mid:(n-1)/2,GATE_Z:n-3,idx:(x,z)=>idx(x,z,n),coords:i=>coords(i,n),inside:(x,z)=>inside(x,z,n),
  dist:(a,b)=>dist(a,b,n),neighbors:(i,diag=true)=>neighbors(i,diag,n),publicRoad:()=>publicRoad(n)
 });
 return geometries.get(n);
}
export const round=v=>Math.round(v*100)/100;
export const snowline=s=>s.snowline??9.3;
export const elevation=(s,i)=>s.heights[i];
export const snowy=(s,i)=>s.heights[i]>=snowline(s);
export const dist=(a,b,size=N)=>{let [x,z]=coords(a,size),[u,v]=coords(b,size);return Math.hypot(x-u,z-v)};
export function valley(z){return 29+3.1*Math.sin((z-9)*.145)+1.4*Math.sin((z-9)*.31)}
// Four landscape families, each with a differently placed headwater. A
// seeded river corridor still drains into the southern road-accessible belt.
const smoothstep=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function generatedShape(seed){
 let k=0;const rand=()=>randomUnit(seed,++k,137),between=(a,b)=>a+(b-a)*rand();
 const style=Math.floor(rand()*4),side=rand()<.5?-1:1;
 // North valleys, a central crater mountain, an off-centre massif, and
 // rolling mountain chains. The headwater need not be at the top edge.
 const startZ=style===0?between(1,9):style===1?between(25,34):style===2?between(14,32):between(11,26);
 const startX=style===1?between(25,40):style===2?(side<0?between(9,18):between(47,56)):between(15,50);
 const lakeZ=between(Math.max(32,startZ+12),49),outletX=between(12,53);
 const knots=[{z:0,x:startX},{z:startZ,x:startX},
  {z:startZ+(lakeZ-startZ)*.38,x:Math.max(8,Math.min(57,startX+between(-18,18)))},
  {z:lakeZ,x:between(14,51)},{z:54,x:outletX},{z:65,x:outletX+between(-4,4)}];
 const center=z=>{
  z=Math.max(0,Math.min(65,z));
  const j=knots.findIndex((p,i)=>i<knots.length-1&&z<=knots[i+1].z);
  const a=knots[j],b=knots[j+1];
  return a.x+(b.x-a.x)*smoothstep((z-a.z)/(b.z-a.z));
 };
 const peaks=[];
 if(style===1){
  // Isolated volcanic cone with a shallow summit crater, no lava. Its
  // source is below the snowy summit, on the southern/lateral slope.
  peaks.push({x:startX+side*6,z:startZ-7,rx:between(12,17),rz:between(12,17),h:between(13,16),cone:true});
 }else if(style===2){
  peaks.push({x:startX-side*5,z:startZ-5,rx:between(10,16),rz:between(12,17),h:between(11,15)});
 }
 const count=style===1?3:style===2?5:style===3?8:7;
 for(let i=0;i<count;i++){
  const z=style===0?between(0,35):between(3,47),dir=i%2?1:-1;
  const x=style===0?Math.max(3,Math.min(62,center(z)+dir*between(9,24))):between(5,60);
  peaks.push({x,z,rx:between(5,13),rz:between(5,13),h:between(style===1?2:4,style===1?5:9)});
 }
 const lakes=[{z:lakeZ,rx:between(4.5,8),rz:between(3.2,5.3),depth:between(2.7,3.8)}];
 if(lakeZ-startZ>23&&rand()>.5)lakes.push({z:between(startZ+7,lakeZ-10),rx:between(3.5,6.2),rz:between(2.8,4.2),depth:between(2.4,3.1)});
 return {center,peaks,lakes,startX,startZ,phase:between(0,6.28),phase2:between(0,6.28),bank:between(1.05,1.45),style};
}
function generatedTerrain(size,seed){
 const shape=generatedShape(seed),h=[],scale=(N-1)/(size-1);
 const grade=z=>{const start=shape.style===0?8.1:6.5;return start-(start-.95)*Math.max(0,z-shape.startZ)/(56-shape.startZ);};
 const basinAt=(d,z)=>shape.lakes.reduce((sum,l)=>sum+l.depth*Math.exp(-((d/l.rx)**2+((z-l.z)/l.rz)**2)),0);
 const outletAt=z=>.83-.052*Math.max(0,z-54);
 for(let row=0;row<size;row++)for(let col=0;col<size;col++){
  const z=row*scale,x=col*scale,d=x-shape.center(z),delta=z-shape.startZ;
  const channelMask=Math.exp(-d*d/2.5),corridor=smoothstep((delta+4)/4);
  const river=grade(z);
  const bank=shape.bank*(1-Math.exp(-d*d/13));
  const hills=shape.peaks.reduce((sum,p)=>{
   const r=Math.hypot((x-p.x)/p.rx,(z-p.z)/p.rz);
   return sum+(p.cone?p.h*Math.max(0,1-(Math.hypot(r,.08)-.08)*.78)**1.5-4.5*Math.exp(-((r/.16)**2)):p.h*Math.exp(-r*r));
  },0);
  const relief=Math.min(17,hills),cut=1-corridor*Math.exp(-d*d/25);
  const noise=(.47*Math.sin(x*.29+z*.22+shape.phase)+.25*Math.cos(x*.65-z*.42+shape.phase2))*(1-channelMask*corridor);
  const basin=basinAt(d,z);
  // Before the source, blend into freely positioned hills and lowlands.
  // Downstream a continuous gradient and raised banks keep water in a
  // coherent valley instead of leaking across a random saddle.
  // The rising headwater apron fades for many cells at different widths
  // across the map, so an inland source never produces a straight wall.
  const apron=19+6*Math.sin(x*.14+shape.phase)+4*Math.cos(x*.27+shape.phase2);
  const baseBlend=smoothstep((delta+apron)/apron);
  const base=(2.0+.55*Math.sin(x*.12+shape.phase)+.35*Math.cos(z*.13))*(1-baseBlend)+(river+bank)*baseBlend;
  const headwall=2.2*Math.exp(-(((delta+2.6)/1.8)**2+(d/7)**2));
  let y=base+relief*cut+noise-.48*channelMask*corridor-basin+headwall;
  const edge=smoothstep((z-53)/8),outlet=outletAt(z);
  const low=outlet+1.12*(1-Math.exp(-d*d/4.5))+.15*Math.sin(x*.19+shape.phase)*(1-channelMask);
  y=y*(1-edge)+low*edge;
  h.push(round(Math.max(.12,Math.min(24,y))));
 }
 // Rasterize the same meandering channel continuously even at the
 // smallest map size, where steep lateral bends can jump several cells
 // in a single row. The carved bed follows the grade and lake basins.
 const row0=Math.max(1,Math.ceil(shape.startZ/scale)),colAt=row=>Math.round(shape.center(row*scale)/scale);
 let prev=colAt(row0);
 for(let row=row0;row<size;row++){
  const col=colAt(row),z=row*scale,edge=smoothstep((z-53)/8);
  const bed=Math.max(.12,(grade(z)-.50-basinAt(0,z))*(1-edge)+outletAt(z)*edge);
  const steps=Math.max(1,Math.abs(col-prev));
  for(let j=0;j<=steps;j++){const x=Math.round(prev+(col-prev)*j/steps),i=idx(x,row,size);h[i]=round(Math.min(h[i],bed));}
  prev=col;
 }
 return h;
}
function springCell(size,seed){
 const scale=(N-1)/(size-1);
 if(seed===null)return idx(Math.round(valley(scale)/scale),1,size);
 const shape=generatedShape(seed),row=Math.max(1,Math.ceil(shape.startZ/scale));
 return idx(Math.round(shape.center(row*scale)/scale),row,size);
}
export function terrain(size=N,seed=null){
 if(seed!==null)return generatedTerrain(size,seed);
 let heights=[],scale=(N-1)/(size-1);
 for(let row=0;row<size;row++)for(let col=0;col<size;col++){
  const x=col*scale,z=row*scale;
  const ox=x-9,oz=z-9,d=x-valley(z), altitude=1.5+(41-oz)*.174;
  const ridge=Math.max(0,1-oz/51)*(5.2*Math.exp(-((d+12)**2)/43)+6.8*Math.exp(-((d-12)**2)/40));
  // Two broad mountain shoulders extend the snowy slopes southwards.
  // The eastern shoulder is shorter to leave more room above the lake.
  const mountainShoulders=(4.5*Math.exp(-(((d-17)/8.5)**2+((z-31)/10.5)**2))
      +3.15*Math.exp(-(((d+21)/7.5)**2+((z-30)/10.5)**2)))*(1-Math.exp(-d*d/60));
  const rough=(.42*Math.sin(ox*.81+oz*.37)+.33*Math.cos(oz*.75-ox*.24))*(.2+Math.min(1,Math.abs(d)/4));
  // The classic lake lies farther downstream and opens to the map edge.
  const basin=2.25*Math.exp(-(((x-29)/5.0)**2+((z-58)/6.3)**2));
  // A wider, deeper gorge approaches the lake; fade out before the lake's
  // spill elevation so the upstream river still runs downhill.
  const gorge=.60*smoothstep((z-28)/8)*(1-smoothstep((z-39)/7))*Math.exp(-d*d/23);
  const channel=-.8*Math.exp(-(d*d)/2.3);
  // The southern belt provides dry building land around the lake.
  // Its central depression is excavated below the highway.
  const outlet=.76-.064*Math.max(0,z-57);
  const channelX=26.2+.22*Math.max(0,z-54);
  const bank=outlet+.90*(1-Math.exp(-((x-channelX)**2)/3.2));
  const oldFloor=.12+(bank-.12)*smoothstep((z-55.7)/1.8);
  const away=smoothstep((Math.abs(x-channelX)-7)/5);
  const transition=smoothstep((z-52.6-1.0*Math.sin(x*.17)-.55*Math.cos(x*.31))/4.1);
  const rolls=(.30*Math.sin(x*.24+z*.30)+.19*Math.cos(x*.39-z*.29)+.15*Math.sin(z*.55+x*.13))*smoothstep((z-53)/4);
  const rollingFloor=.12+(bank-.12+rolls)*transition;
  const floor=oldFloor*(1-away)+rollingFloor*away;
  // Rounded foothills blend the basin's shoulders into the southern edge.
  // Leave the lakeshore and the highway approaches low and buildable.
  const foothills=(1.65*Math.exp(-(((x-8)/8)**2+((z-53)/7.5)**2))
      +1.95*Math.exp(-(((x-51)/10)**2+((z-52)/8)**2))
      +.75*Math.exp(-(((x-61)/7)**2+((z-58)/6)**2)))
      *smoothstep((Math.abs(x-channelX)-10)/9)*(1-.9*smoothstep((z-59)/6));
  // An open lake basin continues beyond the southern boundary. Blend its
  // broad low bed into the existing hill shoulders instead of cutting a wall.
  const lakeCenter=29+1.4*Math.sin((z-52)*.19);
  const excavate=smoothstep((z-49)/8)*(1-smoothstep((Math.abs(x-lakeCenter)-2.45)/5.1));
  const bed=.10+.04*Math.sin(x*.45+z*.28);
  const ground=Math.max(floor, altitude+ridge+mountainShoulders+rough-basin+channel-gorge)+foothills;
  heights.push(round(ground*(1-excavate)+bed*excavate));
 }
 return heights;
}
export function neighbors(i,diag=true,size=N){
 const [x,z]=coords(i,size),out=[];
 for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if((dx||dz)&&(diag||!dx||!dz)&&inside(x+dx,z+dz,size))out.push(idx(x+dx,z+dz,size));return out;
}
// Priority-flood drainage. A tiny hydraulic gradient always leads to the
// southern border; depressions fill up to their lowest spill altitude.
const hydroCache=new WeakMap();
class MinHeap {
 constructor(){this.a=[];}
 push(i,h){const a=this.a;let k=a.length;a.push([i,h]);while(k){let p=(k-1)>>1;if(a[p][1]<=h)break;a[k]=a[p];k=p;}a[k]=[i,h];}
 pop(){const a=this.a,top=a[0],last=a.pop();if(a.length){let k=0;while(k*2+1<a.length){let j=k*2+1;if(j+1<a.length&&a[j+1][1]<a[j][1])j++;if(a[j][1]>=last[1])break;a[k]=a[j];k=j;}a[k]=last;}return top;}
 get length(){return this.a.length;}
}
export function flow(s){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 const cached=hydroCache.get(s);if(cached&&cached.rev===(s.hydroRevision??0))return cached.result;
 const fill=new Float64Array(N*N).fill(Infinity),heap=new MinHeap();
 // The classic lake continues out of the playable area at a fixed water
 // level. Random worlds still drain naturally through their actual outlet.
 const downstream=s.mapSeed===null?.72:-Infinity;
 for(let x=0;x<N;x++){let i=idx(x,N-1);fill[i]=Math.max(s.heights[i],downstream);heap.push(i,fill[i]);}
 while(heap.length){
  const [i,h]=heap.pop();if(h!==fill[i])continue;
  for(const j of neighbors(i)){
   const v=Math.max(s.heights[j],h+.008*dist(i,j));
   if(v<fill[j]-1e-8){fill[j]=v;heap.push(j,v);}
  }
 }
 const rivers=[],wet=new Set(),lakes=[],surface=new Map();
 // Follow descending *water levels*, rather than stopping at a ground uphill.
 for(const start of s.springs){
  let p=[start],i=start;
  for(let n=0;n<N*N&&coords(i)[1]<N-1;n++){
   const h=fill[i],cand=neighbors(i).filter(j=>fill[j]<h-1e-7);
   if(!cand.length)break;
   cand.sort((a,b)=>(fill[a]-h)/dist(i,a)-(fill[b]-h)/dist(i,b)||coords(b)[1]-coords(a)[1]||a-b);
   i=cand[0];p.push(i);
  }
  rivers.push(p);for(const j of p){wet.add(j);surface.set(j,fill[j]+.105);}
 }
 const pooled=new Set();
 for(const p of rivers)for(const start of p){
  if(pooled.has(start)||fill[start]-s.heights[start]<.065)continue;
  const cells=[start];pooled.add(start);let level=fill[start];
  for(let k=0;k<cells.length;k++)for(const j of neighbors(cells[k],false)){
   if(pooled.has(j)||fill[j]-s.heights[j]<.065||Math.abs(fill[j]-fill[cells[k]])>.22)continue;
   pooled.add(j);cells.push(j);level=Math.max(level,fill[j]);
  }
  for(const j of cells){wet.add(j);surface.set(j,level+.105);}
  lakes.push({level:level+.075,cells});
 }
 const result={rivers,wet,lakes,surface,fill};
 hydroCache.set(s,{rev:s.hydroRevision??0,result});return result;
}
export function nearWater(s,i,r=2){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);const {wet}=flow(s);return [...wet].some(j=>dist(i,j)<=r);}
export function createWorld(demandSeed=0x5f3759df,{size=N,mapSeed=null}={}){if(size!==N&&!MAP_SIZES.includes(size))throw Error("Neplatná velikost mapy.");if(mapSeed!==null&&(!Number.isInteger(mapSeed)||mapSeed<0||mapSeed>0xffffffff))throw Error("Neplatné semínko mapy.");let heights=terrain(size,mapSeed);return {size,mapSeed,heights,demandSeed,reviews:{},springs:[springCell(size,mapSeed)],buildings:[],routes:[],roads:[],lifts:[],tourists:[],shuttles:[],players:[],day:1,tick:0,snowline:9.3,version:0,hydroRevision:0,nextId:1,events:[],eventCooldowns:{}};}
export const publicRoad=(size=N)=>Array.from({length:size},(_,x)=>idx(x,size-3,size));
export const isTour=r=>Object.hasOwn(ROUTES,r.type);
export function roadNetwork(s){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 const paths=[publicRoad(),...(s.roads||[]).map(r=>r.path)], graph=new Map();
 const link=(i,j)=>{if(!graph.has(i))graph.set(i,new Set());if(!graph.has(j))graph.set(j,new Set());graph.get(i).add(j);graph.get(j).add(i)};
 for(const p of paths)for(let k=1;k<p.length;k++)link(p[k-1],p[k]);
 return graph;
}
export function roadPath(s,a,b){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(a===b)return null;
 const blocked=new Set([...s.buildings.map(b=>b.i),...s.lifts.flatMap(l=>[l.bottom,l.top]),...ziplineStations(s)]);
 if(blocked.has(a)||blocked.has(b))return null;
 const water=flow(s),roads=roadNetwork(s),q=[a],costs=new Map([[a,0]]),prev=new Map(),visited=new Set();
 while(q.length){
  q.sort((u,v)=>costs.get(u)+dist(u,b)*.45-costs.get(v)-dist(v,b)*.45);let cur=q.shift();if(visited.has(cur))continue;visited.add(cur);
  if(cur===b){let p=[b];while(p[0]!==a)p.unshift(prev.get(p[0]));return p;}
  for(const j of neighbors(cur)){
   if(visited.has(j)||blocked.has(j))continue;
   const dh=Math.abs(s.heights[j]-s.heights[cur]);
   if(dh>1.45&&!roads.get(cur)?.has(j))continue;
   const c=costs.get(cur)+dist(cur,j)*(roads.get(cur)?.has(j)?.45:1)+(water.wet.has(j)?.9:0)+dh*.45;
   if(c<(costs.get(j)??Infinity)){costs.set(j,c);prev.set(j,cur);q.push(j);}
  }
 }
 return null;
}
export function roadToParking(s,parking,graph=roadNetwork(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 // BFS from end points of the public highway. A parking building connects only
 // through an immediately adjacent road tile.
 const gates=[idx(0,GATE_Z),idx(N-1,GATE_Z)],q=[...gates],prev=new Map(gates.map(g=>[g,null]));
 for(let k=0;k<q.length;k++){
  const i=q[k];if(dist(i,parking.i)<=1.42&&!flow(s).wet.has(parking.i)){
   let p=[i];while(prev.get(p[0])!==null)p.unshift(prev.get(p[0]));return [...p,parking.i];
  }
  for(const j of graph.get(i)||[])if(!prev.has(j)){prev.set(j,i);q.push(j);}
 }
 return null;
}
// A shuttle may only drive along linked road edges; the first/last segment
// connects the vehicle pad to the adjoining road.
export function roadBetween(s,a,b,graph=roadNetwork(s),water=flow(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(!a||!b||a.i===b.i||water.wet.has(a.i)||water.wet.has(b.i))return null;
 const origins=neighbors(a.i).filter(i=>graph.has(i)),ends=new Set(neighbors(b.i).filter(i=>graph.has(i)));
 if(!origins.length||!ends.size)return null;
 const q=[...origins],prev=new Map(origins.map(i=>[i,null]));
 for(let k=0;k<q.length;k++){
  const i=q[k];if(ends.has(i)){let p=[i];while(prev.get(p[0])!==null)p.unshift(prev.get(p[0]));return [a.i,...p,b.i];}
  for(const j of graph.get(i)||[])if(!prev.has(j)){prev.set(j,i);q.push(j);}
 }
 return null;
}
export function parkingUsed(s,id){return (s.tourists||[]).filter(t=>t.parking===id&&t.phase!=='carOut').length;}
export function refreshBoatRoutes(s){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 const water=flow(s);
 for(const r of s.routes.filter(r=>r.type==='boat')){
  const [a,b]=r.anchors||[r.path[0],r.path.at(-1)];let best=null,bestScore=Infinity;
  for(const p of water.rivers)for(let i=0;i<p.length-2;i++){
   const da=dist(a,p[i]);if(da>3||snowy(s,p[i]))continue;
   for(let j=i+2;j<p.length;j++){
    const db=dist(b,p[j]);if(db>3||snowy(s,p[j]))continue;
    const candidate=p.slice(i,j+1);if(candidate.length>55||candidate.some(x=>snowy(s,x)))continue;
    if(da+db<bestScore){bestScore=da+db;best=candidate;}
   }
  }
  if(best)r.path=best;
 }
 for(const r of s.routes.filter(r=>r.type==='lake'&&!lakeRouteValid(s,r.path,water))){
  const [a,b]=r.anchors||[r.path[0],r.path[Math.floor(r.path.length/2)]];const next=lakeLoop(s,a,b,water);if(next)r.path=next;
 }
}
export function canBuild(s,type,i,owner=null){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(!Object.hasOwn(TYPES,type))return 'Neznámá stavba.';
 if(!Number.isInteger(i)||i<0||i>=N*N)return 'Neplatné místo.';
 if(MONUMENTS[type]){const m=MONUMENTS[type],p=s.players.find(p=>p.id===owner);if((p?.stats?.visits??0)<m.unlock)return 'Odemkne se po '+m.unlock+' návštěvách.';if(s.buildings.some(b=>b.owner===owner&&b.type===type))return 'Tento monument už máš.';}
 if(s.buildings.some(b=>b.i===i))return 'Tady už stojí budova.';
 if(s.lifts.some(l=>l.bottom===i||l.top===i)||ziplineStations(s).includes(i))return 'Tady je stanice lanovky nebo zipline.';
 if(roadNetwork(s).has(i))return 'Na silnici nelze postavit budovu.';
 if(s.routes.some(r=>r.path.slice(1,-1).includes(i)))return 'Tady vede turistická trasa.';
 if(flow(s).wet.has(i))return 'Budovu nelze postavit přímo do řeky.';
 const slope=Math.max(...neighbors(i).map(j=>Math.abs(s.heights[i]-s.heights[j])));
 if(slope>2.7)return 'Příliš strmý svah. Uprav nejprve terén.';
 if(['parking','depot','pickup'].includes(type)){
  if(slope>1.4)return 'Tato stavba potřebuje rovnější terén.';
  if(!neighbors(i).some(j=>roadNetwork(s).has(j)))return 'Stavba musí přiléhat k silnici.';
 }
 if(type==='boat'&&!nearWater(s,i,2))return 'Půjčovna lodí musí být do 2 polí od vody.';
 if(type==='ski'&&s.heights[i]<snowline(s)-3.4)return 'Půjčovna lyží patří k úpatí zasněžených svahů.';
 return '';
}
export function liftPath(s,bottom,top){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(bottom===top||dist(bottom,top)<3||dist(bottom,top)>27)return null;
 if(s.heights[top]-s.heights[bottom]<.65)return null;
 const water=flow(s),roads=roadNetwork(s);
 if([bottom,top].some(i=>water.wet.has(i)||roads.has(i)||s.buildings.some(b=>b.i===i)||s.lifts.some(l=>l.bottom===i||l.top===i)||ziplineStations(s).includes(i)))return null;
 const [x,z]=coords(bottom),[u,v]=coords(top),steps=Math.max(Math.abs(u-x),Math.abs(v-z)),path=[];
 for(let k=0;k<=steps;k++){const i=idx(Math.round(x+(u-x)*k/steps),Math.round(z+(v-z)*k/steps));if(path.at(-1)!==i)path.push(i);}
 return path.length>=4?path:null;
}
export function liftCost(path){return LIFT.baseCost+path.length*LIFT.cost;}
export function liftValid(s,l,water=flow(s)){
 return l.path.length>=4&&!water.wet.has(l.bottom)&&!water.wet.has(l.top)&&s.heights[l.top]-s.heights[l.bottom]>=.65;
}
export function liftRiders(s,id){return s.tourists.filter(t=>t.phase==='liftRide'&&t.plan.lift===id).length;}
export function liftQueue(s,id){return s.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===id).length;}
// An undirected edge key for crossing and duplicate-edge checks.
const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
function crossingEdge(a,b,size=N){
 const {idx,coords}=geometry(size);
 const [x,z]=coords(a),[u,v]=coords(b);
 return x!==u&&z!==v?edgeKey(idx(x,v),idx(u,z)):null;
}
export function bikeLoopValid(path,size=N){
 const {dist}=geometry(size);
 if(!path||path.length<9||path[0]!==path.at(-1)||new Set(path.slice(0,-1)).size!==path.length-1)return false;
 const edges=new Set();
 for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k],crossing=crossingEdge(a,b,size);
  if(dist(a,b)>Math.SQRT2||a===b||edges.has(edgeKey(a,b))||(crossing&&edges.has(crossing)))return false;
  edges.add(edgeKey(a,b));
 }
 return true;
}
export const rentalType=type=>type==='lake'?'boat':type==='downhill'?'bike':type;
export const MIN_RENT_PRICE=0,MAX_RENT_PRICE=1500;
export const rentalProducts=type=>type==='boat'?['boat','lake']:type==='bike'?['bike','downhill']:['ski','expedition','zipline'].includes(type)?[type]:[];
export const defaultRentalPrices=type=>Object.fromEntries(rentalProducts(type).map(k=>[k,ROUTES[k].price]));
export function rentalPrice(s,type,id){
 const b=s.buildings.find(b=>b.id===id&&b.type===rentalType(type));
 const price=b?.prices?.[type];
 return Number.isInteger(price)&&price>=MIN_RENT_PRICE&&price<=MAX_RENT_PRICE?price:ROUTES[type].price;
}
export function routePriceRange(s,r,options=tripOptions(s,r)){
 const prices=[...new Set(options.map(o=>rentalPrice(s,r.type,o.rental)))].sort((a,b)=>a-b);
 return {min:prices[0]??ROUTES[r.type].price,max:prices.at(-1)??ROUTES[r.type].price};
}
export function transportFee(type,plan=null){
 return (usesShuttle(type)?SHUTTLE_FEE:0)+(usesLift(type)||plan?.lift!=null?LIFT_FEE:0);
}
export function tripTotalPrice(s,r,option){
 return rentalPrice(s,r.type,option.rental)+transportFee(r.type,option);
}
export function priceAppeal(type,price,plan=null){
 const fixed=transportFee(type);
 const ratio=(price+transportFee(type,plan))/(ROUTES[type].price+fixed);
 // Compare the entire trip cost, not just the rental. A free rental still
 // has limited demand; an expensive one remains possible but less appealing.
 return Math.max(.035,Math.min(2.7,Math.exp(-1.65*(ratio-1))));
}
export const demandType=type=>type==='lake'?'boat':type;
export function routeUnits(type,path){return type==='bike'||type==='lake'?path.length-1:path.length;}
export function lakeShore(s,i,water=flow(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 return water.lakes.some(l=>l.cells.includes(i))&&!snowy(s,i)&&neighbors(i).some(j=>!water.wet.has(j)&&!snowy(s,j)&&Math.abs(s.heights[j]-(water.surface.get(i)??s.heights[i]))<2.1);
}
export function lakeRouteValid(s,path,water=flow(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(!path||path.length<5||path.length>56||path[0]!==path.at(-1)||!lakeShore(s,path[0],water))return false;
 const lake=water.lakes.find(l=>l.cells.includes(path[0]));if(!lake)return false;
 const cells=new Set(lake.cells);
 return new Set(path).size>=3&&path.every(i=>cells.has(i)&&!snowy(s,i))&&path.slice(1).every((j,k)=>dist(path[k],j)===1);
}
function lakeLoop(s,a,b,water){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(!lakeShore(s,a,water)||dist(a,b)<2)return null;
 const lake=water.lakes.find(l=>l.cells.includes(a)&&l.cells.includes(b));if(!lake)return null;
 const cells=new Set(lake.cells.filter(i=>!snowy(s,i)));
 if(!cells.has(b))return null;
 function search(from,to,avoid=new Set(),edges=new Set()){
  const q=[from],seen=new Set(q),prev=new Map();
  for(let k=0;k<q.length;k++){
   const i=q[k];if(i===to){const p=[i];while(p[0]!==from)p.unshift(prev.get(p[0]));return p;}
   for(const j of neighbors(i,false)){if(!cells.has(j)||seen.has(j)||avoid.has(j)||edges.has(edgeKey(i,j)))continue;seen.add(j);prev.set(j,i);q.push(j);}
  }
  return null;
 }
 const out=search(a,b);if(!out)return null;
 const alternative=search(b,a,new Set(out.slice(1,-1)),new Set(out.slice(1).map((j,k)=>edgeKey(out[k],j))));
 const distinct=alternative?[...out,...alternative.slice(1)]:null;
 if(distinct&&lakeRouteValid(s,distinct,water))return distinct;
 const thereAndBack=[...out,...out.slice(0,-1).reverse()];
 return lakeRouteValid(s,thereAndBack,water)?thereAndBack:null;
}
function bikeLoop(s,a,b,water){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(dist(a,b)<4||dist(a,b)>23)return null;
 const blocked=new Set([...s.buildings.filter(q=>q.i!==a||q.type!=='bike').map(q=>q.i),...s.lifts.flatMap(l=>[l.bottom,l.top])]);
 const pass=i=>!blocked.has(i)&&!water.wet.has(i)&&!snowy(s,i);
 if(!pass(a)||!pass(b))return null;
 function find(from,to,avoid=new Set(),edges=new Set(),near=null){
  const q=[from],cost=new Map([[from,0]]),prev=new Map(),seen=new Set();
  while(q.length){
   q.sort((u,v)=>cost.get(u)+dist(u,to)-cost.get(v)-dist(v,to));const i=q.shift();if(seen.has(i))continue;seen.add(i);
   if(i===to){const p=[i];while(p[0]!==from)p.unshift(prev.get(p[0]));return p;}
   for(const j of neighbors(i)){
    if(seen.has(j)||avoid.has(j)||!pass(j)||Math.abs(s.heights[j]-s.heights[i])>1.05)continue;
    const crossing=crossingEdge(i,j,N);if(edges.has(edgeKey(i,j))||(crossing&&edges.has(crossing)))continue;
    const costNear=near&&j!==to?near[j]:0;
    const c=cost.get(i)+dist(i,j)+Math.abs(s.heights[j]-s.heights[i])*.6+costNear;
    if(c<(cost.get(j)??Infinity)){cost.set(j,c);prev.set(j,i);q.push(j);}
   }
  }
  return null;
 }
 const out=find(a,b);if(!out)return null;
 const avoid=new Set(out.slice(1,-1)),edges=new Set(out.slice(1).map((j,k)=>edgeKey(out[k],j)));
 // Prefer a distinct return through the surrounding countryside, not a U-turn
 // on the same road. Keep opposite diagonals from crossing the outbound leg.
 const near=new Float32Array(N*N);
 for(const i of out.slice(1,-1))for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
  const [x,z]=coords(i),u=x+dx,v=z+dz;if(!inside(u,v))continue;
  const j=idx(u,v),d=Math.hypot(dx,dz);near[j]=Math.max(near[j],Math.max(0,3.8-d)*1.1);
 }
 for(const bias of [near,null]){
  const back=find(b,a,avoid,edges,bias);if(!back)continue;
  const full=[...out,...back.slice(1)];
  if(full.length<=56&&bikeLoopValid(full,N))return full;
 }
 return null;
}
export function ziplineStations(s){return s.routes.filter(r=>r.type==='zipline').flatMap(r=>[r.path[0],r.path.at(-1)]);}
export function ziplineCableHeight(s,a,b,f){
 return s.heights[a]*(1-f)+s.heights[b]*f+ZIPLINE_CABLE_HEIGHT-.15*Math.sin(Math.PI*f);
}
function surfaceAt(s,x,z){
 const {N,idx}=geometry(s),ix=Math.min(N-2,Math.floor(x)),iz=Math.min(N-2,Math.floor(z)),fx=x-ix,fz=z-iz;
 const a=s.heights[idx(ix,iz)],b=s.heights[idx(ix+1,iz)],c=s.heights[idx(ix,iz+1)],d=s.heights[idx(ix+1,iz+1)];
 return fx>=fz?a+(b-a)*fx+(d-b)*fz:a+(d-c)*fx+(c-a)*fz;
}
function straightPath(s,a,b){
 const {coords,idx}=geometry(s),[x,z]=coords(a),[u,v]=coords(b),steps=Math.max(Math.abs(u-x),Math.abs(v-z)),path=[];
 for(let k=0;k<=steps;k++)path.push(idx(Math.round(x+(u-x)*k/steps),Math.round(z+(v-z)*k/steps)));
 return path;
}
export function ziplineValid(s,path,water=flow(s)){
 const {coords,dist,idx}=geometry(s),a=path[0],b=path.at(-1),length=dist(a,b);
 if(length<ZIPLINE_MIN_LENGTH||length>ZIPLINE_MAX_LENGTH||s.heights[a]-s.heights[b]<ZIPLINE_MIN_DROP||[a,b].some(i=>water.wet.has(i)))return false;
 const [x,z]=coords(a),[u,v]=coords(b),samples=Math.ceil(length*10);
 for(let k=0;k<=samples;k++){
  const f=k/samples,xx=x+(u-x)*f,zz=z+(v-z)*f,cell=idx(Math.round(xx),Math.round(zz));
  const ground=Math.max(surfaceAt(s,xx,zz),water.surface.get(cell)??-Infinity);
  if(ziplineCableHeight(s,a,b,f)-ground<.88)return false;
  // A station belongs to its own route; existing buildings cannot obstruct the cable.
  if(s.buildings.some(q=>q.i===cell)&&ziplineCableHeight(s,a,b,f)-ground<2.1)return false;
 }
 return true;
}
export function routePath(s,type,a,b,owner=null){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(!Object.hasOwn(ROUTES,type)||a===b)return null;
 const water=flow(s),{rivers,wet}=water;
 if(type==='zipline'){
  const occupied=new Set([...s.buildings.map(b=>b.i),...s.lifts.flatMap(l=>[l.bottom,l.top]),...ziplineStations(s)]);
  if([a,b].some(i=>occupied.has(i)||roadNetwork(s).has(i)))return null;
  const path=straightPath(s,a,b);return ziplineValid(s,path,water)?path:null;
 }
 if(type==='bike')return bikeLoop(s,a,b,water);
 if(type==='lake')return lakeLoop(s,a,b,water);
 if(type==='boat'){
  for(const p of rivers){const u=p.indexOf(a),v=p.indexOf(b);if(u>=0&&v>u){const q=p.slice(u,v+1);if(q.every(i=>!snowy(s,i)))return q;}}
  return null;
 }
 if(wet.has(a)||wet.has(b))return null;
 if(type==='expedition'&&(dist(a,b)<4||dist(a,b)>32||s.buildings.some(x=>x.i===b)))return null;
 if(type==='ski'&&(!snowy(s,a)||!snowy(s,b)||s.heights[a]<=s.heights[b]+.35))return null;
 if(type==='downhill'&&(dist(a,b)<4||dist(a,b)>27||s.heights[a]-s.heights[b]<.9||s.buildings.some(q=>q.i===a||q.i===b)))return null;
 // A second mountain trail can share a station or cross a piste, but
 // route it along different edges so the player gets a genuinely new run.
 const blocked=new Set();
 if(usesLift(type)&&owner!=null)for(const r of s.routes)if(r.owner===owner&&r.type===type){
  for(let k=1;k<r.path.length;k++)blocked.add(edgeKey(r.path[k-1],r.path[k]));
 }
 const q=[a], costs=new Map([[a,0]]), prev=new Map();let visited=new Set();
 while(q.length){
  q.sort((u,v)=>costs.get(u)+dist(u,b)-costs.get(v)-dist(v,b));let cur=q.shift();
  if(visited.has(cur))continue;visited.add(cur);
  if(cur===b){let p=[b];while(p[0]!==a)p.unshift(prev.get(p[0]));return p;}
  for(const j of neighbors(cur)){
   if(wet.has(j)||visited.has(j)||blocked.has(edgeKey(cur,j))||s.buildings.some(x=>x.i===j&&j!==b&&j!==a))continue;
   const dh=s.heights[j]-s.heights[cur];
   if(type==='bike'&&Math.abs(dh)>1.05)continue;
   if(type==='expedition'&&(Math.abs(dh)>1.45||s.buildings.some(x=>x.i===j&&j!==a)))continue;
   if(type==='ski'&&(!snowy(s,j)||dh>.10||dh<-2.5))continue;
   if(type==='downhill'&&(dh>.12||dh<-1.65))continue;
   const c=costs.get(cur)+dist(cur,j)+Math.abs(dh)*.3;
   if(c<(costs.get(j)??Infinity)){costs.set(j,c);prev.set(j,cur);q.push(j);}
  }
 }
 return null;
}
function physicalRoute(s,r,water=flow(s)){
 if(!s.players.some(p=>p.id===r.owner)||!isTour(r)||r.path.length<3)return false;
 if(r.type==='zipline')return ziplineValid(s,r.path,water);
 if(r.type==='lake')return lakeRouteValid(s,r.path,water);
 if(r.type==='boat')return r.path.every(i=>!snowy(s,i))&&water.rivers.some(q=>{let k=q.indexOf(r.path[0]);return k>=0&&r.path.every((v,i)=>q[k+i]===v)});
 if(r.path.some(i=>water.wet.has(i)))return false;
 if(r.type==='bike'&&(!bikeLoopValid(r.path,s.size??N)||r.path.some(i=>snowy(s,i))))return false;
 if(r.type==='ski'&&r.path.some(i=>!snowy(s,i)))return false;
 if(r.type==='downhill'&&(s.heights[r.path[0]]-s.heights[r.path.at(-1)]<.9||r.path.some(i=>s.buildings.some(b=>b.i===i))))return false;
 if(r.type==='expedition'&&(r.path.some((i,k)=>k>0&&s.buildings.some(b=>b.i===i))||dist(r.path[0],r.path.at(-1),s.size??N)<4))return false;
 return r.path.slice(1).every((j,k)=>{let dh=s.heights[j]-s.heights[r.path[k]];return r.type==='ski'?dh<=.10&&dh>=-2.5:r.type==='downhill'?dh<=.12&&dh>=-1.65:Math.abs(dh)<=(r.type==='expedition'?1.45:1.05)});
}
// Short pedestrian path. Boat tourists can approach/leave the river from a bank;
// no walking across flooded terrain except a built road/bridge.
function walkPath(s,a,b,water=flow(s),graph=roadNetwork(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 if(a===b)return [a];
 const q=[a],cost=new Map([[a,0]]),prev=new Map(),seen=new Set();
 while(q.length){
  q.sort((u,v)=>cost.get(u)+dist(u,b)-cost.get(v)-dist(v,b));const i=q.shift();if(seen.has(i))continue;seen.add(i);
  if(i===b){let p=[b];while(p[0]!==a)p.unshift(prev.get(p[0]));return p;}
  for(const j of neighbors(i)){
   if(seen.has(j))continue;
   if(j!==b&&water.wet.has(j)&&!graph.has(j))continue;
   if(j!==b&&s.buildings.some(k=>k.i===j&&j!==a))continue;
   const dh=Math.abs(s.heights[i]-s.heights[j]);if(dh>2.7&&!graph.get(i)?.has(j))continue;
   const c=cost.get(i)+dist(i,j)+dh*.2;
   if(c<(cost.get(j)??Infinity)){cost.set(j,c);prev.set(j,i);q.push(j);}
  }
 }
 return null;
}
// A zipline can use any owned lift with a nearby upper terminal. The bottom
// terminal may be far from the cable landing: the return minibus closes that loop.
function accessLifts(s,r,water=flow(s)){
 const {dist}=geometry(s);
 if(!usesLift(r.type)&&r.type!=='zipline')return [];
 return s.lifts.filter(l=>l.owner===r.owner&&liftValid(s,l,water)&&
  dist(l.top,r.path[0])<=(r.type==='zipline'?ACCESS.ziplineLiftTop:ACCESS.liftRoute)&&
  (r.type==='zipline'||dist(l.bottom,r.path.at(-1))<=ACCESS.liftRoute));
}
export function rentalServesRoute(s,r,b,water=flow(s),lifts=accessLifts(s,r,water)){
 if(!b||b.owner!==r.owner||b.type!==rentalType(r.type)||water.wet.has(b.i))return false;
 const {dist}=geometry(s);
 return dist(b.i,rentalBase(r))<=ACCESS.rentalRoute||
  (usesLift(r.type)||r.type==='zipline')&&lifts.some(l=>dist(l.bottom,b.i)<=ACCESS.liftRental);
}
const planCache=new WeakMap();
export function tripOptions(s,r,water=flow(s),graph=roadNetwork(s)){
 const {dist}=geometry(s);
 let c=planCache.get(s);if(!c||c.version!==s.version){c={version:s.version,plans:new Map(),status:new Map()};planCache.set(s,c);}
 if(c.plans.has(r.id))return c.plans.get(r.id);
 const options=[],status={physical:false,facility:false,baseAccess:false,startAccess:false,depotAccess:false,stopAccess:false};
 if(status.physical=physicalRoute(s,r,water)){
  const lifts=accessLifts(s,r,water),facilities=s.buildings.filter(b=>rentalServesRoute(s,r,b,water,lifts));
  status.facility=facilities.length>0;
  const stops=usesShuttle(r.type)?s.buildings.filter(b=>b.owner===r.owner&&b.type==='pickup'&&dist(b.i,r.path.at(-1))<=ACCESS.pickupFinish&&!water.wet.has(b.i)):[];
  status.stopAccess=stops.length>0;
  for(const rental of facilities){
   for(const parking of s.buildings.filter(b=>b.owner===r.owner&&b.type==='parking'&&dist(b.i,rental.i)<=ACCESS.parkingRental&&!water.wet.has(b.i))){
    const road=roadToParking(s,parking,graph);if(!road)continue;
    const toRental=walkPath(s,parking.i,rental.i,water,graph);if(!toRental)continue;
    status.baseAccess=true;
    const base={rental:rental.id,parking:parking.id,road,toRental},arrivals=[];
    if(!usesLift(r.type)&&dist(rental.i,r.path[0])<=ACCESS.rentalRoute){
     const toStart=walkPath(s,rental.i,r.path[0],water,graph);
     if(toStart)arrivals.push({...base,toStart});
    }
    for(const lift of lifts.filter(l=>dist(l.bottom,rental.i)<=ACCESS.liftRental&&dist(l.bottom,parking.i)<=ACCESS.liftParking)){
     const toLift=walkPath(s,rental.i,lift.bottom,water,graph),toStart=walkPath(s,lift.top,r.path[0],water,graph);
     if(toLift&&toStart)arrivals.push({...base,toLift,toStart,lift:lift.id,liftPath:[...lift.path]});
    }
    if(!arrivals.length)continue;
    status.startAccess=true;
    if(usesShuttle(r.type)){
     const depots=s.buildings.filter(b=>b.owner===r.owner&&b.type==='depot'&&dist(b.i,rental.i)<=ACCESS.depotRental&&dist(b.i,parking.i)<=ACCESS.depotParking&&!water.wet.has(b.i));
     if(depots.length)status.depotAccess=true;
     for(const depot of depots)for(const pickup of stops){
      const shuttleRoad=roadBetween(s,depot,pickup,graph,water);
      if(!shuttleRoad)continue;
      const toPickup=walkPath(s,r.path.at(-1),pickup.i,water,graph),back=walkPath(s,depot.i,parking.i,water,graph);
      if(!toPickup||!back)continue;
      for(const arrival of arrivals)options.push({...arrival,back,depot:depot.id,pickup:pickup.id,toPickup,shuttleRoad});
     }
    }else if(usesLift(r.type)){
     const back=walkPath(s,r.path.at(-1),parking.i,water,graph);
     if(back)for(const arrival of arrivals)options.push({...arrival,back});
    }else{
     const back=walkPath(s,r.type==='expedition'?r.path[0]:r.path.at(-1),rental.i,water,graph);if(!back)continue;
     for(const arrival of arrivals){
      if(r.type==='lake')options.push({...arrival,toReturn:back,back:[...toRental].reverse()});
      else options.push({...arrival,back:[...back,...toRental.slice(0,-1).reverse()]});
     }
    }
   }
  }
 }
 // The old preference for short access remains, but optional lift plans
 // carry the actual walking/ride length so equally priced trips are stable.
 const score=o=>o.road.length+o.toRental.length+(o.shuttleRoad?.length||0)*.6+
  (o.toLift?.length||0)*.3+(o.liftPath?.length||0)*.4+(o.toStart?.length||0)*.15;
 options.sort((a,b)=>score(a)-score(b));
 c.plans.set(r.id,options);c.status.set(r.id,status);return options;
}
export function routeActive(s,r,water=flow(s)){return managementOpen(s,r)&&tripOptions(s,r,water).length>0;}
export function liftRoutes(s,id,water=flow(s),graph=roadNetwork(s)){
 return s.routes.filter(r=>(usesLift(r.type)||r.type==='zipline')&&tripOptions(s,r,water,graph).some(o=>o.lift===id));
}
// Reviews are written once by real customers after returning to their car.
// The latest 24 opinions keep reputation responsive to changes in service.
export const REVIEW_LIMIT=24;

// Statistics count actual rental customers and all completed reviews, independent
// of the rolling reputation window and even after an attraction is demolished.
export const STATS_DAYS=7;
const emptyDay=day=>({day,visits:0,revenue:0,reviews:0,stars:0});
export function createPlayerStats(day=1){
 return {visits:0,reviews:0,stars:0,days:[emptyDay(day)]};
}
function dayStats(p,day){
 const stats=p.stats??=createPlayerStats(day),days=stats.days;
 const last=days.at(-1)?.day??day-1;
 for(let d=Math.max(last+1,day-STATS_DAYS+1);d<=day;d++)days.push(emptyDay(d));
 if(days.length>STATS_DAYS)days.splice(0,days.length-STATS_DAYS);
 return days.at(-1);
}
export function companyStats(p,day){
 const stats=p?.stats??createPlayerStats(day);
 const today=stats.days.find(d=>d.day===day)??emptyDay(day);
 return {visits:stats.visits,reviews:stats.reviews,average:stats.reviews?stats.stars/stats.reviews:null,
  today,days:stats.days.filter(d=>d.day>=day-STATS_DAYS+1&&d.day<=day),active:p?.visitors??0,total:p?.total??0};
}
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function randomUnit(seed,tick,salt=0){
 let n=(seed^Math.imul(tick+1,0x9e3779b1)^Math.imul(salt+1,0x85ebca6b))>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
export function attractionQuality(s,r){
 const length=routeUnits(r.type,r.path),target={boat:17,lake:14,bike:22,ski:12,expedition:13,zipline:16,downhill:16}[r.type]||12;
 const heights=r.path.map(i=>s.heights[i]),range=Math.max(...heights)-Math.min(...heights);
 const lengthScore=clamp(length/target,0,1),variety=r.type==='lake'?clamp(new Set(r.path).size/9,0,1):clamp(range/(usesLift(r.type)?3.2:r.type==='zipline'?3.8:r.type==='boat'?2.4:r.type==='expedition'?3.0:2.1),0,1);
 return clamp(.22+.60*lengthScore+.18*variety,0,1);
}
export function reviewSummary(s,r){
 const book=s.reviews?.[r.id],recent=book?.recent||[],count=book?.count||0;
 const sum=recent.reduce((a,q)=>a+q.stars,0);
 return {count,average:recent.length?sum/recent.length:null,recent,
  reputation:(sum+3.2*3)/(recent.length+3)};
}
export function reviewCustomer(s,r,t){
 if(t.reviewed||!t.paid||!t.finishedActivity||(usesShuttle(r.type)&&!t.shuttlePaid)||((usesLift(r.type)||t.plan?.lift!=null)&&!t.liftPaid))return null;
 const wait=t.waitTicks||0,quality=attractionQuality(s,r);
 const walk=(t.plan?.toRental?.length||1)+(t.plan?.toStart?.length||1)+(t.plan?.back?.length||1)+(t.plan?.toReturn?.length||1)-4;
 const waitPenalty=clamp((wait-(r.type==='expedition'?24:10))*(r.type==='expedition'?.035:.048),0,2.4),walkPenalty=clamp((walk-8)*.06,0,.70);
 const variation=(randomUnit(s.demandSeed??1,t.id,71)-.5)*.8;
 const fixed=transportFee(r.type);
 const charged=t.rentalFee??ROUTES[r.type].price;
 const valuePenalty=clamp((charged+transportFee(r.type,t.plan)-ROUTES[r.type].price-fixed)/(ROUTES[r.type].price+fixed)*.65,0,1.5);
 // A good trip usually earns four stars; five require exceptional quality and little inconvenience.
 const p=s.players.find(p=>p.id===r.owner);
 const serviceBonus=(p?.career?.upgrades?.service||0)*.10+(t.managementService??serviceFactor(p));
 const stars=clamp(Math.round(2.04+quality*2.58-waitPenalty-walkPenalty-valuePenalty+variation+serviceBonus),1,5);
 let reason;
 if(valuePenalty>=.40&&valuePenalty>=waitPenalty&&valuePenalty>=walkPenalty)reason='Cena byla příliš vysoká.';
 else if(waitPenalty>=.50&&waitPenalty>=walkPenalty)reason=r.type==='boat'?'Dlouhé čekání na svoz.':r.type==='zipline'?'Dlouhé čekání na zipline nebo svoz.':r.type==='expedition'?'Dlouhé čekání na průvodce.':'Dlouhá fronta u lanovky.';
 else if(walkPenalty>=.30)reason='Příliš daleko k nástupu nebo parkovišti.';
 else if(quality<.58)reason='Trasa mohla být delší a zajímavější.';
 else if(stars>=5)reason=r.type==='expedition'?'Výborný průvodce a krásná expedice!':'Skvělý výlet, rád se vrátím!';
 else if(stars>=4)reason='Pěkná trasa a pohodlné zázemí.';
 else reason='Výlet byl dobrý, ale je co zlepšit.';
 const review={stars,reason,day:s.day,wait:Math.round(wait*.5),visitor:t.id};
 s.reviews??={};
 const book=s.reviews[r.id]??={count:0,recent:[]};
 book.count++;book.recent.unshift(review);if(book.recent.length>REVIEW_LIMIT)book.recent.length=REVIEW_LIMIT;
 if(p){const daily=dayStats(p,s.day);p.stats.reviews++;p.stats.stars+=stars;daily.reviews++;daily.stars+=stars;
  if(p.career){p.career.byType[r.type]=(p.career.byType[r.type]||0)+1;if(stars>=4)p.career.positive++;}
 }
 if(t.eventPaid){const event=(s.events||[]).find(e=>e.id===t.eventId);if(event){event.reviews++;event.stars+=stars;}}
 t.reviewed=true;t.reviewStars=stars;return review;
}
const DEMAND_INTERVAL={boat:10,bike:9,ski:10,expedition:6,zipline:10,downhill:10};
const DEMAND_OFFSET={boat:0,bike:3,ski:6,expedition:2,zipline:1,downhill:5};
export function demandWave(s,type){
 type=demandType(type);
 const phase=(s.tick/96)+(DEMAND_OFFSET[type]||0)*.087;
 const pulse=.5+.5*Math.sin(phase*Math.PI*2);
 const cycle=.72+.28*Math.sin((s.tick/440+.15)*Math.PI*2);
 return (.24+1.26*pulse)*cycle;
}
export function monumentBonus(s,r){
 const {dist}=geometry(s),wet=flow(s).wet;
 return Math.min(.50,s.buildings.reduce((sum,b)=>{
  const m=MONUMENTS[b.type];
  return sum+(m&&b.owner===r.owner&&!wet.has(b.i)&&r.path.some(i=>dist(i,b.i)<=m.radius)?m.bonus:0);
 },0));
}
export function demandWeight(s,r,option=null){
 const reviews=reviewSummary(s,r),quality=attractionQuality(s,r);
 const offices=s.buildings.filter(b=>b.owner===r.owner&&b.type==='office').length;
 const lodges=s.buildings.filter(b=>b.owner===r.owner&&b.type==='lodge').length;
 const promotion=1+.24*Math.min(3,offices)+.15*Math.min(2,lodges);
 const best=option||tripOptions(s,r).reduce((a,b)=>!a||tripTotalPrice(s,r,b)<tripTotalPrice(s,r,a)?b:a,null);
 const price=best?rentalPrice(s,r.type,best.rental):ROUTES[r.type].price;
 const marketing=1+(s.players.find(p=>p.id===r.owner)?.career?.upgrades?.marketing||0)*.05;
 return marketing*marketingFactor(s.players.find(p=>p.id===r.owner))*incidentDemandFactor(s,r)*(.28+.38*quality)*Math.exp((reviews.reputation-3.2)*.94)*demandWave(s,r.type)*promotion*(1+monumentBonus(s,r))*priceAppeal(r.type,price,best)*(sportEventForRoute(s,r)?SPORT_EVENTS[sportEventType(r.type)].boost:1);
}
// The outside option (weight 1) means potential visitors can choose not to
// book anything. Same-sport businesses compete for one shared visitor pool.
export function attractionDemand(s,r,water=flow(s)){
 if(!routeActive(s,r,water))return {weight:0,share:0,label:'Mimo provoz'};
 const weight=demandWeight(s,r);
 const total=1+s.routes.filter(q=>demandType(q.type)===demandType(r.type)&&routeActive(s,q,water)).reduce((sum,q)=>sum+demandWeight(s,q),0);
 const share=weight/total;
 return {weight,share,label:share<.16?'Nízký':share<.34?'Střední':share<.58?'Vysoký':'Velmi vysoký'};
}
export function routeStats(s,r,water=flow(s)){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 const options=tripOptions(s,r,water),operatingReason=managementReason(s,r),active=options.length>0&&!operatingReason;
 const tourists=(s.tourists||[]).filter(t=>t.route===r.id&&t.phase!=='carOut');
 const lots=[...new Set(options.map(o=>o.parking))],free=lots.reduce((a,id)=>a+Math.max(0,PARK_CAPACITY-parkingUsed(s,id)),0);
 const status=planCache.get(s)?.status.get(r.id)||{};
 const shuttleReason=!status.depotAccess?'Chybí minibus u zázemí a parkoviště':!status.stopAccess?'Chybí zastávka u konce trasy':'Ověř silniční spojení minibusu a přístup ke konci trasy';
 const reason=operatingReason|| (active?(free?'Přijímá turisty':'Parkoviště plné'):
  !status.physical?(r.type==='lake'?'Okruh není celý na stejném nezamrzlém jezeře':r.type==='zipline'?'Lano nemá dostatečnou výšku nebo převýšení':'Trasa je neprůjezdná'):
  !status.facility?(usesLift(r.type)?'Chybí půjčovna dole u konce trasy nebo stanice':r.type==='expedition'?'Chybí expediční základna u startu':r.type==='zipline'?'Chybí zázemí u startu nebo u dolní stanice vhodné lanovky':'Chybí zázemí u začátku'):
  !status.baseAccess?'Chybí dostupné parkoviště do 5,2 pole od zázemí':
  !status.startAccess?(usesLift(r.type)||r.type==='zipline'?'Chybí přístup ke startu nebo lanovka z dolní stanice nahoru':'Chybí pěší přístup na start'):
  usesShuttle(r.type)?shuttleReason:'Chybí pěší návrat k parkovišti');
 const liftMode=options.some(o=>o.lift!=null),directMode=options.some(o=>o.lift==null);
 const totals=options.map(o=>tripTotalPrice(s,r,o)),fallback=ROUTES[r.type].price+transportFee(r.type);
 const totalPrice={min:totals.length?Math.min(...totals):fallback,max:totals.length?Math.max(...totals):fallback};
 return {active,liftMode,directMode,totalPrice,monumentBonus:monumentBonus(s,r),price:routePriceRange(s,r,options),reviews:reviewSummary(s,r),demand:attractionDemand(s,r,water),quality:attractionQuality(s,r),visitors:tourists.length,revenue:tourists.filter(t=>t.paid).reduce((sum,t)=>sum+(t.rentalFee??ROUTES[r.type].price),0),free,capacity:lots.length*PARK_CAPACITY,reason,
  waiting:tourists.filter(t=>t.phase==='waiting').length,onboard:tourists.filter(t=>t.phase==='shuttle').length,ziplineWaiting:tourists.filter(t=>t.phase==='ziplineWaiting').length,liftWaiting:tourists.filter(t=>t.phase==='liftWaiting').length,liftRiding:tourists.filter(t=>t.phase==='liftRide').length,expeditionWaiting:tourists.filter(t=>t.phase==='expeditionWaiting').length,expeditionRiding:tourists.filter(t=>t.type==='expedition'&&t.phase==='activity').length};
}
export const PHASES=['carIn','walkToRental','walkToStart','walkToLift','liftWaiting','liftRide','expeditionWaiting','ziplineWaiting','activity','walkToPickup','waiting','shuttle','lakeReturn','walkBack','expeditionDeparture','carOut'];
export function touristSpeed(t){const speed=t.phase==='waiting'||t.phase==='shuttle'||t.phase==='liftWaiting'||t.phase==='expeditionWaiting'||t.phase==='ziplineWaiting'||t.phase==='expeditionDeparture'?0:t.phase==='liftRide'?LIFT_SPEED:t.phase==='carIn'||t.phase==='carOut'?1.65:t.phase==='activity'?(t.type==='boat'?.93:t.type==='lake'?.75:t.type==='bike'?1.35:t.type==='downhill'?1.85:t.type==='zipline'?2.1:t.type==='ski'?1.5:t.type==='expedition'?EXPEDITION_SPEED:.7):.8;return t.phase==='activity'&&t.eventPaid?speed*(t.eventPace??1):speed;}
function beginPhase(t,phase,path){t.phase=phase;t.path=path;t.progress=0;}
function samePath(a,b){return !!a===!!b&&(!a||(a.length===b.length&&a.every((i,k)=>i===b[k])));}
function samePlan(a,b){return a.parking===b.parking&&a.rental===b.rental&&a.depot===b.depot&&a.pickup===b.pickup&&a.lift===b.lift&&['road','toRental','toStart','back','toPickup','shuttleRoad','toLift','liftPath','toReturn'].every(k=>samePath(a[k],b[k]));}
function income(s,p,amount,earns){p.cash=Math.max(0,p.cash+amount);if(amount>0){p.total+=amount;dayStats(p,s.day).revenue+=amount;}earns.set(p.id,(earns.get(p.id)||0)+amount);}
export function syncShuttles(s){
 s.shuttles??=[];
 const depots=s.buildings.filter(b=>b.type==='depot');
 s.shuttles=s.shuttles.filter(bus=>depots.some(d=>d.id===bus.depot));
 for(const d of depots)if(!s.shuttles.some(b=>b.depot===d.id))s.shuttles.push({depot:d.id,owner:d.owner,phase:'idle',path:[d.i],progress:0,pickup:null,passengers:[],trips:0,withTrailer:true});
}
function busIdle(bus,depot,keepPose=false){
 bus.phase='idle';
 if(!keepPose||bus.path.at(-1)!==depot.i){bus.path=[depot.i];bus.progress=0;}
 bus.pickup=null;bus.passengers=[];bus.returnPath=null;bus.loadUntil=null;bus.unloadAt=null;
 bus.turnPath=null;bus.turnPhase=null;bus.turnProgress=0;
}
function departShuttle(bus,path,phase){
 if(bus.path.length>1&&bus.path.at(-1)===path[0]&&bus.progress===bus.path.length-1){
  bus.phase='turning';bus.turnPath=path;bus.turnPhase=phase;bus.turnProgress=0;
 }else{bus.phase=phase;bus.path=path;bus.progress=0;}
}
function waitingFor(s,bus,pickup=null){return s.tourists.filter(t=>t.phase==='waiting'&&t.plan.depot===bus.depot&&(pickup===null||t.plan.pickup===pickup)).sort((a,b)=>a.waitSince-b.waitSince||a.id-b.id);}
export function pickupArrivalTicks(t){
 if(t.phase==='waiting')return 0;
 if(t.phase==='walkToPickup')return Math.max(1,Math.ceil(Math.max(0,t.path.length-1-t.progress)/touristSpeed(t)));
 if(t.phase==='activity'&&usesShuttle(t.type)){
  return Math.max(1,Math.ceil(Math.max(0,t.path.length-1-t.progress)/touristSpeed(t)))+
   Math.max(1,Math.ceil((t.plan.toPickup.length-1)/.8));
 }
 return Infinity;
}
function chooseDispatch(s,bus,depot){
 const mode=dispatchMode(depot),queue=waitingFor(s,bus);
 if(mode!=='priority'){
  if(!queue.length)return null;
  const first=queue[0],group=waitingFor(s,bus,first.plan.pickup),limit=mode==='economy'?16:4;
  return group.length>=SHUTTLE_CAPACITY||s.tick-first.waitSince>=limit?{first,group}:null;
 }
 // Go immediately for the oldest waiting passenger, or pre-dispatch to
 // a stop when an actual approaching customer will arrive near the van's ETA.
 const approaching=s.tourists.filter(t=>t.plan.depot===bus.depot&&['activity','walkToPickup'].includes(t.phase)&&usesShuttle(t.type)).map(t=>({t,eta:pickupArrivalTicks(t),drive:Math.ceil((t.plan.shuttleRoad.length-1)/SHUTTLE_SPEED)+2})).filter(q=>q.eta<=q.drive+2);
 approaching.sort((a,b)=>(a.eta-a.drive)-(b.eta-b.drive)||a.t.id-b.t.id);
 const first=queue[0]||approaching[0]?.t;if(!first)return null;
 const group=[...waitingFor(s,bus,first.plan.pickup),...approaching.filter(q=>q.t.plan.pickup===first.plan.pickup).map(q=>q.t)];
 return {first,group};
}
function advanceShuttles(s,water,graph,earns){
 const {N,GATE_Z,idx,coords,inside,dist,neighbors,publicRoad}=geometry(s);
 syncShuttles(s);
 for(const bus of s.shuttles){
  const depot=s.buildings.find(b=>b.id===bus.depot),p=s.players.find(p=>p.id===bus.owner);
  if(!depot||!p)continue;
  bus.passengers=bus.passengers.filter(id=>s.tourists.some(t=>t.id===id&&t.phase==='shuttle'));
  if(bus.phase!=='idle'&&bus.version!==s.version){
   const stop=s.buildings.find(b=>b.id===bus.pickup);
   const path=roadBetween(s,depot,stop,graph,water);
   const previous=bus.returnPath?[...bus.returnPath].reverse():null;
   if(!path||!samePath(path,previous)){
    // An edited/removed route cancels only the affected ride, frees reservations,
    // and resets the vehicle instead of leaving invisible stuck passengers.
    const ids=new Set(bus.passengers);s.tourists=s.tourists.filter(t=>!ids.has(t.id));busIdle(bus,depot);
   }
   bus.version=s.version;
  }
  if(bus.phase==='idle'){
   const dispatch=chooseDispatch(s,bus,depot);if(!dispatch)continue;
   const {first,group}=dispatch;
   bus.pickup=first.plan.pickup;bus.tripMode=dispatchMode(depot);bus.withTrailer=group.some(t=>t.type==='boat');const outbound=[...first.plan.shuttleRoad];bus.returnPath=[...outbound].reverse();departShuttle(bus,outbound,'outbound');bus.version=s.version;
   income(s,p,-SHUTTLE_COST,earns);p.shuttleCost=(p.shuttleCost||0)+SHUTTLE_COST;
   continue;
  }
  if(bus.phase==='turning'){
   bus.turnProgress=Math.min(1,bus.turnProgress+.5);
   if(bus.turnProgress>=1){bus.phase=bus.turnPhase;bus.path=bus.turnPath;bus.progress=0;bus.turnPath=null;bus.turnPhase=null;bus.turnProgress=0;}
   continue;
  }
  if(bus.phase==='outbound'||bus.phase==='returning'){
   bus.progress=Math.min(bus.path.length-1,bus.progress+SHUTTLE_SPEED);
   if(bus.progress<bus.path.length-1)continue;
   // Maintain the exact final position and path while parked.
   if(bus.phase==='outbound'){bus.phase='loading';bus.loadUntil=s.tick+(bus.tripMode==='priority'?8:5);continue;}
   bus.phase='unloading';bus.unloadAt=s.tick+1;continue;
  }
  if(bus.phase==='loading'){
   const t=bus.passengers.length<SHUTTLE_CAPACITY?waitingFor(s,bus,bus.pickup).find(t=>bus.withTrailer!==false||t.type!=='boat'):null;
   if(t){
    const metrics=bus.metrics??={boarded:0,waitTicks:0,maxWait:0};
    const wait=Math.max(0,s.tick-(t.waitSince??s.tick));metrics.boarded++;metrics.waitTicks+=wait;metrics.maxWait=Math.max(metrics.maxWait,wait);
    beginPhase(t,'shuttle',[t.plan.toPickup.at(-1)]);bus.passengers.push(t.id);
   }
   // Priority service leaves promptly if all immediately available guests
   // have boarded. A short hold is worthwhile only for real imminent arrivals.
   const more=bus.tripMode==='priority'&&s.tourists.some(q=>q.plan.depot===bus.depot&&q.plan.pickup===bus.pickup&&(bus.withTrailer!==false||q.type!=='boat')&&pickupArrivalTicks(q)<=3);
   if(bus.passengers.length>=SHUTTLE_CAPACITY||s.tick>=bus.loadUntil||bus.tripMode==='priority'&&bus.passengers.length>0&&!more)departShuttle(bus,[...bus.returnPath],'returning');
   continue;
  }
  if(bus.phase==='unloading'){
   if(s.tick<bus.unloadAt)continue;
   // One customer and one boat leave every second. Never send the van away
   // before its final passenger has been unloaded.
   if(!bus.passengers.length){bus.trips++;busIdle(bus,depot,true);continue;}
   const id=bus.passengers.shift(),t=s.tourists.find(t=>t.id===id&&t.phase==='shuttle');
   if(t){
    if(!t.shuttlePaid){income(s,p,SHUTTLE_FEE,earns);p.shuttleRevenue=(p.shuttleRevenue||0)+SHUTTLE_FEE;p.shuttlePassengers=(p.shuttlePassengers||0)+1;t.shuttlePaid=true;}
    const [x,z]=coords(depot.i),[u,v]=coords(bus.path.at(-2)??depot.i),d=Math.hypot(x-u,z-v)||1;
    t.shuttleExit=[(z-v)/d*.29,(u-x)/d*.29];
    beginPhase(t,'walkBack',t.plan.back);
   }
   bus.unloadAt=s.tick+2;
  }
 }
}
export function advance(s){
 s.tick++;if(s.tick%64===0)s.day++;
 const water=flow(s),graph=roadNetwork(s);
 s.tourists??=[];s.roads??=[];s.shuttles??=[];
 const earns=new Map();
 updateSportEvents(s,water);
 for(const t of [...s.tourists]){
  const r=s.routes.find(r=>r.id===t.route),p=s.players.find(p=>p.id===t.owner);
  // If construction changes a planned trip, remove that trip cleanly and
  // release its reservation; do not generate phantom visitors or a second fee.
  if(!r||!p||!s.buildings.some(b=>b.id===t.parking)||!s.buildings.some(b=>b.id===t.rental)){s.tourists=s.tourists.filter(q=>q!==t);continue;}
  if(t.version!==s.version){
   const current=tripOptions(s,r,water,graph).find(o=>samePlan(o,t.plan));
   if(!current||!samePath(r.path,t.activity)){s.tourists=s.tourists.filter(q=>q!==t);continue;}t.version=s.version;
  }
  if(t.phase==='expeditionDeparture')continue;
  if(t.phase==='waiting'||t.phase==='shuttle'||t.phase==='liftWaiting'||t.phase==='expeditionWaiting'||t.phase==='ziplineWaiting'){
   if(t.phase!=='shuttle'||s.shuttles.some(b=>b.passengers.includes(t.id)&&b.phase!=='returning'))t.waitTicks=(t.waitTicks||0)+1;
   continue;
  }
  t.progress+=touristSpeed(t);
  if(t.progress<Math.max(0,t.path.length-1))continue;
  if(t.phase==='carIn')beginPhase(t,'walkToRental',t.plan.toRental);
  else if(t.phase==='walkToRental'){
   // The customer reached the outfitter and pays exactly once.
   if(!t.paid&&t.type!=='expedition'){const fee=t.rentalFee??ROUTES[t.type].price;t.rentalFee=fee;t.paid=true;t.managementService=serviceFactor(p);dayStats(p,s.day).visits++;p.stats.visits++;income(s,p,fee,earns);paySportEntry(s,p,t,earns);}
   if(t.plan.lift!=null)beginPhase(t,'walkToLift',t.plan.toLift);else beginPhase(t,'walkToStart',t.plan.toStart);
  }
  else if(t.phase==='walkToLift'){beginPhase(t,'liftWaiting',[t.plan.liftPath[0]]);t.waitSince=s.tick;}
  else if(t.phase==='liftRide')beginPhase(t,'walkToStart',t.plan.toStart);
  else if(t.phase==='walkToStart'){if(t.type==='expedition'){beginPhase(t,'expeditionWaiting',[t.activity[0]]);t.waitSince=s.tick;}else if(t.type==='zipline'){beginPhase(t,'ziplineWaiting',[t.activity[0]]);t.waitSince=s.tick;}else {if(t.eventPaid)t.eventStartTick=s.tick;beginPhase(t,'activity',t.activity);}}
  else if(t.phase==='activity'){finishSportEntry(s,p,t);t.finishedActivity=true;if(usesShuttle(t.type))beginPhase(t,'walkToPickup',t.plan.toPickup);else if(t.type==='lake')beginPhase(t,'lakeReturn',t.plan.toReturn);else beginPhase(t,'walkBack',t.plan.back);}
  else if(t.phase==='walkToPickup'){beginPhase(t,'waiting',[t.plan.toPickup.at(-1)]);t.waitSince=s.tick;}
  else if(t.phase==='lakeReturn')beginPhase(t,'walkBack',t.plan.back);
  else if(t.phase==='walkBack'){
   if(t.type==='expedition'&&t.groupId!=null){
    beginPhase(t,'expeditionDeparture',[t.plan.road.at(-1)]);t.departureReadyTick=s.tick;
   }else{
    reviewCustomer(s,r,t);
    beginPhase(t,'carOut',[...t.plan.road].reverse());
   }
  }
  else s.tourists=s.tourists.filter(q=>q!==t);
 }
 // The expedition group returns together, but its cars leave individually.
 // Two server ticks are one real second. Retain the parking reservation until
 // departure and do not count this short traffic queue against the review.
 const departures=s.expeditionDepartureTicks??={};
 const leaving=s.tourists.filter(t=>t.phase==='expeditionDeparture').sort((a,b)=>a.departureReadyTick-b.departureReadyTick||a.groupIndex-b.groupIndex||a.id-b.id);
 for(const t of leaving){
  const last=departures[t.groupId];
  if(last!==undefined&&s.tick-last<2)continue;
  const r=s.routes.find(r=>r.id===t.route);
  reviewCustomer(s,r,t);
  beginPhase(t,'carOut',[...t.plan.road].reverse());
  t.departureTick=s.tick;departures[t.groupId]=s.tick;
 }
 const unfinishedGroups=new Set(s.tourists.filter(t=>t.type==='expedition'&&t.phase!=='carOut'&&t.groupId!=null).map(t=>String(t.groupId)));
 for(const groupId of Object.keys(departures))if(!unfinishedGroups.has(groupId))delete departures[groupId];
 // The real lift carries skiers up from the base; capacity limits boarding.
 for(const lift of s.lifts){
  if(!liftValid(s,lift,water)||liftRiders(s,lift.id)>=LIFT_CAPACITY)continue;
  if((s.tick+lift.id)%2!==0)continue;
  const waiting=s.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===lift.id&&t.waitSince<s.tick).sort((a,b)=>a.waitSince-b.waitSince||a.id-b.id);
  if(!waiting.length)continue;
  const t=waiting[0],p=s.players.find(p=>p.id===t.owner);if(!p)continue;
  if(!t.liftPaid){income(s,p,LIFT_FEE,earns);p.liftRevenue=(p.liftRevenue||0)+LIFT_FEE;p.liftPassengers=(p.liftPassengers||0)+1;t.liftPaid=true;}
  beginPhase(t,'liftRide',t.plan.liftPath);
 }
 // A zipline launches one rider at a time, with at least three ticks spacing.
 for(const r of s.routes.filter(r=>r.type==='zipline')){
  if((s.tick+r.id)%3!==0||s.tourists.filter(t=>t.route===r.id&&t.phase==='activity').length>=3)continue;
  const t=s.tourists.filter(t=>t.route===r.id&&t.phase==='ziplineWaiting'&&t.waitSince<s.tick).sort((a,b)=>a.waitSince-b.waitSince||a.id-b.id)[0];
  if(t)beginPhase(t,'activity',t.activity);
 }
 // A single guide serves each expedition base. Groups share a route,
 // depart together, and turn around at the destination before returning.
 for(const base of s.buildings.filter(b=>b.type==='expedition')){
  if(s.tourists.some(t=>t.rental===base.id&&t.type==='expedition'&&t.phase==='activity'))continue;
  const waiting=s.tourists.filter(t=>t.rental===base.id&&t.phase==='expeditionWaiting').sort((a,b)=>a.waitSince-b.waitSince||a.id-b.id);
  if(!waiting.length)continue;
  const first=waiting[0],group=waiting.filter(t=>t.route===first.route).slice(0,EXPEDITION_CAPACITY);
  const age=s.tick-first.waitSince;
  if(group.length<EXPEDITION_CAPACITY&&(age<10||group.length<2&&age<EXPEDITION_WAIT))continue;
  const p=s.players.find(p=>p.id===base.owner);if(!p)continue;
  const groupId=s.nextId++;
  for(const [index,t] of group.entries()){
   t.groupId=groupId;t.groupIndex=index;
   if(!t.paid){const fee=t.rentalFee??ROUTES.expedition.price;t.rentalFee=fee;t.paid=true;t.managementService=serviceFactor(p);dayStats(p,s.day).visits++;p.stats.visits++;income(s,p,fee,earns);}
   beginPhase(t,'activity',[...t.activity,...t.activity.slice(0,-1).reverse()]);
  }
  income(s,p,-Math.min(p.cash,EXPEDITION_COST),earns);
  p.expeditionTrips=(p.expeditionTrips||0)+1;
  p.expeditionPassengers=(p.expeditionPassengers||0)+group.length;
  p.expeditionRevenue=(p.expeditionRevenue||0)+group.reduce((sum,t)=>sum+t.rentalFee,0);
 }
 advanceShuttles(s,water,graph,earns);
 advanceManagement(s,r=>tripOptions(s,r,water,graph).length>0,randomUnit);
 // A shared, wave-like flow of potential visitors for each sport. At each
 // opportunity they choose among open, available attractions or stay home.
 for(const type of Object.keys(DEMAND_INTERVAL)){
  const salt=DEMAND_OFFSET[type];
  const regular=(s.tick+salt)%DEMAND_INTERVAL[type]===0;
  const extra=!regular&&(s.tick+salt)%5===0&&(s.events||[]).some(e=>e.type===type&&e.status==='active'&&s.tick<e.endTick);
  if(!regular&&!extra)continue;
  if(s.tourists.length>=180)break;
  const candidates=[];
  for(const r of s.routes.filter(r=>demandType(r.type)===type&&managementOpen(s,r)&&(!extra||sportEventForRoute(s,r)))){
   const available=tripOptions(s,r,water,graph).filter(o=>parkingUsed(s,o.parking)<PARK_CAPACITY&&!s.tourists.some(t=>t.phase==='carIn'&&t.path[0]===o.road[0]&&t.progress<2));
   if(!available.length)continue;
   const load=id=>s.tourists.filter(t=>t.plan.depot===id&&t.phase!=='carOut'&&t.phase!=='walkBack').length;
   available.sort((a,b)=>tripTotalPrice(s,r,a)-tripTotalPrice(s,r,b)||(usesShuttle(r.type)?load(a.depot)-load(b.depot):0)+.25*(parkingUsed(s,a.parking)-parkingUsed(s,b.parking)));
   candidates.push({r,option:available[0],weight:demandWeight(s,r,available[0])});
  }
  let pick=randomUnit(s.demandSeed??1,s.tick,salt)*(1+candidates.reduce((a,c)=>a+c.weight,0))-1;
  if(pick<0)continue;let chosen=null;
  for(const c of candidates){pick-=c.weight;if(pick<=0){chosen=c;break;}}
  if(!chosen)continue;const {r,option}=chosen;
  const taken=new Set(s.tourists.filter(t=>t.parking===option.parking&&t.phase!=='carOut').map(t=>t.slot));
  const slot=Array.from({length:PARK_CAPACITY},(_,i)=>i).find(i=>!taken.has(i));
  const t={id:s.nextId++,owner:r.owner,route:r.id,type:r.type,rental:option.rental,parking:option.parking,slot,plan:option,activity:[...r.path],version:s.version,rentalFee:rentalPrice(s,r.type,option.rental),paid:false,waitTicks:0,finishedActivity:false,reviewed:false};
  const event=sportEventForRoute(s,r);if(event){event.booked++;t.eventId=event.id;t.eventBib=event.booked;t.eventPace=SPORT_EVENTS[event.type].race?.86+.28*randomUnit(s.demandSeed??1,t.id,84):1;}
  beginPhase(t,'carIn',option.road);s.tourists.push(t);
 }
 updateSportEvents(s,water);
 for(const p of s.players){
  dayStats(p,s.day);
  const revenue=earns.get(p.id)||0;
  p.periodIncome=(p.periodIncome||0)+revenue;
  if(s.tick%8===0){const upkeep=s.buildings.filter(b=>b.owner===p.id).reduce((a,b)=>a+(b.type==='office'?4:b.type==='depot'?3:b.type==='parking'||b.type==='pickup'?1:2),0);const liftUpkeep=s.lifts.filter(l=>l.owner===p.id).length*3;const maintenance=upkeep+liftUpkeep,discount=Math.floor(maintenance*(p.career?.upgrades?.operations||0)/10);const policyCost=chargePolicies(s,p,Math.max(0,p.cash-maintenance+discount));p.cash=Math.max(0,p.cash-maintenance+discount-policyCost);const repayment=s.tick%64===0?collectLoan(p,s.day):0;p.lastIncome=p.periodIncome-maintenance+discount-policyCost-repayment;p.periodIncome=0;}
  p.visitors=s.tourists.filter(t=>t.owner===p.id&&t.phase!=='carOut').length;
 }
}
