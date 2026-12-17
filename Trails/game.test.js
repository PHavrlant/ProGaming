import test from 'node:test';
import assert from 'node:assert/strict';
import {N,createWorld,flow,canBuild,routePath,advance,routeStats,idx,snowy,dist,coords,roadPath,roadToParking,parkingUsed,PARK_CAPACITY,GATE_Z,tripOptions,touristSpeed,SHUTTLE_CAPACITY,SHUTTLE_FEE,SHUTTLE_COST,roadBetween,liftPath,liftRiders,LIFT_CAPACITY,LIFT_FEE,bikeLoopValid,routeUnits,reviewSummary,reviewCustomer,attractionDemand,demandWeight,REVIEW_LIMIT,lakeShore,lakeRouteValid,demandType,rentalPrice,priceAppeal,ROUTES,companyStats,createPlayerStats,STATS_DAYS,attractionQuality,publicRoad} from './public/world.js';
import {act,server} from './server.js';
const player=(id='p')=>({id,name:'Tester',cash:6500,lastIncome:0,total:0,visitors:0,color:'#f5ba66'});
function boatSetup(connected=true,withShuttle=true){
 const s=createWorld(),p=player();s.players.push(p);
 const [a,b]=[idx(30,27),idx(27,38)];
 act(s,p,{kind:'build',i:idx(29,26),type:'boat'});
 // The same layout uses a short isolated access road until it is connected.
 if(connected)act(s,p,{kind:'road',i:idx(29,GATE_Z),end:idx(31,50)});
 for(const [a,b] of [[idx(31,50),idx(31,36)],[idx(31,36),idx(30,24)],[idx(30,24),idx(29,23)]])act(s,p,{kind:'road',i:a,end:b});
 act(s,p,{kind:'build',i:idx(28,23),type:'parking'});
 if(withShuttle){
  act(s,p,{kind:'build',i:idx(28,22),type:'depot'});
  act(s,p,{kind:'road',i:idx(31,36),end:idx(30,36)});
  act(s,p,{kind:'build',i:idx(29,37),type:'pickup'});
 }
 act(s,p,{kind:'route',i:a,end:b,type:'boat'});
 return {s,p,r:s.routes[0],parking:s.buildings.find(b=>b.type==='parking')};
}
test('priority flood keeps every spring connected to southern outlet, even after terrain edits',()=>{
 const s=createWorld(),p=player();s.players.push(p);
 const check=()=>{const f=flow(s);for(const path of f.rivers){
  assert.ok(path.length>0);assert.equal(coords(path.at(-1))[1],N-1);
  assert.equal(new Set(path).size,path.length);
  assert.ok(path.slice(1).every((j,k)=>f.fill[j]<f.fill[path[k]]&&dist(j,path[k])<=Math.SQRT2));
 }return f;};
 const f=check();assert.ok(s.heights.some((h,i)=>snowy(s,i)));assert.ok(f.rivers[0].length>20);assert.ok(f.lakes.some(l=>l.cells.length>2));
 const dam=f.rivers[0][17],before=s.heights[dam];for(let i=0;i<7;i++){act(s,p,{kind:'raise',i:dam,radius:2});check();}
 assert.ok(s.heights[dam]>before);assert.notDeepEqual(check().rivers[0],f.rivers[0]);
 const pit=check().rivers[0][10];for(let i=0;i<6;i++){act(s,p,{kind:'lower',i:pit,radius:1});check();}
 act(s,p,{kind:'spring',i:idx(36,30)});assert.equal(check().rivers.length,2);
});
test('boat route must go downstream and rental must be near water',()=>{
 const s=createWorld(),river=flow(s).rivers[0],a=river[9],b=river[20];
 assert.ok(routePath(s,'boat',a,b));assert.equal(routePath(s,'boat',b,a),null);
 assert.notEqual(canBuild(s,'boat',idx(10,10)),'');
});
test('disconnected road and parking block tourist traffic; connection makes route active',()=>{
 const {s,p,r,parking}=boatSetup(false);
 assert.equal(roadToParking(s,parking),null);assert.equal(routeStats(s,r).active,false);
 for(let a=0;a<35;a++)advance(s);assert.equal(s.tourists.length,0);assert.equal(p.total,0);
 act(s,p,{kind:'road',i:idx(31,GATE_Z),end:idx(31,50)});
 assert.ok(roadToParking(s,parking));assert.equal(routeStats(s,r).active,true);
 for(let a=0;a<20;a++)advance(s);assert.ok(s.tourists.some(t=>t.phase==='carIn'));
});
test('boat route requires a minibus and a reachable downstream pickup',()=>{
 const {s,p,r}=boatSetup(true,false);
 assert.equal(routeStats(s,r).active,false);assert.match(routeStats(s,r).reason,/minibus/);
 act(s,p,{kind:'build',i:idx(28,22),type:'depot'});
 assert.match(routeStats(s,r).reason,/zastávka/);
 act(s,p,{kind:'road',i:idx(31,36),end:idx(30,36)});
 act(s,p,{kind:'build',i:idx(29,37),type:'pickup'});
 assert.equal(routeStats(s,r).active,true);
 const option=tripOptions(s,r)[0],depot=s.buildings.find(b=>b.id===option.depot),pickup=s.buildings.find(b=>b.id===option.pickup);
 assert.deepEqual(option.shuttleRoad,roadBetween(s,depot,pickup));assert.equal(s.shuttles.length,1);
});
test('individual visitor rents, waits, rides shuttle with boat, pays both fees once, and releases parking',()=>{
 const {s,p,r,parking}=boatSetup(true);const q=player('q');s.players.push(q);
 assert.ok(routeStats(s,r).active);assert.equal(tripOptions(s,r).length,1);
 let phases=new Set(),busPhases=new Set(),paid=new Set(),shuttlePaid=new Set(),peak=0,busPeak=0,departure=false;
 for(let a=0;a<500;a++){
  const prior=new Map(s.tourists.map(t=>[t.id,t.phase]));advance(s);
  for(const t of s.tourists){
   phases.add(t.phase);
   if(t.paid&&!paid.has(t.id)){assert.equal(prior.get(t.id),'walkToRental');paid.add(t.id);}
   if(t.shuttlePaid&&!shuttlePaid.has(t.id)){assert.equal(prior.get(t.id),'shuttle');shuttlePaid.add(t.id);}
   if(t.phase==='walkBack')assert.equal(t.shuttlePaid,true);
   if(t.phase==='carOut')departure=true;
  }
  for(const bus of s.shuttles){
   busPhases.add(bus.phase);busPeak=Math.max(busPeak,bus.passengers.length);
   assert.ok(bus.passengers.length<=SHUTTLE_CAPACITY);
   assert.equal(new Set(bus.passengers).size,bus.passengers.length);
   for(const id of bus.passengers)assert.ok(s.tourists.some(t=>t.id===id&&t.phase==='shuttle'&&t.plan.depot===bus.depot));
  }
  const slots=s.tourists.filter(t=>t.parking===parking.id&&t.phase!=='carOut').map(t=>t.slot);
  assert.equal(new Set(slots).size,slots.length);peak=Math.max(peak,parkingUsed(s,parking.id));
  assert.ok(slots.length<=PARK_CAPACITY);
 }
 assert.ok(peak>0&&peak<=PARK_CAPACITY);assert.ok(departure);assert.ok(busPeak>=2);
 assert.deepEqual([...phases].sort(),['activity','carIn','carOut','walkBack','walkToRental','walkToStart','walkToPickup','waiting','shuttle'].sort());
 assert.deepEqual([...busPhases].sort(),['idle','outbound','loading','turning','returning','unloading'].sort());
 assert.equal(p.total,paid.size*180+shuttlePaid.size*SHUTTLE_FEE);
 assert.equal(p.shuttleRevenue,shuttlePaid.size*SHUTTLE_FEE);
 assert.equal(p.shuttlePassengers,shuttlePaid.size);assert.ok(p.shuttleCost>=SHUTTLE_COST);
 assert.equal(q.total,0);assert.equal(q.cash,6500);assert.ok(p.total>0);
});
// A popular, promoted attraction for throughput stress tests; normal
// demand is checked separately without seeded reviews or marketing.
function popularBoat(s,p,r){
 p.cash+=10000;
 for(const [type,x,z] of [['office',27,24],['office',26,24],['office',25,24],['lodge',26,25],['lodge',25,25]])act(s,p,{kind:'build',i:idx(x,z),type});
 s.reviews[r.id]={count:24,recent:Array.from({length:24},()=>({stars:5,reason:'Skvělý výlet.',day:1,wait:0}))};
}
test('two parking lots produce enough demand to fill a minibus without overbooking',()=>{
 const {s,p,r}=boatSetup(true);
 act(s,p,{kind:'build',i:idx(29,24),type:'parking'});
 assert.equal(tripOptions(s,r).length,2);popularBoat(s,p,r);
 let peak=0,queue=0;
 for(let k=0;k<2000;k++){
  advance(s);const bus=s.shuttles[0];
  peak=Math.max(peak,bus.passengers.length);queue=Math.max(queue,s.tourists.filter(t=>t.phase==='waiting').length);
  assert.ok(bus.passengers.length<=SHUTTLE_CAPACITY);
  for(const lot of s.buildings.filter(b=>b.type==='parking'))assert.ok(parkingUsed(s,lot.id)<=PARK_CAPACITY);
 }
 assert.equal(peak,SHUTTLE_CAPACITY);assert.ok(queue>0);assert.ok(p.shuttlePassengers>=12);
});
test('removing a stop during an occupied shuttle cleans up passengers without paying duplicate fees',()=>{
 const {s,p,r,parking}=boatSetup(true);
 let bus=s.shuttles[0];
 for(let k=0;k<300&&!bus.passengers.length;k++)advance(s);
 assert.ok(bus.passengers.length>0);const cash=p.shuttleRevenue||0;
 act(s,p,{kind:'delete',i:idx(29,37)});
 advance(s);
 assert.equal(routeStats(s,r).active,false);assert.equal(s.shuttles[0].phase,'idle');
 assert.equal(s.shuttles[0].passengers.length,0);assert.equal(parkingUsed(s,parking.id),0);assert.equal(p.shuttleRevenue||0,cash);
});
test('deleting access road cancels stranded visitors and releases reservations',()=>{
 const {s,p,r,parking}=boatSetup(true);for(let n=0;n<40;n++)advance(s);
 assert.ok(parkingUsed(s,parking.id)>0);
 const road=s.roads[0];act(s,p,{kind:'delete',i:road.path.find(i=>!s.routes.some(r=>r.path.includes(i))&&!s.buildings.some(b=>b.i===i))});
 advance(s);assert.equal(routeStats(s,r).active,false);assert.equal(parkingUsed(s,parking.id),0);assert.equal(s.tourists.length,0);
});
test('cycling routes work with connected road and parking; hiking is removed and other players cannot delete infrastructure',()=>{
 const s=createWorld(),p=player(),q=player('q');s.players.push(p,q);
 let a=idx(14,33),b=idx(19,34);
 act(s,p,{kind:'build',i:a,type:'bike'});act(s,p,{kind:'road',i:idx(14,GATE_Z),end:idx(14,35)});
 act(s,p,{kind:'build',i:idx(15,35),type:'parking'});act(s,p,{kind:'route',i:a,end:b,type:'bike'});
 const r=s.routes[0];assert.ok(routeStats(s,r).active);
 assert.ok(bikeLoopValid(r.path));assert.equal(r.path[0],r.path.at(-1));assert.ok(r.path.includes(b));assert.equal(new Set(r.path.slice(0,-1)).size,r.path.length-1);
 assert.equal(routeUnits('bike',r.path),r.path.length-1);assert.equal(routePath(s,'bike',a,idx(15,33)),null);
 const paid=new Set(),departed=new Set();let sawActivity=false;
 for(let k=0;k<350;k++){const before=new Map(s.tourists.map(t=>[t.id,t.phase]));advance(s);for(const t of s.tourists){if(t.paid)paid.add(t.id);if(t.phase==='activity'){sawActivity=true;assert.equal(t.path[0],t.path.at(-1));}if(before.get(t.id)==='activity'&&t.phase==='walkBack'){assert.equal(t.path[0],r.path[0]);departed.add(t.id);}}}
 assert.ok(sawActivity&&departed.size>0);assert.ok(reviewSummary(s,r).count>0);assert.equal(p.total,paid.size*145);assert.equal(q.cash,6500);
 assert.throws(()=>act(s,q,{kind:'delete',i:a}),/nemáš/);assert.equal(routePath(s,'hike',a,b),null);assert.match(canBuild(s,'hike',a),/Neznámá/);
});
function skiSetup(withLift=true){
 const s=createWorld(),p=player();s.players.push(p);
 const top=idx(45,18),bottom=idx(44,36),rental=idx(42,37),parking=idx(41,38);
 act(s,p,{kind:'build',i:rental,type:'ski'});
 act(s,p,{kind:'road',i:idx(40,GATE_Z),end:idx(40,38)});
 act(s,p,{kind:'build',i:parking,type:'parking'});
 act(s,p,{kind:'route',i:top,end:bottom,type:'ski'});
 if(withLift)act(s,p,{kind:'lift',i:bottom,end:top});
 return {s,p,r:s.routes[0],top,bottom,rental,parking};
}
test('ski piste needs ski rental and parking downhill, plus a lift to the upper station',()=>{
 const {s,p,r,top,bottom,rental}=skiSetup(false);
 assert.equal(N,66);assert.equal(routeStats(s,r).active,false);assert.match(routeStats(s,r).reason,/lanovka/);
 assert.equal(roadPath(s,idx(11,GATE_Z),rental),null);
 assert.ok(liftPath(s,bottom,top));assert.equal(liftPath(s,top,bottom),null);
 act(s,p,{kind:'lift',i:bottom,end:top});assert.ok(routeStats(s,r).active);
 assert.equal(tripOptions(s,r)[0].lift,s.lifts[0].id);
});
test('real skiers rent below, ride a capacity-limited cable car uphill, ski down and return to parking',()=>{
 const {s,p,r}=skiSetup(true);const phases=new Set(),paid=new Set();let rides=0,peak=0,departures=0;
 for(let n=0;n<600;n++){
  const prior=new Map(s.tourists.map(t=>[t.id,t.phase]));advance(s);
  for(const t of s.tourists){
   phases.add(t.phase);
   if(t.paid&& !paid.has(t.id))paid.add(t.id);
   if(t.phase==='activity')assert.ok(t.liftPaid);
   if(t.phase==='liftRide'&&prior.get(t.id)!=='liftRide')rides++;
   if(t.phase==='carOut'&&prior.get(t.id)!=='carOut')departures++;
  }
  peak=Math.max(peak,liftRiders(s,s.lifts[0].id));assert.ok(liftRiders(s,s.lifts[0].id)<=LIFT_CAPACITY);
 }
 assert.ok(peak>0&&rides>4&&departures>4);
 for(const phase of ['carIn','walkToRental','walkToLift','liftWaiting','liftRide','walkToStart','activity','walkBack','carOut'])assert.ok(phases.has(phase),phase);
 assert.ok(reviewSummary(s,r).count>0);assert.equal(p.liftPassengers,rides);assert.equal(p.liftRevenue,rides*LIFT_FEE);assert.equal(p.total,paid.size*210+rides*LIFT_FEE);
 act(s,p,{kind:'delete',i:s.lifts[0].bottom});advance(s);assert.equal(routeStats(s,r).active,false);assert.equal(s.tourists.length,0);
});
test('real HTTP room API syncs two players and protects state',async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
 const base='http://127.0.0.1:'+server.address().port;
 const call=async(url,data)=>{const r=await fetch(base+url,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});return {status:r.status,...await r.json()}};
 const p=await call('/api/create',{name:'Alpha',size:N});assert.equal(p.status,200);
 const q=await call('/api/join',{name:'Beta',code:p.code});assert.equal(q.state.players.length,2);
 for(const player of q.state.players){assert.equal(player.stats.visits,0);assert.equal(player.stats.reviews,0);assert.equal(player.stats.days[0].day,q.state.day);}
 const built=await call('/api/action',{code:p.code,you:p.you,token:p.token,kind:'build',type:'bike',i:idx(14,33)});assert.equal(built.status,200);
 const sync=await call('/api/state?'+new URLSearchParams({code:q.code,you:q.you,token:q.token}));assert.equal(sync.state.buildings.length,1);assert.equal(sync.state.buildings[0].owner,p.you);
 const request={kind:'price',i:idx(14,33),buildingId:built.state.buildings[0].id,prices:{bike:99}};
 const wrongOwner=await call('/api/action',{code:q.code,you:q.you,token:q.token,...request});assert.equal(wrongOwner.status,400);
 const priced=await call('/api/action',{code:p.code,you:p.you,token:p.token,...request});assert.equal(priced.status,200);
 const priceSync=await call('/api/state?'+new URLSearchParams({code:q.code,you:q.you,token:q.token}));assert.equal(priceSync.state.buildings[0].prices.bike,99);
 const unauthorized=await call('/api/action',{code:p.code,you:p.you,token:q.token,i:idx(14,33),kind:'delete'});assert.equal(unauthorized.status,404);
 const rd=await call('/api/action',{code:p.code,you:p.you,token:p.token,kind:'road',i:idx(14,GATE_Z),end:idx(14,35)});assert.equal(rd.status,200);
 const dep=await call('/api/action',{code:p.code,you:p.you,token:p.token,kind:'build',type:'depot',i:idx(15,35)});assert.equal(dep.status,200);
 const busSync=await call('/api/state?'+new URLSearchParams({code:q.code,you:q.you,token:q.token}));assert.equal(busSync.state.shuttles.length,1);assert.equal(busSync.state.shuttles[0].owner,p.you);
 const html=await fetch(base);assert.ok((await html.text()).includes('POHODA TYCOON'));const js=await fetch(base+'/game.js');assert.equal(js.status,200);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
