'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {N,SIZE,makeWorld,brush,step,pack,unpack}=require('./world');
const C=require('./civilization'),D=require('./disasters');
const PORT=Number(process.env.PORT)||3000,SAVE_DIR=process.env.SAVE_DIR||path.join(__dirname,'saves');
const rooms=new Map(),colors=['#f4d38b','#8adcc2','#c9a9f5','#ff9e92','#80c1ff','#ebc2df'];
const roomKey=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,18)||'ISLAND';
const initialSeed=k=>crypto.createHash('sha256').update(k).digest().readUInt32LE(0)%100000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fileFor=key=>path.join(SAVE_DIR,key+'.json');
function loadWorld(key){
 try{
  const d=JSON.parse(fs.readFileSync(fileFor(key),'utf8'));if(![3,4,5].includes(d.version)||d.n!==N)throw Error('version');
  const w=makeWorld(d.seed);w.h=unpack(d.h);w.w=unpack(d.w);
  if(!Array.isArray(d.buildings)||d.buildings.length>C.MAX_BUILDINGS)throw Error('buildings');
  w.buildings=d.buildings.filter(b=>b&&Object.hasOwn(C.TYPES,b.type)&&Number.isFinite(b.x)&&Number.isFinite(b.z)&&b.x>=0&&b.x<=SIZE&&b.z>=0&&b.z<=SIZE&&Number.isInteger(b.id));
  w.nextId=Math.max(1,...w.buildings.map(b=>b.id+1),Number(d.nextId)||1);w.dayTime=clamp(Number.isFinite(d.dayTime)?d.dayTime:.27,0,1);w.simTime=Math.max(0,Number(d.simTime)||0);
  w.peakPopulation=Math.max(0,Number(d.peakPopulation)||0);w.rain=false;w.flow=true;
  D.restore(w,d.disasters);
  // Recalculate derived state on the first regular economy tick; preserve stored inventories.
  return w;
 }catch(e){if(e.code!=='ENOENT')console.warn('Load error in room '+key+': '+e.message);return makeWorld(initialSeed(key))}
}
function saveRoom(room){
 try{fs.mkdirSync(SAVE_DIR,{recursive:true});const w=room.world,f=fileFor(room.name);
  const data={version:5,n:N,seed:w.seed,h:pack(w.h),w:pack(w.w),buildings:w.buildings,nextId:w.nextId,dayTime:w.dayTime,simTime:w.simTime,peakPopulation:w.peakPopulation,rain:false,flow:true,disasters:D.save(w)};
  fs.writeFileSync(f+'.tmp',JSON.stringify(data));fs.renameSync(f+'.tmp',f);
 }catch(e){console.warn('Save failed in room '+room.name+': '+e.message)}
}
function getRoom(key){
 if(!rooms.has(key)){
  if(rooms.size>=25){const empty=[...rooms].find(([,r])=>!r.players.size);if(empty){saveRoom(empty[1]);rooms.delete(empty[0]);}else return null;}
  rooms.set(key,{name:key,world:loadWorld(key),players:new Map(),pings:[],last:Date.now(),dirty:false});
 }return rooms.get(key);
}
function cleanName(s){return String(s||'Stvořitel').replace(/[\x00-\x1f<>]/g,'').trim().slice(0,22)||'Stvořitel'}
function send(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function snapshot(room){let volume=0;for(const d of room.world.w)volume+=d;return JSON.stringify({n:N,size:SIZE,seed:room.world.seed,h:pack(room.world.h),w:pack(room.world.w),rain:!!room.world.weatherRain,flow:true,volume:Math.round(volume),speed:Math.round(room.world.speed),civil:C.serialize(room.world),weather:D.snapshot(room.world),pings:room.pings,players:[...room.players.values()].map(({id,name,color,x,z,tool})=>({id,name,color,x,z,tool}))})}
function sse(res,event,data){if(res.destroyed||res.writableEnded||res.writableLength>500000)return;res.write('event: '+event+'\ndata: '+data+'\n\n')}
const routes={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css'};
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=http.createServer((req,res)=>{
 let url;try{url=new URL(req.url,'http://localhost')}catch{return send(res,400,{error:'Bad request'})}
 if(req.method==='GET'&&url.pathname==='/events'){
  const key=roomKey(url.searchParams.get('room')),room=getRoom(key);if(!room)return send(res,503,{error:'Too many rooms'});if(room.players.size>=12)return send(res,503,{error:'Room full'});
  const id=crypto.randomUUID(),player={id,name:cleanName(url.searchParams.get('name')),color:colors[room.players.size%colors.length],x:null,z:null,tool:'raise',lastBrush:0,lastCursor:0,lastBuild:0,lastPing:0,res};
  room.players.set(id,player);room.last=Date.now();
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();sse(res,'hello',JSON.stringify({id,room:key}));sse(res,'state',snapshot(room));
  req.on('close',()=>{room.players.delete(id);room.last=Date.now();if(!room.players.size&&room.dirty){saveRoom(room);room.dirty=false;}});return;
 }
 if(req.method==='POST'&&url.pathname==='/action'){
  let data='',tooBig=false;req.on('data',c=>{data+=c;if(data.length>4096){tooBig=true;req.destroy();}});
  req.on('end',()=>{if(tooBig)return;let a;try{a=JSON.parse(data)}catch{return send(res,400,{error:'Invalid JSON'})}
   if(!a||typeof a!=='object')return send(res,400,{error:'Invalid action'});
   const room=rooms.get(roomKey(a.room)),p=room?.players.get(a.id);if(!p)return send(res,403,{error:'Not connected'});
   const w=room.world,now=Date.now();let result={ok:true};
   if(a.type==='brush'){if(now-p.lastBrush>=45&&brush(w,a)){p.lastBrush=now;p.x=clamp(a.x,0,SIZE);p.z=clamp(a.z,0,SIZE);p.tool=a.tool;room.dirty=true;}}
   else if(a.type==='cursor'&&now-p.lastCursor>=45){p.lastCursor=now;p.x=Number.isFinite(a.x)?clamp(a.x,0,SIZE):null;p.z=Number.isFinite(a.z)?clamp(a.z,0,SIZE):null;if(typeof a.tool==='string')p.tool=a.tool.slice(0,20);}
   else if(a.type==='build'||a.type==='demolish'){
    if(now-p.lastBuild<180)return send(res,429,{ok:false,error:'Počkej chvíli.'});
    p.lastBuild=now;result=a.type==='build'?C.build(w,a.building,a.x,a.z):C.demolish(w,a.buildingId,a.x,a.z);
    if(!result.ok)return send(res,409,result);
    room.dirty=true;
   }
   else if(a.type==='disasters'){
    if(typeof a.enabled!=='boolean')return send(res,400,{ok:false,error:'Neplatné nastavení pohrom.'});
    if(D.setEnabled(w,a.enabled)){room.dirty=true;saveRoom(room);for(const q of room.players.values())sse(q.res,'notice',JSON.stringify({message:p.name+(a.enabled?' zapnul(a) pohromy.':' vypnul(a) pohromy.')}));}
   }
   else if(a.type==='rain'||a.type==='flow')return send(res,409,{ok:false,error:'Voda proudí stále; déšť je pouze přírodní událost.'});
   else if(a.type==='ping'&&now-p.lastPing>=1500&&Number.isFinite(a.x)&&Number.isFinite(a.z)){p.lastPing=now;room.pings.push({id:crypto.randomUUID(),name:p.name,color:p.color,x:clamp(a.x,0,SIZE),z:clamp(a.z,0,SIZE),until:now+8500});room.pings=room.pings.slice(-20);}
   else if(a.type==='reset'){const enabled=D.init(w).enabled;room.world=makeWorld(crypto.randomInt(100000));D.setEnabled(room.world,enabled);room.pings=[];saveRoom(room);for(const q of room.players.values())sse(q.res,'notice',JSON.stringify({message:p.name+' vytvořil(a) nový ostrov.'}));}
   else if(a.type==='name'){p.name=cleanName(a.name)}
   else if(a.type==='rename'&&Number.isInteger(a.buildingId)){const b=w.buildings.find(b=>b.id===a.buildingId);if(!b||b.type!=='settlement')return send(res,409,{ok:false,error:'Osada neexistuje.'});b.name=cleanName(a.name);room.dirty=true;}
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
  C.beforeCivil(room.world);D.tick(room.world);step(room.world);C.afterWater(room.world);room.dirty=true;
  if(ticks%3===0){const data=snapshot(room);for(const p of room.players.values())sse(p.res,'state',data);}
  if(ticks%200===0&&room.dirty){saveRoom(room);room.dirty=false;}
 }
},50).unref();
function shutdown(){for(const room of rooms.values())if(room.dirty)saveRoom(room);process.exit(0)}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
server.listen(PORT,'0.0.0.0',()=>console.log('Terraform Gods running on http://localhost:'+PORT));
