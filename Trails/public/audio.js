// Original, lightweight procedural audio; no samples, downloads or music assets.
// All audio is local, so volume never affects other players or game logic.
import {geometry} from './world.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const DEFAULT_VOLUME=.45;
export function soundMix(s,water,target=[0,5,0],zoom=1){
 const {N,mid,coords}=geometry(s);
 const cx=target[0]+mid,cz=target[2]+mid;
 const radius=clamp(23/Math.sqrt(Math.max(.65,zoom)),9,29);
 const attenuation=(x,z)=>Math.max(0,1-Math.hypot(x-cx,z-cz)/radius)**2;
 let stream=0,traffic=0,boats=0,bikes=0,skiers=0;
 for(const i of water?.wet||[]){const [x,z]=coords(i);stream=Math.max(stream,attenuation(x,z));}
 const near=t=>{
  const path=t.path;if(!path?.length)return 0;
  const n=clamp(t.progress||0,0,path.length-1),k=Math.floor(n),f=n-k;
  const [a,b]=coords(path[k]),[c,d]=coords(path[Math.min(k+1,path.length-1)]);
  return attenuation(a+(c-a)*f,b+(d-b)*f);
 };
 for(const t of s.tourists||[]){
  if(t.phase==='carIn'||t.phase==='carOut')traffic+=near(t)*.55;
  if(t.phase==='activity'){
   if(t.type==='boat'||t.type==='lake')boats+=near(t);
   if(t.type==='bike'||t.type==='downhill')bikes+=near(t);
   if(t.type==='ski'||t.type==='zipline')skiers+=near(t);
  }
 }
 for(const bus of s.shuttles||[])if(['outbound','returning','turning'].includes(bus.phase))traffic+=near(bus)*1.25;
 const overhead=s.heights?.[Math.round(clamp(cz,0,N-1))*N+Math.round(clamp(cx,0,N-1))]||0;
 return {stream,traffic:clamp(traffic,0,1.8)/1.8,boats:clamp(boats,0,1),bikes:clamp(bikes,0,1),skiers:clamp(skiers,0,1),wind:clamp(.5+overhead*.045,.5,1.2),birds:overhead<(s.snowline??9.3)?1:0};
}

