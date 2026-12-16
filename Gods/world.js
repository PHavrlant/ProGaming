'use strict';
const N=97,SIZE=N-1,CELLS=N*N;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const idx=(x,z)=>z*N+x;
function hash(x,z,seed=0){let v=Math.sin(x*127.1+z*311.7+seed*.0173)*43758.5453;return v-Math.floor(v)}
function noise(x,z,seed){let a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return (hash(a,b,seed)*(1-u)+hash(a+1,b,seed)*u)*(1-v)+(hash(a,b+1,seed)*(1-u)+hash(a+1,b+1,seed)*u)*v}
function makeWorld(seed=0){
 seed=Number.isFinite(seed)?Math.trunc(seed):0;
 const h=new Float32Array(CELLS),w=new Float32Array(CELLS),delta=new Float32Array(CELLS);
 const shiftX=(hash(3,5,seed)-.5)*4,shiftZ=(hash(8,3,seed)-.5)*4;
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const X=x*64/SIZE,Z=z*64/SIZE,dx=(X-32)/32,dz=(Z-32)/32,a=Math.atan2(dz,dx);
  const r=Math.hypot(dx*1.03,dz*1.06)/(1+.055*Math.sin(a*5+seed*.01)+.075*Math.cos(a*3+seed*.013));
  const island=6.5*(1-Math.pow(r,1.9))-1.65;
  const mountains=7.8*Math.exp(-((X-19-shiftX)**2/115+(Z-17-shiftZ)**2/105))+6.2*Math.exp(-((X-45+shiftZ)**2/95+(Z-39+shiftX)**2/125));
  const basin=5.0*Math.exp(-((X-32)**2/49+(Z-34)**2/62));
  const channel=2.2*Math.exp(-((X-(31+4*Math.sin(Z*.18)))**2)/10)*Math.exp(-((Z-42)**2)/240);
  const valley=1.35*Math.exp(-((X-20)**2)/95-((Z-42)**2)/40);
  h[idx(x,z)]=clamp(island+mountains-basin-channel-valley+(noise(X/7,Z/7,seed)-.5)*2.1+(noise(X/2.5,Z/2.5,seed)-.5)*.8,-6,16);
 }
 // Sea only floods depressions connected to map borders.
 const seen=new Uint8Array(CELLS),q=[];
 for(let z=0;z<N;z++)for(let x=0;x<N;x++)if(x===0||z===0||x===N-1||z===N-1){const i=idx(x,z);if(h[i]<0){q.push(i);seen[i]=1;}}
 for(let k=0;k<q.length;k++){const i=q[k],x=i%N,z=(i/N)|0;w[i]=Math.max(0,-h[i]);for(const j of [x>0?i-1:-1,x<N-1?i+1:-1,z>0?i-N:-1,z<N-1?i+N:-1])if(j>=0&&!seen[j]&&h[j]<0){seen[j]=1;q.push(j);}}
 // Two inland lakes; the surrounding natural banks can be reshaped.
 for(const lake of [{x:48,z:52,r:10,level:1.55},{x:30,z:65,r:6,level:1.2}]){
  for(let z=lake.z-lake.r;z<=lake.z+lake.r;z++)for(let x=lake.x-lake.r;x<=lake.x+lake.r;x++){
   const d=Math.hypot(x-lake.x,z-lake.z),i=idx(x,z);
   if(d<lake.r&&h[i]<lake.level&&!seen[i])w[i]=lake.level-h[i];
  }
 }
 const springs=[{x:31,z:25},{x:62,z:31},{x:65,z:57},{x:26,z:53}].map((s,i)=>({...s,id:'spring'+i,rate:.65}));
 return {seed,h,w,delta,flowX:new Float32Array(CELLS),flowZ:new Float32Array(CELLS),rain:false,flow:true,speed:0,tick:0,springs,buildings:[],nextId:1,dayTime:.27,simTime:0,peakPopulation:0,stats:null};
}
function brush(world,a){
 const {h,w}=world;
 if(!['raise','lower','smooth','flatten','water','drain'].includes(a.tool))return false;
 if(![a.x,a.z,a.radius,a.power].every(Number.isFinite))return false;
 const x=clamp(a.x,0,SIZE),z=clamp(a.z,0,SIZE),r=clamp(a.radius,1.4,12),p=clamp(a.power,.1,2);
 const target=Number.isFinite(a.target)?clamp(a.target,-9,21):h[idx(Math.round(x),Math.round(z))];
 const old=a.tool==='smooth'?h.slice():h;
 for(let zz=Math.max(0,Math.floor(z-r));zz<=Math.min(N-1,Math.ceil(z+r));zz++)for(let xx=Math.max(0,Math.floor(x-r));xx<=Math.min(N-1,Math.ceil(x+r));xx++){
  const d=Math.hypot(xx-x,zz-z)/r;if(d>=1)continue;
  const s=(1-d*d)**2*p,i=idx(xx,zz);
  // Preserve the actual water volume while sculpting.
  switch(a.tool){
   case 'raise':h[i]=clamp(h[i]+.23*s,-9,21);break;
   case 'lower':h[i]=clamp(h[i]-.23*s,-9,21);break;
   case 'smooth':{let sum=0,n=0;for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){let X=xx+dx,Z=zz+dz;if(X>=0&&X<N&&Z>=0&&Z<N){sum+=old[idx(X,Z)];n++;}}h[i]+=(sum/n-h[i])*Math.min(.5,.32*s);break;}
   case 'flatten':h[i]+=(target-h[i])*Math.min(.65,.29*s);break;
   case 'water':if(w[i]<24)w[i]=Math.min(24,w[i]+.45*s);break;
   case 'drain':w[i]=Math.max(0,w[i]-.62*s);break;
  }
 }
 return true;
}
function step(world,iterations=3){
 const {h,w,delta,flowX,flowZ}=world;
 if(flowX){flowX.fill(0);flowZ.fill(0);}
 world.flow=true;
 if(world.weatherRain){for(let i=0;i<CELLS;i++)if(w[i]<24)w[i]=Math.min(24,w[i]+.00075);}
 let moved=0;
 for(let k=0;k<iterations;k++){
  delta.fill(0);
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
   const i=idx(x,z),depth=w[i];if(depth<.00005)continue;
   const head=h[i]+depth;
   let l=x>0?Math.max(0,head-h[i-1]-w[i-1]):0,r=x<N-1?Math.max(0,head-h[i+1]-w[i+1]):0,u=z>0?Math.max(0,head-h[i-N]-w[i-N]):0,d=z<N-1?Math.max(0,head-h[i+N]-w[i+N]):0;
   let sum=l+r+u+d;if(sum<=.00001)continue;
   const factor=Math.min(.14,depth*.72/sum);l*=factor;r*=factor;u*=factor;d*=factor;
   delta[i]-=l+r+u+d;moved+=l+r+u+d;
   if(l)delta[i-1]+=l;if(r)delta[i+1]+=r;if(u)delta[i-N]+=u;if(d)delta[i+N]+=d;
   if(flowX){if(l)flowX[i-1]-=l;if(r)flowX[i]+=r;if(u)flowZ[i-N]-=u;if(d)flowZ[i]+=d;}
  }
  for(let i=0;i<CELLS;i++)w[i]=Math.max(0,w[i]+delta[i]);
 }
 world.speed=moved/iterations;world.tick++;
}
function pack(a){const b=Buffer.allocUnsafe(a.length*2);for(let i=0;i<a.length;i++)b.writeInt16LE(clamp(Math.round(a[i]*100),-32768,32767),i*2);return b.toString('base64')}
function unpack(s){const b=Buffer.from(s,'base64');if(b.length!==CELLS*2)throw new Error('Bad world data');const a=new Float32Array(CELLS);for(let i=0;i<CELLS;i++)a[i]=b.readInt16LE(i*2)/100;return a}
module.exports={N,SIZE,CELLS,idx,makeWorld,brush,step,pack,unpack};
