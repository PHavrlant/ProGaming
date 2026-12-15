'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:sleep}=require('node:timers/promises');
const {createServer,spawn,step,A,B,LAPS,TAU,GATES,mod}=require('../server');
function client(url){
  const ws=new WebSocket(url),queue=[];let wake;
  ws.addEventListener('message',e=>{queue.push(JSON.parse(e.data));wake?.();});
  return {ws,send:(type,data={})=>ws.send(JSON.stringify({type,...data})),async until(type,pred=()=>true){const deadline=Date.now()+8000;while(Date.now()<deadline){while(queue.length){const m=queue.shift();if(m.type===type&&pred(m))return m;}await new Promise(resolve=>{const timer=setTimeout(()=>{wake=null;resolve();},Math.min(100,Math.max(1,deadline-Date.now())));wake=()=>{clearTimeout(timer);wake=null;resolve();};});}throw Error('Timed out waiting for '+type);}};
}
test('HTTP, two real WebSocket clients, lobby, host rights, race, no manual boost, host transfer and rematch',{timeout:20000},async()=>{
  const app=createServer();app.server.listen(0,'127.0.0.1');await once(app.server,'listening');const port=app.server.address().port;
  try{
    const base=`http://127.0.0.1:${port}`;
    assert.deepEqual(await (await fetch(base+'/health')).json(),{ok:true});
    assert.match(await (await fetch(base+'/')).text(),/ADAMOS RACER/);
    for(const asset of ['game.js','style.css','render.js','interpolation.mjs','tracks.mjs','minimap.mjs','audio.mjs','music.mjs','controls.mjs','race-theme.wav'])assert.equal((await fetch(base+'/assets/'+asset)).status,200);
    assert.equal((await fetch(base+'/server.js')).status,404);
    const a=client(`ws://127.0.0.1:${port}/ws`),b=client(`ws://127.0.0.1:${port}/ws`);
    const aid=(await a.until('hello')).id,bid=(await b.until('hello')).id;
    a.send('create',{name:'Petr'});const r=await a.until('lobby');assert.equal(r.host,aid);
    b.send('join',{name:'Guest',code:r.code});await a.until('lobby',m=>m.players.length===2);await b.until('lobby');
    await sleep(150);b.send('track',{trackId:'desert'});await b.until('error');assert.equal(app.rooms.get(r.code).trackId,'alpine');
    a.send('track',{trackId:'snow'});assert.equal((await a.until('lobby',m=>m.trackId==='snow')).trackId,'snow');assert.equal((await b.until('lobby',m=>m.trackId==='snow')).trackId,'snow');
    await sleep(150);a.send('track',{trackId:'invalid'});await a.until('error');assert.equal(app.rooms.get(r.code).trackId,'snow');
    await sleep(150);a.send('track',{trackId:'alpine'});await a.until('lobby',m=>m.trackId==='alpine');await b.until('lobby',m=>m.trackId==='alpine');
    await sleep(150);b.send('start');await sleep(200);assert.equal(app.rooms.get(r.code).phase,'lobby');
    a.send('start');await a.until('state',m=>m.phase==='countdown');await b.until('state',m=>m.phase==='race');
    const running=await a.until('state',m=>m.phase==='race');assert.equal(running.trackId,'alpine');const initial=running.players.find(p=>p.id===aid);
    for(let i=0;i<22;i++){a.send('input',{up:true,boost:true});await sleep(50);}
    const moved=(await b.until('state',m=>m.players.some(p=>p.id===aid&&p.speed>10))).players.find(p=>p.id===aid);
    assert.ok(moved.speed>10);assert.equal('boost' in moved,false);assert.equal('boosting' in moved,false);assert.equal('boost' in app.rooms.get(r.code).players.get(aid).input,false);assert.ok(moved.z>initial.z);
    // Place both cars on the track with overlapping bumpers and verify server-driven impact.
    const racers=app.rooms.get(r.code).players;const pa=racers.get(aid),pb=racers.get(bid);
    const [startX]=point(TRACKS.alpine,0);Object.assign(pa,{x:startX,z:0,angle:0,speed:30,slip:0,input:{}});Object.assign(pb,{x:startX,z:3.3,angle:0,speed:0,slip:0,input:{}});
    const impact=await b.until('state',m=>m.players.find(p=>p.id===bid).speed>5);
    const ia=impact.players.find(p=>p.id===aid),ib=impact.players.find(p=>p.id===bid);
    assert.ok(ia.speed<25&&ib.z-ia.z>3.7);assert.ok(Number.isFinite(impact.simTime));
    // Two independent clients receive the same authoritative pad activation.
    for(const kind of ['boost','slow']){
      const pad=getPads(TRACKS.alpine).find(p=>p.type===kind);
      Object.assign(pa,{x:pad.x,z:pad.z,angle:Math.atan2(pad.fx,pad.fz),speed:30,slip:0,input:{},lastInput:-Infinity});
      const isEffect=m=>m.players.find(p=>p.id===aid)?.padEffect===kind;
      const [sa,sb]=await Promise.all([a.until('state',isEffect),b.until('state',isEffect)]);
      for(const m of [sa,sb]){const q=m.players.find(p=>p.id===aid);assert.ok(q.padRemaining>0);assert.ok(kind==='boost'?q.speed>35:q.speed<20);}
    }
    a.ws.close();const newLobby=await b.until('lobby',m=>m.host===bid);assert.equal(newLobby.players.length,1);
    // Force final result to verify results/rematch message protocol; physics tested separately.
    app.rooms.get(r.code).players.get(bid).finish=22.1;
    await b.until('state',m=>m.phase==='results');b.send('reset');await b.until('lobby',m=>m.phase==='lobby');b.ws.close();
  }finally{await app.close();}
});
test('actual physics autopilot completes all checkpoints and 3 laps',()=>{
  const p={};spawn(p,0);const r={start:0},dt=1/60;
  for(let i=0;i<24000;i++){
    const t=trackAngle(TRACKS.alpine,p.x,p.z),[x,z]=point(TRACKS.alpine,t+.065),target=Math.atan2(x-p.x,z-p.z),err=mod(target-p.angle+Math.PI,TAU)-Math.PI;
    p.input={up:p.speed<25,down:false,left:err>.025,right:err<-.025};p.lastInput=i*dt;step(p,dt,i*dt,r);if(p.finish!==null)break;
  }
  assert.notEqual(p.finish,null);assert.equal(p.gate,LAPS*GATES+1);assert.ok(p.finish<180);console.log('Autopilot: '+p.finish+' s');
});

