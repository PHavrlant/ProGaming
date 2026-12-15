// Keyboard and touch use the same four authoritative input flags.
export class RaceControls {
  constructor(auto=false){this.auto=auto;this.active=false;this.focused=true;this.keys=new Set();this.touches=new Map();}
  setActive(v){if(this.active!==v){this.active=v;this.clear();}}
  setFocused(v){this.focused=v;if(!v)this.clear();}
  clear(){this.keys.clear();this.touches.clear();}
  key(k,v){if(v)this.keys.add(k);else this.keys.delete(k);}
  touch(id,x,width){if(!this.active||!this.focused)return;this.auto=true;this.touches.set(id,x<width/2?'left':'right');}
  move(id,x,width){if(this.touches.has(id))this.touch(id,x,width);}
  release(id){this.touches.delete(id);}
  input(){const enabled=this.active&&this.focused;const sides=[...this.touches.values()];return {up:enabled&&(this.auto||this.keys.has('up')),down:enabled&&!this.auto&&this.keys.has('down'),left:enabled&&(this.keys.has('left')||sides.includes('left')),right:enabled&&(this.keys.has('right')||sides.includes('right'))};}
}
