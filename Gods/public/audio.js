'use strict';
// All sounds are generated locally; no external samples or audio downloads.
(function(root,factory){
 const create=factory();if(typeof module==='object'&&module.exports)module.exports=create;else root.TerraformAudio=create;
})(globalThis,()=>{
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 return function createAudio({enabled=true,contextFactory=()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;return C?new C():null;},random=Math.random}={}){
  let ctx=null,master=null,fx=null,amb=null,noise=null,layers=null,failed=false,visible=true,resuming=null;
  let scene={speed:0,dayTime:.27,weather:null},played=new Map();
  const active=()=>ctx?.state==='running'&&enabled&&visible;
  function gain(node,v){node.gain.value=v;return node;}
  function smooth(param,v,time=.25){param.setTargetAtTime(v,ctx.currentTime,time);}
  function makeNoise(){
   const samples=ctx.sampleRate*4|0,b=ctx.createBuffer(1,samples,ctx.sampleRate),d=b.getChannelData(0);
   for(let i=0;i<samples;i++){const t=i/samples;d[i]=(random()*2-1)*(.78+.18*Math.sin(t*Math.PI*4)+.04*Math.sin(t*Math.PI*10));}
   return b;
  }
  function layer(type,frequency,q,offset){
   const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=gain(ctx.createGain(),0);
   src.buffer=noise;src.loop=true;filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;
   src.connect(filter);filter.connect(g);g.connect(amb);src.start(0,offset);
   return {src,filter,g};
  }
  function init(){
   if(ctx)return true;if(failed)return false;
   try{
    ctx=contextFactory();if(!ctx){failed=true;return false;}
    master=gain(ctx.createGain(),enabled && visible ? .50 : 0);fx=gain(ctx.createGain(),.7);amb=gain(ctx.createGain(),.58);
    master.connect(ctx.destination);fx.connect(master);amb.connect(master);noise=makeNoise();
    layers={water:layer('bandpass',400,.5,0),wind:layer('lowpass',220,.55,.8),rain:layer('highpass',2100,.5,1.8),rumble:layer('lowpass',100,.65,2.4)};
    applyAmbience();return true;
   }catch{failed=true;try{ctx?.close?.()}catch{}ctx=null;return false;}
  }
  function applyAmbience(){
   if(!ctx||!layers)return;
   const day=clamp(Math.sin((scene.dayTime-.25)*Math.PI*2)+.18,0,1),flow=clamp(Math.log1p(Math.max(0,Number(scene.speed)||0))/5,0,1);
   const weather=scene.weather||{},event=weather.event,ongoing=event?.phase==='active',rain=weather.raining,volcano=ongoing&&event.type==='volcano',tsunami=ongoing&&event.type==='tsunami';
   smooth(layers.water.g.gain,.075+flow*.105+(tsunami ? .14 : 0),.7);
   smooth(layers.water.filter.frequency,320+350*flow+(tsunami?180:0),.55);
   smooth(layers.wind.g.gain,.035+day*.024+(weather.drought ? .035 : 0),.8);
   smooth(layers.rain.g.gain,rain ? .17 : 0,.45);
   smooth(layers.rumble.g.gain,volcano ? .20 : tsunami ? .13 : 0,.55);
  }
  function unlock(){
   if(!enabled||!visible||!init())return Promise.resolve(false);
   if(ctx.state==='running')return Promise.resolve(true);
   if(!resuming){try{resuming=Promise.resolve(ctx.resume()).then(()=>ctx?.state==='running',()=>false).finally(()=>{resuming=null;});}catch{return Promise.resolve(false);}}
   return resuming;
  }
  function setEnabled(v){
   enabled=!!v;if(ctx&&master)smooth(master.gain,enabled && visible ? .50 : 0,.035);
   if(enabled)return unlock();return Promise.resolve(false);
  }
  function setVisible(v){visible=!!v;if(ctx&&master)smooth(master.gain,enabled && visible ? .50 : 0,.08);}
  function update(snapshot){
   scene={speed:snapshot?.speed||0,dayTime:snapshot?.civil?.stats?.dayTime??.27,weather:snapshot?.weather};applyAmbience();
  }
  function envelope(g,t,d,level,attack=.012){
   g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(level,t+attack);
   g.gain.exponentialRampToValueAtTime(.0001,t+d);
  }
  function tone(f,d=.15,v=.11,delay=0,end=f,type='sine'){
   const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;
   o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+d);
   envelope(g,t,d,v);o.connect(g);g.connect(fx);o.start(t);o.stop(t+d+.03);
  }
  function burst(f,d,v,type='bandpass',delay=0,end=f){
   const t=ctx.currentTime+delay,src=ctx.createBufferSource(),filt=ctx.createBiquadFilter(),g=ctx.createGain();
   src.buffer=noise;filt.type=type;filt.Q.value=.7;filt.frequency.setValueAtTime(f,t);filt.frequency.exponentialRampToValueAtTime(Math.max(30,end),t+d);
   envelope(g,t,d,v,.018);src.connect(filt);filt.connect(g);g.connect(fx);src.start(t,random()*2);src.stop(t+d+.025);
  }
  function play(kind){
   if(!active())return false;
   const interval=['ground','water','drain'].includes(kind) ? .20 : .13,now=ctx.currentTime;
   if(now-(played.get(kind)??-Infinity)<interval)return false;played.set(kind,now);
   try{
    switch(kind){
     case 'ground':burst(420+random()*260,.19,.18,'bandpass',0,145);tone(83,.12,.038,0,52,'triangle');break;
     case 'water':burst(1450,.24,.14,'bandpass',0,450);tone(360,.12,.055,.02,180);tone(520,.10,.032,.085,285);break;
     case 'drain':burst(900,.23,.11,'bandpass',0,190);tone(250,.19,.045,0,88);break;
     case 'build':burst(700,.12,.17,'bandpass');tone(160,.11,.08,0,90,'triangle');tone(440,.22,.11,.06,440,'triangle');tone(660,.25,.075,.14,660);break;
     case 'demolish':burst(550,.32,.23,'lowpass',0,160);tone(112,.27,.11,0,40,'triangle');break;
     case 'offer':tone(660,.16,.11,0);tone(880,.22,.07,.12);break;
     case 'trade':tone(523.25,.25,.10,0);tone(659.25,.26,.09,.10);tone(783.99,.32,.08,.2);break;
     case 'cancel':tone(330,.12,.06,0,250);break;
     case 'level':tone(392,.28,.10,0);tone(523.25,.28,.095,.13);tone(659.25,.3,.085,.26);tone(783.99,.36,.065,.39);break;
     case 'ping':tone(780,.16,.085,0,620);tone(985,.14,.045,.10);break;
     case 'warning':tone(260,.31,.095,0,220,'triangle');tone(196,.36,.095,.34,158,'triangle');break;
     case 'rain':burst(2100,.55,.11,'highpass');tone(460,.23,.055,0,350);break;
     case 'volcano':burst(130,.72,.26,'lowpass',0,85);tone(78,.65,.14,0,39,'triangle');break;
     case 'tsunami':burst(480,.85,.25,'bandpass',0,165);tone(110,.68,.10,0,52);break;
     case 'drought':burst(650,.48,.10,'bandpass',0,250);tone(260,.26,.055,0,190);break;
     case 'error':tone(180,.13,.06,0,125,'triangle');break;
     default:return false;
    }
    return true;
   }catch{return false;}
  }
  return {unlock,setEnabled,setVisible,update,play,get enabled(){return enabled;},get available(){return !failed;},get running(){return active();}};
 };
});