const {contact,resolveCollision,resolveCollisions,velocity}=require('../server');
const car=(x,z,angle=0,speed=0,slip=0)=>({x,z,angle,speed,slip,finish:null});
test('rear impact separates bodies and transfers speed to leading car',()=>{
  const a=car(0,0,0,30),b=car(0,3.5,0,10);
  assert.ok(resolveCollision(a,b));assert.equal(contact(a,b),null);
  assert.ok(a.speed<30&&b.speed>10);assert.ok(Math.abs(a.speed+b.speed-40)<1e-8);
});
test('head-on impact slows both vehicles without passing through',()=>{
  const a=car(0,0,0,40),b=car(0,3.4,Math.PI,40);
  assert.ok(resolveCollision(a,b));assert.equal(contact(a,b),null);
  assert.ok(a.speed<=0&&b.speed<=0);
});
test('side impact causes lateral slip, and rotated cars collide',()=>{
  const a=car(-2,0,Math.PI/2,18),b=car(0,0,0,15);
  assert.ok(resolveCollision(a,b));assert.equal(contact(a,b),null);
  assert.ok(Math.abs(b.slip)>1);
  assert.ok(velocity(b)[0]>0);
});
test('separating cars do not gain speed; distant and finished cars are non-blocking',()=>{
  const a=car(0,0,0,-10),b=car(0,3.5,0,10);
  assert.ok(resolveCollision(a,b));assert.equal(a.speed,-10);assert.equal(b.speed,10);
  assert.equal(resolveCollision(a,car(20,20)),false);
  const finished=car(0,0);finished.finish=1;const active=car(0,0);resolveCollisions([finished,active]);assert.equal(active.x,0);assert.equal(active.z,0);
});
test('multiple cars and exact overlap resolve without invalid positions',()=>{
  const cars=[car(0,0),car(0,0),car(0,0)];for(let i=0;i<8;i++)resolveCollisions(cars);
  for(const a of cars){assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.z));for(const b of cars)if(a!==b)assert.equal(contact(a,b),null);}
});
test('buffer interpolates position and angle at 120 Hz under uneven packet arrival',async()=>{
  const {SnapshotBuffer}=await import('../public/interpolation.mjs');const b=new SnapshotBuffer();let previous=null,changes=0,min=Infinity,max=0;
  const packets=Array.from({length:120},(_,i)=>({simTime:i/30,arrival:10+i/30+(i%3)*.008,players:[{id:'a',x:i/30*20,z:0,angle:i%2? -Math.PI+.01:Math.PI-.01,speed:20}]}));let i=0;
  for(let f=0;f<465;f++){
    const t=10+f/120;while(i<packets.length&&packets[i].arrival<=t){b.push(packets[i],packets[i].arrival);i++;}
    const p=b.sample(t)[0];if(!p)continue;
    assert.ok(Math.abs(Math.cos(p.angle)+1)<.001);
    if(previous!==null&&f>60){const dx=p.x-previous;assert.ok(dx>=-1e-9);min=Math.min(min,dx);max=Math.max(max,dx);if(dx>0)changes++;}previous=p.x;
  }
  assert.ok(changes>380);assert.ok(max<.3);assert.ok(min>.10);
  // A stall cannot extrapolate beyond the last known authoritative state.
  for(let f=0;f<120;f++)b.sample(14+f/120);
  assert.ok(b.sample(15)[0].x<=packets[i-1].players[0].x+1e-9);
  b.clear();assert.deepEqual(b.sample(20),[]);
});

