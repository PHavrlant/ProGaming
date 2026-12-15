import * as THREE from '/vendor/three.module.js';
import {WALLS,BUILDINGS,DOORS,DOOR_MAX_HP,WELD_MAX,MAX_GRENADES,GATES,TYPES,WEAPONS,clamp,nearestDoor} from './world.js';

const $=id=>document.getElementById(id);
const show=(id,on=true)=>$(id).classList.toggle('hidden',!on);
const mobile=matchMedia('(pointer:coarse)').matches;
if(mobile){$('capture').querySelector('p').textContent='Tap to enter. Use the left joystick and swipe the right side to aim.';$('capture').querySelector('.hint').textContent='LEFT JOYSTICK · MOVE / RIGHT SIDE · AIM / G · GRENADE / DOOR CONTROLS APPEAR NEAR ENTRANCES';}
const scene=new THREE.Scene();scene.background=new THREE.Color(0x102326);scene.fog=new THREE.FogExp2(0x142629,.018);
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas:$('view'),antialias:!mobile,powerPreference:'high-performance'});}
catch(e){$('status').textContent='WEBGL UNAVAILABLE';$('rooms').textContent='This game requires WebGL 2.';throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.15:1.55));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
const camera=new THREE.PerspectiveCamera(73,innerWidth/innerHeight,.055,125);camera.rotation.order='YXZ';scene.add(camera);const keyLight=new THREE.PointLight(0xb4d5ca,3.8,5,1.6);keyLight.position.set(.5,.4,-.15);camera.add(keyLight);
const hemi=new THREE.HemisphereLight(0x91cbd2,0x423626,2.1);scene.add(hemi);
const moon=new THREE.DirectionalLight(0xb7d7e5,2.2);moon.position.set(-14,28,-19);scene.add(moon);
const matCache=new Map(),geoCache=new Map();
function material(color,extra={}){const key=color+'|'+JSON.stringify(extra);if(!matCache.has(key))matCache.set(key,new THREE.MeshStandardMaterial({color,roughness:.83,metalness:.1,flatShading:true,...extra}));return matCache.get(key)}
function geoBox(w,h,d){let k=[w,h,d].join(',');if(!geoCache.has(k))geoCache.set(k,new THREE.BoxGeometry(w,h,d));return geoCache.get(k)}
function box(parent,w,h,d,x,y,z,color,extra={}){const m=new THREE.Mesh(geoBox(w,h,d),material(color,extra));m.position.set(x,y,z);parent.add(m);return m}
function shape(parent,geometry,x,y,z,color,extra={}){const m=new THREE.Mesh(geometry,material(color,extra));m.position.set(x,y,z);parent.add(m);return m}
function group(parent,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g}
function lamp(x,z,y=6){let g=group(scene,x,0,z);box(g,.17,y,.17,0,y/2,0,0x526561);box(g,.75,.22,.52,0,y,0,0x35423e);box(g,.6,.07,.38,0,y-.12,0,0xffc383,{emissive:0xff9d40,emissiveIntensity:2});let l=new THREE.PointLight(0xffbb75,30,17,1.5);l.position.set(0,y-.3,0);g.add(l)}
function sign(text,x,y,z,rot=0,width=3,height=.8,color='#e7a14e'){
  const c=document.createElement('canvas');c.width=512;c.height=128;
  const ctx=c.getContext('2d');ctx.fillStyle='#182421';ctx.fillRect(0,0,512,128);ctx.strokeStyle=color;ctx.lineWidth=7;ctx.strokeRect(4,4,504,120);ctx.fillStyle=color;ctx.font='900 46px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,64);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=rot;scene.add(m);
}
const floor=box(scene,50,.2,50,0,-.12,0,0x354541);
const ground=box(scene,140,.18,140,0,-.33,0,0x202c2b);
for(let i=-24;i<=24;i+=4){box(scene,.035,.01,49,i,.002,0,0x52625b);box(scene,49,.01,.035,0,.002,i,0x52625b)}
for(let j of [-1,1]){
  for(let i=-22;i<22;i+=2.6){box(scene,.16,.012,1.28,j*4.8,.012,i,0x86724e);box(scene,1.28,.012,.16,i,.012,j*5,0x86724e)}
  box(scene,.18,.015,48,j*24.5,.015,0,0x988056);box(scene,48,.015,.18,0,.015,j*24.5,0x988056);
}
for(const o of WALLS){
  const g=group(scene,o.x,0,o.z),h=o.h;
  if(o.kind==='container'){
    const c=o.x<0?0x36554f:0x565e4d;
    box(g,o.w,h,o.d,0,h/2,0,c);
    for(let i=-o.w/2+.18;i<o.w/2;i+=.38){for(const z of [-o.d/2,o.d/2])box(g,.10,h-.22,.08,i,h/2,z,0x718078)}
    for(let i=-o.d/2+.17;i<o.d/2;i+=.39){for(const x of [-o.w/2,o.w/2])box(g,.08,h-.22,.10,x,h/2,i,0x61746a)}
    for(const z of [-o.d/2,o.d/2]){box(g,o.w+.1,.14,.12,0,h-.06,z,0x273b38);box(g,o.w+.1,.14,.12,0,.12,z,0x273b38)}
    box(g,o.w+.13,.12,o.d+.13,0,h,0,0x4b625b);
  }else if(o.kind==='building'){
    box(g,o.w,h,o.d,0,h/2,0,o.color);
    box(g,o.w+.04,.19,o.d+.04,0,.2,0,0x35423e);
    box(g,o.w+.05,.16,o.d+.05,0,h-.2,0,0x334540);
    if(o.w>o.d){for(let x=-o.w/2+.24;x<o.w/2;x+=1.2)box(g,.07,h-.48,o.d+.03,x,h/2,0,0x59665f);}
    else{for(let z=-o.d/2+.24;z<o.d/2;z+=1.2)box(g,o.w+.03,h-.48,.07,0,h/2,z,0x59665f);}
  }else if(o.kind==='labbench'||o.kind==='workbench'){
    const c=o.kind==='labbench'?0x668782:0x5c6358;
    box(g,o.w,h*.78,o.d,0,h*.39,0,c);
    box(g,o.w+.08,.16,o.d+.08,0,h-.08,0,0x9ca49a);
    for(let i=-o.d/2+.4;i<o.d/2;i+=.8){box(g,.025,.45,.60,o.w/2+.015,.58,i,0x405450);box(g,.065,.065,.28,o.w/2+.04,.75,i,0xb7c1af);}
  }else if(o.kind==='locker'){
    box(g,o.w,h,o.d,0,h/2,0,0x577169);
    for(let z=-o.d/2+.35;z<o.d/2;z+=.75){
      box(g,.04,h-.19,.65,-o.w/2-.025,h/2,z,0x87948a);
      box(g,.08,.08,.17,-o.w/2-.05,1.05,z,0x263e39);
      for(let j=0;j<3;j++)box(g,.05,.038,.34,-o.w/2-.05,1.65+j*.09,z,0x3c514b);
    }
  }else if(o.kind==='shelf'){
    box(g,o.w,h,o.d,0,h/2,0,0x34453e);
    for(let y=.25;y<h;y+=.66){box(g,o.w+.08,.12,o.d+.08,0,y,0,0x92917a);for(let z=-o.d/2+.35;z<o.d/2;z+=.75)box(g,o.w*.8,.45,.52,0,y+.28,z,0x987e55);}
    for(let x of [-o.w/2,o.w/2])for(let z of [-o.d/2,o.d/2])box(g,.12,h+.06,.12,x,h/2,z,0x60766c);
  }else if(o.kind==='crate'){
    box(g,o.w,h,o.d,0,h/2,0,0x605a43);
    for(const x of [-o.w/2+.15,o.w/2-.15])box(g,.22,h+.05,o.d+.08,x,h/2,0,0xa5976c);
    for(const z of [-o.d/2+.1,o.d/2-.1])box(g,o.w+.08,.18,.21,0,h-.2,z,0x9a8b61);
    for(let i=-o.w/2+.35;i<o.w/2-.3;i+=.62)box(g,.06,h-.4,.06,i,h/2,o.d/2+.02,0x817555);
  }else{
    box(g,o.w,.4,o.d,0,.2,0,0x3c4741);box(g,o.w*.8,h-.4,o.d,0,(h+.4)/2,0,0x777d70);box(g,o.w,.22,o.d+.03,0,h-.1,0,0x9d8b63);
    for(let z=-o.d/2+.5;z<o.d/2;z+=.75){for(let dx of [-1,1]){const hazard=box(g,.015,.24,.46,dx*o.w*.41,h-.43,z,0xd5a657);hazard.rotation.x=-.3}}
  }
}
// Walk-in low-poly interiors: consistent dimensions with the shared server map.
for(const b of BUILDINGS){
 const lab=b.id==='lab',g=group(scene,b.x,0,b.z);
 box(g,b.w+.22,.3,b.d+.22,0,b.h+.15,0,0x384843);
 box(g,b.w-.5,.015,b.d-.5,0,.014,0,lab?0x536960:0x596052);
 for(let i=-4;i<=4;i+=2){box(g,.025,.018,b.d-.65,i,.025,0,0x7d8d80);box(g,b.w-.65,.018,.025,0,.025,i,0x7d8d80);}
 for(const z of [-3.6,3.6]){
  box(g,9.7,.25,.19,0,b.h-.18,z,0x263934);
  box(g,2.4,.09,.43,0,b.h-.34,z,lab?0xbce9dd:0xffca87,{emissive:lab?0x8cdfcf:0xffb05a,emissiveIntensity:2});
 }
 const light=new THREE.PointLight(lab?0xa9dace:0xffbe83,24,10,1.35);light.position.set(0,3.65,0);g.add(light);
 for(const side of [-1,1]){
  box(g,3.75,.34,.62,0,b.h-.16,side*b.d/2,0x35423c);
  for(const z of [-4,0,4])box(g,.06,.65,1.7,side*(b.w/2-.247),2.65,z,lab?0x344b4c:0x4d4d40);
  sign(b.name,b.x,3.97,b.z+side*(b.d/2+.28),side>0?0:Math.PI,4.2,.36);
 }
 if(lab){
   box(g,.76,.10,.55,-3.48,1.11,-.72,0x243b36);
   box(g,.77,.57,.10,-3.48,1.4,-.92,0x1b2c2d);
   box(g,.65,.43,.018,-3.48,1.4,-.86,0x63b7af,{emissive:0x45bba5,emissiveIntensity:1.55});
   for(let z of [-1.4,1.1]){shape(g,new THREE.CylinderGeometry(.13,.13,.31,7),-3.5,1.22,z,0x91c5b2,{emissive:0x42826b,emissiveIntensity:.3});}
   sign('BIOHAZARD / 04',b.x-5.73,2.4,b.z,Math.PI/2,3.2,.6,'#a4ddd3');
 }else{
   box(g,1.05,.5,.5,3.48,1.37,.8,0x8e5d3c);
   box(g,.7,.16,.42,3.48,1.23,-.3,0x263d39);
   for(let z of [-1.35,-.65,.05])box(g,.13,.32,.13,3.5,1.31,z,0xaba187);
   sign('TOOLS / REPAIR',b.x+5.73,2.4,b.z,-Math.PI/2,3.2,.6);
 }
}
function wallSide(a){
  const g=group(scene);g.rotation.y=a;
  box(g,50,3.8,.55,0,1.9,-25.1,0x344642);box(g,50,.25,.8,0,3.8,-25.1,0x6e7c72);
  for(let t=-24;t<=24;t+=4){box(g,.36,5,.9,t,2.5,-25.1,0x4b6058)}
  box(g,5,4.35,.72,0,2.17,-24.78,0x222f2d);
  box(g,5.5,.27,.85,0,4.42,-24.65,0xd0944d);
  for(let i=-2.3;i<2.5;i+=.48)box(g,.18,4.12,.08,i,2.1,-24.38,0x65746a);
  for(let k of [-1,1]){box(g,.4,4.5,.8,k*2.7,2.25,-24.55,0x8c7856);box(g,.25,.25,.16,k*2.7,3.05,-24.06,0xff794a,{emissive:0xff521a,emissiveIntensity:2.6})}
}
for(let a of [0,Math.PI/2,Math.PI,-Math.PI/2])wallSide(a);
for(const [x,z] of [[-22,-19],[22,19],[21,-21],[-21,21],[-8,-7],[8,7]])lamp(x,z);
sign('SECTOR 04',0,3.7,-24.34,0,3.5,.85);sign('CONTAINMENT',0,3.7,24.34,Math.PI,4,.85);
sign('KEEP CLEAR',-7,1.8,3.52,0,1.8,.48);sign('RESUPPLY',0,2.8,14.45,0,3,.6);
// Outside the fenced yard, low-poly factory silhouettes and pipe stacks.
let seed=145;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
for(let i=0;i<42;i++){let a=rand()*Math.PI*2,r=29+rand()*22,x=Math.cos(a)*r,z=Math.sin(a)*r;if(Math.abs(x)<26&&Math.abs(z)<26)continue;let w=4+rand()*7,h=5+rand()*15,d=3+rand()*6;box(scene,w,h,d,x,h/2,z,0x263937);box(scene,w+.2,.22,d+.2,x,h,z,0x3c514d);for(let n=0;n<3;n++)box(scene,.5,.4,.06,x-w*.3+n*w*.3,h*.75,z+d/2+.04,0xc1894b,{emissive:0xc57a31,emissiveIntensity:.6})}
for(const [x,z] of [[-31,-24],[33,11],[-28,30]]){shape(scene,new THREE.CylinderGeometry(.9,1.2,17,7),x,8.5,z,0x394b48);shape(scene,new THREE.CylinderGeometry(1.02,1.02,.4,7),x,17,z,0x56645d)}
// Decorative antenna, moon and stars are procedural 3D meshes/points.
const stars=new Float32Array(180*3);for(let i=0;i<180;i++){const a=rand()*Math.PI*2,r=60+rand()*25;stars.set([Math.cos(a)*r,22+rand()*42,Math.sin(a)*r],i*3)}const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(stars,3));scene.add(new THREE.Points(sg,new THREE.PointsMaterial({color:0x9fb8b6,size:.21,fog:false})));
const moonMesh=shape(scene,new THREE.IcosahedronGeometry(4,1),-44,42,-52,0xc6d9ce,{emissive:0xaac0c0,emissiveIntensity:.5});moonMesh.material.fog=false;
// Batch repeated static geometry (containers, fencing, concrete markings) for fewer draw calls.
scene.updateMatrixWorld(true);
const batches=new Map();
scene.traverse(o=>{if(o.isMesh&&o.geometry.type==='BoxGeometry'&&!o.material.transparent){const k=o.geometry.uuid+o.material.uuid;if(!batches.has(k))batches.set(k,[]);batches.get(k).push(o)}});
for(const list of batches.values()){if(list.length<3)continue;const mesh=new THREE.InstancedMesh(list[0].geometry,list[0].material,list.length);list.forEach((o,i)=>mesh.setMatrixAt(i,o.matrixWorld));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();for(const o of list)o.removeFromParent();scene.add(mesh);}

