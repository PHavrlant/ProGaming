// Display an interpolated server timeline instead of extrapolating from each
// HTTP arrival. Duplicate snapshots must not reset the animation clock.
import {touristSpeed,SHUTTLE_SPEED} from './world.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const samePath=(a,b)=>a===b||(a?.length===b?.length&&a?.every((v,k)=>v===b[k]));
const busSpeed=b=>b.phase==='outbound'||b.phase==='returning'?SHUTTLE_SPEED:0;
function between(a,b,u,span,speed){
 if(!b||u<=0)return a;
 const end=Math.max(0,(a.path?.length||1)-1),oldProgress=clamp(a.progress||0,0,end);
 const unchangedPath=samePath(a.path,b.path);
 // A parked vehicle retains its inbound path and final progress. Do NOT
 // interpret that end progress as a new movement from zero on arrival.
 if(unchangedPath&&(a.phase===b.phase||speed(b)===0)){
  const next=clamp(b.progress||0,0,end);
  return {...a,progress:oldProgress+(next-oldProgress)*u,
   ...(a.phase==='turning'&&b.phase==='turning'?{turnProgress:(a.turnProgress||0)+((b.turnProgress||0)-(a.turnProgress||0))*u}:{})};
 }
 if(a.phase==='turning'&&a.turnPath&&samePath(a.turnPath,b.path)){
  return {...a,turnProgress:(a.turnProgress||0)+(1-(a.turnProgress||0))*u};
 }
 // A normal transition consumes the last fraction of the earlier path.
 // If an intermediate server tick was skipped, reserve time for the progress
 // already made on the next path rather than jumping back to its beginning.
 const nextSpeed=speed(b),nextProgress=b.progress||0;
 const transition=nextSpeed>0?clamp(1-nextProgress/(nextSpeed*span),0.05,1):1;
 if(u<transition||transition===1){
  const moving=speed(a)>0;
  return {...a,progress:moving?Math.min(end,oldProgress+(end-oldProgress)*u/transition):oldProgress};
 }
 return {...b,progress:clamp(nextProgress*(u-transition)/(1-transition),0,Math.max(0,b.path.length-1))};
}
export function interpolateMotion(a,b,u){
 if(!b||u<=0)return {tick:a.tick,tourists:a.tourists||[],shuttles:a.shuttles||[]};
 if(u>=1)return {tick:b.tick,tourists:b.tourists||[],shuttles:b.shuttles||[]};
 const span=Math.max(1,b.tick-a.tick);
 const blend=(key,id,speed)=>{
  const next=new Map((b[key]||[]).map(t=>[t[id],t]));
  return (a[key]||[]).map(t=>between(t,next.get(t[id]),u,span,speed));
 };
 return {tick:a.tick+(b.tick-a.tick)*u,tourists:blend('tourists','id',touristSpeed),shuttles:blend('shuttles','depot',busSpeed)};
}
export class MotionTimeline {
 constructor(){this.reset();}
 reset(){this.frames=[];this.playTick=null;this.lastFrame=null;}
 push(state,now){
  const last=this.frames.at(-1);
  if(last&&state.tick<last.tick)return;
  if(last&&state.tick===last.tick){this.frames[this.frames.length-1]=state;return;}
  this.frames.push(state);
  if(this.playTick===null){this.playTick=state.tick-1.6;this.lastFrame=now;}
  while(this.frames.length>12)this.frames.shift();
 }
 sample(now){
  if(!this.frames.length)return {tourists:[],shuttles:[]};
  const first=this.frames[0],last=this.frames.at(-1),elapsed=clamp((now-this.lastFrame)/500,0,1);
  this.lastFrame=now;
  const lag=last.tick-this.playTick;
  if(lag>10)this.playTick=last.tick-1.6;
  else this.playTick=Math.min(last.tick,this.playTick+elapsed*clamp(1+(lag-1.6)*.18,.75,1.35));
  while(this.frames.length>2&&this.frames[1].tick<=this.playTick)this.frames.shift();
  if(this.playTick<=this.frames[0].tick)return interpolateMotion(this.frames[0],null,0);
  for(let k=1;k<this.frames.length;k++){
   const a=this.frames[k-1],b=this.frames[k];if(this.playTick<=b.tick)return interpolateMotion(a,b,(this.playTick-a.tick)/(b.tick-a.tick));
  }
  return interpolateMotion(last,null,0);
 }
}