const {TRACKS,point,trackAngle,nearest}=require('../public/tracks.mjs');
for(const track of Object.values(TRACKS)){
 test(track.name+': all 3 laps, 8 spawns on asphalt, surface physics',()=>{
  const r={start:0,trackId:track.id},dt=1/60,p={};spawn(p,0,track);
  for(let i=0;i<8;i++){const q={};spawn(q,i,track);assert.ok(nearest(track,q.x,q.z)<track.width/2);}
  for(let i=0;i<24000;i++){const t=trackAngle(track,p.x,p.z),[x,z]=point(track,t+.065),target=Math.atan2(x-p.x,z-p.z),err=mod(target-p.angle+Math.PI,TAU)-Math.PI;p.input={up:p.speed<25,left:err>.025,right:err<-.025};p.lastInput=i*dt;step(p,dt,i*dt,r);if(p.finish!==null)break;}
  assert.notEqual(p.finish,null);assert.equal(p.gate,LAPS*GATES+1);assert.ok(p.finish<180);
  spawn(p,0,track);[p.x,p.z]=point(track,0,track.width/2+12);p.angle=0;p.speed=30;p.slip=6;p.input={up:true};p.lastInput=0;step(p,dt,0,r);assert.equal(p.offroad,true);assert.ok(p.speed<30);assert.ok(Math.abs(p.slip-6*Math.exp(-track.grip*dt))<1e-8);
  for(let i=1;i<30;i++){p.lastInput=i*dt;step(p,dt,i*dt,r);}assert.ok(p.speed<30);assert.ok(p.offroad);
  [p.x,p.z]=point(track,0);p.speed=0;p.slip=0;p.lastInput=1;step(p,dt,1,r);assert.equal(p.offroad,false);assert.ok(p.speed>0);
 });
}

