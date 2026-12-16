'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {N,SIZE,LEGACY_N,PREVIOUS_N,defaultSprings,resizeSavedTerrain,makeWorld,step,pack,unpack}=require('./world');
const C=require('./civilization'),D=require('./disasters'),K=require('./kingdoms');
const PORT=Number(process.env.PORT)||3000,SAVE_DIR=process.env.SAVE_DIR||path.join(__dirname,'saves');
const rooms=new Map();
const roomKey=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,18)||'ISLAND';
const initialSeed=k=>crypto.createHash('sha256').update(k).digest().readUInt32LE(0)%100000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fileFor=key=>path.join(SAVE_DIR,key+'.json');
function loadWorld(key){
 try{
  const d=JSON.parse(fs.readFileSync(fileFor(key),'utf8'));if(![3,4,5,6,7,8].includes(d.version)||![LEGACY_N,PREVIOUS_N,N].includes(d.n))throw Error('version');
  const w=makeWorld(d.seed),oldN=d.n,offset=(N-oldN)/2;
  if(oldN!==N){
   resizeSavedTerrain(w,unpack(d.h,oldN),unpack(d.w,oldN),oldN);
   const shift=p=>({...p,x:p.x+offset,z:p.z+offset}),inside=p=>p&&p.x>=0&&p.x<=SIZE&&p.z>=0&&p.z<=SIZE;
   d.buildings=Array.isArray(d.buildings)?d.buildings.map(b=>b&&({...shift(b),...(Array.isArray(b.houses)?{houses:b.houses.map(shift).filter(inside)}:{})})):d.buildings;
   d.springs=(Array.isArray(d.springs)?d.springs:defaultSprings(oldN)).map(shift).filter(inside);
   if(d.disasters){
    const e=d.disasters.event;if(e?.type==='volcano')d.disasters.event=shift(e);
    if(Array.isArray(d.disasters.cells))d.disasters.cells=d.disasters.cells.filter(p=>Array.isArray(p)&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<oldN**2).map(([i,l,s])=>[i%oldN+offset,Math.floor(i/oldN)+offset,l,s]).filter(([x,z])=>x>=0&&z>=0&&x<N&&z<N).map(([x,z,l,s])=>[z*N+x,l,s]);
   }
  }else{w.h=unpack(d.h);w.w=unpack(d.w);}
  if(Array.isArray(d.springs))w.springs=d.springs.filter(s=>s&&Number.isInteger(s.x)&&Number.isInteger(s.z)&&s.x>=1&&s.z>=1&&s.x<SIZE&&s.z<SIZE&&Number.isFinite(s.rate)&&s.rate>0).map(s=>({...s,rate:Math.min(3,s.rate)}));
  if(!Array.isArray(d.buildings)||d.buildings.length>C.MAX_BUILDINGS)throw Error('buildings');
  w.buildings=d.buildings.filter(b=>b&&Object.hasOwn(C.TYPES,b.type)&&Number.isFinite(b.x)&&Number.isFinite(b.z)&&b.x>=0&&b.x<=SIZE&&b.z>=0&&b.z<=SIZE&&Number.isInteger(b.id));
  w.nextId=Math.max(1,...w.buildings.map(b=>b.id+1),Number(d.nextId)||1);w.dayTime=clamp(Number.isFinite(d.dayTime)?d.dayTime:.27,0,1);w.simTime=Math.max(0,Number(d.simTime)||0);
  w.peakPopulation=Math.max(0,Number(d.peakPopulation)||0);w.rain=false;w.flow=true;
  D.restore(w,d.disasters);K.restore(w,d.kingdoms);
  // Recalculate derived state on the first regular economy tick; preserve stored inventories.
  return w;
 }catch(e){if(e.code!=='ENOENT')console.warn('Load error in room '+key+': '+e.message);return makeWorld(initialSeed(key))}
}
function saveRoom(room){
 try{fs.mkdirSync(SAVE_DIR,{recursive:true});const w=room.world,f=fileFor(room.name);
  const data={version:8,n:N,seed:w.seed,h:pack(w.h),w:pack(w.w),springs:w.springs,buildings:w.buildings,nextId:w.nextId,dayTime:w.dayTime,simTime:w.simTime,peakPopulation:w.peakPopulation,rain:false,flow:true,disasters:D.save(w),kingdoms:K.save(w)};
  fs.writeFileSync(f+'.tmp',JSON.stringify(data));fs.renameSync(f+'.tmp',f);return true;
 }catch(e){console.warn('Save failed in room '+room.name+': '+e.message);return false;}
}
function getRoom(key){
 if(!rooms.has(key)){
  if(rooms.size>=25){const empty=[...rooms].find(([,r])=>!r.players.size);if(empty){saveRoom(empty[1]);rooms.delete(empty[0]);}else return null;}
  rooms.set(key,{name:key,world:loadWorld(key),players:new Map(),pings:[],last:Date.now(),dirty:false});
 }return rooms.get(key);
}
const ROOM_CAPACITY=12;
const validCode=code=>typeof code==='string'&&/^[A-Z0-9-]{1,18}$/.test(code);
const existsRoom=code=>rooms.has(code)||fs.existsSync(fileFor(code));
function roomInfo(code){
 const r=rooms.get(code),players=r?.players.size||0;
 return {code,players,capacity:ROOM_CAPACITY,full:players>=ROOM_CAPACITY,saved:fs.existsSync(fileFor(code))};
}
function roomDirectory(){
 const codes=new Set(rooms.keys());
 try{for(const entry of fs.readdirSync(SAVE_DIR,{withFileTypes:true})){if(entry.isFile()&&entry.name.endsWith('.json')){const code=entry.name.slice(0,-5);if(validCode(code))codes.add(code);}}}catch(e){if(e.code!=='ENOENT')console.warn('Room list: '+e.message);}
 const list=[...codes].map(roomInfo).sort((a,b)=>b.players-a.players||a.code.localeCompare(b.code));
 return {rooms:list.slice(0,100),total:list.length};
}
function cleanName(s){return String(s||'Stvořitel').replace(/[\x00-\x1f<>]/g,'').trim().slice(0,22)||'Stvořitel'}
function send(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function snapshot(room){let volume=0;for(const d of room.world.w)volume+=d;return JSON.stringify({n:N,size:SIZE,seed:room.world.seed,h:pack(room.world.h),w:pack(room.world.w),rain:!!room.world.weatherRain,flow:true,volume:Math.round(volume),speed:Math.round(room.world.speed),civil:C.serialize(room.world),strategy:K.snapshot(room.world),weather:D.snapshot(room.world),pings:room.pings,players:[...room.players.values()].map(({id,kingdomId,name,color,x,z,tool})=>({id,kingdomId,name,color,x,z,tool}))})}
function sse(res,event,data){if(res.destroyed||res.writableEnded||res.writableLength>500000)return;res.write('event: '+event+'\ndata: '+data+'\n\n')}
const routes={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/audio.js':'audio.js','/style.css':'style.css'};
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{
 let url;try{url=new URL(req.url,'http://localhost')}catch{return send(res,400,{error:'Bad request'})}
 if(req.method==='GET'&&url.pathname==='/rooms'){
  if(url.searchParams.has('code')){const code=url.searchParams.get('code').trim().toUpperCase();
   if(!validCode(code))return send(res,400,{ok:false,error:'Neplatný kód místnosti.'});
   if(!existsRoom(code))return send(res,404,{ok:false,error:'Místnost neexistuje. Můžeš ji vytvořit.'});
   return send(res,200,{ok:true,room:roomInfo(code)});
  }
  return send(res,200,{ok:true,...roomDirectory()});
 }
 if(req.method==='POST'&&url.pathname==='/rooms'){
  let data='',tooBig=false;req.on('data',c=>{data+=c;if(data.length>4096){tooBig=true;req.destroy();}});
  req.on('end',()=>{if(tooBig)return;let a;try{a=JSON.parse(data)}catch{return send(res,400,{ok:false,error:'Neplatný požadavek.'});}
   if(!a||typeof a!=='object'||typeof a.token!=='string'||!/^[a-f0-9]{32,64}$/i.test(a.token))return send(res,400,{ok:false,error:'Neplatný profil hráče.'});
   let code=String(a.code||'').trim().toUpperCase();
   if(code&&!validCode(code))return send(res,400,{ok:false,error:'Kód musí obsahovat 1–18 znaků A–Z, 0–9 nebo pomlčku.'});
   if(!code){do{code='WORLD-'+crypto.randomBytes(3).toString('hex').toUpperCase();}while(existsRoom(code));}
   if(existsRoom(code))return send(res,409,{ok:false,error:'Tato místnost už existuje. Připoj se nebo použij jiný kód.'});
   const r=getRoom(code);if(!r)return send(res,503,{ok:false,error:'Server má příliš mnoho aktivních místností.'});
   const claimed=K.claim(r.world,a.token,a.name);if(!claimed.ok){rooms.delete(code);return send(res,409,claimed);}
   if(!saveRoom(r)){rooms.delete(code);return send(res,500,{ok:false,error:'Nový svět se nepodařilo uložit.'});}
   return send(res,201,{ok:true,room:roomInfo(code)});
  });return;
 }
 if(req.method==='GET'&&url.pathname==='/events'){
  const key=roomKey(url.searchParams.get('room'));if(url.searchParams.get('existing')==='1'&&!existsRoom(key))return send(res,404,{ok:false,error:'Místnost neexistuje.'});const room=getRoom(key);if(!room)return send(res,503,{error:'Too many rooms'});if(room.players.size>=ROOM_CAPACITY)return send(res,503,{error:'Room full'});
  const claim=K.claim(room.world,url.searchParams.get('token'),url.searchParams.get('name'));if(!claim.ok)return send(res,503,claim);
  const k=claim.kingdom,id=crypto.randomUUID(),player={id,auth:crypto.randomBytes(24).toString('hex'),kingdomId:k.id,name:k.name,color:k.color,x:null,z:null,tool:'raise',lastBrush:0,lastCursor:0,lastBuild:0,lastPing:0,lastTrade:0,res};
  for(const q of room.players.values())if(q.kingdomId===k.id)q.name=k.name;room.dirty=true;
  room.players.set(id,player);room.last=Date.now();
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();sse(res,'hello',JSON.stringify({id,room:key,kingdomId:k.id,token:claim.token,auth:player.auth}));sse(res,'state',snapshot(room));
  req.on('close',()=>{room.players.delete(id);room.last=Date.now();if(!room.players.size&&room.dirty){saveRoom(room);room.dirty=false;}});return;
 }
 if(req.method==='POST'&&url.pathname==='/action'){
  let data='',tooBig=false;req.on('data',c=>{data+=c;if(data.length>4096){tooBig=true;req.destroy();}});
  req.on('end',()=>{if(tooBig)return;let a;try{a=JSON.parse(data)}catch{return send(res,400,{error:'Invalid JSON'})}
   if(!a||typeof a!=='object')return send(res,400,{error:'Invalid action'});
   const room=rooms.get(roomKey(a.room)),p=room?.players.get(a.id);if(!p||a.auth!==p.auth)return send(res,403,{error:'Not connected'});
   const w=room.world,k=K.get(w,p.kingdomId),now=Date.now();let result={ok:true};if(!k)return send(res,403,{ok:false,error:'Civilizace již neexistuje.'});
   if(a.type==='brush'){if(now-p.lastBrush>=45){p.lastBrush=now;result=K.sculpt(w,k,a);if(!result.ok)return send(res,409,result);p.x=clamp(a.x,0,SIZE);p.z=clamp(a.z,0,SIZE);p.tool=a.tool;room.dirty=true;}}
   else if(a.type==='cursor'&&now-p.lastCursor>=45){p.lastCursor=now;p.x=Number.isFinite(a.x)?clamp(a.x,0,SIZE):null;p.z=Number.isFinite(a.z)?clamp(a.z,0,SIZE):null;if(typeof a.tool==='string')p.tool=a.tool.slice(0,20);}
   else if(a.type==='build'||a.type==='demolish'){
    if(now-p.lastBuild<180)return send(res,429,{ok:false,error:'Počkej chvíli.'});
    p.lastBuild=now;result=a.type==='build'?K.build(w,k,a.building,a.x,a.z):K.demolish(w,k,a.buildingId);
    if(!result.ok)return send(res,409,result);
    room.dirty=true;
   }
   else if(a.type==='tradeOffer'||a.type==='tradeReply'){
    if(now-p.lastTrade<150)return send(res,429,{ok:false,error:'Počkej chvíli.'});
    p.lastTrade=now;
    result=a.type==='tradeOffer'?K.offer(w,k,a):K.reply(w,k,a.tradeId,a.decision);
    if(!result.ok)return send(res,409,result);
    const t=result.trade,who=K.get(w,t.from),other=K.get(w,t.to);
    const message=a.type==='tradeOffer'?who.name+' poslal(a) obchodní nabídku.':a.decision==='accept'?'Obchod mezi '+who.name+' a '+other.name+' proběhl.':'Obchodní nabídka byla zrušena.';
    for(const q of room.players.values())if(q.kingdomId===t.from||q.kingdomId===t.to)sse(q.res,'notice',JSON.stringify({message,sound:a.type==='tradeOffer'?'offer':a.decision==='accept'?'trade':'cancel'}));
    room.dirty=true;
   }
   else if(a.type==='disasters'){
    if(typeof a.enabled!=='boolean')return send(res,400,{ok:false,error:'Neplatné nastavení pohrom.'});
    if(D.setEnabled(w,a.enabled)){room.dirty=true;saveRoom(room);for(const q of room.players.values())sse(q.res,'notice',JSON.stringify({message:p.name+(a.enabled?' zapnul(a) pohromy.':' vypnul(a) pohromy.')}));}
   }
   else if(a.type==='rain'||a.type==='flow')return send(res,409,{ok:false,error:'Voda proudí stále; déšť je pouze přírodní událost.'});
   else if(a.type==='ping'&&now-p.lastPing>=1500&&Number.isFinite(a.x)&&Number.isFinite(a.z)){p.lastPing=now;room.pings.push({id:crypto.randomUUID(),name:p.name,color:p.color,x:clamp(a.x,0,SIZE),z:clamp(a.z,0,SIZE),until:now+8500});room.pings=room.pings.slice(-20);}
   else if(a.type==='reset'){if(w.host!==k.id)return send(res,409,{ok:false,error:'Nový ostrov může vytvořit správce místnosti.'});const enabled=D.init(w).enabled;room.world=makeWorld(crypto.randomInt(100000));D.setEnabled(room.world,enabled);K.carryIdentity(w,room.world);room.pings=[];saveRoom(room);for(const q of room.players.values())sse(q.res,'notice',JSON.stringify({message:p.name+' vytvořil(a) nový ostrov.'}));}
   else if(a.type==='name'){k.name=cleanName(a.name);for(const q of room.players.values())if(q.kingdomId===k.id)q.name=k.name;room.dirty=true;}
   else if(a.type==='rename'){result=K.rename(w,k,a.buildingId,a.name);if(!result.ok)return send(res,409,result);room.dirty=true;}
   send(res,200,result.ok&&result.building?{ok:true,buildingId:result.building.id}:result);
  });return;
 }
 if(req.method==='GET'&&routes[url.pathname]){const file=path.join(__dirname,'public',routes[url.pathname]);res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-cache'});fs.createReadStream(file).pipe(res);return;}
 send(res,404,{error:'Not found'});
});
let ticks=0;
setInterval(()=>{
 ticks++;for(const [key,room] of rooms){
  if(!room.players.size){if(Date.now()-room.last>30*60*1000){if(room.dirty)saveRoom(room);rooms.delete(key);}continue;}
  room.pings=room.pings.filter(p=>p.until>Date.now());
  C.beforeCivil(room.world);D.tick(room.world);step(room.world);C.afterWater(room.world);K.tick(room.world);room.dirty=true;
  if(ticks%3===0){const data=snapshot(room);for(const p of room.players.values())sse(p.res,'state',data);}
  if(ticks%200===0&&room.dirty){saveRoom(room);room.dirty=false;}
 }
},50).unref();
function shutdown(){for(const room of rooms.values())if(room.dirty)saveRoom(room);process.exit(0)}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
server.listen(PORT,'0.0.0.0',()=>console.log('Terraform Gods running on http://localhost:'+PORT));
