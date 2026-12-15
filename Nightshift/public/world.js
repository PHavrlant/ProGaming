export const LIMIT = 25;
// Shared layout: two walk-in buildings with two-sided entrances.
export const BUILDINGS = [
  {id:'lab',name:'RESEARCH LAB',x:-15,z:-12,w:12,d:12,h:4.2,color:0x727d78},
  {id:'depot',name:'MAINTENANCE BAY',x:15,z:12,w:12,d:12,h:4.2,color:0x7d7866}
];
export const DOOR_WIDTH=3.6;
export const DOOR_MAX_HP=120;
export const WELD_MAX=180;
export const MAX_GRENADES=3;
export const DOORS = BUILDINGS.flatMap(b=>[-1,1].map(side=>({
  id:b.id+(side<0?'_north':'_south'),name:b.name+(side<0?' / N':' / S'),
  x:b.x,z:b.z+side*b.d/2,w:DOOR_WIDTH,d:.30,h:3.85,side,building:b.id
})));
const shell=BUILDINGS.flatMap(b=>{
  const walls=[];
  const thickness=.45,segment=(b.w-DOOR_WIDTH)/2;
  for(const z of [b.z-b.d/2,b.z+b.d/2])for(const side of [-1,1])walls.push({x:b.x+side*(DOOR_WIDTH/2+segment/2),z,w:segment,d:thickness,h:b.h,kind:'building',color:b.color});
  for(const x of [b.x-b.w/2,b.x+b.w/2])walls.push({x,z:b.z,w:thickness,d:b.d,h:b.h,kind:'building',color:b.color});
  return walls;
});
export const ROOFS=BUILDINGS.map(b=>({x:b.x,z:b.z,w:b.w+.25,d:b.d+.25,y:b.h,h:.3}));
export const WALLS = [
  ...shell,
  {x:-18.5,z:-12,w:1.75,d:4.2,h:1.05,kind:'labbench'},
  {x:-11.5,z:-13.5,w:1.5,d:3.2,h:2.1,kind:'locker'},
  {x:11.5,z:12,w:1.6,d:4.1,h:2.45,kind:'shelf'},
  {x:18.5,z:13,w:1.8,d:3.5,h:1.15,kind:'workbench'},
  {x:15,z:-13,w:6,d:4,h:3.3,kind:'container'},
  {x:-14,z:14,w:5,d:4,h:3.2,kind:'container'},
  {x:-7,z:0,w:2.4,d:7,h:2.7,kind:'barrier'},
  {x:7,z:0,w:2.4,d:7,h:2.7,kind:'barrier'},
  {x:0,z:-13,w:6,d:2.8,h:2.4,kind:'crate'},
  {x:0,z:13,w:6,d:2.8,h:2.4,kind:'crate'},
  {x:-20,z:4,w:2.6,d:2.6,h:1.9,kind:'crate'},
  {x:20,z:-3,w:2.6,d:2.6,h:1.9,kind:'crate'},
  {x:-6,z:-19,w:2.2,d:2.2,h:2.2,kind:'crate'},
  {x:6,z:19,w:2.2,d:2.2,h:2.2,kind:'crate'},
];
export const GATES = [{x:0,z:-23},{x:0,z:23},{x:-23,z:0},{x:23,z:0}];
export const SPAWNS = [{x:0,z:1},{x:2,z:3},{x:-2,z:3},{x:0,z:5},{x:3,z:-2},{x:-3,z:-2}];
export const TYPES = {
  walker:{name:'Drifter',hp:70,speed:2.25,damage:12,radius:.48,scale:1,color:0x73826a,reward:20},
  runner:{name:'Skitter',hp:46,speed:4.15,damage:9,radius:.40,scale:.82,color:0x967351,reward:30},
  hopper:{name:'Springjack',hp:62,speed:4.65,damage:13,radius:.38,scale:.76,color:0xb28d5a, reward:38,hop:true},
  brute:{name:'Crusher',hp:235,speed:1.65,damage:26,radius:.77,scale:1.42,color:0x8e4946,reward:65},
  shooter:{name:'Raider',hp:95,speed:2.25,damage:9,radius:.48,scale:1.02,color:0x686b95,reward:45,ranged:{range:17,speed:16,damage:12,interval:2.2,color:0xff9254}},
  spitter:{name:'Sporecaster',hp:120,speed:1.9,damage:12,radius:.55,scale:1.12,color:0x759a4b,reward:55,ranged:{range:14,speed:8.5,damage:17,interval:2.9,color:0xa9ff47}},
  charger:{name:'Berserker',hp:460,speed:2.1,damage:30,radius:.86,scale:1.55,color:0xa54335,reward:110,charge:{speed:10.8,duration:.85,damage:39,doorDamage:165,windup:.85,cooldown:5.2}},
  boss:{name:'Warden',hp:3200,speed:2.55,damage:38,radius:1.03,scale:1.9,color:0xdd603d,reward:500,charge:{speed:11.2,duration:.92,damage:47,doorDamage:245,windup:.95,cooldown:4.5},ranged:{range:20,speed:13,damage:17,interval:3.2,color:0xff6435}}
};
export const WEAPONS = {
  rifle:{name:'AR-17',mag:24,reserve:144,damage:32,interval:.15,reload:1.65,cost:0},
  shotgun:{name:'BREACH-8',mag:8,reserve:64,damage:83,interval:.68,reload:2.1,cost:230,range:17},
  smg:{name:'VECTOR-9',mag:36,reserve:216,damage:22,interval:.085,reload:1.45,cost:260},
  sniper:{name:'WATCHMAN-5',mag:5,reserve:35,damage:180,interval:1.05,reload:2.45,cost:350,range:90,scope:true}
};
// Each wave guarantees new threats, then draws from its own weighted roster.
export const WAVES = [
 {guaranteed:['walker'],weights:{walker:1}},
 {guaranteed:['runner','hopper','shooter'],weights:{walker:50,runner:20,hopper:17,shooter:13}},
 {guaranteed:['brute','spitter','hopper','shooter'],weights:{walker:30,runner:17,hopper:18,shooter:12,spitter:11,brute:12}},
 {guaranteed:['charger','brute','hopper','spitter'],weights:{walker:20,runner:15,hopper:17,shooter:12,spitter:11,brute:15,charger:10}},
 {guaranteed:['boss','charger','brute','hopper','shooter','spitter'],weights:{walker:20,runner:15,hopper:18,shooter:11,spitter:11,brute:15,charger:10}}
];
export function waveEnemy(wave,index,random=Math.random){
 const plan=WAVES[Math.max(0,Math.min(WAVES.length-1,wave-1))];
 if(index<plan.guaranteed.length)return plan.guaranteed[index];
 const entries=Object.entries(plan.weights),total=entries.reduce((a,[,v])=>a+v,0);let pick=random()*total;
 for(const [type,weight] of entries){pick-=weight;if(pick<0)return type;}
 return entries.at(-1)[0];
}
export function clamp(n,a,b){return Math.max(a,Math.min(b,n))}
export function closedDoors(doors=[]){return doors.filter(d=>!d.open&&d.hp>0)}
export function overlaps(x,z,r,o){return Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r}
export function free(x,z,r=.42,doors=[]){
  return Math.abs(x)<LIMIT-r&&Math.abs(z)<LIMIT-r&&!WALLS.some(o=>overlaps(x,z,r,o))&&!closedDoors(doors).some(o=>overlaps(x,z,r,o));
}
export function move(o,dx,dz,r=.42,doors=[]){
  if(free(o.x+dx,o.z,r,doors))o.x+=dx;
  if(free(o.x,o.z+dz,r,doors))o.z+=dz;
}
export function nearestDoor(x,z,doors=DOORS,max=2.5){
  let nearest=null,best=max;
  for(const d of doors){const dist=Math.hypot(Math.max(0,Math.abs(x-d.x)-d.w/2),Math.max(0,Math.abs(z-d.z)-d.d/2));if(dist<best){nearest=d;best=dist}}
  return nearest;
}
