'use strict';
// Smoke test for the browser script: a DOM/WebGL stub exercises all client code paths.
// It cannot validate real shader rendering or CSS; it catches runtime/DOM integration errors.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {N,SIZE,idx,pack,makeWorld}=require('./world'),C=require('./civilization'),D=require('./disasters'),K=require('./kingdoms');
class Classes{constructor(){this.s=new Set()}add(c){this.s.add(c)}remove(c){this.s.delete(c)}toggle(c,b){if(b===undefined)b=!this.s.has(c);b?this.s.add(c):this.s.delete(c);return b}contains(c){return this.s.has(c)}}
const uniforms={};const gl=new Proxy({}, {get(o,k){if(k==='getUniformLocation')return(_,name)=>name;if(k==='uniform1f'||k==='uniform3fv')return(name,value)=>{uniforms[name]=value;};if(k==='getShaderParameter'||k==='getProgramParameter')return()=>true;if(typeof k==='string'&&k.toUpperCase()===k)return 1;return()=>({})}});
const ctx=new Proxy({}, {get(o,k){if(k==='createImageData')return(w,h)=>({data:new Uint8ClampedArray(w*h*4)});return ()=>{}}});
const tags=[];
class El{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.classList=new Classes();this.style={};this.dataset={};this.children=[];this.handlers={};this.textContent='';this.hidden=false;this.width=180;this.height=180;tags.push(this)}
 append(...children){for(const c of children)c.parent=this;this.children.push(...children)}replaceChildren(...children){this.children=[];this.append(...children)}remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}setAttribute(k,v){this[k]=v}querySelector(){return new El()}getContext(t){return t==='webgl'?gl:ctx}addEventListener(k,f){this.handlers[k]=f}setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,width:180,height:180}}showModal(){this.open=true}close(){this.open=false}
}
const ids={};for(const m of fs.readFileSync(__dirname+'/public/index.html','utf8').matchAll(/id="([^"]+)"/g))ids[m[1]]=new El(m[1]==='scene'||m[1]==='map'?'canvas':'div');
ids.inspectBtn.className='tool';ids.inspectBtn.dataset.build='inspect';ids.demolishBtn.className='tool';ids.demolishBtn.dataset.build='demolish';
const document={getElementById:id=>ids[id]||null,createElement:t=>new El(t),body:new El('body'),querySelectorAll:s=>s==='.tool'?tags.filter(e=>e.className==='tool'):[],querySelector:()=>null};
const soundEvents=[],settings=new Map(),audioState={enabled:true,available:true,unlock:async()=>true,setEnabled:async v=>{audioState.enabled=v;return v;},setVisible(){},update:s=>soundEvents.push(['ambient',s.speed]),play:k=>soundEvents.push(['effect',k])};
const requests=[];let source,frame;class ES{constructor(){source=this;this.h={}}addEventListener(k,f){this.h[k]=f}close(){}emit(k,data){this.h[k]({data:JSON.stringify(data)})}}
const env={TerraformAudio:()=>audioState,document,window:{addEventListener(){}},innerWidth:1280,innerHeight:800,devicePixelRatio:1,EventSource:ES,fetch:(url,opt)=>{requests.push(JSON.parse(opt.body));return Promise.resolve({ok:true,json:async()=>({ok:true,buildingId:99})})},localStorage:{getItem:k=>settings.get(k)||null,setItem:(k,v)=>settings.set(k,v)},location:{search:'',href:'http://localhost:3000'},URL,URLSearchParams,history:{replaceState(){}},navigator:{},performance:{now:()=>2000},requestAnimationFrame:cb=>{frame=cb},setTimeout:()=>0,clearTimeout(){},confirm:()=>true,prompt(){},atob:s=>Buffer.from(s,'base64').toString('binary'),console};
(async()=>{
vm.runInNewContext(fs.readFileSync(__dirname+'/public/app.js','utf8'),env);
const w=makeWorld();const a=K.claim(w,'a'.repeat(48),'Alpha').kingdom,b=K.claim(w,'b'.repeat(48),'Beta').kingdom;
source.emit('hello',{id:'one',room:'ISLAND',kingdomId:a.id,token:'a'.repeat(48),auth:'secret'});
const snap=w=>({n:N,size:SIZE,seed:w.seed,h:pack(w.h),w:pack(w.w),volume:100,flow:true,speed:5,rain:w.rain,civil:C.serialize(w),weather:D.snapshot(w),strategy:K.snapshot(w),dayTime:w.dayTime,pings:[],players:[{id:'one',kingdomId:a.id,name:'Alpha',color:'#f4d38b',x:null,z:null,tool:'raise'}]});
C.economy(w);source.emit('state',snap(w));frame(1000);
assert.ok(ids.loading.classList.contains('done'));assert.equal(ids.townCount.textContent,0);
assert.ok(soundEvents.some(e=>e[0]==='ambient'));
ids.soundBtn.onclick();await Promise.resolve();assert.equal(ids.soundBtn['aria-pressed'],'false');assert.equal(settings.get('terraformSound'),'off');
ids.soundBtn.onclick();await Promise.resolve();assert.equal(ids.soundBtn['aria-pressed'],'true');assert.equal(settings.get('terraformSound'),'on');
ids.buildTab.onclick();assert.equal(ids.buildTools.hidden,false);assert.equal(ids.buildList.children.length,12);
w.h.fill(2);w.w.fill(0);w.springs=[];
for(let z=20;z<=30;z++)for(let x=14;x<=24;x++){w.h[idx(x,z)]=0;w.w[idx(x,z)]=1.5;}
const create=(type,x,z,owner=a.id)=>{let r=C.build(w,type,x,z,owner);assert.ok(r.ok,type+':'+r.error);return r.building};
const s=create('settlement',31,25);
for(const [type,x,z] of [['pump',26.5,22],['farm',37,25],['wind',33,32],['solar',43,32],['fish',26.5,28],['hydro',21,24],['hub',47,40],['warehouse',42,43],['greenhouse',39,35],['battery',47,47],['monument',54,37]])create(type,x,z);
const foreign=create('settlement',65,55,b.id);a.peak=80;C.economy(w);K.tick(w);source.emit('state',snap(w));frame(1400);
assert.equal(ids.townCount.textContent,1);assert.equal(ids.population.textContent,8);assert.equal(ids.towns.children.length,1);
assert.equal(ids.milestoneText.textContent,'Vývoj dokončen');assert.ok(soundEvents.some(e=>e[1]==='level'));
source.emit('notice',{message:'Obchod proběhl',sound:'trade'});assert.ok(soundEvents.some(e=>e[1]==='trade'));
ids.townFilter.onclick();assert.equal(ids.towns.children.length,2);
ids.towns.children[1].onclick();assert.equal(ids.renameDetail.hidden,true);assert.equal(ids.removeDetail.hidden,true);assert.equal(ids.tradeDetail.hidden,false);
ids.tradeDetail.onclick();assert.equal(ids.tradeDialog.open,true);ids.tradeGive.value='water';ids.tradeWant.value='food';ids.tradeAmount.value='2';ids.tradeRequest.value='1';await ids.offerSend.onclick();assert.equal(requests.at(-1).type,'tradeOffer');assert.equal(requests.at(-1).target,foreign.id);
const offer=K.offer(w,b,{source:foreign.id,target:s.id,give:'water',amount:2,want:'food',request:1});assert.ok(offer.ok,offer.error);source.emit('state',snap(w));assert.equal(ids.tradeCount.textContent,1);assert.equal(ids.tradeOffers.children.length,1);ids.tradeOffers.children[0].children[2].children[0].onclick();assert.equal(requests.at(-1).type,'tradeReply');
ids.tradeDialog.close();ids.townFilter.onclick();
ids.towns.children[0].onclick();assert.equal(ids.inspector.hidden,false);assert.equal(ids.detailName.textContent,s.name);frame(1500);
ids.renameDetail.onclick();assert.equal(ids.renameDialog.open,true);ids.townName.value='Test town';await ids.renameSave.onclick();assert.equal(requests.at(-1).type,'rename');assert.equal(ids.renameDialog.open,false);
ids.pingBtn.onclick();ids.map.onclick({clientX:80,clientY:100});assert.equal(requests.at(-1).type,'ping');
ids.networkBtn.onclick();assert.equal(ids.rain,undefined);assert.equal(ids.flow,undefined);ids.roomBtn.onclick();ids.disastersToggle.onclick();assert.equal(requests.at(-1).type,'disasters');assert.equal(requests.at(-1).enabled,false);D.setEnabled(w,false);source.emit('state',snap(w));assert.equal(ids.disastersState.textContent,'Vypnuto');ids.disastersToggle.onclick();assert.equal(requests.at(-1).enabled,true);D.setEnabled(w,true);source.emit('state',snap(w));assert.equal(ids.disastersState.textContent,'Zapnuto');ids.roomDialog.close();
ids.removeDetail.onclick();await Promise.resolve();assert.equal(requests.at(-1).type,'demolish');
C.demolish(w,s.id);C.economy(w);source.emit('state',snap(w));frame(2000);assert.equal(ids.towns.children.length,0);assert.equal(ids.inspector.hidden,true);
// Advance the render clock through a night and a day, including emissive window paths.
w.dayTime=0;C.economy(w);source.emit('state',snap(w));for(let i=0;i<24;i++)frame(2100+i*50);
assert.ok(uniforms.uNight>.8,'night lighting');
assert.ok(uniforms.uLight[0]>=.45&&uniforms.uLight[1]>=.55&&uniforms.uLight[2]>=.77,'brighter moonlight');
assert.ok(uniforms.uLight[0]<.8&&uniforms.uLight[2]>uniforms.uLight[0],'night remains visibly different from day');
assert.ok(uniforms.uFog[0]>=.12&&uniforms.uFog[1]>=.17,'brighter night sky and fog');
w.dayTime=.5;C.economy(w);source.emit('state',snap(w));for(let i=0;i<30;i++)frame(3400+i*50);
assert.ok(uniforms.uNight<.1,'day lighting');
assert.ok(Array.from(uniforms.uLight).every(v=>v>.97),'daylight unchanged');
D.start(w,'volcano',{x:50,z:45});source.emit('state',snap(w));frame(5000);
assert.equal(ids.disasterNotice.hidden,false);assert.ok(ids.disasterTitle.textContent.includes('Sopečná'));assert.equal(ids.disasterFocus.hidden,false);ids.disasterFocus.onclick();
w.simTime+=13;D.tick(w);source.emit('state',snap(w));frame(5100);assert.ok(w.lava.some(x=>x>0));assert.equal(ids.disasterTitle.textContent,'Sopečná erupce');
D.start(w,'tsunami',{side:1});w.simTime+=14;D.tick(w);source.emit('state',snap(w));frame(5200);assert.ok(ids.disasterTitle.textContent.includes('Tsunami'));ids.disasterFocus.onclick();
D.start(w,'rain');w.simTime+=6;D.tick(w);source.emit('state',snap(w));frame(5300);assert.equal(ids.disasterFocus.hidden,true);assert.ok(document.body.classList.contains('rainy'));
w.simTime+=60;D.tick(w);source.emit('state',snap(w));frame(5400);assert.equal(ids.disasterNotice.hidden,true);assert.ok(!document.body.classList.contains('rainy'));
D.start(w,'drought');w.simTime+=16;D.tick(w);source.emit('state',snap(w));frame(5500);assert.equal(ids.disasterTitle.textContent,'Sucho');assert.ok(document.body.classList.contains('drought'));assert.ok(ids.disasterFocus.hidden);
D.setEnabled(w,false);source.emit('state',snap(w));assert.ok(!document.body.classList.contains('drought'));assert.ok(ids.disasterNotice.hidden);assert.equal(ids.disastersState.textContent,'Vypnuto');
ids.reset.onclick();assert.equal(requests.at(-1).type,'reset');
assert.ok(soundEvents.some(e=>e[1]==='warning'));assert.ok(soundEvents.some(e=>e[1]==='volcano'));assert.ok(soundEvents.some(e=>e[1]==='tsunami'));assert.ok(soundEvents.some(e=>e[1]==='drought'));
console.log('PASS: client startup, sound toggle and events, all twelve building models, civilization filtering and ownership, barter dialog, WebGL drawing path, construction menu, population, inspection, renaming, demolition, network display, pings, day/night lighting, all four hazard visual paths, shared hazard switch and world controls (mock DOM/WebGL).');
})().catch(e=>{console.error(e);process.exitCode=1;});