test('3D mesh, camera projection and drawing produce finite vertices',async()=>{
 const {Renderer,smoothPathPose,liftProfile}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:1,addEventListener(){}};
 globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 let buffers=[];
 const gl=new Proxy({
  getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:()=>0,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(target,v)=>buffers.push(v)
 },{get(t,k){return t[k]??(()=>{})}});
 const r=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 const {s}=boatSetup(true);for(let k=0;k<400&&!s.shuttles[0].passengers.length;k++)advance(s);assert.ok(s.shuttles[0].passengers.length);r.setState(s);
 assert.ok(r.len>10000);assert.ok(buffers[0].every(Number.isFinite));
 const h=s.heights[idx(12,31)],world=[12-(N-1)/2,h,31-(N-1)/2];
 const cam=r.camera(),d=world.map((v,i)=>v-cam.target[i]);
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),x=(dot(d,cam.right)/cam.sx+1)*700,y=(1-dot(d,cam.up)/cam.sy)*400;
 assert.equal(r.pick(x,y),idx(12,31));r.hover=idx(12,31);r.draw(1000);assert.ok(buffers.at(-1).every(Number.isFinite));
 for(let k=0;k<200&&s.shuttles[0].phase!=='turning';k++)advance(s);
 assert.equal(s.shuttles[0].phase,'turning');advance(s);
 r.motion.reset();r.setState(s);r.draw(1000);assert.ok(buffers.at(-1).every(Number.isFinite));
 for(let k=0;k<200&&s.shuttles[0].phase!=='unloading';k++)advance(s);
 assert.equal(s.shuttles[0].phase,'unloading');advance(s);
 assert.ok(s.tourists.some(t=>t.phase==='walkBack'&&t.shuttleExit));
 r.motion.reset();r.setState(s);r.draw(1000);assert.ok(buffers.at(-1).every(Number.isFinite));
 const ski=skiSetup(true).s;for(let n=0;n<400&&!ski.tourists.some(t=>t.phase==='liftRide');n++)advance(ski);
 assert.ok(ski.tourists.some(t=>t.phase==='liftRide'));r.state=null;r.setState(ski);r.draw(1000);
 assert.ok(buffers.at(-1).every(Number.isFinite));assert.ok(liftProfile(ski,ski.lifts[0]).supports.length>=3);
 const bike=createWorld(),bp=player();bike.players.push(bp);
 act(bike,bp,{kind:'build',i:idx(14,33),type:'bike'});
 act(bike,bp,{kind:'road',i:idx(14,GATE_Z),end:idx(14,35)});
 act(bike,bp,{kind:'build',i:idx(15,35),type:'parking'});
 act(bike,bp,{kind:'route',i:idx(14,33),end:idx(19,34),type:'bike'});
 for(let k=0;k<200&&!bike.tourists.some(t=>t.phase==='activity');k++)advance(bike);
 assert.ok(bike.tourists.some(t=>t.phase==='activity'));r.state=null;r.setState(bike);r.draw(1000);
 assert.ok(buffers.at(-1).every(Number.isFinite));
 const corner=[idx(16,16),idx(17,16),idx(17,17)];const left=smoothPathPose(corner,.999),right=smoothPathPose(corner,1.001);assert.ok(Math.hypot(left.x-right.x,left.z-right.z)<.01);assert.ok(Math.hypot(left.dx-right.dx,left.dz-right.dz)<.02);

});

test('closed cycle spline has no tangent seam',async()=>{
 const {smoothPathPose}=await import('./public/render.js');
 const s=createWorld(),p=routePath(s,'bike',idx(14,33),idx(19,34));assert.ok(p);
 const a=smoothPathPose(p,0),b=smoothPathPose(p,p.length-1);
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);assert.ok(Math.hypot(a.dx-b.dx,a.dz-b.dz)<1e-8);
});
test('motion interpolates server snapshots continuously without resetting on duplicate polls',async()=>{
 const {MotionTimeline,interpolateMotion}=await import('./public/motion.js');
 const path=[idx(14,34),idx(15,34),idx(16,34),idx(17,34),idx(18,34),idx(19,34),idx(20,34),idx(21,34)];
 const state=(tick,progress,phase='carIn',p=path)=>({tick,tourists:[{id:1,type:'bike',phase,path:p,progress}],shuttles:[{depot:2,phase:'outbound',path:p,progress}]});
 const a=state(0,0),b=state(1,1.65);const m=interpolateMotion(a,b,.5);assert.equal(m.tourists[0].progress,.825);assert.equal(m.shuttles[0].progress,.825);
 const tl=new MotionTimeline();let x=0,steps=0;
 for(let time=0;time<=5000;time+=20){
  if(time%500===0)tl.push(state(time/500,time/500*.6),time);
  if(time%280===0)tl.push(state(Math.floor(time/500),Math.floor(time/500)*.6),time);
  const pos=tl.sample(time).tourists[0].progress;assert.ok(pos>=x-1e-9);assert.ok(pos-x<.12);if(pos>x)steps++;x=pos;
 }
 assert.ok(steps>150);assert.ok(x>4);
 const change=interpolateMotion(state(4,6.6),state(5,0,'walkToRental',[path.at(-1),idx(21,35)]),.5).tourists[0];
 assert.equal(change.phase,'carIn');assert.ok(change.progress>6.6&&change.progress<7);
});

test('shuttle arrival and unloading never replay the inbound path in interpolation',async()=>{
 const {interpolateMotion}=await import('./public/motion.js');
 const path=Array.from({length:12},(_,k)=>idx(10+k,25)),end=path.length-1,rev=[...path].reverse();
 const bus=(phase,progress,p=path,extra={})=>({depot:1,phase,path:p,progress,passengers:[1,2],...extra});
 const state=(tick,b)=>({tick,shuttles:[b],tourists:[]});
 for(const [moving,parked] of [['outbound','loading'],['returning','unloading']]){
  const a=state(10,bus(moving,end-1.25)),b=state(11,bus(parked,end)),c=state(12,bus(parked,end));
  let prev=end-1.25;
  for(let k=0;k<=100;k++){
   const v=interpolateMotion(a,b,k/100).shuttles[0];
   assert.ok(v.progress>=prev-1e-8,'must not jump backwards');assert.ok(v.progress>=end-1.25&&v.progress<=end);prev=v.progress;
  }
  for(let k=0;k<=100;k++)assert.equal(interpolateMotion(b,c,k/100).shuttles[0].progress,end);
 }
 const t=state(11,bus('turning',end,path,{turnPath:rev,turnProgress:.5})),next=state(12,bus('returning',0,rev));
 const v=interpolateMotion(t,next,.5).shuttles[0];assert.equal(v.progress,end);assert.equal(v.turnProgress,.75);
 assert.equal(interpolateMotion(t,next,1).shuttles[0].path[0],path.at(-1));
});
test('shuttle unloads full trailer one person and boat every two ticks, then leaves',()=>{
 const {s,p,r}=boatSetup(true);act(s,p,{kind:'build',i:idx(29,24),type:'parking'});popularBoat(s,p,r);
 let bus=s.shuttles[0];for(let k=0;k<2500&&!(bus.phase==='unloading'&&bus.passengers.length===4);k++)advance(s);
 assert.equal(bus.phase,'unloading');assert.equal(bus.passengers.length,4);
 const parkedPath=[...bus.path],progress=bus.progress,trip=bus.trips,revenue=p.shuttleRevenue||0,times=[];
 let last=bus.passengers.slice();
 for(let k=0;k<20&&bus.phase==='unloading';k++){
  advance(s);assert.deepEqual(bus.path,parkedPath);assert.equal(bus.progress,progress);
  const leaving=last.filter(id=>!bus.passengers.includes(id));assert.ok(leaving.length<=1);
  if(leaving.length){times.push(s.tick);const t=s.tourists.find(t=>t.id===leaving[0]);assert.equal(t.phase,'walkBack');assert.ok(t.shuttlePaid);assert.ok(t.shuttleExit.every(Number.isFinite));}
  last=bus.passengers.slice();
  if(bus.passengers.length)assert.equal(bus.phase,'unloading');
 }
 assert.equal(times.length,4);assert.deepEqual(times.slice(1).map((v,k)=>v-times[k]),[2,2,2]);
 assert.equal(bus.phase,'idle');assert.equal(bus.trips,trip+1);assert.equal(p.shuttleRevenue-revenue,4*SHUTTLE_FEE);
 assert.equal(bus.path.at(-1),s.buildings.find(d=>d.id===bus.depot).i);
});

