'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Rules=require('../public/rules.js');
const {createGameServer}=require('../server.js');
test('MiriDice 19 categories, same dice, combinations, sequences, chance and no bonuses',()=>{
  assert.equal(Rules.categories.length,19);
  assert.deepEqual(Rules.categories.slice(6,11).map(c=>c.name),['1×2','1×3','1×4','1×5','1×6']);
  assert.ok(Rules.categories.slice(6,11).every(c=>c.group==='Stejné kostky'));
  assert.equal(Rules.score('oneKind2',[2,2,6,6,1,1]),12);
  assert.equal(Rules.score('oneKind2',[6,6,6,6,6,6]),12);
  assert.equal(Rules.score('oneKind2',[1,2,3,4,5,6]),0);
  assert.equal(Rules.score('oneKind3',[5,5,5,6,6,1]),15);
  assert.equal(Rules.score('oneKind3',[3,3,3,6,6,6]),18);
  assert.equal(Rules.score('oneKind3',[1,1,2,2,3,3]),0);
  assert.equal(Rules.score('oneKind4',[6,6,6,6,6,2]),24);
  assert.equal(Rules.score('oneKind4',[5,5,5,6,6,6]),0);
  assert.equal(Rules.score('oneKind5',[4,4,4,4,4,6]),20);
  assert.equal(Rules.score('oneKind5',[6,6,6,6,6,6]),30);
  assert.equal(Rules.score('oneKind5',[6,6,6,6,5,5]),0);
  for(let n=1;n<=6;n++)assert.equal(Rules.score('oneKind6',Array(6).fill(n)),45);
  assert.equal(Rules.score('oneKind6',[6,6,6,6,6,5]),0);
  assert.deepEqual(Rules.categories.slice(11).map(c=>c.name),['2×2','2×3','3×2','3+2','4+2','Malá postupka','Velká postupka','Šance']);
  assert.equal(Rules.score('twoPairs',[2,2,4,4,6,6]),20);
  assert.equal(Rules.score('twoPairs',[1,1,1,1,6,6]),14);
  assert.equal(Rules.score('twoPairs',[4,4,4,4,4,4]),16);
  assert.equal(Rules.score('twoPairs',[1,1,2,3,4,6]),0);
  assert.equal(Rules.score('twoPairs',[6,6,6,6,1,2]),24);
  assert.equal(Rules.score('twoPairs',[6,6,6,6,2,2]),24);
  assert.equal(Rules.score('twoPairs',[6,6,6,1,2,3]),0);
  assert.equal(Rules.score('doubleTriple',[2,2,2,5,5,5]),21);
  assert.equal(Rules.score('doubleTriple',[6,6,6,6,6,6]),0);
  assert.equal(Rules.score('doubleTriple',[2,2,2,2,5,5]),0);
  assert.equal(Rules.score('threePairs',[2,2,4,4,6,6]),24);
  assert.equal(Rules.score('threePairs',[1,1,1,1,3,3]),10);
  assert.equal(Rules.score('threePairs',[6,6,6,6,2,2]),28);
  assert.equal(Rules.score('threePairs',[6,6,6,6,6,6]),36);
  assert.equal(Rules.score('threePairs',[6,6,6,6,1,2]),0);
  assert.equal(Rules.score('threePairs',[6,6,6,5,5,5]),0);
  assert.equal(Rules.score('threeTwo',[6,6,6,5,5,1]),28);
  assert.equal(Rules.score('threeTwo',[2,2,2,6,6,6]),22);
  assert.equal(Rules.score('threeTwo',[1,1,1,1,1,6]),0);
  assert.equal(Rules.score('fourTwo',[6,6,6,6,5,5]),34);
  assert.equal(Rules.score('fourTwo',[6,6,6,6,6,5]),0);
  assert.equal(Rules.score('fourTwo',[6,6,6,6,6,6]),0);
  assert.equal(Rules.score('short',[1,2,3,4,5,5]),15);
  assert.equal(Rules.score('short',[2,3,4,5,6,6]),15);
  assert.equal(Rules.score('short',[1,2,3,4,4,4]),0);
  assert.equal(Rules.score('short',[1,2,3,4,5,6]),15);
  assert.equal(Rules.score('long',[1,2,3,4,5,6]),25);
  assert.equal(Rules.score('long',[1,2,3,4,5,5]),0);
  assert.equal(Rules.score('chance',[6,5,4,3,2,1]),21);
  assert.equal(Rules.score('number6',[6,6,6,5,5,1]),18);
  assert.deepEqual(Rules.tally({number1:6,number2:12,number3:18,number4:24,number5:20}),{total:80});
  assert.deepEqual(Rules.tally({number1:6,number2:12,number3:18,number4:24,number5:30,number6:36,oneKind6:45}),{total:171});
});
test('pair categories score the best valid subset of distinct dice for every possible six-die roll',()=>{
  function evenCounts(d){return [1,2,3,4,5,6].every(v=>d.filter(x=>x===v).length%2===0)}
  function sum(d){return d.reduce((a,b)=>a+b,0)}
  for(let roll=0;roll<6**6;roll++){
    let n=roll;const dice=Array.from({length:6},()=>{const v=n%6+1;n=Math.floor(n/6);return v});
    let best=0;
    for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
      const subset=dice.filter((_,k)=>k!==i&&k!==j);
      if(evenCounts(subset))best=Math.max(best,sum(subset));
    }
    assert.equal(Rules.score('twoPairs',dice),best,dice.join(''));
    assert.equal(Rules.score('threePairs',dice),evenCounts(dice)?sum(dice):0,dice.join(''));
  }
});
test('lobby, two players, turn permissions, hold, full match and winner',async t=>{
  const server=createGameServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>server.close());const base='http://127.0.0.1:'+server.address().port;
  async function req(url,b,token){const res=await fetch(base+url,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:b===undefined?undefined:JSON.stringify(b)});return {status:res.status,...await res.json()}}
  async function session(name){return (await req('/api/session',{name})).token}
  const a=await session('Petr'),b=await session('Miri'),c=await session('Guest');
  const act=(t,type,extra={})=>req('/api/action',{type,...extra},t);
  const state=t=>req('/api/state',undefined,t);
  let r=(await act(a,'create',{capacity:2,title:'Test'})).room;assert.ok(r.code);
  assert.equal((await state(c)).rooms.length,1);
  assert.equal((await act(b,'join',{code:r.code})).room.players.length,2);
  assert.equal((await act(c,'join',{code:r.code})).status,400);
  assert.equal((await act(b,'start')).status,400);
  let s=await act(a,'start');r=s.room;assert.equal(r.phase,'game');
  assert.equal((await act(b,'roll',{turnId:r.turnId})).status,400);
  assert.equal((await act(a,'score',{turnId:r.turnId,category:'chance'})).status,400);
  let oldrev=s.revision;
  const waiting=req('/api/state?rev='+oldrev,undefined,b);
  s=await act(a,'roll',{turnId:r.turnId});r=s.room;assert.equal(r.rolls,1);assert.equal(r.dice.length,6);
  assert.equal((await waiting).room.rollId,r.rollId);
  let held=r.dice[0];
  await new Promise(r=>setTimeout(r,700));
  r=(await act(a,'hold',{turnId:r.turnId,index:0})).room;
  assert.equal(r.held[0],true);
  r=(await act(a,'roll',{turnId:r.turnId})).room;assert.equal(r.dice[0],held);
  await new Promise(r=>setTimeout(r,700));
  r=(await act(a,'score',{turnId:r.turnId,category:'chance'})).room;
  assert.ok(Object.hasOwn(r.players[0].scores,'chance'));assert.equal(r.turn,r.players[1].id);
  assert.equal((await act(a,'roll',{turnId:r.turnId})).status,400);
  for(let n=0;n<2*Rules.categories.length-1;n++){
    const p=r.players.find(p=>p.id===r.turn),token=p.id===r.players[0].id?a:b;
    r=(await act(token,'roll',{turnId:r.turnId})).room;
    await new Promise(resolve=>setTimeout(resolve,660));
    const category=Rules.categories.find(c=>!Object.hasOwn(p.scores,c.id)).id;
    const expected=Rules.score(category,r.dice);
    const sc=await act(token,'score',{turnId:r.turnId,category});assert.equal(sc.status,200);r=sc.room;
    assert.equal(r.players.find(x=>x.id===p.id).scores[category],expected);
  }
  assert.equal(r.phase,'finished');assert.equal(r.players.every(p=>Object.keys(p.scores).length===Rules.categories.length),true);
  assert.equal(Math.max(...r.players.map(p=>p.total)),r.players.find(p=>p.id===r.winners[0]).total);
  for(const p of r.players){assert.equal(p.total,Object.values(p.scores).reduce((a,b)=>a+b,0));assert.equal('bonus' in p,false);assert.equal('upper' in p,false)}
  await act(a,'leave');await act(b,'leave');
  r=(await act(a,'create',{capacity:1,private:true})).room;
  assert.equal((await state(c)).rooms.some(x=>x.code===r.code),false);
  assert.equal((await act(a,'start')).room.phase,'game');
});

