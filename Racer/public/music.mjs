// Separate music bus: muting effects does not mute the soundtrack.
export class RaceMusic {
  constructor(){this.enabled=true;this.active=false;this.ctx=null;this.gain=null;this.buffer=null;this.source=null;this.loading=null;this.failed=false;}
  attach(ctx,output){this.ctx=ctx;this.gain=ctx.createGain();this.gain.gain.value=.29;this.gain.connect(output);if(this.enabled)void this.load();this.sync();}
  setEnabled(v){if(!!v!==this.enabled)this.failed=false;this.enabled=!!v;this.sync();}
  setActive(v){if(!!v!==this.active)this.failed=false;this.active=!!v;this.sync();}
  async load(){
    if(this.loading||this.buffer||this.failed||!this.ctx)return;
    this.loading=(async()=>{try{const response=await fetch('/assets/race-theme.wav');if(!response.ok)throw Error('Music unavailable');this.buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());}catch{this.failed=true;/* Audio loading must not interrupt gameplay. */}finally{this.loading=null;}if(this.buffer)this.sync();})();
    await this.loading;
  }
  sync(){
    const play=this.enabled&&this.active&&this.ctx?.state==='running';
    if(!play){if(this.source){const source=this.source;this.source=null;try{source.stop();source.disconnect();}catch{}}return;}
    if(!this.buffer){void this.load();return;}
    if(this.source)return;
    const source=this.ctx.createBufferSource();source.buffer=this.buffer;source.loop=true;source.connect(this.gain);source.start();this.source=source;
  }
}