test('actual visitors review only a completed visit and parking is not always full',()=>{
 const {s,p,r,parking}=boatSetup(true);
 const reviewed=new Set(),counts=new Set(),shares=new Set();let freeTicks=0,fullTicks=0,emptyTicks=0;
 assert.equal(reviewSummary(s,r).average,null);
 for(let k=0;k<1200;k++){
  const prev=new Map(s.tourists.map(t=>[t.id,t.phase]));advance(s);
  for(const t of s.tourists){
   if(t.reviewed&&!reviewed.has(t.id)){
    assert.equal(prev.get(t.id),'walkBack');assert.equal(t.phase,'carOut');assert.equal(t.progress,0);assert.ok(t.reviewStars>=1&&t.reviewStars<=5);
    assert.ok(t.finishedActivity&&t.paid&&t.shuttlePaid);reviewed.add(t.id);
   }
  }
  const st=routeStats(s,r);shares.add(Math.round(st.demand.share*100));counts.add(st.reviews.count);
  assert.equal(st.reviews.count,reviewed.size);
  assert.ok(st.reviews.recent.length<=REVIEW_LIMIT);
  assert.ok(st.reviews.recent.every(q=>q.stars>=1&&q.stars<=5&&q.reason&&Number.isFinite(q.wait)));
  const occ=parkingUsed(s,parking.id);
  if(occ<PARK_CAPACITY)freeTicks++;else fullTicks++;
  if(occ===0)emptyTicks++;
 }
 assert.ok(reviewed.size>10&&freeTicks>300&&fullTicks>0&&emptyTicks>0);assert.ok(shares.size>10);
 assert.ok(reviewSummary(s,r).count>REVIEW_LIMIT);
});
test('long waits reduce reviews, repeat and unfinished visits cannot rate, high ratings attract more visits',()=>{
 const {s,r}=boatSetup(true);
 const base={id:1234,paid:true,finishedActivity:true,shuttlePaid:true,plan:tripOptions(s,r)[0],waitTicks:0};
 assert.equal(reviewCustomer(s,r,{...base,finishedActivity:false}),null);
 const happy={...base},unhappy={...base,waitTicks:120};
 const good=reviewCustomer(s,r,happy),bad=reviewCustomer(s,r,unhappy);
 assert.ok(good.stars>bad.stars);assert.match(bad.reason,/čekání/);assert.equal(reviewCustomer(s,r,happy),null);
 assert.equal(reviewSummary(s,r).count,2);
 const initial=s.tick,opinion=stars=>({count:24,recent:Array.from({length:24},()=>({stars}))});
 s.reviews[r.id]=opinion(1);const low=attractionDemand(s,r).share;
 s.reviews[r.id]=opinion(5);const high=attractionDemand(s,r).share;assert.ok(high>low*3);
 assert.equal(s.tick,initial);
 function arrivals(stars){
  const {s,r}=boatSetup(true);const ids=new Set();
  for(let k=0;k<1500;k++){s.reviews[r.id]=opinion(stars);advance(s);for(const t of s.tourists)ids.add(t.id);}
  return ids.size;
 }
 assert.ok(arrivals(5)>arrivals(1)*2);
});

test('multiplayer attractions compete for the same finite sport demand and reviews stay private to their own route',()=>{
 const s=createWorld(),p=player('p'),q=player('q');s.players.push(p,q);
 for(const [owner,x,z] of [[p,14,33],[q,44,43]]){
  act(s,owner,{kind:'build',i:idx(x,z),type:'bike'});
  act(s,owner,{kind:'road',i:idx(x,GATE_Z),end:idx(x,z+2)});
  act(s,owner,{kind:'build',i:idx(x+1,z+2),type:'parking'});
  act(s,owner,{kind:'route',i:idx(x,z),end:idx(x+5,z+1),type:'bike'});
 }
 const [a,b]=s.routes;
 assert.ok(routeStats(s,a).active&&routeStats(s,b).active);
 const book=stars=>({count:24,recent:Array.from({length:24},()=>({stars}))});
 s.reviews[a.id]=book(5);s.reviews[b.id]=book(1);
 const x=attractionDemand(s,a),y=attractionDemand(s,b);
 assert.ok(x.share>y.share*4&&x.share+y.share<1);
 const ids=[new Set(),new Set()];
 for(let k=0;k<1200;k++){
  s.reviews[a.id]=book(5);s.reviews[b.id]=book(1);const before=new Set(s.tourists.map(t=>t.id));advance(s);
  const added=s.tourists.filter(t=>!before.has(t.id));assert.ok(added.length<=1);
  for(const t of added)ids[t.route===a.id?0:1].add(t.id);
 }
 assert.ok(ids[0].size>ids[1].size*2);
 assert.throws(()=>act(s,q,{kind:'delete',i:a.path[1]}),/nemáš/);
 // Deleting one's own attraction also removes its associated reputation.
 act(s,p,{kind:'delete',i:a.path[1]});assert.equal(s.reviews[a.id],undefined);assert.ok(s.reviews[b.id]);
});

function lakeSetup(){
 const s=createWorld(),p=player();s.players.push(p);
 act(s,p,{kind:'build',i:idx(35,52),type:'boat'});
 act(s,p,{kind:'road',i:idx(37,GATE_Z),end:idx(37,51)});
 act(s,p,{kind:'build',i:idx(36,52),type:'parking'});
 act(s,p,{kind:'route',type:'lake',i:idx(33,52),end:idx(27,51)});
 return {s,p,r:s.routes[0]};
}
test('lake boat rental completes a closed cruise, returns the boat, reviews and pays without a shuttle',()=>{
 const {s,p,r}=lakeSetup(),lake=flow(s).lakes.find(l=>l.cells.includes(r.path[0]));
 assert.ok(lake.cells.length>25);assert.ok(lakeShore(s,r.path[0]));assert.ok(lakeRouteValid(s,r.path));
 assert.ok(r.path.every(i=>lake.cells.includes(i)));assert.equal(r.path.at(-1),r.path[0]);
 assert.ok(routeStats(s,r).active);assert.equal(demandType('lake'),'boat');
 assert.equal(routePath(s,'lake',r.path[0],idx(30,27)),null);
 const plan=tripOptions(s,r)[0];assert.ok(plan.toReturn);assert.equal(plan.toReturn.at(-1),s.buildings.find(b=>b.type==='boat').i);assert.equal(plan.depot,undefined);
 const phases=new Set(),reviewed=new Set(),paid=new Set();let reviewTick=null;
 for(let k=0;k<700;k++){
  const before=new Map(s.tourists.map(t=>[t.id,t.phase]));advance(s);
  for(const t of s.tourists){
   phases.add(t.phase);if(t.paid)paid.add(t.id);
   assert.ok(!t.shuttlePaid);if(t.phase==='activity')assert.ok(lakeRouteValid(s,t.path));
   if(t.reviewed&&!reviewed.has(t.id)){assert.equal(before.get(t.id),'walkBack');reviewed.add(t.id);assert.equal(t.phase,'carOut');assert.equal(t.progress,0);reviewTick=s.tick;}
  }
 }
 for(const phase of ['carIn','walkToRental','walkToStart','activity','lakeReturn','walkBack','carOut'])assert.ok(phases.has(phase),phase);
 assert.ok(reviewed.size>5&&reviewTick!==null);assert.equal(reviewSummary(s,r).count,reviewed.size);assert.equal(s.shuttles.length,0);assert.equal(p.shuttleRevenue||0,0);assert.equal(p.total,paid.size*135);
 const floodedStart=r.path[0];for(let k=0;k<8;k++)act(s,p,{kind:'raise',i:floodedStart,radius:1});
 assert.equal(lakeRouteValid(s,r.path),false);assert.equal(routeStats(s,r).active,false);assert.equal(flow(s).wet.has(floodedStart),false);
});
test('review icons have distinct happy, neutral and unhappy moods and render finite billboard geometry',async()=>{
 const {Renderer,reviewReaction}=await import('./public/render.js');
 assert.equal(reviewReaction(1).mood,-1);assert.equal(reviewReaction(3).mood,0);assert.equal(reviewReaction(5).mood,1);
 const {s}=lakeSetup();
 for(let k=0;k<500&&!s.tourists.some(t=>t.phase==='carOut'&&t.reviewed);k++)advance(s);
 const visitor=s.tourists.find(t=>t.phase==='carOut'&&t.reviewed);assert.ok(visitor);
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 let buffers=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:()=>0,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(target,v)=>buffers.push(v)},{get(t,k){return t[k]??(()=>{})}});
 const render=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 render.setState(s);render.draw(performance.now()+16);assert.ok(buffers.at(-1).length>0&&buffers.at(-1).every(Number.isFinite));
 // The review does not delay a departing vehicle or keep its parking reserved.
 assert.equal(visitor.progress,0);assert.equal(visitor.reviewUntil,undefined);
 assert.equal(parkingUsed(s,visitor.parking),s.tourists.filter(t=>t.parking===visitor.parking&&t.phase!=='carOut').length);
 assert.ok(visitor.path.length>3);advance(s);assert.equal(visitor.phase,'carOut');assert.ok(visitor.progress>0);
});

test('rental prices belong to each building, validate ownership and separate lake and river',()=>{
 const {s,p,r}=boatSetup(true),b=s.buildings.find(b=>b.type==='boat'),q=player('q');
 s.players.push(q);
 const req={kind:'price',i:b.i,buildingId:b.id,prices:{boat:90,lake:150}};
 assert.equal(rentalPrice(s,'boat',b.id),180);assert.equal(rentalPrice(s,'lake',b.id),135);
 assert.throws(()=>act(s,q,req),/majitel/);
 for(const prices of [{boat:-1},{boat:1501},{boat:50.5},{boat:'90'},{boat:90,bike:1},{boat:90,lake:-1},{}])assert.throws(()=>act(s,p,{...req,prices}));
 assert.throws(()=>act(s,p,{...req,buildingId:-1}));
 assert.equal(rentalPrice(s,'boat',b.id),180);act(s,p,req);
 assert.equal(rentalPrice(s,'boat',b.id),90);assert.equal(rentalPrice(s,'lake',b.id),150);
 assert.deepEqual(routeStats(s,r).price,{min:90,max:90});
 act(s,p,{...req,prices:{lake:0}});
 assert.equal(rentalPrice(s,'boat',b.id),90);assert.equal(rentalPrice(s,'lake',b.id),0);
});
test('price changes immediately affect demand and expensive attractions see fewer bookings',()=>{
 const {s,p,r}=lakeSetup(),b=s.buildings.find(b=>b.type==='boat');
 const set=price=>act(s,p,{kind:'price',i:b.i,buildingId:b.id,prices:{lake:price}});
 const standard=attractionDemand(s,r).share;set(50);const cheap=attractionDemand(s,r).share;
 set(1200);const expensive=attractionDemand(s,r).share;
 assert.ok(cheap>standard&&standard>expensive);
 for(const type of Object.keys(ROUTES)){assert.equal(priceAppeal(type,ROUTES[type].price),1);assert.ok(priceAppeal(type,0)>1);assert.ok(priceAppeal(type,1500)<1);}
 const visits=price=>{
  const {s,p,r}=lakeSetup(),b=s.buildings.find(b=>b.type==='boat');
  act(s,p,{kind:'price',i:b.i,buildingId:b.id,prices:{lake:price}});
  const arrivals=new Set();for(let n=0;n<1500;n++){advance(s);for(const t of s.tourists)arrivals.add(t.id);}
  return arrivals.size;
 };
 const low=visits(50),high=visits(1200);assert.ok(low>high*2&&low>10,low+' vs '+high);
 const base={id:123,finishedActivity:true,paid:true,waitTicks:0,plan:tripOptions(s,r)[0],rentalFee:135};
 const fair=reviewCustomer(s,r,{...base}),overpriced=reviewCustomer(s,r,{...base,rentalFee:1200});
 assert.ok(overpriced.stars<fair.stars);assert.match(overpriced.reason,/Cena/);
});
test('price is locked when booking; zero-price rentals and actual payment totals are respected',()=>{
 const {s,p,r}=lakeSetup(),b=s.buildings.find(b=>b.type==='boat');
 const set=price=>act(s,p,{kind:'price',i:b.i,buildingId:b.id,prices:{lake:price}});
 for(let n=0;n<300&&!s.tourists.length;n++)advance(s);
 const first=s.tourists[0];assert.ok(first&&!first.paid);assert.equal(first.rentalFee,135);
 set(0);const paid=new Map();
 for(let n=0;n<900;n++){
  if(n===400)set(65);
  advance(s);for(const t of s.tourists)if(t.paid){assert.ok([0,65,135].includes(t.rentalFee));paid.set(t.id,t.rentalFee);}
 }
 assert.equal(paid.get(first.id),135);
 assert.ok([...paid.values()].includes(0));assert.ok([...paid.values()].includes(65));
 assert.equal(p.total,[...paid.values()].reduce((a,b)=>a+b,0));
});

