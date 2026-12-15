// A single delayed timeline keeps cars and their collisions synchronized.
export class SnapshotBuffer {
  constructor(){this.clear();}
  clear(){this.samples=[];this.offsets=[];this.cursor=null;this.lastFrame=null;this.delay=.09;this.jitter=0;this.lastArrival=null;this.lastStamp=null;}
  push(state,arrival){
    const t=state.simTime;
    if(!Number.isFinite(t)||!Number.isFinite(arrival))return;
    if(this.lastStamp!==null&&t<=this.lastStamp)return;
    if(this.lastStamp!==null&&t-this.lastStamp>1)this.clear();
    if(this.lastArrival!==null){
      const variation=Math.abs((arrival-this.lastArrival)-(t-this.lastStamp));
      this.jitter+=(Math.min(.2,variation)-this.jitter)*.1;
    }
    this.lastArrival=arrival;this.lastStamp=t;
    this.offsets.push({arrival,value:arrival-t});
    while(this.offsets.length>1&&arrival-this.offsets[0].arrival>5)this.offsets.shift();
    this.samples.push({t,players:state.players});
    if(this.samples.length>90)this.samples.shift();
  }
  sample(now){
    if(!this.samples.length)return [];
    const first=this.samples[0],last=this.samples.at(-1);
    if(this.cursor===null){this.cursor=first.t;this.lastFrame=now;}
    const dt=Math.max(0,Math.min(.1,now-this.lastFrame));this.lastFrame=now;
    // About 3 packets of buffering at 30 Hz; grow gradually under network jitter.
    const targetDelay=Math.min(.18,.085+2*this.jitter);
    this.delay+=(targetDelay-this.delay)*Math.min(1,dt*2);
    const offset=Math.min(...this.offsets.map(o=>o.value));
    const desired=now-offset-this.delay;
    if(this.cursor<first.t||desired-this.cursor>.5)this.cursor=Math.max(first.t,Math.min(last.t,desired));
    else{
      const error=desired-(this.cursor+dt);
      const rate=Math.max(.65,Math.min(1.25,1+error*5));
      // Do not extrapolate through a possible collision or invent movement during a stall.
      if(desired>=first.t || this.cursor>first.t)this.cursor=Math.min(last.t,this.cursor+dt*rate);
    }
    while(this.samples.length>2&&this.samples[1].t<=this.cursor)this.samples.shift();
    const a=this.samples[0],b=this.samples[1];
    if(!b||this.cursor<=a.t)return a.players.map(p=>({...p}));
    const k=Math.max(0,Math.min(1,(this.cursor-a.t)/(b.t-a.t)));
    if(k===1)return b.players.map(p=>({...p}));
    const next=new Map(b.players.map(p=>[p.id,p]));
    return a.players.map(p=>{
      const q=next.get(p.id);if(!q)return {...p};
      const angleDelta=Math.atan2(Math.sin(q.angle-p.angle),Math.cos(q.angle-p.angle));
      return {...p,x:p.x+(q.x-p.x)*k,z:p.z+(q.z-p.z)*k,angle:p.angle+angleDelta*k,speed:p.speed+(q.speed-p.speed)*k};
    });
  }
}
