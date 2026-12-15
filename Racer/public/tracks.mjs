// Shared geometry and surface settings: used by server physics, 3D world and minimap.
export const TAU=Math.PI*2;
export const TRACKS=Object.freeze({
 alpine:Object.freeze({id:'alpine',name:'Alpine Loop',description:'Horský okruh · esíčka kolem jezera',a:103,b:83,width:15,waves:[[3,.075],[5,-.06]],theme:'alpine',surface:'Tráva / štěrk',limit:15,drag:.95,grip:2.5,sky:'#9ebfc2',dust:['#b8a47a','#8eaa6c','#d0bd96']}),
 desert:Object.freeze({id:'desert',name:'Red Canyon',description:'Pouštní kaňon · rychlé pasáže a ostré zatáčky',a:116,b:75,width:17,waves:[[2,-.08],[4,.08],[5,.035]],theme:'desert',surface:'Písek',limit:12,drag:1.35,grip:2,sky:'#e8ba91',dust:['#d9aa70','#d18b50','#f0c893']}),
 snow:Object.freeze({id:'snow',name:'Frost Pass',description:'Zasněžené serpentiny · střídavé zatáčky',a:92,b:94,width:13,waves:[[3,-.05],[6,.065]],theme:'snow',surface:'Sníh',limit:18,drag:.75,grip:1.15,sky:'#b7ccdf',dust:['#ffffff','#dce9f5','#b9d1e8']}),
 city:Object.freeze({id:'city',name:'Neon District',description:'Noční městský okruh · úzké šikany a esíčka',a:106,b:89,width:12,waves:[[4,.095],[6,-.075],[2,.03]],theme:'city',surface:'Beton / štěrk',limit:16,drag:.8,grip:2.8,sky:'#303b59',dust:['#a4a9b5','#687685','#c0b9a2']})
});
export const DEFAULT_TRACK=TRACKS.alpine;
export const getTrack=id=>Object.hasOwn(TRACKS,id)?TRACKS[id]:DEFAULT_TRACK;
// Multiple harmonics create alternating bends without crossing the circuit.
function radial(track,t){let r=1,d=0,dd=0;for(const [n,v] of track.waves){const c=v*Math.cos(n*t);r+=c;d-=v*n*Math.sin(n*t);dd-=n*n*c;}return [r,d,dd];}
export function center(track,t){const [r]=radial(track,t);return [track.a*r*Math.cos(t),track.b*r*Math.sin(t)];}
export function tangent(track,t){const [r,d]=radial(track,t);return [track.a*(d*Math.cos(t)-r*Math.sin(t)),track.b*(d*Math.sin(t)+r*Math.cos(t))];}
export function curvature(track,t){const [r,d,dd]=radial(track,t),c=Math.cos(t),s=Math.sin(t),dx=track.a*(d*c-r*s),dz=track.b*(d*s+r*c),ax=track.a*((dd-r)*c-2*d*s),az=track.b*((dd-r)*s+2*d*c);return (dx*az-dz*ax)/Math.pow(dx*dx+dz*dz,1.5);}
const boundsCache=new Map();
export function trackBounds(track){if(!boundsCache.has(track.id)){let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;for(let i=0;i<720;i++)for(const l of [-track.width/2,track.width/2]){const [x,z]=point(track,i*TAU/720,l);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}boundsCache.set(track.id,Object.freeze({minX,maxX,minZ,maxZ}));}return boundsCache.get(track.id);}
export function point(track,t,l=0){const [x,z]=center(track,t),[dx,dz]=tangent(track,t),n=Math.hypot(dx,dz);return [x+l*dz/n,z-l*dx/n];}
export function trackAngle(track,x,z){return Math.atan2(z/track.b,x/track.a);}
export function nearest(track,x,z){
 // The radial parameter gives an excellent initial guess near the road.
 // Multiple seeds keep the distance stable in concave bends and the infield.
 const initial=trackAngle(track,x,z);let best=Infinity;
 for(const seed of [0,-.55,.55]){let t=initial+seed;for(let i=0;i<7;i++){
  const [r,d,dd]=radial(track,t),c=Math.cos(t),s=Math.sin(t),cx=track.a*r*c,cz=track.b*r*s,dx=track.a*(d*c-r*s),dz=track.b*(d*s+r*c);
  const ax=track.a*((dd-r)*Math.cos(t)-2*d*Math.sin(t)),az=track.b*((dd-r)*Math.sin(t)+2*d*Math.cos(t));
  const den=dx*dx+dz*dz+(cx-x)*ax+(cz-z)*az;if(Math.abs(den)<1e-6)break;
  const change=Math.max(-.25,Math.min(.25,((cx-x)*dx+(cz-z)*dz)/den));t-=change;if(Math.abs(change)<1e-6)break;
 }
 const [cx,cz]=center(track,t);best=Math.min(best,Math.hypot(cx-x,cz-z));}
 return best;
}