test('lifetime and daily company statistics match unique rental customers, exact reviews and gross receipts including the shuttle',()=>{
 const {s,p,r}=boatSetup(true);
 const q=player('q');s.players.push(q);popularBoat(s,p,r);
 // Only observed reviews must enter lifetime stats, not seeded reputation.
 const paid=new Set(),reviewed=new Map(),history=new Map();
 let previousTotal=p.total;
 for(let n=0;n<1280;n++){
  advance(s);
  const daily=history.get(s.day)??{visits:0,reviews:0,stars:0,revenue:0};history.set(s.day,daily);
  daily.revenue+=p.total-previousTotal;previousTotal=p.total;
  for(const t of s.tourists){
   if(t.paid&&!paid.has(t.id)){paid.add(t.id);daily.visits++;}
   if(t.reviewed&&!reviewed.has(t.id)){reviewed.set(t.id,t.reviewStars);daily.reviews++;daily.stars+=t.reviewStars;}
  }
  const stat=companyStats(p,s.day);
  assert.equal(stat.visits,paid.size);assert.equal(stat.reviews,reviewed.size);
  assert.equal(stat.total,p.total);assert.equal(stat.active,p.visitors);
  assert.deepEqual(stat.today,{day:s.day,...daily});
  assert.equal(stat.average,reviewed.size?[...reviewed.values()].reduce((a,b)=>a+b,0)/reviewed.size:null);
  assert.ok(stat.days.length<=STATS_DAYS);
 }
 const stat=companyStats(p,s.day);
 assert.ok(stat.reviews>REVIEW_LIMIT&&stat.visits>=stat.reviews);
 assert.equal(stat.days.length,7);
 for(const d of stat.days)assert.deepEqual(d,{day:d.day,...history.get(d.day)});
 assert.equal(companyStats(q,s.day).visits,0);assert.equal(companyStats(q,s.day).average,null);
 const saved=structuredClone(p.stats);act(s,p,{kind:'delete',i:r.path[1]});
 assert.deepEqual(p.stats,saved);assert.equal(companyStats(p,s.day).average,stat.average);
 assert.equal(s.reviews[r.id],undefined);
});

test('reservations are not visits, free rentals count, and quiet days remain in history',()=>{
 const {s,p,r}=lakeSetup(),b=s.buildings.find(b=>b.type==='boat');
 act(s,p,{kind:'price',i:b.i,buildingId:b.id,prices:{lake:0}});
 for(let n=0;n<300&&!s.tourists.length;n++)advance(s);
 assert.ok(s.tourists.length>0);assert.equal(companyStats(p,s.day).visits,0);
 for(let n=0;n<500&&companyStats(p,s.day).visits===0;n++)advance(s);
 assert.ok(companyStats(p,s.day).visits>0);assert.equal(p.total,0);
 act(s,p,{kind:'delete',i:r.path[1]});
 const before=companyStats(p,s.day).visits;
 for(let n=0;n<64*8;n++)advance(s);
 const stat=companyStats(p,s.day);assert.equal(stat.visits,before);
 assert.equal(stat.days.length,7);
 assert.deepEqual(stat.days.map(d=>d.day),Array.from({length:7},(_,i)=>s.day-6+i));
 assert.ok(stat.days.every(d=>d.visits===0&&d.revenue===0&&d.reviews===0));
});

test('a late joining player has a fresh timeline and overview renders empty and populated statistics',async()=>{
 const {statisticsHtml}=await import('./public/statistics.js');
 const fresh={...player('fresh'),stats:createPlayerStats(20)};
 assert.deepEqual(companyStats(fresh,20).days.map(d=>d.day),[20]);
 const empty=statisticsHtml(fresh,20);
 assert.match(empty,/Zatím bez recenzí/);assert.match(empty,/Návštěvy celkem/);assert.match(empty,/Den 20: 0 návštěv/);
 assert.doesNotMatch(empty,/NaN|Infinity|undefined/);
 const filled={...fresh,visitors:3,total:500,stats:{visits:5,reviews:3,stars:13,days:[{day:19,visits:2,revenue:200,reviews:1,stars:4},{day:20,visits:3,revenue:300,reviews:2,stars:9}]}};
 const html=statisticsHtml(filled,20);
 assert.match(html,/4,3 \/ 5/);assert.match(html,/3 hodnocení/);assert.match(html,/500 Kč/);
 assert.match(html,/300 Kč/);assert.match(html,/height:100\.00%/);assert.match(html,/stat-day today/);
 assert.match(html,/Den 19: 2 návštěv/);assert.doesNotMatch(html,/NaN|Infinity|undefined/);
});

test('expanded terrain adds usable southern and eastern parcels and the main highway reaches both gates',()=>{
 const s=createWorld(),p=player();s.players.push(p);const water=flow(s);
 assert.equal(N,66);assert.equal(s.heights.length,4356);assert.ok(s.heights.every(Number.isFinite));
 assert.equal(GATE_Z,63);assert.equal(publicRoad().length,66);
 assert.equal(publicRoad()[0],idx(0,63));assert.equal(publicRoad().at(-1),idx(65,63));
 assert.equal(coords(water.rivers[0].at(-1))[1],65);
 // New land down by the highway is immediately usable by a small business.
 const parking=idx(64,62),bike=idx(64,61);
 assert.ok(!water.wet.has(parking)&&!water.wet.has(bike));
 act(s,p,{kind:'build',i:parking,type:'parking'});act(s,p,{kind:'build',i:bike,type:'bike'});
 assert.ok(roadToParking(s,s.buildings[0]));
});

test('critical reviews distinguish ordinary, excellent and inconvenient trips while five stars remain possible',()=>{
 const s=createWorld(),p=player();s.players.push(p);
 const river=flow(s).rivers[0],ordinary={owner:p.id,id:1,type:'boat',path:river.slice(24,33)},excellent={...ordinary,id:2,path:river.slice(15,35)};
 assert.ok(attractionQuality(s,excellent)>attractionQuality(s,ordinary));
 const distribution=(route,extras={})=>{
  const count=[0,0,0,0,0];
  for(let id=1;id<=200;id++){
   const review=reviewCustomer(s,route,{id,finishedActivity:true,paid:true,shuttlePaid:true,plan:{},waitTicks:0,...extras});
   count[review.stars-1]++;
  }
  return {count,avg:count.reduce((sum,n,i)=>sum+n*(i+1),0)/200};
 };
 const normal=distribution(ordinary),best=distribution(excellent),waited=distribution(excellent,{waitTicks:20}),overpriced=distribution(excellent,{rentalFee:600});
 assert.equal(normal.count[4],0);assert.ok(normal.count[2]>0&&normal.count[3]>0);
 assert.ok(best.count[4]>0&&best.count[3]>0);assert.ok(best.avg>normal.avg);
 assert.ok(waited.avg<best.avg&&waited.count[4]<best.count[4]);
 assert.ok(overpriced.avg<best.avg);
});

test('plus and minus controls change only their own rental draft by 10 Kč and respect both limits',async()=>{
 const {priceDraft,stepRentalPrice,priceSteppersHtml,PRICE_STEP}=await import('./public/pricing.js');
 const {s,p}=boatSetup(true),building=s.buildings.find(b=>b.type==='boat');
 const prices=priceDraft(s,building);
 assert.deepEqual(prices,{boat:180,lake:135});assert.equal(PRICE_STEP,10);
 prices.boat=stepRentalPrice(prices.boat,1);prices.lake=stepRentalPrice(prices.lake,-1);
 assert.deepEqual(prices,{boat:190,lake:125});assert.equal(rentalPrice(s,'boat',building.id),180);
 assert.equal(stepRentalPrice(5,-1),0);assert.equal(stepRentalPrice(0,-1),0);
 assert.equal(stepRentalPrice(1495,1),1500);assert.equal(stepRentalPrice(1500,1),1500);
 const html=priceSteppersHtml({boat:0,lake:1500});
 assert.match(html,/data-rate="boat" data-direction="-1"[^>]* disabled/);
 assert.match(html,/data-rate="lake" data-direction="1"[^>]* disabled/);
 assert.match(html,/data-rate="boat" data-direction="1"/);
 assert.match(html,/data-price-value="boat"[^>]*>0 Kč/);
 assert.doesNotMatch(html,/<input/);assert.equal((html.match(/<button/g)||[]).length,4);
 act(s,p,{kind:'price',i:building.i,buildingId:building.id,prices});
 assert.equal(rentalPrice(s,'boat',building.id),190);assert.equal(rentalPrice(s,'lake',building.id),125);
});

test('ambient sound mix follows camera proximity and only active vehicles and sports',async()=>{
 const {soundMix}=await import('./public/audio.js');
 const s=createWorld(),water=flow(s),i=water.rivers[0].find(j=>coords(j)[1]>40),[x,z]=coords(i),mid=(N-1)/2;
 const center=[x-mid,5,z-mid],away=[-mid+1,5,mid-3];
 const initial=soundMix(s,water,center,3),distant=soundMix(s,water,away,3);
 assert.equal(initial.stream,1);assert.ok(distant.stream<initial.stream);
 assert.equal(initial.traffic,0);assert.equal(initial.boats,0);
 s.tourists=[{phase:'carIn',path:[i],progress:0},{phase:'activity',type:'lake',path:[i],progress:0}];
 s.shuttles=[{phase:'returning',path:[i],progress:0}];
 const busy=soundMix(s,water,center,3);
 assert.ok(busy.traffic>.8);assert.ok(busy.boats>.8);
 assert.ok(soundMix(s,water,away,3).traffic<busy.traffic);
 s.tourists[0].phase='walkBack';s.shuttles[0].phase='idle';
 assert.equal(soundMix(s,water,center,3).traffic,0);
 assert.ok(Object.values(busy).every(n=>Number.isFinite(n)&&n>=0&&n<=1.2));
});

test('audio is opt-in through gesture, gains follow mute/volume, and action sounds are bounded',async()=>{
 const {GameAudio,DEFAULT_VOLUME}=await import('./public/audio.js');
 class Param{
  constructor(){this.value=0;}
  cancelScheduledValues(){}
  setTargetAtTime(v){this.value=v;}
  setValueAtTime(v){this.value=v;}
  exponentialRampToValueAtTime(v){this.value=v;}
 }
 class Node{
  constructor(c){this.c=c;this.gain=new Param();this.frequency=new Param();this.Q=new Param();}
  connect(){}disconnect(){}
  start(){this.c.started++;}
  stop(){this.c.stopped++;}
 }
 class AudioMock{
  constructor(){this.currentTime=0;this.sampleRate=8000;this.state='suspended';this.destination={};this.started=0;this.stopped=0;this.resumes=0;}
  createGain(){return new Node(this);}
  createBufferSource(){return new Node(this);}
  createBiquadFilter(){return new Node(this);}
  createOscillator(){return new Node(this);}
  createBuffer(ch,length){const data=new Float32Array(length);return {getChannelData:()=>data};}
  resume(){this.resumes++;this.state='running';return Promise.resolve();}
  close(){return Promise.resolve();}
 }
 const audio=new GameAudio({AudioContextClass:AudioMock,random:()=>.54});
 assert.equal(audio.ctx,null);audio.effect('build');assert.equal(audio.ctx,null);
 audio.setActive(true);assert.ok(audio.unlock());assert.equal(audio.ctx.resumes,1);
 assert.equal(audio.master.gain.value,DEFAULT_VOLUME);
 const mix={stream:1,traffic:.7,wind:1,birds:0,boats:1,bikes:0,skiers:0};
 audio.update(mix);assert.ok(audio.layers.stream.gain.gain.value>0);assert.ok(audio.engineGain.gain.value>0);
 const start=audio.ctx.started;audio.effect('build');assert.ok(audio.ctx.started>start);assert.ok(audio.ctx.stopped>0);
 audio.effect('income');const coins=audio.ctx.started;audio.effect('income');assert.equal(audio.ctx.started,coins);
 audio.ctx.currentTime+=1;audio.effect('income');assert.ok(audio.ctx.started>coins);
 audio.setVolume(.25);assert.equal(audio.master.gain.value,.25);
 audio.setEnabled(false);assert.equal(audio.master.gain.value,0);const muted=audio.ctx.started;
 audio.effect('spring');audio.update(mix);assert.equal(audio.ctx.started,muted);
 audio.setEnabled(true);audio.setActive(false);assert.equal(audio.master.gain.value,0);
 const unsupported=new GameAudio({AudioContextClass:null});assert.equal(unsupported.available,false);assert.equal(unsupported.unlock(),false);
 const disabled=new GameAudio({AudioContextClass:AudioMock,enabled:false});assert.equal(disabled.unlock(),false);assert.equal(disabled.ctx,null);
});

