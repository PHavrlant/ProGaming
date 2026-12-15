'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomInt } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const {TRACKS,DEFAULT_TRACK,getTrack,point,tangent,trackAngle,nearest,padAt,getGates,crossesGate,TAU}=require('./public/tracks.mjs');
const {driveBot,BOT_NAMES}=require('./ai');
const A=DEFAULT_TRACK.a,B=DEFAULT_TRACK.b,LAPS = 3, GATES = 3, STRIDE = TAU / GATES;
const COLORS = ['#ff644d','#49d9ff','#f8cb55','#a98bff','#68e5a3','#ff87c3','#f1f5f9','#ff9d47'];
const MAX_ROOMS = 100, MAX_CLIENTS = 300;
const now = () => performance.now() / 1000;
const mod = (x,m) => ((x % m) + m) % m;
const clamp = (x,a,b) => Math.max(a, Math.min(b,x));
const round = (x,n=0) => Number(x.toFixed(n));
const packet = (type,data={}) => ({type,...data});
const cleanName = s => typeof s === 'string' ? [...s.replace(/[\x00-\x1f\x7f]/g,'').trim()].slice(0,18).join('') : '';
function spawn(p,i,track=DEFAULT_TRACK) {
  const t=-.085-Math.floor(i/2)*.10,lateral=(i%2===0?-1:1)*2.65;
  const [x,z]=point(track,t,lateral),[dx,dz]=tangent(track,t),progress=trackAngle(track,x,z);
  Object.assign(p,{x,z,angle:Math.atan2(dx,dz),speed:0,slip:0,progress,prev:progress,prevX:x,prevZ:z,gate:0,lapMissedUntil:0,finish:null,input:{},lastInput:-Infinity,offroad:false,padId:null,padEffect:null,padUntil:0,padCooldown:Object.create(null),aiLane:null,impactSeq:0,impactStrength:0});
}
// Trigger on entry, not on every physics tick. Effects are authoritative and per-car.
function applyPad(p,track,t,off){
  if(t>=p.padUntil || (off&&p.padEffect==='boost')){p.padEffect=null;p.padUntil=0;}
  const pad=off?null:padAt(track,p.x,p.z);
  if(pad&&pad.id!==p.padId&&t>=(p.padCooldown[pad.id]??-Infinity)){
    p.padCooldown[pad.id]=t+2.5;p.padEffect=pad.type;p.padUntil=t+(pad.type==='boost'?1.5:1.25);
    if(pad.type==='boost'&&p.speed>=0)p.speed=Math.min(62,p.speed+12);
    if(pad.type==='slow')p.speed*=.60;
  }
  p.padId=pad?.id??null;
}
function step(p,dt,t,r,deferProgress=false) {
  if(p.finish!==null){p.speed*=Math.max(0,1-2*dt);return;}
  const keys=t-p.lastInput<.45?p.input:{};
  const track=getTrack(r.trackId),off=nearest(track,p.x,p.z)>track.width/2;
  applyPad(p,track,t,off);
  let speed=p.speed;
  const padBoost=p.padEffect==='boost',padSlow=p.padEffect==='slow';
  if(keys.up)speed+=(padSlow?10:padBoost?36:19)*dt;
  if(keys.down)speed-=(speed>0?31:11)*dt;
  speed*=Math.max(0,1-(off?track.drag:.27)*dt);
  if(!keys.up&&!keys.down)speed*=Math.max(0,1-.75*dt);
  const limit=off?Math.min(track.limit,padSlow?17:Infinity):padSlow?17:padBoost?62:40;
  speed=Math.max(-12,Math.min(speed,speed<=limit?limit:Math.max(limit,speed-24*dt)));
  const steer=Number(!!keys.right)-Number(!!keys.left);
  p.angle-=steer*1.72*(off&&track.id==='snow'?.65:1)*Math.min(1,Math.abs(speed)/11)*dt*(speed>=0?1:-1);
  // Lateral velocity from a collision decays with tyre grip.
  p.slip=(p.slip||0)*Math.exp(-(off?track.grip:5)*dt);
  p.x+=(Math.sin(p.angle)*speed+Math.cos(p.angle)*p.slip)*dt;
  p.z+=(Math.cos(p.angle)*speed-Math.sin(p.angle)*p.slip)*dt;
  if(Math.abs(p.x)>175||Math.abs(p.z)>150){p.x=clamp(p.x,-175,175);p.z=clamp(p.z,-150,150);speed=0;p.slip=0;}
  Object.assign(p,{speed,offroad:off});
  if(!deferProgress)updateProgress(p,t,r);
}
function updateProgress(p,t,r) {
  if(p.finish!==null)return;
  const track=getTrack(r.trackId);p.offroad=nearest(track,p.x,p.z)>track.width/2;if(p.offroad){if(p.padEffect==='boost'){p.padEffect=null;p.padUntil=0;}}
  const a=trackAngle(track,p.x,p.z),gates=getGates(track);
  const crossed=gates.find(g=>crossesGate(g,p.prevX,p.prevZ,p.x,p.z));
  if(crossed){
    const expected=p.gate%GATES;
    if(crossed.index===expected){p.gate++;p.lapMissedUntil=0;}
    else if(crossed.index===0){
      // A finish crossing without both checkpoints starts a fresh attempt at this lap.
      p.gate=Math.floor((p.gate-1)/GATES)*GATES+1;
      p.lapMissedUntil=t+3;
    }
  }
  const last=(p.gate-1)*STRIDE,fraction=mod(a-last+Math.PI,TAU)-Math.PI;
  p.progress=last+clamp(fraction,p.gate===0?0:-STRIDE,STRIDE*.999);
  p.prev=a;p.prevX=p.x;p.prevZ=p.z;
  if(p.gate>LAPS*GATES){p.finish=round(t-r.start,3);p.progress=LAPS*TAU;p.padEffect=null;p.padUntil=0;}
}
// Oriented rectangles approximate the visible car meshes (2.4 x 3.8).
const HALF_WIDTH=1.20, HALF_LENGTH=1.92;
function axes(p){const s=Math.sin(p.angle),c=Math.cos(p.angle);return [[c,-s],[s,c]];}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
function contact(a,b){
  const d=[b.x-a.x,b.z-a.z];
  if(dot(d,d)>(2*Math.hypot(HALF_WIDTH,HALF_LENGTH))**2)return null;
  const ax=axes(a),bx=axes(b);let depth=Infinity,normal=null;
  for(const n of [...ax,...bx]){
    const radius=base=>HALF_WIDTH*Math.abs(dot(n,base[0]))+HALF_LENGTH*Math.abs(dot(n,base[1]));
    const projection=dot(d,n),overlap=radius(ax)+radius(bx)-Math.abs(projection);
    if(overlap<=0)return null;
    if(overlap<depth){depth=overlap;normal=projection<0?[-n[0],-n[1]]:n;}
  }
  return {depth,normal};
}
function velocity(p){const [side,forward]=axes(p),slip=p.slip||0;return [forward[0]*p.speed+side[0]*slip,forward[1]*p.speed+side[1]*slip];}
function setVelocity(p,v){const [side,forward]=axes(p);p.speed=dot(v,forward);p.slip=dot(v,side);}
function resolveCollision(a,b){
  const hit=contact(a,b);if(!hit)return false;
  const {depth,normal:n}=hit;
  // Equal mass cars: move each half the overlap, then apply an impulse only if approaching.
  const correction=(depth+.002)/2;
  a.x-=n[0]*correction;a.z-=n[1]*correction;b.x+=n[0]*correction;b.z+=n[1]*correction;
  const va=velocity(a),vb=velocity(b),rel=[vb[0]-va[0],vb[1]-va[1]],closing=dot(rel,n);
  if(closing<0){
    if(closing < -2.5){for(const p of [a,b]){p.impactSeq=(p.impactSeq||0)+1;p.impactStrength=Math.min(1,-closing/25);}}
    const j=-(1+(closing < -2 ? .14 : 0))*closing/2;
    const tangent=[-n[1],n[0]],friction=clamp(-dot(rel,tangent)/2,-j*.20,j*.20);
    const ix=n[0]*j+tangent[0]*friction,iz=n[1]*j+tangent[1]*friction;
    setVelocity(a,[va[0]-ix,va[1]-iz]);setVelocity(b,[vb[0]+ix,vb[1]+iz]);
  }
  return true;
}
function resolveCollisions(players){
  // Finished cars are non-blocking, so they cannot camp the finish line.
  const active=[...players].filter(p=>p.finish===null);
  for(let pass=0;pass<4;pass++){
    let changed=false;
    for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++)if(resolveCollision(active[i],active[j]))changed=true;
    for(const p of active){p.x=clamp(p.x,-175,175);p.z=clamp(p.z,-150,150);}
    if(!changed)break;
  }
}
function snapshot(r,t) {
  const racers=[...r.players.values()].sort((a,b)=>a.finish===null?(b.finish===null?b.progress-a.progress:1):b.finish===null?-1:a.finish-b.finish);
  return packet('state',{host:r.host,trackId:r.trackId,phase:r.phase,simTime:round(t,5),countdown:Math.max(0,r.start-t),elapsed:Math.max(0,t-r.start),laps:LAPS,players:racers.map((p,i)=>({id:p.id,name:p.name,color:p.color,bot:!!p.bot,x:round(p.x,3),z:round(p.z,3),angle:round(p.angle,4),speed:round(p.speed,2),slip:round(p.slip||0,2),impactSeq:p.impactSeq||0,impactStrength:round(p.impactStrength||0,2),progress:round(p.progress,4),lap:clamp(1+Math.floor(Math.max(0,p.gate-1)/GATES),1,LAPS),checkpoints:p.finish!==null?2:Math.max(0,p.gate-1)%GATES,lapMissed:t<p.lapMissedUntil,place:i+1,offroad:p.offroad,padEffect:p.padEffect,padRemaining:round(Math.max(0,p.padUntil-t),2),finish:p.finish}))});
}
function createServer() {
  const { WebSocketServer, WebSocket } = require('ws');
  const rooms=new Map(),clients=new Map();
  const assets = new Map([['/',['index.html','text/html; charset=utf-8']],['/assets/index.html',['index.html','text/html; charset=utf-8']],['/assets/style.css',['style.css','text/css; charset=utf-8']],['/assets/game.js',['game.js','text/javascript; charset=utf-8']],['/assets/render.js',['render.js','text/javascript; charset=utf-8']],['/assets/interpolation.mjs',['interpolation.mjs','text/javascript; charset=utf-8']],['/assets/tracks.mjs',['tracks.mjs','text/javascript; charset=utf-8']],['/assets/minimap.mjs',['minimap.mjs','text/javascript; charset=utf-8']],['/assets/audio.mjs',['audio.mjs','text/javascript; charset=utf-8']],['/assets/controls.mjs',['controls.mjs','text/javascript; charset=utf-8']],['/assets/music.mjs',['music.mjs','text/javascript; charset=utf-8']],['/assets/race-theme.wav',['race-theme.wav','audio/wav']]]);
  const files=new Map([...assets].map(([url,[file,type]])=>[url,{data:fs.readFileSync(path.join(__dirname,'public',file)),type}]));
  const server=http.createServer((req,res)=>{
    const url=(req.url||'/').split('?')[0];
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end();}
    if(url==='/health'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(req.method==='HEAD'?undefined:'{"ok":true}');}
    const file=files.get(url);
    if(!file){res.writeHead(404);return res.end('Not found');}
    res.writeHead(200,{'Content-Type':file.type,'Content-Length':file.data.length,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:file.data);
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
  function reject(socket,status){socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);}
  server.on('upgrade',(req,socket,head)=>{
    socket.on('error',()=>{});
    if((req.url||'').split('?')[0]!=='/ws')return reject(socket,'404 Not Found');
    if(clients.size>=MAX_CLIENTS)return reject(socket,'503 Service Unavailable');
    if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)return reject(socket,'403 Forbidden');}catch{return reject(socket,'403 Forbidden');}}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  function send(p,data){if(p.ws?.readyState===WebSocket.OPEN){if(p.ws.bufferedAmount>1024*1024){p.ws.terminate();return;}p.ws.send(JSON.stringify(data),err=>{if(err)p.ws.terminate();});}}
  function broadcast(r,data){for(const p of r.players.values())send(p,data);}
  const lobby=r=>packet('lobby',{code:r.code,host:r.host,trackId:r.trackId,phase:r.phase,players:[...r.players.values()].map(({id,name,color,bot})=>({id,name,color,bot:!!bot}))});
  const listing=()=>packet('rooms',{rooms:[...rooms.values()].filter(r=>r.phase==='lobby'&&r.players.size<8).map(r=>({code:r.code,trackId:r.trackId,host:r.players.get(r.host).name,count:r.players.size,bots:[...r.players.values()].filter(p=>p.bot).length}))});
  function listAll(){const data=listing();for(const p of clients.values())if(!p.room)send(p,data);}
  const error=(p,message)=>send(p,packet('error',{message}));
  function leave(p){const r=rooms.get(p.room);p.room=null;if(!r)return;r.players.delete(p.id);const humans=[...r.players.values()].filter(q=>!q.bot);if(!humans.length)rooms.delete(r.code);else{if(r.host===p.id)r.host=humans[0].id;broadcast(r,lobby(r));}listAll();}
  function join(p,r){if(p.room)return error(p,'Nejdřív opusť současnou lobby.');if(r.phase!=='lobby'||r.players.size>=8)return error(p,'Lobby je plná nebo závod už začal.');const used=new Set([...r.players.values()].map(q=>q.color));p.color=COLORS.find(c=>!used.has(c));r.players.set(p.id,p);p.room=r.code;broadcast(r,lobby(r));listAll();}
  function newCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code;do{code=Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');}while(rooms.has(code));return code;}
  wss.on('connection',ws=>{
    const p={id:randomBytes(5).toString('hex'),ws,name:'Hráč',room:null,input:{},lastInput:-Infinity,lastCmd:-Infinity,window:now(),count:0,alive:true};clients.set(p.id,p);
    ws.on('error',()=>ws.terminate());ws.on('pong',()=>{p.alive=true;});
    ws.on('close',()=>{clients.delete(p.id);leave(p);});
    send(p,packet('hello',{id:p.id}));send(p,listing());
    ws.on('message',(raw,binary)=>{
      const t=now();if(t-p.window>=1){p.window=t;p.count=0;}
      if(++p.count>100){ws.close(1008,'Rate limit');return;}if(binary)return;
      let d;try{d=JSON.parse(raw.toString());}catch{return;}if(!d||typeof d!=='object'||Array.isArray(d))return;
      const kind=d.type;let r=rooms.get(p.room);
      if(kind==='input'){if(r?.phase==='race'){p.input=Object.fromEntries(['up','down','left','right'].map(k=>[k,d[k]===true]));p.lastInput=t;}return;}
      if(t-p.lastCmd<.12)return;p.lastCmd=t;
      if(kind==='create'||kind==='join'){
        if(p.room)return error(p,'Už jsi v lobby.');p.name=cleanName(d.name)||'Hráč';
        if(kind==='create'){if(rooms.size>=MAX_ROOMS)return error(p,'Server má příliš mnoho lobby.');const code=newCode();r={code,host:p.id,players:new Map(),phase:'lobby',trackId:DEFAULT_TRACK.id};rooms.set(code,r);join(p,r);}
        else{r=typeof d.code==='string'?rooms.get(d.code.trim().toUpperCase()):null;if(r)join(p,r);else error(p,'Lobby s tímto kódem neexistuje.');}
      }else if(kind==='leave'){leave(p);send(p,packet('left'));send(p,listing());}
      else if(kind==='rooms')send(p,listing());
      else if(kind==='track'){if(r?.host!==p.id||r.phase!=='lobby')return error(p,'Trať může měnit pouze hostitel v lobby.');if(typeof d.trackId!=='string'||!Object.hasOwn(TRACKS,d.trackId))return error(p,'Neznámá trať.');r.trackId=d.trackId;broadcast(r,lobby(r));listAll();}
      else if(kind==='bots'){
        if(r?.host!==p.id||r.phase!=='lobby')return error(p,'AI soupeře může měnit pouze hostitel v lobby.');
        const bots=[...r.players.values()].filter(q=>q.bot),humans=r.players.size-bots.length;
        if(!Number.isInteger(d.count)||d.count<0||d.count>8-humans)return error(p,'Neplatný počet AI soupeřů.');
        while(bots.length>d.count){r.players.delete(bots.pop().id);}
        while(bots.length<d.count){const i=Array.from({length:7},(_,i)=>i).find(i=>!bots.some(q=>q.botIndex===i));const used=new Set([...r.players.values()].map(q=>q.color));const q={id:'ai-'+randomBytes(5).toString('hex'),name:BOT_NAMES[i],bot:true,botIndex:i,color:COLORS.find(c=>!used.has(c))};r.players.set(q.id,q);bots.push(q);}
        broadcast(r,lobby(r));listAll();
      }
      else if(kind==='start'&&r?.host===p.id&&r.phase==='lobby'){let i=0;for(const q of r.players.values())spawn(q,i++,getTrack(r.trackId));r.phase='countdown';r.start=now()+3.6;broadcast(r,snapshot(r,now()));listAll();}
      else if(kind==='reset'&&r?.host===p.id&&r.phase==='results'){r.phase='lobby';broadcast(r,lobby(r));listAll();}
    });
  });
  let tick=0,last=now(),acc=0;const dt=1/60;
  const timer=setInterval(()=>{
    const t=now();acc+=Math.min(.25,t-last);last=t;
    while(acc>=dt){acc-=dt;tick++;const sim=t-acc;
      for(const r of rooms.values()){
        if(r.phase==='countdown'&&sim>=r.start)r.phase='race';
        if(r.phase==='race'){for(const p of r.players.values())if(p.bot)driveBot(p,r,sim,dt);for(const p of r.players.values())step(p,dt,sim,r,true);resolveCollisions(r.players.values());for(const p of r.players.values())updateProgress(p,sim,r);const finished=[...r.players.values()].map(p=>p.finish).filter(f=>f!==null);if(finished.length===r.players.size||sim-r.start>360||(finished.length&&sim-r.start-Math.min(...finished)>60))r.phase='results';}
        if(['race','countdown','results'].includes(r.phase)&&tick%(r.phase==='results'?30:2)===0)broadcast(r,snapshot(r,sim));
      }
    }
  },8);
  const heartbeat=setInterval(()=>{for(const p of clients.values()){if(!p.alive){p.ws.terminate();continue;}p.alive=false;p.ws.ping();}},20000);
  function close(){clearInterval(timer);clearInterval(heartbeat);for(const p of clients.values())p.ws.terminate();wss.close();return new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
  server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);});
  return {server,rooms,clients,close};
}
if(require.main===module){const app=createServer();const port=Number(process.env.PORT||8000);app.server.listen(port,'0.0.0.0',()=>console.log(`ADAMOS RACER listening on ${port}`));for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close().then(()=>process.exit(0),()=>process.exit(1)));}
module.exports={createServer,spawn,step,updateProgress,driveBot,contact,resolveCollision,resolveCollisions,velocity,A,B,LAPS,TAU,GATES,mod};
