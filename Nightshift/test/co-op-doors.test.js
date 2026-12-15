import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {setTimeout as delay} from 'node:timers/promises';
const port=3098;
function peer(){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws'),messages=[];const p={ws,messages,latest:null,send:m=>ws.send(JSON.stringify(m))};
 ws.on('message',raw=>{const m=JSON.parse(raw);messages.push(m);if(m.type==='state')p.latest=m;});
 p.take=async(fn,ms=5000)=>{const end=Date.now()+ms;while(Date.now()<end){const i=messages.findIndex(fn);if(i>=0)return messages.splice(i,1)[0];await delay(15);}throw Error('message timeout');};return p;
}
async function until(fn,ms=5000){let end=Date.now()+ms;while(Date.now()<end){if(fn())return true;await delay(30);}throw Error('state timeout');}
test('Real WebSocket peers see the same closed, welded, unwelded and opened door, and grenade explosion',async t=>{
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});t.after(()=>child.kill());
 let ready=false;for(let i=0;i<80;i++){try{ready=(await fetch('http://127.0.0.1:'+port+'/health')).ok;if(ready)break}catch{}await delay(50);}assert.ok(ready);
 const a=peer(),b=peer();t.after(()=>{a.ws.terminate();b.ws.terminate();});
 const {id}=await a.take(m=>m.type==='hello'),guest=await b.take(m=>m.type==='hello');
 a.send({type:'create',name:'Engineer'});const {room}=await a.take(m=>m.type==='lobby');
 b.send({type:'join',code:room.code,name:'Observer'});await b.take(m=>m.type==='lobby');b.send({type:'ready'});
 await a.take(m=>m.type==='lobby'&&m.room.players.some(p=>p.id===guest.id&&p.ready));
 a.send({type:'start'});await a.take(m=>m.type==='start');await b.take(m=>m.type==='start');await until(()=>a.latest);
 const player=()=>a.latest.players.find(p=>p.id===id);
 const door=()=>b.latest?.doors.find(d=>d.id==='lab_south');
 const input=(extra={})=>a.send({type:'input',x:0,y:0,yaw:0,pitch:0,...extra});
 async function go(x,z){
  const end=Date.now()+6000;while(Date.now()<end){const p=player(),dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz);if(len<.38){input();return;}input({x:dx/len,y:-dz/len,sprint:true});await delay(45);}
  throw Error('navigation timed out: '+JSON.stringify(player()));
 }
 await go(0,5.6);await go(-15,5.6);await go(-15,-4.5);
 assert.equal(door().open,true);
 a.send({type:'door'});await until(()=>door()?.open===false);
 for(let i=0;i<26;i++){input({weld:true});await delay(40);}input();
 await until(()=>door()?.weld>25);assert.equal(door().open,false);
 a.send({type:'door'});assert.match((await a.take(m=>m.type==='error')).message,/weld/i);
 for(let i=0;i<30;i++){input({unweld:true});await delay(40);}input();
 await until(()=>door()?.weld===0);
 a.send({type:'door'});await until(()=>door()?.open===true);
 await go(-15,-7.8);assert.ok(player().z<-6);
 a.send({type:'grenade'});const g=await b.take(m=>m.type==='state'&&m.grenades.length&&m.players.find(p=>p.id===id).grenades===2);assert.ok(g.grenades[0].id);
 await b.take(m=>m.type==='state'&&m.events.some(e=>e.kind==='explosion'),5000);
});
