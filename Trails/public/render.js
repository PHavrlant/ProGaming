import {SPORT_EVENTS,sportEventType,geometry,MONUMENTS,N,coords,idx,inside,neighbors,flow,snowy,ROUTES,routeActive,publicRoad,roadNetwork,liftValid,ziplineCableHeight,ziplineValid,ZIPLINE_CABLE_HEIGHT} from './world.js';
import {MotionTimeline} from './motion.js';
import {SUN,vertexShader,fragmentShader,shadowVertex,shadowFragment,skyVertex,skyFragment,isQuality,qualityPreset} from './graphics.js';

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const mul=(a,n)=>a.map(v=>Math.max(0,Math.min(1,v*n)));
const hex=x=>[parseInt(x.slice(1,3),16)/255,parseInt(x.slice(3,5),16)/255,parseInt(x.slice(5,7),16)/255];
const norm=v=>{let l=Math.hypot(...v)||1;return v.map(x=>x/l)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((r,v,i)=>r+v*b[i],0);
const rng=n=>{let v=Math.sin(n*127.1+34.89)*43758.5453;return v-Math.floor(v)};
const light=norm(SUN);
const clamp01=v=>Math.max(0,Math.min(1,v));
const eased=t=>{t=clamp01(t);return t*t*(3-2*t)};
export function sunBasis(size){const eye=light,right=norm(cross([0,1,0],eye)),up=cross(eye,right);return {eye,right,up,radius:size*.81+12};}
function tri(a,b,c,col,shade=true){
 let n=norm(cross(sub(b,a),sub(c,a)));if(n[1]<0&&Math.abs(n[1])>.35)n=n.map(v=>-v);
 const l=shade?.66+.39*Math.max(0,dot(n,light)):1;
 const color=shade?col.map((v,k)=>clamp01(v*l+(k===2?.020:k===1?.009:0)*(1-l))):col;return [...a,...color,...b,...color,...c,...color];
}
class Mesh{
 constructor(settings=qualityPreset('high')){this.v=[];this.settings=settings;}
 tri(a,b,c,col,shade=true){this.v.push(...tri(a,b,c,col,shade));}
 gradient(a,b,c,ca,cb,cc){this.v.push(...a,...ca,...b,...cb,...c,...cc);}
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
// Broad biome patches, altitude and face gradient, rather than a single
// green shade per height. These colors are also used by the setup preview.
export function terrainPalette(h,x,z,slope,snowline=9.3){
 const mottling=.50+.24*Math.sin(x*.31+Math.sin(z*.23)*2)+.18*Math.cos(z*.27-x*.09)+.08*Math.sin(x*.91+z*.48);
 const meadow=mix(hex('#a7bc6c'),hex('#74a56d'),clamp01(mottling));
 const upland=mix(hex('#729b65'),hex('#4d806a'),clamp01(mottling));
 let c=mix(meadow,upland,eased((h-1.6)/5.5));
 const rock=mix(hex('#b2a794'),hex('#647b79'),clamp01(.32+.45*mottling));
 c=mix(c,rock,eased((slope-.47)/1.15)*(.78+.18*eased((h-5)/4)));
 const snow=eased((h-(snowline-.6))/1.6),frost=mix(hex('#d2e1df'),hex('#fbf5e5'),eased((h-snowline)/3.3));
 return mix(c,frost,snow*(1-.68*eased((slope-.95)/1.45)));
}
function terrainColor(a,b,c,seed,s){
 const v=norm(cross(sub(b,a),sub(c,a))),slope=Math.hypot(v[0],v[2])/Math.max(.05,Math.abs(v[1])),h=(a[1]+b[1]+c[1])/3,x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
 return mul(terrainPalette(h,x,z,slope,s.snowline),.96+.08*rng(seed));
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
function ribbon(m,s,path,width,color,offset,heightFn=null,center=0,from=0,to=path.length-1,conform=false){
 if(path.length<2||to<=from)return;
 const samples=Math.max(2,Math.ceil((to-from)*((m.settings?.ribbonSamples??12)+(conform?2:0)))),lanes=Math.max(1,Math.ceil(2*width/((m.settings?.ribbonLane??.16)*(conform?.8:1))));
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
const isRoadPad=(s,i)=>s.buildings.some(b=>b.i===i&&['parking','depot','pickup'].includes(b.type));
export function deckY(s,water,i){
 const {GATE_Z,coords}=geometry(s);
 // Leave enough headroom for kayaks below the long classic lake crossing.
 const clearance=s.mapSeed===null&&coords(i)[1]===GATE_Z?.46:.20;
 return Math.max(s.heights[i]+.07,(water.surface.get(i)??-Infinity)+clearance,isRoadPad(s,i)?parkingY(s,i):-Infinity);
}
const lerp=(a,b,t)=>a+(b-a)*t;
// A dry road is a conforming decal-like strip, not a flat deck stretched
// between tile centers. Only water crossings and raised facility pads need
// an engineered deck and a ramp to adjoining dry terrain.
const ROAD_SHOULDER=.025,ROAD_SURFACE=.048,ROAD_MARKING=.071;
const raisedRoadEnd=(s,water,i)=>water.wet.has(i)||isRoadPad(s,i);
const roadAnchorHeight=(s,water,i)=>raisedRoadEnd(s,water,i)?deckY(s,water,i):s.heights[i];
export function roadDeckHeight(s,water,a,b,t){
 return raisedRoadEnd(s,water,a)||raisedRoadEnd(s,water,b)?lerp(roadAnchorHeight(s,water,a),roadAnchorHeight(s,water,b),t):-Infinity;
}
export function roadSurfaceHeight(s,water,a,b,t,x,z){
 return Math.max(grounded(s,x,z,0)[1],roadDeckHeight(s,water,a,b,t))+ROAD_SURFACE;
}
// Fit a local surface tangent over the wheelbase and track width. Sampling
// the rendered deck rather than the underlying riverbed keeps bridge traffic
// level; sampling the ground on dry roads makes uphill/downhill cars lean.
export const VEHICLE_DIMENSIONS=Object.freeze({
 car:{wheelbase:.32,track:.268},van:{wheelbase:.44,track:.33},trailer:{wheelbase:.40,track:.36},bike:{wheelbase:.36,track:.055}
});
// Limit vehicle crossfall independently of the terrain-conforming road mesh.
export const MAX_ROAD_BANK=.16;
const limitGrade=v=>Math.max(-1.6,Math.min(1.6,v));
function surfaceGrade(height,dimensions){
 const {wheelbase,track}=dimensions,f=wheelbase/2,r=track/2;
 const fl=height(f,-r),fr=height(f,r),bl=height(-f,-r),br=height(-f,r);
 return {grade:limitGrade(((fl+fr)-(bl+br))/(2*wheelbase)),bank:limitGrade(((fr+br)-(fl+bl))/(2*track))};
}
export function roadVehiclePose(s,water,path,n,dimensions=VEHICLE_DIMENSIONS.car,heading=null){
 const p=heading||smoothPathPose(path,n,s.size),{x,z,dx,dz,i,j,f}=p;
 const y=roadSurfaceHeight(s,water,path[i],path[j],f,x,z);
 if(path.length===1)return {x,y,z,dx,dz,grade:0,bank:0};
 // Convert physical wheel offsets into the corresponding spline parameter.
 // At ends smoothPathPose extrapolates horizontally but clamps its deck index.
 const a=smoothPathPose(path,n-.05,s.size),b=smoothPathPose(path,n+.05,s.size);
 const speed=Math.max(.35,Math.hypot(b.x-a.x,b.z-a.z)/.1);
 const grade=surfaceGrade((forward,side)=>{
  const q=smoothPathPose(path,n+forward/speed,s.size);
  return roadSurfaceHeight(s,water,path[q.i],path[q.j],q.f,x+dx*forward+dz*side,z+dz*forward-dx*side);
 },dimensions);
 // Facility pads are level. Blend into their flat platform rather than
 // snapping from the access-road grade when the bus or car stops.
 let blend=1;
 const start=path[0],end=path.at(-1);
 if(isRoadPad(s,start))blend=Math.min(blend,clamp01(Math.max(0,n)*speed/.48));
 if(isRoadPad(s,end))blend=Math.min(blend,clamp01(Math.max(0,path.length-1-n)*speed/.48));
 return {x,y,z,dx,dz,grade:grade.grade*blend,bank:Math.max(-MAX_ROAD_BANK,Math.min(MAX_ROAD_BANK,grade.bank))*blend};
}
export function bicyclePose(s,path,n,downhill=false){
 const {x,z,dx,dz}=smoothPathPose(path,n,s.size),height=(f,r)=>grounded(s,x+dx*f+dz*r,z+dz*f-dx*r,0)[1];
 const {grade,bank}=surfaceGrade(height,VEHICLE_DIMENSIONS.bike);
 // Bicycles stay mostly upright across the slope, unlike four-wheel vehicles.
 return {x,y:height(0,0)+(downhill?.134:.144),z,dx,dz,grade,bank:bank*.30};
}
// Existing low-poly models are built flat. Rotate their whole mesh about the
// ground contact point, preserving wheels, chassis, driver, trailer cargo,
// and all details as one rigid body. Flat paths leave vertices unchanged.
export function gradeVehicleMesh(m,pose,draw){
 const start=m.v.length;draw();
 const {x,y,z,dx,dz,grade=0,bank=0}=pose;
 if(Math.abs(grade)+Math.abs(bank)<1e-8)return;
 const forward=norm([dx,grade,dz]),up=norm(cross(forward,[dz,bank,-dx])),right=norm(cross(up,forward));
 for(let k=start;k<m.v.length;k+=6){
  const wx=m.v[k]-x,wy=m.v[k+1]-y,wz=m.v[k+2]-z;
  const r=wx*dz-wz*dx,f=wx*dx+wz*dz;
  m.v[k]=x+right[0]*r+up[0]*wy+forward[0]*f;
  m.v[k+1]=y+right[1]*r+up[1]*wy+forward[1]*f;
  m.v[k+2]=z+right[2]*r+up[2]*wy+forward[2]*f;
 }
}
function walkSurfaceHeight(s,water,roads,a,b,t,x,z){
 const raised=k=>water.wet.has(k)||isRoadPad(s,k);
 const h=k=>roads?.has(k)||isRoadPad(s,k)?roadAnchorHeight(s,water,k):water.wet.has(k)?waterY(s,water,k):s.heights[k];
 return Math.max(heightAt(s,x,z),raised(a)||raised(b)?lerp(h(a),h(b),t):-Infinity)+.05;
}
function lineHeight(s,water,kind){
 if(kind==='water')return (a,b,t)=>lerp(waterY(s,water,a),waterY(s,water,b),t);
 // Cache endpoints of the current segment; all the ribbon's lane samples
 // share that pair even when the terrain height differs across the width.
 let from,to,ya,yb,raised;
 return (a,b,t)=>{
  if(a!==from||b!==to){from=a;to=b;raised=raisedRoadEnd(s,water,a)||raisedRoadEnd(s,water,b);if(raised){ya=roadAnchorHeight(s,water,a);yb=roadAnchorHeight(s,water,b);}}
  return raised?lerp(ya,yb,t):-Infinity;
 };
}
function drawRoad(m,s,path,water,main=false){
 const h=lineHeight(s,water,'road'),width=main?.43:.32,outer=width+.045,end=path.length-1;
 // Close the visible shoulder edge against the landscape; over water make
 // a shallow solid bridge slab instead of an exposed floating ribbon.
 for(const side of [-1,1]){
  const edge=n=>stripPoint(s,path,n,side*outer,ROAD_SHOULDER,h);
  const base=q=>[q[0],Math.max(heightAt(s,q[0],q[2])-.012,q[1]-.12),q[2]];
  let a=edge(0);const samples=(m.settings?.ribbonSamples??12)+2;
  for(let k=1;k<=end*samples;k++){const b=edge(k/samples);m.quad(a,b,base(b),base(a),hex('#8c897e'),false);a=b;}
 }
 ribbon(m,s,path,outer,hex('#b5ad99'),ROAD_SHOULDER,h,0,0,end,true);
 ribbon(m,s,path,width,hex('#4a5355'),ROAD_SURFACE,h,0,0,end,true);
 // Thin continuous white edges and dashes spaced by real curve length.
 if(main){for(const side of [-1,1])ribbon(m,s,path,.014,hex('#f3eee1'),ROAD_MARKING,h,side*(width-.04),0,end,true);}
 const table=pathLengths(path,s.size),step=main?1.8:2.1,dash=main?.66:.52;
 for(let d=.4;d<table.total-.15;d+=step){
  ribbon(m,s,path,main?.019:.015,hex('#e7d9a8'),ROAD_MARKING+.005,h,0,paramAt(table,d),paramAt(table,Math.min(table.total,d+dash)),true);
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
function cyclist(m,x,y,z,dx,dz,c,t,rider=true,downhill=false){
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
 if(!rider)return;
 // Lean forward on the frame; alternate two pedaling legs.
 block(0,.34,-.03,.15,.17,.13,c);
 m.cone(x+dx*.045,y+.51,z+dz*.045,.075,.09,skin,6,.05);
 m.cone(x+dx*.045,y+.575,z+dz*.045,.083,.045,c,6,.055);
 for(const side of [-1,1]){
  const a=(downhill?0:t*.013)+(side===1?Math.PI:0),foot=pos(side*.06,.135+.046*Math.sin(a),.045*Math.cos(a)),hip=pos(side*.06,.35,-.065),knee=pos(side*.07,.25,.07+.025*Math.cos(a));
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
 // The low blade must travel from the bow toward the stern while
 // submerged. The upper blade performs the opposite, forward recovery.
 const phase=t*Math.PI*2/1450,roll=.78*Math.sin(phase),yaw=-.70*Math.cos(phase);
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
function kayakWake(m,x,y,z,dx,dz,time){
 const f=(Math.sin(time*.005)+1)*.5,rx=dz,rz=-dx,at=(u,d)=>[x+rx*u+dx*d,y-.025,z+rz*u+dz*d],foam=hex('#a2dacb');
 for(const side of [-1,1]){
  const off=.06+.035*f;
  m.quad(at(side*off,-.27),at(side*(off+.10),-.52-.05*f),at(side*(off+.08),-.55-.05*f),at(side*(off-.018),-.28),foam,false);
 }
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
 const wood=hex('#9d7856'),dark=hex('#3b4844'),glass=hex('#8dc1cb'),snow=snowy(s,b.i);
 const base=hex('#eee0c3'),roofColors={office:'#b45f45',boat:'#317d8b',bike:'#c88e42',ski:'#4a6478',lodge:'#965d50',expedition:'#64805a',zipline:'#bd7945'};
 const r=hex(roofColors[b.type]),w=b.type==='lodge'?1.48:b.type==='office'?1.22:1.04,h=b.type==='lodge'?1.15:.8,d=b.type==='lodge'?1.16:.86;
 disc(m,s,x,z,.79,hex('#b4b299'),.04,8);
 m.box(x,y-.05,z,w+.06,.21,d+.06,hex('#8d9181'));m.box(x,y+.13,z,w,h,d,base);
 for(const a of [-1,1])for(const c of [-1,1])m.box(x+a*(w*.5-.026),y+.14,z+c*(d*.5-.026),.074,h,.074,wood);
 m.box(x,y+.20,z,w+.025,.065,d+.025,wood);m.box(x,y+h+.09,z,w+.025,.065,d+.025,wood);
 m.roof(x,y+.13+h,z,w+.20,.42,d+.17,snow?mix(r,hex('#e8f4f4'),.72):r);
 m.box(x-.28,y+.16,z+d/2+.018,.22,.52,.039,wood);m.box(x-.28,y+.185,z+d/2+.04,.155,.455,.027,dark);
 m.box(x-.23,y+.37,z+d/2+.06,.025,.025,.025,hex('#e5c779'));
 for(let t=0;t<(b.type==='lodge'?3:2);t++){
  const xx=x-.03+t*.22,zz=z+d/2+.024;
  m.box(xx,y+.48,zz,.19,.24,.046,wood);m.box(xx,y+.51,zz+.023,.144,.18,.025,glass);
  m.box(xx,y+.51,zz+.041,.019,.18,.01,hex('#f6e8ce'));m.box(xx,y+.59,zz+.041,.14,.018,.01,hex('#f6e8ce'));
  m.box(xx,y+.464,zz+.038,.21,.038,.067,wood);
 }
 m.box(x+w/2+.02,y+.47,z,.045,.24,.31,wood);m.box(x+w/2+.043,y+.50,z,.024,.18,.255,glass);m.box(x+w/2+.06,y+.58,z,.012,.02,.25,hex('#f6e8ce'));
 m.box(x+.32,y+h+.32,z-.24,.12,.34,.15,hex('#94786b'));
 m.box(x-w*.62,y+.05,z+d*.52,.035,1.55,.035,dark);
 m.box(x-w*.62+.18,y+1.29,z+d*.52,.36,.25,.045,team);
 if(b.type==='boat'){for(let k=0;k<2;k++){const xx=x-.29+k*.55; m.box(xx,y+.055,z+.81,.28,.05,.51,wood);kayak(m,xx,y+.12,z+.81,0,1,k?hex('#edb652'):hex('#df7647'),true);}}
 if(b.type==='ski'){m.box(x+.72,y+.07,z,.22,.07,.63,dark);for(let k=0;k<4;k++){m.box(x+.72,y+.12,z-.24+k*.16,.07,.57,.035,k%2?team:hex('#e58257'));}}
 if(b.type==='expedition'){
  m.box(x,y+.13,z+.54,.50,.30,.15,wood);m.box(x,y+.41,z+.58,.46,.25,.06,team);
  m.box(x+.65,y+.06,z+.45,.055,1.14,.055,dark);m.tri([x+.65,y+1.17,z+.45],[x+.65,y+.83,z+.45],[x+1.00,y+1.00,z+.45],hex('#f6d575'),false);
  for(let k=0;k<2;k++)m.box(x-.67,y+.12,z-.19+k*.30,.23,.31,.22,k?hex('#daad72'):hex('#829b6f'));
 }
 if(b.type==='zipline'){
  m.box(x,y+.10,z+.61,.72,.14,.29,dark);
  for(const off of [-.24,0,.24]){m.box(x+off,y+.24,z+.59,.04,.55,.035,wood);m.box(x+off,y+.54,z+.62,.14,.14,.06,hex('#f6ca6a'));}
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
export function ziplinePose(s,path,progress){
 const a=point(s,path[0]),b=point(s,path.at(-1)),f=clamp01(progress/Math.max(1,path.length-1)),d=Math.hypot(b[0]-a[0],b[2]-a[2])||1;
 return {x:lerp(a[0],b[0],f),z:lerp(a[2],b[2],f),y:ziplineCableHeight(s,path[0],path.at(-1),f),dx:(b[0]-a[0])/d,dz:(b[2]-a[2])/d};
}
function drawZipline(m,s,path,color,valid=true,preview=false){
 const metal=hex('#5a6265'),wood=hex('#9d7951'),deck=hex('#d3b288');
 if(valid){
  let a=ziplinePose(s,path,0),samples=Math.max(16,path.length*4);
  for(let k=1;k<=samples;k++){const b=ziplinePose(s,path,(path.length-1)*k/samples);beam(m,[a.x,a.y,a.z],[b.x,b.y,b.z],preview?.07:.038,preview?color:hex('#4d565a'));a=b;}
 }
 if(preview)return;
 for(const n of [0,path.length-1]){
  const p=ziplinePose(s,path,n),base=s.heights[path[n===0?0:path.length-1]];
  const block=vehicleBlock(m,p.x,base,p.z,p.dx,p.dz);
  block(0,.68,0,.86,.12,.92,deck);
  for(const side of [-1,1])for(const forward of [-1,1])block(side*.36,.02,forward*.35,.09,.67,.09,wood);
  for(const side of [-1,1]){
   block(side*.30,.80,0,.09,ZIPLINE_CABLE_HEIGHT-.80,.09,metal);
   block(side*.41,.80,0,.055,.32,.80,wood);
  }
  block(0,ZIPLINE_CABLE_HEIGHT-.045,0,.70,.09,.10,metal);
  block(0,ZIPLINE_CABLE_HEIGHT+.055,0,.31,.18,.09,color);
  for(let k=0;k<4;k++)block(0,k*.17+.015,-.57-k*.14,.53,.14,.20,deck);
 }
}
function ziplineRider(m,p,color){
 const {x,y,z,dx,dz}=p,metal=hex('#454f51'),skin=hex('#f1cfad'),harness=hex('#f1c754'),pt=(u,v,w)=>[x+dz*u+dx*w,y+v,z-dx*u+dz*w];
 beam(m,pt(0,0,-.045),pt(0,-.46,0),.035,metal);
 const block=vehicleBlock(m,x,y-.69,z,dx,dz);
 block(0,.18,0,.14,.24,.14,color);block(0,.17,0,.17,.055,.15,harness);
 m.cone(x,y-.27,z,.078,.09,skin,6,.052);m.cone(x,y-.185,z,.082,.045,harness,6,.054);
 for(const side of [-1,1]){
  beam(m,pt(side*.068,-.32,0),pt(side*.105,-.18,.05),.038,color);
  beam(m,pt(side*.105,-.18,.05),pt(side*.03,-.095,0),.026,skin);
  beam(m,pt(side*.04,-.48,0),pt(side*.08,-.57,.14),.045,metal);
  beam(m,pt(side*.08,-.57,.14),pt(side*.075,-.73,.16),.037,metal);
 }
}
function drawDownhill(m,s,path,active){
 ribbon(m,s,path,.25,hex('#93755b'),.085);
 ribbon(m,s,path,.17,hex(active?'#ca875e':'#ac9b8a'),.125);
 // Trail blaze stakes and small downhill arrows distinguish MTB singletrack.
 for(let k=1;k<path.length-1;k+=3){
  const p=smoothPathPose(path,k,s.size),x=p.x+p.dz*.32,z=p.z-p.dx*.32,y=heightAt(s,x,z)+.06;
  m.box(x,y,z,.041,.44,.041,hex('#544b3e'));
  m.box(x,y+.31,z,.15,.12,.055,hex('#dc8554'));
 }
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
function gondola(m,profile,f,side,color,occupied,withBike=false){
 const [x,y,z]=liftPose(profile,f,side);m.box(x,y-.24,z,.038,.24,.038,hex('#5c7177'));
 m.box(x,y-.52,z,.29,.12,.29,color);m.box(x,y-.41,z,.265,.16,.265,hex(occupied?'#82afbf':'#b0c8cc'));m.box(x,y-.25,z,.29,.045,.29,color);
 if(occupied)m.box(x,y-.55,z,.31,.035,.28,hex('#384e55'));
 if(withBike){const dx=profile.dx,dz=profile.dz;beam(m,[x,y-.4,z],[x+dz*.28,y-.4,z-dx*.28],.036,hex('#53646a'));cyclist(m,x+dz*.28,y-.63,z-dx*.28,dx,dz,hex('#e9a461'),0,false);}

}
function lakeTriangle(m,triPoints,y,frozen=false){
 const poly=[];
 const shade=depth=>frozen?mix(hex('#dcebe6'),hex('#9ec8d4'),clamp01(depth)):mix(hex('#73cbbb'),hex('#267e9b'),eased(depth/1.35));
 for(let k=0;k<3;k++){
  const a=triPoints[k],b=triPoints[(k+1)%3],ain=a[1]<=y,bin=b[1]<=y;
  if(ain)poly.push({p:[a[0],y,a[2]],c:shade(y-a[1])});
  if(ain!==bin){const f=(y-a[1])/(b[1]-a[1]);poly.push({p:[lerp(a[0],b[0],f),y,lerp(a[2],b[2],f)],c:shade(0)});}
 }
 for(let k=1;k+1<poly.length;k++)m.gradient(poly[0].p,poly[k].p,poly[k+1].p,poly[0].c,poly[k].c,poly[k+1].c);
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
// A small library of original faceted foliage and rock shapes. Vegetation
// is seeded and regenerated from the map, never part of the shared economy.
function facetedCrown(m,x,y,z,rx,ry,rz,seed,col){
 const n=m.settings.crownSides,ring=(i,h,r)=>{const a=i*2*Math.PI/n+seed*.37;return [x+Math.cos(a)*rx*r,y+h*ry,z+Math.sin(a)*rz*r];};
 for(let k=0;k<n;k++){
  const a=ring(k,-.21,.84),b=ring(k+1,-.21,.84),u=ring(k,.28,1),v=ring(k+1,.28,1),color=mul(col,.89+.18*rng(seed+k*17));
  m.tri([x,y-ry*.64,z],b,a,color,true);m.quad(a,b,v,u,color,true);m.tri(u,v,[x+rx*.1,y+ry,z-rz*.1],color,true);
 }
}
function pine(m,x,y,z,r,h,seed,color,snow=false){
 m.box(x,y,z,.075,h*.55,.075,hex('#74604a'));
 // Broad lower branches and narrower overlapping levels leave a sculpted
 // silhouette, with varied color and warm sun-facing facets.
 const tiers=m.settings.treeTiers;
 for(let k=0;k<tiers;k++){
  const f=tiers===1?0:k*2/(tiers-1),rr=r*(1-.23*f),base=y+h*(.12+.23*f),hh=h*(tiers===1?.96:.57-.035*f);
  m.cone(x,base,z,rr,hh,mul(color,.86+.13*f),6,.015);
  if(snow&&(k>0||tiers===1))m.cone(x,base+hh*.53,z,rr*.52,hh*.48,hex('#e5eee5'),6,.012);
 }
}
function broadleaf(m,x,y,z,r,h,seed,col){
 m.box(x,y,z,.10,h*.65,.10,hex('#80654b'));
 facetedCrown(m,x,y+h*.54,z,r,h*.48,r*.85,seed,col);
 if(m.settings.level>0&&rng(seed+13)>.55)facetedCrown(m,x+r*.36,y+h*.71,z-r*.18,r*.56,h*.31,r*.65,seed+7,mul(col,1.10));
}
function boulder(m,x,y,z,r,seed,snow){
 const col=snow?hex('#c7d4d1'):mix(hex('#929286'),hex('#b4b1a0'),rng(seed+8));
 facetedCrown(m,x,y+r*.24,z,r,r*.65,r*.75,seed,col);
}
function grassTuft(m,s,x,z,seed,color,scale=.12){
 const y=heightAt(s,x,z)+.019;
 for(let k=0;k<3;k++){const a=rng(seed+k*9)*Math.PI*2,r=scale*(.15+.22*rng(seed+k+5)),h=scale*(.7+.45*rng(seed+k*3)),dx=Math.cos(a),dz=Math.sin(a);
  m.tri([x-dz*r,y,z+dx*r],[x+dz*r,y,z-dx*r],[x+dx*scale*.42,y+h,z+dz*scale*.42],color,true);
 }
}
export function scene(s,quality='high'){
 const settings=qualityPreset(quality);
 const {N,mid,idx,coords,neighbors,publicRoad}=geometry(s);
 const m=new Mesh(settings);m.routeOverlay=new Mesh(settings);m.water=new Mesh(settings);const water=flow(s),occupied=new Set(s.buildings.map(b=>b.i)),trail=new Set(s.routes.flatMap(r=>r.path)),roads=roadNetwork(s);for(const l of s.lifts){l.path.forEach(i=>trail.add(i));}
 for(let z=0;z<N-1;z++)for(let x=0;x<N-1;x++){
  const a=point(s,idx(x,z)),b=point(s,idx(x+1,z)),c=point(s,idx(x,z+1)),d=point(s,idx(x+1,z+1));
  m.tri(a,b,d,terrainColor(a,b,d,idx(x,z)*2,s));m.tri(a,d,c,terrainColor(a,d,c,idx(x,z)*2+1,s));
 }
 // The exposed edge of the landscape has an earthy cutaway with a darker
 // bottom stratum, maintaining the playable grid and its exact dimensions.
 const bottom=-1.7,soil=hex('#aa9880'),bedrock=hex('#716e65');
 for(let k=0;k<N-1;k++)for(const [a,b] of [[idx(k,0),idx(k+1,0)],[idx(k,N-1),idx(k+1,N-1)],[idx(0,k),idx(0,k+1)],[idx(N-1,k),idx(N-1,k+1)]]){
  const p=point(s,a),q=point(s,b),at=(p,h)=>[p[0],h,p[2]],stratum=p=>Math.max(bottom+.38,p[1]-.30-.14*Math.sin(p[0]*.7+p[2]*.6));
  const A=at(p,stratum(p)),B=at(q,stratum(q)),C=at(p,bottom+.38),D=at(q,bottom+.38);
  m.quad(p,q,B,A,mul(hex('#8d9769'),.92+.10*rng(a)),true);
  m.quad(A,B,D,C,mul(soil,.89+.12*rng(a)),true);
  m.quad(C,D,at(q,bottom),at(p,bottom),bedrock,true);
 }
 m.shadowStart=m.v.length/6;
 for(const lake of water.lakes){
  const pool=new Set(lake.cells),renderCells=new Set();
  for(const i of pool){const [x,z]=coords(i);for(let dx=-1;dx<=0;dx++)for(let dz=-1;dz<=0;dz++){let xx=x+dx,zz=z+dz;if(xx>=0&&zz>=0&&xx<N-1&&zz<N-1)renderCells.add(idx(xx,zz));}}
  for(const i of renderCells){const [x,z]=coords(i),a=point(s,i),b=point(s,idx(x+1,z)),c=point(s,idx(x,z+1)),d=point(s,idx(x+1,z+1)),y=lake.level+.012;lakeTriangle(m.water,[a,b,d],y,lake.level>s.snowline);lakeTriangle(m.water,[a,d,c],y,lake.level>s.snowline);}
 }
 const lakeInterior=new Set(water.lakes.filter(l=>l.cells.length>=9).flatMap(l=>l.cells));
 for(const p of water.rivers){
  const h=lineHeight(s,water,'water');
  // The broad lake surface is already drawn above. Don't draw a narrow
  // river stripe floating through the middle of the expanded lake.
  const drawSpan=(a,b)=>{
   if(b<=a)return;
   ribbon(m,s,p,.37,hex('#a2af91'),.005,h,0,a,b);
   ribbon(m.water,s,p,.32,hex('#53b9b3'),.018,h,0,a,b);
   ribbon(m.water,s,p,.235,hex('#3495a9'),.026,h,0,a,b);
  };
  let first=0;
  for(let k=1;k<p.length;k++)if(lakeInterior.has(p[k-1])&&lakeInterior.has(p[k])){drawSpan(first,k-1);first=k;}
  drawSpan(first,p.length-1);
  const start=p[0],[x,y,z]=point(s,start);m.cone(x,y+.1,z,.28,.18,hex('#647d86'),6,.15);flatDisc(m,s,x,z,.40,waterY(s,water,start)+.12,hex('#b9edf2'));
  for(let k=1;k<p.length;k++)if(snowy(s,p[k-1])&&snowy(s,p[k]))ribbon(m.water,s,p,.245,hex('#b3e8e4'),.065,h,0,k-1,k);
 }
 drawRoad(m,s,publicRoad(),water,true);
 for(const road of s.roads||[])drawRoad(m,s,road.path,water);
 // Facility access remains in the transport graph; no automatic paved
 // driveway strips are drawn for parking, depots or pickup stops.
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
  else if(r.type==='downhill')drawDownhill(m,s,r.path,active);
  else if(r.type==='zipline')drawZipline(m,s,r.path,c,ziplineValid(s,r.path,water));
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

  for(const end of new Set(r.type==='bike'||r.type==='lake'||r.type==='zipline'?[]:[r.path[0],r.path.at(-1)])){let [x,y,z]=point(s,end);if(r.type==='boat'&&active)y=waterY(s,water,end);m.box(x,y+.13,z,.045,.58,.045,hex('#574f42'));m.box(x+.10,y+.52,z,.23,.15,.045,c);}
 }
 const buildingClearance=new Set([...occupied].flatMap(i=>[i,...neighbors(i)]));
 for(let z=1;z<N-1;z++)for(let x=1;x<N-1;x++){
  const i=idx(x,z);
  if(water.wet.has(i)||buildingClearance.has(i)||trail.has(i)||roads.has(i))continue;
  const h=s.heights[i],p=rng(i*3+13),q=rng(i*5+27),xx=x-mid+(q-.5)*.51,zz=z-mid+(rng(i+3)-.5)*.51,y=heightAt(s,xx,zz);
  const nearWater=neighbors(i).some(j=>water.wet.has(j)),nearRoute=neighbors(i).some(j=>roads.has(j)||trail.has(j));
  const rough=Math.max(...neighbors(i).map(j=>Math.abs(s.heights[j]-h)));
  const forest=.5+.24*Math.sin(x*.20+Math.sin(z*.19)*1.8)+.20*Math.cos(z*.27-x*.11)+.07*Math.sin(x*.51+z*.44);
  const density=clamp01((forest-.28)*.91)*(.65+.35*eased((h-.7)/3))* (nearWater?.24:nearRoute?.18:1);
  if(h<s.snowline+.24&&h>.8&&rough<1.6&&p<density*settings.trees){
   const r=.25+.16*q,hh=.78+.76*rng(i*7),col=mix(hex('#376b54'),hex('#729b58'),q);
   if(h<4.2&&rng(i*19)>.59)broadleaf(m,xx,y,zz,r*1.08,hh*.84,i,mix(hex('#4d8759'),hex('#8ba657'),q));
   else pine(m,xx,y,zz,r,hh,i,col,h>s.snowline-1.0);
  }else if(p>1-.07*settings.rocks&&h>4.5&&rough>.33){
   boulder(m,xx,y,zz,.17+.18*q,i,h>s.snowline+.1);
  }else if(h<s.snowline-.7&&h>.65&&rough<1.0&&p<.43&&rng(i*23+47)<settings.grass){
   const color=nearWater?hex('#72894c'):mix(hex('#739752'),hex('#adc37a'),q);
   grassTuft(m,s,xx,zz,i,color,nearWater?.23:.15);
   if(nearWater&&p<.13)grassTuft(m,s,xx+.17,zz+.05,i+17,hex('#91a566'),.19);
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
   function sample(progress,dimensions){
    const pose=smoothPathPose(path,progress,s.size),{i,j,f}=pose;let {x,z,dx,dz}=pose;
    if(path.length===1){const cell=path[0],[xx,zz]=coords(cell),adj=[...(roads?.keys()||[])].find(q=>{const [cx,cz]=coords(q);return Math.hypot(cx-xx,cz-zz)<=1.42;});if(adj!==undefined){const [cx,cz]=coords(adj);const len=Math.hypot(cx-xx,cz-zz)||1;dx=(cx-xx)/len;dz=(cz-zz)/len;x=xx-mid+dx*Math.min(0,progress);z=zz-mid+dz*Math.min(0,progress);}}
    return roadVehiclePose(s,water,path,progress,dimensions,{x,z,dx,dz,i,j,f});
   }
   const van=sample(n,VEHICLE_DIMENSIONS.van),trailer=sample(n-.73,VEHICLE_DIMENSIONS.trailer);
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
    const yy=roadSurfaceHeight(s,water,bus.turnPath[0],bus.turnPath[0],0,trailer.x,trailer.z);
    const nextTrailer=roadVehiclePose(s,water,bus.turnPath,-.73,VEHICLE_DIMENSIONS.trailer);
    trailer.y=lerp(oldTrailerY,nextTrailer.y,u);
    if(u>0&&u<1)trailer.y+=Math.max(0,yy-trailer.y)*Math.sin(u*Math.PI);
    trailer.grade=lerp(trailer.grade,nextTrailer.grade,u);
    trailer.bank=lerp(trailer.bank,nextTrailer.bank,u);
    const nextVan=roadVehiclePose(s,water,bus.turnPath,0,VEHICLE_DIMENSIONS.van);
    van.y=lerp(van.y,nextVan.y,u);
    van.grade=lerp(van.grade,nextVan.grade,u);van.bank=lerp(van.bank,nextVan.bank,u);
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
   return {x:van.x,y:van.y+.31,z:van.z,dx:van.dx,dz:van.dz,grade:van.grade};
  }
 }
 if(phase==='liftRide'){
  const profile=lifts.get(tourist.plan.lift);
  if(profile){const [x,y,z]=liftPose(profile,n/Math.max(1,path.length-1),.22);return {x,y:y-.32,z,dx:profile.dx,dz:profile.dz};}
 }
 if(road){
  const v=roadVehiclePose(s,water,path,n,VEHICLE_DIMENSIONS.car,p);
  return {x:v.x,y:v.y+.24,z:v.z,dx:v.dx,dz:v.dz,grade:v.grade};
 }else if(phase==='expeditionDeparture'){
  const parking=s.buildings.find(b=>b.id===tourist.parking);
  if(parking){const [px,,pz]=point(s,parking.i),slot=tourist.slot??0;x=px+(slot%2?.245:-.245);z=pz+(slot>=2?.29:-.29);y=parkingY(s,parking.i)+.05;eyeHeight=.24;}
 }else if(phase==='liftWaiting'){
  const q=visual.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===tourist.plan.lift).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id);
  x=x-.45+(k%4)*.23;z=z+.41+Math.floor(k/4)*.21;y=heightAt(s,x,z)+.04;
 }else if(phase==='expeditionWaiting'||phase==='ziplineWaiting'){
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
 }else if(phase==='activity'&&tourist.type==='zipline'){
  const p=ziplinePose(s,path,n);return {...p,y:p.y-.26};
 }else if(phase==='activity'&&['bike','downhill'].includes(tourist.type)){
  const v=bicyclePose(s,path,n,tourist.type==='downhill');return {x:v.x,y:v.y+.56,z:v.z,dx:v.dx,dz:v.dz,grade:v.grade};
 }else{
  const exiting=phase==='walkBack'&&tourist.shuttleExit&&n<1;
  if(exiting){x+=tourist.shuttleExit[0]*(1-n);z+=tourist.shuttleExit[1]*(1-n);}
  y=walkSurfaceHeight(s,water,roads,path[i],path[j],f,x,z);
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
 constructor(canvas,{quality='high'}={}){
  this.quality=isQuality(quality)?quality:'high';this.settings=qualityPreset(this.quality);
  this.canvas=canvas;this.gl=canvas.getContext('webgl',{antialias:true,alpha:true});
  if(!this.gl)throw Error('WebGL není dostupný.');
  const gl=this.gl;
  const shader=(type,source)=>{let sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
  this.makeProgram=(vs,fs)=>{const pro=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);gl.attachShader(pro,v);gl.attachShader(pro,f);gl.linkProgram(pro);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(pro,gl.LINK_STATUS)){const error=gl.getProgramInfoLog(pro);gl.deleteProgram(pro);throw Error(error);}return pro;};
  const precise=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision>0;
  const derivatives=precise&&Boolean(gl.getExtension('OES_standard_derivatives'));
  const shaderPrecision=src=>precise?src:src.replaceAll('varying highp vec3 shadowPos','varying mediump vec3 shadowPos');
  this.program=this.makeProgram(shaderPrecision(vertexShader),(derivatives?'#extension GL_OES_standard_derivatives : enable\n#define RECEIVER_PLANE\n':'')+shaderPrecision(fragmentShader));gl.useProgram(this.program);
  this.pos=gl.getAttribLocation(this.program,'p');this.col=gl.getAttribLocation(this.program,'c');this.un={};
  for(const k of ['target','right','up','eye','scale','perspective','lightRight','lightUp','lightEye','lightRadius','shadowMap','shadowOn','shadowPixel','material','clockTime','qualityLevel'])this.un[k]=gl.getUniformLocation(this.program,k);
  this.staticBuffer=gl.createBuffer();this.waterBuffer=gl.createBuffer();this.routeBuffer=gl.createBuffer();this.dynamicBuffer=gl.createBuffer();
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
  this.sun=sunBasis(N);this.initShadows();
  this.skyProgram=this.makeProgram(skyVertex,skyFragment);this.skyPos=gl.getAttribLocation(this.skyProgram,'p');this.skyUn={};
  for(const k of ['eye','right','up','sun','scale'])this.skyUn[k]=gl.getUniformLocation(this.skyProgram,k);
  this.skyBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  this.yaw=.43;this.pitch=.83;this.zoom=1;this.target=[0,5,0];this.hover=null;this.start=null;this.preview=[];this.state=null;this.len=0;this.lastDyn=0;this.motion=new MotionTimeline();this.followId=null;this.fpsView=null;this.fpsYaw=0;this.fpsPitch=-.055;this.fpsFov=68;this.fpsHeading=null;this.fpsFrame=null;this.fpsGrade=0;
  this.resize();window.addEventListener('resize',()=>this.resize());
  const loop=t=>{this.draw(t);requestAnimationFrame(loop)};requestAnimationFrame(loop);
 }
 // The depth texture is encoded in an ordinary RGBA attachment, so
 // WebGL 1 works without requiring optional depth-texture extensions.
 initShadows(){
  const gl=this.gl;this.shadowReady=false;this.shadowSize=0;
  this.shadowTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  // Tiny valid fallback texture: the material works with or without shadows.
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  if(!this.settings.shadowSize)return;
  try{
   const max=gl.getParameter(gl.MAX_TEXTURE_SIZE),maxRB=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
   if(!Number.isFinite(max)||!Number.isFinite(maxRB)||Math.min(max,maxRB)<512)return;
   this.shadowSize=Math.min(this.settings.shadowSize,max,maxRB);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,this.shadowSize,this.shadowSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   this.shadowFbo=gl.createFramebuffer();this.shadowDepth=gl.createRenderbuffer();
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.bindRenderbuffer(gl.RENDERBUFFER,this.shadowDepth);
   gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,this.shadowSize,this.shadowSize);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.shadowDepth);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.shadowTexture,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');
   this.shadowProgram=this.makeProgram(shadowVertex,shadowFragment);
   this.shadowPos=gl.getAttribLocation(this.shadowProgram,'p');this.shadowUn={};
   for(const k of ['lightRight','lightUp','lightEye','lightRadius'])this.shadowUn[k]=gl.getUniformLocation(this.shadowProgram,k);
   this.shadowReady=true;
  }catch{
   this.shadowReady=false;this.shadowSize=0;
   gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);}
 }
 disposeShadows(){
  const gl=this.gl;
  if(this.shadowFbo)gl.deleteFramebuffer(this.shadowFbo);
  if(this.shadowDepth)gl.deleteRenderbuffer(this.shadowDepth);
  if(this.shadowTexture)gl.deleteTexture(this.shadowTexture);
  if(this.shadowProgram)gl.deleteProgram(this.shadowProgram);
  this.shadowFbo=this.shadowDepth=this.shadowTexture=this.shadowProgram=null;this.shadowReady=false;this.shadowSize=0;
 }
 setQuality(quality){
  if(!isQuality(quality)||quality===this.quality)return false;
  this.quality=quality;this.settings=qualityPreset(quality);
  this.disposeShadows();this.initShadows();this.resize();
  if(this.state)this.rebuildScene(this.state);
  return true;
 }
 setSunUniforms(un){
  const gl=this.gl,{right,up,eye,radius}=this.sun;
  gl.uniform3fv(un.lightRight,right);gl.uniform3fv(un.lightUp,up);gl.uniform3fv(un.lightEye,eye);gl.uniform1f(un.lightRadius,radius);
 }
 bakeShadows(){
  if(!this.shadowReady)return;
  const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.viewport(0,0,this.shadowSize,this.shadowSize);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.shadowProgram);
  this.setSunUniforms(this.shadowUn);
  for(const a of [this.pos,this.col])if(a!==this.shadowPos)gl.disableVertexAttribArray(a);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.staticBuffer);gl.enableVertexAttribArray(this.shadowPos);
  gl.vertexAttribPointer(this.shadowPos,3,gl.FLOAT,false,24,0);gl.drawArrays(gl.TRIANGLES,this.shadowStart||0,this.len-(this.shadowStart||0));
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.useProgram(this.program);
 }
 drawSky(cam){
  const gl=this.gl;gl.disable(gl.DEPTH_TEST);gl.useProgram(this.skyProgram);
  for(const a of [this.pos,this.col])if(a!==this.skyPos)gl.disableVertexAttribArray(a);
  for(const k of ['eye','right','up'])gl.uniform3fv(this.skyUn[k],cam[k]);
  gl.uniform3fv(this.skyUn.sun,light);gl.uniform2f(this.skyUn.scale,cam.sx,cam.sy);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuffer);gl.enableVertexAttribArray(this.skyPos);gl.vertexAttribPointer(this.skyPos,2,gl.FLOAT,false,0,0);
  gl.drawArrays(gl.TRIANGLES,0,6);gl.enable(gl.DEPTH_TEST);gl.useProgram(this.program);
 }
 resize(){const rect=this.canvas.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,this.settings.pixelRatio)*this.settings.renderScale;this.canvas.width=Math.max(1,Math.floor(rect.width*d));this.canvas.height=Math.max(1,Math.floor(rect.height*d));this.gl.viewport(0,0,this.canvas.width,this.canvas.height);this.aspect=rect.width>0&&rect.height>0?rect.width/rect.height:this.canvas.width/this.canvas.height;}
 camera(){if(this.followId!==null&&this.fpsView)return this.fpsView;const {N}=geometry(this.state);let yaw=this.yaw,p=this.pitch;const eye=[Math.sin(yaw)*Math.cos(p),Math.sin(p),Math.cos(yaw)*Math.cos(p)],right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(eye,right);const sy=Math.max(22,28/this.aspect)*(N/42)/this.zoom;const target=this.target.map((v,i)=>v-(innerWidth<=640?up[i]*sy*.35:0));return {eye,right,up,sx:sy*this.aspect,sy,target};}
 rebuildScene(s){
   const mesh=scene(s,this.quality),gl=this.gl;
   gl.bindBuffer(gl.ARRAY_BUFFER,this.staticBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.STATIC_DRAW);this.len=mesh.v.length/6;this.shadowStart=mesh.shadowStart;
   gl.bindBuffer(gl.ARRAY_BUFFER,this.waterBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.water.v),gl.STATIC_DRAW);this.waterLen=mesh.water.v.length/6;
   gl.bindBuffer(gl.ARRAY_BUFFER,this.routeBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.routeOverlay.v),gl.STATIC_DRAW);this.routeLen=mesh.routeOverlay.v.length/6;
   this.water=flow(s);this.roads=roadNetwork(s);this.liftProfiles=new Map(s.lifts.map(l=>[l.id,liftProfile(s,l)]));
   this.sun=sunBasis(s.size);this.bakeShadows();
 }
 setState(s){
  if(!this.state||s.size!==this.state.size){this.motion.reset();this.stopFollowing();this.hover=null;this.start=null;this.preview=[];}
  if(!this.state||s.size!==this.state.size||s.version!==this.state.version)this.rebuildScene(s);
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
  this.followId=id;this.fpsYaw=0;this.fpsPitch=-.055;this.fpsFov=68;this.fpsView=null;this.fpsHeading=null;this.fpsFrame=null;this.fpsGrade=0;this.hover=null;this.start=null;this.preview=[];
  return true;
 }
 stopFollowing(){this.followId=null;this.fpsView=null;this.fpsHeading=null;this.fpsFrame=null;this.fpsGrade=0;}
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
  this.fpsGrade=lerp(this.fpsGrade,Math.atan(p.grade||0)*.62,blend);
  this.fpsView=perspectiveCamera(target,this.fpsHeading+this.fpsYaw,Math.max(-1.25,Math.min(1.25,this.fpsPitch+this.fpsGrade)),this.aspect,this.fpsFov);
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
  if(perspective)gl.clearColor(.74,.85,.87,1);else gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(perspective)this.drawSky({eye,right,up,sx,sy});gl.useProgram(this.program);
  for(const [k,v] of Object.entries({target,right,up,eye}))gl.uniform3fv(this.un[k],v);
  gl.uniform1f(this.un.perspective,perspective?1:0);gl.uniform2f(this.un.scale,sx,sy);
  this.setSunUniforms(this.un);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.shadowTexture);gl.uniform1i(this.un.shadowMap,0);
  gl.uniform1f(this.un.shadowOn,this.shadowReady?1:0);gl.uniform1f(this.un.shadowPixel,1/(this.shadowSize||512));
  gl.uniform1f(this.un.clockTime,(t*.001)%1000);gl.uniform1f(this.un.qualityLevel,this.settings.level);gl.uniform1f(this.un.material,0);
  this.bind(this.staticBuffer);gl.drawArrays(gl.TRIANGLES,0,this.len);
  if(this.waterLen){gl.uniform1f(this.un.material,1);this.bind(this.waterBuffer);gl.drawArrays(gl.TRIANGLES,0,this.waterLen);}
  gl.uniform1f(this.un.material,2);
  if(!perspective&&this.routeLen){this.bind(this.routeBuffer);gl.drawArrays(gl.TRIANGLES,0,this.routeLen);}
  const m=new Mesh(this.settings),s=this.state;const {coords,mid}=geometry(s);
  if(this.hover!==null){let [x,y,z]=point(s,this.hover);const yy=Math.max(y+.23,this.water.surface.has(this.hover)?waterY(s,this.water,this.hover)+.18:-Infinity,this.roads?.has(this.hover)?deckY(s,this.water,this.hover)+.15:-Infinity);flatDisc(m,s,x,z,.43,yy,hex('#ffe497'),12);}
  if(this.start!==null){let [x,y,z]=point(s,this.start);flatDisc(m,s,x,z,.48,Math.max(y+.25,this.water.surface.has(this.start)?waterY(s,this.water,this.start)+.2:-Infinity),hex('#fff1bd'),12);}
  if(this.preview.length>1&&this.previewType==='zipline')drawZipline(m,s,this.preview,hex('#fff2ad'),true,true);
  else if(this.preview.length>1)ribbon(m,s,this.preview,.16,hex('#fff2ad'),.17,this.previewType==='road'?lineHeight(s,this.water,'road'):(this.previewType==='boat'||this.previewType==='lake')?lineHeight(s,this.water,'water'):null);
  for(const p of this.water.rivers){
   if(p.length<2)continue;
   const h=lineHeight(s,this.water,'water');
   for(let k=0;k<Math.min(p.length,this.settings.flowStreaks);k++){
    const n=(t*.0011+k*3.1)%(p.length-1),pos=smoothPathPose(p,n,s.size);
    if(heightAt(s,pos.x,pos.z)<s.snowline){
     ribbon(m,s,p,.018,hex('#b2e3e8'),.075,h,(k%3-1)*.11,n,Math.min(p.length-1,n+.17));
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
    const v=roadVehiclePose(s,this.water,path,n,VEHICLE_DIMENSIONS.car,pos),y=v.y;
    if(followed){gradeVehicleMesh(m,v,()=>vehicleBlock(m,x,y,z,dx,dz)(0,.06,.17,.27,.12,.17,co));continue;}
    gradeVehicleMesh(m,v,()=>car(m,x,y,z,dx,dz,co));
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
      const y=Math.max(heightAt(s,x,z)+.12,lerp(waterY(s,this.water,path[i]),waterY(s,this.water,path[j]),f)+.035);kayak(m,x,y,z,dx,dz,co,true,t+tourist.id*137);if(this.settings.wakes)kayakWake(m,x,y,z,dx,dz,t+tourist.id*137);
     }
     if(tourist.phase==='activity'&&['bike','downhill'].includes(tourist.type)){
      const v=bicyclePose(s,path,n,tourist.type==='downhill');
      gradeVehicleMesh(m,v,()=>vehicleBlock(m,v.x,v.y,v.z,v.dx,v.dz)(0,.34,.15,.19,.025,.03,hex('#c3cdd0')));
     }
     continue;
    }
    if(tourist.phase==='liftRide'){
     const profile=this.liftProfiles.get(tourist.plan.lift);if(profile)gondola(m,profile,n/Math.max(1,path.length-1),.22,co,true,tourist.type==='downhill');
     continue;
    }
    if(tourist.phase==='liftWaiting'){
     const q=visual.tourists.filter(t=>t.phase==='liftWaiting'&&t.plan.lift===tourist.plan.lift).sort((a,b)=>a.id-b.id),k=q.findIndex(t=>t.id===tourist.id);
     const xx=x-.45+(k%4)*.23,zz=z+.41+Math.floor(k/4)*.21,y=heightAt(s,xx,zz)+.04;
     m.box(xx,y,zz,.13,.23,.13,co);m.cone(xx,y+.23,zz,.077,.09,hex('#f2d2b1'),5,.055);if(tourist.type==='downhill')cyclist(m,xx+.15,y,zz,0,1,co,t,false);continue;
    }
    if(tourist.phase==='expeditionWaiting'||tourist.phase==='ziplineWaiting'){
     const queue=visual.tourists.filter(q=>q.phase===tourist.phase&&q.path[0]===path[0]).sort((a,b)=>a.id-b.id),k=queue.findIndex(q=>q.id===tourist.id);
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
     m.box(xx,yy,zz,.13,.23,.13,co);m.cone(xx,yy+.23,zz,.077,.09,hex('#f2d2b1'),5,.055);if(tourist.type==='boat')kayak(m,xx,yy+.015,zz+.18,1,0,co,true);
     continue;
    }
    if(tourist.phase==='activity'&&tourist.type==='zipline'){ziplineRider(m,ziplinePose(s,path,n),co);continue;}
    if(tourist.phase==='activity'&&(tourist.type==='boat'||tourist.type==='lake')){
     const y=Math.max(heightAt(s,x,z)+.12,lerp(waterY(s,this.water,path[i]),waterY(s,this.water,path[j]),f)+.035);
     kayak(m,x,y,z,dx,dz,co,false,t+tourist.id*137);if(this.settings.wakes)kayakWake(m,x,y,z,dx,dz,t+tourist.id*137);
    }else{
     let y=heightAt(s,x,z)+.05;
     if(tourist.phase==='activity'&&['bike','downhill'].includes(tourist.type)){
      const v=bicyclePose(s,path,n,tourist.type==='downhill');
      gradeVehicleMesh(m,v,()=>cyclist(m,v.x,v.y,v.z,v.dx,v.dz,co,t,true,tourist.type==='downhill'));continue;
     }
     y=walkSurfaceHeight(s,this.water,this.roads,path[pos.i],path[pos.j],pos.f,x,z);
     if(exiting)y=Math.max(y,lerp(parkingY(s,path[0])+.05,y,n));
     walker(m,x,y,z,dx,dz,co,t+tourist.id*73,tourist.phase!=='activity');
     if(tourist.type==='downhill'&&['walkToLift','walkToStart','walkBack'].includes(tourist.phase))cyclist(m,x+dz*.15,y+.06,z-dx*.15,dx,dz,co,t,false);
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
   gradeVehicleMesh(m,van,()=>{
    if(!visual.tourists.some(q=>q.id===this.followId&&q.phase==='shuttle'&&bus.passengers.includes(q.id)))minibus(m,van.x,van.y,van.z,van.dx,van.dz,team,bus.phase==='loading'||bus.phase==='unloading');
    else vehicleBlock(m,van.x,van.y,van.z,van.dx,van.dz)(0,.07,.29,.34,.14,.22,team);
   });
   if(bus.withTrailer!==false)gradeVehicleMesh(m,trailer,()=>boatTrailer(m,trailer.x,trailer.y,trailer.z,trailer.dx,trailer.dz,bus.passengers.filter(id=>visual.tourists.some(q=>q.id===id&&q.type==='boat')).length,team));
  }
  this.bind(this.dynamicBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.v),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,m.v.length/6);
 }
}
