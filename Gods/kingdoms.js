'use strict';
// Civilization identity, renewable mana, permanent population-driven progress,
// and server-side consent-based barter. Never expose the private identity hash.
const crypto=require('node:crypto'),C=require('./civilization');
const {brush}=require('./world');
const RES=C.RES,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),round=n=>Math.round(n*10)/10;
const COLORS=['#f1c96e','#6dc9e9','#e98e9a','#9ed37a','#c3a2ef','#f2a76e','#78d7ca','#90a5f2','#e1b5dc','#bac67a','#84d1b3','#e5a864'];
const TIERS=[
 {level:1,threshold:0,name:'Osadníci',unlocks:[]},
 {level:2,threshold:20,name:'Obec',unlocks:['warehouse']},
 {level:3,threshold:40,name:'Město',unlocks:['greenhouse','battery']},
 {level:4,threshold:80,name:'Civilizace',unlocks:['monument']}
];
const COST={settlement:18,farm:10,pump:12,hydro:16,wind:12,solar:10,fish:10,hub:15,warehouse:20,greenhouse:26,battery:24,monument:42};
const REQUIRED={warehouse:2,greenhouse:3,battery:3,monument:4};
const validToken=t=>typeof t==='string'&&/^[a-f0-9]{32,64}$/i.test(t);
const tokenHash=t=>crypto.createHash('sha256').update(t.toLowerCase()).digest('hex');
const nameOf=s=>String(s||'Stvořitel').replace(/[\x00-\x1f<>]/g,'').trim().slice(0,22)||'Stvořitel';
function init(w){if(!Array.isArray(w.kingdoms))w.kingdoms=[];if(!Array.isArray(w.trades))w.trades=[];if(!Object.hasOwn(w,'host'))w.host=null;}
function get(w,id){init(w);return w.kingdoms.find(k=>k.id===id);}
function owned(w,id){return w.buildings.filter(b=>b.owner===id);}
function level(peak){return TIERS.filter(t=>peak>=t.threshold).at(-1);}
function manaCap(k){return 180+(level(k.peak).level-1)*25;}
function basicStats(w,id){const bs=owned(w,id),settlements=bs.filter(b=>b.type==='settlement');return {bs,settlements,population:settlements.reduce((n,b)=>n+b.population,0)};}
function regen(w,k,stats=basicStats(w,k.id)){return 2.4+Math.min(3.5,stats.population*.035)+Math.min(2.25,stats.bs.filter(b=>b.type==='monument'&&b.online).length*.75);}
function claim(w,token,name){
 init(w);const actual=validToken(token)?token.toLowerCase():crypto.randomBytes(24).toString('hex'),hash=tokenHash(actual);
 let k=w.kingdoms.find(v=>v.keyHash===hash);
 if(!k){
  if(w.kingdoms.length>=24)return {ok:false,error:'Ostrov má příliš mnoho civilizací.'};
  k={id:crypto.randomUUID(),keyHash:hash,name:nameOf(name),color:COLORS[w.kingdoms.length%COLORS.length],mana:180,peak:0};
  w.kingdoms.push(k);
  if(!w.host){w.host=k.id;for(const b of w.buildings)if(!b.owner)b.owner=k.id;k.peak=basicStats(w,k.id).population;}
 }else if(name)k.name=nameOf(name);
 return {ok:true,kingdom:k,token:actual};
}
function err(error){return {ok:false,error};}
function canSpend(k,amount){return Number.isFinite(amount)&&k.mana+1e-8>=amount;}
function build(w,k,type,x,z){
 if(!Object.hasOwn(COST,type))return err('Neplatná stavba.');
 const required=REQUIRED[type]||1;
 if(level(k.peak).level<required)return err('Nejdřív dosáhni úrovně '+TIERS[required-1].name+' ('+TIERS[required-1].threshold+' obyvatel).');
 const own=basicStats(w,k.id);
 if(own.bs.length>=72)return err('Tvoje civilizace dosáhla limitu 72 staveb.');
 if(type==='settlement'&&own.settlements.length>0&&k.peak<own.settlements.length*20)return err('Další osadu odemkneš při '+(own.settlements.length*20)+' dosažených obyvatelích.');
 const cost=type==='settlement'&&own.settlements.length>0?35:COST[type];
 if(!canSpend(k,cost))return err('Nedostatek many.');
 const r=C.build(w,type,x,z,k.id);
 if(r.ok){k.mana=Math.max(0,k.mana-cost);k.peak=Math.max(k.peak,basicStats(w,k.id).population);}
 return r;
}
function brushCost(a){if(![a.radius,a.power].every(Number.isFinite))return Infinity;return .25+clamp(a.radius,1.4,12)**2*.018*clamp(a.power,.1,2);}
function sculpt(w,k,a){const cost=brushCost(a);if(!canSpend(k,cost))return err('Nedostatek many. Počkej na její obnovu.');if(!brush(w,a))return err('Neplatná úprava terénu.');k.mana=Math.max(0,k.mana-cost);return {ok:true};}
function demolish(w,k,id){const b=w.buildings.find(b=>b.id===id);if(!b)return err('Stavba neexistuje.');if(b.owner!==k.id)return err('Cizí stavby nemůžeš zbourat.');const r=C.demolish(w,id);if(r.ok)w.trades=w.trades.filter(t=>t.source!==id&&t.target!==id);return r;}
function rename(w,k,id,name){const b=w.buildings.find(b=>b.id===id&&b.type==='settlement');if(!b)return err('Osada neexistuje.');if(b.owner!==k.id)return err('Cizí osadu nemůžeš přejmenovat.');b.name=nameOf(name);return {ok:true};}
function settlement(w,id){return Number.isInteger(id)?w.buildings.find(b=>b.id===id&&b.type==='settlement'):null;}
function activeTrade(w,t){return t.expires>w.simTime&&!!settlement(w,t.source)&&!!settlement(w,t.target);}
function prune(w){init(w);w.trades=w.trades.filter(t=>activeTrade(w,t));}
function quantity(v,min){return Number.isInteger(v)&&v>=min&&v<=500;}
function enoughStock(b,r,n){return (b.stock[r]||0)+1e-8>=n;}
function freeSpace(b,r,n){return (b.stock[r]||0)+n<=(b.capacity[r]||0)+1e-8;}
function offer(w,k,a){
 prune(w);const source=settlement(w,a.source),target=settlement(w,a.target);
 if(!source||source.owner!==k.id||!target||!target.owner||target.owner===k.id)return err('Vyber vlastní a cizí osadu.');
 if(!RES.includes(a.give)||!RES.includes(a.want)||!quantity(a.amount,1)||!quantity(a.request,0)||(a.request>0&&a.give===a.want))return err('Zadej různé zdroje a platné množství.');
 if(!enoughStock(source,a.give,a.amount))return err('V osadě nemáš tolik zásob.');
 if(w.trades.length>=48||w.trades.filter(t=>t.from===k.id).length>=4)return err('Nejdřív vyřiď čekající nabídky.');
 const t={id:crypto.randomUUID(),from:k.id,to:target.owner,source:source.id,target:target.id,give:a.give,amount:a.amount,want:a.want,request:a.request,expires:w.simTime+180};
 w.trades.push(t);return {ok:true,trade:t};
}
function reply(w,k,id,decision){
 prune(w);const t=w.trades.find(t=>t.id===id);if(!t)return err('Nabídka už není dostupná.');
 if(decision==='cancel'){if(t.from!==k.id&&t.to!==k.id)return err('Toto není tvoje nabídka.');w.trades=w.trades.filter(a=>a.id!==id);return {ok:true,trade:t};}
 if(decision!=='accept'||t.to!==k.id)return err('Nabídku může přijmout jen adresát.');
 const a=settlement(w,t.source),b=settlement(w,t.target);
 if(!a||!b||a.owner!==t.from||b.owner!==t.to)return err('Osada už není dostupná.');
 if(!enoughStock(a,t.give,t.amount)||!enoughStock(b,t.want,t.request))return err('Nedostatek zásob pro výměnu.');
 if(!freeSpace(b,t.give,t.amount)||(t.request>0&&!freeSpace(a,t.want,t.request)))return err('V některém skladu není dost místa.');
 // Atomic exchange, after checking ownership, balances, and both capacities.
 a.stock[t.give]-=t.amount;b.stock[t.give]+=t.amount;
 if(t.request){b.stock[t.want]-=t.request;a.stock[t.want]+=t.request;}
 w.trades=w.trades.filter(a=>a.id!==id);
 return {ok:true,trade:t};
}
function tick(w,dt=.05){init(w);for(const k of w.kingdoms){const st=basicStats(w,k.id);k.peak=Math.max(k.peak,st.population);k.mana=Math.min(manaCap(k),k.mana+regen(w,k,st)*dt);}if(w.trades.length)prune(w);}
function stats(w,k){
 const s=basicStats(w,k.id),tier=level(k.peak),next=TIERS[tier.level]||null;
 const resources=Object.fromEntries(RES.map(r=>[r,{production:0,demand:0,stock:0,capacity:0}]));
 for(const g of w.stats?.groups||[])if(g.owner===k.id)for(const r of RES){resources[r].production+=g.production[r];resources[r].demand+=g.demand[r];}
 for(const b of s.settlements)for(const r of RES){resources[r].stock+=b.stock[r];resources[r].capacity+=b.capacity[r];}
 for(const r of RES)for(const key of Object.keys(resources[r]))resources[r][key]=round(resources[r][key]);
 return {id:k.id,name:k.name,color:k.color,mana:round(k.mana),manaCap:manaCap(k),regen:round(regen(w,k,s)),peak:k.peak,level:tier.level,title:tier.name,next:next?.threshold??null,nextTitle:next?.name??null,unlocks:next?.unlocks??[],population:s.population,settlements:s.settlements.length,habitable:s.settlements.filter(b=>b.population>0).length,buildings:s.bs.length,resources};
}
function snapshot(w){init(w);prune(w);return {host:w.host,kingdoms:w.kingdoms.map(k=>stats(w,k)),trades:w.trades.map(t=>({...t,remaining:Math.max(0,Math.ceil(t.expires-w.simTime))}))};}
function save(w){init(w);return {host:w.host,kingdoms:w.kingdoms,trades:w.trades};}
function restore(w,data){
 init(w);if(!data)return;
 w.kingdoms=Array.isArray(data.kingdoms)?data.kingdoms.filter(k=>k&&typeof k.id==='string'&&/^[a-f0-9]{64}$/.test(k.keyHash||'')&&/^#[a-f0-9]{6}$/i.test(k.color||'')).slice(0,24).map(k=>({id:k.id,keyHash:k.keyHash,name:nameOf(k.name),color:k.color,peak:Math.max(0,Math.floor(Number(k.peak)||0)),mana:clamp(Number(k.mana)||0,0,255)})):[];
 w.host=get(w,data.host)?.id??w.kingdoms[0]?.id??null;
 // Preserve existing civilization ownership; adopt unowned migrated structures.
 for(const b of w.buildings)if(!get(w,b.owner))b.owner=w.host;
 w.trades=Array.isArray(data.trades)?data.trades.filter(t=>t&&typeof t.id==='string'&&get(w,t.from)&&get(w,t.to)&&RES.includes(t.give)&&RES.includes(t.want)&&quantity(t.amount,1)&&quantity(t.request,0)&&Number.isFinite(t.expires)).slice(0,48):[];
 prune(w);
}
function carryIdentity(old,newWorld){init(old);init(newWorld);newWorld.host=old.host;newWorld.kingdoms=old.kingdoms.map(k=>({...k,mana:180,peak:0}));}
module.exports={TIERS,COST,REQUIRED,init,get,claim,build,sculpt,demolish,rename,offer,reply,tick,stats,snapshot,save,restore,carryIdentity,brushCost};
