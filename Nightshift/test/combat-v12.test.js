import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,tick,snapshot,spawn,fire,buy,specialAttack,updateHop,bossPhase} from '../server.js';
import {TYPES,WEAPONS,DOOR_MAX_HP,WELD_MAX,free} from '../public/world.js';
function match(count=1){
 const players=new Map(Array.from({length:count},(_,i)=>['p'+i,{id:'p'+i,name:'Test '+i,ready:true}]));
 const r={code:'TEST',players};begin(r);return {p:players.get('p0'),r};
}
function enemy(type,x,z,more={}){return {id:'enemy',type,x,z,y:0,yaw:0,hp:TYPES[type].hp,maxHp:TYPES[type].hp,attack:0,hit:0,mode:'hunt',modeTime:0,abilityCd:0,phase:1,hopClock:0,...more}}
const step=1/30;
test('Springjack hops with real synchronized altitude and matching shot hitboxes',()=>{
 const {p,r}=match();const e=enemy('hopper',0,-4);r.enemies=[e];
 let max=0,landed=false;for(let i=0;i<70;i++){updateHop(e,TYPES.hopper,step);max=Math.max(max,e.y);if(i>30&&e.y===0)landed=true;}
 assert.ok(max>.9);assert.ok(landed);
 e.y=1.03;assert.equal(snapshot(r).enemies[0].y,1.03);
 Object.assign(p,{x:0,z:0,pitch:-.17,yaw:0});let before=e.hp;
 fire(r,p);assert.equal(e.hp,before,'shot below airborne target misses');
 p.pitch=Math.atan2(e.y+1.02*TYPES.hopper.scale-1.65,4);fire(r,p);assert.ok(e.hp<before,'airborne body hit');
});
test('Berserker telegraphs, charges in fixed heading, hits once and recovers',()=>{
 const {p,r}=match();Object.assign(p,{x:0,z:6});const e=enemy('charger',0,0,{hp:270});r.enemies=[e];
 specialAttack(r,e,p,TYPES.charger,6,step);assert.equal(e.mode,'windup');assert.equal(p.hp,100);
 let windupFrames=0;while(e.mode==='windup'&&windupFrames<45){specialAttack(r,e,p,TYPES.charger,6,step);windupFrames++;assert.equal(e.z,0);}
 assert.ok(windupFrames>=15);assert.equal(e.mode,'charge');
 const heading=[e.chargeX,e.chargeZ];p.x=.35;for(let i=0;i<35&&e.mode==='charge';i++)specialAttack(r,e,p,TYPES.charger,Math.hypot(p.x-e.x,p.z-e.z),step);
 assert.deepEqual([e.chargeX,e.chargeZ],heading);
 assert.equal(p.hp,100-TYPES.charger.charge.damage);assert.equal(e.mode,'recover');assert.ok(e.z>6);
});
test('Charge stops at closed welded doors, damages reinforcement, never tunnels',()=>{
 const {p,r}=match();const door=r.doors.find(d=>d.id==='lab_south');door.open=false;door.weld=WELD_MAX;
 Object.assign(p,{x:door.x,z:door.z-3.2});const e=enemy('charger',door.x,door.z+3,{hp:200});r.enemies=[e];
 for(let i=0;i<75;i++){specialAttack(r,e,p,TYPES.charger,Math.hypot(p.x-e.x,p.z-e.z),step);if(r.events.some(a=>a.kind==='chargeImpact'))break;}
 assert.ok(door.weld<WELD_MAX);assert.equal(p.hp,100);assert.ok(e.z>door.z);assert.ok(free(e.x,e.z,TYPES.charger.radius,r.doors));assert.equal(e.mode,'recover');
});
test('Warden scales to squad size, phase thresholds and telegraphed shockwave',()=>{
 const solo=match(),squad=match(6);
 for(const {r} of [solo,squad]){r.wave=5;r.pending=10;r.spawned=0;spawn(r);}
 const single=solo.r.enemies[0],group=squad.r.enemies[0];assert.equal(single.type,'boss');assert.ok(single.hp>=3200);assert.ok(group.hp>=single.hp+4000);
 const {p,r}=solo;const e=single;Object.assign(e,{x:0,z:0,abilityCd:0});Object.assign(p,{x:0,z:3});
 e.hp=e.maxHp*.55;assert.equal(bossPhase(e),2);specialAttack(r,e,p,TYPES.boss,3,step);assert.equal(e.mode,'pulseWindup');assert.equal(e.phase,2);assert.equal(p.hp,100);
 while(e.mode==='pulseWindup')specialAttack(r,e,p,TYPES.boss,3,step);
 assert.ok(p.hp<100);assert.ok(r.events.some(a=>a.kind==='bossPulse'));assert.ok(r.events.some(a=>a.kind==='bossPhase'&&a.phase===2));
 e.hp=e.maxHp*.2;assert.equal(bossPhase(e),3);specialAttack(r,e,p,TYPES.boss,3,step);assert.equal(snapshot(r).enemies[0].phase,3);
});
test('Boss shockwave is avoidable and closed doors shield a survivor',()=>{
 const {p,r}=match();const d=r.doors.find(d=>d.id==='lab_south');const e=enemy('boss',d.x,d.z-2.2);r.enemies=[e];Object.assign(p,{x:d.x,z:d.z-4});
 specialAttack(r,e,p,TYPES.boss,1.8,step);assert.equal(e.mode,'pulseWindup');
 Object.assign(p,{x:d.x,z:d.z+1.2});d.open=false;
 while(e.mode==='pulseWindup')specialAttack(r,e,p,TYPES.boss,3.4,step);
 assert.equal(p.hp,100,'door blocks pulse');assert.ok(r.events.some(a=>a.kind==='bossPulse'));
});
test('Sniper purchase, body damage, recharge, scope slows movement and reload',()=>{
 const {p,r}=match();p.cash=400;buy(null,r,p,'sniper');assert.equal(p.weapon,'sniper');assert.equal(p.cash,50);assert.equal(p.ammo,5);assert.equal(p.reserve,35);
 const e=enemy('brute',0,-5);r.enemies=[e];Object.assign(p,{x:0,z:0,pitch:Math.atan2(1.02*TYPES.brute.scale-1.65,5),yaw:0});
 fire(r,p);assert.equal(p.ammo,4);assert.equal(e.hp,TYPES.brute.hp-WEAPONS.sniper.damage);assert.equal(p.cooldown,WEAPONS.sniper.interval);assert.equal(r.events.at(-2).weapon,'sniper');
 // Verify aiming reduces speed on the authoritative server.
 p.input={x:1,y:0,aim:true,sprint:true,last:Date.now(),reload:true};
 const x=p.x;tick(r,step);assert.ok(p.x-x<=2.45*step+.001);
 assert.ok(p.reload>0);p.input={last:Date.now()};
 for(let i=0;i<90;i++)tick(r,step);assert.equal(p.ammo,5);assert.equal(p.reserve,34);
});
test('Phase two Warden can telegraph and fire a three-shot energy volley',()=>{
 const {p,r}=match();Object.assign(p,{x:1,z:10});const e=enemy('boss',1,0,{hp:1600,phase:2,abilityCount:2});r.enemies=[e];
 specialAttack(r,e,p,TYPES.boss,10,step);assert.equal(e.mode,'volleyWindup');assert.equal(r.projectiles.length,0);
 for(let i=0;i<35&&e.mode==='volleyWindup';i++)specialAttack(r,e,p,TYPES.boss,10,step);
 assert.equal(r.projectiles.length,3);assert.equal(new Set(r.projectiles.map(q=>q.vx)).size,3);
 assert.equal(e.mode,'recover');assert.equal(r.events.filter(a=>a.kind==='enemyFire').length,3);
});
test('Later wave still requires all enemies including Warden to be defeated before victory',()=>{
 const {p,r}=match();r.stage='combat';r.wave=5;r.pending=0;
 const boss=enemy('boss',0,-4),other=enemy('walker',4,-4);r.enemies=[boss,other];
 boss.hp=0;tick(r,step);assert.equal(r.phase,'playing');assert.equal(r.enemies.length,1);
 other.hp=0;tick(r,step);assert.equal(r.phase,'over');assert.equal(r.result,'victory');assert.ok(p.hp>0);
});
