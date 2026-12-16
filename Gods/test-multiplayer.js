'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {N,SIZE,unpack,pack,makeWorld}=require('./world'),C=require('./civilization'),D=require('./disasters');
const saveDir=fs.mkdtempSync(path.join(os.tmpdir(),'terraform-test-'));
const flat=makeWorld(1820);flat.h.fill(2);flat.w.fill(0);
fs.writeFileSync(path.join(saveDir,'TEST.json'),JSON.stringify({version:5,n:N,seed:flat.seed,h:pack(flat.h),w:pack(flat.w),buildings:[],nextId:1,dayTime:.45,simTime:0,disasters:D.save(flat)}));
const port=32330+Math.floor(Math.random()*1000),base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,PORT:String(port),SAVE_DIR:saveDir},stdio:['ignore','pipe','inherit']});
const aborts=[];
async function player(room,name,token){
 const c=new AbortController();aborts.push(c);
 const res=await fetch(base+'/events?room='+room+'&name='+name+(token?'&token='+token:''),{signal:c.signal});assert.equal(res.status,200);
 const reader=res.body.getReader(),dec=new TextDecoder();
 const p={reader,id:null,state:null};
 (async()=>{let buf='';try{while(true){const {done,value}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});let j;while((j=buf.indexOf('\n\n'))>=0){const msg=buf.slice(0,j);buf=buf.slice(j+2);const event=msg.match(/^event: (.*)/m)?.[1];const raw=msg.match(/^data: (.*)/m)?.[1];if(!raw)continue;const data=JSON.parse(raw);if(event==='hello'){p.id=data.id;p.kingdomId=data.kingdomId;p.token=data.token;p.auth=data.auth;}if(event==='state')p.state=data;}}}catch(e){if(!c.signal.aborted)throw e;}})();
 await until(()=>p.id&&p.state);return p;
}
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,60));}throw Error('Timed out waiting for shared state')}
async function action(p,room,a,status=200){const r=await fetch(base+'/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:p.id,auth:p.auth,room,...a})});assert.equal(r.status,status);return r.json();}
(async()=>{
 try{
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',c=>reject(Error('server exit '+c)));});
 const a=await player('TEST','Alpha'),b=await player('TEST','Beta'),other=await player('OTHER','Gamma');
 await until(()=>a.state.players.length===2&&b.state.players.length===2);
 assert.equal(a.state.n,N);assert.equal(other.state.players.length,1);
 assert.notEqual(a.state.seed,other.state.seed);
 await action(a,'TEST',{type:'flow',enabled:false},409);assert.ok(a.state.flow&&b.state.flow&&other.state.flow);
 const baseTerrain=a.state.h,otherTerrain=other.state.h;
 const {buildingId}=await action(a,'TEST',{type:'build',building:'settlement',x:30,z:25});
 const {buildingId:bid}=await action(b,'TEST',{type:'build',building:'settlement',x:46,z:25});
 const building=(p,id)=>p.state.civil.buildings.find(v=>v.id===id);
 await until(()=>building(a,bid)&&building(b,buildingId));
 assert.notEqual(a.kingdomId,b.kingdomId);assert.equal(building(a,buildingId).owner,a.kingdomId);assert.equal(building(b,bid).owner,b.kingdomId);
 assert.equal(other.state.civil.buildings.length,0);
 await action(b,'TEST',{type:'rename',buildingId,name:'Co-op'},409);
 await action(b,'TEST',{id:a.id,type:'rename',buildingId,name:'Imposter'},403);assert.ok(!JSON.stringify(b.state).includes(a.auth));
 await action(a,'TEST',{type:'rename',buildingId,name:'Co-op'});
 await until(()=>building(b,buildingId).name==='Co-op'&&a.state.civil.stats.population===16);
 await new Promise(r=>setTimeout(r,200));
 await action(b,'TEST',{type:'demolish',buildingId},409);
 await action(a,'TEST',{type:'build',building:'wind',x:36,z:30});
 await until(()=>a.state.strategy.kingdoms.find(k=>k.id===a.kingdomId).resources.energy.production>0);
 assert.equal(a.state.strategy.kingdoms.find(k=>k.id===b.kingdomId).resources.energy.production,0);
 const oldFood=building(a,buildingId).stock.food,oldWater=building(b,bid).stock.water;
 await action(a,'TEST',{type:'tradeOffer',source:buildingId,target:bid,give:'water',amount:4,want:'food',request:3});
 await until(()=>a.state.strategy.trades.length===1&&b.state.strategy.trades.length===1);
 const tradeId=a.state.strategy.trades[0].id;
 await action(b,'TEST',{type:'tradeReply',tradeId,decision:'accept'});
 await until(()=>a.state.strategy.trades.length===0&&b.state.strategy.trades.length===0);
 assert.ok(building(a,buildingId).stock.food>oldFood+1);assert.ok(building(b,bid).stock.water>oldWater+2);
 await new Promise(r=>setTimeout(r,160));
 await action(b,'TEST',{type:'tradeReply',tradeId,decision:'accept'},409);
 const recon=await player('TEST','Alpha',a.token);assert.equal(recon.kingdomId,a.kingdomId);
 assert.equal(recon.state.strategy.kingdoms.length,2);
 await action(a,'TEST',{type:'brush',tool:'raise',x:48,z:48,radius:5,power:2});
 await until(()=>a.state.h!==baseTerrain&&b.state.h===a.state.h);
 await new Promise(r=>setTimeout(r,60));
 const volume=b.state.volume;
 await action(a,'TEST',{type:'brush',tool:'water',x:48,z:48,radius:5,power:2});
 await until(()=>b.state.volume>volume&&a.state.w===b.state.w);
 assert.equal(other.state.h,otherTerrain);
 await action(b,'TEST',{type:'rain',enabled:true},409);assert.ok(!a.state.rain&&!b.state.rain);
 await action(a,'TEST',{type:'disasters',enabled:false});await until(()=>a.state.weather.enabled===false&&b.state.weather.enabled===false);assert.equal(other.state.weather.enabled,true);
 await action(b,'TEST',{type:'ping',x:16,z:37});await until(()=>a.state.pings.length===1&&b.state.pings.length===1);
 assert.equal(a.state.pings[0].name,'Beta');assert.equal(other.state.pings.length,0);
 await action(b,'TEST',{type:'reset'},409);const oldSeed=a.state.seed;await action(a,'TEST',{type:'reset'});
 await until(()=>a.state.seed!==oldSeed&&b.state.seed===a.state.seed&&a.state.civil.buildings.length===0);
 // Build and demolish a structure; preserve a second settlement for autosave test.
 assert.ok(a.state.flow&&b.state.flow);assert.equal(a.state.weather.enabled,false);
 const next={h:unpack(a.state.h),w:unpack(a.state.w),buildings:[]};let found=null;
 for(let z=8;z<SIZE-8&&!found;z+=2)for(let x=8;x<SIZE-8&&!found;x+=2)if(C.validBuild(next,'settlement',x,z).ok)found={x,z};
 assert.ok(found);
 const added=await action(a,'TEST',{type:'build',building:'settlement',...found});
 await until(()=>a.state.civil.buildings.length===1&&b.state.civil.buildings.length===1);
 await new Promise(r=>setTimeout(r,200));await action(a,'TEST',{type:'demolish',buildingId:added.buildingId});
 await until(()=>a.state.civil.buildings.length===0&&b.state.civil.buildings.length===0);
 await new Promise(r=>setTimeout(r,200));
 const retained=await action(a,'TEST',{type:'build',building:'settlement',...found});
 await action(a,'TEST',{type:'rename',buildingId:retained.buildingId,name:'Saved'});
 await until(()=>b.state.civil.buildings[0]?.name==='Saved');
 // Seed a separate room with a volcano about to erupt. Both clients
 // must see the same server event and lava, without affecting TEST.
 const fixture=makeWorld(883);fixture.h.fill(2);fixture.w.fill(0);D.start(fixture,'volcano',{x:48,z:48});fixture.simTime=11.4;
 fs.writeFileSync(path.join(saveDir,'HAZARD.json'),JSON.stringify({version:4,n:N,seed:fixture.seed,h:pack(fixture.h),w:pack(fixture.w),buildings:[],nextId:1,dayTime:.45,simTime:fixture.simTime,disasters:D.save(fixture)}));
 const c=await player('HAZARD','Delta'),d=await player('HAZARD','Epsilon');
 await until(()=>c.state.weather.event?.phase==='active'&&d.state.weather.event?.phase==='active'&&c.state.weather.cells.some(p=>p[1]>0)&&d.state.weather.cells.some(p=>p[1]>0));
 assert.equal(c.state.weather.event.id,d.state.weather.event.id);assert.equal(c.state.weather.event.x,d.state.weather.event.x);assert.equal(a.state.weather.event,null);
 await action(d,'HAZARD',{type:'disasters',enabled:false});await until(()=>c.state.weather.event===null&&d.state.weather.enabled===false);assert.ok(c.state.weather.cells.some(p=>p[1]>0));await action(c,'HAZARD',{type:'disasters',enabled:true});await until(()=>c.state.weather.enabled&&d.state.weather.enabled);assert.equal(c.state.weather.event,null);
 for(const c of aborts)c.abort();
 await until(()=>{try{return JSON.parse(fs.readFileSync(path.join(saveDir,'TEST.json'),'utf8')).buildings[0]?.name==='Saved'}catch{return false}});
 const saved=JSON.parse(fs.readFileSync(path.join(saveDir,'TEST.json'),'utf8'));assert.equal(saved.n,N);assert.equal(saved.buildings[0].id,retained.buildingId);assert.ok(saved.h&&saved.w);assert.equal(saved.disasters.enabled,false);assert.equal(saved.flow,true);assert.equal(saved.version,6);assert.equal(saved.buildings[0].owner,a.kingdomId);assert.equal(saved.kingdoms.kingdoms.length,2);assert.ok(!JSON.stringify(saved).includes(a.token));await until(()=>{try{return JSON.parse(fs.readFileSync(path.join(saveDir,'HAZARD.json'),'utf8')).disasters.cells.some(p=>p[1]>0)}catch{return false}});
 console.log('PASS: independent rooms, shared terrain/water, persistent identities, distinct owners and networks, authorization, atomic barter, construction, settlement population, rename, always-on flow, shared hazard setting, cooperation pings, demolition, reset, shared disasters and persistent autosave.');
 } finally {for(const c of aborts)c.abort();child.kill();await new Promise(r=>child.once('exit',r));fs.rmSync(saveDir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
