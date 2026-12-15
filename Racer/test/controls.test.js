'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
test('mobile auto-throttle, either half, crossing centre, release and multi-touch',async()=>{
 const {RaceControls}=await import('../public/controls.mjs');const c=new RaceControls(true);
 const neutral={up:false,down:false,left:false,right:false};assert.deepEqual(c.input(),neutral);
 c.setActive(true);assert.deepEqual(c.input(),{...neutral,up:true});
 c.touch(1,1,400);assert.deepEqual(c.input(),{...neutral,up:true,left:true});
 c.move(1,399,400);assert.deepEqual(c.input(),{...neutral,up:true,right:true});
 c.touch(2,199,400);assert.deepEqual(c.input(),{...neutral,up:true,left:true,right:true});
 c.release(1);assert.deepEqual(c.input(),{...neutral,up:true,left:true});
 c.release(2);assert.deepEqual(c.input(),{...neutral,up:true});
 c.touch(3,200,400);assert.equal(c.input().right,true);c.setFocused(false);assert.deepEqual(c.input(),neutral);
 c.setFocused(true);assert.deepEqual(c.input(),{...neutral,up:true});c.setActive(false);assert.deepEqual(c.input(),neutral);
});
test('desktop retains manual throttle, brake, steering; touch activates auto',async()=>{
 const {RaceControls}=await import('../public/controls.mjs');const c=new RaceControls();c.setActive(true);assert.equal(c.input().up,false);
 c.key('up',true);c.key('left',true);assert.deepEqual(c.input(),{up:true,down:false,left:true,right:false});
 c.key('up',false);c.key('left',false);c.key('down',true);assert.equal(c.input().down,true);
 c.touch(8,350,400);assert.deepEqual(c.input(),{up:true,down:false,left:false,right:true});
 c.release(8);assert.equal(c.input().right,false);c.setActive(false);assert.equal(c.input().up,false);
});
test('legacy boost input cannot increase acceleration or normal speed limit',()=>{
 const {spawn,step}=require('../server');const {TRACKS,point,tangent}=require('../public/tracks.mjs');const track=TRACKS.alpine,r={trackId:track.id,start:0};
 const a={},b={};for(const p of [a,b]){spawn(p,0,track);[p.x,p.z]=point(track,0);const [x,z]=tangent(track,0);p.angle=Math.atan2(x,z);p.speed=40;p.lastInput=0;}
 a.input={up:true};b.input={up:true,boost:true};step(a,1/60,0,r,true);step(b,1/60,0,r,true);assert.equal(a.speed,40);assert.equal(b.speed,a.speed);assert.equal('boosting' in b,false);assert.equal('boost' in b,false);
});