test('main page exposes sound mute and accessible volume control, served audio module imports correctly',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('./public/index.html',import.meta.url),'utf8');
 const game=await readFile(new URL('./public/game.js',import.meta.url),'utf8');
 assert.match(html,/id="soundToggle"[^>]*aria-pressed=/);
 assert.match(html,/label for="soundVolume"/);assert.match(html,/id="soundVolume" type="range"/);
 assert.match(game,/document.addEventListener\('pointerdown',unlockSound/);
 assert.match(game,/document.addEventListener\('visibilitychange',updateAudio/);
 assert.match(game,/sound\.effect\(a\.kind\)/);
});

test('all map sizes and generated seeds preserve rivers, lakes, snow and independent room geometry',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const worlds=MAP_SIZES.map(size=>createWorld(7,{size,mapSeed:987654}));
 for(const s of worlds){
  const g=geometry(s),w=flow(s),p=player();s.players.push(p);
  assert.equal(s.heights.length,s.size**2);
  assert.equal(g.publicRoad().length,s.size);
  assert.equal(g.coords(w.rivers[0].at(-1))[1],s.size-1);
  assert.ok(w.lakes.some(l=>l.cells.length>=9));
  assert.ok(s.heights.some(h=>h>=s.snowline));
  assert.deepEqual(s.heights,createWorld(99,{size:s.size,mapSeed:987654}).heights);
  assert.notDeepEqual(s.heights,createWorld(7,{size:s.size,mapSeed:987655}).heights);
  const a=g.idx(8,g.GATE_Z),b=g.idx(8,g.GATE_Z-4);
  act(s,p,{kind:'road',i:a,end:b});
  act(s,p,{kind:'build',i:g.idx(9,g.GATE_Z-4),type:'parking'});
  assert.ok(roadToParking(s,s.buildings[0]));
  const loop=routePath(s,'bike',g.idx(13,g.GATE_Z-10),g.idx(19,g.GATE_Z-10));
  assert.ok(loop&&bikeLoopValid(loop,s.size));
  act(s,p,{kind:'raise',i:g.idx(0,s.size-1),radius:2});
 }
 for(let k=0;k<15;k++)for(const s of worlds){advance(s);assert.equal(geometry(s).coords(flow(s).rivers[0].at(-1))[1],s.size-1);}
 assert.throws(()=>createWorld(1,{size:10000}),/velikost/);
 assert.throws(()=>createWorld(1,{mapSeed:-1}),/semínko/);
});
test('monuments require cumulative visits, have local owner-only demand bonuses, cap and can be demolished',async()=>{
 const {MONUMENTS,monumentBonus,geometry}=await import('./public/world.js');
 const s=createWorld(),p=player(),q=player('q');p.stats=createPlayerStats();q.stats=createPlayerStats();s.players.push(p,q);
 const g=geometry(s),sites=[g.idx(8,50),g.idx(9,50),g.idx(10,50),g.idx(11,50)];
 const r={id:101,type:'bike',owner:p.id,path:[g.idx(8,48),g.idx(9,48),g.idx(10,48)]};
 const far={...r,path:[g.idx(60,40),g.idx(61,40),g.idx(62,40)]};
 const base=demandWeight(s,r);
 p.cash=20000;
 for(const [k,type] of Object.keys(MONUMENTS).entries()){
  const m=MONUMENTS[type];
  p.stats.visits=m.unlock-1;
  assert.throws(()=>act(s,p,{kind:'build',i:sites[k],type}),/Odemkne/);
  const cash=p.cash;p.stats.visits=m.unlock;
  act(s,p,{kind:'build',i:sites[k],type});assert.equal(p.cash,cash-m.cost);
  assert.throws(()=>act(s,p,{kind:'build',i:g.idx(12,50),type}),/už máš/);
 }
 assert.equal(monumentBonus(s,r),.50);assert.equal(monumentBonus(s,far),0);assert.equal(monumentBonus(s,{...r,owner:q.id}),0);
 assert.ok(Math.abs(demandWeight(s,r)/base-1.5)<1e-8);
 act(s,p,{kind:'delete',i:sites[3]});assert.ok(Math.abs(monumentBonus(s,r)-.45)<1e-9);
 act(s,p,{kind:'build',i:sites[3],type:'mountainTower'});assert.equal(monumentBonus(s,r),.50);
});
test('room API creates exact preview seeds and different sizes independently',async()=>{
 const {geometry}=await import('./public/world.js');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const call=async(url,data)=>{const r=await fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,...await r.json()}};
  const small=await call('/api/create',{name:'Small',size:60,mapSeed:123});
  const large=await call('/api/create',{name:'Large',size:100,mapSeed:456});
  assert.equal(small.status,200);assert.equal(large.status,200);
  assert.deepEqual(small.state.heights,createWorld(1,{size:60,mapSeed:123}).heights);
  const joined=await call('/api/join',{code:large.code,name:'Join',size:60,mapSeed:789});
  assert.equal(joined.state.size,100);assert.equal(joined.state.mapSeed,456);assert.deepEqual(joined.state.heights,large.state.heights);
  const auth=p=>({code:p.code,you:p.you,token:p.token});
  const cell=geometry(100).idx(95,95);
  assert.equal((await call('/api/action',{...auth(small),kind:'build',i:cell,type:'office'})).status,400);
  assert.equal((await call('/api/action',{...auth(large),kind:'build',i:cell,type:'office'})).status,200);
  assert.equal((await call('/api/action',{...auth(large),kind:'build',i:cell+1,type:'lookout'})).status,400);
  assert.equal((await call('/api/create',{size:10000})).status,400);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('all new monument meshes and sized maps produce finite geometry and matching camera picks',async()=>{
 const {geometry,MONUMENTS}=await import('./public/world.js');
 const {Renderer}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 let buffers=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:()=>0,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(target,v)=>buffers.push(v)},{get(t,k){return t[k]??(()=>{})}});
 const render=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 for(const size of [60,100,84]){
  const s=createWorld(1,{size,mapSeed:123}),g=geometry(s),p=player();p.stats=createPlayerStats();p.stats.visits=300;p.cash=20000;s.players.push(p);
  for(const [k,type] of Object.keys(MONUMENTS).entries()){const site=s.heights.findIndex((h,i)=>g.coords(i)[1]>size*.7&&!canBuild(s,type,i,p.id));assert.ok(site>=0);act(s,p,{kind:'build',i:site,type});}
  render.setState(s);render.draw(1000);
  assert.ok(buffers.at(-2).every(Number.isFinite));assert.ok(buffers.at(-1).every(Number.isFinite));
  const x0=Math.round(size*.12),z0=Math.round(size*.83),i=g.idx(x0,z0),world=[x0-g.mid,s.heights[i],z0-g.mid],cam=render.camera(),d=world.map((v,k)=>v-cam.target[k]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const x=(dot(d,cam.right)/cam.sx+1)*700,y=(1-dot(d,cam.up)/cam.sy)*400;
  assert.equal(render.pick(x,y),i);
 }
});

test('procedural generation produces geographically distinct valleys with usable lakes and drainage across many seeds',async()=>{
 const {geometry,MAP_SIZES,DEFAULT_MAP_SIZE}=await import('./public/world.js');
 assert.deepEqual(MAP_SIZES,[60,84,100]);assert.equal(DEFAULT_MAP_SIZE,84);
 const seeds=[0,1,2,3,4,5,77,123,456,987654,0xdeadbeef,0xffffffff];
 for(const size of MAP_SIZES){
  const paths=new Set(),springs=new Set(),outlets=new Set(),lakeSizes=new Set(),snowSizes=new Set();
  for(const seed of seeds){
   const s=createWorld(1,{size,mapSeed:seed}),w=flow(s),g=geometry(s),river=w.rivers[0],lake=w.lakes.filter(l=>l.cells.length>=9);
   assert.ok(s.heights.every(Number.isFinite));
   assert.equal(g.coords(river.at(-1))[1],size-1);
   assert.ok(lake.some(l=>l.level<s.snowline));
   assert.ok(s.heights.filter(h=>h>=s.snowline).length>size);
   assert.ok(g.publicRoad().filter(i=>!w.wet.has(i)).length>size*.8);
   paths.add(river.join(','));springs.add(g.coords(s.springs[0])[0]);outlets.add(g.coords(river.at(-1))[0]);
   lakeSizes.add(lake.reduce((sum,l)=>sum+l.cells.length,0));snowSizes.add(s.heights.filter(h=>h>=s.snowline).length);
  }
  assert.equal(paths.size,seeds.length);
  assert.ok(springs.size>=6&&outlets.size>=6&&lakeSizes.size>=6&&snowSizes.size>=6);
  const a=createWorld(1,{size,mapSeed:1}),b=createWorld(1,{size,mapSeed:2});
  assert.ok(a.heights.filter((h,i)=>Math.abs(h-b.heights[i])>1).length>a.heights.length*.35);
  const classic=createWorld(1,{size});
  assert.notDeepEqual(a.heights,classic.heights);
 }
});

test('room setup has enlarged size options and separate audio control in the artwork column',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('./public/index.html',import.meta.url),'utf8');
 assert.match(html,/<option value="84" selected>/);
 assert.match(html,/<option value="100">/);
 assert.ok(html.indexOf('id="soundVolume"')<html.indexOf('class="menu-form"'));
 assert.match(html,/class="map-selects"/);
});

function expeditionSetup(seed=33){
 const s=createWorld(seed),p=player();p.cash=50000;s.players.push(p);
 act(s,p,{kind:'road',i:idx(10,GATE_Z),end:idx(10,55)});
 act(s,p,{kind:'build',i:idx(11,55),type:'parking'});
 act(s,p,{kind:'build',i:idx(12,55),type:'expedition'});
 act(s,p,{kind:'route',type:'expedition',i:idx(13,54),end:idx(19,43)});
 return {s,p,r:s.routes[0],base:s.buildings.find(b=>b.type==='expedition'),parking:s.buildings.find(b=>b.type==='parking')};
}
test('guided expeditions depart as one group per base, return to their start, charge once and review',async()=>{
 const {EXPEDITION_CAPACITY,EXPEDITION_COST,rentalPrice}=await import('./public/world.js');
 const {s,p,r,base,parking}=expeditionSetup();
 assert.equal(rentalPrice(s,'expedition',base.id),240);assert.equal(routeStats(s,r).active,true);
 assert.equal(routePath(s,'expedition',idx(13,54),idx(14,54)),null);
 const paid=new Set(),reviewed=new Set(),groups=new Set();let largest=0,waited=false;
 for(let k=0;k<1100;k++){
  advance(s);
  const hikers=s.tourists.filter(t=>t.type==='expedition'&&t.phase==='activity');
  assert.ok(new Set(hikers.map(t=>t.groupId)).size<=1);
  assert.ok(hikers.length<=EXPEDITION_CAPACITY);largest=Math.max(largest,hikers.length);
  assert.ok(parkingUsed(s,parking.id)<=PARK_CAPACITY);
  for(const t of s.tourists){
   if(t.phase==='expeditionWaiting'){waited=true;assert.equal(t.paid,false);assert.equal(touristSpeed(t),0);}
   if(t.phase==='activity'){
    assert.equal(t.path[0],r.path[0]);assert.equal(t.path.at(-1),r.path[0]);
    assert.deepEqual(t.path,[...r.path,...r.path.slice(0,-1).reverse()]);
    assert.equal(t.paid,true);assert.equal(t.reviewed,false);groups.add(t.groupId);
    assert.ok(hikers.every(h=>h.progress===t.progress));
   }
   if(t.paid)paid.add(t.id);
   if(t.reviewed){assert.ok(t.finishedActivity);assert.equal(t.phase,'carOut');reviewed.add(t.id);}
  }
 }
 assert.ok(waited&&largest>=2&&groups.size>=4);
 assert.equal(p.expeditionTrips,groups.size);assert.equal(p.expeditionPassengers,paid.size);
 assert.equal(p.expeditionRevenue,paid.size*240);assert.equal(p.stats.visits,paid.size);
 assert.equal(p.total,paid.size*240);assert.equal(p.stats.reviews,reviewed.size);
 assert.equal(reviewSummary(s,r).count,reviewed.size);
 assert.ok(EXPEDITION_COST>0);
});
test('expedition price is adjustable and lost access cancels an active booking without new charges',()=>{
 const {s,p,r,base}=expeditionSetup(33);
 const before=demandWeight(s,r);
 act(s,p,{kind:'price',i:base.i,buildingId:base.id,prices:{expedition:480}});
 assert.equal(rentalPrice(s,'expedition',base.id),480);assert.ok(demandWeight(s,r)<before);
 act(s,p,{kind:'price',i:base.i,buildingId:base.id,prices:{expedition:240}});
 for(let k=0;k<500&&!s.tourists.some(t=>t.phase==='activity');k++)advance(s);
 assert.ok(s.tourists.some(t=>t.phase==='activity'));const paid=p.total;
 act(s,p,{kind:'delete',i:base.i});advance(s);
 assert.equal(routeStats(s,r).active,false);assert.equal(s.tourists.length,0);assert.equal(p.total,paid);
});
test('expedition base, markers, waiting tourists and moving group draw finite 3D geometry',async()=>{
 const {Renderer}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 let buffers=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:()=>0,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(target,v)=>buffers.push(v)},{get(t,k){return t[k]??(()=>{})}});
 const render=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 const {s}=expeditionSetup();
 for(let k=0;k<500&&!s.tourists.some(t=>t.phase==='expeditionWaiting');k++)advance(s);
 assert.ok(s.tourists.some(t=>t.phase==='expeditionWaiting'));render.setState(s);render.draw(1000);
 assert.ok(buffers.at(-2).every(Number.isFinite));assert.ok(buffers.at(-1).every(Number.isFinite));
 for(let k=0;k<500&&!s.tourists.some(t=>t.phase==='activity');k++)advance(s);
 assert.ok(s.tourists.some(t=>t.phase==='activity'));for(let k=0;k<8;k++)advance(s);
 render.state=null;render.setState(s);render.draw(4000);
 assert.ok(buffers.at(-1).length>0&&buffers.at(-1).every(Number.isFinite));
});