const {getPads,padPoint,padAt}=require('../public/tracks.mjs');
test('all 16 pads are distinct, on asphalt, and match their shared geometry',()=>{
 for(const track of Object.values(TRACKS)){
  const pads=getPads(track);assert.equal(pads.length,4);assert.equal(pads.filter(p=>p.type==='boost').length,2);
  assert.equal(new Set(pads.map(p=>p.id)).size,4);
  for(const pad of pads){assert.equal(padAt(track,pad.x,pad.z),pad);
   for(const l of [-1,1])for(const f of [-1,1]){const [x,z]=padPoint(pad,l*pad.width/2,f*pad.length/2);assert.ok(nearest(track,x,z)<track.width/2,`${pad.id} corner off road`);}
   assert.equal(padAt(track,...padPoint(pad,0,pad.length/2+.1)),null);
  }
 }
});
test('boost and slowdown activate once per entry, expire, and respect cooldown and offroad',()=>{
 const track=TRACKS.alpine,r={trackId:track.id,start:0},p={},dt=1/60;spawn(p,0,track);
 const boost=getPads(track).find(p=>p.type==='boost'),slow=getPads(track).find(p=>p.type==='slow');
 const enter=(pad,t,speed)=>{Object.assign(p,{x:pad.x,z:pad.z,angle:Math.atan2(pad.fx,pad.fz),speed,slip:0,input:{up:true},lastInput:t});step(p,dt,t,r,true);};
 enter(boost,0,40);assert.equal(p.padEffect,'boost');assert.ok(p.speed>51);assert.equal(p.padUntil,1.5);
 enter(boost,.1,30);assert.ok(p.speed<31);assert.equal(p.padUntil,1.5);
 [p.x,p.z]=point(track,0);step(p,dt,.2,r,true);enter(boost,.3,30);assert.ok(p.speed<31);
 [p.x,p.z]=point(track,0);step(p,dt,1.6,r,true);assert.equal(p.padEffect,null);
 enter(boost,2.6,40);assert.equal(p.padEffect,'boost');assert.ok(p.speed>51);
 [p.x,p.z]=point(track,0,track.width/2+12);step(p,dt,2.7,r,true);assert.equal(p.padEffect,null);
 enter(slow,3,40);assert.equal(p.padEffect,'slow');assert.ok(p.speed<24);assert.equal(p.padUntil,4.25);
 enter(slow,3.1,10);assert.ok(p.speed>9.9);assert.equal(p.padUntil,4.25);
 [p.x,p.z]=point(track,0);step(p,dt,4.3,r,true);assert.equal(p.padEffect,null);
 spawn(p,0,track);assert.equal(p.padEffect,null);assert.equal(Object.keys(p.padCooldown).length,0);
});


test('new circuits contain alternating bends, safe road curvature and fit within driving bounds',()=>{
 const {curvature,trackBounds}=require('../public/tracks.mjs');
 for(const track of Object.values(TRACKS)){
  let previous=curvature(track,0),changes=0;
  for(let i=1;i<=720;i++){
   const t=i*TAU/720,k=curvature(track,t);
   if(k*previous<0)changes++;previous=k;
   assert.ok(Math.abs(k)*(track.width/2+1.9)<1,track.name+' offset road folds');
   for(const l of [-track.width*.49,track.width*.49])assert.ok(nearest(track,...point(track,t,l))<track.width/2);
  }
  assert.ok(changes>=4,track.name+' needs alternating bends');
  const b=trackBounds(track);assert.ok(b.minX>-160&&b.maxX<160&&b.minZ>-135&&b.maxZ<135);
 }
});
test('both 2D map sizes draw roads and start line without revealing pads',async()=>{
 const {drawMap}=await import('../public/minimap.mjs');
 for(const track of Object.values(TRACKS))for(const [width,height] of [[230,150],[180,126]]){
  const strokes=[],fills=[];let calls=0;
  const g={clearRect(){},beginPath(){},closePath(){},moveTo(x,y){assert.ok(x>=0&&x<=width&&y>=0&&y<=height);calls++;},lineTo(x,y){this.moveTo(x,y);},stroke(){strokes.push(this.strokeStyle);},fill(){fills.push(this.fillStyle);}};
  drawMap({width,height,getContext:()=>g},[],track,null);
  assert.deepEqual(strokes,['#c3d4c86e','#354a4b','#d9ff65']);assert.deepEqual(fills,[]);assert.ok(calls>360);
 }
});
test('3D preview does not draw the separate pad mesh, but a racing frame does',async()=>{
 const {createRenderer}=await import('../public/render.js');
 let draws=[],bound=null,serial=0;
 const noop=()=>{};const gl=new Proxy({createBuffer:()=>++serial,bindBuffer:(_,b)=>{bound=b;},drawArrays:()=>draws.push(bound),getShaderParameter:()=>true,getProgramParameter:()=>true,getAttribLocation:()=>0,getUniformLocation:()=>0,createShader:()=>({}),createProgram:()=>({})},{get:(target,key)=>target[key]??noop});
 globalThis.devicePixelRatio=1;
 try{const r=createRenderer({getContext:()=>gl,clientWidth:800,clientHeight:600});for(const track of Object.values(TRACKS)){
  r.setTrack(track.id);draws=[];r.frame([],null,false,.016,0);const menu=[...draws];assert.equal(menu.length,1);
  draws=[];r.frame([],null,true,.016,16);assert.equal(draws.length,2);assert.equal(draws[0],menu[0]);assert.notEqual(draws[1],menu[0]);
 }}finally{delete globalThis.devicePixelRatio;}
});