const doorModels=new Map();
for(const d of DOORS){
 const root=group(scene,d.x,0,d.z),panels=[],strips=[];
 for(const side of [-1,1]){
   const panel=group(root,side*d.w/4,0,0);panels.push(panel);
   box(panel,d.w/2-.035,d.h,d.d,0,d.h/2,0,0x566860);
   box(panel,d.w/2-.10,.12,d.d+.045,0,.22,0,0x31443f);
   box(panel,d.w/2-.10,.12,d.d+.045,0,d.h-.22,0,0x31443f);
   for(let h=.58;h<d.h-.4;h+=.55)box(panel,d.w/2-.12,.06,d.d+.04,0,h,0,0x899589);
   for(const z of [-d.d/2-.02,d.d/2+.02]){
     const stripe=box(panel,d.w/2-.10,.25,.035,0,1.12,z,0xb79a54);
     for(let x=-d.w/4+.14;x<d.w/4-.1;x+=.32)box(panel,.14,.27,.042,x,1.12,z,0x323d38).rotation.z=.45;
   }
 }
 for(const side of [-1,1]){
  box(root,.20,d.h+.04,.52,side*(d.w/2+.05),d.h/2,0,0x3d5148);
  const indicatorMat=new THREE.MeshStandardMaterial({color:0x70ba82,emissive:0x58ab75,emissiveIntensity:1.3,roughness:.7});
  for(const z of [-.40,.40]){const status=new THREE.Mesh(geoBox(.14,.28,.05),indicatorMat);status.position.set(side*(d.w/2+.06),2.18,z);root.add(status);strips.push(status);}
 }
 const seamMat=new THREE.MeshStandardMaterial({color:0xffb856,emissive:0xff9930,emissiveIntensity:1.8});
 const seams=[-.18,.18].map(z=>{const m=new THREE.Mesh(geoBox(.054,d.h-.35,.042),seamMat);m.position.set(0,d.h/2,z);root.add(m);return m});
 doorModels.set(d.id,{root,panels,indicators:strips,seams,width:d.w,amount:1,target:1,weld:0,hp:DOOR_MAX_HP});
}
function syncDoors(doors){for(const d of doors){const m=doorModels.get(d.id);if(!m)continue;m.target=d.open?1:0;m.weld=d.weld;m.hp=d.hp;
 for(const strip of m.indicators){const col=d.hp<=0?0xb52c27:d.weld>0?0xefaa47:d.open?0x72d99b:0xda6550;strip.material.color.setHex(col);strip.material.emissive.setHex(col);}
 for(const panel of m.panels)panel.visible=d.hp>0;
}}
function gunModel(parent,key='rifle',fp=false){
 const g=group(parent);const long=key==='shotgun';const smg=key==='smg';const sniper=key==='sniper';let body=sniper?.76:long?.66:smg?.44:.57;
 // gun points in the local negative Z direction
 box(g,.16,.20,body,0,0,0,0x384843);
 box(g,.12,.08,body*.8,0,.12,-.02,0x64756b);
 box(g,.105,.11,sniper?.78:long?.47:.29,0,.035,-body/2-(sniper?.37:.15),0x252f30);
 if(sniper){
   const cyl=(r,len,z,col)=>{const m=shape(g,new THREE.CylinderGeometry(r,r,len,10),0,.23,z,col);m.rotation.x=Math.PI/2;return m;};
   cyl(.074,.36,-.03,0x263936);cyl(.105,.12,-.22,0x394b48);cyl(.094,.10,.18,0x445752);
   const glass=shape(g,new THREE.CircleGeometry(.069,14),0,.23,.235,0x8dbcc1,{emissive:0x39787a,emissiveIntensity:.7});glass.material.side=THREE.DoubleSide;
   box(g,.16,.075,.22,0,.155,-.04,0x526962);box(g,.095,.07,.095,0,.325,-.07,0x253b34);
   box(g,.16,.19,.36,0,-.045,.46,0x52634e);
   box(g,.145,.12,.19,0,.04,-1.12,0x202c2b);
 }

 box(g,.16,.14,.32,0,-.025,body/2+.12,0x222d2a);
 box(g,.115,.25,.16,0,-.18,.08,0x242c2b).rotation.x=.17;
 box(g,.10,.20,.16,0,-.15,-.16,0x566054).rotation.x=-.2;
 box(g,.07,.10,.065,0,.19,-body*.32,0x121c1d);
 box(g,.07,.075,.09,0,.17,body*.33,0x121c1d);
 box(g,.17,.045,.15,0,-.04,.01,0xdba95b);
 if(fp){
   box(g,.18,.18,.34,.15,-.18,.30,0x9b8060).rotation.x=-.3;
   box(g,.22,.20,.42,.18,-.25,.49,0x43574f).rotation.x=.25;
   box(g,.17,.18,.28,-.12,-.11,-.18,0x9b8060).rotation.z=.22;
   box(g,.21,.20,.43,-.19,-.22,.04,0x42564e).rotation.z=.38;
 }
 return g;
}
let gun=gunModel(camera,'rifle',true);gun.position.set(.28,-.27,-.67);gun.scale.setScalar(.78);gun.rotation.y=.035;
const welder=group(camera,.31,-.27,-.67);box(welder,.19,.19,.37,0,0,0,0x435f53);box(welder,.20,.09,.15,0,.10,.05,0xb6914f);box(welder,.075,.075,.39,0,0,-.34,0x526962);box(welder,.06,.06,.095,0,0,-.55,0xffc366,{emissive:0xff9636,emissiveIntensity:1.6});box(welder,.17,.22,.21,.03,-.17,.06,0x263c32);box(welder,.18,.18,.28,.12,-.17,.25,0x998365);welder.visible=false;
const flash=shape(camera,new THREE.OctahedronGeometry(.105),.28,-.25,-1.17,0xffda73,{emissive:0xffac20,emissiveIntensity:4});flash.visible=false;
function person(enemy,type='walker',weaponKey='rifle'){
 const t=enemy?TYPES[type]:{scale:1,color:0x748f7d};const s=t.scale,g=group(scene);g.scale.setScalar(s);
 const base=enemy?t.color:0x5d7466,cloth=enemy?0x393e35:0x344a43,boots=0x202c29;
 const torso=shape(g,new THREE.BoxGeometry(.78,.70,.46),0,1.11,0,base);
 if(enemy){box(g,.50,.25,.08,0,1.1,.25,0x4d5545);box(g,.09,.38,.07,-.21,1.19,.25,0x9e8558);}
 else {box(g,.65,.49,.09,0,1.18,.28,0x3e554e);box(g,.52,.45,.17,0,1.18,-.31,0x172b2a);box(g,.21,.07,.02,.20,1.32,.337,0xe5b25c);}
 const head=shape(g,new THREE.IcosahedronGeometry(.32,0),0,1.77,0,enemy?0xa4a28a:0x819c90);
 if(enemy){box(g,.12,.075,.06,-.12,1.80,.29,0xfac570,{emissive:0xff9b25,emissiveIntensity:1.3});box(g,.12,.075,.06,.12,1.80,.29,0xfac570,{emissive:0xff9b25,emissiveIntensity:1.3});}
 else{box(g,.51,.12,.09,0,1.77,.27,0x152927);box(g,.28,.044,.027,0,1.78,.326,0x98c7c3,{emissive:0x497e7c,emissiveIntensity:.8});}
 const left=group(g,-.51,1.37,0),right=group(g,.51,1.37,0);
 for(const arm of [left,right]){box(arm,.26,.56,.25,0,-.22,0,cloth);box(arm,.23,.24,.23,0,-.58,0,enemy?0x8d896d:0x2d3e35);if(enemy)arm.rotation.x=-.35;}
 const legs=[group(g,-.23,.77,0),group(g,.23,.77,0)];for(const leg of legs){box(leg,.31,.60,.29,0,-.30,0,cloth);box(leg,.34,.17,.43,0,-.69,.06,boots);}
 let weaponModel=null;if(!enemy||type==='shooter'){weaponModel=gunModel(g,enemy?'rifle':weaponKey);weaponModel.position.set(.35,1.18,.29);weaponModel.rotation.y=Math.PI;left.rotation.x=-.9;right.rotation.x=-1.05;}
 if(enemy&&type==='shooter'){box(g,.62,.18,.44,0,1.43,0,0x444760);box(g,.56,.11,.08,0,1.80,.31,0xb9a7f0,{emissive:0x886adc,emissiveIntensity:.65});}
 if(enemy&&type==='spitter'){shape(g,new THREE.IcosahedronGeometry(.28,0),0,1.17,.31,0xa9d65b,{emissive:0x78ae28,emissiveIntensity:.8});for(const x of [-.43,.43])shape(g,new THREE.IcosahedronGeometry(.24,0),x,1.43,.10,0x6a8c44);}
 if(enemy&&type==='hopper'){for(const leg of legs){box(leg,.23,.45,.25,0,-.15,-.14,0x6a6548);box(leg,.22,.17,.50,0,-.69,.13,0x51402c);}for(const arm of [left,right])box(arm,.20,.29,.26,0,-.70,.08,0xa8946a);torso.scale.set(.82,.83,.83);head.scale.setScalar(.87);}
 if(enemy&&(type==='brute'||type==='charger'||type==='boss')){box(g,.48,.37,.48,-.56,1.37,0,0x785f49);box(g,.48,.37,.48,.56,1.37,0,0x785f49);if(type==='charger'){box(g,.85,.58,.21,0,1.13,.28,0x6f302c);for(const arm of [left,right])box(arm,.37,.31,.36,0,-.55,0,0x9b4934);}if(type==='boss'){box(g,.50,.29,.12,0,1.14,.28,0xeda04c,{emissive:0xdf571d,emissiveIntensity:1.5});box(g,.22,.37,.22,-.31,2.00,0,0x684d39);box(g,.22,.37,.22,.31,2.00,0,0x684d39);}}
 if(type==='boss'){for(const sx of [-1,1]){box(g,.48,.30,.43,sx*.58,1.35,.04,0x9b4131);box(g,.16,.42,.18,sx*.32,1.96,0,0x513932);}box(g,.65,.16,.10,0,.90,.28,0x634137);box(g,.11,.29,.11,0,1.14,.36,0xffad5c,{emissive:0xff7b2c,emissiveIntensity:2});}
 let warning=null,strip=null,ring=null;
 if(enemy&&TYPES[type]?.charge){
   torso.material=torso.material.clone();
   warning=group(scene);warning.visible=false;
   strip=new THREE.Mesh(new THREE.PlaneGeometry(type==='boss'?2.4:2.05,10),new THREE.MeshBasicMaterial({color:0xff813c,transparent:true,opacity:.23,depthWrite:false,side:THREE.DoubleSide}));strip.rotation.x=-Math.PI/2;strip.position.z=5;strip.position.y=.018;warning.add(strip);
   ring=new THREE.Mesh(new THREE.RingGeometry(5.45,5.6,48),new THREE.MeshBasicMaterial({color:0xff6a37,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.026;warning.add(ring);
 }
 const shadow=shape(g,new THREE.CircleGeometry(enemy?.52:.43,12),0,.012,0,0x111a17,{transparent:true,opacity:.48});shadow.rotation.x=-Math.PI/2;
 return {g,left,right,legs,torso,head,shadow,enemy,type,weaponModel,weaponKey,warning,strip,ring,targetX:0,targetY:0,targetZ:0,targetYaw:0,lastX:0,lastZ:0,mode:'hunt',phase:1};
}
const enemyModels=new Map(),playerModels=new Map(),trails=[],ordnanceModels=new Map(),effects=[];
const grenadeGeo=new THREE.IcosahedronGeometry(.16,0),shotGeo=new THREE.IcosahedronGeometry(.11,0),sporeGeo=new THREE.IcosahedronGeometry(.18,0);
function syncOrdnance(grenades,projectiles){
 const arr=[...grenades.map(g=>({...g,kind:'grenade'})),...projectiles.map(q=>({...q,kind:'projectile'}))],ids=new Set(arr.map(a=>a.id));
 for(const [id,m] of ordnanceModels)if(!ids.has(id)){scene.remove(m.g);ordnanceModels.delete(id);}
 for(const a of arr){let m=ordnanceModels.get(a.id);if(!m){
   const g=group(scene,a.x,a.y,a.z);
   if(a.kind==='grenade'){
    shape(g,grenadeGeo,0,0,0,0x405943);box(g,.15,.07,.15,0,.14,0,0x8d9173);shape(g,shotGeo,0,.16,0,0xf7a349,{emissive:0xf97629,emissiveIntensity:2});
   }else{const c=a.type==='spitter'?0xc5ff64:0xff9346;shape(g,a.type==='spitter'?sporeGeo:shotGeo,0,0,0,c,{emissive:c,emissiveIntensity:2.1});}
   m={g,kind:a.kind,target:new THREE.Vector3(a.x,a.y,a.z)};ordnanceModels.set(a.id,m);
 }m.target.set(a.x,a.y,a.z);}
}
function particles(x,y,z,color,n,large=false){
 const geo=new THREE.BufferGeometry(),positions=new Float32Array(n*3),velocities=[];
 for(let i=0;i<n;i++){positions.set([x,y,z],i*3);const angle=Math.random()*Math.PI*2,speed=(large?4:1.4)*(Math.random()+.35);velocities.push(new THREE.Vector3(Math.cos(angle)*speed,Math.random()*speed,Math.sin(angle)*speed))}
 geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
 const mat=new THREE.PointsMaterial({color,size:large?.27:.07,transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending});const mesh=new THREE.Points(geo,mat);scene.add(mesh);effects.push({mesh,ttl:large?.65:.28,max:large?.65:.28,velocities});
}
function blast(e){
 const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffba70,transparent:true,opacity:.8,depthWrite:false,wireframe:true}));mesh.position.set(e.x,Math.max(e.y,.35),e.z);scene.add(mesh);effects.push({mesh,ttl:.4,max:.4,expands:true});particles(e.x,e.y,e.z,0xff963a,50,true);
}
function shockwave(e){
 const mesh=new THREE.Mesh(new THREE.RingGeometry(.87,1,48),new THREE.MeshBasicMaterial({color:0xffa36a,transparent:true,opacity:.93,depthWrite:false,side:THREE.DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.set(e.x,.055,e.z);scene.add(mesh);effects.push({mesh,ttl:.55,max:.55,waveRadius:e.radius});particles(e.x,.23,e.z,0xff8e43,40,true);
}
function removeEffects(){for(const f of effects){scene.remove(f.mesh);f.mesh.geometry.dispose();f.mesh.material.dispose()}effects.length=0;for(const m of ordnanceModels.values())scene.remove(m.g);ordnanceModels.clear();}

function removePerson(m){
 scene.remove(m.g);
 if(m.warning){scene.remove(m.warning);m.strip.geometry.dispose();m.strip.material.dispose();m.ring.geometry.dispose();m.ring.material.dispose();m.torso.material.dispose();}
}
function syncModels(map,arr,enemy){const ids=new Set(arr.map(p=>p.id));for(const [id,m] of map)if(!ids.has(id)){removePerson(m);map.delete(id);}
 for(const p of arr){if(!enemy&&p.id===myId)continue;let m=map.get(p.id);if(!m){m=person(enemy,p.type,p.weapon);m.g.position.set(p.x,p.y||0,p.z);map.set(p.id,m);}m.targetX=p.x;m.targetY=p.y||0;m.targetZ=p.z;m.targetYaw=enemy?p.yaw:p.yaw+Math.PI;m.g.visible=enemy||p.hp>0;m.hit=p.hit||0;m.mode=p.mode||'hunt';m.phase=p.phase||1;
 if(!enemy&&p.weapon&&p.weapon!==m.weaponKey){if(m.weaponModel)m.g.remove(m.weaponModel);m.weaponKey=p.weapon;m.weaponModel=gunModel(m.g,p.weapon);m.weaponModel.position.set(.35,1.18,.29);m.weaponModel.rotation.y=Math.PI;}
}}
function clearModels(){for(const map of [enemyModels,playerModels]){for(const m of map.values())removePerson(m);map.clear();}for(const t of trails){scene.remove(t.line);t.line.geometry.dispose();t.line.material.dispose();}trails.length=0;removeEffects();syncDoors(DOORS.map(d=>({...d,open:true,hp:DOOR_MAX_HP,weld:0})));}
function tracer(e){
 const from=new THREE.Vector3(e.x,e.y,e.z),to=new THREE.Vector3(e.ex,e.ey,e.ez);if(e.id===myId){camera.updateMatrixWorld();from.copy(camera.localToWorld(new THREE.Vector3(aiming()?0:.28,aiming()?0:-.25,currentGun==='sniper'?-1.55:-1.17)));}
 const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([from,to]),new THREE.LineBasicMaterial({color:0xffd48c,transparent:true,opacity:.85}));scene.add(line);trails.push({line,ttl:.075});
}

let socket,myId='',room=null,inGame=false,state=null,me=null,yaw=0,pitch=0,shotKick=0,flashTime=0,shopOpen=false,entered=false,firstPose=false,currentGun='rifle',muted=false,connecting=false,noticeTimeout,toastTimeout,hitTimeout,scopeHeld=false,scopeToggle=false;
function aiming(){return inGame&&entered&&!shopOpen&&me?.hp>0&&me.weapon==='sniper'&&!me.reload&&!me.welding&&(scopeHeld||scopeToggle);}
function resetScope(){scopeHeld=false;scopeToggle=false;show('scopeOverlay',false);show('crosshair');}
let audioCtx=null,noiseBuffer=null;
function initAudio(){if(muted)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();if(!noiseBuffer){noiseBuffer=audioCtx.createBuffer(1,audioCtx.sampleRate/3,audioCtx.sampleRate);const d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}}catch{}}
function sound(kind){if(!audioCtx||muted||audioCtx.state!=='running')return;const t=audioCtx.currentTime;const g=audioCtx.createGain();g.connect(audioCtx.destination);
 if(['shot','sniper','hurt','blast','door','weld','enemyFire'].includes(kind)){const n=audioCtx.createBufferSource();n.buffer=noiseBuffer;const f=audioCtx.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(kind==='sniper'?1150:kind==='shot'?2600:kind==='weld'?5800:kind==='blast'?340:kind==='enemyFire'?1300:600,t);f.frequency.exponentialRampToValueAtTime(190,t+.09);n.connect(f);f.connect(g);g.gain.setValueAtTime(kind==='sniper'?.34:kind==='blast'?.43:kind==='weld'?.05:kind==='door'?.07:kind==='shot'?.20:.13,t);g.gain.exponentialRampToValueAtTime(.001,t+.13);n.start(t);n.stop(t+.15);}
 else{const o=audioCtx.createOscillator();o.type=kind==='warn'?'sawtooth':kind==='kill'?'triangle':'sine';o.frequency.setValueAtTime(kind==='warn'?185:kind==='kill'?540:850,t);o.frequency.exponentialRampToValueAtTime(kind==='warn'?85:kind==='kill'?1000:650,t+.08);o.connect(g);g.gain.setValueAtTime(.08,t);g.gain.exponentialRampToValueAtTime(.001,t+.10);o.start();o.stop(t+.11);}
}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('show'),3000);}
function announce(text){$('announcement').textContent=text;$('announcement').classList.add('show');clearTimeout(noticeTimeout);noticeTimeout=setTimeout(()=>$('announcement').classList.remove('show'),2800);}
function send(data){if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(data));else if(data.type!=='input')toast('Not connected to server.');}
function createEl(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function openBrowser(){resetScope();show('bossHUD',false);inGame=false;me=null;state=null;room=null;entered=false;shopOpen=false;if(document.pointerLockElement)document.exitPointerLock();show('menu');show('browser');show('lobby',false);show('gameUI',false);show('results',false);clearModels();send({type:'list'});}
function renderRooms(list){$('rooms').replaceChildren();if(!list.length){$('rooms').append(createEl('div','empty','No active lobbies. Create an operation.'));return;}
 for(const r of list){const b=createEl('button','room');const title=createEl('span','',r.title),detail=createEl('small','',r.count+'/6 · '+r.code);b.append(title,detail);b.disabled=r.count>=6;b.onclick=()=>send({type:'join',code:r.code,name:name()});$('rooms').append(b);}}
function renderLobby(r){resetScope();show('bossHUD',false);room=r;inGame=false;entered=false;shopOpen=false;me=null;state=null;clearModels();show('results',false);show('gameUI',false);show('menu');show('browser',false);show('lobby');$('lobbyTitle').textContent=r.title;$('lobbyCode').textContent=r.code;$('memberCount').textContent=r.players.length+' / 6';$('members').replaceChildren();const host=r.host===myId;
 for(const p of r.players){const row=createEl('div','member'),n=createEl('div','name'),av=createEl('div','avatar',p.name[0].toUpperCase()),desc=createEl('div');desc.append(createEl('b','',p.name+(p.id===myId?' (you)':'')),createEl('small','',p.id===r.host?'SQUAD LEADER':'OPERATIVE'));n.append(av,desc);row.append(n,createEl('span','tag '+(p.ready||p.id===r.host?'':'wait'),p.id===r.host?'HOST':p.ready?'READY':'WAITING'));$('members').append(row);}
 show('ready',!host);show('start',host);$('ready').textContent=r.players.find(p=>p.id===myId)?.ready?'CANCEL READY':'READY UP';$('start').disabled=r.players.some(p=>p.id!==r.host&&!p.ready);$('lobbyTip').textContent=host?'Share this code with friends, or deploy solo. All guests must be ready.':'Ready up, then wait for the squad leader to deploy.';
}
function enterGame(r){resetScope();show('bossHUD',false);room=r;inGame=true;entered=false;firstPose=false;state=null;me=null;yaw=0;pitch=0;clearModels();show('menu',false);show('results',false);show('gameUI');show('capture');show('dead',false);show('shop',false);shopOpen=false;announce('HOLD THE PERIMETER');camera.position.set(0,1.65,1);}
function endGame(m){room=m.room;inGame=false;entered=false;if(document.pointerLockElement)document.exitPointerLock();show('gameUI',false);show('results');$('resultTitle').textContent=m.result==='victory'?'PERIMETER SECURED':'SIGNAL LOST';$('resultInfo').textContent=m.result==='victory'?'All five waves survived. Extraction confirmed.':'Your squad fell in wave '+m.wave+'.';$('scoreboard').replaceChildren();
 for(const p of [...m.room.players].sort((a,b)=>b.kills-a.kills)){const row=createEl('div','member');row.append(createEl('b','',p.name),createEl('span','tag',p.kills+' KILLS'));$('scoreboard').append(row);}
 $('again').disabled=m.room.host!==myId;$('again').textContent=m.room.host===myId?'RETURN TO LOBBY':'WAITING FOR HOST';
}
function receive(m){switch(m.type){
 case 'hello':myId=m.id;break;
 case 'rooms':renderRooms(m.rooms);break;
 case 'lobby':if(m.room.phase==='lobby')renderLobby(m.room);else if(m.room.phase==='over'){room=m.room;$('again').disabled=room.host!==myId;$('again').textContent=room.host===myId?'RETURN TO LOBBY':'WAITING FOR HOST';}break;
 case 'left':openBrowser();break;
 case 'start':enterGame(m.room);break;
 case 'state':if(inGame)applyState(m);break;
 case 'end':endGame(m);break;
 case 'error':toast(m.message);break;
 case 'notice':if(inGame)announce(m.text);else toast(m.text);break;
 }}
function connect(){if(connecting)return;connecting=true;socket=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');
 socket.onopen=()=>{connecting=false;$('status').textContent='SERVER ONLINE';$('statusDot').classList.add('online');send({type:'list'});};
 socket.onmessage=e=>{try{receive(JSON.parse(e.data))}catch(err){console.error(err)}};
 socket.onclose=()=>{connecting=false;$('status').textContent='RECONNECTING';$('statusDot').classList.remove('online');if(inGame||room){openBrowser();toast('Connection lost. Rejoin a lobby after reconnecting.');}setTimeout(connect,1800);};
 socket.onerror=()=>{};
}
function name(){const n=$('nickname').value.trim().slice(0,18)||'Rookie';try{localStorage.setItem('nightshiftName',n)}catch{}return n}
try{$('nickname').value=localStorage.getItem('nightshiftName')||'Rookie'}catch{}
$('create').onclick=()=>send({type:'create',title:$('roomTitle').value,name:name(),private:$('private').checked});
$('join').onclick=()=>send({type:'join',code:$('joinCode').value,name:name()});
$('joinCode').onkeydown=e=>{if(e.key==='Enter')$('join').click()};
$('refresh').onclick=()=>send({type:'list'});$('ready').onclick=()=>send({type:'ready'});$('start').onclick=()=>send({type:'start'});
$('leave').onclick=$('home').onclick=()=>send({type:'leave'});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(room.code);toast('Invite code copied: '+room.code)}catch{toast('Invite code: '+room.code)}};
$('again').onclick=()=>send({type:'reset'});
$('exit').onclick=()=>{if(confirm('Leave this operation?'))send({type:'leave'});};
$('audio').onclick=()=>{muted=!muted;$('audio').textContent=muted?'SOUND OFF':'SOUND ON';if(!muted)initAudio();};
function toggleShop(on=!shopOpen){if(on&&(!state||state.stage!=='break'))return;shopOpen=on;show('shop',on);mouseFire=false;resetScope();touchX=touchY=0;keys.clear();if(on){if(document.pointerLockElement)document.exitPointerLock();show('capture',false);}else if(inGame&&me?.hp>0){show('capture',!mobile&&!document.pointerLockElement);if(mobile)entered=true;}}
$('shopToggle').onclick=()=>toggleShop();$('closeShop').onclick=()=>toggleShop(false);document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>send({type:'buy',item:b.dataset.buy}));
function updateDoorHUD(){
 const d=me?.hp>0&&state?nearestDoor(me.x,me.z,state.doors):null;
 show('doorHUD',!!d&&!shopOpen);show('touchDoors',!!d&&me?.hp>0&&!shopOpen);
 if(!d)return;
 $('doorName').textContent=(DOORS.find(a=>a.id===d.id)?.name||'SECURITY DOOR');
 $('doorStatus').textContent=d.hp<=0?'DESTROYED':d.open?'OPEN':d.weld>0?'WELDED':'CLOSED';
 $('doorHPText').textContent=d.hp+'/'+DOOR_MAX_HP;$('doorHP').style.width=(d.hp/DOOR_MAX_HP*100)+'%';
 $('doorWeldText').textContent=Math.round(d.weld/WELD_MAX*100)+'%';$('doorWeld').style.width=(d.weld/WELD_MAX*100)+'%';
 $('doorHint').textContent=d.hp<=0?'REBUILT AFTER THIS WAVE':me.welding?'WORKING ON DOOR…':d.weld>0?'HOLD F WELD · HOLD V UNWELD':d.open?'E CLOSE · HOLD F WELD':'E OPEN · HOLD F WELD';
}
function applyState(m){
 const previous=me;state=m;me=m.players.find(p=>p.id===myId);if(!me)return;
 if(!firstPose){camera.position.set(me.x,1.65,me.z);yaw=me.yaw;pitch=me.pitch;firstPose=true;}
 $('wave').textContent='WAVE '+String(Math.max(1,m.wave)).padStart(2,'0')+' / 05';
 $('stage').textContent=m.stage==='break'?'RESUPPLY • '+Math.ceil(m.timer)+'s':'COMBAT ACTIVE';
 $('remaining').replaceChildren(createEl('b','',String(m.enemies.length+m.pending)),document.createTextNode(' HOSTILES'));
 $('hp').textContent=me.hp;$('healthbar').style.width=me.hp+'%';$('healthbar').style.background=me.hp<35?'#e56e55':'#a4e0b0';$('cash').textContent='₵'+me.cash;$('kills').textContent=me.kills+' ELIMINATIONS';$('ammo').textContent=me.ammo;$('reserve').textContent='/ '+me.reserve;$('weapon').textContent=WEAPONS[me.weapon].name;$('reloadStatus').textContent=me.reload>0?'RELOADING…':me.ammo===0&&me.reserve===0?'OUT OF AMMO':'R · RELOAD';
 show('shopToggle',m.stage==='break'&&me.hp>0);if(shopOpen&&m.stage!=='break')toggleShop(false);
 if(currentGun!==me.weapon){resetScope();camera.remove(gun);currentGun=me.weapon;gun=gunModel(camera,currentGun,true);gun.scale.setScalar(.78);}
 $('squad').replaceChildren(...m.players.filter(p=>p.id!==myId).map(p=>{const el=createEl('div','squad-member');el.append(createEl('span','',p.name),createEl('b','',p.hp?p.hp+' HP':'DOWN'));return el}));
 show('dead',me.hp<=0);gun.visible=me.hp>0;
 show('scopeHint',me.weapon==='sniper');show('touchScope',me.weapon==='sniper'&&me.hp>0);
 const boss=m.enemies.find(a=>a.type==='boss');show('bossHUD',!!boss);
 if(boss){$('bossPhase').textContent='PHASE '+['I','II','III'][boss.phase-1];$('bossHP').textContent=Math.ceil(boss.hp)+' / '+boss.maxHp;$('bossHealth').style.width=100*boss.hp/boss.maxHp+'%';
 $('bossAction').textContent=({windup:'CHARGE INCOMING',charge:'WARDEN CHARGING',pulseWindup:'SHOCKWAVE · GET CLEAR',volleyWindup:'ENERGY VOLLEY INCOMING',recover:'RECOVERING'})[boss.mode]||'';
 }
 if(me.hp<=0){resetScope();entered=false;show('capture',false);if(shopOpen)toggleShop(false);if(document.pointerLockElement)document.exitPointerLock();}
 else if(previous?.hp===0){entered=mobile;show('capture',!mobile);}
 syncModels(enemyModels,m.enemies,true);syncModels(playerModels,m.players,false);
 $('grenadeCount').textContent=me.grenades;
 syncDoors(m.doors);syncOrdnance(m.grenades,m.projectiles);updateDoorHUD();
 for(const e of m.events){
  if(e.kind==='weld'){particles(e.x,1.3,e.z,0xffc15b,12);if(e.id===myId)sound('weld');}
  if(e.kind==='door'||e.kind==='doorHit'){const d=DOORS.find(d=>d.id===e.id);if(d&&Math.hypot(me.x-d.x,me.z-d.z)<10)sound('door');if(e.kind==='doorHit')particles(e.x,1.2,e.z,e.destroyed?0xff9538:0xe9b964,e.destroyed?30:8);}
  if(e.kind==='explosion'){blast(e);if(Math.hypot(me.x-e.x,me.z-e.z)<25)sound('blast');}
  if(e.kind==='impact'){particles(e.x,e.y,e.z,e.type==='spitter'?0x9dff50:0xffa75b,9);}
  if(e.kind==='bossPhase'){announce(e.phase===3?'WARDEN · FRENZY':'WARDEN · ENRAGED');particles(e.x,1,e.z,0xff6b37,30,true);sound('blast');}
  if(e.kind==='chargeWindup'||e.kind==='pulseWindup'||e.kind==='volleyWindup'){if(Math.hypot(me.x-e.x,me.z-e.z)<16)sound('warn');}
  if(e.kind==='chargeImpact'){particles(e.x,.6,e.z,0xf2a36a,25,true);if(Math.hypot(me.x-e.x,me.z-e.z)<18)sound('blast');}
  if(e.kind==='bossPulse'){shockwave(e);if(Math.hypot(me.x-e.x,me.z-e.z)<20)sound('blast');}
  if(e.kind==='enemyFire'){particles(e.x,e.y,e.z,e.type==='spitter'?0x8be34e:0xffa65b,5);if(Math.hypot(me.x-e.x,me.z-e.z)<20)sound('enemyFire');}

  if(e.kind==='shot'){tracer(e);if(e.id===myId){shotKick=e.weapon==='sniper'?.19:.10;flashTime=.06;sound(e.weapon==='sniper'?'sniper':'shot');}}
  if(e.kind==='hit'&&e.id===myId){$('hitmarker').style.opacity=1;$('hitmarker').style.color=e.kill?'#f7ad5c':e.head?'#ffde84':'#fff';clearTimeout(hitTimeout);hitTimeout=setTimeout(()=>$('hitmarker').style.opacity=0,115);sound(e.kill?'kill':'hit');}
  if(e.kind==='hurt'&&e.id===myId){$('damage').style.opacity=.8;setTimeout(()=>$('damage').style.opacity=0,110);sound('hurt');}
 }
}