function sportBikeSetup(){
 const s=createWorld(),p=player();s.players.push(p);
 const a=idx(14,33),b=idx(22,35);
 act(s,p,{kind:'build',i:a,type:'bike'});act(s,p,{kind:'road',i:idx(14,GATE_Z),end:idx(14,35)});
 act(s,p,{kind:'build',i:idx(15,35),type:'parking'});
 act(s,p,{kind:'route',i:a,end:b,type:'bike'});
 return {s,p,r:s.routes[0]};
}
test('sport events on bike, river, lake and ski routes expire, preserve capacities, collect fees and rank real finishes',async()=>{
 const {SPORT_EVENTS,EVENT_DURATION,sportEventType,sportEventForRoute,EVENT_COOLDOWN}=await import('./public/world.js');
 for(const setup of [sportBikeSetup,boatSetup,lakeSetup,skiSetup]){
  const {s,p,r}=setup(),spec=SPORT_EVENTS[sportEventType(r.type)],before=p.cash,normal=demandWeight(s,r);
  act(s,p,{kind:'sportEvent',routeId:r.id});
  const e=s.events[0];assert.equal(p.cash,before-spec.cost);assert.equal(e.endTick,EVENT_DURATION);
  assert.ok(Math.abs(demandWeight(s,r)/normal-spec.boost)<1e-8);
  assert.throws(()=>act(s,p,{kind:'sportEvent',routeId:r.id}),/probíhá/);
  const eventPaid=new Set(),finished=new Set(),allPaid=new Set(),allLift=new Set(),allShuttle=new Set();
  let bookingsAtEnd;
  for(let k=0;k<EVENT_DURATION+250;k++){
   advance(s);
   if(s.tick===EVENT_DURATION)bookingsAtEnd=e.booked;
   for(const t of s.tourists){
    if(t.paid)allPaid.add(t.id);if(t.liftPaid)allLift.add(t.id);if(t.shuttlePaid)allShuttle.add(t.id);
    if(t.eventId===e.id){if(t.eventPaid)eventPaid.add(t.id);if(t.eventCompleted)finished.add(t.id);}
   }
   for(const lot of s.buildings.filter(b=>b.type==='parking'))assert.ok(parkingUsed(s,lot.id)<=PARK_CAPACITY);
  }
  assert.ok(eventPaid.size>=2,r.type);assert.ok(finished.size>=2,r.type);assert.equal(e.booked,bookingsAtEnd);
  assert.equal(e.status,'finished');assert.equal(sportEventForRoute(s,r),undefined);
  assert.equal(e.paid,eventPaid.size);assert.equal(e.completed,finished.size);assert.equal(e.revenue,e.paid*spec.fee);
  assert.equal(p.sportEventParticipants,eventPaid.size);assert.equal(p.sportEventCompleted,finished.size);
  assert.equal(p.total,allPaid.size*ROUTES[r.type].price+allLift.size*LIFT_FEE+allShuttle.size*SHUTTLE_FEE+e.revenue);
  assert.ok(e.reviews>0);assert.equal(e.results.length,spec.race?Math.min(3,e.completed):0);
  assert.ok(e.results.every((q,i)=>q.seconds>0&&(!i||q.seconds>=e.results[i-1].seconds)));
  assert.ok(s.tick>=e.finishedTick+EVENT_COOLDOWN);
  console.log(r.type,'event',e.booked,e.completed,'net entry fees',e.revenue-e.cost);
 }
});
test('sport event permission, infrastructure, duplicate and cooldown are enforced server-side',async()=>{
 const {EVENT_COOLDOWN,EVENT_DURATION}=await import('./public/world.js');
 const {s,p,r}=sportBikeSetup();const q=player('q');s.players.push(q);
 assert.throws(()=>act(s,q,{kind:'sportEvent',routeId:r.id}),/majitel/);
 assert.throws(()=>act(s,p,{kind:'sportEvent',routeId:123456}),/majitel/);
 const cash=p.cash;p.cash=0;assert.throws(()=>act(s,p,{kind:'sportEvent',routeId:r.id}),/Nedostatek/);p.cash=cash;
 act(s,p,{kind:'sportEvent',routeId:r.id});const e=s.events[0];
 s.tick=EVENT_DURATION-1;advance(s);assert.equal(e.status,'finished');
 assert.throws(()=>act(s,p,{kind:'sportEvent',routeId:r.id}),/herním dni/);
 s.tick=e.finishedTick+EVENT_COOLDOWN;act(s,p,{kind:'sportEvent',routeId:r.id});
 const e2=s.events.at(-1),lot=s.buildings.find(b=>b.type==='parking');act(s,p,{kind:'delete',i:lot.i});
 assert.equal(e2.status,'cancelled');assert.equal(e2.finishedTick,s.tick);
 const disconnected=boatSetup(false);assert.throws(()=>act(disconnected.s,disconnected.p,{kind:'sportEvent',routeId:disconnected.r.id}),/zprovozni/);
 const expedition=expeditionSetup();assert.throws(()=>act(expedition.s,expedition.p,{kind:'sportEvent',routeId:expedition.r.id}),/nelze pořádat/);
});
test('all sporting event markers and participants render finite meshes',async()=>{
 const {Renderer}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 let buffers=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:()=>0,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(target,v)=>buffers.push(v)},{get(t,k){return t[k]??(()=>{})}});
 const render=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 for(const setup of [sportBikeSetup,boatSetup,lakeSetup,skiSetup]){
  const {s,p,r}=setup();act(s,p,{kind:'sportEvent',routeId:r.id});
  for(let i=0;i<256&&!s.tourists.some(t=>t.phase==='activity'&&t.eventPaid);i++)advance(s);
  assert.ok(s.tourists.some(t=>t.phase==='activity'&&t.eventPaid),r.type);
  render.state=null;render.setState(s);render.draw(1000);
  assert.ok(buffers.at(-2).every(Number.isFinite));assert.ok(buffers.at(-1).length>0&&buffers.at(-1).every(Number.isFinite));
 }
});

test('classic southern lowlands gently undulate while the highway and river outlet remain usable at every size',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),w=flow(s),road=g.publicRoad();
  const dry=road.filter(i=>!w.wet.has(i)).map(i=>s.heights[i]);
  assert.ok(dry.length>=size*.70);
  assert.ok(new Set(dry.map(h=>h.toFixed(2))).size>15);
  assert.ok(Math.max(...dry)-Math.min(...dry)>.25);
  assert.ok(road.slice(1).every((i,k)=>Math.abs(s.heights[i]-s.heights[road[k]])<.75));
  assert.equal(g.coords(w.rivers[0].at(-1))[1],size-1);
  assert.ok(w.lakes.some(l=>l.cells.length>9));
  const p=player();s.players.push(p);
  const x=size-3,z=g.GATE_Z-1;act(s,p,{kind:'build',i:g.idx(x,z),type:'parking'});
  assert.ok(roadToParking(s,s.buildings[0]));
 }
});

test('server keeps exactly five newest ended sporting events per player, retains active events and independent cooldown',async()=>{
 const {EVENT_DURATION,EVENT_COOLDOWN,EVENT_HISTORY_LIMIT,updateSportEvents,recentSportEvents,eventBuildReason}=await import('./public/world.js');
 const {s,p,r}=sportBikeSetup();p.cash=100000;
 const q=player('q');s.players.push(q);
 // Seven distinct route ids, sharing the same valid fixture geometry.
 const routes=[r,...Array.from({length:6},()=>({...r,id:s.nextId++}))];
 s.routes=routes;s.version++;
 for(const route of routes)act(s,p,{kind:'sportEvent',routeId:route.id});
 const firstId=s.events[0].id,firstRoute=routes[0];
 s.tick=5;const runningRoute={...r,id:s.nextId++};s.routes.push(runningRoute);s.version++;
 act(s,p,{kind:'sportEvent',routeId:runningRoute.id});const runningId=s.events.at(-1).id;
 // Out-of-order completion: completion time, not insertion order, determines history.
 s.events.push(...[9,15,12,16,14,13].map((finishedTick,k)=>({id:900+k,owner:q.id,route:800+k,status:k===1?'cancelled':'finished',finishedTick,endTick:finishedTick})));
 const total=p.sportEvents,cost=p.sportEventCost;
 s.tick=EVENT_DURATION;updateSportEvents(s);
 assert.equal(recentSportEvents(s,p.id).length,EVENT_HISTORY_LIMIT);
 assert.deepEqual(recentSportEvents(s,q.id).map(e=>e.finishedTick),[16,15,14,13,12]);
 assert.equal(s.events.filter(e=>e.owner===p.id&&e.status==='finished').length,5);
 assert.equal(s.events.filter(e=>e.owner===q.id).length,5);
 assert.ok(s.events.some(e=>e.id===runningId&&e.status==='active'));
 assert.ok(!s.events.some(e=>e.id===firstId));
 assert.match(eventBuildReason(s,firstRoute,p.id),/herním dni/);
 assert.equal(p.sportEvents,total);assert.equal(p.sportEventCost,cost);
 s.tick=EVENT_DURATION+EVENT_COOLDOWN;updateSportEvents(s);
 assert.equal(eventBuildReason(s,firstRoute,p.id),'');
 assert.equal(recentSportEvents(s,p.id).length,5);
 assert.equal(s.eventCooldowns[firstRoute.id],undefined);
});

test('classic lake starts farther south, giving a longer river before entering the main lake',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const previous={60:36,66:41,84:52,100:61};
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),w=flow(s);
  const lake=[...w.lakes].sort((a,b)=>b.cells.length-a.cells.length)[0];
  const cells=new Set(lake.cells),entry=w.rivers[0].findIndex(i=>cells.has(i));
  assert.ok(entry>=previous[size]+5);
  assert.ok(lake.cells.length>60);
  assert.ok(Math.min(...lake.cells.map(i=>g.coords(i)[1]))>(size-1)*.70);
  assert.ok(g.publicRoad().filter(i=>w.wet.has(i)).length>=size*.15);
  assert.equal(Math.max(...lake.cells.map(i=>g.coords(i)[1])),size-1);
 }
});

test('returning expedition customers depart individually at two-tick intervals without waiting penalties',()=>{
 const {s,p,parking}=expeditionSetup();
 const byGroup=new Map(),seen=new Set();let waiting=false,checked=false;
 for(let k=0;k<1100;k++){
  advance(s);
  for(const t of s.tourists){
   if(t.phase==='expeditionDeparture'){
    waiting=true;assert.equal(touristSpeed(t),0);assert.ok(t.finishedActivity);
    assert.equal(t.reviewed,false);assert.equal(t.progress,0);
    assert.ok(parkingUsed(s,parking.id)>0);
   }
   if(t.phase==='carOut'&&!seen.has(t.id)){
    seen.add(t.id);assert.equal(t.departureTick,s.tick);assert.equal(t.progress,0);assert.ok(t.reviewed);
    const prev=byGroup.get(t.groupId);
    if(prev!==undefined){assert.equal(s.tick-prev,2);checked=true;}
    byGroup.set(t.groupId,s.tick);
   }
  }
  assert.ok(parkingUsed(s,parking.id)<=PARK_CAPACITY);
 }
 assert.ok(waiting&&checked);assert.ok(Object.keys(s.expeditionDepartureTicks).length<=1);
 assert.equal(p.stats.reviews,seen.size);
});

test('FPS projection uses a real perspective with valid orthogonal camera axes and near clipping',async()=>{
 const {perspectiveCamera,projectPoint}=await import('./public/render.js');
 const close=perspectiveCamera([0,2,0],0,0,16/9);
 assert.equal(close.perspective,true);
 const a=projectPoint(close,[1,2,3]),b=projectPoint(close,[1,2,6]);
 assert.ok(Math.abs(a.x/b.x-2)<1e-8);assert.equal(a.y,0);
 assert.equal(projectPoint(close,[0,2,-1]),null);
 assert.equal(projectPoint(close,[0,2,.01]),null);
 for(const p of [close,perspectiveCamera([1,2,3],.7,.3,.6)]){
  for(const vec of [p.eye,p.right,p.up])assert.ok(Math.abs(Math.hypot(...vec)-1)<1e-9);
  assert.ok(Math.abs(p.eye.reduce((sum,v,i)=>sum+v*p.right[i],0))<1e-9);
 }
});

