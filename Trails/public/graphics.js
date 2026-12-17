// WebGL 1 shaders. Static scenery casts a cached directional shadow map,
// and only the water surface animates in its own material pass.
export const SUN=[-.57,.78,.42];
export const SHADOW_SIZE=1536;
// Local-only rendering settings, never transmitted to the multiplayer server.
// High preserves the v3.3 desktop artwork; lower modes reduce pixel work,
// decoration geometry, ribbon tessellation and water/shadow shader samples.
export const QUALITY_STORAGE_KEY='pohoda-graphics-quality';
export const GRAPHICS_QUALITY=Object.freeze({
 low:Object.freeze({level:0,pixelRatio:1,renderScale:.76,shadowSize:0,trees:.42,treeTiers:1,crownSides:5,grass:0,rocks:.38,ribbonSamples:6,ribbonLane:.26,flowStreaks:4,wakes:false}),
 medium:Object.freeze({level:1,pixelRatio:1.35,renderScale:.90,shadowSize:1024,trees:.73,treeTiers:2,crownSides:6,grass:.55,rocks:.70,ribbonSamples:9,ribbonLane:.20,flowStreaks:8,wakes:true}),
 high:Object.freeze({level:2,pixelRatio:2,renderScale:1,shadowSize:SHADOW_SIZE,trees:1,treeTiers:3,crownSides:7,grass:1,rocks:1,ribbonSamples:12,ribbonLane:.16,flowStreaks:12,wakes:true})
});
export function isQuality(value){return typeof value==='string'&&Object.hasOwn(GRAPHICS_QUALITY,value);}
export function defaultQuality(width=globalThis.window?.innerWidth??1024,coarse=globalThis.window?.matchMedia?.('(pointer: coarse)')?.matches??false){
 return coarse||width<=700?'low':'high';
}
export function readQuality(storage,preferred){
 try{const saved=storage?.getItem(QUALITY_STORAGE_KEY);if(isQuality(saved))return saved;}catch{}
 return isQuality(preferred)?preferred:'high';
}
export function storeQuality(storage,value){
 if(!isQuality(value))return false;
 try{storage?.setItem(QUALITY_STORAGE_KEY,value);return Boolean(storage);}catch{return false;}
}
export function qualityPreset(value){return GRAPHICS_QUALITY[isQuality(value)?value:'high'];}
export const vertexShader=`
attribute vec3 p;
attribute vec3 c;
uniform vec3 target,right,up,eye;
uniform vec2 scale;
uniform float perspective;
uniform vec3 lightRight,lightUp,lightEye;
uniform mediump float lightRadius;
varying mediump vec3 col;
varying mediump vec3 worldPos;
varying highp vec3 shadowPos;
varying mediump float distanceFog;
void main(){
 vec3 v=p-target;
 float d=-dot(v,eye);
 vec2 xy=vec2(dot(v,right)/scale.x,dot(v,up)/scale.y);
 if(perspective>0.5){
  float zNear=0.045,zFar=180.0;
  gl_Position=vec4(xy,((zFar+zNear)*d-2.0*zFar*zNear)/(zFar-zNear),d);
 }else gl_Position=vec4(xy,d/100.0,1.0);
 col=c;worldPos=p;distanceFog=perspective*length(v);
 vec3 w=p-vec3(0.0,5.0,0.0);
 shadowPos=vec3(dot(w,lightRight),dot(w,lightUp),-dot(w,lightEye))/(2.0*lightRadius)+0.5;
}
`;
export const fragmentShader=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying mediump vec3 col;
varying mediump vec3 worldPos;
varying highp vec3 shadowPos;
varying mediump float distanceFog;
uniform sampler2D shadowMap;
uniform float shadowOn,shadowPixel,material,clockTime,qualityLevel;
uniform mediump float lightRadius;
uniform vec3 eye;
float shadowAt(vec2 uv,vec2 origin,float z,vec2 gradient){
 vec2 center=(floor(uv/shadowPixel)+0.5)*shadowPixel;
 vec2 encoded=texture2D(shadowMap,center).rg;
 float depth=encoded.x+encoded.y/255.0;
 // Correct the reference depth for the receiver's slope at the actual
 // sampled texel, preventing stripes on steep, sun-facing mountains.
 #ifdef RECEIVER_PLANE
 float bias=0.00072;
 #else
 float bias=0.0039;
 #endif
 return step(depth+bias,z+dot(gradient,center-origin));
}
float shade(){
 float boundary=(lightRadius-12.0)/1.62-0.5;
 if(shadowOn<0.5||material>1.5||abs(worldPos.x)>boundary-0.02||abs(worldPos.z)>boundary-0.02||shadowPos.x<0.0||shadowPos.x>1.0||shadowPos.y<0.0||shadowPos.y>1.0)return 0.0;
 vec2 p=shadowPos.xy;float z=shadowPos.z,px=shadowPixel*1.35;
 vec2 grad=vec2(0.0);
 #ifdef RECEIVER_PLANE
 vec3 dx=dFdx(shadowPos),dy=dFdy(shadowPos);
 float det=dx.x*dy.y-dx.y*dy.x;
 if(abs(det)>0.000000001)grad=clamp(vec2(dx.z*dy.y-dy.z*dx.y,dx.x*dy.z-dy.x*dx.z)/det,vec2(-7.0),vec2(7.0));
 #endif
 if(qualityLevel<1.5){
  return (shadowAt(p,p,z,grad)*2.0+shadowAt(p+vec2(px,px),p,z,grad)+shadowAt(p-vec2(px,px),p,z,grad))/4.0;
 }
 float a=shadowAt(p,p,z,grad)*2.0;
 a+=shadowAt(p+vec2(px,0.0),p,z,grad);
 a+=shadowAt(p-vec2(px,0.0),p,z,grad);
 a+=shadowAt(p+vec2(0.0,px),p,z,grad);
 a+=shadowAt(p-vec2(0.0,px),p,z,grad);
 a+=shadowAt(p+vec2(px,px),p,z,grad);
 a+=shadowAt(p-vec2(px,px),p,z,grad);
 return a/8.0;
}
void main(){
 vec3 color=col;
 float sh=shade();
 if(material>0.5&&material<1.5){
  vec2 p=worldPos.xz;
  if(qualityLevel<0.5){
   float ripple=0.5+0.5*sin(dot(p,vec2(1.0,3.8))+clockTime*.8);
   color=mix(color,vec3(0.72,0.91,0.87),ripple*.045);
  }else if(qualityLevel<1.5){
   float a=sin(dot(p,vec2(0.72,4.8))+clockTime*1.25);
   float b=0.5+0.5*sin(dot(p,vec2(2.4,-5.7))+clockTime*1.1+a*1.25);
   color=mix(color,vec3(0.79,0.94,0.90),pow(b,8.0)*.10);
  }else{
   float a=sin(dot(p,vec2(0.72,4.8))+clockTime*1.25);
   float b=sin(dot(p,vec2(2.6,1.3))-clockTime*0.94);
   float warp=sin(dot(p,vec2(0.49,0.81))+clockTime*0.43);
   float ripple=0.5+0.5*sin(dot(p,vec2(2.4,-5.7))+clockTime*1.1+b*1.85+warp*1.5);
   float glint=pow(ripple,10.0)*smoothstep(-0.15,0.78,a);
   float swell=0.5+0.5*sin(dot(p,vec2(.52,.63))+clockTime*.53+warp);
   color=mix(color,vec3(0.79,0.94,0.90),glint*0.095+swell*0.055);
   color=mix(color,vec3(0.10,0.35,0.40),0.05*(1.0-ripple));
  }
  color=mix(color,vec3(0.11,0.30,0.34),sh*0.24);
 }else if(material<0.5){
  color=mix(color,color*vec3(0.58,0.68,0.79),sh*0.88);
 }
 float fog=smoothstep(27.0,115.0,distanceFog);
 gl_FragColor=vec4(mix(color,vec3(0.74,0.85,0.87),fog),1.0);
}
`;
export const shadowVertex=`
attribute vec3 p;
uniform vec3 lightRight,lightUp,lightEye;
uniform mediump float lightRadius;
void main(){
 vec3 v=p-vec3(0.0,5.0,0.0);
 gl_Position=vec4(vec3(dot(v,lightRight),dot(v,lightUp),-dot(v,lightEye))/lightRadius,1.0);
}
`;
export const shadowFragment=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
void main(){
 float d=gl_FragCoord.z;
 vec2 enc=fract(d*vec2(1.0,255.0));
 enc.x-=enc.y/255.0;
 gl_FragColor=vec4(enc,0.0,1.0);
}
`;

// A horizon gradient in the tourist camera, with the sun at the same
// direction as the cached shadows. The sky has no geometry or collision.
export const skyVertex=`
attribute vec2 p;
varying mediump vec2 screen;
void main(){screen=p;gl_Position=vec4(p,0.9999,1.0);}
`;
export const skyFragment=`
precision mediump float;
varying mediump vec2 screen;
uniform vec3 eye,right,up,sun;
uniform vec2 scale;
void main(){
 vec3 ray=normalize(-eye+right*screen.x*scale.x+up*screen.y*scale.y);
 float h=smoothstep(-0.06,0.82,ray.y);
 vec3 c=mix(vec3(0.86,0.91,0.86),vec3(0.38,0.66,0.79),h);
 float s=max(0.0,dot(ray,sun));
 c=mix(c,vec3(1.0,0.92,0.74),pow(s,28.0)*0.45+smoothstep(0.9988,0.9995,s)*0.48);
 gl_FragColor=vec4(c,1.0);
}
`;
