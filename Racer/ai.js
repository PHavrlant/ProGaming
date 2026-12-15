'use strict';
const {getTrack,point,tangent,trackAngle,curvature,getPads,TAU}=require('./public/tracks.mjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const BOT_NAMES=['Vector','Blaze','Apex','Nova','Raptor','Echo','Drift'];
// Per-circuit tuning, measured with seven AI cars and one stationary human.
const TUNING={
  alpine:{pace:52,look:.19,lane:.12,corner:61,brake:4.5},
  desert:{pace:49,look:.18,lane:.08,corner:61,brake:4.5},
  snow:{pace:46,look:.17,lane:.08,corner:53,brake:4.5},
  city:{pace:46,look:.19,lane:.05,corner:55,brake:5}
};
// AI uses the same input flags and physics as a human. No teleportation or speed cheats.
function driveBot(p,r,t,dt){
  if(p.finish!==null)return;
  const track=getTrack(r.trackId),a=trackAngle(track,p.x,p.z),[dx,dz]=tangent(track,a),scale=Math.hypot(dx,dz);
  const index=p.botIndex??0,technical=track.id==='city'||track.id==='snow',tune=TUNING[track.id],pace=tune.pace+(index%4)*2.5;
  const look=clamp((3.2+Math.max(0,p.speed)*tune.look)/scale,.025,.14);
  const [cx,cz]=point(track,a),sideX=dz/scale,sideZ=-dx/scale;
  const lateral=(p.x-cx)*sideX+(p.z-cz)*sideZ;
  let lane=(index%2===0?-1:1)*track.width*tune.lane;
  // Avoid red pads and favor green ones when approaching their location.
  for(const pad of getPads(track)){
    const forward=(pad.x-p.x)*dx/scale+(pad.z-p.z)*dz/scale;
    if(forward>1&&forward<20&&Math.hypot(pad.x-p.x,pad.z-p.z)<22){
      const pa=trackAngle(track,pad.x,pad.z),[px,pz]=point(track,pa),[tx,tz]=tangent(track,pa),l=((pad.x-px)*tz-(pad.z-pz)*tx)/Math.hypot(tx,tz);
      lane=(pad.type==='boost'?1:-1)*Math.sign(l)*track.width*.24;
    }
  }
  let blocked=false;
  for(const q of r.players.values()){
    if(q===p||q.finish!==null)continue;
    const x=q.x-p.x,z=q.z-p.z,forward=(x*dx+z*dz)/scale,side=x*sideX+z*sideZ;
    if(forward>0&&forward<10&&Math.abs(side)<3.3){
      lane=clamp(lateral+(side>0?-1:side<0?1:index%2?1:-1)*3.8,-track.width*.27,track.width*.27);
      if(forward<4.8&&Math.abs(side)<2)blocked=true;
    }
  }
  p.aiLane=(p.aiLane??lateral)+clamp(lane-(p.aiLane??lateral),-dt*4,dt*4);
  const [x,z]=point(track,a+look,p.aiLane),err=wrap(Math.atan2(x-p.x,z-p.z)-p.angle);
  const k=Math.max(...[0,look,look*2].map(d=>Math.abs(curvature(track,a+d))));
  let target=Math.min(pace,Math.min(Math.sqrt(tune.corner/Math.max(.001,k)),(technical?1.36:1.43)/Math.max(.001,k)));
  if(Math.abs(err)>.65)target=Math.min(target,18);
  if(blocked)target=Math.min(target,Math.max(15,p.speed-4));
  if(p.offroad)target=Math.min(target,16);
  p.input={up:p.speed<target+.1,down:p.speed>target+tune.brake,left:err>.018,right:err<-.018};
  p.lastInput=t;
}
module.exports={driveBot,BOT_NAMES};