test('FPS follows real tourists through every attraction and uses vehicle poses for shuttle and lift',async()=>{
 const {touristEyePose,shuttlePose,liftProfile,heightAt}=await import('./public/render.js');
 const {roadNetwork}=await import('./public/world.js');
 const phases=new Set(),activities=new Set();let busCount=0,liftCount=0;
 for(const setup of [boatSetup,lakeSetup,sportBikeSetup,skiSetup,expeditionSetup]){
  const {s}=setup(),water=flow(s),roads=roadNetwork(s),lifts=new Map(s.lifts.map(l=>[l.id,liftProfile(s,l)]));
  for(let k=0;k<1100;k++){
   advance(s);
   for(const tourist of s.tourists){
    const pose=touristEyePose(s,water,roads,lifts,tourist,s);
    assert.ok(Object.values(pose).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(pose.dx,pose.dz)-1)<1e-6);
    phases.add(tourist.phase);
    if(tourist.phase==='activity')activities.add(tourist.type);
    if(tourist.phase==='shuttle'){
     const bus=s.shuttles.find(b=>b.passengers.includes(tourist.id)),{van}=shuttlePose(s,water,roads,bus);
     assert.equal(pose.x,van.x);assert.equal(pose.z,van.z);assert.ok(pose.y>van.y);busCount++;
    }
    if(tourist.phase==='liftRide'){
     assert.ok(pose.y>heightAt(s,pose.x,pose.z)+.6);liftCount++;
    }
   }
  }
 }
 assert.equal(activities.size,5);assert.ok(busCount>10&&liftCount>10);
 for(const phase of ['carIn','carOut','walkToRental','waiting','shuttle','liftRide','expeditionWaiting','expeditionDeparture','lakeReturn'])assert.ok(phases.has(phase),phase);
});

test('renderer switches to FPS and back without changing the saved tycoon camera or simulation',async()=>{
 const {Renderer}=await import('./public/render.js');
 const {s}=lakeSetup();for(let i=0;i<500&&!s.tourists.some(t=>t.phase==='activity');i++)advance(s);
 const visitor=s.tourists.find(t=>t.phase==='activity');assert.ok(visitor);
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=1400;globalThis.requestAnimationFrame=()=>{};
 const arrays=[],projection=[];
 const gl=new Proxy({getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(_,v)=>v,getAttribLocation:()=>1,createBuffer:()=>({}),bufferData:(_,v)=>arrays.push(v),uniform1f:(key,v)=>{if(key==='perspective')projection.push(v);}},{get(t,k){return t[k]??(()=>{})}});
 const render=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800});
 render.setState(s);render.zoom=1.6;render.yaw=.75;const original=render.camera(),snapshot=JSON.stringify(s);
 assert.ok(render.followTourist(visitor.id));render.draw(performance.now()+16);
 assert.equal(projection.at(-1),1);assert.ok(render.camera().perspective);assert.ok(arrays.at(-1).every(Number.isFinite));
 assert.equal(render.pick(700,400),null);
 const before=render.camera();render.look(100,-30);render.draw(performance.now()+32);assert.notDeepEqual(render.camera().eye,before.eye);
 assert.equal(JSON.stringify(s),snapshot);
 render.stopFollowing();render.draw(performance.now()+48);assert.equal(projection.at(-1),0);assert.deepEqual(render.camera(),original);
 assert.equal(render.followTourist(-999),false);
});

test('classic valley is deeper upstream of the lake, southern hills and snowy slopes extend downhill at every map size',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const priorSnow={60:775,66:934,84:1518,100:2145};
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),water=flow(s),scale=(size-1)/65;
  const cell=(x,z)=>g.idx(Math.round(x*scale),Math.round(z*scale));
  const snow=s.heights.map((h,i)=>h>=s.snowline?i:-1).filter(i=>i>=0);
  assert.ok(snow.length>=priorSnow[size]*1.18,'more usable snowy terrain');
  assert.ok(Math.max(...snow.map(i=>g.coords(i)[1]))>(size-1)*.55,'snow reaches farther south');
  assert.ok(s.heights[cell(28,36)]<3.0,'deeper upstream valley');
  assert.ok(s.heights[cell(50,53)]>2.0,'rounded southern foothills');
  assert.equal(g.coords(water.rivers[0].at(-1))[1],size-1);
  // A real downhill route on the new snow extension, with a working cable
  // car, ski rental and accessible parking. Large maps use a shorter lift.
  const p=player();p.cash=30000;s.players.push(p);
  const a=cell(45,size===100?21:18),b=cell(44,36),rental=size===100?g.idx(64,55):size===84?g.idx(53,46):cell(42,37),parking=size===100?g.idx(63,55):size===84?g.idx(52,46):cell(41,38),roadEnd=size===100?g.idx(62,55):size===84?g.idx(51,46):cell(40,38);
  act(s,p,{kind:'build',i:rental,type:'ski'});
  act(s,p,{kind:'road',i:g.idx(g.coords(roadEnd)[0],g.GATE_Z),end:roadEnd});
  act(s,p,{kind:'build',i:parking,type:'parking'});
  act(s,p,{kind:'route',i:a,end:b,type:'ski'});
  act(s,p,{kind:'lift',i:b,end:a});
  assert.ok(s.routes[0].path.length>=18);
  assert.equal(routeStats(s,s.routes[0]).active,true);
 }
});

test('mobile header hides the game title while retaining logo, stats and room menu',async()=>{
 const fs=await import('node:fs/promises');
 const html=await fs.readFile(new URL('./public/index.html',import.meta.url),'utf8'),css=await fs.readFile(new URL('./public/style.css',import.meta.url),'utf8');
 assert.match(html,/<header class="topbar">.*class="brand-mark".*class="brand-text".*POHODA.*TYCOON.*id="cash".*id="visitors".*id="copyRoom".*id="leave"/);
 assert.match(css,/@media\(max-width:640px\),\(max-width:900px\) and \(pointer:coarse\)\{[\s\S]*?\.topbar \.brand-text\{display:none\}/);
});

test('classic open lake reaches the southern edge, has navigable water and a connected elevated highway bridge at each size',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const {deckY}=await import('./public/render.js');
 const previousEastSnow={60:35,66:38,84:49,100:58};
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),w=flow(s),lake=[...w.lakes].sort((a,b)=>b.cells.length-a.cells.length)[0];
  const rows=lake.cells.map(i=>g.coords(i)[1]),edge=lake.cells.filter(i=>g.coords(i)[1]===size-1);
  assert.ok(edge.length>=size*.15);assert.ok(rows.reduce((a,b)=>a+b)/rows.length>(size-1)*.85);
  const road=g.publicRoad(),wetRoad=road.filter(i=>w.wet.has(i));
  assert.ok(wetRoad.length>=size*.15&&wetRoad.length<=size*.30);
  assert.equal(road.indexOf(wetRoad.at(-1))-road.indexOf(wetRoad[0])+1,wetRoad.length);
  assert.ok(wetRoad.every(i=>deckY(s,w,i)>=w.surface.get(i)+.45));
  assert.ok(road.slice(1).every((i,k)=>Math.abs(deckY(s,w,i)-deckY(s,w,road[k]))<.75));
  const graph=(await import('./public/world.js')).roadNetwork(s);
  assert.ok(road.slice(1).every((i,k)=>graph.get(i).has(road[k])));
  const rightSnow=s.heights.map((h,i)=>h>=s.snowline&&g.coords(i)[0]>size*.57?g.coords(i)[1]:-1);
  assert.ok(Math.max(...rightSnow)<previousEastSnow[size]);
  // The boundary remains open after a local terrain edit, rather than
  // turning the large lake into an isolated decorative water patch.
  const p=player();s.players.push(p);act(s,p,{kind:'raise',i:edge[0],radius:1});
  const edited=flow(s);assert.equal(g.coords(edited.rivers[0].at(-1))[1],size-1);
  assert.ok(edited.lakes.some(l=>l.cells.some(i=>g.coords(i)[1]===size-1)));
 }
});

test('events tab has a monochrome trophy following the navigation color',async()=>{
 const fs=await import('node:fs/promises');
 const html=await fs.readFile(new URL('./public/index.html',import.meta.url),'utf8');
 const tab=html.match(/<button[^>]*data-tab="events"[^>]*>(.*?)<\/button>/s)?.[1];
 assert.ok(tab);assert.match(tab,/<svg[^>]*stroke="currentColor"/);assert.match(tab,/<span>Akce<\/span>/);assert.doesNotMatch(tab,/🏆/);
});

test('classic lake is about a quarter smaller than v3.0 while remaining open to the southern edge',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const previousArea={60:190,66:228,84:376,100:546};
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),w=flow(s),lake=[...w.lakes].sort((a,b)=>b.cells.length-a.cells.length)[0];
  assert.ok(lake.cells.length<previousArea[size]*.82);
  assert.ok(lake.cells.length>previousArea[size]*.65);
  assert.ok(lake.cells.some(i=>g.coords(i)[1]===size-1));
  assert.equal(g.coords(w.rivers[0].at(-1))[1],size-1);
 }
});

test('raising and lowering terrain under a built road and public highway preserves connection and adapts vehicle heights',async()=>{
 const {roadNetwork}=await import('./public/world.js');
 const {deckY,touristEyePose,shuttlePose}=await import('./public/render.js');
 const {s,p,r}=sportBikeSetup();p.cash=30000;
 for(let k=0;k<200&&!s.tourists.some(t=>t.phase==='carIn');k++)advance(s);
 const t=s.tourists.find(t=>t.phase==='carIn');
 assert.ok(t);
 const road=[...t.plan.road],water=flow(s),built=new Set(s.roads[0].path);
 const candidates=[
  road.find((j,k)=>built.has(j)&&coords(j)[1]<GATE_Z-3&&coords(j)[1]>45&&!water.wet.has(j)&&k>0&&k<road.length-1),
  road.find((j,k)=>coords(j)[1]===GATE_Z&&!water.wet.has(j)&&k>0&&k<road.length-1)
 ];
 for(const i of candidates){
  assert.ok(Number.isInteger(i));
  const graph=roadNetwork(s),n=road.indexOf(i),oldGround=s.heights[i],oldDeck=deckY(s,flow(s),i),driver={...t,path:road,phase:'carIn',progress:n};
  const oldEye=touristEyePose(s,flow(s),graph,new Map(),driver,s);
  const oldBus=shuttlePose(s,flow(s),graph,{path:road,progress:n,phase:'returning'}).van;
  const before=s.version;
  act(s,p,{kind:'raise',i,radius:1});
  assert.equal(s.version,before+1);
  assert.ok(s.heights[i]>oldGround+.60);
  const w=flow(s),newDeck=deckY(s,w,i);
  assert.ok(newDeck>oldDeck+.60);
  assert.deepEqual(roadNetwork(s),graph);
  assert.equal(routeStats(s,r).active,true);
  const raisedEye=touristEyePose(s,w,graph,new Map(),driver,s);
  const raisedBus=shuttlePose(s,w,graph,{path:road,progress:n,phase:'returning'}).van;
  assert.ok(raisedEye.y>oldEye.y+.60);
  assert.ok(raisedBus.y>oldBus.y+.60);
  advance(s);
  assert.ok(s.tourists.includes(t),'an existing car still has a valid trip after a road height edit');
  act(s,p,{kind:'lower',i,radius:1});
  assert.equal(s.heights[i],oldGround);
  assert.equal(deckY(s,flow(s),i),oldDeck);
  assert.deepEqual(roadNetwork(s),graph);
  assert.equal(routeStats(s,r).active,true);
 }
 // Buildings remain protected even though the road itself is editable.
 const parking=s.buildings.find(b=>b.type==='parking'),h=s.heights[parking.i];
 act(s,p,{kind:'raise',i:parking.i,radius:1});
 assert.equal(s.heights[parking.i],h);
});

test('v3.2 classic lake shrinks modestly again and preserves open waterfront',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 const prev={60:148,66:176,84:288,100:411};
 for(const size of [...MAP_SIZES,N]){
  const s=createWorld(1,{size}),g=geometry(s),w=flow(s),lake=[...w.lakes].sort((a,b)=>b.cells.length-a.cells.length)[0];
  assert.ok(lake.cells.length<prev[size]*.95&&lake.cells.length>prev[size]*.84);
  assert.ok(lake.cells.some(i=>g.coords(i)[1]===size-1));
  assert.equal(g.coords(w.rivers[0].at(-1))[1],size-1);
 }
});