test('closing a tab pauses everyone, freezes dice and time; returning resumes the same turn',async t=>{
  const server=createGameServer({turnMs:2000,presenceMs:500,pollMs:80,tickMs:25});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>server.close());const base='http://127.0.0.1:'+server.address().port;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function req(url,b,token,id){
    const res=await fetch(base+url,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Client-Id':id,...(token?{Authorization:'Bearer '+token}:{})},body:b===undefined?undefined:JSON.stringify(b)});
    return {status:res.status,...await res.json()};
  }
  const a=(await req('/api/session',{name:'A'},null,'a-tab')).token;
  const b=(await req('/api/session',{name:'B'},null,'b-tab')).token;
  const act=(t,id,type,extra={})=>req('/api/action',{type,...extra},t,id);
  const state=(t,id)=>req('/api/state',undefined,t,id);
  let r=(await act(a,'a-tab','create',{capacity:2})).room;
  await act(b,'b-tab','join',{code:r.code});
  r=(await act(a,'a-tab','start')).room;
  r=(await act(a,'a-tab','roll',{turnId:r.turnId})).room;
  const originalDice=[...r.dice], turn=r.turnId;
  // A second tab for B remains active when B's first tab closes.
  await state(b,'b-tab-2');
  await req('/api/disconnect',{token:b,clientId:'b-tab'},null,'b-tab');
  assert.equal((await state(a,'a-tab')).room.paused,false);
  // Closing the final tab immediately pauses the room, even before A's turn ends.
  await req('/api/disconnect',{token:b,clientId:'b-tab-2'},null,'b-tab-2');
  r=(await state(a,'a-tab')).room;
  assert.equal(r.paused,true);assert.deepEqual(r.missing,['B']);
  assert.ok(r.remainingMs>1000&&r.remainingMs<=2000);
  const remaining=r.remainingMs;
  assert.equal((await act(a,'a-tab','roll',{turnId:turn})).status,409);
  assert.equal((await act(a,'a-tab','hold',{turnId:turn,index:0})).status,409);
  assert.equal((await act(a,'a-tab','score',{turnId:turn,category:'chance'})).status,409);
  // Keep A online beyond the original deadline.
  for(let i=0;i<12;i++){await wait(190);await state(a,'a-tab')}
  r=(await state(a,'a-tab')).room;
  assert.equal(r.paused,true);assert.equal(r.remainingMs,remaining);
  assert.deepEqual(r.dice,originalDice);assert.equal(r.turnId,turn);
  assert.equal(r.rolls,1);assert.deepEqual(r.players[0].scores,{});
  // Stale closed tab cannot reconnect by racing a poll.
  assert.equal((await state(b,'b-tab-2')).status,409);
  r=(await state(b,'b-returned')).room;
  assert.equal(r.paused,false);assert.equal(r.turnId,turn);
  assert.ok(Math.abs((r.deadline-Date.now())-remaining)<100);
  assert.deepEqual(r.dice,originalDice);
  r=(await act(a,'a-tab','hold',{turnId:turn,index:0})).room;
  assert.equal(r.held[0],true);
  // No beacon: missing heartbeats must also pause; A keeps sending requests.
  for(let i=0;i<4;i++){await wait(170);await state(a,'a-tab')}
  r=(await state(a,'a-tab')).room;
  assert.equal(r.paused,true);assert.deepEqual(r.missing,['B']);
  assert.equal(r.held[0],true);assert.equal(r.turnId,turn);
  r=(await state(b,'b-returned')).room;
  assert.equal(r.paused,false);
  assert.equal((await act(a,'a-tab','score',{turnId:turn,category:'chance'})).status,200);
});