export class GameAudio {
 constructor({AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext,random=Math.random,enabled=true,volume=DEFAULT_VOLUME}={}){
  this.AudioContextClass=AudioContextClass;this.random=random;this.enabled=enabled;this.volume=clamp(Number.isFinite(volume)?volume:DEFAULT_VOLUME,0,1);
  this.ctx=null;this.active=false;this.layers={};this.nextBird=0;this.nextActivity=0;this.lastCoin=-Infinity;
 }
 get available(){return typeof this.AudioContextClass==='function';}
 // AudioContext must be created/resumed inside an actual user gesture.
 unlock(){
  if(!this.enabled||!this.available)return false;
  try{
   if(!this.ctx)this.init();
   if(this.ctx.state!=='running')Promise.resolve(this.ctx.resume()).catch(()=>{});
   return true;
  }catch{
   try{this.ctx?.close()?.catch(()=>{});}catch{}
   this.ctx=null;this.AudioContextClass=null;return false;
  }
 }
 init(){
  const c=this.ctx=new this.AudioContextClass();
  const master=this.master=c.createGain();master.gain.value=0;master.connect(c.destination);
  // A seamless short noise buffer reused by layers, filtered to make distinct
  // wind, river, tire and mechanical textures.
  const length=Math.floor(c.sampleRate*5),buffer=this.noise=c.createBuffer(1,length,c.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=this.random()*2-1;
  const blend=Math.min(Math.floor(c.sampleRate*.025),Math.floor(length/2));
  for(let i=0;i<blend;i++){const f=i/blend;data[length-blend+i]=data[length-blend+i]*(1-f)+data[i]*f;}
  this.layers.wind=this.noiseLayer('lowpass',380,.8);
  this.layers.stream=this.noiseLayer('bandpass',1180,.65);
  this.layers.motor=this.noiseLayer('lowpass',220,1.1);
  const oscillator=this.engine=c.createOscillator(),engineFilter=c.createBiquadFilter(),engineGain=this.engineGain=c.createGain();
  oscillator.type='triangle';oscillator.frequency.value=69;engineFilter.type='lowpass';engineFilter.frequency.value=185;engineFilter.Q.value=.8;
  engineGain.gain.value=0;oscillator.connect(engineFilter);engineFilter.connect(engineGain);engineGain.connect(master);oscillator.start();
  // Slowly varying gusts rather than a perfectly flat hiss.
  const gust=c.createOscillator(),depth=c.createGain(),flutter=c.createGain();
  gust.frequency.value=.17;gust.type='sine';depth.gain.value=.18;flutter.gain.value=.80;
  this.layers.wind.gain.disconnect();this.layers.wind.gain.connect(flutter);flutter.connect(master);gust.connect(depth);depth.connect(flutter.gain);gust.start();
  this.nextBird=c.currentTime+3;this.nextActivity=c.currentTime+1.4;
  this.applyMaster();
 }
 noiseLayer(type,freq,q){
  const c=this.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=this.noise;source.loop=true;filter.type=type;filter.frequency.value=freq;filter.Q.value=q;
  gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(this.master);source.start(0,this.random()*3);
  return {source,filter,gain};
 }
 ramp(param,value,seconds=.14){
  const now=this.ctx.currentTime;
  // setTargetAtTime smooths changes caused by camera moves or snapshots.
  param.cancelScheduledValues(now);param.setTargetAtTime(value,now,seconds);
 }
 applyMaster(){if(this.ctx&&this.master)this.ramp(this.master.gain,this.enabled&&this.active?this.volume:0,.055);}
 setEnabled(enabled){this.enabled=Boolean(enabled);this.applyMaster();}
 setVolume(volume){this.volume=clamp(Number.isFinite(volume)?volume:DEFAULT_VOLUME,0,1);this.applyMaster();}
 setActive(active){active=Boolean(active);if(active!==this.active){this.active=active;this.applyMaster();}}
 update(mix){
  const c=this.ctx;
  if(!c||!this.active||!this.enabled||!this.volume||c.state!=='running')return;
  this.ramp(this.layers.wind.gain.gain,.19*mix.wind);
  this.ramp(this.layers.stream.gain.gain,.32*mix.stream);
  this.ramp(this.layers.motor.gain.gain,.18*mix.traffic);
  this.ramp(this.engineGain.gain,.04*mix.traffic);
  this.ramp(this.engine.frequency,68+38*mix.traffic);
  if(c.currentTime>=this.nextBird){
   if(mix.birds)this.bird();
   this.nextBird=c.currentTime+4+this.random()*7;
  }
  if(c.currentTime>=this.nextActivity){
   if(mix.boats>.15)this.noiseBurst('bandpass',1450,.20,.09*mix.boats);
   else if(mix.skiers>.15)this.noiseBurst('highpass',2200,.28,.065*mix.skiers);
   else if(mix.bikes>.15)this.noiseBurst('bandpass',2000,.075,.035*mix.bikes);
   this.nextActivity=c.currentTime+1.6+this.random()*2.2;
  }
 }
 audible(){return Boolean(this.ctx&&this.active&&this.enabled&&this.volume>0&&this.ctx.state==='running');}
 tone(freq,endFreq,duration,volume,delay=0,type='sine'){
  if(!this.audible())return;
  const c=this.ctx,t=c.currentTime+delay,osc=c.createOscillator(),gain=c.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,t);osc.frequency.exponentialRampToValueAtTime(Math.max(20,endFreq),t+duration);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+Math.min(.022,duration*.3));gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(gain);gain.connect(this.master);osc.start(t);osc.stop(t+duration+.01);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
 }
 noiseBurst(type,freq,duration,volume,delay=0){
  if(!this.audible())return;
  const c=this.ctx,t=c.currentTime+delay,source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
  source.buffer=this.noise;filter.type=type;filter.frequency.value=freq;filter.Q.value=.8;
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+Math.min(.02,duration*.25));gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  source.connect(filter);filter.connect(gain);gain.connect(this.master);source.start(t,this.random()*3);source.stop(t+duration+.01);
  source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
 }
 bird(){
  const f=1750+this.random()*550;
  this.tone(f,f*1.35,.105,.032);this.tone(f*1.2,f*.86,.13,.025,.14);
  if(this.random()>.4)this.tone(f*.9,f*1.25,.095,.020,.31);
 }
 effect(kind){
  if(!this.audible())return;
  if(kind==='income'){
   const now=this.ctx.currentTime;if(now-this.lastCoin<.75)return;this.lastCoin=now;
   this.tone(785,785,.115,.045);this.tone(1175,1175,.18,.035,.065);return;
  }
  if(kind==='raise'||kind==='lower'){this.noiseBurst('lowpass',440,.20,.23);this.tone(125,68,.19,.075,0,'triangle');return;}
  if(kind==='spring'){this.noiseBurst('bandpass',1400,.45,.28);this.tone(500,860,.16,.05);return;}
  if(kind==='delete'){this.noiseBurst('lowpass',690,.21,.23);this.tone(190,75,.18,.07,0,'triangle');return;}
  if(kind==='sportEvent'){this.tone(523,523,.15,.045);this.tone(659,659,.16,.045,.13);this.tone(784,784,.25,.05,.27);return;}
  if(kind==='price'){this.tone(540,730,.12,.045);return;}
  if(['build','road','route','lift'].includes(kind)){
   this.noiseBurst('bandpass',740,.08,.28);this.tone(175,105,.09,.08,0,'triangle');
   this.noiseBurst('bandpass',1130,.115,.16,.095);this.tone(370,420,.15,.035,.10,'triangle');
  }
 }
}