test('generated maps have interior and side headwaters, central summits, usable lakes and southern drainage across many seeds',async()=>{
 const {geometry,MAP_SIZES}=await import('./public/world.js');
 for(const size of MAP_SIZES){
  const g=geometry(size),cols=new Set(),rows=new Set();let central=0,northern=0,lateral=0,centralPeak=0;
  for(let seed=0;seed<200;seed++){
   const s=createWorld(1,{size,mapSeed:seed}),w=flow(s),r=w.rivers[0],source=g.coords(s.springs[0]),peak=g.coords(s.heights.indexOf(Math.max(...s.heights)));
   const [x,z]=source;
   rows.add(z);cols.add(x);
   if(z>size*.35)central++;
   if(z<size*.15)northern++;
   if(x<size*.28||x>size*.72)lateral++;
   if(peak[0]>size*.27&&peak[0]<size*.73&&peak[1]>size*.26&&peak[1]<size*.62)centralPeak++;
   assert.equal(r[0],s.springs[0]);
   assert.equal(g.coords(r.at(-1))[1],size-1);
   assert.ok(r.length>size*.28);
   assert.ok(w.lakes.some(l=>l.cells.length>=9&&l.level<s.snowline),'navigable lake: '+size+'/'+seed);
   assert.ok(w.wet.size<size*size*.14,'no runaway flood');
   assert.ok(s.heights.filter(h=>h>=s.snowline).length>size,'snowy slopes');
   assert.ok(g.publicRoad().filter(i=>!w.wet.has(i)).length>size*.8);
  }
  assert.ok(rows.size>size*.25&&cols.size>size*.35);
  assert.ok(central>20&&northern>20&&lateral>20&&centralPeak>20);
 }
});

test('double paddle alternates submerged blades continuously, moves both grips, and leaves carried kayaks unchanged',async()=>{
 const {paddlePose,kayak}=await import('./public/render.js');
 const a=paddlePose(362.5),b=paddlePose(1087.5);
 assert.ok(a.strokes[0].tip[1]<-.04&&a.strokes[1].tip[1]>.40);
 assert.ok(b.strokes[1].tip[1]<-.04&&b.strokes[0].tip[1]>.40);
 assert.ok(Math.abs(Math.hypot(...a.axis)-1)<1e-10);
 assert.notDeepEqual(a.strokes[0].grip,b.strokes[0].grip);
 for(let t=0;t<1450;t+=20){
  const p=paddlePose(t),q=paddlePose(t+1);
  assert.ok(p.strokes.flatMap(x=>[...x.grip,...x.tip]).every(Number.isFinite));
  assert.ok(Math.hypot(...p.strokes[0].tip.map((v,k)=>v-q.strokes[0].tip[k]))<.01);
 }
 const mesh=(carried,t)=>{
  const v=[],m={tri(...args){v.push(...args.slice(0,3).flat());},quad(...args){v.push(...args.slice(0,4).flat());},box(...args){v.push(...args.slice(0,6));},cone(...args){v.push(...args.slice(0,5));}};
  kayak(m,1,1,1,.6,.8,[.4,.7,.8],carried,t);
  assert.ok(v.every(Number.isFinite));return v;
 };
 assert.notDeepEqual(mesh(false,362.5),mesh(false,1087.5));
 assert.notDeepEqual(mesh(true,362.5),mesh(true,1087.5),'FPS paddle moves too');
 assert.ok(mesh(true,null).length<mesh(false,362.5).length,'carried boat has no paddler');
 assert.deepEqual(mesh(true,null),mesh(true,null));
});

test('v3.3 scenery has independent water, deterministic meshes, slope-sensitive colors and a bounded shadow-caster range',async()=>{
 const {scene,terrainPalette,sunBasis}=await import('./public/render.js');
 const s=createWorld(1,{size:60}),snapshot=JSON.stringify(s),a=scene(s),b=scene(s);
 for(const mesh of [a,a.water,a.routeOverlay]){
  assert.equal(mesh.v.length%18,0);assert.ok(mesh.v.every(Number.isFinite));
 }
 assert.ok(a.water.v.length>1000&&a.shadowStart>0&&a.shadowStart<a.v.length/6);
 assert.deepEqual(a.v,b.v);assert.deepEqual(a.water.v,b.water.v);assert.equal(JSON.stringify(s),snapshot);
 assert.notDeepEqual(terrainPalette(6,0,0,.1),terrainPalette(6,0,0,2.1));
 assert.notDeepEqual(terrainPalette(11,0,0,.1),terrainPalette(11,0,0,2.1));
 const basis=sunBasis(100),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 assert.ok(Math.abs(dot(basis.eye,basis.right))<1e-8);
 assert.ok(Math.abs(dot(basis.eye,basis.up))<1e-8);
 assert.ok(Math.abs(Math.hypot(...basis.eye)-1)<1e-8);
});

test('static shadows bake once per scene version, receive a medium-size texture and use a separate water pass',async()=>{
 const {Renderer}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:1,addEventListener(){}};globalThis.innerWidth=500;globalThis.requestAnimationFrame=()=>{};
 const draws=[],materials=[],sizes=[];
 const gl=new Proxy({
  FRAMEBUFFER_COMPLETE:0x8cd5,getShaderParameter:()=>true,getProgramParameter:()=>true,getShaderPrecisionFormat:()=>({precision:23}),getExtension:()=>({}),
  getUniformLocation:(_,v)=>v,getAttribLocation:(_,v)=>v==='p'?0:1,createBuffer:()=>({}),getParameter:()=>4096,checkFramebufferStatus:()=>0x8cd5,
  drawArrays:(_,start,count)=>draws.push({start,count}),uniform1f:(key,v)=>{if(key==='material')materials.push(v);},texImage2D:(...a)=>sizes.push(a[3])
 },{get(t,k){return t[k]??(()=>{})}});
 const r=new Renderer({getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:500,height:800}),clientWidth:500,clientHeight:800},{quality:'medium'});
 assert.ok(r.shadowReady);assert.ok(sizes.includes(1024));const s=createWorld(1,{size:60});
 r.setState(s);assert.equal(draws.length,1);assert.equal(draws[0].start,r.shadowStart);
 r.setState(structuredClone(s));assert.equal(draws.length,1);
 r.draw(1000);assert.deepEqual(materials.slice(-3),[0,1,2]);assert.ok(r.waterLen>0);
 const edited=structuredClone(s);edited.version++;edited.hydroRevision++;edited.heights[1030]+=.5;
 const n=draws.length;r.setState(edited);assert.equal(draws.length,n+1);
});

test('quality preference defaults to low on touch/phones, high on desktop, validates and persists only locally',async()=>{
 const {defaultQuality,readQuality,storeQuality,GRAPHICS_QUALITY,QUALITY_STORAGE_KEY}=await import('./public/graphics.js');
 assert.equal(defaultQuality(390,false),'low');assert.equal(defaultQuality(1280,true),'low');assert.equal(defaultQuality(1440,false),'high');
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.equal(readQuality(storage,'low'),'low');
 assert.equal(storeQuality(storage,'medium'),true);assert.equal(values.get(QUALITY_STORAGE_KEY),'medium');
 assert.equal(readQuality(storage,'high'),'medium');
 assert.equal(storeQuality(storage,'invalid'),false);assert.equal(readQuality(storage,'low'),'medium');
 values.set(QUALITY_STORAGE_KEY,'broken');assert.equal(readQuality(storage,'high'),'high');
 assert.equal(readQuality({getItem(){throw Error();}},'low'),'low');
 assert.equal(storeQuality({setItem(){throw Error();}},'high'),false);
 assert.equal(GRAPHICS_QUALITY.low.shadowSize,0);
 assert.ok(GRAPHICS_QUALITY.low.renderScale<GRAPHICS_QUALITY.medium.renderScale&&GRAPHICS_QUALITY.medium.renderScale<GRAPHICS_QUALITY.high.renderScale);
 const fs=await import('node:fs/promises'),html=await fs.readFile(new URL('./public/index.html',import.meta.url),'utf8'),js=await fs.readFile(new URL('./public/game.js',import.meta.url),'utf8');
 assert.match(html,/<label for="graphicsQuality">Kvalita grafiky<\/label><select id="graphicsQuality">/);
 assert.match(html,/<option value="low">Nízká<\/option><option value="medium">Střední<\/option><option value="high" selected>Vysoká<\/option>/);
 assert.ok(html.indexOf('id="graphicsQuality"')<html.indexOf('class="menu-form"'));
 assert.match(js,/renderer\.setQuality\(next\);graphicQuality=next/);assert.match(js,/storeQuality\(window\.localStorage,graphicQuality\)/);
});

test('quality presets reduce real geometry without changing terrain, navigation or water surface',async()=>{
 const {scene}=await import('./public/render.js');
 for(const size of [60,84,100]){
  const s=createWorld(1,{size}),snapshot=JSON.stringify(s),low=scene(s,'low'),medium=scene(s,'medium'),high=scene(s,'high');
  const count=m=>m.v.length+m.water.v.length;
  assert.ok(count(low)<count(high)*.55&&count(low)<count(medium)&&count(medium)<count(high),'actual geometry reduces at '+size);
  assert.equal(low.shadowStart,high.shadowStart);
  assert.deepEqual(low.v.slice(0,low.shadowStart*6),high.v.slice(0,high.shadowStart*6));
  for(const m of [low,medium,high])assert.ok(m.v.every(Number.isFinite)&&m.water.v.every(Number.isFinite)&&m.water.v.length>0);
  assert.equal(JSON.stringify(s),snapshot);
 }
});

test('switching quality in an active room recreates graphics resources, preserves camera, tourist and animation timeline',async()=>{
 const {Renderer}=await import('./public/render.js');
 globalThis.window={devicePixelRatio:2,addEventListener(){}};globalThis.innerWidth=1440;globalThis.requestAnimationFrame=()=>{};
 const sizes=[],deleted=[],uniforms={},draws=[];
 const gl=new Proxy({
  FRAMEBUFFER_COMPLETE:0x8cd5,getShaderParameter:()=>true,getProgramParameter:()=>true,getShaderPrecisionFormat:()=>({precision:23}),getExtension:()=>({}),
  getUniformLocation:(_,v)=>v,getAttribLocation:(_,v)=>v==='p'?0:1,createBuffer:()=>({}),createTexture:()=>({}),createFramebuffer:()=>({}),createRenderbuffer:()=>({}),createProgram:()=>({}),getParameter:()=>4096,checkFramebufferStatus:()=>0x8cd5,
  texImage2D:(...a)=>sizes.push(a[3]),deleteTexture:t=>deleted.push(['texture',t]),deleteFramebuffer:t=>deleted.push(['fbo',t]),deleteRenderbuffer:t=>deleted.push(['depth',t]),deleteProgram:t=>deleted.push(['program',t]),drawArrays:(_,start,count)=>draws.push({start,count}),uniform1f:(key,v)=>uniforms[key]=v
 },{get(t,k){return t[k]??(()=>{})}});
 const canvas={getContext:()=>gl,getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),clientWidth:1400,clientHeight:800};
 const r=new Renderer(canvas,{quality:'high'}),{s}=lakeSetup();
 for(let i=0;i<500&&!s.tourists.some(t=>t.phase==='activity');i++)advance(s);
 const visitor=s.tourists.find(t=>t.phase==='activity');assert.ok(visitor);
 r.setState(s);r.zoom=1.6;r.yaw=.75;r.target=[4,5,6];r.hover=10;r.start=13;r.preview=[13,14];
 assert.equal(r.canvas.width,2800);assert.ok(r.shadowReady&&sizes.includes(1536));const highLen=r.len;
 const snapshot=JSON.stringify(s),camera=r.camera(),motion=r.motion.frames,oldTexture=r.shadowTexture;
 assert.equal(r.setQuality('low'),true);assert.equal(r.quality,'low');assert.equal(r.shadowReady,false);assert.equal(r.canvas.width,1064);
 assert.ok(r.len<highLen*.55);assert.ok(deleted.some(([k,v])=>k==='texture'&&v===oldTexture));
 assert.equal(r.state,s);assert.equal(r.motion.frames,motion);assert.deepEqual(r.camera(),camera);assert.equal(r.hover,10);assert.equal(r.start,13);assert.deepEqual(r.preview,[13,14]);
 r.draw(1000);assert.equal(uniforms.qualityLevel,0);assert.equal(uniforms.shadowOn,0);
 assert.ok(r.followTourist(visitor.id));r.draw(1016);const fps=r.fpsView;
 assert.equal(r.setQuality('medium'),true);assert.equal(r.shadowReady,true);assert.ok(sizes.includes(1024));assert.equal(r.followId,visitor.id);assert.equal(r.fpsView,fps);
 r.draw(1032);assert.equal(uniforms.qualityLevel,1);assert.equal(uniforms.shadowOn,1);assert.equal(r.followId,visitor.id);
 assert.equal(r.setQuality('high'),true);assert.equal(r.len,highLen);assert.equal(r.canvas.width,2800);assert.equal(r.followId,visitor.id);
 r.draw(1048);assert.equal(uniforms.qualityLevel,2);assert.equal(uniforms.shadowOn,1);assert.equal(JSON.stringify(s),snapshot);
 assert.equal(r.setQuality('high'),false);assert.equal(r.setQuality('bad'),false);assert.equal(r.quality,'high');
 r.stopFollowing();assert.deepEqual(r.camera(),camera);
});