const {driveBot,updateProgress}=require('../server');
for(const track of Object.values(TRACKS))test(track.name+': seven AI racers finish with normal collision physics',()=>{
 const r={trackId:track.id,start:0,players:new Map()},dt=1/60;
 // A stationary human on the grid also uses the same collision system.
 const human={id:'human'};spawn(human,0,track);r.players.set(human.id,human);
 for(let j=0;j<7;j++){const p={id:'bot'+j,bot:true,botIndex:j};spawn(p,j+1,track);r.players.set(p.id,p);}
 const bots=[...r.players.values()].filter(p=>p.bot);let t=0;
 for(let i=0;i<60*180;i++){t=i*dt;for(const p of bots)driveBot(p,r,t,dt);for(const p of r.players.values())step(p,dt,t,r,true);resolveCollisions(r.players.values());for(const p of r.players.values())updateProgress(p,t,r);if(bots.every(p=>p.finish!==null))break;}
 for(const p of bots){assert.notEqual(p.finish,null,`${p.id} stuck at gate ${p.gate}`);assert.equal(p.gate,LAPS*GATES+1);assert.ok(p.finish<150);}
 assert.ok(new Set(bots.map(p=>p.finish)).size>1);
 const mean=bots.reduce((sum,p)=>sum+p.finish,0)/bots.length;
 // No manual nitro for AI or humans; benchmark the new shared speed limit.
 const maxMean=75;
 assert.ok(mean<maxMean,`${track.id}: AI mean race time ${mean} exceeds ${maxMean}s`);
});
test('AI lobby permissions, slots, movement, host transfer and bot-only cleanup',{timeout:20000},async()=>{
 const app=createServer();app.server.listen(0,'127.0.0.1');await once(app.server,'listening');const url=`ws://127.0.0.1:${app.server.address().port}/ws`;
 try{
 const a=client(url),b=client(url);const aid=(await a.until('hello')).id,bid=(await b.until('hello')).id;
 a.send('create',{name:'Host'});const lobby=await a.until('lobby');const r=app.rooms.get(lobby.code);
 await sleep(150);a.send('bots',{count:7});const full=await a.until('lobby',m=>m.players.length===8);assert.equal(full.players.filter(p=>p.bot).length,7);assert.equal(new Set(full.players.map(p=>p.color)).size,8);
 b.send('join',{code:r.code});await b.until('error');
 await sleep(150);a.send('bots',{count:3});await a.until('lobby',m=>m.players.length===4);
 await sleep(150);b.send('join',{code:r.code});await b.until('lobby');await a.until('lobby',m=>m.players.length===5);
 await sleep(150);b.send('bots',{count:0});await b.until('error');assert.equal(r.players.size,5);
 a.send('bots',{count:7});await a.until('error');assert.equal(r.players.size,5);
 await sleep(150);a.send('bots',{count:0});await a.until('lobby',m=>m.players.length===2);await b.until('lobby',m=>m.players.length===2);
 await sleep(150);a.send('bots',{count:2});await a.until('lobby',m=>m.players.length===4);await b.until('lobby',m=>m.players.length===4);
 await sleep(150);a.send('start');await a.until('state',m=>m.phase==='countdown');await b.until('state',m=>m.phase==='race');
 const active=await a.until('state',m=>m.phase==='race'&&m.players.some(p=>p.bot&&p.speed>5));assert.equal(active.players.filter(p=>p.bot).length,2);
 a.send('bots',{count:0});await a.until('error');assert.equal(r.players.size,4);
 // The first player in insertion order after host may be a bot, but the next host must be human.
 a.ws.close();await b.until('lobby',m=>m.host===bid);assert.equal(r.host,bid);
 for(const p of r.players.values())p.finish=10;await b.until('state',m=>m.phase==='results');b.send('reset');const rematch=await b.until('lobby',m=>m.phase==='lobby');assert.equal(rematch.players.filter(p=>p.bot).length,2);
 await sleep(150);b.send('leave');await b.until('left');assert.equal(app.rooms.has(r.code),false);b.ws.close();
 }finally{await app.close();}
});