test('solo practice also pauses and returns with the same timer',async t=>{
  const server=createGameServer({turnMs:3000,presenceMs:500,pollMs:50,tickMs:25});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const req=async(url,b,token,id)=>{let r=await fetch(base+url,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Client-Id':id,...(token?{Authorization:'Bearer '+token}:{})},body:b===undefined?undefined:JSON.stringify(b)});return r.json()};
  const a=(await req('/api/session',{name:'Solo'},null,'old')).token;
  await req('/api/action',{type:'create',capacity:1},a,'old');
  let r=(await req('/api/action',{type:'start'},a,'old')).room;
  const turn=r.turnId;
  await req('/api/disconnect',{token:a,clientId:'old'},null,'old');
  await new Promise(r=>setTimeout(r,750));
  r=(await req('/api/state',undefined,a,'new')).room;
  assert.equal(r.paused,false);assert.equal(r.turnId,turn);assert.ok(r.deadline-Date.now()>2600);
});

test('aborted long poll pauses immediately without waiting for heartbeat expiration',async t=>{
  const server=createGameServer({turnMs:10000,presenceMs:15000,pollMs:5000,tickMs:25});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const req=async(url,b,token,id)=>{let r=await fetch(base+url,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Client-Id':id,...(token?{Authorization:'Bearer '+token}:{})},body:b===undefined?undefined:JSON.stringify(b)});return r.json()};
  const a=(await req('/api/session',{name:'A'},null,'aa')).token,b=(await req('/api/session',{name:'B'},null,'bb')).token;
  let r=(await req('/api/action',{type:'create',capacity:2},a,'aa')).room;
  await req('/api/action',{type:'join',code:r.code},b,'bb');
  const start=await req('/api/action',{type:'start'},a,'aa');
  const ctrl=new AbortController();
  const pending=fetch(base+'/api/state?rev='+start.revision,{headers:{Authorization:'Bearer '+b,'X-Client-Id':'bb'},signal:ctrl.signal}).catch(()=>{});
  await new Promise(r=>setTimeout(r,120));ctrl.abort();await pending;
  for(let i=0;i<10;i++){await new Promise(r=>setTimeout(r,30));r=(await req('/api/state',undefined,a,'aa')).room;if(r.paused)break}
  assert.equal(r.paused,true);assert.deepEqual(r.missing,['B']);
  r=(await req('/api/state',undefined,b,'bb')).room;
  assert.equal(r.paused,false);
});
