import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes} from 'node:crypto';
import {WebSocketServer,WebSocket} from 'ws';
import {WALLS,ROOFS,DOORS,DOOR_MAX_HP,WELD_MAX,MAX_GRENADES,SPAWNS,GATES,TYPES,WEAPONS,free,move,clamp,overlaps,nearestDoor,closedDoors,waveEnemy} from './public/world.js';

const root=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT)||3000;
const staticRoutes={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/game.js':'game.js','/world.js':'world.js'};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const rooms=new Map(), clients=new Map();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  res.setHeader('X-Content-Type-Options','nosniff');
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true,rooms:rooms.size,players:clients.size}));}
  const name=staticRoutes[pathname];
  const vendor=/^\/vendor\/(three\.module|three\.core)\.js$/.test(pathname);
  if(!name&&!vendor){res.writeHead(404);return res.end('Not found');}
  try{
    const filename=vendor?path.join(root,'node_modules/three/build',path.basename(pathname)):path.join(root,'public',name);
    const data=await fs.readFile(filename);
    res.writeHead(200,{'Content-Type':mime[path.extname(filename)],'Cache-Control':vendor?'public, max-age=3600':'no-cache'});
    res.end(data);
  }catch{res.writeHead(500);res.end('Asset unavailable');}
});
const wss=new WebSocketServer({server,path:'/ws',maxPayload:4096,perMessageDeflate:false});
const send=(c,m)=>{if(c?.ws.readyState===WebSocket.OPEN&&c.ws.bufferedAmount<1e6)c.ws.send(JSON.stringify(m));};
const emit=(r,m)=>{for(const p of r.players.values())send(clients.get(p.id),m)};
const error=(c,message)=>send(c,{type:'error',message});
function lobbyView(r){return {code:r.code,title:r.title,host:r.host,private:r.private,phase:r.phase,players:[...r.players.values()].map(({id,name,ready,kills,cash,hp})=>({id,name,ready,kills,cash,hp}))}}
function refreshRooms(){const list=[...rooms.values()].filter(r=>!r.private&&r.phase==='lobby').map(r=>({code:r.code,title:r.title,count:r.players.size,host:r.players.get(r.host)?.name}));for(const c of clients.values())if(!c.room)send(c,{type:'rooms',rooms:list});}
function updateLobby(r){emit(r,{type:'lobby',room:lobbyView(r)});refreshRooms();}
function leave(c){
  if(!c.room)return;
  const r=rooms.get(c.room);c.room=null;
  if(r){r.players.delete(c.id);if(!r.players.size)rooms.delete(r.code);else{if(r.host===c.id)r.host=r.players.keys().next().value;if(r.phase==='lobby'||r.phase==='over')updateLobby(r);}}
  refreshRooms();
}
function createPlayer(c,name){return {id:c.id,name,ready:false,x:0,z:0,yaw:0,pitch:0,hp:100,weapon:'rifle',ammo:24,reserve:144,cash:0,kills:0,input:{},cooldown:0,reload:0,hit:0,grenades:MAX_GRENADES,grenadeCd:0,doorCd:0,welding:null,weldFX:0}}
function join(c,r,name){
  if(r.phase!=='lobby')return error(c,'Match already in progress.');
  if(r.players.size>=6)return error(c,'Lobby is full.');
  if(c.room===r.code)return updateLobby(r);
  leave(c);c.room=r.code;r.players.set(c.id,createPlayer(c,name));updateLobby(r);
}
function resetPlayer(p,i){Object.assign(p,SPAWNS[i%SPAWNS.length],{hp:100,yaw:0,pitch:0,weapon:'rifle',ammo:24,reserve:144,cash:100,kills:0,cooldown:0,reload:0,input:{},hit:0,grenades:MAX_GRENADES,grenadeCd:0,doorCd:0,welding:null,weldFX:0})}
function begin(r){
  [...r.players.values()].forEach(resetPlayer);
  Object.assign(r,{phase:'playing',wave:0,stage:'break',timer:7,enemies:[],doors:DOORS.map(d=>({...d,hp:DOOR_MAX_HP,weld:0,open:true})),projectiles:[],grenades:[],pending:0,spawnTimer:0,events:[],clock:0,result:null,fields:null});
  emit(r,{type:'start',room:lobbyView(r)});refreshRooms();
}
function startWave(r){
  r.wave++;r.stage='combat';r.pending= r.wave===5? 17+r.players.size*3 : 7+r.wave*4+r.players.size*3;
  r.spawnTimer=.1;r.spawned=0;
  emit(r,{type:'notice',text:'WAVE '+r.wave+' INCOMING'});
}
function finish(r,win){emit(r,snapshot(r));r.events=[];r.phase='over';r.result=win?'victory':'defeat';r.stage='over';emit(r,{type:'end',result:r.result,wave:r.wave,room:lobbyView(r)});}
function buy(c,r,p,item){
  if(r.phase!=='playing'||r.stage!=='break'||p.hp<=0)return error(c,'Equipment is available during the break.');
  let cost=0,action;
  if(item==='ammo'){cost=35;action=()=>{p.reserve=WEAPONS[p.weapon].reserve;p.ammo=WEAPONS[p.weapon].mag;p.reload=0}}
  else if(item==='grenades'){cost=40;if(p.grenades>=MAX_GRENADES)return error(c,'Grenades already full.');action=()=>{p.grenades=MAX_GRENADES;}}
  else if(item==='heal'){cost=50;if(p.hp===100)return error(c,'Health already full.');action=()=>{p.hp=100;}}
  else if(WEAPONS[item]?.cost){if(p.weapon===item)return error(c,'Already equipped.');cost=WEAPONS[item].cost;action=()=>{p.weapon=item;p.ammo=WEAPONS[item].mag;p.reserve=WEAPONS[item].reserve;p.reload=0;}}
  else return;
  if(p.cash<cost)return error(c,'Not enough credits.');p.cash-=cost;action();send(c,{type:'notice',text:'SUPPLIES EQUIPPED'});
}
function clean(s,max,fallback){return String(s??'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,max)||fallback}
wss.on('connection',ws=>{
  if(clients.size>=150){ws.close(1013,'Server busy');return;}
  const c={id:randomUUID().slice(0,8),ws,room:null,last:Date.now(),rate:0,rateStart:Date.now()};clients.set(c.id,c);ws.isAlive=true;
  ws.on('pong',()=>ws.isAlive=true);
  send(c,{type:'hello',id:c.id});refreshRooms();
  ws.on('error',()=>{});
  ws.on('message',raw=>{
    const now=Date.now();if(now-c.rateStart>1000){c.rateStart=now;c.rate=0;}if(++c.rate>100)return;
    let m;try{m=JSON.parse(raw.toString())}catch{return}if(!m||typeof m!=='object')return;
    c.last=now;
    const r=rooms.get(c.room),p=r?.players.get(c.id);
    if(m.type==='create'){
      if(rooms.size>=40)return error(c,'Server room limit reached.');
      let code;do{code=randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
      const newRoom={code,title:clean(m.title,28,'Nightshift crew'),host:c.id,private:!!m.private,phase:'lobby',players:new Map()};
      rooms.set(code,newRoom);join(c,newRoom,clean(m.name,18,'Rookie'));return;
    }
    if(m.type==='join'){const target=rooms.get(String(m.code).trim().toUpperCase());if(!target)return error(c,'Room not found. Check the code.');return join(c,target,clean(m.name,18,'Rookie'));}
    if(m.type==='leave'){leave(c);send(c,{type:'left'});return;}
    if(m.type==='list'){refreshRooms();return;}
    if(!r||!p)return;
    if(m.type==='ready'&&r.phase==='lobby'){p.ready=!p.ready;updateLobby(r);}
    if(m.type==='start'&&r.phase==='lobby'&&r.host===c.id){
      if([...r.players.values()].some(q=>q.id!==c.id&&!q.ready))return error(c,'All other players must be ready.');
      begin(r);
    }
    if(m.type==='reset'&&r.phase==='over'&&r.host===c.id){r.phase='lobby';for(const q of r.players.values()){q.ready=false;q.hp=100;q.input={};}updateLobby(r);}
    if(m.type==='input'&&r.phase==='playing'){
      const num=(v,d=0)=>Number.isFinite(v)?v:d;
      p.input={x:clamp(num(m.x),-1,1),y:clamp(num(m.y),-1,1),fire:!!m.fire,reload:!!m.reload,sprint:!!m.sprint,aim:!!m.aim,weld:!!m.weld,unweld:!!m.unweld,last:now};
      p.yaw=((num(m.yaw,p.yaw)+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
      p.pitch=clamp(num(m.pitch,p.pitch),-1.42,1.42);
    }
    if(m.type==='buy')buy(c,r,p,m.item);
    if(m.type==='door'&&r.phase==='playing'&&p.hp>0)toggleDoor(c,r,p);
    if(m.type==='grenade'&&r.phase==='playing'&&p.hp>0)throwGrenade(c,r,p);
  });
  ws.on('close',()=>{leave(c);clients.delete(c.id)});
});
const heartbeat=setInterval(()=>{for(const c of clients.values()){if(!c.ws.isAlive){c.ws.terminate();continue;}c.ws.isAlive=false;c.ws.ping();}},20000);
heartbeat.unref();

let nextEnemy=1,nextProjectile=1;
function spawn(r){
  const gate=GATES[Math.floor(Math.random()*GATES.length)];
  const type=waveEnemy(r.wave,r.spawned);
  const t=TYPES[type];const x=gate.x+(Math.abs(gate.x)<1?(Math.random()-.5)*3:0),z=gate.z+(Math.abs(gate.z)<1?(Math.random()-.5)*3:0);
  const hp=t.hp+(type==='boss'?800*Math.max(0,r.players.size-1):0);
  r.enemies.push({id:nextEnemy++,type,x,y:0,z,yaw:0,hp,maxHp:hp,attack:0,hit:0,mode:'hunt',modeTime:0,abilityCd:type==='boss'?1.5:2,phase:1,hopClock:0,abilityCount:0});r.pending--;r.spawned++;
}
function sphereRay(ox,oy,oz,dx,dy,dz,x,y,z,r){
  const vx=x-ox,vy=y-oy,vz=z-oz;const t=vx*dx+vy*dy+vz*dz;const disc=r*r-(vx*vx+vy*vy+vz*vz-t*t);
  return t>0&&disc>=0?Math.max(0,t-Math.sqrt(disc)):Infinity;
}
function boxRay(ox,oy,oz,dx,dy,dz,b){
  let near=0,far=Infinity;
  for(const [o,d,min,max] of [[ox,dx,b.x-b.w/2,b.x+b.w/2],[oy,dy,b.y||0,(b.y||0)+b.h],[oz,dz,b.z-b.d/2,b.z+b.d/2]]){
    if(Math.abs(d)<1e-8){if(o<min||o>max)return Infinity;continue}
    const a=(min-o)/d,c=(max-o)/d;near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c));if(near>far)return Infinity;
  }return near;
}
function solidBoxes(r){return [...WALLS,...ROOFS,...closedDoors(r.doors)]}
function rayClear(r,x,y,z,tx,ty,tz){
 const vx=tx-x,vy=ty-y,vz=tz-z,d=Math.hypot(vx,vy,vz)||.001;
 return !solidBoxes(r).some(b=>boxRay(x,y,z,vx/d,vy/d,vz/d,b)<d-.03);
}
function doorAvailable(r,d){return ![...r.players.values(),...r.enemies].some(e=>e.hp>0&&overlaps(e.x,e.z,TYPES[e.type]?.radius||.43,d))}
function toggleDoor(c,r,p){
 if(p.doorCd>0)return;p.doorCd=.3;
 const d=nearestDoor(p.x,p.z,r.doors);if(!d)return error(c,'Move closer to a door.');
 if(d.hp<=0)return error(c,'Door destroyed. It is rebuilt during the next supply break.');
 if(d.weld>0)return error(c,'Door welded shut. Hold V to remove the weld.');
 if(d.open&&!doorAvailable(r,d))return error(c,'The doorway is blocked.');
 d.open=!d.open;r.events.push({kind:'door',id:d.id,open:d.open});
}
function damageDoor(r,d,damage){
 if(d.open||d.hp<=0)return;
 const absorb=Math.min(d.weld,damage);d.weld=Math.max(0,d.weld-absorb);d.hp=Math.max(0,d.hp-(damage-absorb));
 r.events.push({kind:'doorHit',id:d.id,x:d.x,z:d.z,destroyed:d.hp<=0});
 if(d.hp<=0){d.open=true;d.weld=0;}
}
function weldDoor(r,p,mode,dt){
 const d=nearestDoor(p.x,p.z,r.doors);
 if(!d||d.hp<=0||mode<0&&d.weld<=0||mode>0&&d.weld>=WELD_MAX)return null;
 if(mode>0&&d.open){if(!doorAvailable(r,d))return null;d.open=false;r.events.push({kind:'door',id:d.id,open:false});}
 if(d.open)return null;
 d.weld=clamp(d.weld+mode*dt*(mode>0?42:66),0,WELD_MAX);
 if(p.weldFX<=0){r.events.push({kind:'weld',id:p.id,door:d.id,x:d.x,z:d.z,mode});p.weldFX=.18;}
 return {id:d.id,mode};
}
function throwGrenade(c,r,p){
 if(p.grenadeCd>0)return;
 if(p.grenades<=0)return error(c,'No grenades left. Restock during the supply break.');
 p.grenades--;p.grenadeCd=.65;
 const ix=-Math.sin(p.yaw),iz=-Math.cos(p.yaw),vertical=clamp(p.pitch,-.5,.9);
 const g={id:nextProjectile++,owner:p.id,x:p.x,y:1.55,z:p.z,vx:ix*10*Math.cos(vertical),vy:4.7+Math.sin(vertical)*5,vz:iz*10*Math.cos(vertical),fuse:2.1};
 r.grenades.push(g);r.events.push({kind:'throw',id:p.id});
}
function killEnemy(r,e,owner,damage,head=false){
 if(e.hp<=0)return;
 e.hp-=damage;e.hit=.16;
 if(owner){r.events.push({kind:'hit',id:owner.id,enemy:e.id,head,kill:e.hp<=0});if(e.hp<=0){owner.kills++;owner.cash+=TYPES[e.type].reward;}}
}
function explode(r,g){
 const p=r.players.get(g.owner);r.events.push({kind:'explosion',x:g.x,y:g.y,z:g.z});
 for(const e of r.enemies){
  const dist=Math.hypot(e.x-g.x,e.z-g.z);
  if(dist<5.4&&rayClear(r,g.x,Math.max(.35,g.y),g.z,e.x,Math.min(1.2,TYPES[e.type].scale)+(e.y||0),e.z))killEnemy(r,e,p,Math.round(230*(1-dist/6.1)));
 }
 for(const d of closedDoors(r.doors)){const dist=Math.hypot(d.x-g.x,d.z-g.z);if(dist<3.6){
   const side=Math.sign(g.z-d.z)||1;
   if(rayClear(r,g.x,Math.max(g.y,.35),g.z,d.x,1,d.z+side*(d.d/2+.1)))damageDoor(r,d,Math.round(75*(1-dist/4)));
 }}
}
function updateGrenades(r,dt){
 const colliders=solidBoxes(r);
 for(const g of r.grenades){
   g.fuse-=dt;g.vy-=11.5*dt;
   // Small fixed-step ricochet simulation. View clients cannot set grenade positions.
   const blocked=(x,y,z)=>Math.abs(x)>24.85||Math.abs(z)>24.85||colliders.some(b=>Math.abs(x-b.x)<b.w/2+.13&&Math.abs(z-b.z)<b.d/2+.13&&y>(b.y||0)-.12&&y<(b.y||0)+b.h+.12);
   let nx=g.x+g.vx*dt,nz=g.z+g.vz*dt,ny=g.y+g.vy*dt;
   if(blocked(nx,g.y,g.z)){g.vx*=-.42;}else g.x=nx;
   if(blocked(g.x,g.y,nz)){g.vz*=-.42;}else g.z=nz;
   if(ny<.15){g.y=.15;g.vy=Math.abs(g.vy)*.38;g.vx*=.66;g.vz*=.66;if(g.vy<.5)g.vy=0;}
   else if(blocked(g.x,ny,g.z)){g.vy*=-.38;}else g.y=ny;
   if(g.fuse<=0)explode(r,g);
 }
 r.grenades=r.grenades.filter(g=>g.fuse>0);
}
function launchRanged(r,e,p,t,spread=0){
 const y=1.42*t.scale+(e.y||0),ax=p.x-e.x,az=p.z-e.z,dx=ax*Math.cos(spread)-az*Math.sin(spread),dz=ax*Math.sin(spread)+az*Math.cos(spread),dy=1.15-y,length=Math.hypot(dx,dy,dz)||1;
 const q={id:nextProjectile++,type:e.type,x:e.x,y,z:e.z,vx:dx/length*t.ranged.speed,vy:dy/length*t.ranged.speed,vz:dz/length*t.ranged.speed,damage:t.ranged.damage,life:t.ranged.range/t.ranged.speed+1};
 r.projectiles.push(q);r.events.push({kind:'enemyFire',id:e.id,x:e.x,y,z:e.z,type:e.type});
}
function updateProjectiles(r,dt){
 const boxes=solidBoxes(r);
 for(const q of r.projectiles){
   q.life-=dt;const v=Math.hypot(q.vx,q.vy,q.vz),len=v*dt,dx=q.vx/v,dy=q.vy/v,dz=q.vz/v;
   let d=len+.001,hit=null;
   for(const b of boxes){const n=boxRay(q.x,q.y,q.z,dx,dy,dz,b);if(n<d){d=n;hit=b;}}
   for(const p of r.players.values())if(p.hp>0){
     const n=Math.min(sphereRay(q.x,q.y,q.z,dx,dy,dz,p.x,1.05,p.z,.57),sphereRay(q.x,q.y,q.z,dx,dy,dz,p.x,1.62,p.z,.32));
     if(n<d){d=n;hit=p;}
   }
   if(hit){q.x+=dx*d;q.y+=dy*d;q.z+=dz*d;q.life=0;
     if(r.players.get(hit.id)===hit){hit.hp=Math.max(0,hit.hp-q.damage);hit.hit=.2;r.events.push({kind:'hurt',id:hit.id});}
     else if(r.doors.includes(hit))damageDoor(r,hit,q.damage);
     r.events.push({kind:'impact',x:q.x,y:q.y,z:q.z,type:q.type});
   }else{q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;}
   if(Math.abs(q.x)>25||Math.abs(q.z)>25||q.y<0)q.life=0;
 }
 r.projectiles=r.projectiles.filter(q=>q.life>0);
}
function fire(r,p){
  const w=WEAPONS[p.weapon];p.ammo--;p.cooldown=w.interval;
  const y=1.65,cp=Math.cos(p.pitch),dx=-Math.sin(p.yaw)*cp,dy=Math.sin(p.pitch),dz=-Math.cos(p.yaw)*cp;
  let distance=Math.min(w.range||65,...solidBoxes(r).map(b=>boxRay(p.x,y,p.z,dx,dy,dz,b)));
  let target=null,head=false;
  for(const e of r.enemies){
    if(e.hp<=0)continue;
    const s=TYPES[e.type].scale,yOffset=e.y||0;
    const body=sphereRay(p.x,y,p.z,dx,dy,dz,e.x,1.02*s+yOffset,e.z,.65*s);
    const legs=sphereRay(p.x,y,p.z,dx,dy,dz,e.x,.42*s+yOffset,e.z,.39*s);
    const skull=sphereRay(p.x,y,p.z,dx,dy,dz,e.x,1.77*s+yOffset,e.z,.33*s);
    const d=Math.min(body,legs,skull);
    if(d<distance){target=e;distance=d;head=skull===d;}
  }
  r.events.push({kind:'shot',id:p.id,weapon:p.weapon,x:p.x,y,z:p.z,ex:p.x+dx*distance,ey:y+dy*distance,ez:p.z+dz*distance});
  if(target){
    const damage=Math.round(w.damage*(head?1.65:1)*(p.weapon==='shotgun'?Math.max(.5,1-distance/27):1));
    killEnemy(r,target,p,damage,head);
  }
}
// Grid navigation. Distance-fields shared by infected chasing the same survivor.
const N=50,offset=24.5;
const gridFree=Array.from({length:N*N},(_,i)=>free(i%N-offset,Math.floor(i/N)-offset,1.05));
function cell(x,z){return clamp(Math.round(x+offset),0,N-1)+N*clamp(Math.round(z+offset),0,N-1)}
function neighbors(i){const x=i%N,z=Math.floor(i/N),r=[];if(x>0)r.push(i-1);if(x<N-1)r.push(i+1);if(z>0)r.push(i-N);if(z<N-1)r.push(i+N);return r;}
function field(p){
  const dist=new Int16Array(N*N);dist.fill(-1);let start=cell(p.x,p.z);
  if(!gridFree[start]){let best=Infinity;for(let i=0;i<gridFree.length;i++)if(gridFree[i]){const d=Math.hypot(i%N-offset-p.x,Math.floor(i/N)-offset-p.z);if(d<best){best=d;start=i;}}}
  const queue=[start];dist[start]=0;
  for(let n=0;n<queue.length;n++){const q=queue[n];for(const k of neighbors(q))if(gridFree[k]&&dist[k]<0){dist[k]=dist[q]+1;queue.push(k);}}
  return dist;
}
function clearPath(x,z,tx,tz,rad,doors=[]){const d=Math.hypot(tx-x,tz-z),steps=Math.max(1,Math.ceil(d/.35));for(let n=1;n<=steps;n++)if(!free(x+(tx-x)*n/steps,z+(tz-z)*n/steps,rad,doors))return false;return true;}
function bossPhase(e){const ratio=e.hp/e.maxHp;return ratio<=.25?3:ratio<=.60?2:1;}
function hurtPlayer(r,p,damage){
 if(p.hp<=0)return;p.hp=Math.max(0,p.hp-Math.round(damage));p.hit=.2;r.events.push({kind:'hurt',id:p.id});
}
function endAbility(e,delay=.65){e.mode='recover';e.modeTime=delay;}
// All special attacks are simulated by the server, including telegraph duration,
// locked dash direction, one hit per target, and collision with map and doors.
function specialAttack(r,e,p,t,distance,dt){
 if(!t.charge)return false;
 const boss=e.type==='boss',hpPhase=boss?bossPhase(e):1;
 if(boss&&hpPhase!==(e.phase||1)){e.phase=hpPhase;r.events.push({kind:'bossPhase',id:e.id,phase:hpPhase,x:e.x,z:e.z});e.abilityCd=Math.min(e.abilityCd??0,1.1);}
 e.abilityCd=Math.max(0,(e.abilityCd??1.4)-dt);
 e.modeTime=Math.max(0,(e.modeTime||0)-dt);
 e.mode??='hunt';
 const power=boss?1+(hpPhase-1)*.13:1;
 if(e.mode==='windup'){
   if(e.modeTime===0){e.mode='charge';e.modeTime=t.charge.duration;e.chargeHits=new Set();r.events.push({kind:'chargeStart',id:e.id,x:e.x,z:e.z,type:e.type});}
   return true;
 }
 if(e.mode==='charge'){
   const speed=t.charge.speed*(boss?1+(hpPhase-1)*.06:1),nx=e.x+e.chargeX*speed*dt,nz=e.z+e.chargeZ*speed*dt;
   const door=closedDoors(r.doors).find(d=>overlaps(nx,nz,t.radius,d));
   if(door){damageDoor(r,door,t.charge.doorDamage*power);r.events.push({kind:'chargeImpact',id:e.id,x:e.x,z:e.z});endAbility(e);return true;}
   if(!free(nx,nz,t.radius,r.doors)){r.events.push({kind:'chargeImpact',id:e.id,x:e.x,z:e.z});endAbility(e);return true;}
   e.x=nx;e.z=nz;
   for(const a of r.players.values()){
     if(a.hp<=0||e.chargeHits.has(a.id)||Math.hypot(a.x-e.x,a.z-e.z)>t.radius+.62)continue;
     if(!rayClear(r,e.x,1.05,e.z,a.x,1.05,a.z))continue;
     e.chargeHits.add(a.id);hurtPlayer(r,a,t.charge.damage*power);
   }
   if(e.modeTime===0)endAbility(e,.78);
   return true;
 }
 if(e.mode==='pulseWindup'){
   if(e.modeTime===0){
     const radius=5.6+(hpPhase-1)*.35;
     r.events.push({kind:'bossPulse',id:e.id,x:e.x,z:e.z,radius});
     for(const a of r.players.values())if(a.hp>0&&Math.hypot(a.x-e.x,a.z-e.z)<=radius&&rayClear(r,e.x,1,e.z,a.x,1,a.z))hurtPlayer(r,a,30*power);
     for(const d of closedDoors(r.doors))if(Math.hypot(d.x-e.x,d.z-e.z)<radius&&rayClear(r,e.x,1,e.z,d.x,1,d.z+Math.sign(e.z-d.z||1)*(.18)))damageDoor(r,d,80*power);
     endAbility(e,.85);
   }return true;
 }
 if(e.mode==='volleyWindup'){
   if(e.modeTime===0){
     const target={x:e.targetX,z:e.targetZ};
     for(const spread of [-.24,0,.24])launchRanged(r,e,target,t,spread);
     endAbility(e,.72);
   }return true;
 }
 if(e.mode==='recover'){if(e.modeTime>0)return true;e.mode='hunt';}
 if(e.abilityCd>0)return false;
 const direct=clearPath(e.x,e.z,p.x,p.z,t.radius+.04);
 const enraged=boss||e.hp<=e.maxHp*.72;
 const canCharge=distance>=3.2&&distance<=13.8&&direct&&(enraged||distance<=8);
 const canPulse=boss&&distance<=6.5&&rayClear(r,e.x,1,e.z,p.x,1,p.z);
 const canVolley=boss&&hpPhase>=2&&distance>=6&&distance<=20&&rayClear(r,e.x,1.42*t.scale,e.z,p.x,1.15,p.z);
 if(!canCharge&&!canPulse&&!canVolley)return false;
 e.abilityCount=(e.abilityCount||0)+1;
 const a=Math.atan2(p.x-e.x,p.z-e.z),len=distance||1;
 e.yaw=a;e.chargeX=(p.x-e.x)/len;e.chargeZ=(p.z-e.z)/len;
 e.abilityCd=t.charge.cooldown/(boss?1+(hpPhase-1)*.26:enraged?1.18:1);
 if(canPulse&&(distance<4||!canCharge||e.abilityCount%2===0)){
   e.mode='pulseWindup';e.modeTime=1.08-(hpPhase-1)*.08;r.events.push({kind:'pulseWindup',id:e.id,x:e.x,z:e.z,radius:5.6+(hpPhase-1)*.35});
 }else if(canVolley&&(!canCharge||e.abilityCount%3===0)){
   e.mode='volleyWindup';e.modeTime=.82;e.targetX=p.x;e.targetZ=p.z;r.events.push({kind:'volleyWindup',id:e.id,x:e.x,z:e.z});
 }else if(canCharge){
   e.mode='windup';e.modeTime=t.charge.windup*(boss?1-(hpPhase-1)*.07:enraged?.82:1);r.events.push({kind:'chargeWindup',id:e.id,x:e.x,z:e.z,type:e.type});
 }else return false;
 return true;
}
function updateHop(e,t,dt){
 if(!t.hop){e.y=0;return 1;}
 e.hopClock=((e.hopClock||0)+dt)%1.02;
 const progress=(e.hopClock-.18)/.84;
 e.y=progress>0?Math.sin(progress*Math.PI)*1.03:0;
 return progress>0?1.24:.58;
}
function snapshot(r){return {type:'state',wave:r.wave,stage:r.stage,timer:r.timer,pending:r.pending,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,hp:p.hp,weapon:p.weapon,ammo:p.ammo,reserve:p.reserve,cash:p.cash,kills:p.kills,reload:p.reload,grenades:p.grenades,welding:p.welding})),doors:r.doors.map(d=>({id:d.id,x:d.x,z:d.z,w:d.w,d:d.d,h:d.h,hp:Math.ceil(d.hp),weld:Math.ceil(d.weld),open:d.open})),grenades:r.grenades.map(g=>({id:g.id,x:g.x,y:g.y,z:g.z,fuse:g.fuse})),projectiles:r.projectiles.map(q=>({id:q.id,type:q.type,x:q.x,y:q.y,z:q.z})),enemies:r.enemies.map(e=>({id:e.id,type:e.type,x:e.x,y:e.y||0,z:e.z,yaw:e.yaw,hp:Math.max(0,e.hp),maxHp:e.maxHp,hit:e.hit,mode:e.mode||'hunt',modeTime:e.modeTime||0,phase:e.phase||1})),events:r.events};}
function tick(r,dt){
  r.clock+=dt;
  const now=Date.now();
  for(const p of r.players.values()){
    p.cooldown=Math.max(0,p.cooldown-dt);p.hit=Math.max(0,p.hit-dt);p.grenadeCd=Math.max(0,p.grenadeCd-dt);p.doorCd=Math.max(0,(p.doorCd||0)-dt);p.weldFX=Math.max(0,p.weldFX-dt);p.welding=null;
    if(p.hp<=0)continue;
    if(p.reload>0){p.reload-=dt;if(p.reload<=0){const w=WEAPONS[p.weapon],take=Math.min(w.mag-p.ammo,p.reserve);p.ammo+=take;p.reserve-=take;p.reload=0;}}
    const i=now-(p.input.last||0)<650?p.input:{};
    const mode=i.unweld?-1:i.weld?1:0;
    if(mode)p.welding=weldDoor(r,p,mode,dt);
    const x=i.x||0,y=i.y||0,len=Math.max(1,Math.hypot(x,y)),speed=p.welding?1.35:i.aim&&WEAPONS[p.weapon].scope?2.45:i.sprint&&!i.fire?7:4.8;
    move(p,(Math.cos(p.yaw)*x-Math.sin(p.yaw)*y)/len*speed*dt,(-Math.sin(p.yaw)*x-Math.cos(p.yaw)*y)/len*speed*dt,.43,r.doors);
    if(i.reload||(i.fire&&p.ammo===0)){if(p.reload===0&&p.ammo<WEAPONS[p.weapon].mag&&p.reserve>0)p.reload=WEAPONS[p.weapon].reload;}
    if(!p.welding&&!mode&&i.fire&&p.ammo>0&&p.cooldown===0&&p.reload===0)fire(r,p);
  }
  updateGrenades(r,dt);updateProjectiles(r,dt);
  if(r.stage==='break'){r.timer=Math.max(0,r.timer-dt);if(r.timer===0)startWave(r);return;}
  if(r.pending>0){r.spawnTimer-=dt;if(r.spawnTimer<=0){spawn(r);r.spawnTimer=Math.max(.27,.84-r.wave*.085);}}
  const alive=[...r.players.values()].filter(p=>p.hp>0);
  if(!alive.length){finish(r,false);return;}
  if(!r.fields||Math.floor(r.clock*2)!==Math.floor((r.clock-dt)*2))r.fields=new Map(alive.map(p=>[p.id,field(p)]));
  for(const e of r.enemies){
    if(e.hp<=0)continue;
    const t=TYPES[e.type];const hopSpeed=updateHop(e,t,dt);e.hit=Math.max(0,e.hit-dt);e.attack=Math.max(0,e.attack-dt);
    let p=alive[0],distance=Infinity;
    for(const a of alive){const d=Math.hypot(a.x-e.x,a.z-e.z);if(d<distance){p=a;distance=d;}}
    if(specialAttack(r,e,p,t,distance,dt))continue;
    e.yaw=Math.atan2(p.x-e.x,p.z-e.z);
    const reach=t.radius+.8;
    if(e.type!=='boss'&&t.ranged&&distance>reach&&distance<=t.ranged.range&&rayClear(r,e.x,1.42*t.scale,e.z,p.x,1.15,p.z)){
      if(e.attack===0){launchRanged(r,e,p,t);e.attack=t.ranged.interval;}
      // Close the distance slowly when the target is at the edge of range.
      if(distance<t.ranged.range*.86)continue;
    }
    if(distance<reach&&clearPath(e.x,e.z,p.x,p.z,t.radius*.6,r.doors)){
      if(e.attack===0&&p.hp>0&&(e.y||0)<.8){hurtPlayer(r,p,t.damage*(e.type==='boss'?1+((e.phase||1)-1)*.13:1));e.attack=e.type==='boss'?.85:1.05;}continue;
    }
    let tx=p.x,tz=p.z;
    if(!clearPath(e.x,e.z,tx,tz,t.radius+.04)){
      const f=r.fields.get(p.id),i=cell(e.x,e.z);
      if(f){let best=-1,score=Infinity;for(const k of neighbors(i)){if(f[k]>=0&&gridFree[k]&&f[k]<score){score=f[k];best=k;}}
        if(best>=0){tx=best%N-offset;tz=Math.floor(best/N)-offset;}}
    }
    let dx=tx-e.x,dz=tz-e.z;const len=Math.hypot(dx,dz)||1;dx/=len;dz/=len;
    for(const other of r.enemies){if(e===other||other.hp<=0)continue;const ax=e.x-other.x,az=e.z-other.z,d=Math.hypot(ax,az);if(d>.01&&d<t.radius+TYPES[other.type].radius){dx+=ax/d*.65;dz+=az/d*.65;}}
    const mag=Math.max(1,Math.hypot(dx,dz));
    const mx=dx/mag,mz=dz/mag;
    const door=closedDoors(r.doors).find(d=>overlaps(e.x+mx*(t.radius+.7),e.z+mz*(t.radius+.7),t.radius,d));
    if(door){
      if(e.attack===0){damageDoor(r,door,t.damage*(e.type==='brute'||e.type==='charger'||e.type==='boss'?1.65:1));e.attack=1.05;}
      continue;
    }
    const speed=t.speed*hopSpeed*(e.type==='boss'?1+((e.phase||1)-1)*.14:e.type==='charger'&&e.hp<e.maxHp*.72?1.22:1);
    move(e,mx*speed*dt,mz*speed*dt,t.radius,r.doors);
  }
  r.enemies=r.enemies.filter(e=>e.hp>0);
  if(r.pending===0&&r.enemies.length===0){
    if(r.wave>=5){finish(r,true);return;}
    r.stage='break';r.timer=23;r.projectiles=[];for(const d of r.doors)if(d.hp<=0){d.hp=DOOR_MAX_HP;d.weld=0;d.open=true;}
    let i=0;for(const p of r.players.values()){p.cash+=80;p.grenades=Math.min(MAX_GRENADES,p.grenades+1);if(p.hp<=0){Object.assign(p,SPAWNS[i%SPAWNS.length]);p.hp=70;p.ammo=WEAPONS[p.weapon].mag;p.reserve=Math.max(p.reserve,p.ammo*2);}else p.hp=Math.min(100,p.hp+15);i++;}
    emit(r,{type:'notice',text:'WAVE CLEARED • SUPPLY BREAK'});
  }
}
let count=0;
const ticker=setInterval(()=>{
  count++;
  for(const r of rooms.values())if(r.phase==='playing'){
    tick(r,1/30);
    if(count%2===0&&r.phase==='playing'){emit(r,snapshot(r));r.events=[];}
  }
},1000/30);
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 server.listen(port,'0.0.0.0',()=>console.log('NIGHTSHIFT listening on '+port));
 process.on('SIGTERM',()=>{clearInterval(ticker);clearInterval(heartbeat);for(const c of clients.values())c.ws.close(1001,'Server restart');server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1000).unref();});
}else{clearInterval(ticker);clearInterval(heartbeat);}
// Pure simulation entry points used only by the local automated tests.
export {begin,tick,snapshot,spawn,damageDoor,weldDoor,toggleDoor,explode,throwGrenade,updateGrenades,updateProjectiles,launchRanged,rayClear,fire,buy,specialAttack,updateHop,bossPhase};
