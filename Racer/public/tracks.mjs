// Shared geometry and surface settings: used by server physics, 3D world and minimap.
export const TAU=Math.PI*2;
export const TRACKS=Object.freeze({
 alpine:Object.freeze({id:'alpine',name:'Alpine Loop',description:'Horský okruh kolem jezera · tráva a štěrk',a:85,b:57,width:15,wave:0,theme:'alpine',surface:'Tráva / štěrk',limit:15,drag:.95,grip:2.5,sky:'#9ebfc2',dust:['#b8a47a','#8eaa6c','#d0bd96']}),
 desert:Object.freeze({id:'desert',name:'Red Canyon',description:'Pouštní kaňon · široké zatáčky a hluboký písek',a:98,b:46,width:17,wave:.11,theme:'desert',surface:'Písek',limit:12,drag:1.35,grip:2,sky:'#e8ba91',dust:['#d9aa70','#d18b50','#f0c893']}),
 snow:Object.freeze({id:'snow',name:'Frost Pass',description:'Zasněžené serpentiny · kluzké krajnice',a:70,b:67,width:13,wave:.14,theme:'snow',surface:'Sníh',limit:18,drag:.75,grip:1.15,sky:'#b7ccdf',dust:['#ffffff','#dce9f5','#b9d1e8']}),
 city:Object.freeze({id:'city',name:'Neon District',description:'Noční městský okruh · úzké technické pasáže',a:91,b:62,width:12,wave:.10,theme:'city',surface:'Beton / štěrk',limit:16,drag:.8,grip:2.8,sky:'#303b59',dust:['#a4a9b5','#687685','#c0b9a2']})
});
export const DEFAULT_TRACK=TRACKS.alpine;
export const getTrack=id=>Object.hasOwn(TRACKS,id)?TRACKS[id]:DEFAULT_TRACK;
export function center(track,t){const r=1+track.wave*Math.cos(3*t);return [track.a*r*Math.cos(t),track.b*r*Math.sin(t)];}
export function tangent(track,t){const r=1+track.wave*Math.cos(3*t),d=-3*track.wave*Math.sin(3*t);return [track.a*(d*Math.cos(t)-r*Math.sin(t)),track.b*(d*Math.sin(t)+r*Math.cos(t))];}
export function point(track,t,l=0){const [x,z]=center(track,t),[dx,dz]=tangent(track,t),n=Math.hypot(dx,dz);return [x+l*dz/n,z-l*dx/n];}
export function trackAngle(track,x,z){return Math.atan2(z/track.b,x/track.a);}
export function nearest(track,x,z){
 // The radial parameter gives an excellent initial guess near the road.
 // Multiple seeds keep the distance stable in concave bends and the infield.
 const initial=trackAngle(track,x,z);let best=Infinity;
 for(const seed of [0,-.55,.55]){let t=initial+seed;for(let i=0;i<7;i++){
  const [cx,cz]=center(track,t),[dx,dz]=tangent(track,t),r=1+track.wave*Math.cos(3*t),d=-3*track.wave*Math.sin(3*t),dd=-9*track.wave*Math.cos(3*t);
  const ax=track.a*((dd-r)*Math.cos(t)-2*d*Math.sin(t)),az=track.b*((dd-r)*Math.sin(t)+2*d*Math.cos(t));
  const den=dx*dx+dz*dz+(cx-x)*ax+(cz-z)*az;if(Math.abs(den)<1e-6)break;
  const change=Math.max(-.25,Math.min(.25,((cx-x)*dx+(cz-z)*dz)/den));t-=change;if(Math.abs(change)<1e-6)break;
 }
 const [cx,cz]=center(track,t);best=Math.min(best,Math.hypot(cx-x,cz-z));}
 return best;
}
