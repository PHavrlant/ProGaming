import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,tick,snapshot,spawn,weldDoor,damageDoor,toggleDoor,explode,throwGrenade,updateGrenades,updateProjectiles,launchRanged,rayClear} from '../server.js';
import {BUILDINGS,DOORS,DOOR_MAX_HP,WELD_MAX,MAX_GRENADES,TYPES,free,move} from '../public/world.js';
function match(){
 const p={id:'host',name:'Host',ready:true};const r={code:'TEST',players:new Map([[p.id,p]])};begin(r);return {p,r};
}
function enemy(type,x,z,id='enemy'){return {id,type,x,z,yaw:0,hp:TYPES[type].hp,maxHp:TYPES[type].hp,attack:0,hit:0}}
test('Both roofed buildings have walkable interiors and navigable doorways',()=>{
 for(const b of BUILDINGS){
   assert.ok(free(b.x,b.z,.43));
   assert.ok(!free(b.x+b.w/2,b.z,.43),'side wall');
   for(const d of DOORS.filter(a=>a.building===b.id)){
     assert.ok(free(d.x,d.z,1.03),'open door accommodates boss');
     assert.ok(!free(d.x,d.z,.43,[{...d,open:false,hp:120}]),'closed door blocks players');
     const p={x:d.x,z:d.z+d.side*1.3};for(let n=0;n<12;n++)move(p,0,-d.side*.25,.43);
     assert.ok((p.z-d.z)*d.side<0,'player crosses open doorway');
   }
 }
});
test('Door close, weld, cut, collision, door impact and destroyed state',()=>{
 const {p,r}=match();const d=r.doors.find(d=>d.id==='lab_south');Object.assign(p,{x:d.x,z:d.z+1.3});
 toggleDoor(null,r,p);assert.equal(d.open,false);
 p.doorCd=0;
 for(let i=0;i<150;i++)weldDoor(r,p,1,1/30);
 assert.equal(d.weld,WELD_MAX);assert.equal(d.hp,DOOR_MAX_HP);
 assert.equal(snapshot(r).doors.find(x=>x.id===d.id).weld,WELD_MAX);
 damageDoor(r,d,40);assert.equal(d.hp,DOOR_MAX_HP);assert.equal(d.weld,WELD_MAX-40);
 for(let i=0;i<100;i++)weldDoor(r,p,-1,1/30);
 assert.equal(d.weld,0);toggleDoor(null,r,p);assert.equal(d.open,true);
 Object.assign(p,{x:d.x,z:d.z});p.doorCd=0;toggleDoor(null,r,p);assert.equal(d.open,true,'cannot close door on player');
 Object.assign(p,{x:d.x,z:d.z-2.2});p.doorCd=0;toggleDoor(null,r,p);assert.equal(d.open,false);
 damageDoor(r,d,DOOR_MAX_HP+20);assert.equal(d.hp,0);assert.equal(d.open,true);
 assert.ok(free(d.x,d.z,.43,r.doors),'destroyed door stops blocking');
});
test('Melee AI attacks a welded door and eventually breaks through',()=>{
 const {p,r}=match();const d=r.doors.find(d=>d.id==='lab_south');d.open=false;d.weld=45;
 Object.assign(p,{x:d.x,z:d.z-2.4});
 const e=enemy('brute',d.x,d.z+1.3);r.enemies=[e];r.stage='combat';r.wave=3;r.pending=1;r.spawnTimer=999;
 for(let i=0;i<900&&d.hp>0;i++)tick(r,1/30);
 assert.equal(d.hp,0);assert.equal(d.open,true);assert.ok(r.events.some(e=>e.kind==='doorHit'&&e.destroyed));
 assert.ok(p.hp>0,'player protected while door intact');
});
test('Grenade inventory, trajectory, shared explosion, wall shielding and friendly fire disabled',()=>{
 const {p,r}=match();throwGrenade(null,r,p);assert.equal(p.grenades,MAX_GRENADES-1);assert.equal(r.grenades.length,1);
 throwGrenade(null,r,p);assert.equal(r.grenades.length,1,'throw cooldown');
 const firstZ=r.grenades[0].z;updateGrenades(r,.2);assert.notEqual(r.grenades[0].z,firstZ);
 for(let i=0;i<80;i++)updateGrenades(r,1/30);assert.equal(r.grenades.length,0);assert.ok(r.events.some(e=>e.kind==='explosion'));
 p.x=-19;p.z=-8;r.events=[];
 const near=enemy('walker',-17.3,-8,'near'),sheltered=enemy('walker',-22.5,-8,'sheltered');
 r.enemies=[near,sheltered];explode(r,{x:-19,y:.25,z:-8,owner:p.id});
 assert.ok(near.hp<=0);assert.equal(sheltered.hp,TYPES.walker.hp);assert.equal(p.hp,100);assert.equal(p.kills,1);
});
test('Both ranged infected fire server-side projectiles, and intact doors block their shots',()=>{
 for(const type of ['shooter','spitter']){
  const {p,r}=match();Object.assign(p,{x:1,z:7});
  const e=enemy(type,1,1);r.enemies=[e];r.stage='combat';r.wave=2;r.pending=1;r.spawnTimer=999;
  tick(r,1/30);assert.ok(r.events.some(a=>a.kind==='enemyFire'&&a.type===type));assert.ok(r.projectiles.length);
  for(let i=0;i<100;i++)updateProjectiles(r,1/30);assert.equal(p.hp,100-TYPES[type].ranged.damage);
  const d=r.doors.find(d=>d.id==='lab_south');d.open=false;p.x=d.x;p.z=d.z-2.2;e.x=d.x;e.z=d.z+3;
  assert.equal(rayClear(r,e.x,1.42*TYPES[type].scale,e.z,p.x,1.15,p.z),false);
  const before=p.hp;launchRanged(r,e,p,TYPES[type]);for(let i=0;i<100;i++)updateProjectiles(r,1/30);assert.equal(p.hp,before);assert.ok(d.hp<DOOR_MAX_HP);
 }
});
test('Wave 1 contains no ranged infected; new types unlock strictly by wave',()=>{
 const {r}=match();
 for(let wave=1;wave<=5;wave++){
   r.enemies=[];r.wave=wave;r.spawned=0;r.pending=100;
   for(let i=0;i<100;i++)spawn(r);
   const kinds=new Set(r.enemies.map(e=>e.type));
   if(wave===1)assert.deepEqual([...kinds],['walker']);
   if(wave>=2){assert.ok(kinds.has('hopper'));assert.ok(kinds.has('shooter'));}
   assert.equal(kinds.has('spitter'),wave>=3);
   assert.equal(kinds.has('charger'),wave>=4);
   assert.equal(kinds.has('boss'),wave===5);
   if(wave===5)assert.equal(r.enemies.filter(e=>e.type==='boss').length,1);
 }
});
