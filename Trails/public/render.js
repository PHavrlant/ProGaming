import {SPORT_EVENTS,sportEventType,geometry,MONUMENTS,N,coords,idx,inside,neighbors,flow,snowy,ROUTES,routeActive,publicRoad,roadNetwork,liftValid} from './world.js';
import {MotionTimeline} from './motion.js';

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const mul=(a,n)=>a.map(v=>Math.max(0,Math.min(1,v*n)));
const hex=x=>[parseInt(x.slice(1,3),16)/255,parseInt(x.slice(3,5),16)/255,parseInt(x.slice(5,7),16)/255];
const norm=v=>{let l=Math.hypot(...v)||1;return v.map(x=>x/l)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((r,v,i)=>r+v*b[i],0);
const rng=n=>{let v=Math.sin(n*127.1+34.89)*43758.5453;return v-Math.floor(v)};
const light=norm([-.55,1,.65]);
function tri(a,b,c,col,shade=true){
 let n=norm(cross(sub(b,a),sub(c,a)));if(n[1]<0&&Math.abs(n[1])>.35)n=n.map(v=>-v);
 const l=shade?.79+.23*Math.max(0,dot(n,light)):1;
 const color=mul(col,l);return [...a,...color,...b,...color,...c,...color];
}
class Mesh{
 constructor(){this.v=[];}
 tri(a,b,c,col,shade=true){this.v.push(...tri(a,b,c,col,shade));}
 quad(a,b,c,d,col,shade=true){this.tri(a,b,c,col,shade);this.tri(a,c,d,col,shade);}
 box(x,y,z,w,h,d,c){
  const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],e=[x-w/2,y,z+d/2],f=[x+w/2,y,z+d/2];
  const up=p=>[p[0],p[1]+h,p[2]],aa=up(a),bb=up(b),ee=up(e),ff=up(f);
  this.quad(a,b,bb,aa,mul(c,.84),false);this.quad(b,f,ff,bb,mul(c,.72),false);this.quad(f,e,ee,ff,c,false);this.quad(e,a,aa,ee,mul(c,.88),false);this.quad(aa,bb,ff,ee,mul(c,1.10),false);
 }
 cone(x,y,z,r,h,c,n=6,top=0){
  for(let k=0;k<n;k++){let a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n;
   let p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r],
   u=[x+Math.cos(a)*top,y+h,z+Math.sin(a)*top],v=[x+Math.cos(b)*top,y+h,z+Math.sin(b)*top];
   if(top>0)this.quad(p,q,v,u,mul(c,.9+.14*rng(k+4)),false);else this.tri(p,q,u,mul(c,.8+.28*rng(k+4)),false);
  }
 }
 roof(x,y,z,w,h,d,c){
  const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],e=[x-w/2,y,z+d/2],f=[x+w/2,y,z+d/2],g=[x,y+h,z-d/2],j=[x,y+h,z+d/2];
  this.quad(a,e,j,g,mul(c,1.05),false);this.quad(b,f,j,g,mul(c,.8),false);this.tri(a,b,g,mul(c,.84),false);this.tri(e,f,j,c,false);
 }
}
export function heightAt(s,x,z){
 const {N,mid,idx}=geometry(s);
  const u=x+mid,v=z+mid;if(u<0||v<0||u>N-1||v>N-1)return -10;
  const ix=Math.min(N-2,Math.floor(u)),iz=Math.min(N-2,Math.floor(v)),fx=u-ix,fz=v-iz;
  const a=s.heights[idx(ix,iz)],b=s.heights[idx(ix+1,iz)],c=s.heights[idx(ix,iz+1)],d=s.heights[idx(ix+1,iz+1)];
  return fx>=fz?a+(b-a)*fx+(d-b)*fz:a+(d-c)*fx+(c-a)*fz;
}
const point=(s,i,offset=0)=>{const {coords,mid}=geometry(s);let [x,z]=coords(i);return [x-mid,s.heights[i]+offset,z-mid]};
function grounded(s,x,z,off=.08){const {mid}=geometry(s);return [Math.max(-mid,Math.min(mid,x)),heightAt(s,Math.max(-mid,Math.min(mid,x)),Math.max(-mid,Math.min(mid,z)))+off,Math.max(-mid,Math.min(mid,z))]}
function terrainColor(h,seed,s){
 let c;
 if(h>s.snowline)c=mix(hex('#d4e5e9'),hex('#f6f9ed'),Math.min(1,(h-s.snowline)/2.8));
 else if(h>s.snowline-1.6)c=mix(hex('#758d7d'),hex('#c3d6d3'),(h-s.snowline+1.6)/1.6);
 else if(h>6)c=mix(hex('#638e75'),hex('#7b987f'),Math.min(1,(h-6)/2.4));
 else if(h<1.6)c=mix(hex('#96b18a'),hex('#a9be87'),h/1.6);
 else c=mix(hex('#6ba278'),hex('#9dbd80'),Math.max(0,1-h/6));
 return mul(c,.94+.12*rng(seed));
}
// A single Catmull-Rom spline per route. Shared tangent frames make adjacent
// sections meet cleanly without a pile of overlapping grid-cell discs.
export function smoothPathPose(path,n,size=N){
 const {coords,mid}=geometry(size);
 if(!path?.length)return null;
 const last=path.length-1,u=Math.max(0,Math.min(last,n)),i=Math.min(Math.floor(u),Math.max(0,last-1)),j=Math.min(i+1,last),t=u-i;
 const closed=last>2&&path[0]===path[last];
 const a=coords(path[i]),b=coords(path[j]),prev=i?coords(path[i-1]):closed?coords(path[last-1]):a.map((v,k)=>2*v-b[k]),next=j<last?coords(path[j+1]):closed?coords(path[1]):b.map((v,k)=>2*v-a[k]);
 const m0=a.map((v,k)=>(b[k]-prev[k])*.5),m1=b.map((v,k)=>(next[k]-a[k])*.5);
 const pos=a.map((v,k)=>(2*t*t*t-3*t*t+1)*v+(t*t*t-2*t*t+t)*m0[k]+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*m1[k]);
 let d=a.map((v,k)=>(6*t*t-6*t)*v+(3*t*t-4*t+1)*m0[k]+(-6*t*t+6*t)*b[k]+(3*t*t-2*t)*m1[k]);if(Math.hypot(...d)<1e-6)d=[b[0]-a[0],b[1]-a[1]];if(Math.hypot(...d)<1e-6)d=[0,1];
 const l=Math.hypot(...d);let x=pos[0]-mid,z=pos[1]-mid;
 if(n<0){x+=d[0]/l*n;z+=d[1]/l*n;}
 if(n>last){x+=d[0]/l*(n-last);z+=d[1]/l*(n-last);}
 return {x,z,dx:d[0]/l,dz:d[1]/l,i,j,f:t};
}
function stripPoint(s,path,n,side,offset,heightFn){
 const p=smoothPathPose(path,n,s.size),q=grounded(s,p.x+p.dz*side,p.z-p.dx*side,offset);
 if(heightFn)q[1]=Math.max(q[1],heightFn(path[p.i],path[p.j],p.f)+offset);
 return q;
}
function ribbon(m,s,path,width,color,offset,heightFn=null,center=0,from=0,to=path.length-1){
 if(path.length<2||to<=from)return;
 const samples=Math.max(2,Math.ceil((to-from)*12)),lanes=Math.max(1,Math.ceil(2*width/.16));
 // Subdivide across the strip as well, so on sloping terrain the surface
 // conforms to the landscape instead of cutting through terrain triangles.
 const row=n=>Array.from({length:lanes+1},(_,j)=>stripPoint(s,path,n,center-width+2*width*j/lanes,offset,heightFn));
 let prev=row(from);
 for(let k=1;k<=samples;k++){
  const next=row(from+(to-from)*k/samples);
  for(let j=0;j<lanes;j++)m.quad(prev[j],next[j],next[j+1],prev[j+1],color,false);
  prev=next;
 }
}
// Curvilinear length lookup for markings spaced independently of tile boundaries.
function pathLengths(path,size=N){
 const samples=Math.max(1,(path.length-1)*12),length=[{n:0,d:0}];let p=smoothPathPose(path,0,size),d=0;
 for(let k=1;k<=samples;k++){const n=(path.length-1)*k/samples,q=smoothPathPose(path,n,size);d+=Math.hypot(q.x-p.x,q.z-p.z);length.push({n,d});p=q;}
 return {length,total:d};
}
function paramAt(table,d){if(d<=0)return 0;if(d>=table.total)return table.length.at(-1).n;let lo=0,hi=table.length.length-1;while(hi-lo>1){let k=(lo+hi)>>1;if(table.length[k].d<=d)lo=k;else hi=k;}const a=table.length[lo],b=table.length[hi];return a.n+(b.n-a.n)*(d-a.d)/Math.max(1e-7,b.d-a.d);}
function flatDisc(m,s,x,z,r,y,c,n=10){
 const p=[x,Math.max(y,heightAt(s,x,z)+.04),z];for(let i=0;i<n;i++){
  const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
  let u=grounded(s,x+Math.cos(a)*r,z+Math.sin(a)*r,.04),v=grounded(s,x+Math.cos(b)*r,z+Math.sin(b)*r,.04);
  u[1]=Math.max(y,u[1]);v[1]=Math.max(y,v[1]);m.tri(p,u,v,c,false);
 }
}
function waterY(s,water,i){return water.surface.get(i)??s.heights[i]+.10;}
function parkingY(s,i){
 const [x,y,z]=point(s,i);const hs=[y];for(const u of [-.68,.68])for(const v of [-.64,.64])hs.push(heightAt(s,x+u,z+v));return Math.max(...hs)+.045;
}
export function deckY(s,water,i){
 const {GATE_Z,coords}=geometry(s);
 // Leave enough headroom for kayaks below the long classic lake crossing.
 const clearance=s.mapSeed===null&&coords(i)[1]===GATE_Z?.46:.20;
 return Math.max(s.heights[i]+.07,(water.surface.get(i)??-Infinity)+clearance,s.buildings.some(b=>b.i===i&&['parking','depot','pickup'].includes(b.type))?parkingY(s,i):-Infinity);
}
const lerp=(a,b,t)=>a+(b-a)*t;
function lineHeight(s,water,kind){return (a,b,t)=>lerp(kind==='water'?waterY(s,water,a):deckY(s,water,a),kind==='water'?waterY(s,water,b):deckY(s,water,b),t);}
function drawRoad(m,s,path,water,main=false){
 const h=lineHeight(s,water,'road'),width=main?.43:.32;
 ribbon(m,s,path,width+.045,hex('#a2a19a'),.035,h);
 ribbon(m,s,path,width,hex('#505b5e'),.065,h);
 // Thin continuous white edges and dashes spaced by real curve length.
 if(main){for(const side of [-1,1])ribbon(m,s,path,.014,hex('#d0d5cf'),.085,h,side*(width-.04));}
 const table=pathLengths(path,s.size),step=main?1.8:2.1,dash=main?.66:.52;
 for(let d=.4;d<table.total-.15;d+=step){
  ribbon(m,s,path,main?.019:.015,hex('#e7d9a8'),.092,h,0,paramAt(table,d),paramAt(table,Math.min(table.total,d+dash)));
 }
 for(let k=1;k<path.length;k++)if(water.wet.has(path[k])){
  const longBridge=main&&s.mapSeed===null&&(water.wet.has(path[k-1])||water.wet.has(path[k+1]));
  const [x,y,z]=point(s,path[k]);const deck=deckY(s,water,path[k]);
  // Use spaced piers on the long bridge, with room for paddlers between them.
  if(!longBridge||k%3===0)m.box(x,y,z,.16,Math.max(.15,deck-y),.16,hex('#787e76'));
  if(longBridge&&water.wet.has(path[k-1])){
   const rail=hex('#838e8b');
   for(const side of [-1,1]){
    const a=stripPoint(s,path,k-1,side*(width+.015),.15,h);
    const b=stripPoint(s,path,k,side*(width+.015),.15,h);
    beam(m,a,b,.035,rail);
    m.box(b[0],b[1]-.14,b[2],.045,.14,.045,rail);
   }
  }
 }
}
// Smooth gravel-greenway with separate shoulder, surface, edge paint and
// directional trail blazes. All markings follow the cyclic spline.
function drawBikeTrail(m,s,path,active){
 const edge=hex('#ad987c'),surface=hex(active?'#ddac79':'#b8a78d'),paint=hex('#f6e8cd');
 ribbon(m,s,path,.26,edge,.10);
 ribbon(m,s,path,.21,surface,.135);
 for(const side of [-1,1])ribbon(m,s,path,.014,paint,.165,null,side*.174);
 const table=pathLengths(path,s.size);
 for(let d=1.5;d<table.total-.7;d+=3.4){
  const n=paramAt(table,d),p=smoothPathPose(path,n,s.size),at=(f,side)=>grounded(s,p.x+p.dx*f+p.dz*side,p.z+p.dz*f-p.dx*side,.19);
  m.quad(at(-.14,-.095),at(.05,0),at(.13,0),at(-.08,-.095),paint,false);
  m.quad(at(-.14,.095),at(-.08,.095),at(.13,0),at(.05,0),paint,false);
 }
 // Trailhead sign with an unmistakable bicycle pictogram.
 const p=smoothPathPose(path,0,s.size),x=p.x+p.dz*.43,z=p.z-p.dx*.43,y=heightAt(s,x,z);
 m.box(x,y,z,.055,.65,.055,hex('#665241'));m.box(x,y+.51,z,.37,.24,.055,hex('#2d7b71'));
 for(const off of [-.095,.095]){
  for(let k=0;k<8;k++){const a=k*Math.PI/4,b=(k+1)*Math.PI/4;
   const pts=(t,r)=>[x+off+Math.cos(t)*r,y+.606+Math.sin(t)*r,z+.031];
   m.quad(pts(a,.064),pts(b,.064),pts(b,.045),pts(a,.045),paint,false);
  }
 }
 m.box(x,y+.627,z+.033,.15,.025,.018,paint);
}
function cyclist(m,x,y,z,dx,dz,c,t){
 const dark=hex('#344849'),metal=hex('#c3cdd0'),skin=hex('#f2d2b1'),block=vehicleBlock(m,x,y,z,dx,dz);
 const pos=(u,h,f)=>[x+dz*u+dx*f,y+h,z-dx*u+dz*f];
 const rim=(f,R,r,col)=>{
  for(let k=0;k<12;k++){const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
   const p=(a,r,u)=>pos(u,.12+Math.sin(a)*r,f+Math.cos(a)*r);
   m.quad(p(a,R,.027),p(b,R,.027),p(b,r,.027),p(a,r,.027),col,false);
   m.quad(p(a,R,-.027),p(a,r,-.027),p(b,r,-.027),p(b,R,-.027),col,false);
   m.quad(p(a,R,-.027),p(b,R,-.027),p(b,R,.027),p(a,R,.027),col,false);
  }
 };
 rim(-.18,.12,.087,dark);rim(.18,.12,.087,dark);
 const bar=(a,b,w,col)=>{
  const d=sub(b,a),n=norm(d),right=norm(cross(n,[0,1,.1])),up=norm(cross(n,right));
  const q=(p,u,v)=>p.map((x,k)=>x+right[k]*u*w+up[k]*v*w);
  for(let k=0;k<4;k++){const c1=[[-1,-1],[1,-1],[1,1],[-1,1]][k],c2=[[-1,-1],[1,-1],[1,1],[-1,1]][(k+1)%4];m.quad(q(a,...c1),q(a,...c2),q(b,...c2),q(b,...c1),col,false);}
 };
 const rear=pos(0,.12,-.18),front=pos(0,.12,.18),pedal=pos(0,.11,0),seat=pos(0,.31,-.085),handle=pos(0,.32,.14);
 for(const [a,b] of [[rear,seat],[rear,pedal],[pedal,seat],[pedal,handle],[seat,handle],[handle,front]])bar(a,b,.016,c);
 block(0,.31,-.082,.085,.033,.08,dark);block(0,.34,.15,.19,.025,.03,metal);
 // Lean forward on the frame; alternate two pedaling legs.
 block(0,.34,-.03,.15,.17,.13,c);
 m.cone(x+dx*.045,y+.51,z+dz*.045,.075,.09,skin,6,.05);
 m.cone(x+dx*.045,y+.575,z+dz*.045,.083,.045,c,6,.055);
 for(const side of [-1,1]){
  const a=t*.013+(side===1?Math.PI:0),foot=pos(side*.06,.135+.046*Math.sin(a),.045*Math.cos(a)),hip=pos(side*.06,.35,-.065),knee=pos(side*.07,.25,.07+.025*Math.cos(a));
  bar(hip,knee,.025,dark);bar(knee,foot,.022,dark);bar(pos(side*.063,.46,.015),pos(side*.085,.35,.15),.023,skin);
 }
}
function walker(m,x,y,z,dx,dz,c,t,walking=true){
 const block=vehicleBlock(m,x,y,z,dx,dz),skin=hex('#f2d2b1'),pants=hex('#445c60');
 const a=walking?Math.sin(t*.015):0,bob=walking?Math.abs(a)*.021:0;
 for(const side of [-1,1]){
  const stride=side*a*.054;
  block(side*.043,.012+Math.max(0,side*a)*.029,stride,.046,.106,.055,pants);
  block(side*.043,.007+Math.max(0,side*a)*.029,stride+.021,.055,.033,.075,hex('#384643'));
  block(side*.083,.13+bob,-stride*.75,.039,.115,.045,c);
 }
 block(0,.10+bob,0,.13,.146,.11,c);
 m.cone(x,y+.246+bob,z,.077,.09,skin,6,.05);
}
function car(m,x,y,z,dx,dz,c,scale=1){
 const l=Math.hypot(dx,dz)||1,fx=dx/l,fz=dz/l,rx=fz,rz=-fx;
 function block(ox,oy,oz,w,h,d,col){
  const pt=(a,b,k)=>[x+(rx*(ox+a)+fx*(oz+k))*scale,y+(oy+b)*scale,z+(rz*(ox+a)+fz*(oz+k))*scale];
  const a=pt(-w/2,0,-d/2),b=pt(w/2,0,-d/2),e=pt(-w/2,0,d/2),f=pt(w/2,0,d/2),aa=pt(-w/2,h,-d/2),bb=pt(w/2,h,-d/2),ee=pt(-w/2,h,d/2),ff=pt(w/2,h,d/2);
  m.quad(a,b,bb,aa,mul(col,.79),false);m.quad(b,f,ff,bb,mul(col,.84),false);m.quad(f,e,ee,ff,col,false);m.quad(e,a,aa,ee,mul(col,.9),false);m.quad(aa,bb,ff,ee,mul(col,1.08),false);
 }
 const black=hex('#303e40');
 for(let side of [-1,1])for(let front of [-1,1])block(side*.134,.015,front*.16,.07,.07,.115,black);
 block(0,.06,0,.29,.12,.49,c);block(0,.18,-.025,.23,.105,.27,hex('#82b4b9'));block(0,.275,-.025,.21,.03,.24,c);
 for(let side of [-1,1])block(side*.09,.1,.25,.055,.04,.018,hex('#fff1b6'));
}
function vehicleBlock(m,x,y,z,dx,dz){
 const l=Math.hypot(dx,dz)||1,fx=Math.hypot(dx,dz)?dx/l:0,fz=Math.hypot(dx,dz)?dz/l:1,rx=fz,rz=-fx;
 return (ox,oy,oz,w,h,d,c)=>{
  const pt=(u,v,k)=>[x+rx*(ox+u)+fx*(oz+k),y+oy+v,z+rz*(ox+u)+fz*(oz+k)];
  const a=pt(-w/2,0,-d/2),b=pt(w/2,0,-d/2),e=pt(-w/2,0,d/2),f=pt(w/2,0,d/2),aa=pt(-w/2,h,-d/2),bb=pt(w/2,h,-d/2),ee=pt(-w/2,h,d/2),ff=pt(w/2,h,d/2);
  m.quad(a,b,bb,aa,mul(c,.75),false);m.quad(b,f,ff,bb,mul(c,.84),false);m.quad(f,e,ee,ff,c,false);m.quad(e,a,aa,ee,mul(c,.91),false);m.quad(aa,bb,ff,ee,mul(c,1.08),false);
 };
}
function minibus(m,x,y,z,dx,dz,team,doorsOpen=false){
 const block=vehicleBlock(m,x,y,z,dx,dz),white=hex('#f6e8cd'),dark=hex('#273b42'),glass=hex('#78aebd'),black=hex('#313a39');
 for(const side of [-1,1])for(const end of [-1,1])block(side*.165,.012,end*.22,.085,.12,.15,black);
 block(0,.085,0,.37,.31,.68,white);
 block(0,.39,-.025,.35,.035,.61,white);
 block(0,.11,.345,.33,.06,.035,dark);
 block(0,.27,.343,.285,.10,.018,glass);
 block(0,.18,-.348,.32,.045,.02,team);
 for(const side of [-1,1]){
  block(side*.187,.16,0,.019,.055,.59,team);
  for(const z of [-.21,-.01,.185])block(side*.19,.28,z,.02,.105,.15,glass);
  block(side*.12,.147,.366,.075,.037,.018,hex('#fff1aa'));
  block(side*.12,.16,-.366,.05,.05,.018,hex('#d55d4b'));
 }
 if(doorsOpen){block(.194,.095,.025,.02,.245,.21,hex('#35454a'));block(.235,.08,.025,.09,.028,.22,hex('#a9a9a0'));}
 // Tow hitch behind the van.
 block(0,.07,-.39,.045,.045,.15,dark);
}
function boatTrailer(m,x,y,z,dx,dz,loaded,team){
 const block=vehicleBlock(m,x,y,z,dx,dz),steel=hex('#899598'),black=hex('#2d3b3d');
 for(const side of [-1,1]){
  block(side*.18,.015,0,.085,.11,.145,black);
  block(side*.165,.103,0,.035,.065,.51,steel);
 }
 block(0,.08,0,.34,.055,.51,steel);
 for(const k of [-.19,.19])block(0,.15,k,.32,.035,.045,hex('#d6c6a9'));
 block(0,.075,.33,.035,.035,.22,steel);
 const l=Math.hypot(dx,dz)||1,rx=dz/l,rz=-dx/l,colors=[team,hex('#f6c966'),hex('#d76e62'),hex('#64b8d7')];
 for(let k=0;k<Math.min(4,loaded);k++){const off=k%2===0?-.086:.086;kayak(m,x+rx*off,y+.16+Math.floor(k/2)*.092,z+rz*off,dx,dz,colors[k],true);}
}
// A double-bladed paddle follows a continuous two-sided stroke cycle.
// The moving blade enters the water on alternating sides, with the opposite
// blade recovering overhead. The same shaft drives both of the seated arms.
export function paddlePose(t){
 const phase=t*Math.PI*2/1450,roll=.78*Math.sin(phase),yaw=.57*Math.cos(phase);
 const axis=[Math.cos(roll)*Math.cos(yaw),Math.sin(roll),Math.cos(roll)*Math.sin(yaw)];
 const center=[0,.18+.016*Math.cos(phase*2),.075];
 const at=(d)=>center.map((v,k)=>v+axis[k]*d);
 const strokes=[-1,1].map(side=>({side,grip:at(side*.10),root:at(side*.27),tip:at(side*.42)}));
 return {center,axis,strokes};
}
function drawPaddle(m,q,t,co,arms=true){
 const {axis,strokes}=paddlePose(t),skin=hex('#efc7a6'),shaft=hex('#424f50'),blade=hex('#f6d681');
 // q takes transverse, vertical and forward coordinates in the boat frame.
 const at=p=>q(p[0],p[2],p[1]),shift=(p,d)=>[p[0]-axis[2]*d,p[1],p[2]+axis[0]*d];
 beam(m,at(strokes[0].root),at(strokes[1].root),.024,shaft);
 for(const {side,grip,root,tip} of strokes){
  const inner=root.map((v,k)=>v+(tip[k]-v)*.19),outer=root.map((v,k)=>v+(tip[k]-v)*.88);
  m.quad(at(shift(inner,-.034)),at(shift(outer,-.046)),at(shift(outer,.046)),at(shift(inner,.034)),blade,false);
  m.tri(at(shift(outer,-.046)),at(tip),at(shift(outer,.046)),mul(blade,.92),false);
  beam(m,at(root),at(inner),.028,shaft);
  if(arms){
   const shoulder=[side*.066,.20,0],elbow=[side*.092,.145,(grip[2]+.03)*.65];
   beam(m,at(shoulder),at(elbow),.042,co);
   beam(m,at(elbow),at(grip),.033,skin);
   const p=at(grip);m.box(p[0],p[1]-.017,p[2],.036,.034,.036,skin);
  }
 }
}
export function kayak(m,x,y,z,dx,dz,co,carried=false,paddleTime=null){
 const l=Math.hypot(dx,dz)||1,fx=Math.hypot(dx,dz)?dx/l:0,fz=Math.hypot(dx,dz)?dz/l:1,rx=fz,rz=-fx;
 const q=(u,v,h)=>[x+rx*u+fx*v,y+h,z+rz*u+fz*v];
 const nose=q(0,.27,.055),tail=q(0,-.27,.055),left=q(-.115,.11,.08),right=q(.115,.11,.08),l2=q(-.115,-.13,.08),r2=q(.115,-.13,.08),bottom=q(0,0,0);
 m.tri(nose,left,bottom,mul(co,.8),false);m.tri(nose,bottom,right,co,false);m.tri(left,l2,bottom,mul(co,.86),false);m.tri(right,bottom,r2,co,false);m.tri(l2,tail,bottom,mul(co,.78),false);m.tri(r2,bottom,tail,co,false);
 m.tri(nose,left,right,mul(co,1.06),false);m.quad(left,l2,r2,right,mul(co,1.05),false);m.tri(l2,tail,r2,mul(co,1.07),false);
 if(!carried){const block=vehicleBlock(m,x,y,z,dx,dz);block(0,.075,0,.112,.12,.10,hex('#384647'));block(0,.111,.018,.116,.085,.10,co);m.cone(x,y+.195,z,.053,.074,hex('#e8c2a0'),6,.045);}
 if(paddleTime!==null)drawPaddle(m,q,paddleTime,co,!carried);
}
function parking(m,s,b){
 const [x,y,z]=point(s,b.i,.04),co=hex('#727e7a');
 const yy=parkingY(s,b.i),foundation=Math.min(y-.12,...[-.68,.68].flatMap(u=>[-.64,.64].map(v=>heightAt(s,x+u,z+v)-.08)));
 m.box(x,foundation,z,1.36,yy-foundation+.04,1.28,co);
 for(const dx of [-.48,0,.48])m.box(x+dx,yy+.043,z,.024,.015,1.10,hex('#e8e2c7'));
 m.box(x,yy+.042,z,1.08,.015,.026,hex('#e8e2c7'));
 m.box(x-.68,yy,z-.57,.045,.58,.045,hex('#65736e'));
 m.box(x-.68,yy+.49,z-.57,.27,.25,.045,hex('#458fb0'));
 // A white P made out of little bars on the sign.
 m.box(x-.749,yy+.52,z-.542,.033,.18,.016,hex('#f1f8f6'));
 m.box(x-.69,yy+.67,z-.542,.14,.032,.016,hex('#f1f8f6'));
 m.box(x-.636,yy+.596,z-.542,.032,.083,.016,hex('#f1f8f6'));
 m.box(x-.69,yy+.58,z-.542,.14,.031,.016,hex('#f1f8f6'));
}
function shuttlePad(m,s,b){
 const [x,y,z]=point(s,b.i,.04),yy=parkingY(s,b.i),foundation=Math.min(y-.12,...[-.68,.68].flatMap(u=>[-.64,.64].map(v=>heightAt(s,x+u,z+v)-.08))),team=hex(s.players.find(p=>p.id===b.owner)?.color||'#f9ba63');
 m.box(x,foundation,z,1.36,yy-foundation+.04,1.28,hex('#879083'));
 m.box(x+.55,yy+.045,z,.035,.015,1.10,hex('#f7dea7'));m.box(x-.55,yy+.045,z,.035,.015,1.10,hex('#f7dea7'));
 const shelterX=x+.52,shelterZ=z-.39;
 for(const d of [-.25,.25])m.box(shelterX,yy+.05,shelterZ+d,.055,.53,.055,hex('#647d7e'));
 m.box(shelterX,yy+.48,shelterZ,.28,.10,.60,b.type==='depot'?team:hex('#e8b767'));
 m.box(shelterX+.03,yy+.12,shelterZ,.18,.07,.45,hex('#9f8560'));
 const sx=x-.52,sz=z-.42;
 m.box(sx,yy,sz,.045,.64,.045,hex('#465c60'));m.box(sx,yy+.48,sz,.31,.23,.05,b.type==='depot'?team:hex('#efb05d'));
 m.box(sx,yy+.53,sz+.031,.20,.10,.018,hex('#f5f2e5'));
 m.box(sx-.065,yy+.50,sz+.042,.04,.045,.015,hex('#43565b'));m.box(sx+.065,yy+.50,sz+.042,.04,.045,.015,hex('#43565b'));
}
function disc(m,s,x,z,r,c,off=.09,n=12){
 let p=grounded(s,x,z,off);for(let i=0;i<n;i++){let a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;m.tri(p,grounded(s,x+Math.cos(a)*r,z+Math.sin(a)*r,off),grounded(s,x+Math.cos(b)*r,z+Math.sin(b)*r,off),c,false)}
}
function building(m,s,b){
 if(MONUMENTS[b.type]){monument(m,s,b);return;}
 if(b.type==='parking'){parking(m,s,b);return;}
 if(b.type==='depot'||b.type==='pickup'){shuttlePad(m,s,b);return;}
 const [x,y,z]=point(s,b.i,.04),team=hex(s.players.find(p=>p.id===b.owner)?.color||'#f5ba66');
 const wood=hex('#bc8e65'),dark=hex('#344849'),glass=hex('#a1d3d4'),snow=snowy(s,b.i);
 const base=hex('#d8c6a9'),roofColors={office:'#b96148',boat:'#328da0',bike:'#cf9b46',ski:'#3c718c',lodge:'#856b85',expedition:'#667d53'};
 const r=hex(roofColors[b.type]),w=b.type==='lodge'?1.48:b.type==='office'?1.22:1.04,h=b.type==='lodge'?1.15:.8,d=b.type==='lodge'?1.16:.86;
 disc(m,s,x,z,.79,hex('#b4b299'),.04,8);
 m.box(x,y,z,w,.16,d,hex('#777e71'));m.box(x,y+.13,z,w,h,d,base);
 m.roof(x,y+.13+h,z,w+.20,.42,d+.17,snow?mix(r,hex('#e8f4f4'),.72):r);
 m.box(x-.28,y+.16,z+d/2+.011,.17,.48,.025,dark);
 for(let t=0;t<(b.type==='lodge'?3:2);t++)m.box(x-.03+t*.22,y+.53,z+d/2+.019,.15,.18,.028,glass);
 m.box(x+w/2+.018,y+.51,z,.035,.2,.26,glass);
 m.box(x+.32,y+h+.32,z-.24,.12,.34,.15,hex('#94786b'));
 m.box(x-w*.62,y+.05,z+d*.52,.035,1.55,.035,dark);
 m.box(x-w*.62+.18,y+1.29,z+d*.52,.36,.25,.045,team);
 if(b.type==='boat'){for(let k=0;k<2;k++){m.box(x-.29+k*.55,y+.11,z+.82,.31,.11,.69,k?hex('#f0b857'):hex('#de7847'));m.box(x-.29+k*.55,y+.22,z+.82,.17,.03,.35,dark);}}
 if(b.type==='ski'){m.box(x+.72,y+.07,z,.22,.07,.63,dark);for(let k=0;k<4;k++){m.box(x+.72,y+.12,z-.24+k*.16,.07,.57,.035,k%2?team:hex('#e58257'));}}
 if(b.type==='expedition'){
  m.box(x,y+.13,z+.54,.50,.30,.15,wood);m.box(x,y+.41,z+.58,.46,.25,.06,team);
  m.box(x+.65,y+.06,z+.45,.055,1.14,.055,dark);m.tri([x+.65,y+1.17,z+.45],[x+.65,y+.83,z+.45],[x+1.00,y+1.00,z+.45],hex('#f6d575'),false);
  for(let k=0;k<2;k++)m.box(x-.67,y+.12,z-.19+k*.30,.23,.31,.22,k?hex('#daad72'):hex('#829b6f'));
 }
 if(b.type==='office'){m.box(x,y+.8,z+.47,.53,.23,.04,team);}
 if(b.type==='bike'){m.box(x-.76,y+.1,z,.13,.35,.67,hex('#596a63'));m.box(x-.73,y+.32,z,.17,.035,.71,team);}
}
function monument(m,s,b){
 const [x,y,z]=point(s,b.i,.08),wood=hex('#805c43'),light=hex('#d8b381'),stone=hex('#b4b1a3'),dark=hex('#42534f'),team=hex(s.players.find(p=>p.id===b.owner)?.color||'#f5ba66');
 disc(m,s,x,z,.88,hex('#b6b19a'),.05,10);
 const platform=(h,w,d)=>{
  m.box(x,y+h,z,w,.16,d,light);
  for(const a of [-1,1]){m.box(x+a*(w/2-.045),y+h+.49,z,.08,.08,d,wood);m.box(x,y+h+.49,z+a*(d/2-.045),w,.08,.08,wood);
   for(const c of [-1,0,1]){m.box(x+a*(w/2-.06),y+h+.14,z+c*(d/2-.06),.07,.42,.07,wood);m.box(x+c*(w/2-.06),y+h+.14,z+a*(d/2-.06),.07,.42,.07,wood);}}
 };
 if(b.type==='lookout'){
  for(const a of [-1,1])for(const c of [-1,1]){m.box(x+a*.42,y,z+c*.42,.13,2.7,.13,wood);beam(m,[x+a*.42,y+.2,z+c*.42],[x-a*.42,y+1.35,z+c*.42],.09,wood);}
  platform(2.05,1.3,1.3);m.roof(x,y+2.72,z,1.45,.52,1.4,dark);
 }else if(b.type==='viewdeck'){
  m.box(x,y,z,1.42,.34,1.25,stone);platform(.34,1.65,1.5);
  m.box(x,y+.48,z-.35,.42,.48,.12,stone);m.box(x,y+.94,z-.35,.56,.14,.24,dark);
 }else if(b.type==='windmill'){
  m.cone(x,y,z,.62,1.72,stone,8,.42);m.cone(x,y+1.72,z,.57,.72,hex('#884f40'),8);
  m.box(x,y+.11,z+.57,.18,.43,.06,wood);
  const center=[x,y+1.62,z+.55];m.box(...center,.23,.23,.16,wood);
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.63,dx=Math.cos(a),dy=Math.sin(a),tip=[x+dx*1.12,center[1]+dy*1.12,center[2]];beam(m,center,tip,.085,wood);
   const p=(r,w)=>[x+dx*r-dy*w,center[1]+dy*r+dx*w,center[2]+.03];m.quad(p(.30,0),p(1.09,0),p(1.09,.24),p(.30,.24),light,false);}
 }else{
  m.box(x,y,z,.94,2.15,.94,stone);m.box(x,y+2.1,z,1.18,.27,1.18,hex('#d8d0b8'));
  for(const a of [-1,1])for(const c of [-1,1])m.box(x+a*.44,y+2.37,z+c*.44,.2,.29,.2,stone);
  m.roof(x,y+2.37,z,1.12,.58,1.12,dark);
  m.box(x,y+.05,z+.48,.24,.53,.06,wood);for(const h of [.9,1.6])m.box(x,y+h,z+.48,.15,.3,.04,dark);
 }
 m.box(x+.68,y,z+.60,.045,1.14,.045,dark);m.box(x+.84,y+.93,z+.60,.31,.17,.055,team);
}
function beam(m,a,b,w,col){
 const along=norm(sub(b,a));let v=norm(cross(along,[0,1,0]));if(Math.hypot(...v)<.001)v=[1,0,0];const u=norm(cross(along,v));
 const p=(c,k,j)=>c.map((x,i)=>x+(u[i]*k+v[i]*j)*w*.5),aa=[p(a,-1,-1),p(a,1,-1),p(a,1,1),p(a,-1,1)],bb=[p(b,-1,-1),p(b,1,-1),p(b,1,1),p(b,-1,1)];
 for(let k=0;k<4;k++)m.quad(aa[k],aa[(k+1)%4],bb[(k+1)%4],bb[k],col,false);
}
export function liftProfile(s,lift){
 const a=point(s,lift.bottom),b=point(s,lift.top),len=Math.hypot(b[0]-a[0],b[2]-a[2]),dx=(b[0]-a[0])/len,dz=(b[2]-a[2])/len,count=Math.max(1,Math.ceil(len/3.6)),supports=[];
 for(let k=0;k<=count;k++){const f=k/count,x=lerp(a[0],b[0],f),z=lerp(a[2],b[2],f),ground=heightAt(s,x,z);supports.push({x,z,ground,y:ground+(k===0||k===count?1.65:2.15)});}
 // Tall enough for each span even when the terrain beneath is very uneven.
 for(let k=1;k<supports.length;k++){
  const a=supports[k-1],b=supports[k];let raise=0;
  for(let n=0;n<=16;n++){const f=n/16;raise=Math.max(raise,heightAt(s,lerp(a.x,b.x,f),lerp(a.z,b.z,f))+1.32-lerp(a.y,b.y,f));}
  a.y+=raise;b.y+=raise;
 }
 return {supports,dx,dz};
}
function liftPose(profile,t,side){
 const p=profile.supports,n=Math.max(0,Math.min(1,t))*(p.length-1),i=Math.min(p.length-2,Math.floor(n)),f=n-i,a=p[i],b=p[i+1];
 return [lerp(a.x,b.x,f)+profile.dz*side,lerp(a.y,b.y,f)-Math.sin(f*Math.PI)*.085,lerp(a.z,b.z,f)-profile.dx*side];
}
function drawLift(m,s,l,profile){
 const metal=hex('#5e6f73'),cable=hex('#3d5155'),team=hex(s.players.find(p=>p.id===l.owner)?.color||'#ecb96e');
 for(let k=0;k<profile.supports.length;k++){
  const p=profile.supports[k],terminal=k===0||k===profile.supports.length-1;
  if(terminal){
   m.box(p.x,p.ground-.04,p.z,.86,.12,.87,hex('#a9b5b3'));m.box(p.x,p.ground+.08,p.z,.66,.48,.68,hex('#d3ded8'));
   m.roof(p.x,p.ground+.56,p.z,.79,.22,.79,team);
  }else{
   m.box(p.x,p.ground-.04,p.z,.32,.13,.32,hex('#bbc9c6'));m.box(p.x,p.ground,p.z,.11,p.y-p.ground,.11,metal);
  }
  if(terminal)m.box(p.x,p.ground+.60,p.z,.13,Math.max(.15,p.y-p.ground-.6),.13,metal);
  const a=[p.x-profile.dz*.35,p.y,p.z+profile.dx*.35],b=[p.x+profile.dz*.35,p.y,p.z-profile.dx*.35];beam(m,a,b,.085,metal);
 }
 const samples=(profile.supports.length-1)*12;
 for(const side of [-.22,.22]){
  let a=liftPose(profile,0,side);
  for(let k=1;k<=samples;k++){const b=liftPose(profile,k/samples,side);beam(m,a,b,.026,cable);a=b;}
 }
}
function gondola(m,profile,f,side,color,occupied){
 const [x,y,z]=liftPose(profile,f,side);m.box(x,y-.24,z,.038,.24,.038,hex('#5c7177'));
 m.box(x,y-.52,z,.29,.12,.29,color);m.box(x,y-.41,z,.265,.16,.265,hex(occupied?'#82afbf':'#b0c8cc'));m.box(x,y-.25,z,.29,.045,.29,color);
 if(occupied)m.box(x,y-.55,z,.31,.035,.28,hex('#384e55'));
}
function lakeTriangle(m,triPoints,y,c){
 // Clip the terrain triangle against the horizontal water plane: the shore
 // follows the actual terrain contour instead of tile edges.
 const poly=[];
 for(let k=0;k<3;k++){
  const a=triPoints[k],b=triPoints[(k+1)%3],ain=a[1]<=y,bin=b[1]<=y;
  if(ain)poly.push([a[0],y,a[2]]);
  if(ain!==bin){const f=(y-a[1])/(b[1]-a[1]);poly.push([lerp(a[0],b[0],f),y,lerp(a[2],b[2],f)]);}
 }
 for(let k=1;k+1<poly.length;k++)m.tri(poly[0],poly[k],poly[k+1],c,false);
}
// Camera-facing, colored reaction icon. The face remains legible at the
// default overview zoom and stays fixed above a departing reviewed car.
export function reviewReaction(stars){
 return stars>=4?{mood:1,color:'#8ee29e'}:stars===3?{mood:0,color:'#f2ca78'}:{mood:-1,color:'#f08c83'};
}
function satisfactionIcon(m,x,y,z,stars,radius,right,up,eye){
 const {mood,color}=reviewReaction(stars);
 const r=radius,base=[x,y+.50,z].map((v,k)=>v+up[k]*r*.89+eye[k]*.11);
 const pt=(u,v,depth=0)=>base.map((n,k)=>n+right[k]*u*r+up[k]*v*r+eye[k]*depth);
 const dark=hex('#304e44');
 function circle(cx,cy,rad,col,depth){
  for(let k=0;k<24;k++){
   const a=k*Math.PI/12,b=(k+1)*Math.PI/12;
   m.tri(pt(cx,cy,depth),pt(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad,depth),pt(cx+Math.cos(b)*rad,cy+Math.sin(b)*rad,depth),col,false);
  }
 }
 m.tri(pt(-.18,-.78),pt(.18,-.78),pt(0,-1.23),dark,false);
 circle(0,0,1,dark,.002);circle(0,0,.92,hex(color),.013);
 for(const side of [-1,1])circle(side*.30,.22,.115,dark,.025);
 let last=null;
 for(let k=0;k<=12;k++){
  const u=-.40+.8*k/12,v=-.23+mood*.19*((u/.4)**2-.48);
  if(last){m.quad(pt(last[0],last[1]-.055,.027),pt(u,v-.055,.027),pt(u,v+.055,.027),pt(last[0],last[1]+.055,.027),dark,false);}
  last=[u,v];
 }
}
function scene(s){
 const {N,mid,idx,coords,neighbors,publicRoad}=geometry(s);
 const m=new Mesh();m.routeOverlay=new Mesh();const water=flow(s),occupied=new Set(s.buildings.map(b=>b.i)),trail=new Set(s.routes.flatMap(r=>r.path)),roads=roadNetwork(s);for(const l of s.lifts){l.path.forEach(i=>trail.add(i));}
 for(let z=0;z<N-1;z++)for(let x=0;x<N-1;x++){
  const a=point(s,idx(x,z)),b=point(s,idx(x+1,z)),c=point(s,idx(x,z+1)),d=point(s,idx(x+1,z+1));
  m.tri(a,b,d,terrainColor((a[1]+b[1]+d[1])/3,idx(x,z)*2,s));m.tri(a,d,c,terrainColor((a[1]+d[1]+c[1])/3,idx(x,z)*2+1,s));
 }
 const bottom=-1.7,soil=hex('#8b8170');
 for(let k=0;k<N-1;k++)for(const [a,b] of [[idx(k,0),idx(k+1,0)],[idx(k,N-1),idx(k+1,N-1)],[idx(0,k),idx(0,k+1)],[idx(N-1,k),idx(N-1,k+1)]]){
  const p=point(s,a),q=point(s,b);m.quad(p,q,[q[0],bottom,q[2]],[p[0],bottom,p[2]],mul(soil,.89+.12*rng(a)),false);
 }
 for(const lake of water.lakes){
  const pool=new Set(lake.cells),renderCells=new Set();
  for(const i of pool){const [x,z]=coords(i);for(let dx=-1;dx<=0;dx++)for(let dz=-1;dz<=0;dz++){let xx=x+dx,zz=z+dz;if(xx>=0&&zz>=0&&xx<N-1&&zz<N-1)renderCells.add(idx(xx,zz));}}
  for(const i of renderCells){const [x,z]=coords(i),a=point(s,i),b=point(s,idx(x+1,z)),c=point(s,idx(x,z+1)),d=point(s,idx(x+1,z+1)),y=lake.level+.012,col=hex(lake.level>s.snowline?'#c1e3e7':'#479eb4');lakeTriangle(m,[a,b,d],y,col);lakeTriangle(m,[a,d,c],y,col);}
 }
 const lakeInterior=s.mapSeed===null?new Set(water.lakes.filter(l=>l.cells.length>=9).flatMap(l=>l.cells)):new Set();
 for(const p of water.rivers){
  const h=lineHeight(s,water,'water');
  // The broad lake surface is already drawn above. Don't draw a narrow
  // river stripe floating through the middle of the expanded lake.
  const drawSpan=(a,b)=>{
   if(b<=a)return;
   ribbon(m,s,p,.37,hex('#7b9d91'),.005,h,0,a,b);
   ribbon(m,s,p,.31,hex('#338ca6'),.018,h,0,a,b);
   ribbon(m,s,p,.245,hex('#479eb4'),.037,h,0,a,b);
  };
  let first=0;
  for(let k=1;k<p.length;k++)if(lakeInterior.has(p[k-1])&&lakeInterior.has(p[k])){drawSpan(first,k-1);first=k;}
  drawSpan(first,p.length-1);
  const start=p[0],[x,y,z]=point(s,start);m.cone(x,y+.1,z,.28,.18,hex('#647d86'),6,.15);flatDisc(m,s,x,z,.40,waterY(s,water,start)+.12,hex('#b9edf2'));
  for(let k=1;k<p.length;k++)if(snowy(s,p[k-1])&&snowy(s,p[k]))ribbon(m,s,p,.245,hex('#b3e8f4'),.065,h,0,k-1,k);
 }
 drawRoad(m,s,publicRoad(),water,true);
 for(const road of s.roads||[])drawRoad(m,s,road.path,water);
 for(const b of s.buildings.filter(b=>['parking','depot','pickup'].includes(b.type))){
  const [x,z]=coords(b.i),adj=[...roads.keys()].filter(j=>{const [u,v]=coords(j);return Math.hypot(x-u,z-v)<=1.42;});
  for(const j of adj)ribbon(m,s,[j,b.i],.23,hex('#687475'),.05,lineHeight(s,water,'road'));
 }
 for(const r of s.routes){const active=routeActive(s,r,water);let c=hex(ROUTES[r.type].color);if(!active)c=mix(c,hex('#847e76'),.62);
  const routeHeight=(r.type==='boat'||r.type==='lake')&&active?lineHeight(s,water,'water'):null;
  if(r.type==='boat'){if(active)ribbon(m.routeOverlay,s,r.path,.068,c,.09,routeHeight);}
  else if(r.type==='lake'&&active){
   ribbon(m.routeOverlay,s,r.path,.07,c,.085,routeHeight);
   const start=r.path[0],bank=neighbors(start).filter(i=>!water.wet.has(i)).sort((a,b)=>Math.abs(s.heights[a]-waterY(s,water,start))-Math.abs(s.heights[b]-waterY(s,water,start)))[0];
   if(bank!==undefined)ribbon(m,s,[bank,start],.22,hex('#b39162'),.12,lineHeight(s,water,'water'));
   const [x,,z]=point(s,start),y=waterY(s,water,start);
   m.cone(x,y+.10,z,.13,.20,hex('#58d3b9'),8,.09);m.box(x,y+.28,z,.07,.37,.07,hex('#f6e5bb'));
  }
  else if(r.type==='ski'){
   ribbon(m,s,r.path,.39,hex('#a9c7d1'),.09);ribbon(m,s,r.path,.32,active?hex('#eff7f8'):hex('#c3d3d5'),.115);
   for(let k=2;k<r.path.length-1;k+=3){const p=smoothPathPose(r.path,k,s.size),side=(k%2?1:-1)*.25,x=p.x+p.dz*side,z=p.z-p.dx*side,y=heightAt(s,x,z)+.12;
    m.box(x,y,z,.035,.43,.035,hex('#485e64'));m.box(x+.075,y+.32,z,.15,.13,.035,k%2?hex('#c96d58'):hex('#548fbe'));}
  }else if(r.type==='bike')drawBikeTrail(m,s,r.path,active);
  else if(r.type==='expedition'){
   // Route markers, not a paved public hiking trail.
   for(let k=0;k<r.path.length-1;k++){
    const a=point(s,r.path[k],.10),b=point(s,r.path[k+1],.10);
    const x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,y=heightAt(s,x,z)+.12;
    m.box(x,y,z,.15,.035,.15,c);
   }
   const [x,y,z]=point(s,r.path.at(-1),.08);
   m.box(x,y,z,.09,.92,.09,hex('#564b3b'));m.tri([x,y+.91,z],[x,y+.55,z],[x+.44,y+.73,z],c,false);
  }

  for(const end of new Set(r.type==='bike'||r.type==='lake'?[]:[r.path[0],r.path.at(-1)])){let [x,y,z]=point(s,end);if(r.type==='boat'&&active)y=waterY(s,water,end);m.box(x,y+.13,z,.045,.58,.045,hex('#574f42'));m.box(x+.10,y+.52,z,.23,.15,.045,c);}
 }
 for(let z=1;z<N-1;z++)for(let x=1;x<N-1;x++){
  let i=idx(x,z);if(water.wet.has(i)||occupied.has(i)||trail.has(i)||roads.has(i))continue;
  const h=s.heights[i],p=rng(i*3+13),q=rng(i*5+27);
  if(h<s.snowline-.5&&h>.8&&p<.24&&water.wet.has(idx(x,z+1))===false){
   let xx=x-mid+(q-.5)*.49,zz=z-mid+(rng(i+3)-.5)*.51,y=heightAt(s,xx,zz),r=.22+.13*q,hh=.65+.65*rng(i*7);
   m.box(xx,y,zz,.07,hh*.55,.07,hex('#6e644a'));
   m.cone(xx,y+hh*.12,zz,r,hh*.72,mix(hex('#3e7668'),hex('#6a9470'),q),5);
   m.cone(xx,y+hh*.43,zz,r*.77,hh*.65,mix(hex('#427466'),hex('#7da07a'),q),5);
  }else if(p>.96&&h>5){
   const [xx,y,zz]=point(s,i);m.cone(xx,y,zz,.18+.14*q,.19+.15*q,hex(h>s.snowline?'#c5d6db':'#778a83'),5,.10);
  }
 }
 for(const l of s.lifts)drawLift(m,s,l,liftProfile(s,l));
 s.buildings.forEach(b=>building(m,s,b));
 return m;
}
function eventMarker(m,s,water,e,r){
 const spec=SPORT_EVENTS[e.type],c=hex(spec.color),white=hex('#f6f1dc');
 const waterSport=e.type==='boat';
 for(const k of r.path[0]===r.path.at(-1)?[0]:[0,r.path.length-1]){
  const pos=smoothPathPose(r.path,k,s.size);
  const x=pos.x,z=pos.z,dx=pos.dx,dz=pos.dz,cell=r.path[k];
  const base=waterSport?waterY(s,water,cell):heightAt(s,x,z)+.07;
  const h=waterSport?.82:1.28,w=waterSport?.42:.53;
  const at=(u,v)=>[x+dz*u,base+v,z-dx*u];
  for(const off of [-w,w]){
   const [px,py,pz]=at(off,0);
   if(waterSport)m.cone(px,py,pz,.16,.12,c,8,.13);
   m.box(px,py,pz,.075,h,.075,c);
  }
  // Banner across the start/finish gate, alternating bright cloth panels.
  for(let j=0;j<6;j++){
   const u=-w+j*w/3,v=u+w/3;
   m.quad(at(u,h),at(v,h),at(v,h-.24),at(u,h-.24),j%2?white:c,false);
  }
  m.quad(at(-w,h),at(w,h),at(w,h+.055),at(-w,h+.055),c,false);
 }
}
// Shared vehicle pose: the passenger camera follows the actual vehicle,
// including stationary loading and the animated turnaround.
export function shuttlePose(s,water,roads,bus){
 const {coords,mid}=geometry(s),path=bus.path,n=Math.min(path.length-1,bus.progress);
   function sample(progress){
    const pose=smoothPathPose(path,progress,s.size),{i,j,f}=pose;let {x,z,dx,dz}=pose;
    if(path.length===1){const cell=path[0],[xx,zz]=coords(cell),adj=[...(roads?.keys()||[])].find(q=>{const [cx,cz]=coords(q);return Math.hypot(cx-xx,cz-zz)<=1.42;});if(adj!==undefined){const [cx,cz]=coords(adj);const len=Math.hypot(cx-xx,cz-zz)||1;dx=(cx-xx)/len;dz=(cz-zz)/len;x=xx-mid+dx*Math.min(0,progress);z=zz-mid+dz*Math.min(0,progress);}}
    const y=Math.max(heightAt(s,x,z)+.11,lerp(deckY(s,water,path[i]),deckY(s,water,path[j]),f)+.065);
    return {x,y,z,dx,dz};
   }
   const van=sample(n),trailer=sample(n-.73);
   if(bus.phase==='turning'&&bus.turnPath?.length>1){
    const next=smoothPathPose(bus.turnPath,0,s.size),a=Math.atan2(van.dx,van.dz),b=Math.atan2(next.dx,next.dz);
    let delta=(b-a+Math.PI*3)%(Math.PI*2)-Math.PI;
    const u=Math.max(0,Math.min(1,bus.turnProgress||0)),angle=a+delta*u;
    const oldDx=van.dx,oldDz=van.dz,oldTrailerY=trailer.y;
    const tailOffsetX=trailer.x-(van.x-oldDx*.73),tailOffsetZ=trailer.z-(van.z-oldDz*.73);
    const tailA=Math.atan2(trailer.dx,trailer.dz),tailDelta=(angle-tailA+Math.PI*3)%(Math.PI*2)-Math.PI;
    van.dx=Math.sin(angle);van.dz=Math.cos(angle);
    // Preserve the actual trailer position at the start; smoothly straighten
    // it during the stylized turnaround before continuing on the next road.
    trailer.x=van.x-van.dx*.73+tailOffsetX*(1-u);trailer.z=van.z-van.dz*.73+tailOffsetZ*(1-u);
    trailer.dx=Math.sin(tailA+tailDelta*u);trailer.dz=Math.cos(tailA+tailDelta*u);
    const yy=Math.max(heightAt(s,trailer.x,trailer.z)+.11,deckY(s,water,bus.turnPath[0])+.065);
    trailer.y=lerp(oldTrailerY,yy,u);
   }
 return {van,trailer};
}
export function touristEyePose(s,water,roads,lifts,tourist,visual){
 const path=tourist.path;
 if(!path?.length)return null;
 const n=Math.max(0,Math.min(path.length-1,tourist.progress||0));
 const p=smoothPathPose(path,n,s.size),{i,j,f}=p;
 let {x,z,dx,dz}=p,y=heightAt(s,x,z)+.05,eyeHeight=.30;
 const phase=tourist.phase;
 const road=phase==='carIn'||phase==='carOut';
 if(phase==='shuttle'){
  const bus=visual.shuttles.find(b=>b.passengers.includes(tourist.id));
  if(bus?.path?.length){
   const {van}=shuttlePose(s,water,roads,bus);
   return {x:van.x,y:van.y+.31,z:van.z,dx:van.dx,dz:van.dz};
  }
 }
 if(phase==='liftRide'){
  const profile=lifts.get(tourist.plan.lift);
  if(profile){const [x,y,z]=liftPose(profile,n/Math.max(1,path.length-1),.22);return {x,y:y-.32,z,dx:profile.dx,dz:profile.dz};}
 }
 if(road){
  y=Math.max(heightAt(s,x,z)+.11,lerp(deckY(s,water,path[i]),deckY(s,water,path[j]),f)+.065);
  eyeHeight=.24;
 }else if(phase==='expeditionDeparture'){
  const parking=s.buildings.find(b=>b.id===tourist.parking);
  if(parking){const [px,,pz]=point(s,parking.i),slot=tourist.slot??0;x=px+(slot%2?.245:-.245);z=pz+(slot>=2?.29:-.29);y=parkingY(s,parking.i)+.05;eyeHeight=.24;}
 }else if(phase==='liftWaiting'){
  const q=visual.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===tourist.plan.lift).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id);
  x=x-.45+(k%4)*.23;z=z+.41+Math.floor(k/4)*.21;y=heightAt(s,x,z)+.04;
 }else if(phase==='expeditionWaiting'){
  const q=visual.tourists.filter(t=>t.phase===phase&&t.path[0]===path[0]).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id);
  [x,y,z]=grounded(s,x-.38+(k%4)*.24,z+.30+Math.floor(k/4)*.23,.04);
 }else if(phase==='waiting'){
  const stop=s.buildings.find(b=>b.id===tourist.plan.pickup);
  if(stop){const q=visual.tourists.filter(t=>t.phase===phase&&t.plan.pickup===stop.id).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id),[sx,,sz]=point(s,stop.i);
   x=sx+(k%4<2?-.40:.38);z=sz+((k%2)*.33-.13)+Math.floor(k/4)*.26;y=parkingY(s,stop.i)+.05;}
 }else if(phase==='activity'&&tourist.type==='expedition'){
  const k=tourist.groupIndex??0,spread=Math.min(1,n+.15,path.length-1-n+.15),lag=.32+.23*k;
  const pose=smoothPathPose(path,Math.max(0,n-lag*spread),s.size),side=(k%2?1:-1)*(.13+.04*Math.floor(k/2));
  [x,y,z]=grounded(s,pose.x+pose.dz*side,pose.z-pose.dx*side,.05);dx=pose.dx;dz=pose.dz;
 }else if(phase==='activity'&&['boat','lake'].includes(tourist.type)){
  y=Math.max(heightAt(s,x,z)+.12,lerp(waterY(s,water,path[i]),waterY(s,water,path[j]),f)+.035);eyeHeight=.23;
 }else if(phase==='activity'&&tourist.type==='bike'){
  y=heightAt(s,x,z)+.16;eyeHeight=.56;
 }else{
  const exiting=phase==='walkBack'&&tourist.shuttleExit&&n<1;
  if(exiting){x+=tourist.shuttleExit[0]*(1-n);z+=tourist.shuttleExit[1]*(1-n);}
  const h=k=>Math.max(s.heights[k]+.05,roads?.has(k)?deckY(s,water,k)+.08:-Infinity,water.wet.has(k)?waterY(s,water,k)+.04:-Infinity);
  y=Math.max(heightAt(s,x,z)+.05,lerp(h(path[i]),h(path[j]),f));
  if(exiting)y=Math.max(y,lerp(parkingY(s,path[0])+.05,y,n));
  // Rentals are solid low-poly buildings, without modeled interiors. Keep
  // the visitor just outside their footprint when entering/leaving.
  for(const b of s.buildings){
   if(['parking','depot','pickup'].includes(b.type))continue;
   const [bx,,bz]=point(s,b.i),d=Math.hypot(x-bx,z-bz);
   if(d<.72){const sign=n<.5?1:-1,ux=d>.08?(x-bx)/d:dx*sign,uz=d>.08?(z-bz)/d:dz*sign;x=bx+ux*.72;z=bz+uz*.72;y=heightAt(s,x,z)+.05;}
  }
 }
 return {x,y:y+eyeHeight,z,dx,dz};
}
export function perspectiveCamera(target,yaw,pitch,aspect,fov=68){
 const eye=[-Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
 const right=norm(cross([0,1,0],eye)),up=cross(eye,right),sy=Math.tan(fov*Math.PI/360);
 return {target,eye,right,up,sx:sy*aspect,sy,perspective:true};
}
export function projectPoint(camera,p){
 const v=sub(p,camera.target),depth=-dot(v,camera.eye),w=camera.perspective?depth:1;
 if(camera.perspective&&depth<=.045)return null;
 return {x:dot(v,camera.right)/(camera.sx*w),y:dot(v,camera.up)/(camera.sy*w),depth};
}
export class Renderer{
 constructor(canvas){
  this.canvas=canvas;this.gl=canvas.getContext('webgl',{antialias:true,alpha:true});
  if(!this.gl)throw Error('WebGL není dostupný.');
  const gl=this.gl,vs='attribute vec3 p;attribute vec3 c;uniform vec3 target,right,up,eye;uniform vec2 scale;uniform float perspective;varying mediump vec3 col;varying mediump float distanceFog;void main(){vec3 v=p-target;float d=-dot(v,eye);vec2 xy=vec2(dot(v,right)/scale.x,dot(v,up)/scale.y);if(perspective>0.5){float zNear=0.045;float zFar=180.0;gl_Position=vec4(xy,((zFar+zNear)*d-2.0*zFar*zNear)/(zFar-zNear),d);}else{gl_Position=vec4(xy,d/100.0,1.0);}col=c;distanceFog=perspective*length(v);}';
  const fs='precision mediump float;varying mediump vec3 col;varying mediump float distanceFog;void main(){float fog=smoothstep(23.0,100.0,distanceFog);gl_FragColor=vec4(mix(col,vec3(0.70,0.82,0.83),fog),1.0);}';
  const shader=(type,source)=>{let sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
  this.program=gl.createProgram();gl.attachShader(this.program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(this.program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));gl.useProgram(this.program);
  this.pos=gl.getAttribLocation(this.program,'p');this.col=gl.getAttribLocation(this.program,'c');this.un={};for(const k of ['target','right','up','eye','scale','perspective'])this.un[k]=gl.getUniformLocation(this.program,k);
  this.staticBuffer=gl.createBuffer();this.routeBuffer=gl.createBuffer();this.dynamicBuffer=gl.createBuffer();gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  this.yaw=.43;this.pitch=.83;this.zoom=1;this.target=[0,5,0];this.hover=null;this.start=null;this.preview=[];this.state=null;this.len=0;this.lastDyn=0;this.motion=new MotionTimeline();this.followId=null;this.fpsView=null;this.fpsYaw=0;this.fpsPitch=-.055;this.fpsFov=68;this.fpsHeading=null;this.fpsFrame=null;
  this.resize();window.addEventListener('resize',()=>this.resize());
  const loop=t=>{this.draw(t);requestAnimationFrame(loop)};requestAnimationFrame(loop);
 }
 resize(){const rect=this.canvas.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.floor(rect.width*d));this.canvas.height=Math.max(1,Math.floor(rect.height*d));this.gl.viewport(0,0,this.canvas.width,this.canvas.height);this.aspect=this.canvas.width/this.canvas.height;}
 camera(){if(this.followId!==null&&this.fpsView)return this.fpsView;const {N}=geometry(this.state);let yaw=this.yaw,p=this.pitch;const eye=[Math.sin(yaw)*Math.cos(p),Math.sin(p),Math.cos(yaw)*Math.cos(p)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(eye,right);const sy=Math.max(22,28/this.aspect)*(N/42)/this.zoom;const target=this.target.map((v,i)=>v-(innerWidth<=640?up[i]*sy*.35:0));return {eye,right,up,sx:sy*this.aspect,sy,target};}
 setState(s){if(!this.state||s.size!==this.state.size){this.motion.reset();this.stopFollowing();this.hover=null;this.start=null;this.preview=[];}if(!this.state||s.size!==this.state.size||s.version!==this.state.version){const mesh=scene(s);const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,this.staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.STATIC_DRAW);this.len=mesh.v.length/6;gl.bindBuffer(gl.ARRAY_BUFFER,this.routeBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.routeOverlay.v),gl.STATIC_DRAW);this.routeLen=mesh.routeOverlay.v.length/6;this.water=flow(s);this.roads=roadNetwork(s);this.liftProfiles=new Map(s.lifts.map(l=>[l.id,liftProfile(s,l)]));}
  this.state=s;this.motion.push({tick:s.tick,tourists:s.tourists,shuttles:s.shuttles},performance.now());
 }
 pick(clientX,clientY){if(!this.state||this.followId!==null)return null;const {N,mid,idx}=geometry(this.state);const rect=this.canvas.getBoundingClientRect(),x=((clientX-rect.left)/rect.width*2-1),y=(1-(clientY-rect.top)/rect.height*2),{eye,right,up,sx,sy,target}=this.camera();
  const depth=Math.max(72,N*1.25);
  const o=target.map((v,i)=>v+right[i]*x*sx+up[i]*y*sy+eye[i]*depth);
  for(let t=0;t<depth*2.15;t+=.22){const p=o.map((v,i)=>v-eye[i]*t);if(p[0]<-mid||p[0]>mid||p[2]<-mid||p[2]>mid)continue;const i=idx(Math.max(0,Math.min(N-1,Math.round(p[0]+mid))),Math.max(0,Math.min(N-1,Math.round(p[2]+mid))));let h=heightAt(this.state,p[0],p[2]);if(this.water.surface.has(i))h=Math.max(h,waterY(this.state,this.water,i));if(this.roads?.has(i))h=Math.max(h,deckY(this.state,this.water,i));if(p[1]<=h)return i;}
  return null;
 }
 move(dx,dy){const {mid}=geometry(this.state);const {right,up,sx,sy}=this.camera(),w=this.canvas.clientWidth,h=this.canvas.clientHeight;this.target=this.target.map((v,i)=>v-right[i]*dx/w*sx*2+up[i]*dy/h*sy*2);this.target[1]=Math.max(1,Math.min(13,this.target[1]));this.target[0]=Math.max(-mid-4,Math.min(mid+4,this.target[0]));this.target[2]=Math.max(-mid-4,Math.min(mid+4,this.target[2]));}
 reset(){this.yaw=.43;this.pitch=.83;this.zoom=1;this.target=[0,5,0];}
 focus(i){let p=point(this.state,i);this.target=[p[0],p[1],p[2]];this.zoom=2;}
 bind(buf){const gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(this.pos);gl.vertexAttribPointer(this.pos,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(this.col);gl.vertexAttribPointer(this.col,3,gl.FLOAT,false,24,12);}
 followTourist(id){
  if(!this.state?.tourists?.some(t=>t.id===id))return false;
  this.followId=id;this.fpsYaw=0;this.fpsPitch=-.055;this.fpsFov=68;this.fpsView=null;this.fpsHeading=null;this.fpsFrame=null;this.hover=null;this.start=null;this.preview=[];
  return true;
 }
 stopFollowing(){this.followId=null;this.fpsView=null;this.fpsHeading=null;this.fpsFrame=null;}
 look(dx,dy){this.fpsYaw-=dx*.008;this.fpsPitch=Math.max(-1.15,Math.min(1.15,this.fpsPitch-dy*.006));}
 updateFollow(visual,t){
  if(this.followId===null)return;
  const tourist=visual.tourists.find(q=>q.id===this.followId);
  if(!tourist){if(!this.fpsView){const current=this.state.tourists.find(q=>q.id===this.followId);if(current)this.updateFollow({tourists:this.state.tourists,shuttles:this.state.shuttles},t);}return;}
  const p=touristEyePose(this.state,this.water,this.roads,this.liftProfiles,tourist,visual);
  if(!p)return;
  const heading=Math.atan2(p.dx,p.dz),dt=this.fpsFrame===null?16:Math.max(1,Math.min(100,t-this.fpsFrame)),blend=1-Math.exp(-dt/110);
  this.fpsFrame=t;
  if(this.fpsHeading===null)this.fpsHeading=heading;
  // A one-cell waiting path has no meaningful heading; retain the last one.
  else if(tourist.path.length>1||['shuttle','liftRide'].includes(tourist.phase)){
   const delta=Math.atan2(Math.sin(heading-this.fpsHeading),Math.cos(heading-this.fpsHeading));
   this.fpsHeading+=delta*blend;
  }
  let target=[p.x,p.y,p.z];
  if(this.fpsView)target=mix(this.fpsView.target,target,blend);
  target[1]=Math.max(target[1],heightAt(this.state,target[0],target[2])+.15);
  this.fpsView=perspectiveCamera(target,this.fpsHeading+this.fpsYaw,this.fpsPitch,this.aspect,this.fpsFov);
 }
 pickTourist(clientX,clientY){
  if(!this.state||this.followId!==null)return null;
  const rect=this.canvas.getBoundingClientRect(),cam=this.camera(),visual=this.lastVisual||{tourists:this.state.tourists,shuttles:this.state.shuttles},cx=(clientX-rect.left)/rect.width*2-1,cy=1-(clientY-rect.top)/rect.height*2;
  let best=null,score=15;
  for(const t of visual.tourists){
   if(!this.state.tourists.some(q=>q.id===t.id))continue;
   const p=touristEyePose(this.state,this.water,this.roads,this.liftProfiles,t,visual);if(!p)continue;
   const q=projectPoint(cam,[p.x,p.y,p.z]);if(!q)continue;
   const d=Math.hypot((q.x-cx)*rect.width/2,(q.y-cy)*rect.height/2);
   if(d<score){score=d;best=t.id;}
  }
  return best;
 }
 draw(t){
  if(!this.state)return;const visual=this.motion.sample(t);this.lastVisual=visual;this.updateFollow(visual,t);
  const gl=this.gl,{eye,right,up,sx,sy,target,perspective}=this.camera();
  if(perspective)gl.clearColor(.70,.82,.83,1);else gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);
  for(const [k,v] of Object.entries({target,right,up,eye}))gl.uniform3fv(this.un[k],v);
  gl.uniform1f(this.un.perspective,perspective?1:0);gl.uniform2f(this.un.scale,sx,sy);this.bind(this.staticBuffer);gl.drawArrays(gl.TRIANGLES,0,this.len);
  if(!perspective&&this.routeLen){this.bind(this.routeBuffer);gl.drawArrays(gl.TRIANGLES,0,this.routeLen);}
  const m=new Mesh(),s=this.state;const {coords,mid}=geometry(s);
  if(this.hover!==null){let [x,y,z]=point(s,this.hover);const yy=Math.max(y+.23,this.water.surface.has(this.hover)?waterY(s,this.water,this.hover)+.18:-Infinity,this.roads?.has(this.hover)?deckY(s,this.water,this.hover)+.15:-Infinity);flatDisc(m,s,x,z,.43,yy,hex('#ffe497'),12);}
  if(this.start!==null){let [x,y,z]=point(s,this.start);flatDisc(m,s,x,z,.48,Math.max(y+.25,this.water.surface.has(this.start)?waterY(s,this.water,this.start)+.2:-Infinity),hex('#fff1bd'),12);}
  if(this.preview.length>1)ribbon(m,s,this.preview,.16,hex('#fff2ad'),.17,this.previewType==='road'?lineHeight(s,this.water,'road'):(this.previewType==='boat'||this.previewType==='lake')?lineHeight(s,this.water,'water'):null);
  for(const p of this.water.rivers){
   if(p.length<2)continue;
   const h=lineHeight(s,this.water,'water');
   for(let k=0;k<Math.min(p.length,12);k++){
    const n=(t*.0011+k*3.1)%(p.length-1),pos=smoothPathPose(p,n,s.size);
    if(heightAt(s,pos.x,pos.z)<s.snowline){
     ribbon(m,s,p,.018,hex('#b2e3e8'),.075,h,(k%3-1)*.11,n,Math.min(p.length-1,n+.17));
    }
   }
  }
  if(perspective){
   // Gentle surface ripples in the lake without the overhead route overlay.
   for(const lake of this.water.lakes){
    if(lake.cells.length<8)continue;
    for(const i of lake.cells){
     if(rng(i*19)>.38)continue;
     const [x,,z]=point(s,i),y=lake.level+.028;
     if(heightAt(s,x,z)>y-.03)continue;
     const w=.11+rng(i*13)*.17,shift=Math.sin(t*.0012+i)*.12,zz=z+shift;
     m.quad([x-w,y,zz],[x+w,y,zz],[x+w*.85,y,zz+.018],[x-w*.85,y,zz+.018],hex('#69b0be'),false);
    }
   }
  }
  for(const l of s.lifts){
   if(!liftValid(s,l,this.water))continue;
   const profile=this.liftProfiles.get(l.id);if(!profile)continue;
   for(let k=0;k<3;k++)gondola(m,profile,1-((t*.00009+k/3)%1),-.22,hex('#d9c2a0'),false);
  }
  // Draw only actual server-simulated visitors. They drive, park, walk, rent,
  // use the tour and return to the same reserved space.
  for(const e of s.events||[]){if(!['active','closing'].includes(e.status))continue;const r=s.routes.find(r=>r.id===e.route);if(r)eventMarker(m,s,this.water,e,r);}
  const drawnGuides=new Set();
  for(const tourist of visual.tourists){
   const path=tourist.path;if(!path?.length)continue;
   const n=Math.min(path.length-1,tourist.progress),i=Math.min(Math.floor(n),path.length-1),j=Math.min(i+1,path.length-1),f=n-i;
   const pos=smoothPathPose(path,n,s.size);let {x,z,dx,dz}=pos;
   const exiting=tourist.phase==='walkBack'&&tourist.shuttleExit&&n<1;
   if(exiting){const f=1-n;x+=tourist.shuttleExit[0]*f;z+=tourist.shuttleExit[1]*f;}
   const ownerColor=hex(s.players.find(p=>p.id===tourist.owner)?.color||'#e4b85e');
   const co=tourist.eventPaid&&tourist.phase==='activity'&&sportEventType(tourist.type)?hex(SPORT_EVENTS[sportEventType(tourist.type)].color):ownerColor;
   const road=tourist.phase==='carIn'||tourist.phase==='carOut',followed=tourist.id===this.followId;
   if(road){
    const y=Math.max(heightAt(s,x,z)+.11,lerp(deckY(s,this.water,path[i]),deckY(s,this.water,path[j]),f)+.065);
    if(followed){vehicleBlock(m,x,y,z,dx,dz)(0,.06,.17,.27,.12,.17,co);continue;}
    car(m,x,y,z,dx,dz,co);
    if(tourist.phase==='carOut'&&tourist.reviewed&&Number.isInteger(tourist.reviewStars)){
     const radius=perspective?.16:Math.max(.31,Math.min(1.7,2*sy*11/Math.max(1,this.canvas.clientHeight||720)));
     satisfactionIcon(m,x,y+.10,z,tourist.reviewStars,radius,right,up,eye);
    }
   }else{
    const parking=s.buildings.find(b=>b.id===tourist.parking);
    if(parking&&!(followed&&tourist.phase==='expeditionDeparture')){const [px,py,pz]=point(s,parking.i,.11),slot=tourist.slot??0;car(m,px+(slot%2? .245:-.245),parkingY(s,parking.i)+.05,pz+(slot>=2?.29:-.29),0,1,ownerColor,.87);}
    if(tourist.phase==='shuttle'||tourist.phase==='expeditionDeparture')continue;
    if(followed&&!(tourist.type==='expedition'&&tourist.phase==='activity')){
     if(tourist.phase==='activity'&&['boat','lake'].includes(tourist.type)){
      const y=Math.max(heightAt(s,x,z)+.12,lerp(waterY(s,this.water,path[i]),waterY(s,this.water,path[j]),f)+.035);kayak(m,x,y,z,dx,dz,co,true,t+tourist.id*137);
     }
     if(tourist.phase==='activity'&&tourist.type==='bike')vehicleBlock(m,x,heightAt(s,x,z)+.16,z,dx,dz)(0,.34,.15,.19,.025,.03,hex('#c3cdd0'));
     continue;
    }
    if(tourist.phase==='liftRide'){
     const profile=this.liftProfiles.get(tourist.plan.lift);if(profile)gondola(m,profile,n/Math.max(1,path.length-1),.22,co,true);
     continue;
    }
    if(tourist.phase==='liftWaiting'){
     const q=visual.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===tourist.plan.lift).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id);
     const xx=x-.45+(k%4)*.23,zz=z+.41+Math.floor(k/4)*.21,y=heightAt(s,xx,zz)+.04;
     m.box(xx,y,zz,.13,.23,.13,co);m.cone(xx,y+.23,zz,.077,.09,hex('#f2d2b1'),5,.055);continue;
    }
    if(tourist.phase==='expeditionWaiting'){
     const queue=visual.tourists.filter(q=>q.phase==='expeditionWaiting'&&q.path[0]===path[0]).sort((a,b)=>a.id-b.id),k=queue.findIndex(q=>q.id===tourist.id);
     const [xx,yy,zz]=grounded(s,x-.38+(k%4)*.24,z+.30+Math.floor(k/4)*.23,.04);
     walker(m,xx,yy,zz,0,1,co,t,false);
     continue;
    }
    if(tourist.type==='expedition'&&tourist.phase==='activity'){
     // Distinct hikers in a staggered formation; exactly one guide per group.
     const k=tourist.groupIndex??0,spread=Math.min(1,n+.15,path.length-1-n+.15),lag=.32+.23*k;
     const pose=smoothPathPose(path,Math.max(0,n-lag*spread),s.size),side=(k%2?1:-1)*(.13+.04*Math.floor(k/2));
     const [xx,yy,zz]=grounded(s,pose.x+pose.dz*side,pose.z-pose.dx*side,.05);
     if(!followed){walker(m,xx,yy,zz,pose.dx,pose.dz,co,t+tourist.id*73,true);
     m.box(xx-pose.dx*.072,yy+.15,zz-pose.dz*.072,.11,.14,.12,hex('#b98a53'));}
     if(!drawnGuides.has(tourist.groupId)){
      drawnGuides.add(tourist.groupId);const g=smoothPathPose(path,Math.min(path.length-1,n+.34),s.size),[gx,gy,gz]=grounded(s,g.x,g.z,.05);
      walker(m,gx,gy,gz,g.dx,g.dz,hex('#e8b84b'),t,true);
      m.box(gx,gy+.31,gz,.17,.035,.17,hex('#ead59f'));m.cone(gx,gy+.345,gz,.075,.05,hex('#d5b878'),6,.045);
      const fx=gx+g.dz*.15,fz=gz-g.dx*.15;
      m.box(fx,gy+.08,fz,.028,.64,.028,hex('#594e3c'));
      m.tri([fx,gy+.72,fz],[fx,gy+.49,fz],[fx+g.dz*.25,gy+.60,fz-g.dx*.25],hex('#f4cc52'),false);
     }
     continue;
    }
    if(tourist.phase==='waiting'){
     const stop=s.buildings.find(b=>b.id===tourist.plan.pickup);if(!stop)continue;
     const queue=visual.tourists.filter(q=>q.phase==='waiting'&&q.plan.pickup===stop.id).sort((a,b)=>a.id-b.id),k=queue.findIndex(q=>q.id===tourist.id);
     const [sx,,sz]=point(s,stop.i),xx=sx+(k%4<2?-.40:.38),zz=sz+((k%2)*.33-.13)+Math.floor(k/4)*.26,yy=parkingY(s,stop.i)+.05;
     m.box(xx,yy,zz,.13,.23,.13,co);m.cone(xx,yy+.23,zz,.077,.09,hex('#f2d2b1'),5,.055);kayak(m,xx,yy+.015,zz+.18,1,0,co,true);
     continue;
    }
    if(tourist.phase==='activity'&&(tourist.type==='boat'||tourist.type==='lake')){
     const y=Math.max(heightAt(s,x,z)+.12,lerp(waterY(s,this.water,path[i]),waterY(s,this.water,path[j]),f)+.035);
     kayak(m,x,y,z,dx,dz,co,false,t+tourist.id*137);
    }else{
     let y=heightAt(s,x,z)+.05;
     if(tourist.phase==='activity'&&tourist.type==='bike'){cyclist(m,x,Math.max(y,heightAt(s,x,z)+.16),z,dx,dz,co,t);continue;}
     const sampleWalkHeight=k=>Math.max(s.heights[k]+.05,this.roads?.has(k)?deckY(s,this.water,k)+.08:-Infinity,this.water.wet.has(k)?waterY(s,this.water,k)+.04:-Infinity);
     y=Math.max(y,lerp(sampleWalkHeight(path[i]),sampleWalkHeight(path[j]),f));
     if(exiting)y=Math.max(y,lerp(parkingY(s,path[0])+.05,y,n));
     walker(m,x,y,z,dx,dz,co,t+tourist.id*73,tourist.phase!=='activity');
     if((tourist.type==='boat'||tourist.type==='lake')&&(tourist.phase==='walkToStart'||tourist.phase==='walkToPickup'||tourist.phase==='lakeReturn'))kayak(m,x,y+.33,z,dx,dz,co,true);
     if(tourist.phase==='activity'&&tourist.type==='ski'){m.box(x-.08,y-.02,z,.045,.02,.32,hex('#e6f4ff'));m.box(x+.08,y-.02,z,.045,.02,.32,hex('#e6f4ff'));}
    }
   }
  }
  // Server-simulated minibuses pull a trailer along the road; loaded boats
  // become visible on the trailer at boarding and disappear after unloading.
  for(const bus of visual.shuttles){
   const path=bus.path;if(!path?.length)continue;
   const {van,trailer}=shuttlePose(s,this.water,this.roads,bus),team=hex(s.players.find(p=>p.id===bus.owner)?.color||'#efb05d');
   if(!visual.tourists.some(q=>q.id===this.followId&&q.phase==='shuttle'&&bus.passengers.includes(q.id))){minibus(m,van.x,van.y,van.z,van.dx,van.dz,team,bus.phase==='loading'||bus.phase==='unloading');}
   else vehicleBlock(m,van.x,van.y,van.z,van.dx,van.dz)(0,.07,.29,.34,.14,.22,team);
   boatTrailer(m,trailer.x,trailer.y,trailer.z,trailer.dx,trailer.dz,bus.passengers.length,team);
  }
  this.bind(this.dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.v),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,m.v.length/6);
 }
}
