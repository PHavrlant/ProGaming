'use strict';
const {N,SIZE,idx}=require('./world');
const DT=.05,ECON=.5,MAX_BUILDINGS=220,LINK=15,HUB_LINK=25;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const TYPES={
 settlement:{name:'Osada',r:2.1,description:'Založí osadu s osmi obyvateli. Při dostatku zdrojů sama staví domy.'},
 farm:{name:'Pole',r:2.35,description:'Produkuje potraviny. Potřebuje vodu ze sítě, rovný a nezaplavený terén.'},
 pump:{name:'Vodárna',r:1.2,description:'Čerpá skutečnou vodu z okolí a potřebuje malý příkon elektřiny.'},
 hydro:{name:'Vodní elektrárna',r:1.65,description:'Vyrábí energii podle skutečného průtoku vody v okolních buňkách.'},
 wind:{name:'Větrná elektrárna',r:1.15,description:'Vyrábí energii. Na vyšších místech je účinnější.'},
 solar:{name:'Solární elektrárna',r:1.7,description:'Vyrábí energii ve dne, méně za deště.'},
 fish:{name:'Rybářství',r:1.45,description:'Získává potraviny z blízké hlubší vody.'},
 hub:{name:'Zásobovací centrum',r:1.55,description:'Spojuje stavby do delší sítě a zvětšuje sklady vody, jídla i energie.'},
 warehouse:{name:'Velký sklad',r:1.65,description:'Zvyšuje zásoby vody a jídla.'},
 greenhouse:{name:'Skleník',r:1.9,description:'Účinnější zemědělství. Vyrábí více jídla při mírné spotřebě vody.'},
 battery:{name:'Akumulátor',r:1.45,description:'Ukládá velké množství energie pro noc nebo výpadky.'},
 monument:{name:'Monument',r:1.7,description:'Zvyšuje obnovu many civilizace.'}
};
const RES=['water','food','energy'];
const names=['Borová','Říční','Kamenná','Jezerní','Lučná','Větrná','Slunečná','Dubová','Údolní','Pobřežní'];
const round=(v,n=1)=>Math.round(v*10**n)/10**n;
function cell(x,z){return idx(clamp(Math.round(x),0,SIZE),clamp(Math.round(z),0,SIZE))}
function sample(w,x,z,r=1.5){
 const cx=clamp(Math.round(x),0,SIZE),cz=clamp(Math.round(z),0,SIZE),at=cell(cx,cz);let min=Infinity,max=-Infinity,depth=0,wet=0,high=0,count=0;
 for(let Z=Math.max(0,Math.floor(z-r));Z<=Math.min(SIZE,Math.ceil(z+r));Z++)for(let X=Math.max(0,Math.floor(x-r));X<=Math.min(SIZE,Math.ceil(x+r));X++){
  if(Math.hypot(X-x,Z-z)>r)continue;const i=idx(X,Z),h=w.h[i],d=w.w[i];count++;min=Math.min(min,h);max=Math.max(max,h);depth+=d;high=Math.max(high,d);if(d>.12)wet++;
 }
 return {height:w.h[at],slope:count?max-min:0,depth:depth/Math.max(1,count),wet:wet/Math.max(1,count),maxDepth:high};
}
function nearbyWet(w,x,z,r,minimum=.08){
 const list=[];for(let Z=Math.max(0,Math.floor(z-r));Z<=Math.min(SIZE,Math.ceil(z+r));Z++)for(let X=Math.max(0,Math.floor(x-r));X<=Math.min(SIZE,Math.ceil(x+r));X++){
  if(Math.hypot(X-x,Z-z)>r)continue;const i=idx(X,Z);if(w.w[i]>minimum)list.push(i);
 }return list;
}
function heatAt(w,x,z,r=1.5){
 if(!w.lava)return 0;let heat=0;for(let Z=Math.max(0,Math.floor(z-r));Z<=Math.min(SIZE,Math.ceil(z+r));Z++)for(let X=Math.max(0,Math.floor(x-r));X<=Math.min(SIZE,Math.ceil(x+r));X++)if(Math.hypot(X-x,Z-z)<=r)heat=Math.max(heat,w.lava[idx(X,Z)]);return heat;
}
function validBuild(w,type,x,z){
 if(!Object.hasOwn(TYPES,type)||![x,z].every(Number.isFinite))return {ok:false,error:'Neplatná stavba.'};
 if(w.buildings.length>=MAX_BUILDINGS)return {ok:false,error:'Ostrov dosáhl limitu staveb.'};
 if(x<3||z<3||x>SIZE-3||z>SIZE-3)return {ok:false,error:'Příliš blízko hranice ostrova.'};
 x=Math.round(x*2)/2;z=Math.round(z*2)/2;const p={x,z},def=TYPES[type];
 for(const b of w.buildings){
  if(dist(p,b)<def.r+TYPES[b.type].r+.55)return {ok:false,error:'Místo je již zastavěné.'};
  if(type==='settlement'&&b.type==='settlement'&&dist(p,b)<12)return {ok:false,error:'Osady musí mít alespoň 12 m prostoru.'};
  if(b.type==='settlement'&&b.houses.some(h=>dist(p,h)<def.r+.75))return {ok:false,error:'Místo je zastavěné domy.'};
 }
 const s=sample(w,x,z,def.r);
 if(heatAt(w,x,z,def.r)>.035)return {ok:false,error:'Horká láva! Počkej, až vychladne.'};
 if(type!=='hydro'&&(s.height<.05||s.depth>.18||s.maxDepth>.45))return {ok:false,error:'Vyber suchý terén nad hladinou.'};
 if(type==='settlement'&&s.slope>1.8)return {ok:false,error:'Nejprve zarovnej místo pro osadu.'};
 if(['farm','greenhouse'].includes(type)&&s.slope>1.35)return {ok:false,error:'Pole potřebuje rovný terén.'};
 if(!['settlement','farm','greenhouse','hydro'].includes(type)&&s.slope>2.65)return {ok:false,error:'Terén je příliš strmý.'};
 return {ok:true,x,z};
}
function makeStock(){return {water:35,food:35,energy:22}}
function build(w,type,x,z,owner=null){
 const check=validBuild(w,type,x,z);if(!check.ok)return check;
 const id=w.nextId++, b={id,type,owner,x:check.x,z:check.z,name:type==='settlement'?names[(id-1)%names.length]+' '+id:TYPES[type].name,health:100,output:0,flow:0,flowAngle:0,status:'Výstavba',group:0,linked:false};
 if(type==='settlement')Object.assign(b,{population:8,stock:makeStock(),capacity:{water:48,food:48,energy:32},balance:{water:0,food:0,energy:0},supply:{water:1,food:1,energy:1},trend:0,progress:0,houses:[],housing:8,condition:'Nová osada'});
 w.buildings.push(b);return {ok:true,building:b};
}
function demolish(w,id,x,z){
 let b=w.buildings.find(b=>b.id===id);
 if(!b&&[x,z].every(Number.isFinite))b=[...w.buildings].filter(b=>dist(b,{x,z})<=TYPES[b.type].r+1).sort((a,b)=>dist(a,{x,z})-dist(b,{x,z}))[0];
 if(!b)return {ok:false,error:'Žádná stavba na tomto místě.'};
 w.buildings=w.buildings.filter(s=>s.id!==b.id);return{ok:true,building:b};
}
function linkedGroups(w){
 const bs=w.buildings,par=bs.map((_,i)=>i);
 const root=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i]}return i};
 const edges=[];
 for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){
  const a=bs[i],b=bs[j];if((a.owner??null)!==(b.owner??null))continue;if(a.health<12||b.health<12||a.online===false||b.online===false)continue;
  const range=a.type==='hub'||b.type==='hub'?HUB_LINK:LINK;
  if(dist(a,b)<=range){let A=root(i),B=root(j);if(A!==B){par[B]=A;edges.push([a.id,b.id]);}}
 }
 const groups=new Map();
 for(let i=0;i<bs.length;i++){let r=root(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(bs[i]);}
 return {groups:[...groups.values()],edges};
}
function beforeCivil(w){
 w.simTime+=DT;w.dayTime=(w.dayTime+DT/140)%1;
 // Natural springs have a finite source rate, limited to a shallow local head.
 w.flow=true;
 const head=w.weatherDrought?.21:.65,springFactor=w.weatherDrought?.15:1;
 {
  for(const s of w.springs)for(const [dx,dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
   const i=cell(s.x+dx,s.z+dz);w.w[i]+=clamp(head-w.w[i],0,s.rate*springFactor*DT);
  }
  // The outside ocean is a real sink/source at the map boundary.
  for(let i=0;i<N;i++)for(const j of [idx(i,0),idx(i,SIZE),idx(0,i),idx(SIZE,i)]){
   const dest=Math.max(0,-w.h[j]);w.w[j]+=(dest-w.w[j])*.075;
  }
 }
}
function sampleFlow(w,b){
 const x=Math.round(b.x),z=Math.round(b.z);
 let fx=0,fz=0;
 for(let k=-2;k<=2;k++){
  const i=cell(x,z+k),j=cell(x+k,z);
  fx+=w.flowX[i]/DT;fz+=w.flowZ[j]/DT;
 }
 const q=Math.max(Math.abs(fx),Math.abs(fz)),angle=Math.abs(fx)>=Math.abs(fz)?(fx>=0?0:Math.PI):(fz>=0?Math.PI/2:-Math.PI/2);
 return {q,angle};
}
function afterWater(w){
 for(const b of w.buildings)if(b.type==='hydro'){
  const f=sampleFlow(w,b);b.flow=(b.flow||0)*.91+f.q*.09;
  if(f.q>.025)b.flowAngle=f.angle;
 }
 if(Math.round(w.simTime/DT)%10===0)economy(w,ECON);
}
function getHouseSlots(w,s){
 const slots=[],otherHouses=w.buildings.filter(b=>b.type==='settlement'&&b.id!==s.id).flatMap(b=>b.houses||[]);
 for(const [radius,num] of [[3.1,8],[5.3,14],[7.5,20]]){
  for(let i=0;i<num;i++){
   const a=i*Math.PI*2/num+(s.id*.81+radius*.17),p={x:round(s.x+Math.cos(a)*radius,2),z:round(s.z+Math.sin(a)*radius,2)};
   if(p.x<1||p.z<1||p.x>SIZE-1||p.z>SIZE-1)continue;
   const t=sample(w,p.x,p.z,.8);
   if(t.height<.05||t.depth>.30||t.slope>1.65||heatAt(w,p.x,p.z,.8)>.03)continue;
   if(w.buildings.some(b=>b.id!==s.id&&dist(b,p)<TYPES[b.type].r+.85)||otherHouses.some(b=>dist(b,p)<1.55)||slots.some(b=>dist(b,p)<1.55))continue;
   slots.push(p);
  }
 }
 return slots;
}
function updateHouses(w,s,slots){
 const wanted=Math.max(0,Math.ceil((s.population-4)/4)),existing=[];
 for(const a of s.houses||[]){
  const p=slots.find(b=>Math.hypot(a.x-b.x,a.z-b.z)<.05);if(p&&existing.length<wanted)existing.push(p);
 }
 for(const p of slots){if(existing.length>=wanted)break;if(!existing.some(a=>dist(a,p)<.01))existing.push(p)}
 s.houses=existing;s.housing=Math.min(160,4+4*slots.length);
}
function takeWater(w,list,units,dt){
 // Resource units abstract drinking-water demand. A measured portion of
 // actual landscape volume is removed; tiny isolated puddles run out.
 const requested=units*dt*.035;let available=0;for(const i of list)available+=Math.max(0,w.w[i]-.035);
 if(available<=0||requested<=0)return 0;
 const amount=Math.min(requested,available);for(const i of list){const part=Math.max(0,w.w[i]-.035)/available;w.w[i]=Math.max(0,w.w[i]-part*amount);}
 return amount/(dt*.035);
}
function economy(w,dt=ECON){
 let totalPop=0,cities=0,habitable=0;
 const totals={water:{production:0,demand:0,stock:0},food:{production:0,demand:0,stock:0},energy:{production:0,demand:0,stock:0}};
 const raining=!!w.weatherRain,drought=!!w.weatherDrought;
 const sun=Math.max(0,Math.sin((w.dayTime-.25)*Math.PI*2));
 const allStats=[];
 // First update condition, independent of supply groups.
 for(const b of w.buildings){
  let s=sample(w,b.x,b.z,TYPES[b.type].r*.83);
  const flood=b.type==='hydro'?0:b.type==='fish'?Math.max(0,s.depth-.65):s.depth;
  const steep=b.type==='hydro'?0:Math.max(0,s.slope-(['farm','greenhouse'].includes(b.type)?1.5:2.4));
  const heat=heatAt(w,b.x,b.z,TYPES[b.type].r);
  const damage=Math.max(0,flood-.17)*7+steep*1.7+Math.min(18,heat*38);
  b.health=clamp(b.health+(damage>0?-Math.min(20,damage):1.1)*dt,0,100);
  b.flood=flood;b.heat=heat;b.online=heat<.06&&b.health>=12&&(b.type==='hydro'||flood<.35)&&(!['farm','greenhouse'].includes(b.type)||s.slope<1.5);
  b.output=0;b.status=b.online?'Připraveno':heat>=.06?'Zasaženo lávou':flood>=.35?'Zatopeno':b.health<12?'Poškozeno':'Strmý terén';
  b.linked=false;b.group=0;
 }
 const groups=linkedGroups(w);
 for(const g of groups.groups){
  const villages=g.filter(b=>b.type==='settlement'),hubs=g.filter(b=>b.type==='hub'&&b.online),warehouses=g.filter(b=>b.type==='warehouse'&&b.online),batteries=g.filter(b=>b.type==='battery'&&b.online);
  const owner=g[0].owner??null;
  const group=Math.min(...g.map(b=>b.id));for(const b of g){b.group=group;b.linked=villages.length>0;}
  const pop=villages.reduce((s,b)=>s+b.population,0);let production={water:0,food:0,energy:0},demand={water:pop*.105,food:pop*.12,energy:pop*.075},stock={water:0,food:0,energy:0};
  const pools={water:0,food:0,energy:0};
  const caps={water:0,food:0,energy:0};
  for(const v of villages){
   const extra=hubs.length*75/Math.max(1,villages.length);
   const foodWater=warehouses.length*110/Math.max(1,villages.length),energyStorage=batteries.length*190/Math.max(1,villages.length);
   v.capacity={water:Math.max(40,18+v.population*3.6)+extra+foodWater,food:Math.max(40,18+v.population*3.6)+extra+foodWater,energy:Math.max(28,14+v.population*2.7)+extra+energyStorage};
   for(const r of RES){stock[r]+=Math.max(0,v.stock[r]||0);caps[r]+=v.capacity[r];}
  }
  const pumps=[],farms=[];
  for(const b of g){
   if(b.type==='settlement')continue;
   if(!b.online)continue;
   const eff=clamp(b.health/100,.1,1);
   if(b.type==='wind'){
    const altitude=sample(w,b.x,b.z,.7).height;
    b.output=(1.9+Math.min(4.3,Math.max(0,altitude)*.43))*.60*(raining?1.12:1)*eff;production.energy+=b.output;b.status='Vyrábí energii';
   }else if(b.type==='solar'){
    b.output=2.9*sun*(raining?.68:1)*eff;production.energy+=b.output;b.status=b.output>.05?'Vyrábí energii':sun>0?'Nízké osvětlení':'Noc';
   }else if(b.type==='hydro'){
    b.output=Math.min(9.5,b.flow*4.8)*eff;production.energy+=b.output;b.status=b.output>.06?'Proudí voda':'Bez průtoku';
   }else if(b.type==='pump'){
    const wet=nearbyWet(w,b.x,b.z,4,.075);let depth=0;for(const i of wet)depth+=w.w[i]-.035;
    const potential=Math.min(5.4,depth*2.8)*eff;
    if(potential>.04&&villages.length){pumps.push({b,wet,potential,need:.38+potential*.11});b.status='Čerpá vodu';}
    else b.status=!villages.length?'Bez napojené osady':'Bez vody v dosahu';
   }else if(b.type==='farm'||b.type==='greenhouse'){
    const s=sample(w,b.x,b.z,2);
    const fertility=clamp(1.05-Math.max(0,s.height-6)*.045-s.slope*.12,.3,1);
    const advanced=b.type==='greenhouse';
    farms.push({b,need:(advanced?.8:.65)*(drought?1.65:1)*eff,potential:(advanced?7.8:4.7)*fertility*eff});b.status=advanced?'Skleník':'Pole';
   }else if(b.type==='fish'){
    const wet=nearbyWet(w,b.x,b.z,4.2,.30),fish=Math.min(1,wet.length/14);
    b.output=3.0*fish*eff;production.food+=b.output;b.status=fish>.1?'Loví ryby':'Bez hluboké vody';
   }else if(b.type==='hub')b.status='Přenos a sklady';
   else if(b.type==='warehouse')b.status='Zásoby vody a jídla';
   else if(b.type==='battery')b.status='Ukládání energie';
   else if(b.type==='monument')b.status='Obnova many';
  }
  // Allocate power fairly between housing and pumps. The stock can buffer a night.
  const farmNeed=farms.reduce((s,p)=>s+p.need,0),waterNeed=demand.water+farmNeed;
  const pumpPotential=pumps.reduce((s,p)=>s+p.potential,0);
  const pumpScale=pumpPotential>0?clamp((waterNeed+Math.max(0,caps.water-stock.water)/dt)/pumpPotential,0,1):0;
  for(const p of pumps){p.potential*=pumpScale;p.need=p.potential>.01?.38+p.potential*.11:0;}
  const powerInfra=pumps.reduce((s,p)=>s+p.need,0),energyNeed=demand.energy+powerInfra;
  const energyAvailable=stock.energy+production.energy*dt;
  const energyRatio=energyNeed>0?clamp(energyAvailable/(energyNeed*dt),0,1):1;
  demand.energy=energyNeed;
  pools.energy=Math.max(0,energyAvailable-energyNeed*dt);
  for(const p of pumps){p.b.output=takeWater(w,p.wet,p.potential*energyRatio,dt);production.water+=p.b.output;if(energyRatio<.8)p.b.status='Málo energie';}
  const waterAvailable=stock.water+production.water*dt,waterRatio=waterNeed>0?clamp(waterAvailable/(waterNeed*dt),0,1):1;
  demand.water=waterNeed;pools.water=Math.max(0,waterAvailable-waterNeed*dt);
  for(const f of farms){const irrigation=clamp(waterRatio+(raining?.28:0),0,1);f.b.output=f.potential*(.12+.88*irrigation);production.food+=f.b.output;f.b.status=irrigation<.75?'Málo závlahy':'Sklizeň';}
  const foodAvailable=stock.food+production.food*dt,foodRatio=demand.food>0?clamp(foodAvailable/(demand.food*dt),0,1):1;
  pools.food=Math.max(0,foodAvailable-demand.food*dt);
  const supply={water:waterRatio,food:foodRatio,energy:energyRatio};
  // Every settlement of the connected network gets the same relative fill level.
  // Connecting/disconnecting networks does not create resources.
  for(const r of RES){pools[r]=Math.min(caps[r],pools[r]);totals[r].production+=production[r];totals[r].demand+=demand[r];totals[r].stock+=pools[r];}
  for(const b of villages){
   for(const r of RES){
    b.stock[r]=caps[r]>0?pools[r]*b.capacity[r]/caps[r]:0;
    b.balance[r]=villages.length?(production[r]-demand[r])*(pop?b.population/pop:1/villages.length):0;
    b.supply[r]=supply[r];
   }
   const slots=getHouseSlots(w,b);b.housing=Math.min(160,4+4*slots.length);
   const houseFlood=(b.houses||[]).length?b.houses.reduce((s,h)=>s+sample(w,h.x,h.z,.55).depth,0)/b.houses.length:0;
   const danger=Math.max(b.flood,houseFlood),houseHeat=(b.houses||[]).reduce((m,h)=>Math.max(m,heatAt(w,h.x,h.z,.6)),0),heat=Math.max(b.heat||0,houseHeat);
   const minRatio=Math.min(...RES.map(r=>supply[r])),stockFill=Math.min(...RES.map(r=>b.capacity[r]?b.stock[r]/b.capacity[r]:0));
   let rate=0;
   if(heat>.035){rate=-Math.min(2.8,.4+heat*2);b.condition='Sopečná erupce / láva';}
   else if(danger>.25||b.health<25){rate=-Math.min(2.2,.28+danger*.58);b.condition='Záplavy / poškození';}
   else if(minRatio<.98){rate=-Math.min(1.8,.22+(1-minRatio)*.8+b.population*.003);b.condition='Nedostatek '+(supply.water<=supply.food&&supply.water<=supply.energy?'vody':supply.food<=supply.energy?'jídla':'energie');}
   else if(b.population>b.housing){rate=-.35;b.condition='Málo prostoru';}
   else if(stockFill>.22&&(RES.every(r=>production[r]+.01>=demand[r])||stockFill>.52)&&b.population<b.housing){
    rate=.13+b.population*.0065;b.condition=b.population?'Osada roste':'Přicházejí osadníci';
   }else b.condition=b.population?'Stabilní':'Opuštěná';
   // Fractional population progress makes settlement growth gradual.
   b.progress=clamp((b.progress||0)+rate*dt,-1.99,1.99);
   if(b.progress>=1&&b.population<b.housing){b.population++;b.progress-=1;}
   if(b.progress<=-1&&b.population>0){b.population--;b.progress+=1;}
   if(b.population===0&&rate<0)b.progress=0;
   b.trend=rate;
   updateHouses(w,b,slots);
   b.status=b.condition;totalPop+=b.population;cities++;if(b.population>0)habitable++;
  }
  allStats.push({id:group,owner,settlements:villages.length,population:pop,production,demand});
 }
 w.peakPopulation=Math.max(w.peakPopulation||0,totalPop);
 w.stats={population:totalPop,settlements:cities,habitable,buildings:w.buildings.length,peak:w.peakPopulation,resources:totals,groups:allStats,links:groups.edges,dayTime:w.dayTime};
 return w.stats;
}
function serialize(w){
 const stats=w.stats||{population:0,settlements:0,habitable:0,buildings:w.buildings.length,peak:w.peakPopulation,resources:Object.fromEntries(RES.map(r=>[r,{production:0,demand:0,stock:0}])),groups:[],links:[],dayTime:w.dayTime};
 return {size:SIZE,springs:w.springs.map(s=>({x:s.x,z:s.z})),stats:{...stats,dayTime:w.dayTime,resources:Object.fromEntries(RES.map(r=>[r,Object.fromEntries(Object.entries(stats.resources[r]).map(([k,v])=>[k,round(v,1)]))])),groups:stats.groups.map(g=>({id:g.id,owner:g.owner??null,settlements:g.settlements,population:g.population,production:Object.fromEntries(RES.map(r=>[r,round(g.production[r],1)])),demand:Object.fromEntries(RES.map(r=>[r,round(g.demand[r],1)]))}))},buildings:w.buildings.map(b=>{
 const base={id:b.id,type:b.type,owner:b.owner??null,x:b.x,z:b.z,name:b.name,health:Math.round(b.health),output:round(b.output,2),flow:round(b.flow,2),flowAngle:b.flowAngle,status:b.status,group:b.group,linked:b.linked,online:!!b.online,flood:round(b.flood||0,2),heat:round(b.heat||0,2)};
 if(b.type==='settlement')Object.assign(base,{population:b.population,housing:b.housing,stock:Object.fromEntries(RES.map(r=>[r,round(b.stock[r],1)])),capacity:Object.fromEntries(RES.map(r=>[r,round(b.capacity[r],1)])),balance:Object.fromEntries(RES.map(r=>[r,round(b.balance[r],2)])),supply:Object.fromEntries(RES.map(r=>[r,round(b.supply[r]*100,0)])),trend:round(b.trend,2),condition:b.condition,houses:b.houses});
 return base;
 })};
}
module.exports={TYPES,RES,LINK,HUB_LINK,MAX_BUILDINGS,DT,ECON,validBuild,build,demolish,sample,nearbyWet,sampleFlow,beforeCivil,afterWater,linkedGroups,economy,serialize};