const {getGates,crossesGate,CHECKPOINT_COLOR}=require('../public/tracks.mjs');
// Follow real movement segments across each circuit (rather than teleporting across a gate).
function course(p,track,r,from,to,lateral=()=>0){
 for(let t=from;t<to;t+=.003){const a=Math.min(t+.003,to);[p.x,p.z]=point(track,a,lateral(a));updateProgress(p,100+a,r);}
}
for(const track of Object.values(TRACKS))test(track.name+': offroad excursion between checkpoints still counts all laps',()=>{
 const p={},r={trackId:track.id,start:0};spawn(p,0,track);
 let offroadSeen=false;
 for(let lap=0;lap<LAPS;lap++){
  const from=lap===0?-.075:lap*TAU+.02,to=(lap+1)*TAU+.02;
  // Cross the former hidden gate at TAU/4 while off the road.
  for(let t=from;t<to;t+=.003){let a=Math.min(t+.003,to),local=a-lap*TAU;
   const lateral=(track.width/2+5)*Math.max(0,1-Math.abs(local-Math.PI/2)/.3);
   [p.x,p.z]=point(track,a,lateral);updateProgress(p,100+a,r);offroadSeen ||= p.offroad;
  }
  assert.equal(p.gate,(lap+1)*GATES+1);
 }
 assert.ok(offroadSeen);assert.notEqual(p.finish,null);
});
test('missing checkpoint 1 or 2 invalidates only that lap; next valid lap counts',()=>{
 const track=TRACKS.alpine,r={trackId:track.id,start:0};
 for(const missed of [1,2]){
  const p={};spawn(p,0,track);const target=getGates(track)[missed].t;
  course(p,track,r,-.075,TAU+.02,a=>(track.width/2+5)*Math.max(0,1-Math.abs(a-target)/.35));
  assert.equal(p.gate,1);assert.equal(p.finish,null);assert.ok(p.lapMissedUntil>100+TAU);
  course(p,track,r,TAU+.02,2*TAU+.02);assert.equal(p.gate,4);assert.equal(p.lapMissedUntil,0);
 }
});
test('checkpoint is a bounded forward crossing, not a radial angle or reverse crossing',()=>{
 for(const track of Object.values(TRACKS))for(const g of getGates(track)){
  const [x0,z0]=padPoint(g,0,-.8),[x1,z1]=padPoint(g,0,.8);
  assert.ok(crossesGate(g,x0,z0,x1,z1));assert.equal(crossesGate(g,x1,z1,x0,z0),false);
  const [a,b]=padPoint(g,g.width/2+.1,-.8),[c,d]=padPoint(g,g.width/2+.1,.8);
  assert.equal(crossesGate(g,a,b,c,d),false);
  assert.equal(crossesGate(g,x0,z0,x0,z0),false);
 }
});
test('checkpoint order is enforced and initial start crossing does not count a lap',()=>{
 const track=TRACKS.alpine,r={trackId:track.id,start:0},p={};spawn(p,0,track);
 function pass(g,reverse=false){[p.prevX,p.prevZ]=padPoint(g,0,reverse?.5:-.5);[p.x,p.z]=padPoint(g,0,reverse?-.5:.5);updateProgress(p,1,r);}
 const [start,cp1,cp2]=getGates(track);
 pass(start);assert.equal(p.gate,1);pass(cp2);assert.equal(p.gate,1);pass(cp1,true);assert.equal(p.gate,1);pass(cp1);assert.equal(p.gate,2);pass(cp1);assert.equal(p.gate,2);pass(cp2);assert.equal(p.gate,3);pass(start,true);assert.equal(p.gate,3);pass(start);assert.equal(p.gate,4);
});
test('race minimap shows exactly two checkpoints but no pads; lobby hides checkpoints',async()=>{
 const {drawMap}=await import('../public/minimap.mjs');
 const labels=[],strokes=[],g={clearRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},stroke(){strokes.push(this.strokeStyle)},fillText(t){labels.push(t)}};
 const c={width:180,height:126,getContext:()=>g};drawMap(c,[],TRACKS.alpine,null,true);
 assert.deepEqual(labels,['1','2']);assert.deepEqual(strokes,['#c3d4c86e','#354a4b','#d9ff65',CHECKPOINT_COLOR,CHECKPOINT_COLOR]);
});
