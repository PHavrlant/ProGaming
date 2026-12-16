'use strict';
(()=>{
const $=id=>document.getElementById(id);
const canvas=$('scene'),gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
if(!gl){$('lobby').hidden=true;$('loading').classList.remove('done');$('loading').querySelector('h2').textContent='WebGL není dostupné';$('loading').querySelector('p').textContent='Zkus prohlížeč s hardwarovou akcelerací.';return;}
const N=109,S=N-1,I=(x,z)=>z*N+x;
const OVERVIEW_DISTANCE=155,MAX_DISTANCE=236;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const hash=(x,z)=>{let v=Math.sin(x*127.1+z*311.7)*43758.5453;return v-Math.floor(v)};
const rgb=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
const sun=norm([-0.7,1.35,-.65]);
const vert=`
attribute vec3 aPos;attribute vec3 aCol;attribute float aDepth;
uniform mat4 uVP;uniform vec3 uEye;
varying mediump vec3 vPos;varying mediump vec3 vCol;varying mediump float vDepth;varying mediump float vRange;
void main(){vPos=aPos;vCol=aCol;vDepth=aDepth;vRange=distance(aPos,uEye);gl_Position=uVP*vec4(aPos,1.);}
`;
const frag=`
precision mediump float;
varying mediump vec3 vPos;varying mediump vec3 vCol;varying mediump float vDepth;varying mediump float vRange;
uniform float uTime;uniform int uMode;uniform float uWaterMin;uniform vec3 uLight;uniform vec3 uFog;uniform float uNight;
void main(){
 vec3 col=vCol;float alpha=1.;
 if(uMode==1){
  if(vDepth<uWaterMin)discard;
  float wave=sin(vPos.x*1.7+vPos.z*.8+uTime*1.5)*sin(vPos.z*1.3-vPos.x*.4-uTime*1.1);
  float wave2=sin(vPos.x*.6-vPos.z*1.2+uTime*.9);
  float deep=smoothstep(.03,3.,vDepth);
  col=mix(vec3(.29,.81,.76),vec3(.055,.37,.49),deep)+wave*.025+wave2*.016;
  float shimmer=pow(max(0.,wave),9.)*.075;
  col+=shimmer;
  col=mix(vec3(.81,.96,.83),col,smoothstep(uWaterMin,.20,vDepth));
  alpha=mix(.73,.91,deep);
 }
 if(uMode==2){float wave=sin(vPos.x*.24+vPos.z*.5+uTime*.85)*sin(vPos.z*.41-vPos.x*.19-uTime*.66);col=vec3(.12,.48,.58)+wave*.016;}
 float fog=smoothstep(152.,338.,vRange);
 if(uMode==2)fog=smoothstep(118.,292.,vRange);
 if(uMode==3||uMode==4||uMode==5)fog=0.;
 if(uMode==5){
  if(vDepth<.009)discard;
  float veins=sin(vPos.x*3.1+vPos.z*2.7+uTime*2.4)*sin(vPos.z*4.2-vPos.x*1.1-uTime*1.1);
  float heat=smoothstep(.01,.38,vDepth);
  col=mix(vec3(.39,.075,.025),vec3(1.,.51,.075),clamp(heat*.8+veins*.22,0.,1.));
  col+=max(0.,veins)*vec3(.10,.055,.015);
 }else if(uMode==4){alpha=uNight;}
 else if(uMode!=3){col*=uLight;}
 gl_FragColor=vec4(mix(col,uFog,fog*.85),alpha);
}
`;
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
const aPos=gl.getAttribLocation(program,'aPos'),aCol=gl.getAttribLocation(program,'aCol'),aDepth=gl.getAttribLocation(program,'aDepth'),uVP=gl.getUniformLocation(program,'uVP'),uEye=gl.getUniformLocation(program,'uEye'),uTime=gl.getUniformLocation(program,'uTime'),uMode=gl.getUniformLocation(program,'uMode'),uWaterMin=gl.getUniformLocation(program,'uWaterMin'),uLight=gl.getUniformLocation(program,'uLight'),uFog=gl.getUniformLocation(program,'uFog'),uNight=gl.getUniformLocation(program,'uNight');
const buffers={terrain:gl.createBuffer(),water:gl.createBuffer(),trees:gl.createBuffer(),ocean:gl.createBuffer(),marks:gl.createBuffer(),buildings:gl.createBuffer(),people:gl.createBuffer(),wheels:gl.createBuffer(),lava:gl.createBuffer(),lights:gl.createBuffer(),effects:gl.createBuffer()};
const counts={};
function upload(name,data){gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),name==='ocean'?gl.STATIC_DRAW:gl.DYNAMIC_DRAW);counts[name]=data.length/7}
function draw(name,mode){if(!counts[name])return;gl.bindBuffer(gl.ARRAY_BUFFER,buffers[name]);gl.enableVertexAttribArray(aPos);gl.enableVertexAttribArray(aCol);gl.enableVertexAttribArray(aDepth);gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(aCol,3,gl.FLOAT,false,28,12);gl.vertexAttribPointer(aDepth,1,gl.FLOAT,false,28,24);gl.uniform1i(uMode,mode);gl.drawArrays(gl.TRIANGLES,0,counts[name]);}
const push=(arr,p,c,d=0)=>arr.push(...p,...c,d);
function triangle(arr,a,b,c,color,shade=true){let n=norm(cross(sub(b,a),sub(c,a)));if(n[1]<0&&shade)n=mul(n,-1);const l=shade?(.64+.36*Math.max(0,dot(n,sun))):1;const cl=color.map(x=>Math.min(1,x*l));push(arr,a,cl);push(arr,b,cl);push(arr,c,cl);}
const lo=rgb('c5b88b'),grass=rgb('80a86a'),green=rgb('638c58'),high=rgb('829385'),rock=rgb('9ba49e'),snow=rgb('e5e9d8'),bed=rgb('668672');
function groundColor(y,slope,rand,wet){let c;
 if(y<-.35)c=mix(bed,lo,clamp((y+3)/2.65,0,1));
 else if(y<.75)c=mix(lo,grass,clamp((y+.35)/1.1,0,1));
 else if(y<4.2)c=mix(grass,green,(y-.75)/3.45);
 else if(y<8.5)c=mix(green,high,(y-4.2)/4.3);
 else c=mix(rock,snow,clamp((y-8.5)/4,0,1));
 c=mix(c,rock,clamp((slope-.33)*1.15,0,.68));if(wet>.12&&y>0)c=mix(c,bed,.22);
 return c.map(v=>clamp(v*(.9+rand*.19),0,1));
}
let heights=null,water=null,state=null,playerId=null,sessionAuth=null,kingdomId=null,connected=false,events=null;
let lava=new Float32Array(N*N),scorch=new Uint8Array(N*N),hazardSignature='',dayDisplay=null;
function updateHazard(cells){
 lava.fill(0);scorch.fill(0);
 for(const [i,l,s] of cells){lava[i]=l/100;scorch[i]=s||0;}
}
function climate(dt){
 const target=state?.civil.stats.dayTime??.27;
 if(dayDisplay===null)dayDisplay=target;
 let dif=(target-dayDisplay+1.5)%1-.5;dayDisplay=(dayDisplay+dif*Math.min(1,dt*5)+1)%1;
 const altitude=Math.sin((dayDisplay-.25)*Math.PI*2);
 const day=clamp((altitude+.13)/.60,0,1),twilight=clamp(1-Math.abs(altitude)/.35,0,1)*.84;
 const night=1-day;
 const light=mix(mix([.46,.56,.78],[1,1,1],day),[.97,.69,.49],twilight);
 const sky=mix(mix([.13,.18,.29],[.61,.78,.79],day),[.77,.48,.34],twilight*.72);
 return {light,sky,night};
}
function heightAt(x,z,withWater=false){
 if(!heights)return 0;
 x=clamp(x,0,S-.00001);z=clamp(z,0,S-.00001);
 const X=Math.floor(x),Z=Math.floor(z),fx=x-X,fz=z-Z,ii=I(X,Z);
 const get=i=>heights[i]+(withWater?Math.max(0,water[i]||0):0);
 const a=get(ii),b=get(ii+1),c=get(ii+N),d=get(ii+N+1);
 return (fx+fz<=1)?a+fx*(b-a)+fz*(c-a):d+(1-fx)*(c-d)+(1-fz)*(b-d);
}
function depthAt(x,z){return Math.max(0,heightAt(x,z,true)-heightAt(x,z));}
function cone(arr,x,y,z,rad,h,c,seed,n=6){
 const tip=[x,y+h,z],pts=[];
 for(let k=0;k<n;k++){let a=k*2*Math.PI/n+seed;pts.push([x+Math.cos(a)*rad,y,z+Math.sin(a)*rad]);}
 for(let k=0;k<n;k++){const a=pts[k],b=pts[(k+1)%n];const shade=.72+.3*Math.max(0,Math.cos(k*2*Math.PI/n+seed+2.1));triangle(arr,a,tip,b,c.map(q=>q*shade),false);}
}
function tree(arr,x,y,z,s,seed){
 const wood=rgb('78654a'),dark=rgb(seed>.5?'365e4d':'416a45'),light=rgb(seed>.5?'57835f':'6f995f');
 cone(arr,x,y,z,.105*s,.9*s,wood,seed,5);
 cone(arr,x,y+.31*s,z,.55*s,1.05*s,dark,seed,5);
 cone(arr,x,y+.71*s,z,.44*s,1.02*s,mix(dark,light,.45),seed+.27,5);
 cone(arr,x,y+1.15*s,z,.31*s,.82*s,light,seed+.1,5);
}

