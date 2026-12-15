import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {setTimeout as delay} from 'node:timers/promises';
const port=3097,base='http://127.0.0.1:'+port;
function peer(){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws'),messages=[];ws.on('message',data=>messages.push(JSON.parse(data)));
 return {ws,messages,send:m=>ws.send(JSON.stringify(m)),async take(predicate,timeout=5000){const t=Date.now();while(Date.now()-t<timeout){const i=messages.findIndex(predicate);if(i>=0)return messages.splice(i,1)[0];await delay(15);}throw new Error('Timed out waiting for message');}};
}
test('HTTP assets + private/public rooms, readiness, synchronized combat, purchases and movement',async t=>{
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});t.after(()=>child.kill());
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch(base+'/health')).ok;if(ready)break}catch{}await delay(50);}assert.ok(ready);
 for(const p of ['/','/game.js','/style.css','/world.js','/vendor/three.module.js','/vendor/three.core.js'])assert.equal((await fetch(base+p)).status,200);
 const a=peer(),b=peer();t.after(()=>{a.ws.terminate();b.ws.terminate()});
 const hello=await a.take(m=>m.type==='hello'),guest=await b.take(m=>m.type==='hello');
 a.send({type:'create',name:'Host',title:'Private test',private:true});const privateRoom=(await a.take(m=>m.type==='lobby')).room;
 b.send({type:'list'});const list=await b.take(m=>m.type==='rooms');assert.ok(!list.rooms.some(r=>r.code===privateRoom.code));
 a.send({type:'leave'});await a.take(m=>m.type==='left');
 a.send({type:'create',name:'Host',title:'Public test'});const room=(await a.take(m=>m.type==='lobby')).room;
 b.send({type:'join',code:room.code,name:'Partner'});
 const r2=(await b.take(m=>m.type==='lobby')).room;assert.equal(r2.players.length,2);
 a.send({type:'start'});assert.match((await a.take(m=>m.type==='error')).message,/ready/i);
 b.send({type:'ready'});await a.take(m=>m.type==='lobby'&&m.room.players.some(p=>p.id===guest.id&&p.ready));
 a.send({type:'start'});await a.take(m=>m.type==='start');await b.take(m=>m.type==='start');
 const s0=await a.take(m=>m.type==='state');assert.equal(s0.stage,'break');
 a.send({type:'buy',item:'ammo'});const purchase=await a.take(m=>m.type==='state'&&m.players.find(p=>p.id===hello.id).cash===65);assert.ok(purchase);
 for(let i=0;i<12;i++){a.send({type:'input',x:0,y:1,yaw:0,pitch:0});await delay(34);}
 a.send({type:'input',x:0,y:0,yaw:0,pitch:0});
 const moved=await b.take(m=>m.type==='state'&&m.players.find(p=>p.id===hello.id).z<s0.players.find(p=>p.id===hello.id).z-1);
 assert.ok(moved);
 const combat=await a.take(m=>m.type==='state'&&m.stage==='combat'&&m.enemies.length>0,10000);
 assert.equal(combat.wave,1);
 const player=combat.players.find(p=>p.id===hello.id),e=combat.enemies[0],targetYaw=Math.atan2(-(e.x-player.x),-(e.z-player.z));
 a.send({type:'input',x:0,y:0,fire:true,yaw:targetYaw,pitch:0});
 const shot=await b.take(m=>m.type==='state'&&m.events.some(e=>e.kind==='shot'&&e.id===hello.id),2500);
 assert.ok(shot.players.find(p=>p.id===hello.id).ammo<24);
 a.send({type:'input',fire:false,reload:true,yaw:targetYaw,pitch:0});
 const reloaded=await a.take(m=>m.type==='state'&&m.players.find(p=>p.id===hello.id).ammo===24&&m.players.find(p=>p.id===hello.id).reserve<144,4000);assert.ok(reloaded);
 b.send({type:'leave'});await b.take(m=>m.type==='left');
 const solo=await a.take(m=>m.type==='state'&&m.players.length===1);assert.ok(solo);
});
