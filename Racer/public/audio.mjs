// Procedural Web Audio: no downloads or external sound assets.
import {RaceMusic} from './music.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class RaceAudio {
  constructor(){this.music=new RaceMusic();this.ctx=null;this.enabled=true;this.active=false;this.voices=new Map();this.lastPhase='';this.lastCount=null;this.impact=null;this.pad=null;this.finish=false;this.lastCrash=-Infinity;this.master=null;}
  async unlock(){
    if(!this.enabled&&!this.music.enabled)return;
    try{
      if(!this.ctx){const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return;this.ctx=new Audio();this.init();}
      if(this.ctx.state==='suspended')await this.ctx.resume();this.music.sync();
    }catch(e){/* Audio availability must never prevent racing. */}
  }
  init(){const c=this.ctx;this.master=c.createGain();this.master.gain.value=this.active&&this.enabled?.55:0;const limiter=c.createDynamicsCompressor();this.master.connect(limiter);limiter.connect(c.destination);this.music.attach(c,limiter);
    this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const data=this.noise.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=.65*last+.35*(Math.random()*2-1);data[i]=last;}
    this.road=this.noiseLoop('lowpass',700);this.skid=this.noiseLoop('bandpass',2200);this.turboPad=this.noiseLoop('highpass',850);
  }
  smooth(param,value,tc=.06){param.setTargetAtTime(value,this.ctx.currentTime,tc);}
  noiseLoop(type,hz){const c=this.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;s.loop=true;f.type=type;f.frequency.value=hz;g.gain.value=0;s.connect(f);f.connect(g);g.connect(this.master);s.start();return {s,f,g};}
  voice(id){let v=this.voices.get(id);if(v)return v;const c=this.ctx,osc=c.createOscillator(),harm=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain(),pan=c.createStereoPanner?.()||c.createGain();osc.type='triangle';harm.type='sawtooth';osc.frequency.value=45;harm.frequency.value=90;f.type='lowpass';f.frequency.value=500;g.gain.value=0;osc.connect(f);harm.connect(f);f.connect(g);g.connect(pan);pan.connect(this.master);osc.start();harm.start();v={osc,harm,f,g,pan};this.voices.set(id,v);return v;}
  removeVoice(id,v){try{v.osc.stop();v.harm.stop();v.osc.disconnect();v.harm.disconnect();v.f.disconnect();v.g.disconnect();v.pan.disconnect();}catch{}this.voices.delete(id);}
  setEnabled(v){this.enabled=v;if(this.master)this.smooth(this.master.gain,v&&this.active?.55:0,.025);if(v)void this.unlock();}
  setActive(v){this.active=v;if(this.master)this.smooth(this.master.gain,v&&this.enabled?.55:0,.04);if(!v){this.lastPhase='';this.lastCount=null;this.impact=null;this.pad=null;this.finish=false;this.lastCrash=-Infinity;for(const [id,voice] of this.voices)this.removeVoice(id,voice);for(const n of [this.road,this.skid,this.turboPad])this.smooth(n.g.gain,0);}}
  tone(hz,end,duration,volume,type='sine',delay=0){if(!this.active||!this.enabled||!this.master||this.ctx.state!=='running')return;const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(this.master);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+duration+.01);}
  burst(volume,duration=.22,hz=750){if(!this.active||!this.enabled||!this.master||this.ctx.state!=='running')return;const c=this.ctx,t=c.currentTime,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;f.type='lowpass';f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(120,t+duration);g.gain.setValueAtTime(Math.max(.0002,volume),t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);s.connect(f);f.connect(g);g.connect(this.master);s.onended=()=>{s.disconnect();f.disconnect();g.disconnect();};s.start(t);s.stop(t+duration+.01);}
  observe(state,me){if(!state||!me||!this.active)return;
    if(state.phase==='countdown'){const n=Math.max(1,Math.ceil(state.countdown));if(n!==this.lastCount&&n<=3)this.tone(550,550,.14,.18);this.lastCount=n;}
    if(state.phase==='race'&&this.lastPhase==='countdown')this.tone(980,1350,.26,.23,'triangle');
    if(this.impact!==null&&me.impactSeq!==this.impact&&me.impactStrength>0&&(!this.ctx||this.ctx.currentTime-this.lastCrash>.14)){this.burst(.19+me.impactStrength*.42,.16+me.impactStrength*.23,550+me.impactStrength*1600);this.tone(85,34,.18,.18*me.impactStrength,'triangle');if(this.ctx)this.lastCrash=this.ctx.currentTime;}
    if(me.padEffect!==this.pad&&state.phase!=='results'){if(me.padEffect==='boost')this.tone(260,960,.35,.17,'triangle');else if(me.padEffect==='slow')this.tone(310,88,.42,.18,'triangle');}
    if(me.finish!==null&&!this.finish){[523,659,784,1047].forEach((hz,i)=>this.tone(hz,hz,.23,.16,'triangle',i*.11));this.finish=true;}
    this.impact=me.impactSeq;this.pad=me.padEffect;this.lastPhase=state.phase;
  }
  frame(racers,me,keys,track){if(!this.active||!this.enabled||!this.master||this.ctx.state!=='running'||!me)return;
    const ids=new Set();for(const p of racers){const own=p.id===me.id,dist=own?0:Math.hypot(p.x-me.x,p.z-me.z);if(!own&&dist>65)continue;ids.add(p.id);const v=this.voice(p.id),speed=Math.abs(p.speed),throttle=own?(keys.up?1:0):Math.min(1,speed/12);const gear=Math.min(5,Math.floor(speed/9));const rpm=clamp(44+speed*2.15-gear*12+throttle*13+(p.padEffect==='boost'?9:0),42,155);this.smooth(v.osc.frequency,rpm);this.smooth(v.harm.frequency,rpm*2);this.smooth(v.f.frequency,240+rpm*5+throttle*230);this.smooth(v.g.gain,own?.065+throttle*.045:.052/(1+(dist/13)**2));if(v.pan.pan){const side=(p.x-me.x)*Math.cos(me.angle)-(p.z-me.z)*Math.sin(me.angle);this.smooth(v.pan.pan,own?0:clamp(side/20,-1,1));}}
    for(const [id,v] of this.voices)if(!ids.has(id))this.removeVoice(id,v);
    const speed=Math.abs(me.speed),steer=Number(!!keys.left)-Number(!!keys.right);this.smooth(this.road.g.gain,me.offroad?Math.min(.22,speed*.012):Math.min(.025,speed*.00055));this.smooth(this.road.f.frequency,me.offroad?(track.id==='snow'?440:track.id==='desert'?900:1200):650);this.smooth(this.skid.g.gain,clamp(Math.abs(me.slip||0)*.023+(!me.offroad&&Math.abs(steer)&&speed>26?(speed-26)*.005:0)+(keys.down&&speed>18?.045:0),0,.19));this.smooth(this.turboPad.g.gain,me.padEffect==='boost'?.12:0);this.smooth(this.turboPad.f.frequency,850+speed*22);
  }
}
