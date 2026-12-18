import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import crypto from 'node:crypto';
import {startSportEvent,updateSportEvents,geometry,MAP_SIZES,DEFAULT_MAP_SIZE,N,TYPES,ROUTES,ROAD,COLOR,createWorld,canBuild,routePath,dist,coords,idx,inside,advance,flow,roadPath,roadNetwork,refreshBoatRoutes,syncShuttles,liftPath,liftCost,routeUnits,rentalProducts,defaultRentalPrices,MIN_RENT_PRICE,MAX_RENT_PRICE,createPlayerStats,ziplineStations,usesLift} from './public/world.js';
import {newCareer,careerAction} from './public/career.js';
import {newManagement,managementAction} from './public/management.js';
import {newBank,bankAction} from './public/bank.js';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
export const rooms=new Map();
const id=()=>crypto.randomBytes(12).toString('hex');
const code=()=>crypto.randomBytes(3).toString('hex').toUpperCase();
function addPlayer(room,name){
 const s=room.s, p={id:id(),name:String(name||'Cestovatel').trim().slice(0,22)||'Cestovatel',color:COLOR[s.players.length%COLOR.length],cash:6500,lastIncome:0,visitors:0,total:0,stats:createPlayerStats(s.day),career:newCareer(),management:newManagement(s.tick),bank:newBank()};
 s.players.push(p);s.version++;
 room.tokens.set(p.id,id());
 return p;
}
function makeRoom(name,options={}){let c;do{c=code()}while(rooms.has(c));let room={code:c,s:createWorld(crypto.randomBytes(4).readUInt32LE(0),options),tokens:new Map(),touched:Date.now()};rooms.set(c,room);return {room,p:addPlayer(room,name)};}
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const view=(room,p)=>({code:room.code,you:p.id,token:room.tokens.get(p.id),state:room.s});
const fail=(msg)=>{throw new Error(msg)};
function valid(i,size){return Number.isInteger(i)&&i>=0&&i<size*size;}
export function act(s,p,a){
 if(['careerPromote','contractAccept','contractCancel','contractClaim','careerUpgrade'].includes(a.kind)){careerAction(s,p,a);s.version++;return;}
 if(a.kind==='sportEvent'){startSportEvent(s,p,a.routeId);s.version++;return;}
 if(['managementPolicy','managementDispatch','managementRoute','managementResolve'].includes(a.kind)){managementAction(s,p,a);s.version++;return;}
 if(['bankBorrow','bankRepay'].includes(a.kind)){bankAction(s,p,a);s.version++;return;}
 const {N,coords,idx,inside}=geometry(s);
 const i=a.i;
 if(!['build','route','road','lift','raise','lower','spring','delete','price'].includes(a.kind))fail('Neznámá akce.');
 if(!valid(i,N))fail('Neplatné místo.');
 const pay=cost=>{if(p.cash<cost)fail('Nedostatek peněz. Úvěr najdeš v Řízení → Banka.');p.cash-=cost;};
 if(a.kind==='build'){
  const why=canBuild(s,a.type,i,p.id);if(why)fail(why);pay(TYPES[a.type].cost);
  const rates=defaultRentalPrices(a.type);s.buildings.push({id:s.nextId++,owner:p.id,type:a.type,i,...(Object.keys(rates).length?{prices:rates}:{})});
 }else if(a.kind==='price'){
  const b=s.buildings.find(q=>q.i===i&&q.id===a.buildingId);
  if(!b||b.owner!==p.id)fail('Cenu může upravit jen majitel této půjčovny.');
  const allowed=rentalProducts(b.type),prices=a.prices;
  if(!allowed.length||!prices||typeof prices!=='object'||Array.isArray(prices)||!Object.keys(prices).length)fail('Tady není půjčovna s ceníkem.');
  for(const [type,price] of Object.entries(prices)){
   if(!allowed.includes(type)||!Number.isInteger(price)||price<MIN_RENT_PRICE||price>MAX_RENT_PRICE)fail('Cena musí být celé číslo od '+MIN_RENT_PRICE+' do '+MAX_RENT_PRICE+' Kč.');
  }
  b.prices={...defaultRentalPrices(b.type),...b.prices,...prices};
 }else if(a.kind==='route'){
  if(!valid(a.end,N))fail('Neplatný konec trasy.');
  const found=routePath(s,a.type,i,a.end,p.id);if(!found||found.length<3)fail(a.type==='lake'?'Vyber nástup u břehu a vzdálenější bod na stejném jezeře.':a.type==='bike'?'Uzavřený cyklookruh nelze vytvořit. Zkus jiné body na mírném terénu (4–23 polí od sebe).':a.type==='expedition'?'Vyber suchý průchodný cíl expedice 4–32 polí od nástupu.':a.type==='zipline'?'Vyber dva volné suché body 5–30 polí od sebe s převýšením alespoň 1,2. Lano musí vést nad terénem.':a.type==='downhill'?'Vyber suchý horský svah shora dolů (4–27 polí mezi body), bez příliš strmých úseků.':'Trasu nelze propojit. Vyber jiné body (nejméně 3 pole).');
  if(routeUnits(a.type,found)>55)fail('Trasa je příliš dlouhá. Rozděl ji na kratší úseky.');
  if(s.routes.some(r=>r.owner===p.id&&r.type===a.type&&r.path.some((q,k)=>k>0&&(usesLift(a.type)?found.some((t,j)=>j>0&&(t===q&&found[j-1]===r.path[k-1]||t===r.path[k-1]&&found[j-1]===q)):found.includes(q)&&found.includes(r.path[k-1])))))fail('Trasa se překrývá s již existující vlastní trasou.');
  pay(routeUnits(a.type,found)*ROUTES[a.type].cost);s.routes.push({id:s.nextId++,owner:p.id,type:a.type,path:found,anchors:[i,a.end]});
 }else if(a.kind==='road'){
  if(!valid(a.end,N))fail('Neplatný konec silnice.');
  const found=roadPath(s,i,a.end);if(!found||found.length<2)fail('Silnici nelze propojit. Zkus mírnější svah.');
  if(found.length>75)fail('Silnice je příliš dlouhá. Rozděl ji na úseky.');
  const graph=roadNetwork(s),fresh=found.slice(1).some((j,k)=>!graph.get(found[k])?.has(j));
  if(!fresh)fail('Tady už silnice vede.');
  pay(found.length*ROAD.cost);s.roads.push({id:s.nextId++,owner:p.id,path:found});
 }else if(a.kind==='lift'){
  if(!valid(a.end,N))fail('Neplatná horní stanice.');
  const found=liftPath(s,i,a.end);if(!found)fail('Lanovka potřebuje dvě volné suché stanice, dolní níže než horní (3–27 polí).');
  pay(liftCost(found));s.lifts.push({id:s.nextId++,owner:p.id,bottom:i,top:a.end,path:found});
 }else if(a.kind==='spring'){
  if(s.springs.includes(i))fail('Tady už je pramen.');if(s.springs.length>=9)fail('Na mapě může být nejvýše 9 pramenů.');
  if(s.buildings.some(b=>b.i===i))fail('Tady stojí budova.');
  pay(260);s.springs.push(i);s.hydroRevision++;refreshBoatRoutes(s);
 }else if(a.kind==='raise'||a.kind==='lower'){
  // Roads store only their horizontal paths. Changing the ground updates
  // the road surface and bridge heights without disconnecting the network.
  const radius=a.radius===2?2:1, [x,z]=coords(i),changes=[];
  for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
   const d=Math.hypot(dx,dz);if(d>radius||!inside(x+dx,z+dz))continue;
   const j=idx(x+dx,z+dz);if(s.buildings.some(b=>b.i===j)||s.lifts.some(l=>l.bottom===j||l.top===j)||ziplineStations(s).includes(j))continue;
   const delta=(a.kind==='raise'?1:-1)*.63*(1-d/(radius+1));
   changes.push([j,Math.round(Math.max(.05,Math.min(19,s.heights[j]+delta))*100)/100]);
  }
  if(!changes.length)fail('Terén pod budovou nebo stanicí lanovky či zipline nelze upravit.');
  pay(radius===2?55:25);for(const [j,h] of changes)s.heights[j]=h;s.hydroRevision++;refreshBoatRoutes(s);
 }else if(a.kind==='delete'){
  let b=s.buildings.find(b=>b.i===i&&b.owner===p.id);
  if(b){s.buildings=s.buildings.filter(q=>q!==b);p.cash+=Math.floor(TYPES[b.type].cost*.35);}
  else if(s.lifts.some(l=>l.owner===p.id&&(l.bottom===i||l.top===i))){let l=s.lifts.find(l=>l.owner===p.id&&(l.bottom===i||l.top===i));s.lifts=s.lifts.filter(q=>q!==l);p.cash+=Math.floor(liftCost(l.path)*.3);}
  else {let r=s.routes.find(r=>r.owner===p.id&&r.path.includes(i));
   if(r){s.routes=s.routes.filter(q=>q!==r);if(s.reviews)delete s.reviews[r.id];p.cash+=Math.floor(routeUnits(r.type,r.path)*ROUTES[r.type].cost*.3);}
   else {let road=s.roads.find(r=>r.owner===p.id&&r.path.includes(i));if(!road)fail('Na tomto místě nemáš stavbu, trasu ani silnici.');s.roads=s.roads.filter(q=>q!==road);p.cash+=Math.floor(road.path.length*ROAD.cost*.3);}
  }
 }
 s.version++;syncShuttles(s);updateSportEvents(s);
}
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>10000)fail('Příliš velký požadavek.');}return JSON.parse(raw||'{}');}
export const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/')){
   if(req.method==='POST'&&url.pathname==='/api/create'){let a=await body(req);let {room,p}=makeRoom(a.name,{size:a.size??DEFAULT_MAP_SIZE,mapSeed:a.mapSeed??null});return send(res,200,view(room,p));}
   if(req.method==='POST'&&url.pathname==='/api/join'){
    const a=await body(req),room=rooms.get(String(a.code).trim().toUpperCase());if(!room)return send(res,404,{error:'Místnost neexistuje.'});
    if(room.s.players.length>=6)return send(res,409,{error:'Místnost je plná (6 hráčů).'});
    room.touched=Date.now();return send(res,200,view(room,addPlayer(room,a.name)));
   }
   const a=req.method==='POST'?await body(req):Object.fromEntries(url.searchParams);
   const room=rooms.get(a.code),p=room?.s.players.find(x=>x.id===a.you);
   if(!room||!p||room.tokens.get(p.id)!==a.token)return send(res,404,{error:'Místnost nebo hráč už neexistuje.'});
   room.touched=Date.now();
   if(req.method==='GET'&&url.pathname==='/api/state')return send(res,200,view(room,p));
   if(req.method==='POST'&&url.pathname==='/api/action'){
    act(room.s,p,a);return send(res,200,view(room,p));
   }
   return send(res,404,{error:'Neznámá akce.'});
  }
  const rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
  const file=path.resolve(root,rel);if(!file.startsWith(root+path.sep))return send(res,403,{error:'Forbidden'});
  const data=await fs.readFile(file);const ext=path.extname(file);
  res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp'}[ext]||'application/octet-stream'});res.end(data);
 }catch(e){send(res,e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'Soubor neexistuje.':e.message});}
});
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT)||3000;
 server.listen(port,'0.0.0.0',()=>console.log('POHODA TYCOON: http://localhost:'+port));
 setInterval(()=>{let now=Date.now();for(const [code,room] of rooms){if(now-room.touched>7200000){rooms.delete(code);continue;}if(now-room.touched<90000)advance(room.s);}},500);
}