function quad(arr,a,b,c,d,col,shade=true){triangle(arr,a,b,c,col,shade);triangle(arr,a,c,d,col,shade)}
function block(arr,x,y,z,sx,sy,sz,col){
 const a=[x-sx/2,y,z-sz/2],b=[x+sx/2,y,z-sz/2],c=[x+sx/2,y,z+sz/2],d=[x-sx/2,y,z+sz/2];
 const A=add(a,[0,sy,0]),B=add(b,[0,sy,0]),C=add(c,[0,sy,0]),D=add(d,[0,sy,0]);
 quad(arr,A,B,C,D,col);quad(arr,a,b,B,A,col);quad(arr,b,c,C,B,col);quad(arr,c,d,D,C,col);quad(arr,d,a,A,D,col);
}
function cottage(arr,x,y,z,scale,roofColor){
 const wall=rgb('dfd1a7'),wood=rgb('76664b'),s=scale;
 block(arr,x,y,z,1.35*s,.18*s,1.42*s,rgb('908e7d'));
 block(arr,x,y+.18*s,z,1.17*s,.92*s,1.23*s,wall);
 const by=y+1.04*s,top=by+.73*s,dx=.77*s,dz=.79*s;
 const a=[x-dx,by,z-dz],b=[x+dx,by,z-dz],c=[x+dx,by,z+dz],d=[x-dx,by,z+dz],e=[x,top,z-dz],f=[x,top,z+dz];
 quad(arr,a,e,f,d,roofColor);quad(arr,e,b,c,f,roofColor);triangle(arr,a,b,e,roofColor);triangle(arr,d,f,c,roofColor);
 block(arr,x,y+.18*s,z+.624*s,.25*s,.54*s,.025*s,wood);
 block(arr,x-.34*s,y+.65*s,z+.624*s,.22*s,.25*s,.03*s,rgb('305b61'));
 block(arr,x+.34*s,y+.65*s,z+.624*s,.22*s,.25*s,.03*s,rgb('305b61'));
 block(arr,x+.39*s,by+.23*s,z-.34*s,.19*s,.59*s,.22*s,rgb('9b7962'));
}
function oceanMesh(){
 const a=[],c=rgb('408a9a'),y=-.035;
 const rect=(x,z,X,Z)=>{triangle(a,[x,y,z],[x,y,Z],[X,y,z],c,false);triangle(a,[X,y,z],[x,y,Z],[X,y,Z],c,false)};
 rect(-320,-320,0,420);rect(S,-320,420,420);rect(0,-320,S,0);rect(0,S,S,420);
 upload('ocean',a);
}
oceanMesh();
const cam={x:S/2,z:S/2,y:2,dist:OVERVIEW_DISTANCE,yaw:.71,pitch:.83};
let view={eye:[0,0,0],right:[1,0,0],up:[0,1,0],forward:[0,0,-1],aspect:1,fov:42*Math.PI/180,vp:null};
function perspective(fov,a,n,f){let s=1/Math.tan(fov/2);return [s/a,0,0,0,0,s,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]}
function matMul(a,b){const r=new Array(16).fill(0);for(let c=0;c<4;c++)for(let row=0;row<4;row++)for(let k=0;k<4;k++)r[c*4+row]+=a[k*4+row]*b[c*4+k];return r}
function camera(){
 const eye=[cam.x+Math.sin(cam.yaw)*Math.cos(cam.pitch)*cam.dist,cam.y+Math.sin(cam.pitch)*cam.dist,cam.z+Math.cos(cam.yaw)*Math.cos(cam.pitch)*cam.dist];
 const forward=norm(sub([cam.x,cam.y,cam.z],eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
 const vm=[right[0],up[0],-forward[0],0,right[1],up[1],-forward[1],0,right[2],up[2],-forward[2],0,-dot(right,eye),-dot(up,eye),dot(forward,eye),1];
 const aspect=canvas.width/canvas.height;
 view={eye,right,up,forward,aspect,fov:42*Math.PI/180,vp:matMul(perspective(42*Math.PI/180,aspect,.1,600),vm)};
}
function resize(){const d=Math.min(devicePixelRatio||1,mobileLayout()?1.35:2);const w=Math.round(innerWidth*d),h=Math.round(innerHeight*d);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}}
function rayPick(px,py){
 if(!heights)return null;
 const x=px/innerWidth*2-1,y=1-py/innerHeight*2,t=Math.tan(view.fov/2);
 const dir=norm(add(view.forward,add(mul(view.right,x*t*view.aspect),mul(view.up,y*t))));
 let prev=null;
 for(let l=0;l<cam.dist+180;l+=.40){const p=add(view.eye,mul(dir,l));if(p[0]<0||p[0]>S||p[2]<0||p[2]>S){prev=null;continue;}const diff=p[1]-heightAt(p[0],p[2],true);
  if(diff<=0){let a=prev??Math.max(0,l-.4),b=l;for(let k=0;k<9;k++){const mid=(a+b)/2,q=add(view.eye,mul(dir,mid));if(q[1]>heightAt(q[0],q[2],true))a=mid;else b=mid;}const q=add(view.eye,mul(dir,b));return {x:clamp(q[0],0,S),z:clamp(q[2],0,S)};}prev=l;
 }
 return null;
}
function project(p){const m=view.vp,v=[p[0],p[1],p[2],1],q=[0,0,0,0];for(let row=0;row<4;row++)for(let col=0;col<4;col++)q[row]+=m[col*4+row]*v[col];if(q[3]<=0)return null;return [(q[0]/q[3]+1)*innerWidth/2,(1-q[1]/q[3])*innerHeight/2]}
function ring(arr,x,z,r,c,width=.11){
 for(let k=0;k<64;k++){let a=k*Math.PI/32,b=(k+1)*Math.PI/32;let p=(theta,rad)=>{const xx=clamp(x+Math.cos(theta)*rad,0,S),zz=clamp(z+Math.sin(theta)*rad,0,S);return [xx,heightAt(xx,zz,true)+.1,zz]};const A=p(a,r-width),B=p(b,r-width),C=p(a,r+width),D=p(b,r+width);triangle(arr,A,B,C,c,false);triangle(arr,C,B,D,c,false);}
}
const terrainTools=[
 ['raise','Zvýšit','Zvedá půdu a vytváří kopce, hráze a ostrovy.','⛰'],
 ['lower','Snížit','Vyhlubuje údolí, koryta řek a jezerní pánve.','⤓'],
 ['smooth','Vyhladit','Zjemňuje sousední výšky a odstraňuje ostré hrany.','≈'],
 ['flatten','Zarovnat','Srovnává terén na výšku místa, kde začneš tah.','▤'],
 ['water','Přidat vodu','Nalévá vodu, která teče do všech nižších míst.','◈'],
 ['drain','Odsát vodu','Odebírá vodu z jezer, řek i zatopené krajiny.','◌']
];
const structures={
 settlement:{name:'Osada',icon:'⌂',r:2.1,desc:'8 obyvatel. Potřebují vodu, jídlo a energii. Nové domy vznikají samy.'},
 farm:{name:'Pole',icon:'▦',r:2.35,desc:'Rovná, suchá půda. Ze zásobovací sítě čerpá vodu a vyrábí jídlo.'},
 pump:{name:'Vodárna',icon:'◈',r:1.2,desc:'Na suché půdě do 4 m od vody. Spotřebuje elektřinu a čerpá skutečnou vodu.'},
 hydro:{name:'Vodní elektrárna',icon:'⚙',r:1.65,desc:'Umísti k tekoucí vodě. Výkon závisí na skutečném průtoku, ne na hloubce jezera.'},
 wind:{name:'Větrná elektrárna',icon:'✣',r:1.15,desc:'Doplňkový zdroj energie. Na kopcích vyrábí více, i v noci.'},
 solar:{name:'Solární panely',icon:'▥',r:1.7,desc:'Doplňkový zdroj přes den; v noci nevyrábí a za deště slábne.'},
 fish:{name:'Rybářství',icon:'⌁',r:1.45,desc:'Na břehu do 4 m od hlubší vody. Produkuje jídlo bez zavlažování.'},
 hub:{name:'Zásobovací centrum',icon:'⬡',r:1.55,desc:'Prodlouží spojení sítě z 15 na 25 m a zvýší společnou zásobní kapacitu.'},
 warehouse:{name:'Velký sklad',icon:'▣',r:1.65,desc:'Přidá síti kapacitu 110 vody a 110 jídla.'},
 greenhouse:{name:'Skleník',icon:'▧',r:1.9,desc:'Vyšší sklizeň za mírnou spotřebu vody.'},
 battery:{name:'Akumulátor',icon:'▮',r:1.45,desc:'Uloží dalších 190 jednotek energie v síti.'},
 monument:{name:'Monument',icon:'◭',r:1.7,desc:'Zvýší obnovu many o 0,75 za sekundu (nejvýše tři monumenty).'}
};
const COST={settlement:18,farm:10,pump:12,hydro:16,wind:12,solar:10,fish:10,hub:15,warehouse:20,greenhouse:26,battery:24,monument:42};
const TIERS=[{level:1,threshold:0,name:'Osadníci',unlocks:[]},{level:2,threshold:20,name:'Obec',unlocks:['warehouse']},{level:3,threshold:40,name:'Město',unlocks:['greenhouse','battery']},{level:4,threshold:80,name:'Civilizace',unlocks:['monument']}];
const REQUIRED={warehouse:2,greenhouse:3,battery:3,monument:4};
const RES=['water','food','energy'],resNames={water:'Voda',food:'Jídlo',energy:'Energie'},resColors={water:rgb('74dce0'),food:rgb('b5db88'),energy:rgb('f0cd82')};
let selected='raise',mode='terrain',radius=4,power=1,selectedBuild='settlement',selectedId=null,networkVisible=true,pingArmed=false,hover=null,mouse=[0,0],painting=false,rotating=false,flatTarget=0,keys=new Set(),lastCursor=0,lastPaint=0,lastFrame=0,lastRotate=[0,0],touches=new Map(),gesture=null;
let structuresMap=new Map();
function allBuildings(){return state?.civil?.buildings||[]}
function kingdoms(){return state?.strategy?.kingdoms||[]}
function kingdom(id){return kingdoms().find(k=>k.id===id)}
function myKingdom(){return kingdom(kingdomId)}
function mine(b){return b&&(b.owner===kingdomId||(kingdomId===null&&b.owner==null))}
function ownerColor(b){return kingdom(b.owner)?.color||'#e3c48e'}
function ownerName(b){return kingdom(b.owner)?.name||'Neobsazená civilizace'}
function price(type){return type==='settlement'&&(myKingdom()?.settlements||0)>0?35:COST[type]||0}
function restriction(type){
 const k=myKingdom();if(!k)return '';
 const need=REQUIRED[type]||1;if(k.level<need)return 'Odemkne se: '+TIERS[need-1].threshold+' obyvatel';
 if(type==='settlement'&&k.settlements>0&&k.peak<k.settlements*20)return 'Další osada: '+k.settlements*20+' obyvatel';
 if(k.buildings>=72)return 'Limit 72 staveb';
 if(k.mana+0.001<price(type))return 'Nedostatek many';
 return '';
}
function allSprings(){return state?.civil?.springs||[]}
function buildingById(id){return structuresMap.get(id)}
function selectedBuilding(){return buildingById(selectedId)}
function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
function localSample(x,z,r){
 let min=Infinity,max=-Infinity,d=0,hi=0,c=0;
 for(let Z=Math.max(0,Math.floor(z-r));Z<=Math.min(S,Math.ceil(z+r));Z++)for(let X=Math.max(0,Math.floor(x-r));X<=Math.min(S,Math.ceil(x+r));X++){
  if(Math.hypot(X-x,Z-z)>r)continue;const i=I(X,Z);min=Math.min(min,heights[i]);max=Math.max(max,heights[i]);d+=water[i];hi=Math.max(hi,water[i]);c++;
 }
 return {height:heightAt(x,z),slope:c?max-min:0,depth:d/Math.max(1,c),maxDepth:hi};
}
function localHeat(x,z,r){let heat=0;for(let Z=Math.max(0,Math.floor(z-r));Z<=Math.min(S,Math.ceil(z+r));Z++)for(let X=Math.max(0,Math.floor(x-r));X<=Math.min(S,Math.ceil(x+r));X++)if(Math.hypot(X-x,Z-z)<=r)heat=Math.max(heat,lava[I(X,Z)]);return heat;}
function preview(p,type){
 if(!p||!structures[type])return {valid:false,text:'Vyber místo'};
 const denied=restriction(type);if(denied)return {valid:false,text:denied};
 const r=structures[type].r,s=localSample(p.x,p.z,r);
 if(p.x<3||p.x>S-3||p.z<3||p.z>S-3)return {valid:false,text:'Okraj mapy'};
 if(allBuildings().some(b=>distance(p,b)<r+structures[b.type].r+.55||(type==='settlement'&&b.type==='settlement'&&distance(p,b)<12)||(b.houses||[]).some(h=>distance(p,h)<r+.75)))return {valid:false,text:'Zastavěné místo'};
 if(localHeat(p.x,p.z,r)>.035)return {valid:false,text:'Horká láva'};
 if(type!=='hydro'&&(s.height<.05||s.depth>.18||s.maxDepth>.45))return {valid:false,text:'Potřebuje suchou půdu'};
 if(type==='settlement'&&s.slope>1.8||['farm','greenhouse'].includes(type)&&s.slope>1.35||!['settlement','farm','greenhouse','hydro'].includes(type)&&s.slope>2.65)return {valid:false,text:'Zarovnej terén'};
 return {valid:true,text:'Postavit za '+price(type)+' many'};
}
function nearestBuilding(p){let best=null,min=Infinity;for(const b of allBuildings()){
 const d=distance(p,b),house=(b.houses||[]).some(h=>distance(p,h)<1.1);if((d<structures[b.type].r+1||house)&&d<min){best=b;min=d;}
 }return best}
function treeClear(x,z){
 for(const b of allBuildings()){if(Math.hypot(x-b.x,z-b.z)<structures[b.type].r+.75)return false;for(const h of b.houses||[])if(Math.hypot(x-h.x,z-h.z)<1.15)return false;}
 return !allSprings().some(p=>Math.hypot(x-p.x,z-p.z)<1.5);
}
function terrainMesh(){
 const t=[],w=[],trees=[],hot=[],waterMin=.006;
 for(let z=0;z<S;z++)for(let x=0;x<S;x++){
  const ids=[I(x,z),I(x+1,z),I(x,z+1),I(x+1,z+1)];
  const ps=ids.map((i,k)=>[x+(k%2),heights[i],z+(k>=2?1:0)]);
  for(const [a,b,c] of [[0,2,1],[1,2,3]]){
   const n=norm(cross(sub(ps[b],ps[a]),sub(ps[c],ps[a]))),y=(ps[a][1]+ps[b][1]+ps[c][1])/3,wet=(water[ids[a]]+water[ids[b]]+water[ids[c]])/3;
   const ash=(scorch[ids[a]]+scorch[ids[b]]+scorch[ids[c]])/(3*255);
   triangle(t,ps[a],ps[b],ps[c],mix(groundColor(y,1-n[1],hash(x*2+a,z),wet),rgb('403b37'),Math.min(.92,ash*1.5)));
   if(Math.max(lava[ids[a]],lava[ids[b]],lava[ids[c]])>.009){for(const k of [a,b,c]){const p=ps[k].slice();p[1]+=lava[ids[k]]+.035;push(hot,p,[1,.3,.04],lava[ids[k]]);}}
   if(Math.max(water[ids[a]],water[ids[b]],water[ids[c]])>waterMin){for(const k of [a,b,c]){const p=ps[k].slice();p[1]+=water[ids[k]]+.025;push(w,p,[.2,.6,.7],water[ids[k]]);}}
  }
 }
 for(let z=2;z<S-1;z+=2)for(let x=2;x<S-1;x+=2){
  const rr=hash(x+42,z+100),xx=x+hash(x,z)*1.1-.55,zz=z+hash(z,x)*1.1-.55,y=heightAt(xx,zz);
  const slope=Math.max(Math.abs(heightAt(xx+.6,zz)-y),Math.abs(heightAt(xx,zz+.6)-y));
  if(scorch[I(Math.round(xx),Math.round(zz))]>55||rr<.74||y<1.1||y>9.6||depthAt(xx,zz)>.16||slope>.65||!treeClear(xx,zz))continue;
  tree(trees,xx,y,zz,.68+hash(x+1,z+8)*.76,hash(z+17,x));
 }
 upload('terrain',t);upload('water',w);upload('trees',trees);upload('lava',hot);
}
function patch(arr,x,z,sx,sz,c,yOffset=.07){
 for(let q=0;q<2;q++)for(let k=0;k<2;k++){
  const a=x-sx/2+k*sx/2,b=z-sz/2+q*sz/2,X=a+sx/2,Z=b+sz/2;
  const p=(u,v)=>[u,heightAt(u,v)+yOffset,v];quad(arr,p(a,b),p(X,b),p(X,Z),p(a,Z),c,false);
 }
}
function model(arr,b){
 const x=b.x,z=b.z,y=heightAt(x,z),alive=b.health>12;
 const faction=rgb(ownerColor(b).slice(1)),roof=alive?mix(rgb('b68a5e'),faction,.65):rgb('746b60'),stone=rgb('a9ad96'),dark=rgb('40554b'),wood=rgb('9a7045');
 switch(b.type){
 case 'settlement':
  block(arr,x,y,z,1.9,.26,1.9,stone);cottage(arr,x,y+.23,z,1.55,roof);
  block(arr,x+.6,y+1.6,z,.13,1.15,.13,wood);
  triangle(arr,[x+.6,y+2.7,z],[x+1.45,y+2.47,z],[x+.6,y+2.2,z],faction,false);
  for(const h of b.houses||[]){const hc=mix(roof,rgb('6d8070'),hash(h.x,b.id)*.5);cottage(arr,h.x,heightAt(h.x,h.z),h.z,.84,hc);}break;
 case 'farm':
  patch(arr,x,z,4.0,4.0,rgb('8b6a48'));
  for(let i=0;i<5;i++){
   const X=x-1.6+i*.8;patch(arr,X,z,.36,3.8,rgb('b58f59'),.09);
   for(let j=0;j<5;j++){const Z=z-1.6+j*.8,H=heightAt(X,Z);cone(arr,X,H+.08,Z,.23,.28+.16*clamp(b.output/4.7,0,1),alive?rgb('91b75d'):rgb('a28d63'),i+j,5);}
  }break;
 case 'pump':
  block(arr,x,y,z,1.8,.22,1.65,stone);block(arr,x-.18,y+.22,z,1.22,1.05,1.14,rgb('c6c7ad'));block(arr,x-.18,y+1.26,z,1.4,.15,1.35,dark);
  block(arr,x+.65,y+.3,z,.52,.7,.56,rgb('609aa4'));cone(arr,x+.65,y+.95,z,.37,.31,rgb('8fced3'),.3,6);
  block(arr,x+.92,y+.24,z,.46,.24,.22,rgb('a0dbd9'));break;
 case 'hydro':
  {const angle=b.flowAngle||0,px=-Math.sin(angle),pz=Math.cos(angle);
   const bx=x+px*1.35,bz=z+pz*1.35,by=heightAt(bx,bz);cottage(arr,bx,by,bz,.88,rgb('6a7c74'));
   for(const side of [-.9,.9]){const tx=x+px*side,tz=z+pz*side,ty=heightAt(tx,tz);block(arr,tx,ty,tz,.26,1.25,.26,stone);}
  }break;
 case 'wind':
  block(arr,x,y,z,.95,.18,.95,stone);cone(arr,x,y+.18,z,.23,3.65,rgb('e0e1ce'),.3,7);
  block(arr,x,y+3.45,z,.31,.32,.49,rgb('e6dec1'));break;
 case 'solar':
  for(const dx of [-.72,.72]){
   block(arr,x+dx,y,z,.13,.43,.13,stone);
   const x0=x+dx-.63,x1=x+dx+.63,z0=z-.83,z1=z+.83;
   const a=[x0,y+.95,z0],c=[x1,y+.95,z0],d=[x1,y+.40,z1],e=[x0,y+.40,z1];quad(arr,a,c,d,e,rgb('3d607c'),false);
   for(let j=1;j<=3;j++){const f=j/4,za=z0+(z1-z0)*f,yy=y+.95-.55*f;quad(arr,[x0,yy+.014,za],[x1,yy+.014,za],[x1,yy-.005,za+.027],[x0,yy-.005,za+.027],rgb('a4bfcd'),false);}
  }break;
 case 'fish':
  patch(arr,x,z,2.1,2.1,wood);cottage(arr,x,y+.04,z,.83,rgb('7ba6a2'));
  for(let i=-1;i<=1;i++)block(arr,x+i*.45,y+.15,z+1.2,.15,.4,.15,wood);
  block(arr,x,y+.13,z+1.2,1.5,.12,.65,wood);break;
 case 'hub':
  block(arr,x,y,z,2.3,.24,2.3,stone);block(arr,x,y+.24,z,2,1.08,1.8,rgb('bca77d'));
  block(arr,x,y+1.32,z,2.22,.16,2.02,rgb('6c8073'));block(arr,x,y+.26,z+.92,.65,.82,.055,wood);
  for(const dx of [-.9,.9])block(arr,x+dx,y+.03,z+1.15,.46,.38,.43,wood);break;
 case 'warehouse':
  block(arr,x,y,z,2.7,.25,2.3,stone);block(arr,x,y+.25,z,2.4,1.35,2.05,rgb('d8bc8d'));block(arr,x,y+1.6,z,2.65,.18,2.25,roof);
  for(const dx of [-.82,0,.82])block(arr,x+dx,y+.28,z+1.04,.55,.85,.08,wood);
  for(const dx of [-.95,.95])block(arr,x+dx,y+.03,z+1.36,.62,.48,.48,rgb('ab8758'));break;
 case 'greenhouse':
  patch(arr,x,z,3.3,3.3,rgb('668361'));block(arr,x,y+.1,z,3.0,.22,2.9,stone);
  {const gl=rgb('9ccfba'),a=[x-1.42,y+.32,z-1.38],b=[x+1.42,y+.32,z-1.38],c=[x+1.42,y+.32,z+1.38],d=[x-1.42,y+.32,z+1.38];
   quad(arr,a,b,[b[0],y+1.3,b[2]],[a[0],y+1.3,a[2]],gl,false);quad(arr,d,c,[c[0],y+1.3,c[2]],[d[0],y+1.3,d[2]],gl,false);
   const v1=[x,y+1.94,z-1.38],v2=[x,y+1.94,z+1.38],l1=[x-1.42,y+1.3,z-1.38],l2=[x-1.42,y+1.3,z+1.38],r1=[x+1.42,y+1.3,z-1.38],r2=[x+1.42,y+1.3,z+1.38];quad(arr,l1,v1,v2,l2,gl);quad(arr,v1,r1,r2,v2,mix(gl,rgb('d9eee1'),.32));triangle(arr,l1,r1,v1,gl);triangle(arr,l2,r2,v2,gl);
   for(const dx of [-1.4,0,1.4])block(arr,x+dx,y+.36,z+1.39,.06,1.03,.07,dark);
   for(const dz of [-1.36,0,1.36]){block(arr,x-1.4,y+.32,z+dz,.09,.98,.08,dark);block(arr,x+1.4,y+.32,z+dz,.09,.98,.08,dark);}
  }break;
 case 'battery':
  block(arr,x,y,z,2.2,.22,2.05,stone);for(const dx of [-.62,.62]){block(arr,x+dx,y+.22,z,1.05,1.08,1.54,rgb('567c7d'));block(arr,x+dx,y+1.3,z,.9,.13,1.35,dark);block(arr,x+dx,y+.6,z+.78,.65,.14,.035,rgb('edda78'));}break;
 case 'monument':
  block(arr,x,y,z,2.65,.2,2.65,stone);block(arr,x,y+.2,z,1.95,.28,1.95,rgb('c8b58c'));block(arr,x,y+.48,z,.85,1.55,.85,faction);cone(arr,x,y+2.03,z,.82,1.30,rgb('f2d89e'),Math.PI/4,4);break;
 }
 if(b.type!=='settlement'){
  // Small owner-colored pennant at every facility.
  const X=x+structures[b.type].r*.68,Z=z+structures[b.type].r*.36,Y=heightAt(X,Z);
  block(arr,X,Y,Z,.085,1.12,.085,wood);triangle(arr,[X,Y+1.1,Z],[X+.62,Y+.91,Z],[X,Y+.68,Z],faction,false);
 }
}
function buildingMesh(){
 const arr=[];for(const b of allBuildings())model(arr,b);
 for(const p of allSprings()){const y=heightAt(p.x,p.z,true);cone(arr,p.x,y+.02,p.z,.47,.77,rgb('75ded4'),.5,6);cone(arr,p.x,y+.08,p.z,.21,1.17,rgb('cdf5de'),.3,5);}
 upload('buildings',arr);
}
const spins=new Map();let lastAnim=-1000;
function animateProps(now){
 if(now-lastAnim<70)return;const dt=clamp((now-lastAnim)/1000,0,.15);lastAnim=now;const arr=[],people=[];
 for(const p of allBuildings()){
  const x=p.x,z=p.z,y=heightAt(x,z);
  if(p.type==='hydro'){
   const ang=(spins.get(p.id)||0)+Math.min(5,p.flow*1.1)*dt;spins.set(p.id,ang);
   const fx=Math.cos(p.flowAngle||0),fz=Math.sin(p.flowAngle||0),R=1.05,inR=.82,wy=y+.95;
   const point=(a,r,side)=>[x+fx*Math.cos(a)*r-fz*side,wy+Math.sin(a)*r,z+fz*Math.cos(a)*r+fx*side];
   for(let i=0;i<12;i++){
    const a=ang+i*Math.PI/6,b=a+Math.PI/6,side=.29,A=point(a,R,-side),B=point(b,R,-side),C=point(b,R,side),D=point(a,R,side);
    quad(arr,A,B,C,D,rgb('9b7347'));quad(arr,A,point(a,inR,-side),point(b,inR,-side),B,rgb('604d39'));quad(arr,D,C,point(b,inR,side),point(a,inR,side),rgb('604d39'));
    if(i%2===0){quad(arr,point(a-.07,.1,-side),point(a+.07,.1,-side),point(a+.07,inR,-side),point(a-.07,inR,-side),rgb('dcc28b'));quad(arr,point(a-.08,R+.13,-side),point(a+.08,R+.13,-side),point(a+.08,R+.13,side),point(a-.08,R+.13,side),rgb('b38a58'));}
   }block(arr,x,wy-.12,z,.23,.24,.23,rgb('d8bc85'));
  }else if(p.type==='wind'){
   const angle=(spins.get(p.id)||0)+Math.min(2.4,p.output*.48)*dt;spins.set(p.id,angle);const hubY=y+3.67;
   for(let k=0;k<3;k++){
    const a=angle+k*Math.PI*2/3,vec=(r,side)=>[x+Math.cos(a)*r-Math.sin(a)*side,hubY+Math.sin(a)*r+Math.cos(a)*side,z+.26];
    triangle(arr,vec(0,-.17),vec(0,.17),vec(1.75,.05),rgb('eeeada'),false);triangle(arr,vec(0,-.17),vec(1.75,.05),vec(1.38,-.16),rgb('d8dfce'),false);
   }
  }else if(p.type==='settlement'){
   const count=Math.min(8,Math.ceil(p.population/4));
   for(let j=0;j<count;j++){
    const a=now*.00035*(j%2?1:-1)+j*Math.PI*2/count,r=2.15+.22*Math.sin(a*2+j),X=x+r*Math.cos(a),Z=z+r*Math.sin(a);if(depthAt(X,Z)>.24)continue;
    const H=heightAt(X,Z);block(people,X,H+.04,Z,.12,.19,.12,rgb('584d44'));block(people,X,H+.20,Z,.23,.29,.19,mix(rgb(ownerColor(p).slice(1)),rgb('4d7464'),j%3*.20));block(people,X,H+.46,Z,.18,.17,.18,rgb('eccba6'));
   }
  }
 }
 upload('wheels',arr);upload('people',people);
}
const mobileMedia=typeof matchMedia==='function'?matchMedia('(max-width: 700px), (pointer: coarse)'):null;
const mobileLayout=()=>mobileMedia?mobileMedia.matches:innerWidth<=700;
let touchMode='camera',mobileDrawer=null;
function setDrawer(value){
 mobileDrawer=value;document.body.classList.toggle('mobile-tools-open',value==='tools');document.body.classList.toggle('mobile-world-open',value==='world');
 $('mobileTools').setAttribute('aria-pressed',String(value==='tools'));$('mobileWorld').setAttribute('aria-pressed',String(value==='world'));
}
function setTouchMode(value){
 touchMode=value;const b=$('mobileMode');b.innerHTML=value==='camera'?'✥ <span>Kamera</span>':'✦ <span>Nástroj</span>';b.setAttribute('aria-pressed',String(value==='action'));
 $('touchHint').textContent=value==='camera'?'Posuň krajinu prstem':mode==='terrain'?terrainTools.find(t=>t[0]===selected)[1]+' · klepni nebo drž':(structures[selectedBuild]?.name|| (selectedBuild==='inspect'?'Prohlédnout':'Zbourat'))+' · klepni na mapu';
 hover=null;painting=false;
}
$('mobileMode').onclick=()=>{setDrawer(null);setTouchMode(touchMode==='camera'?'action':'camera');};
$('mobileTools').onclick=()=>setDrawer(mobileDrawer==='tools'?null:'tools');
$('mobileWorld').onclick=()=>setDrawer(mobileDrawer==='world'?null:'world');
$('mobileMinus').onclick=()=>{cam.dist=clamp(cam.dist*1.22,22,MAX_DISTANCE);};
$('mobilePlus').onclick=()=>{cam.dist=clamp(cam.dist/1.22,22,MAX_DISTANCE);};
$('mobileRotate').onclick=()=>{cam.yaw+=Math.PI/4;};
function mobileSelectTool(){if(mobileLayout()){setDrawer(null);setTouchMode('action');}}
function showMode(m){
 mode=m;document.body.classList.toggle('build-mode',m==='build');$('terrainTab').classList.toggle('active',m==='terrain');$('buildTab').classList.toggle('active',m==='build');$('terrainTools').hidden=m!=='terrain';$('buildTools').hidden=m!=='build';$('buildHint').hidden=m!=='build';
 refreshTools();
}
function refreshTools(){
 document.querySelectorAll('.tool').forEach(el=>{
  const active=mode==='terrain'?el.dataset.tool===selected:el.dataset.build===selectedBuild;
  el.classList.toggle('selected',active);el.setAttribute('aria-pressed',active);
  if(el.dataset.build&&structures[el.dataset.build]){const type=el.dataset.build,blocked=restriction(type);el.classList.toggle('locked',!!blocked);el.setAttribute('aria-disabled',blocked?'true':'false');el.title=blocked||structures[type].desc;const info=el.querySelector('.toolPrice');if(info)info.textContent=blocked&&blocked!=='Nedostatek many'?'🔒 '+(REQUIRED[type]?TIERS[REQUIRED[type]-1].threshold+' ob.':(myKingdom()?.settlements||0)*20+' ob.'):'◈ '+price(type);}
 });
 $('toolInfo').textContent=mode==='terrain'?terrainTools.find(t=>t[0]===selected)[2]:structures[selectedBuild]?.desc||(selectedBuild==='inspect'?'Klikni na stavbu pro její stav a zásoby.':'Klikni na stavbu, kterou chceš odstranit.');
}
function chooseTerrain(name){selected=name;showMode('terrain');mobileSelectTool();}
function chooseBuild(name){selectedBuild=name;showMode('build');const e=structures[name]?restriction(name):'';if(e)toast(e);else mobileSelectTool()}
for(const [i,t] of terrainTools.entries()){const b=document.createElement('button');b.className='tool';b.dataset.tool=t[0];b.title=t[2];b.innerHTML='<em>'+(i+1)+'</em><span class="toolIcon">'+t[3]+'</span><small>'+t[1]+'</small>';b.onclick=()=>chooseTerrain(t[0]);$('toolList').append(b)}
for(const [key,t] of Object.entries(structures)){const b=document.createElement('button');b.className='tool';b.dataset.build=key;b.title=t.desc;b.innerHTML='<span class="toolIcon">'+t.icon+'</span><small>'+t.name+'</small><span class="toolPrice">◈ '+COST[key]+'</span>';b.onclick=()=>chooseBuild(key);$('buildList').append(b)}
$('inspectBtn').onclick=()=>chooseBuild('inspect');$('demolishBtn').onclick=()=>chooseBuild('demolish');$('terrainTab').onclick=()=>showMode('terrain');$('buildTab').onclick=()=>showMode('build');
showMode('terrain');
$('radius').oninput=e=>{radius=+e.target.value;$('radiusVal').textContent=radius.toLocaleString('cs-CZ')+' m';};
$('power').oninput=e=>{power=+e.target.value;$('powerVal').textContent=Math.round(power*100)+' %';};
const safeStore={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
let inGame=false,joining=false,lobbyGeneration=0,lobbyTimeout=null,listGeneration=0;
const audio=globalThis.TerraformAudio({enabled:safeStore.get('terraformSound')!=='off'});
function refreshSound(){
 const b=$('soundBtn'),enabled=audio.enabled&&audio.available,label=!audio.available?'Zvuk není dostupný':enabled?'Vypnout zvuk':'Zapnout zvuk';
 b.textContent=enabled?'🔊':'🔇';b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(enabled));b.disabled=!audio.available;
}
refreshSound();
function unlockSound(){audio.unlock().then(refreshSound);}
window.addEventListener('pointerdown',unlockSound,{capture:true,passive:true});
window.addEventListener('keydown',unlockSound,{capture:true});
document.addEventListener?.('visibilitychange',()=>audio.setVisible(inGame&&!document.hidden));
audio.setVisible(false);
$('soundBtn').onclick=()=>{const enabled=!audio.enabled;safeStore.set('terraformSound',enabled?'on':'off');audio.setEnabled(enabled).then(refreshSound);refreshSound();};
let audioBaseline=null;
function updateAudio(next){
 audio.update(next);
 const level=next.strategy?.kingdoms?.find(k=>k.id===kingdomId)?.level||1,pings=(next.pings||[]).map(p=>p.id);
 if(audioBaseline&&audioBaseline.seed===next.seed){
  if(level>audioBaseline.level)audio.play('level');
  if(pings.some(id=>!audioBaseline.pings.includes(id)))audio.play('ping');
 }
 audioBaseline={seed:next.seed,level,pings};
}
let room='';
const pageParams=new URLSearchParams(location.search),profile=(pageParams.get('profile')||'default').replace(/[^a-zA-Z0-9-]/g,'').slice(0,40)||'default',nameKey=profile==='default'?'terraformName':'terraformName:'+profile,tokenKey='terraformToken:'+profile;
function makeToken(){const bytes=new Uint8Array(24);if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(bytes);else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);return Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');}
let token=safeStore.get(tokenKey);if(!/^[a-f0-9]{32,64}$/i.test(token||'')){token=makeToken();safeStore.set(tokenKey,token);}
let name=safeStore.get(nameKey)||'Stvořitel '+Math.floor(10+Math.random()*90);safeStore.set(nameKey,name);
function write(action,report=false){
 if(!connected||!playerId){if(report)toast('Nejsi připojen k serveru.');return Promise.resolve(null);}
 const requestStream=events;return fetch('/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...action,room,id:playerId,auth:sessionAuth})}).then(async res=>{let result;try{result=await res.json()}catch{result={ok:false,error:'Chyba spojení'}}if(requestStream!==events)return null;if(report&&!result.ok){toast(result.error||'Akce se nezdařila.');audio.play('error');}
 if(result.ok){if(action.type==='build'||action.type==='demolish')audio.play(action.type);else if(action.type==='brush')audio.play(action.tool==='water'?'water':action.tool==='drain'?'drain':'ground');}
 return result;}).catch(()=>{if(report)toast('Chyba připojení.');return null;});
}
function unpack(v){const s=atob(v),a=new Float32Array(s.length/2);for(let i=0;i<a.length;i++){let x=s.charCodeAt(i*2)|(s.charCodeAt(i*2+1)<<8);if(x&32768)x-=65536;a[i]=x/100;}return a}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),3500)}
let structureSignature='';
const lobbyDefault='Zvol místnost nebo vytvoř vlastní. Prázdný kód vytvoří náhodný.';
function cleanCode(v){return String(v||'').trim().toUpperCase();}
function lobbyMessage(msg,error=false){$('lobbyStatus').textContent=msg;$('lobbyStatus').classList.toggle('error',error);}
function lobbyBusy(value){joining=value;$('lobbyJoin').disabled=value;$('lobbyCreate').disabled=value;$('lobbyCancel').hidden=!value;}
async function roomRequest(url,options){
 const r=await fetch(url,options),data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'Server není dostupný.');return data;
}
async function refreshRooms(){
 if(inGame)return;const id=++listGeneration;$('lobbyRefresh').disabled=true;
 try{
  const data=await roomRequest('/rooms');if(id!==listGeneration||inGame)return;
  const list=$('roomList');list.replaceChildren();$('lobbyCount').textContent=data.total?'('+data.total+')':'';
  $('roomListStatus').hidden=data.rooms.length>0;$('roomListStatus').textContent='Zatím žádná místnost. Vytvoř první svět.';
  for(const info of data.rooms){
   const b=document.createElement('button');b.className='roomEntry';b.type='button';b.disabled=!!info.full;
   const code=document.createElement('strong');code.textContent=info.code;
   const status=document.createElement('small');status.textContent=info.full?'Plná · '+info.players+'/'+info.capacity:info.players?info.players+'/'+info.capacity+' online':'Uložený svět · 0 online';
   const dot=document.createElement('i');dot.className=info.players?'roomLive':'roomIdle';b.append(dot,code,status);
   b.onclick=()=>{$('lobbyCode').value=info.code;enterLobbyRoom(false);};list.append(b);
  }
 }catch(e){if(id===listGeneration&&!inGame){$('roomList').replaceChildren();$('roomListStatus').hidden=false;$('roomListStatus').textContent='Místnosti nelze načíst. Zkus Obnovit.';}}
 finally{if(id===listGeneration)$('lobbyRefresh').disabled=false;}
}
function stopStream(){const stream=events;events=null;if(stream)stream.close();connected=false;playerId=null;sessionAuth=null;}
function cancelJoining(msg=lobbyDefault,error=false){lobbyGeneration++;clearTimeout(lobbyTimeout);stopStream();lobbyBusy(false);lobbyMessage(msg,error);refreshRooms();}
function resetForRoom(){
 state=null;showAllTowns=false;kingdomId=null;$('disastersToggle').disabled=true;dayDisplay=null;lastDisasterKey='';hazardSignature='';updateHazard([]);selectedId=null;structureSignature='';structuresMap=new Map();
 for(const [,e] of townEls)e.btn.remove();townEls.clear();
 $('inspector').hidden=true;setDrawer(null);setTouchMode('camera');resetInteraction();
 Object.assign(cam,{x:S/2,z:S/2,dist:OVERVIEW_DISTANCE,yaw:.71,pitch:.83});camera();
}
async function enterLobbyRoom(create){
 if(joining||inGame)return;
 const code=cleanCode($('lobbyCode').value);if((!create&&!code)||(code&&!/^[A-Z0-9-]{1,18}$/.test(code))){lobbyMessage('Zadej platný kód: písmena A–Z, číslice nebo pomlčka (max. 18).',true);return;}
 name=$('lobbyName').value.trim().slice(0,22)||name;safeStore.set(nameKey,name);$('lobbyName').value=name;
 const generation=++lobbyGeneration;lobbyBusy(true);lobbyMessage(create?'Vytvářím svět…':'Připojuji…');
 try{
  const data=create?await roomRequest('/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,name})}):await roomRequest('/rooms?code='+encodeURIComponent(code));
  if(generation!==lobbyGeneration)return;
  if(data.room.full)throw Error('Místnost je plná. Vyber jinou.');
  room=data.room.code;$('lobbyCode').value=room;resetForRoom();connect();
  lobbyTimeout=setTimeout(()=>{if(!inGame&&generation===lobbyGeneration)cancelJoining('Připojení trvá příliš dlouho. Zkus to znovu.',true);},12000);
 }catch(e){if(generation===lobbyGeneration){lobbyBusy(false);lobbyMessage(e.message,true);refreshRooms();}}
}
function enterGame(){
 if(inGame)return;inGame=true;clearTimeout(lobbyTimeout);lobbyBusy(false);$('lobby').hidden=true;document.body.classList.remove('lobby-open');
 safeStore.set('terraformLastRoom:'+profile,room);const u=new URL(location.href);u.searchParams.set('room',room);history.replaceState(null,'',u);
 audio.setVisible(!document.hidden);unlockSound();
}
function showLobby(){
 inGame=false;lobbyGeneration++;clearTimeout(lobbyTimeout);stopStream();resetForRoom();audio.setVisible(false);
 for(const id of ['roomDialog','tradeDialog','developmentDialog','renameDialog','helpDialog'])if($(id).open)$(id).close();
 $('lobby').hidden=false;document.body.classList.add('lobby-open');$('loading').classList.add('done');$('lobbyName').value=name;$('lobbyCode').value=room||safeStore.get('terraformLastRoom:'+profile)||'';
 const u=new URL(location.href);u.searchParams.delete('room');history.replaceState(null,'',u);lobbyBusy(false);lobbyMessage(lobbyDefault);refreshRooms();
}
$('lobbyJoin').onclick=()=>enterLobbyRoom(false);$('lobbyCreate').onclick=()=>enterLobbyRoom(true);$('lobbyCancel').onclick=()=>cancelJoining();$('lobbyRefresh').onclick=refreshRooms;
$('lobbyCode').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();enterLobbyRoom(false);}};
function pollRooms(){if(!inGame&&!joining)refreshRooms();setTimeout(pollRooms,6000);}
function connect(){
 stopStream();audioBaseline=null;lastDisasterKey='';connected=false;playerId=null;sessionAuth=null;$('status').textContent='Připojuji…';$('roomName').textContent=room;$('dot').classList.remove('online');
 const stream=events=new EventSource('/events?existing=1&room='+encodeURIComponent(room)+'&name='+encodeURIComponent(name)+'&token='+encodeURIComponent(token));
 stream.addEventListener('hello',e=>{if(events!==stream)return;const d=JSON.parse(e.data);playerId=d.id;sessionAuth=d.auth;kingdomId=d.kingdomId??null;if(d.token){token=d.token;safeStore.set(tokenKey,token);}room=d.room;connected=true;$('roomName').textContent=room;$('status').textContent='Online';$('dot').classList.add('online');});
 stream.addEventListener('state',e=>{
  if(events!==stream)return;const next=JSON.parse(e.data);if(next.n!==N){if(inGame)showLobby();cancelJoining('Verze serveru a hry se neshodují.',true);return;}
  if(state&&next.seed!==state.seed){selectedId=null;dayDisplay=null;lastDisasterKey='';}
  const hazardCells=next.weather?.cells||[],hazardSig=JSON.stringify(hazardCells),hazardChanged=hazardSig!==hazardSignature;
  if(hazardChanged){updateHazard(hazardCells);hazardSignature=hazardSig;}
  const meshSig=JSON.stringify(next.civil.buildings.map(b=>[b.id,b.x,b.z,b.houses,b.type,b.owner]));
  const changed=hazardChanged||!state||next.h!==state.h||next.w!==state.w||meshSig!==structureSignature;
  const modelChanged=changed||!state||next.civil.buildings.some((b,i)=>Math.abs(b.output-(state.civil.buildings[i]?.output||0))>.12||b.health!==state.civil.buildings[i]?.health||b.flowAngle!==state.civil.buildings[i]?.flowAngle);
  updateAudio(next);state=next;structuresMap=new Map(allBuildings().map(b=>[b.id,b]));structureSignature=meshSig;
  if(changed){heights=unpack(next.h);water=unpack(next.w);terrainMesh();}
  if(modelChanged)buildingMesh();
  updatePanel();$('loading').classList.add('done');enterGame();
 });
 stream.addEventListener('notice',e=>{if(events!==stream)return;const n=JSON.parse(e.data);toast(n.message);if(n.sound)audio.play(n.sound);});
 stream.onerror=()=>{if(events!==stream)return;if(!inGame){cancelJoining('Připojení se nezdařilo. Místnost může být plná nebo server nedostupný.',true);return;}connected=false;$('status').textContent='Obnovuji spojení…';$('dot').classList.remove('online');$('loading').querySelector('p').textContent='Server nedostupný – zkouším se znovu připojit.';};
}
function fmt(v,d=1){return Number(v||0).toLocaleString('cs-CZ',{minimumFractionDigits:d,maximumFractionDigits:d})}
function signed(v,d=1){return (v>0?'+':'')+fmt(v,d)}
const townEls=new Map();let showAllTowns=false;
$('townFilter').onclick=()=>{showAllTowns=!showAllTowns;if(state)updatePanel()};
function makeTown(b){
 const btn=document.createElement('button');btn.className='town';const title=document.createElement('div');title.className='townTitle';const label=document.createElement('span'),count=document.createElement('b');title.append(label,count);btn.append(title);
 const status=document.createElement('div');status.className='townStatus';btn.append(status);
 const bars=document.createElement('div');bars.className='townBars';const fills={};for(const r of RES){const m=document.createElement('div');m.className='meter '+r;const i=document.createElement('i');m.append(i);bars.append(m);fills[r]=i;}btn.append(bars);
 btn.onclick=()=>{selectBuilding(b.id);focus(b.id);};$('towns').append(btn);return{btn,label,count,status,fills};
}
const disasterNames={rain:'Slabý déšť',volcano:'Sopečná erupce',tsunami:'Tsunami',drought:'Sucho'},disasterIcons={rain:'☂',volcano:'▲',tsunami:'≈',drought:'☀'},sides=['severu','východu','jihu','západu'];
let lastDisasterKey='';
function updateDisasterNotice(){
 const e=state?.weather?.event,el=$('disasterNotice');el.hidden=!e;
 if(!e){lastDisasterKey='';return;}
 const severe=e.type!=='rain',local=e.type==='volcano'||e.type==='tsunami',phase=e.phase,key=e.id+':'+phase;
 el.className='disasterNotice '+e.type+' '+phase; $('disasterIcon').textContent=disasterIcons[e.type];
 $('disasterTitle').textContent=(phase==='warning'?'Blíží se: ':phase==='recovery'?'Odeznívá: ':'')+disasterNames[e.type];
 let desc='';
 if(e.type==='rain')desc=phase==='warning'?'Přicházejí dešťové mraky.':phase==='active'?'Přirozeně doplňuje vodu, solární výkon klesá.':'Voda odtéká a plní vodní nádrže.';
 if(e.type==='volcano')desc=phase==='warning'?'Připrav koryta, odveď lávu od osad.':phase==='active'?'Láva teče po svazích a poškozuje stavby.':'Láva chladne a mění terén.';
 if(e.type==='tsunami')desc=phase==='warning'?'Vlna od '+sides[e.side]+'! Zvedni pobřežní hráze.':phase==='active'?'Velká vlna od '+sides[e.side]+' zaplavuje nížiny.':'Voda odtéká, pomoz zatopeným osadám.';
 if(e.type==='drought')desc=phase==='warning'?'Doplň vodní nádrže. Prameny zeslábnou.':phase==='active'?'Voda se vypařuje, prameny slábnou a pole potřebují více závlahy.':'Prameny se obnovují. Doplň zásoby vody.';
 $('disasterText').textContent=desc;$('disasterTime').textContent=e.remaining+' s';$('disasterFocus').hidden=!local;
 if(key!==lastDisasterKey){if(phase==='warning'){toast(severe?'Varování: '+disasterNames[e.type]:disasterNames[e.type]+' se blíží');audio.play(severe?'warning':'offer');}else if(phase==='active')audio.play(e.type);}
 lastDisasterKey=key;
}
$('disasterFocus').onclick=()=>{
 const e=state?.weather?.event;if(!e)return;
 if(e.type==='volcano')Object.assign(cam,{x:e.x,z:e.z,dist:65});
 if(e.type==='tsunami'){const d=clamp(e.front||8,8,S/2-3);const pts=[[S/2,d],[S-d,S/2],[S/2,S-d],[d,S/2]];Object.assign(cam,{x:pts[e.side][0],z:pts[e.side][1],dist:90});}
};
function updatePanel(){
 const world=state.civil.stats,k=myKingdom(),st=k||world;
 $('population').textContent=st.population;$('popTrend').textContent=st.settlements+' osad · '+st.buildings+' staveb';$('popTrend').title=$('popTrend').textContent;
 $('civilTitle').textContent=k?k.name:'Neobydlený ostrov';$('civilTitle').style.color=k?k.color:'';$('civilSub').textContent=k?k.title+' · rekord '+k.peak+' ob.':'Založte první osadu';
 for(const r of RES){
  const a=st.resources[r],net=a.production-a.demand,el=$(r+'Net');el.textContent=signed(net);el.classList.toggle('positive',net>.05);el.classList.toggle('negative',net<-.05);el.title='Bilance výroby a spotřeby za sekundu';$(r+'Stock').textContent=fmt(a.production)+' / '+fmt(a.demand)+' za s';$(r+'Stock').title='Výroba '+fmt(a.production)+' / spotřeba '+fmt(a.demand)+' za sekundu';
 }
 $('manaText').textContent=k?'Mana '+Math.floor(k.mana)+' / '+k.manaCap:'Mana —';$('manaText').title=k?'Obnova '+k.regen+' many za s':'';$('manaFill').style.width=(k?clamp(k.mana/k.manaCap*100,0,100):0)+'%';
 $('milestoneText').textContent=k?(k.next?'Vývoj '+k.peak+' / '+k.next:'Vývoj dokončen'):'Vývoj 0 / 20';$('milestoneFill').style.width=(k?clamp(k.next?k.peak/k.next*100:100,0,100):0)+'%';
 const hour=Math.floor(world.dayTime*24),minute=Math.floor(world.dayTime*24*60)%60;$('dayTime').textContent=(hour>=6&&hour<18?'☀ ':'☾ ')+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
 const goal=[150,300,500,750,1000].find(v=>v>world.population)||Math.ceil((world.population+1)/250)*250;$('teamGoalText').textContent='Ostrov · '+world.population+' / '+goal+' obyvatel';$('teamGoalFill').style.width=clamp(world.population/goal*100,0,100)+'%';
 $('reset').hidden=!!state.strategy?.host&&state.strategy.host!==kingdomId;
 refreshTools();
 const enabled=state.weather?.enabled!==false,setting=$('disastersToggle');setting.disabled=false;setting.classList.toggle('active',enabled);setting.setAttribute('aria-checked',enabled?'true':'false');$('disastersState').textContent=enabled?'Zapnuto':'Vypnuto';document.body.classList.toggle('rainy',!!state.weather?.raining);document.body.classList.toggle('drought',!!state.weather?.drought);
 updateDisasterNotice();
 $('count').textContent=new Set(state.players.map(p=>p.kingdomId||p.id)).size+' online';const list=$('players');list.replaceChildren();
 for(const p of [...kingdoms()].sort((a,b)=>b.population-a.population)){const div=document.createElement('div');div.className='player civRank';const d=document.createElement('i');d.style.background=p.color;const label=document.createElement('span');label.textContent=p.name+(p.id===kingdomId?' (ty)':'');const result=document.createElement('small');result.textContent=p.population+' ob. · '+p.title;div.append(d,label,result);list.append(div);}
 const settlements=allBuildings().filter(b=>b.type==='settlement'&&(showAllTowns||mine(b)));$('townCount').textContent=settlements.length;$('emptyTowns').hidden=settlements.length>0;
 $('townListTitle').textContent=showAllTowns?'Všechny osady':'Moje osady';$('townFilter').textContent=showAllTowns?'Moje':'Všechny';
 // Keep cards stable while server updates their reserves.
 for(const [id,e] of townEls){if(!settlements.some(b=>b.id===id)){e.btn.remove();townEls.delete(id)}}
 for(const b of settlements){
  let e=townEls.get(b.id);if(!e){e=makeTown(b);townEls.set(b.id,e)}
  e.btn.classList.toggle('selected',selectedId===b.id);e.label.textContent=b.name;e.label.style.color=ownerColor(b);e.count.textContent=b.population+' 👤';e.status.textContent=(mine(b)?'':ownerName(b)+' · ')+b.condition;
  for(const r of RES)e.fills[r].style.width=clamp(b.stock[r]/Math.max(1,b.capacity[r])*100,0,100)+'%';
 }
 updateDetail();minimap();updateTrade();if($('developmentDialog').open)updateDevelopment();
}
function addDetail(parent,label,value,fill=null,kind=''){
 const row=document.createElement('div');row.className='detailRow';const labels=document.createElement('div');labels.className='detailLabel';const l=document.createElement('span'),v=document.createElement('b');l.textContent=label;v.textContent=value;labels.append(l,v);row.append(labels);
 if(fill!==null){const bar=document.createElement('div');bar.className='meter '+kind;const i=document.createElement('i');i.style.width=clamp(fill,0,100)+'%';bar.append(i);row.append(bar);}parent.append(row);
}
function updateDetail(){
 const b=selectedBuilding();$('inspector').hidden=!b;if(!b)return;
 $('detailName').textContent=b.name;$('detailStatus').textContent=ownerName(b)+' · '+b.status+(b.linked?' · Síť '+b.group:' · Bez osady');$('renameDetail').hidden=b.type!=='settlement'||!mine(b);$('removeDetail').hidden=!mine(b);$('tradeDetail').hidden=mine(b)||b.type!=='settlement';
 const rows=$('detailRows');rows.replaceChildren();
 addDetail(rows,'Stav',b.health+'%',b.health,'food');
 if(b.type==='settlement'){
  addDetail(rows,'Obyvatelé',b.population+' / '+b.housing,100*b.population/Math.max(1,b.housing));
  for(const r of RES)addDetail(rows,resNames[r],fmt(b.stock[r],0)+' / '+fmt(b.capacity[r],0)+' ('+signed(b.balance[r])+'/s)',100*b.stock[r]/Math.max(1,b.capacity[r]),r);
 }else{
  if(b.type==='hydro')addDetail(rows,'Průtok',fmt(b.flow,2)+' m³/s');
  if(['hydro','wind','solar'].includes(b.type))addDetail(rows,'Energie',fmt(b.output,2)+'/s');
  if(['farm','greenhouse','fish'].includes(b.type))addDetail(rows,'Jídlo',fmt(b.output,2)+'/s');
  if(b.type==='pump')addDetail(rows,'Voda',fmt(b.output,2)+'/s');
  if(b.type==='hub')addDetail(rows,'Dosah rozvodů','25 m');if(b.type==='warehouse')addDetail(rows,'Kapacita vody a jídla','+110 / zdroj');if(b.type==='battery')addDetail(rows,'Kapacita energie','+190');if(b.type==='monument')addDetail(rows,'Obnova many','+0,75/s');
 }
 const group=state.civil.stats.groups.find(g=>g.id===b.group);
 if(group){addDetail(rows,'Sousední osady v síti',String(group.settlements));for(const r of RES)addDetail(rows,'Bilance sítě · '+resNames[r],signed(group.production[r]-group.demand[r])+'/s');}
}
function selectBuilding(id){selectedId=id;if(id&&mobileLayout())setDrawer('world');updateDetail();for(const [i,e] of townEls)e.btn.classList.toggle('selected',i===id)}
function focus(id){const b=buildingById(id);if(b)Object.assign(cam,{x:b.x,z:b.z,dist:46});}
$('closeDetail').onclick=()=>selectBuilding(null);$('focusDetail').onclick=()=>{focus(selectedId);if(mobileLayout())setDrawer(null);};
$('renameDetail').onclick=()=>{const b=selectedBuilding();if(!b||!mine(b))return;$('townName').value=b.name;$('renameDialog').showModal()};
$('renameSave').onclick=async()=>{if(selectedId&&$('townName').value.trim()){const r=await write({type:'rename',buildingId:selectedId,name:$('townName').value},true);if(r?.ok)$('renameDialog').close();}};
async function removeBuilding(b){if(!b)return;if(!mine(b)){toast('Cizí stavby nemůžeš zbourat.');return;}if(b.type==='settlement'&&!confirm('Zbourat osadu '+b.name+' i její domy?'))return;const r=await write({type:'demolish',buildingId:b.id},true);if(r?.ok){if(selectedId===b.id)selectBuilding(null);toast('Stavba odstraněna.');}}
$('removeDetail').onclick=()=>removeBuilding(selectedBuilding());
$('tradeDetail').onclick=()=>{const b=selectedBuilding();if(b)openTrade(b.id)};
const map=$('map'),ctx=map.getContext('2d'),mapGrid=document.createElement('canvas');mapGrid.width=mapGrid.height=N;const mctx=mapGrid.getContext('2d');
function minimap(){
 const size=192,data=mctx.createImageData(N,N);
 for(let i=0;i<heights.length;i++){let c=lava[i]>.01?rgb('fa752c'):water[i]>.025?mix(rgb('73c7bc'),rgb('20667f'),clamp(water[i]/3,0,1)):mix(groundColor(heights[i],0,.5,0),rgb('544038'),scorch[i]/255);for(let k=0;k<3;k++)data.data[i*4+k]=c[k]*255;data.data[i*4+3]=255;}
 mctx.putImageData(data,0,0);ctx.clearRect(0,0,size,size);ctx.imageSmoothingEnabled=false;ctx.drawImage(mapGrid,0,0,size,size);
 const p=(x,z)=>[x/S*size,z/S*size];
 if(networkVisible){ctx.lineWidth=1;ctx.strokeStyle='#e2d29a88';for(const [a,b] of state.civil.stats.links){const A=buildingById(a),B=buildingById(b);if(!A||!B)continue;ctx.strokeStyle=ownerColor(A);ctx.beginPath();ctx.moveTo(...p(A.x,A.z));ctx.lineTo(...p(B.x,B.z));ctx.stroke();}}
 for(const b of allBuildings()){const [x,z]=p(b.x,b.z),r=b.type==='settlement'?3.5:2.1;ctx.fillStyle=ownerColor(b);ctx.fillRect(x-r,z-r,r*2,r*2);if(b.id===selectedId){ctx.strokeStyle='#fff9dc';ctx.strokeRect(x-r-1,z-r-1,r*2+2,r*2+2);}}
 for(const s of allSprings()){const [x,z]=p(s.x,s.z);ctx.fillStyle='#82efdd';ctx.fillRect(x-1,z-1,2,2)}
 for(const player of state.players){if(player.x===null||player.z===null)continue;ctx.fillStyle=player.color;ctx.beginPath();ctx.arc(...p(player.x,player.z),3.2,0,Math.PI*2);ctx.fill();}
 for(const ping of state.pings||[]){ctx.strokeStyle=ping.color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(...p(ping.x,ping.z),6,0,Math.PI*2);ctx.stroke();}
 const danger=state.weather?.event;
 if(danger?.type==='volcano'){ctx.strokeStyle='#fc8e50';ctx.lineWidth=2;ctx.beginPath();ctx.arc(...p(danger.x,danger.z),10,0,Math.PI*2);ctx.stroke();}
 if(danger?.type==='tsunami'){const v=clamp(danger.front||1,1,S)*size/S;ctx.strokeStyle='#c9f8ff';ctx.lineWidth=2;ctx.beginPath();if(danger.side===0||danger.side===2){const z=danger.side===0?v:size-v;ctx.moveTo(0,z);ctx.lineTo(size,z);}else{const x=danger.side===1?size-v:v;ctx.moveTo(x,0);ctx.lineTo(x,size);}ctx.stroke();}
 ctx.strokeStyle='#fff4d2';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(...p(cam.x,cam.z),6,0,Math.PI*2);ctx.stroke();
}
map.onclick=e=>{const r=map.getBoundingClientRect(),width=Math.min(r.width,r.height),x=clamp((e.clientX-r.left-(r.width-width)/2)/width*S,0,S),z=clamp((e.clientY-r.top-(r.height-width)/2)/width*S,0,S);if(pingArmed){sendPing({x,z});return;}cam.x=x;cam.z=z;if(mobileLayout())setDrawer(null);};
$('disastersToggle').onclick=()=>{if(state&&connected)write({type:'disasters',enabled:state.weather?.enabled===false},true);};
$('reset').onclick=()=>{if(confirm('Vytvořit nový ostrov? Veškerý terén i stavby v této místnosti budou smazány.')){selectBuilding(null);write({type:'reset'},true);}};
$('cameraBtn').onclick=()=>Object.assign(cam,{x:S/2,z:S/2,dist:OVERVIEW_DISTANCE,yaw:.71,pitch:.83});
$('networkBtn').onclick=()=>{networkVisible=!networkVisible;$('networkBtn').classList.toggle('active',networkVisible);if(state)minimap()};
$('roomBtn').onclick=()=>{$('activeRoomCode').textContent=room;$('nameIn').value=name;$('roomDialog').showModal()};
$('helpBtn').onclick=()=>$('helpDialog').showModal();
$('saveName').onclick=()=>{name=$('nameIn').value.trim().slice(0,22)||'Stvořitel';safeStore.set(nameKey,name);write({type:'name',name});toast('Jméno uloženo')};
$('backToMenu').onclick=showLobby;
$('newCivil').onclick=()=>{const u=new URL(location.href);u.searchParams.set('room',room);u.searchParams.set('profile',makeToken().slice(0,12));window.open(u.href,'_blank','noopener')};
$('invite').onclick=async()=>{const u=new URL(location.href);u.searchParams.set('room',room);u.searchParams.delete('profile');try{await navigator.clipboard.writeText(u.href);toast('Pozvánka zkopírována')}catch{prompt('Zkopíruj tento odkaz:',u.href)}};
// Progress and trade dialogs are kept separate from the compact play HUD.
function updateDevelopment(){
 const k=myKingdom();$('developmentSummary').textContent=k?k.title+' · rekord '+k.peak+' obyvatel · mana '+Math.floor(k.mana)+'/'+k.manaCap+' · obnova '+k.regen+'/s':'Nejdřív se připoj do světa.';
 const root=$('levelList');root.replaceChildren();
 for(const t of TIERS){
  const item=document.createElement('div');item.className='levelCard '+(k&&k.level>=t.level?'unlocked':'lockedLevel');
  const top=document.createElement('div');top.className='levelTop';const title=document.createElement('b'),label=document.createElement('span');title.textContent=t.name;label.textContent=k&&k.level>=t.level?'Odemčeno':t.threshold+' obyvatel';top.append(title,label);
  const desc=document.createElement('p');desc.textContent=t.level===1?'Základní stavby, tvarování krajiny, obchod.':t.unlocks.map(key=>structures[key].name).join(' · ');
  item.append(top,desc);root.append(item);
 }
}
$('developmentBtn').onclick=()=>{updateDevelopment();$('developmentDialog').showModal()};
let tradeSelectionSignature='',tradeListSignature='';
function tradeForm(){
 const source=buildingById(Number($('tradeSource').value)),target=buildingById(Number($('tradeTarget').value));
 const give=$('tradeGive').value||'water',want=$('tradeWant').value||'energy';
 const amount=Number($('tradeAmount').value),request=Number($('tradeRequest').value);
 const a=source?.stock?.[give]||0,b=target?.stock?.[want]||0;
 $('tradeBalance').textContent=source&&target?'Máš '+fmt(a,0)+' '+resNames[give].toLowerCase()+' · druhá osada má '+fmt(b,0)+' '+resNames[want].toLowerCase():'Potřebuješ vlastní osadu a alespoň jednu cizí osadu.';
 $('offerSend').disabled=!connected||!source||!target||!Number.isInteger(amount)||amount<1||amount>500||!Number.isInteger(request)||request<0||request>500||amount>a||(request>0&&give===want);
}
function optionsFor(el,bs){
 const previous=el.value;
 el.replaceChildren();
 if(!bs.length){const opt=document.createElement('option');opt.value='';opt.textContent='Není k dispozici';el.append(opt);el.value='';return;}
 for(const b of bs){const opt=document.createElement('option');opt.value=String(b.id);opt.textContent=b.name+(mine(b)?'':' · '+ownerName(b));el.append(opt);}
 el.value=bs.some(b=>String(b.id)===previous)?previous:String(bs[0].id);
}
function updateTrade(force=false){
 const trades=(state?.strategy?.trades||[]).filter(t=>t.from===kingdomId||t.to===kingdomId),incoming=trades.filter(t=>t.to===kingdomId).length;
 $('tradeCount').hidden=!incoming;$('tradeCount').textContent=incoming;
 if(!force&&!$('tradeDialog').open)return;
 const towns=allBuildings().filter(b=>b.type==='settlement'),sig=JSON.stringify(towns.map(b=>[b.id,b.owner,b.name,ownerName(b)]));
 if(force||sig!==tradeSelectionSignature){tradeSelectionSignature=sig;optionsFor($('tradeSource'),towns.filter(mine));optionsFor($('tradeTarget'),towns.filter(b=>!mine(b)&&b.owner));}
 tradeForm();
 const listSig=JSON.stringify(trades.map(t=>[t.id,t.remaining,t.from,t.to]));
 if(force||listSig!==tradeListSignature){
  tradeListSignature=listSig;const root=$('tradeOffers');root.replaceChildren();$('tradeEmpty').hidden=trades.length>0;
  for(const t of trades){
   const incoming=t.to===kingdomId,card=document.createElement('div');card.className='tradeCard '+(incoming?'incoming':'outgoing');
   const title=document.createElement('b'),body=document.createElement('p'),row=document.createElement('div');row.className='tradeActions';
   const sender=buildingById(t.source),recipient=buildingById(t.target);
   title.textContent=(incoming?'Příchozí · ':'Odeslaná · ')+(kingdom(incoming?t.from:t.to)?.name||'Civilizace');
   const offered=t.amount+' '+resNames[t.give].toLowerCase(),wanted=t.request?t.request+' '+resNames[t.want].toLowerCase():'dar';
   body.textContent=(sender?.name||'Osada')+' → '+(recipient?.name||'Osada')+': '+offered+' za '+wanted+' · '+t.remaining+' s';
   if(incoming){const accept=document.createElement('button');accept.type='button';accept.className='primary';accept.textContent='Přijmout';accept.onclick=()=>write({type:'tradeReply',tradeId:t.id,decision:'accept'},true);row.append(accept);}
   const cancel=document.createElement('button');cancel.type='button';cancel.className='outline';cancel.textContent=incoming?'Odmítnout':'Zrušit';cancel.onclick=()=>write({type:'tradeReply',tradeId:t.id,decision:'cancel'},true);row.append(cancel);
   card.append(title,body,row);root.append(card);
  }
 }
}
function openTrade(target=null){
 updateTrade(true);if(target!==null)$('tradeTarget').value=String(target);tradeForm();$('tradeDialog').showModal();
}
$('tradeBtn').onclick=()=>openTrade();
for(const id of ['tradeSource','tradeTarget','tradeGive','tradeWant','tradeAmount','tradeRequest']){$(id).onchange=tradeForm;$(id).oninput=tradeForm;}
$('offerSend').onclick=async()=>{
 const source=Number($('tradeSource').value),target=Number($('tradeTarget').value),give=$('tradeGive').value||'water',want=$('tradeWant').value||'energy',amount=Number($('tradeAmount').value),request=Number($('tradeRequest').value);
 const r=await write({type:'tradeOffer',source,target,give,want,amount,request},true);if(r?.ok)toast('Nabídka odeslána.');
};
function armPing(){pingArmed=!pingArmed;$('pingBtn').classList.toggle('active',pingArmed);if(pingArmed){if(mobileLayout())setDrawer(null);toast('Klikni na místo, kde potřebujete spolupracovat.');}}
let lastPingSent=-10000;function sendPing(p){if(!p||!connected)return;const now=performance.now();if(now-lastPingSent<1500)return;lastPingSent=now;write({type:'ping',x:p.x,z:p.z});pingArmed=false;$('pingBtn').classList.remove('active');toast('Místo označeno pro tým.');}
$('pingBtn').onclick=armPing;
let lastManaNotice=-10000;
function paint(){if(!hover||!connected||mode!=='terrain')return;const k=myKingdom(),cost=.25+radius*radius*.018*power;if(k&&k.mana<cost){if(performance.now()-lastManaNotice>2000){toast('Nedostatek many. Počkej na obnovu.');lastManaNotice=performance.now();}return;}write({type:'brush',tool:selected,x:hover.x,z:hover.z,radius,power,target:flatTarget})}
async function place(p){if(!p||!state)return;const t=selectedBuild;
 if(t==='inspect'){const b=nearestBuilding(p);selectBuilding(b?.id??null);return;}
 if(t==='demolish'){await removeBuilding(nearestBuilding(p));return;}
 const check=preview(p,t);if(!check.valid){toast(check.text);audio.play('error');return;}
 const r=await write({type:'build',building:t,x:p.x,z:p.z},true);if(r?.ok){selectedId=r.buildingId;toast(structures[t].name+' postavena.');}
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
let pendingTouch=null,touchBlocked=false,touchStarted=0,touchApplied=false,touchOrigin=null;
function resetInteraction(){painting=false;rotating=false;keys.clear();touches.clear();gesture=null;pendingTouch=null;touchBlocked=false;touchApplied=false;touchOrigin=null;hover=null;pingArmed=false;$('pingBtn').classList.remove('active');}
function panBy(dx,dy){
 const unit=2*cam.dist*Math.tan(view.fov/2)/Math.max(1,innerHeight);
 const right=[Math.cos(cam.yaw),-Math.sin(cam.yaw)],forward=[-Math.sin(cam.yaw),-Math.cos(cam.yaw)];
 cam.x=clamp(cam.x+(-dx*right[0]+dy*forward[0])*unit,-10,S+10);cam.z=clamp(cam.z+(-dx*right[1]+dy*forward[1])*unit,-10,S+10);
}
function touchGesture(){const [a,b]=[...touches.values()];return{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,d:Math.hypot(a[0]-b[0],a[1]-b[1]),angle:Math.atan2(b[1]-a[1],b[0]-a[0])};}
canvas.addEventListener('pointerdown',e=>{
 if(!inGame)return;
 if(e.pointerType==='touch'){
  mouse=[e.clientX,e.clientY];touches.set(e.pointerId,mouse);canvas.setPointerCapture(e.pointerId);
  if(touches.size>=2){painting=false;pendingTouch=null;touchBlocked=true;gesture=touchGesture();hover=null;return;}
  if(touchBlocked)return;
  touchStarted=performance.now();touchApplied=false;touchOrigin=mouse;lastRotate=mouse;
  if(touchMode==='camera'&&!pingArmed){hover=null;pendingTouch=null;return;}
  hover=rayPick(...mouse);pendingTouch=hover;flatTarget=hover?heightAt(hover.x,hover.z):0;
  return;
 }
 mouse=[e.clientX,e.clientY];hover=rayPick(...mouse);lastRotate=mouse;
 if(e.button===0&&pingArmed){sendPing(hover);return;}
 if(e.button===2||e.button===1){rotating=true;painting=false;}else if(e.button===0){
  if(e.shiftKey){selectBuilding(nearestBuilding(hover||{x:-1,z:-1})?.id??null);return;}
  if(mode==='build'){place(hover);return;}
  painting=true;flatTarget=hover?heightAt(hover.x,hover.z):0;lastPaint=performance.now();paint();
 }
 canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 if(!inGame)return;
 const previous=touches.get(e.pointerId);mouse=[e.clientX,e.clientY];
 if(previous){
  touches.set(e.pointerId,mouse);
  if(touches.size>=2&&gesture){const g=touchGesture();panBy(g.x-gesture.x,g.y-gesture.y);cam.yaw-=Math.atan2(Math.sin(g.angle-gesture.angle),Math.cos(g.angle-gesture.angle));if(g.d>5&&gesture.d>5)cam.dist=clamp(cam.dist*gesture.d/g.d,22,MAX_DISTANCE);gesture=g;hover=null;return;}
  if(touchBlocked)return;
  if(touchMode==='camera'&&!pingArmed){panBy(mouse[0]-previous[0],mouse[1]-previous[1]);hover=null;return;}
  hover=rayPick(...mouse);pendingTouch=hover;return;
 }
 if(e.pointerType==='touch')return;
 if(rotating){cam.yaw-=(mouse[0]-lastRotate[0])*.008;cam.pitch=clamp(cam.pitch+(mouse[1]-lastRotate[1])*.007,.27,1.45);hover=null;}lastRotate=mouse;if(!rotating)hover=rayPick(...mouse);
});
function endPointer(e){
 if(e.pointerType==='touch'){
  if(!touches.has(e.pointerId))return;
  if(e.type==='pointerup'&&touches.size===1&&!touchBlocked){
   const p=rayPick(e.clientX,e.clientY)||pendingTouch,moved=touchOrigin?Math.hypot(e.clientX-touchOrigin[0],e.clientY-touchOrigin[1]):0;
   if(pingArmed&&moved<18)sendPing(p);
   else if(touchMode==='action'&&p){
    if(mode==='build'&&moved<18)place(p);
    else if(mode==='terrain'&&!touchApplied){hover=p;paint();}
   }
  }
  touches.delete(e.pointerId);if(touches.size>=2)gesture=touchGesture();else gesture=null;
  if(!touches.size){touchBlocked=false;touchOrigin=null;touchApplied=false;hover=null;}
  pendingTouch=null;painting=false;return;
 }
 painting=false;rotating=false;
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
canvas.addEventListener('pointerleave',()=>{if(!painting&&!rotating&&!touches.size){hover=null;write({type:'cursor',x:null,z:null,tool:mode==='terrain'?selected:selectedBuild});}});
canvas.addEventListener('wheel',e=>{if(!inGame)return;e.preventDefault();cam.dist=clamp(cam.dist*Math.exp(e.deltaY*.0012),22,MAX_DISTANCE);},{passive:false});
window.addEventListener('keydown',e=>{if(!inGame||document.querySelector('dialog[open]')||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;let k=e.key.toLowerCase();if(k==='q'){if(hover)sendPing(hover);else armPing();e.preventDefault();return;}if(k==='b'){showMode(mode==='build'?'terrain':'build');return;}if(k==='i'){chooseBuild('inspect');return;}if(k.length===1&&'123456'.includes(k)){chooseTerrain(terrainTools[Number(k)-1][0]);return;}if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);e.preventDefault();}});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',resetInteraction);
function pathStrip(arr,a,b,col,width=.065,dotted=false){
 const len=distance(a,b);if(len<.1)return;const dx=(b.x-a.x)/len,dz=(b.z-a.z)/len,n=Math.ceil(len/.8);
 for(let i=0;i<n;i++){if(dotted&&i%2)continue;const P=(k,side)=>{const x=a.x+dx*len*k/n-dz*side,z=a.z+dz*len*k/n+dx*side;return [x,heightAt(x,z,true)+.12,z]};quad(arr,P(i,-width),P(i,width),P(i+1,width),P(i+1,-width),col,false);}
}
function windowLights(){
 const lights=[];
 function lit(x,z,y,s){
  for(const dx of [-.34,.34]){
   const X=x+dx*s,Y=y+.65*s,Z=z+.644*s;
   quad(lights,[X-.11*s,Y,Z],[X+.11*s,Y,Z],[X+.11*s,Y+.25*s,Z],[X-.11*s,Y+.25*s,Z],rgb('ffd887'),false);
  }

 }
 for(const b of allBuildings())if(b.type==='settlement'&&b.population>0&&b.health>20&&b.stock.energy>.1&&b.supply.energy>40&&b.flood<.35&&!(b.heat>.03)){
  lit(b.x,b.z,heightAt(b.x,b.z)+.23,1.55);
  for(const h of b.houses||[])lit(h.x,h.z,heightAt(h.x,h.z),.84);
 }
 upload('lights',lights);
}
let lastLights=-9999;
function effectMesh(now){
 const a=[],e=state?.weather?.event,t=now/1000;
 if(e?.type==='volcano'&&e.phase!=='warning'){
  const active=e.phase==='active',n=active?28:12,base=heightAt(e.x,e.z)+1;
  for(let i=0;i<n;i++){
   const k=(t*.14+hash(i,8))%1,x=e.x+Math.sin(k*4+i)*k*2.5+k*3,z=e.z+Math.cos(i*1.7+k*4)*k*2.2;
   const y=base+k*(active?18:10),r=.35+k*1.85,c=mix(rgb('66534b'),rgb('aaa39a'),k*.4);
   cone(a,x,y,z,r,r*1.2,c,i,6);cone(a,x,y-r*.6,z,r,r*.75,c,i+Math.PI,5);
  }
  if(active)for(let i=0;i<16;i++){
   const k=(t*.55+hash(i,19))%1,ang=i*2.399,x=e.x+Math.cos(ang)*k*5,z=e.z+Math.sin(ang)*k*5;
   const y=base+Math.sin(k*Math.PI)*6.5;cone(a,x,y,z,.10+.07*(1-k),.26,rgb('ffaf3c'),i,5);
  }
 }
 if(e?.type==='tsunami'&&e.phase==='active'){
  const front=e.front;
  for(let cross=0;cross<S;cross++){
   const d=front+Math.sin(cross*.14+e.side)*1.3;
   if(d<1||d>S-1)continue;
   const xy=(u,v)=>e.side===0?[u,v]:e.side===1?[S-v,u]:e.side===2?[u,S-v]:[v,u];
   const [x,z]=xy(cross+.5,d);if(depthAt(x,z)<.24||heightAt(x,z,true)<.27)continue;
   const pt=(u,v)=>{const [X,Z]=xy(u,v);return [X,heightAt(X,Z,true)+.07,Z]};
   quad(a,pt(cross,d-.45),pt(cross+1,d-.45),pt(cross+1,d+.25),pt(cross,d+.25),rgb('d8f8ec'),false);
  }
 }
 upload('effects',a);
}
function render(now){
 if(!inGame){lastFrame=now;requestAnimationFrame(render);return;}
 resize();const dt=Math.min(.05,(now-lastFrame)/1000||.016);lastFrame=now;
 const f=[-Math.sin(cam.yaw),-Math.cos(cam.yaw)],r=[Math.cos(cam.yaw),-Math.sin(cam.yaw)],sp=dt*cam.dist*.45;
 const forward=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown')),right=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));
 cam.x=clamp(cam.x+(f[0]*forward+r[0]*right)*sp,-10,S+10);cam.z=clamp(cam.z+(f[1]*forward+r[1]*right)*sp,-10,S+10);camera();
 if(touches.size===1&&!touchBlocked&&touchMode==='action'&&!pingArmed&&mode==='terrain'&&!touchApplied&&now-touchStarted>=145){painting=true;touchApplied=true;lastPaint=now-83;}
 if(painting&&!rotating){hover=rayPick(...mouse);if(now-lastPaint>82){paint();lastPaint=now}}
 if(hover&&now-lastCursor>120){write({type:'cursor',x:hover.x,z:hover.z,tool:mode==='terrain'?selected:selectedBuild});lastCursor=now;}
 const sky=climate(dt);gl.clearColor(...sky.sky,1);gl.uniform3fv(uLight,new Float32Array(sky.light));gl.uniform3fv(uFog,new Float32Array(sky.sky));gl.uniform1f(uNight,sky.night);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);
 gl.uniformMatrix4fv(uVP,false,new Float32Array(view.vp));gl.uniform3fv(uEye,new Float32Array(view.eye));gl.uniform1f(uTime,now/1000);gl.uniform1f(uWaterMin,.006);
 draw('ocean',2);draw('terrain',0);draw('trees',0);draw('lava',5);draw('buildings',0);if(state){animateProps(now);draw('wheels',0);draw('people',0)}
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);draw('water',1);
 if(state&&sky.night>.04){if(now-lastLights>180){windowLights();lastLights=now;}draw('lights',4);}
 gl.depthMask(true);gl.disable(gl.BLEND);if(state){effectMesh(now);draw('effects',3);}
 if(heights&&state){
  const marks=[],marked=selectedBuilding(),under=hover?nearestBuilding(hover):null;
  if(networkVisible){for(const [a,b] of state.civil.stats.links){const A=buildingById(a),B=buildingById(b);if(A&&B)pathStrip(marks,A,B,rgb(ownerColor(A).slice(1)),.043,true);}}
  if(marked)ring(marks,marked.x,marked.z,structures[marked.type].r+.35,rgb('ffe4a0'),.1);
  let hoverText='';
  if(hover&&!rotating){
   if(mode==='terrain'){ring(marks,hover.x,hover.z,radius,selected==='water'||selected==='drain'?rgb('d6fff5'):rgb('fff1b7'));hoverText=terrainTools.find(t=>t[0]===selected)[1]+' · '+heightAt(hover.x,hover.z).toFixed(1)+' m';}
   else if(structures[selectedBuild]){const p=preview(hover,selectedBuild),r=structures[selectedBuild].r;ring(marks,hover.x,hover.z,r,p.valid?rgb('b5f2ab'):rgb('ffc191'),.13);ring(marks,hover.x,hover.z,.18,p.valid?rgb('b5f2ab'):rgb('ffc191'),.06);hoverText=structures[selectedBuild].name+' · '+p.text;
    if(networkVisible&&p.valid){for(const b of allBuildings())if(mine(b)&&distance(hover,b)<=(selectedBuild==='hub'||b.type==='hub'?25:15))pathStrip(marks,hover,b,rgb('d6ed9c'),.055,true);}
   }else if(under){ring(marks,under.x,under.z,structures[under.type].r+.3,selectedBuild==='demolish'?rgb('ffae95'):rgb('fff2b7'),.1);hoverText=under.name;}
  }
  const labels=$('remoteLabels');labels.replaceChildren();
  for(const p of state.players){if(p.id===playerId||p.x===null||p.z===null)continue;ring(marks,p.x,p.z,.8,rgb(p.color.slice(1)),.09);const q=project([p.x,heightAt(p.x,p.z,true)+.8,p.z]);if(q&&q[0]>0&&q[0]<innerWidth&&q[1]>0&&q[1]<innerHeight){const el=document.createElement('div');el.className='remoteLabel';el.style.left=q[0]+'px';el.style.top=q[1]+'px';el.style.color=p.color;el.textContent=p.name;labels.append(el);}}
  const sitesContainer=$('siteLabels');sitesContainer.replaceChildren();
  function addLabel(x,z,y,txt,cls,color){const q=project([x,y,z]);if(!q||q[0]<0||q[0]>innerWidth||q[1]<0||q[1]>innerHeight)return;const tag=document.createElement('div');tag.className='siteLabel '+cls;tag.style.left=q[0]+'px';tag.style.top=q[1]+'px';if(color)tag.style.borderColor=color;tag.textContent=txt;sitesContainer.append(tag);}
  const disaster=state.weather?.event;
  if(disaster?.type==='volcano'){const c=rgb('ff9555');ring(marks,disaster.x,disaster.z,5.4,c,.14);addLabel(disaster.x,disaster.z,heightAt(disaster.x,disaster.z,true)+4,disaster.phase==='warning'?'⚠ Hrozí erupce':'Sopečný kráter','alert');}
  for(const p of allSprings()){ring(marks,p.x,p.z,.78,rgb('94f4d8'),.09);if(cam.dist<95)addLabel(p.x,p.z,heightAt(p.x,p.z,true)+1.55,'Pramen','spring','#8bdcbd');}
  for(const b of allBuildings()){
   if(b.type==='settlement'){const bad=b.trend<-.02;addLabel(b.x,b.z,heightAt(b.x,b.z,true)+2.95,b.name+' · '+b.population+(b.trend>.02?' ↑':bad?' ↓':''),b.id===selectedId?'selected':bad?'alert':'',ownerColor(b));}
   else if(b.id===selectedId||b.id===under?.id||cam.dist<40){const offset=b.type==='wind'?4.15:b.type==='hydro'?2.4:2.1;addLabel(b.x,b.z,heightAt(b.x,b.z,true)+offset,b.name+(b.output>.02?' · '+b.output.toFixed(1)+'/s':''),b.id===selectedId?'selected':b.health<30?'alert':'',ownerColor(b));}
  }
  for(const p of state.pings||[]){const c=rgb(p.color.slice(1)),r=1.15+.45*Math.sin(now/180);ring(marks,p.x,p.z,r,c,.12);ring(marks,p.x,p.z,r+.5,c,.08);addLabel(p.x,p.z,heightAt(p.x,p.z,true)+2.6,'⚑ '+p.name+' · sem','ping',p.color);}
  upload('marks',marks);draw('marks',3);
  const label=$('cursorLabel');if(hover&&!rotating&&hoverText){label.hidden=false;label.style.left=clamp(mouse[0],0,innerWidth-205)+'px';label.style.top=clamp(mouse[1],0,innerHeight-35)+'px';label.textContent=hoverText;}else label.hidden=true;
 }
 requestAnimationFrame(render);
}
$('lobbyName').value=name;$('lobbyCode').value=cleanCode(pageParams.get('room')||safeStore.get('terraformLastRoom:'+profile)||'');
setTouchMode('camera');refreshRooms();setTimeout(pollRooms,6000);requestAnimationFrame(render);
})();
