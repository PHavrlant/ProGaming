'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const Rules=require('./public/rules.js');

function createGameServer({turnMs=120000,presenceMs=15000,pollMs=5000,tickMs=500}={}){
  const sessions=new Map(), byId=new Map(), rooms=new Map(), waiters=new Set();
  const colors=['#f0b76b','#6cc7a6','#9ebcf5','#f09d9d','#cbb1fa','#d4d479'];
  const ttl=2*60*60*1000;
  let revision=0;
  const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
  const token=()=>crypto.randomBytes(24).toString('hex');
  const dice=()=>crypto.randomInt(1,7);
  const nameOf=v=>String(v??'').trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,22);
  function code(){let v;do{v=Array.from({length:5},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('')}while(rooms.has(v));return v}
  function total(p){return Rules.tally(p.scores)}
  function player(s){return {id:s.id,name:s.name,color:colors[0],scores:{},resigned:false}}
  function getRoom(s){return rooms.get(s.room)}
  function clientId(value){return /^[a-zA-Z0-9_-]{1,64}$/.test(String(value||''))?String(value):'legacy'}
  function isOnline(id){return !!byId.get(id)?.online}
  function syncPause(r,now=Date.now()){
    if(!r||r.phase!=='game')return false;
    const missing=r.players.some(p=>!p.resigned&&!isOnline(p.id));
    if(missing&&!r.paused){
      r.paused=true;r.remainingMs=Math.max(0,r.deadline-now);r.deadline=0;r.updated=now;return true;
    }
    if(!missing&&r.paused){
      r.paused=false;r.deadline=now+r.remainingMs;r.remainingMs=0;r.lockUntil=0;r.updated=now;return true;
    }
    return false;
  }
  function refreshPresence(s,now=Date.now()){
    for(const [id,lease] of s.clients)if(now-lease.at>=presenceMs)s.clients.delete(id);
    for(const [id,last] of s.closedClients)if(now-last>60000)s.closedClients.delete(id);
    const online=s.clients.size>0,changed=online!==s.online;s.online=online;
    return changed;
  }
  function touch(s,id){
    const now=Date.now();
    if(s.closedClients.has(id))fail('Tato záložka byla odpojena. Obnov stránku.',409);
    s.lastSeen=now;
    // Keep leases separate so closing a duplicate tab does not stop the game.
    const changedBefore=refreshPresence(s,now);
    if(!s.clients.has(id)&&s.clients.size>=16)fail('Příliš mnoho otevřených záložek.',429);
    const lease={at:now};s.clients.set(id,lease);
    const changedAfter=refreshPresence(s,now);
    const r=getRoom(s);let changed=changedBefore||changedAfter;
    if(r)for(const p of r.players){const peer=byId.get(p.id);if(peer&&peer!==s&&refreshPresence(peer,now))changed=true}
    const pauseChanged=syncPause(r,now);
    if((changed&&r)||pauseChanged)notify();
    return lease;
  }
  function disconnect(s,id){
    if(!s.clients.has(id)&&s.closedClients.has(id))return;
    s.clients.delete(id);s.closedClients.set(id,Date.now());
    if(s.closedClients.size>64)s.closedClients.delete(s.closedClients.keys().next().value);
    const changed=refreshPresence(s),r=getRoom(s);
    const pauseChanged=syncPause(r);
    if((changed&&r)||pauseChanged)notify();
  }
  function publicRoom(r){return {code:r.code,title:r.title,host:r.host,capacity:r.capacity,private:r.private,phase:r.phase,players:r.players.length}}
  function roomState(r){
    if(!r)return null;
    return {...publicRoom(r),players:r.players.map(p=>({id:p.id,name:p.name,color:p.color,scores:p.scores,resigned:p.resigned,online:isOnline(p.id),...total(p)})),turn:r.turn,round:r.round,turnId:r.turnId,dice:r.dice,held:r.held,rolls:r.rolls,rollId:r.rollId,rolled:r.rolled,deadline:r.deadline,paused:!!r.paused,remainingMs:r.remainingMs||0,missing:r.players.filter(p=>!p.resigned&&!isOnline(p.id)).map(p=>p.name),lastScore:r.lastScore,winners:r.winners};
  }
  function state(s){return {revision,serverTime:Date.now(),me:{id:s.id,name:s.name},rooms:[...rooms.values()].filter(r=>r.phase==='lobby'&&!r.private).map(publicRoom),room:roomState(getRoom(s))}}
  function send(res,status,data){if(res.destroyed||res.writableEnded)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
  function notify(){revision++;for(const w of [...waiters])w.finish()}
  function finish(r){r.phase='finished';r.deadline=0;r.paused=false;r.remainingMs=0;r.turn=null;const eligible=r.players.filter(p=>!p.resigned);const max=Math.max(...eligible.map(p=>total(p).total));r.winners=eligible.filter(p=>total(p).total===max).map(p=>p.id)}
  function beginTurn(r,p){r.turn=p.id;r.turnId=(r.turnId||0)+1;r.dice=[1,2,3,4,5,6];r.held=Array(6).fill(false);r.rolls=0;r.rolled=[];r.deadline=Date.now()+turnMs;r.paused=false;r.remainingMs=0;r.lockUntil=0}
  function advance(r){
    let idx=r.players.findIndex(p=>p.id===r.turn);
    if(r.players.filter(p=>!p.resigned&&Object.keys(p.scores).length<Rules.categories.length).length===0){finish(r);return}
    if(r.players.length>1&&r.players.filter(p=>!p.resigned).length<=1){finish(r);return}
    for(let i=1;i<=r.players.length;i++){
      let k=(idx+i)%r.players.length, p=r.players[k];
      if(!p.resigned&&Object.keys(p.scores).length<Rules.categories.length){
        r.round=Object.keys(p.scores).length+1;beginTurn(r,p);return;
      }
    }
    finish(r);
  }
  function roll(r){
    const indices=[];r.dice=r.dice.map((v,i)=>{if(r.held[i])return v;indices.push(i);return dice()});
    r.rolls++;r.rollId++;r.rolled=indices;r.lockUntil=Date.now()+650;
  }
  function score(r,p,id){
    r.updated=Date.now();
    const value=Rules.score(id,r.dice);p.scores[id]=value;
    r.lastScore={player:p.name,category:id,value};
    advance(r);
  }
  function leave(s){
    const r=getRoom(s);s.room=null;
    if(!r)return;
    const p=r.players.find(p=>p.id===s.id);
    if(r.phase==='lobby'){
      r.players=r.players.filter(p=>p.id!==s.id);
      if(r.host===s.id)r.host=r.players[0]?.id;
      if(!r.players.length)rooms.delete(r.code);
    }else if(r.phase==='game'&&p){
      p.resigned=true;
      if(r.players.every(p=>p.resigned)){rooms.delete(r.code);return}
      if(r.players.length>1&&r.players.filter(p=>!p.resigned).length<=1)finish(r);
      else if(r.turn===p.id)advance(r);
      if(r.host===s.id)r.host=r.players.find(p=>!p.resigned)?.id;
      syncPause(r);
    }else if(r.phase==='finished'&&r.host===s.id){
      r.host=r.players.find(p=>p.id!==s.id&&[...sessions.values()].some(u=>u.id===p.id&&u.room===r.code))?.id;
    }
  }
  function addPlayer(r,s){const p=player(s);p.color=colors.find(c=>!r.players.some(x=>x.color===c))||colors[0];r.players.push(p);s.room=r.code;r.updated=Date.now()}
  function action(s,b){
    const type=b.type;let r=getRoom(s),p=r?.players.find(p=>p.id===s.id);
    if(type==='name'){
      const n=nameOf(b.name);if(!n)fail('Zadej přezdívku.');
      if(r?.phase==='game')fail('Během hry přezdívku neměň.');
      s.name=n;if(p)p.name=n;return;
    }
    if(!s.name&&type!=='leave')fail('Zadej nejdřív přezdívku.');
    if(type==='create'){
      if(r)fail('Nejdřív opusť stávající místnost.');
      if(rooms.size>=200)fail('Server je plný. Zkus to později.',503);
      const capacity=Number(b.capacity);
      if(!Number.isInteger(capacity)||capacity<1||capacity>6)fail('Vyber 1 až 6 hráčů.');
      const c=code();r={code:c,title:nameOf(b.title)||s.name+' – hra',capacity,private:capacity===1||!!b.private,host:s.id,phase:'lobby',players:[],rollId:0,turnId:0,round:1,dice:[1,2,3,4,5,6],held:Array(6).fill(false),rolls:0,rolled:[],updated:Date.now()};
      addPlayer(r,s);rooms.set(c,r);return;
    }
    if(type==='join'){
      if(r)fail('Nejdřív opusť stávající místnost.');
      r=rooms.get(String(b.code||'').trim().toUpperCase());
      if(!r||r.phase!=='lobby')fail('Místnost nebyla nalezena nebo už hraje.');
      if(r.players.length>=r.capacity)fail('Místnost je plná.');
      addPlayer(r,s);return;
    }
    if(type==='leave'){leave(s);return}
    if(!r||!p)fail('Nejsi v místnosti.');
    r.updated=Date.now();
    if(type==='start'){
      if(r.host!==s.id||r.phase!=='lobby')fail('Hru může spustit jen zakladatel v lobby.');
      if(r.players.length<(r.capacity===1?1:2))fail('Počkej alespoň na dva hráče.');
      if(r.players.some(p=>!isOnline(p.id)))fail('Počkej, až budou všichni hráči online.');
      r.phase='game';r.round=1;r.lastScore=null;r.winners=[];beginTurn(r,r.players[0]);return;
    }
    if(r.phase==='game'&&r.paused)fail('Hra je pozastavena. Čekáme na návrat hráčů.',409);
    if(r.phase!=='game'||r.turn!==s.id||p.resigned)fail('Teď nejsi na tahu.');
    if(b.turnId!==r.turnId)fail('Tento tah už skončil.');
    if(Date.now()<r.lockUntil)fail('Kostky se ještě kutálejí.');
    if(type==='roll'){
      if(r.rolls>=3)fail('Všechny tři hody jsou vyčerpány.');
      if(r.held.every(Boolean))fail('Uvolni alespoň jednu kostku, nebo zapiš body.');
      roll(r);return;
    }
    if(type==='hold'){
      if(r.rolls===0||r.rolls>=3)fail('Kostky lze držet po prvním nebo druhém hodu.');
      if(!Number.isInteger(b.index)||b.index<0||b.index>=6)fail('Neplatná kostka.');
      r.held[b.index]=!r.held[b.index];return;
    }
    if(type==='score'){
      if(r.rolls===0)fail('Nejdřív hoď kostkami.');
      if(!Rules.categories.some(c=>c.id===b.category)||Object.hasOwn(p.scores,b.category))fail('Tato kolonka není dostupná.');
      score(r,p,b.category);return;
    }
    fail('Neznámá akce.');
  }
  async function body(req){
    const chunks=[];let size=0;
    for await(const c of req){size+=c.length;if(size>4096)fail('Příliš velký požadavek.',413);chunks.push(c)}
    try{const b=JSON.parse(Buffer.concat(chunks).toString()||'{}');if(!b||Array.isArray(b)||typeof b!=='object')throw Error();return b}catch{fail('Neplatný požadavek.')}
  }
  const staticFiles={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/rules.js':'rules.js','/favicon.svg':'favicon.svg'};
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost'),route=url.pathname;
      if(route==='/healthz')return send(res,200,{ok:true});
      if(req.method==='GET'&&staticFiles[route]){
        const f=staticFiles[route];res.writeHead(200,{'Content-Type':mime[path.extname(f)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"});
        return res.end(await fs.readFile(path.join(__dirname,'public',f)));
      }
      if(req.method==='POST'&&route==='/api/session'){
        if(sessions.size>=3000)fail('Server je momentálně plný.',503);
        const b=await body(req),s={id:crypto.randomUUID(),token:token(),name:nameOf(b.name),lastSeen:Date.now(),room:null,online:true,clients:new Map([[clientId(req.headers['x-client-id']),{at:Date.now()}]]),closedClients:new Map()};
        sessions.set(s.token,s);byId.set(s.id,s);return send(res,201,{token:s.token,state:state(s)});
      }
      if(!route.startsWith('/api/'))return send(res,404,{error:'Nenalezeno.'});
      // A pagehide beacon cannot set an Authorization header; the opaque session
      // token is sent in its JSON body (never in a URL). It can only close its tab.
      if(req.method==='POST'&&route==='/api/disconnect'){
        const b=await body(req),s=sessions.get(String(b.token||''));
        if(!s)fail('Relace vypršela.',401);
        disconnect(s,clientId(b.clientId));return send(res,200,{ok:true});
      }
      const s=sessions.get(String(req.headers.authorization||'').replace(/^Bearer /,''));
      if(!s)fail('Relace vypršela. Připoj se znovu.',401);
      const id=clientId(req.headers['x-client-id']);
      if(req.method==='GET'&&route==='/api/state'){
        const lease=touch(s,id);
        if(Number(url.searchParams.get('rev'))!==revision||!url.searchParams.has('rev'))return send(res,200,state(s));
        if(waiters.size>500) return send(res,200,state(s));
        const w={finish(){clearTimeout(timer);waiters.delete(w);send(res,200,state(s))}};
        const timer=setTimeout(w.finish,pollMs);waiters.add(w);
        res.on('close',()=>{
          clearTimeout(timer);waiters.delete(w);
          // If the waiting HTTP request is cut off rather than answered,
          // mark that tab offline immediately. Ignore an older request if
          // this tab has already renewed its lease or submitted an action.
          if(!res.writableEnded&&s.clients.get(id)===lease){
            s.clients.delete(id);
            const changed=refreshPresence(s),r=getRoom(s);
            const pauseChanged=syncPause(r);
            if((changed&&r)||pauseChanged)notify();
          }
        });return;
      }
      if(req.method==='POST'&&route==='/api/action'){
        const b=await body(req);touch(s,id);action(s,b);notify();return send(res,200,state(s));
      }
      return send(res,404,{error:'Nenalezeno.'});
    }catch(e){if(!e.status)console.error(e);return send(res,e.status||500,{error:e.status?e.message:'Chyba serveru.'})}
  });
  const timer=setInterval(()=>{
    let changed=false,now=Date.now();
    for(const s of sessions.values())if(refreshPresence(s,now)&&s.room)changed=true;
    for(const [c,r] of rooms){
      // A paused match expires as a whole after the retention window, rather
      // than silently treating a disconnected player as having resigned.
      if(now-r.updated>ttl){for(const s of sessions.values())if(s.room===c)s.room=null;rooms.delete(c);changed=true;continue}
      if(syncPause(r,now))changed=true;
      if(r.phase==='game'&&!r.paused&&now>=r.deadline){
        const p=r.players.find(p=>p.id===r.turn);
        if(p){if(!r.rolls)roll(r);const available=Rules.categories.filter(c=>!Object.hasOwn(p.scores,c.id)).sort((a,b)=>b.score(r.dice)-a.score(r.dice));if(available.length)score(r,p,available[0].id);else advance(r)}
        changed=true;
      }
      if(r.phase==='lobby'){
        for(const p of [...r.players]){
          const s=[...sessions.values()].find(s=>s.id===p.id);
          if(s&&now-s.lastSeen>5*60000){leave(s);changed=true}
        }
      }
    }
    for(const [k,s] of sessions){if(now-s.lastSeen>ttl&&getRoom(s)?.phase!=='game'){leave(s);sessions.delete(k);byId.delete(s.id);changed=true}}
    if(changed)notify();
  },tickMs);
  timer.unref();server.on('close',()=>{clearInterval(timer);for(const w of [...waiters])w.finish()});
  return server;
}
if(require.main===module){const port=Number(process.env.PORT)||3000;createGameServer().listen(port,'0.0.0.0',()=>console.log('MiriDice listening on '+port))}
module.exports={createGameServer};