// Track pads: shared world-space oriented rectangles, identical on server and clients.
export const PAD_COLORS=Object.freeze({boost:'#39f5a0',slow:'#ff6356'});
const PAD_LAYOUTS={alpine:[[.65,-1,'boost'],[1.65,1,'slow'],[3.45,1,'boost'],[4.65,-1,'slow']],desert:[[.85,1,'boost'],[2.05,-1,'slow'],[3.30,-1,'boost'],[5.10,1,'slow']],snow:[[.52,-1,'slow'],[1.65,1,'boost'],[3.25,1,'slow'],[4.85,-1,'boost']],city:[[.75,1,'boost'],[1.95,-1,'slow'],[3.65,-1,'boost'],[5.15,1,'slow']]};
const padsByTrack=new Map();
export function getPads(track){
 if(!padsByTrack.has(track.id))padsByTrack.set(track.id,Object.freeze(PAD_LAYOUTS[track.id].map(([t,l,type],i)=>{
  const [x,z]=point(track,t,l*track.width*.25),[dx,dz]=tangent(track,t),n=Math.hypot(dx,dz);
  return Object.freeze({id:`${track.id}-${i}`,type,x,z,fx:dx/n,fz:dz/n,width:track.width*.40,length:7});
 })));
 return padsByTrack.get(track.id);
}
export function padPoint(p,l,f){return [p.x+l*p.fz+f*p.fx,p.z-l*p.fx+f*p.fz];}
export function padAt(track,x,z){return getPads(track).find(p=>{const dx=x-p.x,dz=z-p.z;return Math.abs(dx*p.fz-dz*p.fx)<=p.width/2&&Math.abs(dx*p.fx+dz*p.fz)<=p.length/2;})||null;}

// Start/finish plus two mandatory, full-width checkpoint lines.
export const CHECKPOINT_COLOR='#69d9ff';
const gatesByTrack=new Map();
export function getGates(track){
 if(!gatesByTrack.has(track.id))gatesByTrack.set(track.id,Object.freeze([0,TAU/3,2*TAU/3].map((t,index)=>{
  const [x,z]=center(track,t),[dx,dz]=tangent(track,t),n=Math.hypot(dx,dz);
  return Object.freeze({index,t,x,z,fx:dx/n,fz:dz/n,width:track.width});
 })));
 return gatesByTrack.get(track.id);
}
// Sweep the actual movement segment through the line, in the forward direction.
export function crossesGate(g,x0,z0,x1,z1){
 const d0=(x0-g.x)*g.fx+(z0-g.z)*g.fz,d1=(x1-g.x)*g.fx+(z1-g.z)*g.fz;
 if(!(d0<0&&d1>=0))return false;
 const f=-d0/(d1-d0),x=x0+(x1-x0)*f-g.x,z=z0+(z1-z0)*f-g.z;
 return Math.abs(x*g.fz-z*g.fx)<=g.width/2+1e-8;
}
