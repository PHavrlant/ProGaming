'use strict';
const assert=require('node:assert/strict'),createAudio=require('./public/audio');
class Param{
 constructor(v=0){this.value=v;this.calls=[];}
 record(v,t){assert.ok(Number.isFinite(v)&&Number.isFinite(t));this.value=v;this.calls.push(v);}
 setTargetAtTime(v,t,d){assert.ok(d>0);this.record(v,t);}
 setValueAtTime(v,t){this.record(v,t);}
 linearRampToValueAtTime(v,t){this.record(v,t);}
 exponentialRampToValueAtTime(v,t){assert.ok(v>0);this.record(v,t);}
}
class Node{
 constructor(ctx,type){this.ctx=ctx;this.kind=type;this.gain=new Param;this.frequency=new Param;this.Q=new Param;this.connections=[];ctx.nodes.push(this);}
 connect(n){this.connections.push(n);return n;}
 start(t,offset=0){assert.ok(t>=0&&offset>=0);this.started=true;}
 stop(t){assert.ok(t>=0);this.stopped=true;}
}
class MockAudioContext{
 constructor(){this.sampleRate=1000;this.currentTime=1;this.state='suspended';this.nodes=[];this.destination={};this.resumes=0;}
 createGain(){return new Node(this,'gain');}
 createBiquadFilter(){return new Node(this,'filter');}
 createBufferSource(){return new Node(this,'buffer');}
 createOscillator(){return new Node(this,'oscillator');}
 createBuffer(c,n){const data=new Float32Array(n);return {getChannelData:()=>data};}
 resume(){this.resumes++;this.state='running';return Promise.resolve();}
}
(async()=>{
 let creations=0,ctx;const a=createAudio({contextFactory:()=>{creations++;return ctx=new MockAudioContext;},random:()=>.6});
 a.update({speed:15,civil:{stats:{dayTime:.5}},weather:{raining:false}});
 assert.equal(creations,0);assert.equal(a.play('build'),false);
 assert.equal(await a.unlock(),true);assert.equal(creations,1);assert.equal(ctx.resumes,1);assert.equal(a.running,true);
 const loops=ctx.nodes.filter(n=>n.kind==='buffer'&&n.loop);assert.equal(loops.length,4);assert.ok(loops.every(n=>n.started));
 const initialNodes=ctx.nodes.length;
 for(const effect of ['ground','water','drain','build','demolish','offer','trade','cancel','level','ping','warning','rain','volcano','tsunami','drought','error']){
  ctx.currentTime+=1;assert.equal(a.play(effect),true,effect);assert.equal(a.play(effect),false,'rate limited: '+effect);
 }
 assert.ok(ctx.nodes.length>initialNodes);assert.ok(ctx.nodes.filter(n=>n.kind==='oscillator').every(n=>n.started&&n.stopped));
 assert.ok(ctx.nodes.filter(n=>n.kind==='buffer'&&!n.loop).every(n=>n.started&&n.stopped));
 const waterGain=loops[0].connections[0].connections[0].gain,base=waterGain.value;
 a.update({speed:100,civil:{stats:{dayTime:.5}},weather:{raining:true,event:{type:'tsunami',phase:'active'}}});
 assert.ok(waterGain.value>base);assert.ok(loops[2].connections[0].connections[0].gain.value>0);assert.ok(loops[3].connections[0].connections[0].gain.value>0);
 a.update({speed:0,weather:{}});assert.equal(loops[2].connections[0].connections[0].gain.value,0);assert.equal(loops[3].connections[0].connections[0].gain.value,0);
 await a.setEnabled(false);assert.equal(a.running,false);assert.equal(ctx.nodes[0].gain.value,0);assert.equal(a.play('build'),false);
 await a.setEnabled(true);assert.equal(a.running,true);assert.equal(creations,1);assert.ok(ctx.nodes[0].gain.value>0);
 a.setVisible(false);assert.equal(ctx.nodes[0].gain.value,0);assert.equal(a.play('ping'),false);a.setVisible(true);assert.ok(ctx.nodes[0].gain.value>0);
 const unsupported=createAudio({contextFactory:()=>null});assert.equal(await unsupported.unlock(),false);assert.equal(unsupported.available,false);
 const muted=createAudio({enabled:false,contextFactory:()=>{throw Error('must not initialize while muted');}});assert.equal(await muted.unlock(),false);assert.equal(muted.available,true);
 console.log('PASS: gesture-gated Web Audio startup, four continuous ambient layers, sixteen sound effects, throttling, weather mix, mute/unmute, visibility and unsupported browser fallback (mock AudioContext).');
})().catch(e=>{console.error(e);process.exitCode=1;});
