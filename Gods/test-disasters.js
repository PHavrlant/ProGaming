'use strict';
const assert=require('node:assert/strict'),W=require('./world'),C=require('./civilization'),D=require('./disasters');
const flat=(height=2)=>{const w=W.makeWorld(123);w.h.fill(height);w.w.fill(0);w.springs=[];D.init(w);return w;};
function advance(w,n){for(let i=0;i<n;i++){C.beforeCivil(w);D.tick(w);W.step(w);C.afterWater(w);}}
const rain=flat(),spot=W.idx(48,48);
assert.ok(rain.disasters.next>=300&&rain.disasters.next<=480);D.start(rain,'rain');
advance(rain,80);assert.equal(D.snapshot(rain).event.phase,'warning');assert.equal(rain.w[spot],0);
advance(rain,80);assert.ok(rain.weatherRain&&rain.w[spot]>.02);assert.equal(D.snapshot(rain).event.phase,'active');
advance(rain,450);assert.equal(rain.weatherRain,false);assert.equal(D.snapshot(rain).event.phase,'recovery');
advance(rain,100);assert.equal(D.snapshot(rain).event,null);assert.ok(rain.disasters.next>=rain.simTime+360);
const volcano=flat(),v=C.build(volcano,'settlement',52,48).building;D.start(volcano,'volcano',{x:48,z:48});
advance(volcano,200);assert.equal(volcano.h[spot],2);assert.equal(volcano.lava[spot],0);
advance(volcano,150);assert.ok(volcano.h[spot]>2.5&&volcano.lava[spot]>.03);assert.ok(volcano.scorch[spot]>0);
assert.ok(!C.validBuild(volcano,'hydro',48,48).ok);
advance(volcano,400);assert.ok(v.health<90&&v.population<8);
const saved=D.save(volcano),copy=flat();copy.h.set(volcano.h);copy.w.set(volcano.w);copy.simTime=volcano.simTime;D.restore(copy,saved);
assert.deepEqual(D.save(copy),saved);assert.equal(D.snapshot(copy).event.type,'volcano');
const hot=copy.lava.reduce((a,b)=>a+b,0);advance(copy,800);assert.ok(copy.lava.reduce((a,b)=>a+b,0)<hot);assert.ok(copy.h[spot]>2);assert.ok(copy.scorch[spot]);
const paths=[flat(.7),flat(.7)];
for(let z=8;z<=10;z++)for(let x=0;x<W.N;x++)paths[1].h[W.idx(x,z)]=5;
for(const w of paths)D.start(w,'tsunami',{side:0,height:3.3});
let maxima=[0,0];for(let i=0;i<650;i++)paths.forEach((w,k)=>{advance(w,1);maxima[k]=Math.max(maxima[k],w.w[W.idx(48,22)]);});
assert.ok(maxima[0]>1&&maxima[1]<.05,'open vs embankment '+maxima);
assert.ok(paths[0].w.every(n=>n>=0&&Number.isFinite(n)));
const sched=flat();sched.simTime=sched.disasters.next;D.tick(sched);assert.ok(sched.disasters.event);
const seen=new Set();for(let i=0;i<4;i++){const e=sched.disasters.event;seen.add(e.type);sched.simTime=e.start+e.warning+e.duration+e.recovery+1;D.tick(sched);sched.simTime=sched.disasters.next;D.tick(sched);}
assert.deepEqual([...seen].sort(),['drought','rain','tsunami','volcano']);
const old=flat();old.simTime=90;old.disasters=null;D.restore(old,null);assert.ok(old.disasters.next>=old.simTime+300);
// Drought consumes finite inland water but does not drain an open ocean.
const dry=flat(2);for(let z=20;z<=40;z++)for(let x=20;x<=40;x++)dry.w[W.idx(x,z)]=1.2;
for(let z=0;z<=5;z++)for(let x=0;x<W.N;x++){dry.h[W.idx(x,z)]=-2;dry.w[W.idx(x,z)]=2;}
const inland=W.idx(30,30),sea=W.idx(48,2);D.start(dry,'drought');dry.simTime=14;D.tick(dry);assert.ok(!dry.weatherDrought);assert.ok(Math.abs(dry.w[inland]-1.2)<.0001);
dry.simTime=16;D.tick(dry);assert.ok(dry.weatherDrought);assert.ok(dry.w[inland]<1.2);assert.equal(dry.w[sea],2);
const before=dry.w[inland];advance(dry,320);assert.ok(dry.w[inland]<before-.45);assert.ok(dry.w.every(n=>n>=0&&Number.isFinite(n)));
const x=flat(),y=flat();x.springs=[{x:48,z:48,rate:.65}];y.springs=x.springs;y.weatherDrought=true;C.beforeCivil(x);C.beforeCivil(y);assert.ok(y.w[spot]<x.w[spot]*.2);
D.setEnabled(dry,false);assert.equal(D.snapshot(dry).enabled,false);assert.equal(D.snapshot(dry).event,null);assert.equal(dry.weatherDrought,false);
const disabled=D.save(dry),restored=flat();D.restore(restored,disabled);assert.equal(D.snapshot(restored).enabled,false);restored.simTime+=100000;D.tick(restored);assert.equal(D.snapshot(restored).event,null);
D.setEnabled(restored,true);assert.ok(restored.disasters.next>=restored.simTime+300);assert.equal(D.snapshot(restored).event,null);
const migration=flat();migration.simTime=120;D.restore(migration,{next:125,queue:['rain'],rng:123});assert.ok(migration.disasters.next>=420);
console.log('PASS: shared forecast phases, light rainfall, lava eruption and real terrain heating/cooling, settlement damage, tsunami flooding and embankment protection, rare four-event schedule, drought evaporation and spring reduction, disabling and restoring settings, and persistent disaster state.');
