import {DEFAULT_TRACK,getTrack,point as roadPoint,nearest,getPads,padPoint,PAD_COLORS,getGates,CHECKPOINT_COLOR,TAU} from './tracks.mjs';
const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];const norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l)};
function mul(a,b){let o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function perspective(f,aspect,n,far){let t=1/Math.tan(f/2);return new Float32Array([t/aspect,0,0,0,0,t,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0])}
function view(eye,target){let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
class Mesh{constructor(){this.v=[]}tri(a,b,c,color){let n=norm(cross(sub(b,a),sub(c,a))),col=typeof color==='string'?hex(color):color;for(let p of [a,b,c])this.v.push(...p,...n,...col)}quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}box(x,y,z,w,h,d,c){let a=[x-w/2,y-h/2,z-d/2],b=[x+w/2,y-h/2,z-d/2],e=[x-w/2,y+h/2,z-d/2],f=[x+w/2,y+h/2,z-d/2],g=[x-w/2,y+h/2,z+d/2],i=[x+w/2,y+h/2,z+d/2],j=[x-w/2,y-h/2,z+d/2],k=[x+w/2,y-h/2,z+d/2];this.quad(e,g,i,f,c);this.quad(a,e,f,b,c);this.quad(j,k,i,g,c);this.quad(a,j,g,e,c);this.quad(b,f,i,k,c);this.quad(a,b,k,j,c)}cone(x,y,z,r,h,n,c,top=0){for(let i=0;i<n;i++){let t=i*TAU/n,u=(i+1)*TAU/n,a=[x+r*Math.cos(t),y,z+r*Math.sin(t)],b=[x+r*Math.cos(u),y,z+r*Math.sin(u)],d=[x+top*Math.cos(t),y+h,z+top*Math.sin(t)],e=[x+top*Math.cos(u),y+h,z+top*Math.sin(u)];this.tri(a,d,b,c);if(top)this.tri(b,d,e,c)}}}
function makeWorld(track){
 let m=new Mesh(),seed=7173;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const theme=track.theme,w=track.width/2;
 const palette={alpine:['#66886a','#6e936c','#729775','#73916b','#789b73'],desert:['#b98254','#c59162','#d3a16f','#c89a70','#d9ad7d'],snow:['#c9dce6','#e0eaf0','#d3e2ed','#edf3f7','#c0d3e1'],city:['#454e60','#535d6a','#4d5562','#586174','#424b58']}[theme];
 const point=(t,l=0,y=.05)=>{const [x,z]=roadPoint(track,t,l);return [x,y,z]};
 const segment=(t,u,l1,l2,y,c)=>m.quad(point(t,l1,y),point(u,l1,y),point(u,l2,y),point(t,l2,y),c);
 const strip=(l1,l2,y,c,n=480)=>{for(let i=0;i<n;i++)segment(i*TAU/n,(i+1)*TAU/n,l1,l2,y,typeof c==='function'?c(i):c)};
 for(let x=-250;x<250;x+=20)for(let z=-220;z<220;z+=20){let a=[x,-.15,z],b=[x,-.15,z+20],c=[x+20,-.15,z+20],d=[x+20,-.15,z];m.tri(a,b,c,palette[Math.floor(rnd()*palette.length)]);m.tri(a,c,d,palette[Math.floor(rnd()*palette.length)])}
 strip(-w-1.9,w+1.9,.01,theme==='snow'?'#f0f5fa':theme==='city'?'#83858d':theme==='desert'?'#dbb184':'#c1ad81');
 strip(-w,w,.04,i=>i%9===0?'#39464c':'#414b50');strip(-w+.05,-w+.32,.065,'#f3edc8');strip(w-.32,w-.05,.065,'#f3edc8');
 for(let i=0;i<120;i++){let t=i*TAU/120;segment(t,t+.027,-.10,.10,.07,'#b1b5a1');let c=i%2?'#c45546':'#e3e5d5';segment(t,t+TAU/120,-w-.9,-w-.05,.075,c);segment(t,t+TAU/120,w+.05,w+.9,.075,c)}
 for(let i=0;i<12;i++)for(let j=0;j<2;j++)segment(-.019+j*.019,-.019+(j+1)*.019,-w+i*2*w/12,-w+(i+1)*2*w/12,.085,(i+j)%2?'#f0efdc':'#202b30');
 for(let l of [-w-2.2,w+2.2]){let p=point(0,l);m.box(p[0],3.1,p[2],.8,6.2,.8,'#243b3d');m.box(p[0],.45,p[2],1.6,.9,1.6,'#d7d9ca')}
 const start=point(0);m.box(start[0],6,0,2*w+5,1.05,.8,'#243b3d');m.box(start[0],6.05,-.46,10,.5,.1,'#d9ff65');for(let i=0;i<5;i++)m.box(start[0]-2+i,5.25,-.2,.48,.35,.55,'#e35e49');
 // Visible checkpoint gates match the exact server crossing lines.
 for(const g of getGates(track).slice(1)){
  const v=(l,f,y)=>{const [x,z]=padPoint(g,l,f);return [x,y,z]};
  m.quad(v(-w,-.32,.13),v(-w,.32,.13),v(w,.32,.13),v(w,-.32,.13),CHECKPOINT_COLOR);
  for(const l of [-w-.45,w+.45]){const [x,z]=padPoint(g,l,0);m.box(x,2.1,z,.65,4.2,.65,'#244b62');m.box(x,3.8,z,.85,.85,.85,CHECKPOINT_COLOR);}
  // Orient the overhead beam to the gate normal, not to the world axes.
  const beam=new Mesh();beam.box(0,4.5,0,2*w+1.5,.75,.55,'#244b62');
  for(let i=0;i<g.index;i++)beam.box((i-(g.index-1)/2)*.7,4.5,-.29,.35,.48,.08,CHECKPOINT_COLOR);
  for(let i=0;i<beam.v.length;i+=9){const [x,z]=padPoint(g,beam.v[i],beam.v[i+2]),nx=beam.v[i+3],nz=beam.v[i+5];beam.v[i]=x;beam.v[i+2]=z;beam.v[i+3]=nx*g.fz+nz*g.fx;beam.v[i+5]=-nx*g.fx+nz*g.fz;}
  m.v.push(...beam.v);
 }
 if(theme==='alpine')for(let i=0;i<32;i++){let t=i*TAU/32,u=(i+1)*TAU/32;m.tri([-8,-.07,0],[-8+25*Math.cos(u),-.07,25*Math.sin(u)],[-8+25*Math.cos(t),-.07,25*Math.sin(t)],i%3===0?'#72b0b4':'#5d9fa8')}
 for(let i=0;i<300;i++){
  let x=(rnd()-.5)*360,z=(rnd()-.5)*290;if(nearest(track,x,z)<w+12||(theme==='alpine'&&Math.hypot(x+8,z)<31))continue;
  if(theme==='alpine'||theme==='snow'){let h=3+rnd()*7,r=1.2+h*.19;m.box(x,h*.17,z,.38,h*.34,.38,'#6c5340');m.cone(x,h*.14,z,r,h*.61,6,theme==='snow'?'#547780':'#366d57');m.cone(x,h*.43,z,r*.72,h*.52,6,theme==='snow'?'#e4edf2':'#478361')}
  else if(theme==='desert'){if(i%3===0){let h=2+rnd()*3;m.box(x,h/2,z,.65,h,.65,'#527c53');m.box(x+.7,h*.6,z,1.3,.45,.45,'#527c53');m.box(x+1.2,h*.75,z,.45,h*.6,.45,'#527c53')}else{let h=1+rnd()*4;m.cone(x,0,z,1.3+h*.5,h,5,'#aa7049',.6)}}
  else if(i%2===0){let h=6+rnd()*25,b=4+rnd()*4;m.box(x,h/2,z,b,h,b,['#28354b','#3a4960','#566078'][i%3]);for(let y=2;y<h-1;y+=3){m.box(x,y,z+b/2+.03,b*.72,.45,.08,i%4?'#dfb66e':'#64c8dc');m.box(x+b/2+.03,y,z,.08,.45,b*.72,'#7699d2')}}
 }
 for(let i=0;i<24;i++){let t=i*TAU/24,dist=180+rnd()*40,x=Math.cos(t)*dist,z=Math.sin(t)*dist,h=25+rnd()*44,r=19+rnd()*22;if(nearest(track,x,z)<w+r+5)continue;if(theme==='city'){m.box(x,h/2,z,r*.6,h,r*.6,'#263047');continue;}m.cone(x,-.1,z,r,h,5+i%3,theme==='desert'?'#ac6748':theme==='snow'?'#899fb4':'#789693',theme==='desert'?r*.45:0);if(theme!=='desert')m.cone(x,h*.68,z,r*.32,h*.32,5+i%3,'#e3ebeb')}
 for(let i=0;i<48;i++){let t=i*TAU/48,p=point(t,w+2.7);m.box(p[0],.55,p[2],.42,1.1,.42,'#e0e5d2');m.box(p[0],.7,p[2],.48,.2,.48,theme==='city'?'#60e7ed':'#d96650');if(theme==='city'&&i%3===0){m.box(p[0],3.3,p[2],.23,6.6,.23,'#627187');m.box(p[0],6.5,p[2],1.6,.3,.5,'#96edff')}}
 return m;
}
function makePads(track){const m=new Mesh();
 // Flat, high-contrast chevrons on the road: no collision geometry or z-fighting.
 for(const pad of getPads(track)){
  const v=(l,f,y)=>{const [x,z]=padPoint(pad,l,f);return [x,y,z]};
  const h=pad.width/2,k=pad.length/2,col=PAD_COLORS[pad.type];
  m.quad(v(-h,-k,.09),v(-h,k,.09),v(h,k,.09),v(h,-k,.09),col);
  m.quad(v(-h+.18,-k+.18,.105),v(-h+.18,k-.18,.105),v(h-.18,k-.18,.105),v(h-.18,-k+.18,.105),pad.type==='boost'?'#14694b':'#8c302c');
  for(const f of [-2,0,2]){
   const d=pad.type==='boost'?1:-1,span=h*.72;
   m.quad(v(-span,f-d*.65,.12),v(0,f+d*.35,.12),v(0,f+d*.95,.12),v(-span,f-d*.05,.12),col);
   m.quad(v(0,f+d*.35,.12),v(span,f-d*.65,.12),v(span,f-d*.05,.12),v(0,f+d*.95,.12),col);
  }
 }
 return m;
}
function carMesh(color){let m=new Mesh();m.box(0,.64,0,1.9,.65,3.7,color);m.box(0,.38,0,2.02,.25,3.75,'#26343a');m.box(0,.98,-.25,1.52,.62,1.74,'#29474f');m.box(0,1.29,-.25,1.39,.14,1.56,color);m.box(0,.92,1.22,1.78,.16,1.05,color);m.box(0,.91,-1.47,1.82,.15,.62,color);m.box(0,1.16,-1.64,1.94,.13,.47,'#28363a');for(let x of [-.77,.77]){m.box(x,.66,1.86,.42,.18,.07,'#f7f5bf');m.box(x,.65,-1.87,.42,.17,.07,'#ff4538')}for(let x of [-1,1])for(let z of [-1.12,1.12]){m.box(x,.42,z,.39,.66,.8,'#1d282c');m.box(x*1.18,.42,z,.04,.32,.32,'#788b8d')}m.box(0,.70,-1.89,.32,.18,.05,'#e4e6d5');return m}
export function createRenderer(canvas){let gl=canvas.getContext('webgl',{antialias:true,alpha:false});if(!gl)throw Error('WebGL není dostupné.');let vert=`attribute vec3 aPos,aNormal,aColor;uniform mat4 uVP;uniform vec3 uMove,uEye;uniform float uAngle;varying vec3 vColor;varying float vFog;void main(){float c=cos(uAngle),s=sin(uAngle);vec3 p=vec3(c*aPos.x+s*aPos.z,aPos.y,-s*aPos.x+c*aPos.z)+uMove;vec3 n=vec3(c*aNormal.x+s*aNormal.z,aNormal.y,-s*aNormal.x+c*aNormal.z);float light=.65+.35*max(0.,dot(normalize(n),normalize(vec3(-.4,.85,-.35))));vColor=aColor*light;vFog=smoothstep(100.,300.,distance(p,uEye));gl_Position=uVP*vec4(p,1.);}`;let frag=`precision mediump float;varying vec3 vColor;varying float vFog;uniform vec3 uFog;void main(){gl_FragColor=vec4(mix(vColor,uFog,vFog),1.);}`;function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}let prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vert));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);let attrs=['aPos','aNormal','aColor'].map(n=>gl.getAttribLocation(prog,n));let u=Object.fromEntries(['uVP','uMove','uEye','uAngle','uFog'].map(n=>[n,gl.getUniformLocation(prog,n)]));gl.enable(gl.DEPTH_TEST);gl.clearColor(.62,.75,.76,1);
function upload(m){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.v),gl.STATIC_DRAW);return {b,n:m.v.length/9}}let track=DEFAULT_TRACK,world=upload(makeWorld(track)),pads=upload(makePads(track)),cars=new Map(),shadow=new Mesh();shadow.box(0,.006,0,2.6,.012,4.2,'#303a3a');let sh=upload(shadow);
function draw(mesh,x=0,y=0,z=0,a=0){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);attrs.forEach((v,i)=>{gl.enableVertexAttribArray(v);gl.vertexAttribPointer(v,3,gl.FLOAT,false,36,i*12)});gl.uniform3f(u.uMove,x,y,z);gl.uniform1f(u.uAngle,a);gl.drawArrays(gl.TRIANGLES,0,mesh.n)}
const particles=[],emitters=new Map(),particleBuffer=gl.createBuffer();let eye=null,target=null,cameraAngle=null;
 function reset(){eye=null;target=null;cameraAngle=null;particles.length=0;emitters.clear()}
 function effects(players,dt){
  for(const p of players){if((!p.offroad&&!p.padEffect)||Math.abs(p.speed)<2){emitters.delete(p.id);continue;}let count=(emitters.get(p.id)||0)+dt*Math.min(45,10+Math.abs(p.speed)*1.3);let s=Math.sin(p.angle),c=Math.cos(p.angle);while(count>=1){count--;if(particles.length>=420)break;const side=Math.random()<.5?-1:1,back=p.speed>=0?-1:1;particles.push({x:p.x+side*c*.85+back*s*1.3,z:p.z-side*s*.85+back*c*1.3,y:.20,vx:back*s*(2+Math.random()*3)+(Math.random()-.5)*3,vz:back*c*(2+Math.random()*3)+(Math.random()-.5)*3,vy:1+Math.random()*2,age:0,life:.35+Math.random()*.55,size:.15+Math.random()*.27,color:p.offroad?track.dust[Math.floor(Math.random()*track.dust.length)]:PAD_COLORS[p.padEffect]})}emitters.set(p.id,count%1)}
  const active=new Set(players.map(p=>p.id));for(const id of emitters.keys())if(!active.has(id))emitters.delete(id);
  const mesh=new Mesh();for(let i=particles.length-1;i>=0;i--){let p=particles[i];p.age+=dt;if(p.age>=p.life){particles.splice(i,1);continue;}p.x+=p.vx*dt;p.z+=p.vz*dt;p.y=Math.max(.12,p.y+p.vy*dt);p.vy-=dt*(track.id==='snow'?3:5);let q=p.size*(1+p.age*1.5)*(1-.6*p.age/p.life);mesh.box(p.x,p.y,p.z,q,q*.75,q,p.color)}
  if(mesh.v.length){gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.DYNAMIC_DRAW);draw({b:particleBuffer,n:mesh.v.length/9})}
 }
 return {reset,setTrack(id){let next=getTrack(id);if(next===track)return;track=next;gl.deleteBuffer(world.b);gl.deleteBuffer(pads.b);world=upload(makeWorld(track));pads=upload(makePads(track));reset()},frame(players,me,racing,dt,now){let w=Math.max(1,Math.floor(canvas.clientWidth*Math.min(devicePixelRatio,1.6))),h=Math.max(1,Math.floor(canvas.clientHeight*Math.min(devicePixelRatio,1.6)));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}gl.viewport(0,0,w,h);let sky=hex(track.sky);gl.clearColor(...sky,1);gl.uniform3fv(u.uFog,sky);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);let e,t;if(racing&&me){cameraAngle=cameraAngle===null?me.angle:cameraAngle+Math.atan2(Math.sin(me.angle-cameraAngle),Math.cos(me.angle-cameraAngle))*(1-Math.exp(-dt*12));let a=cameraAngle,s=Math.sin(a),c=Math.cos(a);let bump=me.offroad?Math.min(1,Math.abs(me.speed)/18)*.12:0;e=[me.x-s*12+Math.sin(now*.043)*bump,6.7+Math.sin(now*.061)*bump,me.z-c*12];t=[me.x+s*9,1.0,me.z+c*9]}else{let a=now*.000075+.68;e=[Math.sin(a)*165,105,Math.cos(a)*165];t=[0,0,0]}let k=1-Math.exp(-dt*8);eye=racing&&me?e:eye?eye.map((v,i)=>v+(e[i]-v)*k):e;target=racing&&me?t:target?target.map((v,i)=>v+(t[i]-v)*k):t;gl.uniformMatrix4fv(u.uVP,false,mul(perspective(Math.PI/3,w/h,.3,420),view(eye,target)));gl.uniform3fv(u.uEye,eye);draw(world);if(racing)draw(pads);for(let p of players){if(!cars.has(p.color))cars.set(p.color,upload(carMesh(p.color)));draw(sh,p.x,.075,p.z,p.angle);draw(cars.get(p.color),p.x,.09,p.z,p.angle)}if(racing)effects(players,dt)}}}
