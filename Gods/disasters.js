'use strict';
// Server-authoritative hazards, measured in simulated seconds. Natural
// disasters do not advance while nobody is connected.
const {N,SIZE,CELLS,idx}=require('./world');
const WAVE_SPEED=3.1*SIZE/96;
const DT=.05,SCHEDULE_VERSION=2,FIRST=[300,480],BETWEEN=[360,600],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const RULES={
 rain:{warning:5,duration:22,recovery:7},
 volcano:{warning:12,duration:21,recovery:12},
 tsunami:{warning:12,duration:19,recovery:12},
 drought:{warning:15,duration:45,recovery:12}
};
function random(d){d.rng=(Math.imul(d.rng,1664525)+1013904223)>>>0;return d.rng/4294967296}
function schedule(w,d,range){d.next=w.simTime+range[0]+random(d)*(range[1]-range[0]);}
function init(w){
 if(w.disasters)return w.disasters;
 const d={rng:((w.seed||0)^0x96a6be35)>>>0,next:0,event:null,queue:[],count:0,enabled:true};
 schedule(w,d,FIRST);
 w.disasters=d;w.lava=new Float32Array(CELLS);w.lavaDelta=new Float32Array(CELLS);w.scorch=new Uint8Array(CELLS);w.lavaActive=false;w.weatherRain=false;w.weatherDrought=false;
 return d;
}
function volcanoSite(w,d){
 // Pick a mountain; avoid choosing the same spot every time.
 const candidates=[];
 for(let z=12;z<SIZE-12;z+=3)for(let x=12;x<SIZE-12;x+=3){const i=idx(x,z);
  if(w.h[i]>3.5&&w.w[i]<.25)candidates.push({x,z,score:w.h[i]+random(d)*2.8});
 }
 candidates.sort((a,b)=>b.score-a.score);
 return candidates[Math.floor(random(d)*Math.min(12,candidates.length))]||{x:SIZE/2,z:SIZE/2};
}
function directionCell(side,depth,cross){
 if(side===0)return idx(cross,depth);
 if(side===1)return idx(SIZE-depth,cross);
 if(side===2)return idx(cross,SIZE-depth);
 return idx(depth,cross);
}
function start(w,type,opts={}){
 const d=init(w),rule=RULES[type];if(!rule)throw Error('Unknown disaster');
 if(!d.enabled)return null;
 const e={id:++d.count,type,start:w.simTime,warning:rule.warning,duration:rule.duration,recovery:rule.recovery,built:false};
 if(type==='volcano'){const p=volcanoSite(w,d);e.x=opts.x??p.x;e.z=opts.z??p.z;}
 if(type==='tsunami'){e.side=opts.side??Math.floor(random(d)*4);e.height=opts.height??(2.6+random(d)*.8);}
 d.event=e;return e;
}
function choose(w){
 const d=w.disasters;
 // Shuffle all four events; a complete cycle contains each once.
 if(!d.queue.length){
  d.queue=['rain','drought','volcano','tsunami'];
  for(let i=d.queue.length-1;i>0;i--){const j=Math.floor(random(d)*(i+1));[d.queue[i],d.queue[j]]=[d.queue[j],d.queue[i]];}
  if(d.queue[0]===d.lastType)[d.queue[0],d.queue[1]]=[d.queue[1],d.queue[0]];
 }
 d.lastType=d.queue[0];
 return start(w,d.queue.shift());
}
function phase(w,e){
 const elapsed=Math.max(0,w.simTime-e.start);
 return elapsed<e.warning?'warning':elapsed<e.warning+e.duration?'active':'recovery';
}
function crater(w,e){
 for(let z=Math.max(1,e.z-5);z<=Math.min(SIZE-1,e.z+5);z++)for(let x=Math.max(1,e.x-5);x<=Math.min(SIZE-1,e.x+5);x++){
  const r=Math.hypot(x-e.x,z-e.z);if(r>5)continue;const i=idx(x,z);
  const rise=2.4*Math.exp(-((r-2.25)**2)/2.4)+.38*Math.max(0,5-r);
  w.h[i]=clamp(w.h[i]+rise-(r<1.3?1.1*(1-r/1.3):0),-9,21);
  w.scorch[i]=Math.max(w.scorch[i],Math.round(155*(1-r/5)));
 }
 e.built=true;
}
function erupt(w,e,dt,age){
 if(!e.built)crater(w,e);
 // The volcanic cone has a low central vent. Hot lava follows terrain.
 const rate=(3.5+1.5*Math.sin(age*.85)**2)*dt;
 for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
  const i=idx(e.x+dx,e.z+dz);w.lava[i]=Math.min(5,w.lava[i]+rate/9);
 }
 w.lavaActive=true;
}
function coolAndFlow(w,dt){
 if(!w.lavaActive)return;
 const {lava,lavaDelta:delta,h,w:water,scorch}=w;delta.fill(0);
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const i=idx(x,z),d=lava[i];if(d<.002)continue;const head=h[i]+d;
  const js=[x>0?i-1:-1,x<SIZE?i+1:-1,z>0?i-N:-1,z<SIZE?i+N:-1];
  const slopes=js.map(j=>j<0?0:Math.max(0,head-h[j]-lava[j]));const sum=slopes.reduce((a,b)=>a+b,0);
  if(sum>0){const f=Math.min(dt*1.65,d*.32/sum);for(let k=0;k<4;k++)if(slopes[k]>0){const q=slopes[k]*f;delta[i]-=q;delta[js[k]]+=q;}}
 }
 let active=false;
 for(let i=0;i<CELLS;i++){
  const d=Math.max(0,lava[i]+delta[i]);if(!d){lava[i]=0;continue;}
  // Contact with water cools lava much faster; it evaporates some water.
  const cooled=Math.min(d,dt*(.05+Math.min(1.6,water[i]*1.3)));
  water[i]=Math.max(0,water[i]-Math.min(water[i],cooled*.45));
  h[i]=clamp(h[i]+cooled*.83,-9,21);
  scorch[i]=Math.max(scorch[i],Math.min(255,Math.round(90+80*d)));
  lava[i]=d-cooled;if(lava[i]<.002){h[i]=Math.min(21,h[i]+lava[i]*.83);lava[i]=0;}else active=true;
 }
 w.lavaActive=active;
}
function surge(w,e,age,dt){
 // Advance a wave front from the selected ocean edge. Only low land
 // connected along its incoming path is supplied; high embankments block it.
 // Existing water then flows normally, so floodwater drains naturally.
 const front=age*WAVE_SPEED,reach=Math.min(SIZE,Math.ceil(front+5));
 for(let across=0;across<N;across++){
  const crest=front+Math.sin(across*.14+e.side)*1.3;
  const head=e.height*(1-.38*clamp(crest/(60*SIZE/96),0,1));
  for(let depth=0;depth<=reach;depth++){
   const i=directionCell(e.side,depth,across);
   if(w.h[i]>=head)break;
   const q=(depth-crest)/5.5;
   if(Math.abs(q)>1.1)continue;
   const wave=head*Math.exp(-q*q*2.7),target=Math.max(0,wave-w.h[i]);
   if(target>w.w[i])w.w[i]=Math.min(24,w.w[i]+Math.min(target-w.w[i],dt*2.9));
  }
 }
}
// Only open sea is immune to evaporation. Update connectivity once per
// simulated second so player-built dams can isolate reservoirs from the sea.
function oceanMask(w){
 const second=Math.floor(w.simTime);
 if(w.droughtOcean&&w.droughtOceanSecond===second)return w.droughtOcean;
 const mask=new Uint8Array(CELLS),queue=[];
 const visit=i=>{if(i>=0&&!mask[i]&&w.h[i]<0&&w.w[i]>.01){mask[i]=1;queue.push(i);}};
 for(let i=0;i<N;i++){visit(idx(i,0));visit(idx(i,SIZE));visit(idx(0,i));visit(idx(SIZE,i));}
 for(let k=0;k<queue.length;k++){const i=queue[k],x=i%N,z=(i/N)|0;if(x>0)visit(i-1);if(x<SIZE)visit(i+1);if(z>0)visit(i-N);if(z<SIZE)visit(i+N);}
 w.droughtOcean=mask;w.droughtOceanSecond=second;return mask;
}
function dry(w,dt){
 const sea=oceanMask(w);
 for(let i=0;i<CELLS;i++)if(!sea[i]&&w.w[i]>0)w.w[i]=Math.max(0,w.w[i]-.033*dt);
}
function setEnabled(w,enabled){
 const d=init(w);enabled=!!enabled;
 if(d.enabled===enabled)return false;
 d.enabled=enabled;d.event=null;w.weatherRain=false;w.weatherDrought=false;
 // Stop new hazard input immediately; already existing floodwater and lava
 // keep following physics and lava cools naturally.
 if(enabled)schedule(w,d,FIRST);
 return true;
}
function tick(w,dt=DT){
 const d=init(w);w.weatherRain=false;w.weatherDrought=false;
 if(!d.enabled){coolAndFlow(w,dt);return;}
 if(!d.event&&w.simTime>=d.next)choose(w);
 let e=d.event;
 if(e){
  const elapsed=w.simTime-e.start,age=elapsed-e.warning;
  if(age>=e.duration+e.recovery){d.event=null;schedule(w,d,BETWEEN);e=null;}
  else if(age>=0&&age<e.duration){
   if(e.type==='rain')w.weatherRain=true;
   else if(e.type==='drought'){w.weatherDrought=true;dry(w,dt);}
   else if(e.type==='volcano')erupt(w,e,dt,age);
   else if(e.type==='tsunami')surge(w,e,age,dt);
  }
 }
 coolAndFlow(w,dt);
}
function cells(w){
 const data=[];if(!w.lava||!w.scorch)return data;
 for(let i=0;i<CELLS;i++){const hot=Math.round(w.lava[i]*100);if(hot||w.scorch[i])data.push([i,hot,w.scorch[i]]);}
 return data;
}
function snapshot(w){
 const d=init(w),e=d.event;let event=null;
 if(e){const ph=phase(w,e),elapsed=Math.max(0,w.simTime-e.start),end=ph==='warning'?e.warning:ph==='active'?e.warning+e.duration:e.warning+e.duration+e.recovery;
  event={id:e.id,type:e.type,phase:ph,remaining:Math.max(0,Math.ceil(end-elapsed)),elapsed:Math.round(elapsed*100)/100,x:e.x,z:e.z,side:e.side,height:e.height,front:e.type==='tsunami'?Math.max(0,(elapsed-e.warning)*WAVE_SPEED):undefined};
 }
 return {enabled:d.enabled,event,raining:!!w.weatherRain,drought:!!w.weatherDrought,cells:cells(w)};
}
function save(w){const d=init(w);return {scheduleVersion:SCHEDULE_VERSION,enabled:d.enabled,rng:d.rng,next:d.next,event:d.event,queue:d.queue,count:d.count,lastType:d.lastType??null,cells:cells(w)};}
function restore(w,data){
 const d=init(w);if(!data)return;
 if(Number.isFinite(data.rng))d.rng=data.rng>>>0;
 d.enabled=data.enabled!==false;
 if(data.scheduleVersion===SCHEDULE_VERSION&&Number.isFinite(data.next))d.next=data.next;else schedule(w,d,FIRST);
 if(d.enabled&&data.event&&Object.hasOwn(RULES,data.event.type)&&Number.isFinite(data.event.start))d.event=data.event;
 if(data.scheduleVersion===SCHEDULE_VERSION&&Array.isArray(data.queue))d.queue=data.queue.filter(k=>Object.hasOwn(RULES,k));
 d.lastType=Object.hasOwn(RULES,data.lastType)?data.lastType:null;
 d.count=Math.max(0,Number(data.count)||0,d.event?.id||0);
 if(Array.isArray(data.cells))for(const p of data.cells){if(!Array.isArray(p)||!Number.isInteger(p[0])||p[0]<0||p[0]>=CELLS)continue;const [i,l,s]=p;w.lava[i]=clamp(Number(l)||0,0,500)/100;w.scorch[i]=clamp(Number(s)||0,0,255);if(w.lava[i]>0)w.lavaActive=true;}
 w.weatherRain=!!(d.event&&d.event.type==='rain'&&phase(w,d.event)==='active');
 w.weatherDrought=!!(d.event&&d.event.type==='drought'&&phase(w,d.event)==='active');
}
module.exports={RULES,FIRST,BETWEEN,init,start,phase,tick,snapshot,save,restore,setEnabled,directionCell};