const keys=new Set();let mouseFire=false,touchX=0,touchY=0,reloadTouch=false,lockAt=0;
function startCapture(){if(!inGame||me?.hp===0)return;initAudio();if(mobile){entered=true;show('capture',false);}else $('view').requestPointerLock?.();}
$('play').onclick=startCapture;
document.addEventListener('pointerlockchange',()=>{if(!inGame)return;entered=document.pointerLockElement===$('view');lockAt=performance.now();mouseFire=false;resetScope();keys.clear();show('capture',!entered&&!shopOpen&&me?.hp!==0);});
document.addEventListener('pointerlockerror',()=>toast('Mouse capture failed. Click ENTER COMBAT again.'));
document.addEventListener('mousemove',e=>{if(inGame&&entered&&!mobile&&!shopOpen&&performance.now()-lockAt>250){const sens=aiming()?.00092:.00235;yaw-=clamp(e.movementX,-150,150)*sens;pitch=clamp(pitch-clamp(e.movementY,-150,150)*sens,-1.42,1.42);}});
document.addEventListener('keydown',e=>{if(!inGame)return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyR','KeyB','KeyE','KeyF','KeyV','KeyG','KeyQ','ShiftLeft','ShiftRight'].includes(e.code))e.preventDefault();if(e.code==='KeyB'&&!e.repeat){toggleShop();return}if(entered&&!shopOpen){keys.add(e.code);if(!e.repeat&&me?.hp>0){if(e.code==='KeyQ'&&me.weapon==='sniper')scopeToggle=!scopeToggle;if(e.code==='KeyE')send({type:'door'});if(e.code==='KeyG')send({type:'grenade'});}}});
document.addEventListener('keyup',e=>keys.delete(e.code));
$('view').addEventListener('mousedown',e=>{if(inGame&&entered&&!shopOpen){if(e.button===0)mouseFire=true;if(e.button===2&&me?.weapon==='sniper')scopeHeld=true;}});
document.addEventListener('mouseup',e=>{if(e.button===0)mouseFire=false;if(e.button===2)scopeHeld=false;});window.addEventListener('blur',()=>{keys.clear();mouseFire=false;resetScope();touchX=touchY=0;});
document.addEventListener('contextmenu',e=>{if(inGame)e.preventDefault()});
let joystickId=null,lookId=null,lastLook;
function joystick(e){let rect=$('joystick').getBoundingClientRect(),x=(e.clientX-rect.left-rect.width/2)/40,y=(e.clientY-rect.top-rect.height/2)/40,len=Math.max(1,Math.hypot(x,y));touchX=x/len;touchY=-y/len;$('stick').style.transform='translate('+touchX*34+'px,'+(-touchY*34)+'px)';}
$('joystick').onpointerdown=e=>{if(!entered)return;joystickId=e.pointerId;$('joystick').setPointerCapture(e.pointerId);joystick(e);};
$('joystick').onpointermove=e=>{if(e.pointerId===joystickId)joystick(e)};
$('joystick').onpointerup=$('joystick').onpointercancel=e=>{joystickId=null;touchX=touchY=0;$('stick').style.transform='';};
$('look').onpointerdown=e=>{if(!entered)return;lookId=e.pointerId;lastLook=[e.clientX,e.clientY];$('look').setPointerCapture(e.pointerId)};
$('look').onpointermove=e=>{if(lookId!==e.pointerId||!lastLook)return;const sens=aiming()?.0019:.005;yaw-=(e.clientX-lastLook[0])*sens;pitch=clamp(pitch-(e.clientY-lastLook[1])*sens,-1.42,1.42);lastLook=[e.clientX,e.clientY];};
$('look').onpointerup=$('look').onpointercancel=()=>{lookId=null;lastLook=null;};
$('touchFire').onpointerdown=e=>{if(entered){mouseFire=true;$('touchFire').setPointerCapture(e.pointerId)}};$('touchFire').onpointerup=$('touchFire').onpointercancel=()=>mouseFire=false;
$('touchReload').onpointerdown=()=>reloadTouch=true;
$('touchScope').onpointerdown=()=>{if(inGame&&entered&&me?.weapon==='sniper')scopeToggle=!scopeToggle;};
$('touchGrenade').onpointerdown=()=>{if(entered&&!shopOpen)send({type:'grenade'});};
$('touchDoor').onpointerdown=()=>{if(entered&&!shopOpen)send({type:'door'});};
for(const [id,key] of [['touchWeld','KeyF'],['touchUnweld','KeyV']]){const el=$(id);el.onpointerdown=e=>{if(entered&&!shopOpen){keys.add(key);el.setPointerCapture(e.pointerId)}};el.onpointerup=el.onpointercancel=()=>keys.delete(key);}

setInterval(()=>{if(!inGame)return;const active=entered&&!shopOpen&&me?.hp>0;
 const x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+touchX,y=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+touchY;
 send({type:'input',x:active?x:0,y:active?y:0,yaw,pitch,fire:active&&mouseFire,reload:active&&(keys.has('KeyR')||reloadTouch),sprint:active&&(keys.has('ShiftLeft')||keys.has('ShiftRight')),aim:active&&aiming(),weld:active&&keys.has('KeyF'),unweld:active&&keys.has('KeyV')});reloadTouch=false;
},33);
let last=performance.now(),time=0;
function frame(now){requestAnimationFrame(frame);let dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const scoped=!!aiming(),targetFov=scoped?27:73;
 if(Math.abs(camera.fov-targetFov)>.08){camera.fov+=(targetFov-camera.fov)*(1-Math.exp(-dt*20));camera.updateProjectionMatrix();}else if(camera.fov!==targetFov){camera.fov=targetFov;camera.updateProjectionMatrix();}
 show('scopeOverlay',scoped);show('crosshair',!scoped);$('touchScope').classList.toggle('active',scoped);
 if(!inGame){
   let a=.68+Math.sin(time*.08)*.17;camera.position.set(-15+Math.sin(a)*6,6.6+Math.sin(time*.1)*.45,18+Math.cos(a)*4);camera.lookAt(2,1,-7);gun.visible=false;welder.visible=false;flash.visible=false;
 }else if(me){
   const follow=me.hp<=0&&state?.players.find(p=>p.hp>0);let tx=follow?follow.x:me.x,tz=follow?follow.z:me.z;
   const f=1-Math.exp(-dt*20);camera.position.x+=(tx-camera.position.x)*f;camera.position.z+=(tz-camera.position.z)*f;camera.position.y=follow?2.45:me.hp<=0?.7:1.65;
   if(follow){camera.rotation.set(follow.pitch,follow.yaw,0,'YXZ');}else camera.rotation.set(pitch,yaw,0,'YXZ');
   const moving=entered&&(keys.has('KeyW')||keys.has('KeyA')||keys.has('KeyS')||keys.has('KeyD')||Math.abs(touchX)+Math.abs(touchY)>.1);
   shotKick=Math.max(0,shotKick-dt*.72);flashTime-=dt;flash.visible=flashTime>0&&me.hp>0&&!scoped;
   let bob=moving?Math.sin(time*10)*.012:Math.sin(time*2.2)*.002;
   gun.position.set(.28+bob,-.27+Math.abs(bob)*.8,-.67+shotKick);gun.rotation.set(me.welding?-.55:me.reload>0?-.2:shotKick*.65,.035,me.welding?.4:me.reload>0?.30:0);gun.visible=me.hp>0&&!me.welding&&!scoped;welder.visible=me.hp>0&&!!me.welding;
 }
 for(const map of [enemyModels,playerModels])for(const m of map.values()){
   const dx=m.targetX-m.g.position.x,dz=m.targetZ-m.g.position.z;const f=1-Math.exp(-dt*13);
   m.g.position.x+=dx*f;m.g.position.z+=dz*f;
   let d=(m.targetYaw-m.g.rotation.y+Math.PI)%(Math.PI*2);if(d<0)d+=Math.PI*2;m.g.rotation.y+=(d-Math.PI)*f;
   const swing=Math.sin(time*(m.enemy?8:10)+m.g.position.x*.3)*Math.min(.6,Math.hypot(dx,dz)*2);
   m.legs[0].rotation.x=swing;m.legs[1].rotation.x=-swing;
   if(m.enemy){
     m.g.position.y+=(m.targetY-m.g.position.y)*f;
     m.shadow.position.y=.012-m.g.position.y/m.g.scale.y;
     const charging=m.mode==='charge',warning=m.mode==='windup'||m.mode==='pulseWindup'||m.mode==='volleyWindup';
     m.left.rotation.x=m.type==='shooter'?-1.03:charging?-1.6:warning?-1.25:-.65+swing*.7;
     m.right.rotation.x=m.type==='shooter'?-1.12:charging?-1.6:warning?-1.25:-.65-swing*.7;
     if(m.type==='hopper'&&m.targetY>.12){m.legs[0].rotation.x=-.85;m.legs[1].rotation.x=-.85;m.left.rotation.x=-.9;m.right.rotation.x=-.9;}
     if(m.warning){
       m.warning.position.set(m.g.position.x,0,m.g.position.z);m.warning.rotation.y=m.g.rotation.y;m.warning.visible=warning||charging;
       m.strip.visible=m.mode==='windup'||charging;m.ring.visible=m.mode==='pulseWindup'||m.mode==='volleyWindup';m.ring.scale.setScalar(m.mode==='pulseWindup'?1+(m.phase-1)*.063:.42);
       m.strip.material.opacity=charging?.12:.22+.1*Math.sin(time*16);m.ring.material.opacity=.7+.23*Math.sin(time*15);
       m.torso.material.emissive.setHex(warning||charging?0xff542b:m.phase>=2?0xa94422:0);
       m.torso.material.emissiveIntensity=warning||charging?.65:m.phase>=2?.35:0;
       m.torso.rotation.x=charging?.35:warning?-.12:0;
     }
   }
 }
 for(let i=trails.length-1;i>=0;i--){const t=trails[i];t.ttl-=dt;t.line.material.opacity=Math.max(0,t.ttl/.075);if(t.ttl<=0){scene.remove(t.line);t.line.geometry.dispose();t.line.material.dispose();trails.splice(i,1)}}
 for(const m of doorModels.values()){
   m.amount+=(m.target-m.amount)*(1-Math.exp(-dt*12));
   m.panels.forEach((g,i)=>g.position.x=(i===0?-1:1)*(m.width/4+m.amount*m.width/2));
   for(const seam of m.seams){seam.visible=m.weld>0&&m.target===0&&m.hp>0;seam.scale.y=Math.max(.02,m.weld/WELD_MAX);seam.position.y=.2+(seam.geometry.parameters.height*seam.scale.y/2);}
 }
 for(const m of ordnanceModels.values()){m.g.position.lerp(m.target,1-Math.exp(-dt*24));if(m.kind==='grenade'){m.g.rotation.x+=dt*6;m.g.rotation.z+=dt*3;}}
 for(let i=effects.length-1;i>=0;i--){const f=effects[i];f.ttl-=dt;const fraction=Math.max(0,f.ttl/f.max);f.mesh.material.opacity=fraction;
   if(f.expands)f.mesh.scale.setScalar(.6+(1-fraction)*4.5);
   if(f.waveRadius)f.mesh.scale.setScalar(.2+(1-fraction)*f.waveRadius);
   if(f.velocities){const pos=f.mesh.geometry.attributes.position;f.velocities.forEach((v,j)=>{v.y-=dt*4;pos.setXYZ(j,pos.getX(j)+v.x*dt,pos.getY(j)+v.y*dt,pos.getZ(j)+v.z*dt);});pos.needsUpdate=true;}
   if(f.ttl<=0){scene.remove(f.mesh);f.mesh.geometry.dispose();f.mesh.material.dispose();effects.splice(i,1);}
 }
 renderer.render(scene,camera);
}
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});
connect();requestAnimationFrame(frame);
