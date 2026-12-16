(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory();
  else root.Rules=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function counts(d){return Array.from({length:6},(_,i)=>d.filter(n=>n===i+1).length)}
  function sum(d){return d.reduce((a,b)=>a+b,0)}
  function run(d,n){let s=new Set(d);for(let i=1;i<=7-n;i++){if(Array.from({length:n},(_,j)=>i+j).every(v=>s.has(v)))return true}return false}
  // Each group uses a different die value. Spare dice do not score.
  // Search all legal assignments so a roll with several possible groups
  // always receives the highest valid sum.
  function combination(d,groups){
    const freq=counts(d);
    function best(i,used){
      if(i===groups.length)return 0;
      const size=groups[i];let max=-Infinity;
      for(let face=1;face<=6;face++){
        if((used&(1<<(face-1)))||freq[face-1]<size)continue;
        max=Math.max(max,size*face+best(i+1,used|(1<<(face-1))));
      }
      return max;
    }
    return Math.max(0,best(0,0));
  }
  // Each pair consumes two distinct dice, but two (or three) pairs
  // may have the same face value. Take the highest scoring pairs first.
  function pairScore(d,needed){
    const freq=counts(d);let remaining=needed,score=0;
    for(let face=6;face>=1&&remaining>0;face--){
      const take=Math.min(remaining,Math.floor(freq[face-1]/2));
      score+=take*2*face;
      remaining-=take;
    }
    return remaining===0?score:0;
  }
  const categories=[
    ...['Jedničky','Dvojky','Trojky','Čtyřky','Pětky','Šestky'].map((name,i)=>({id:'number'+(i+1),name,desc:'Součet kostek s hodnotou '+(i+1),group:'Hodnoty',icon:String(i+1),score:d=>counts(d)[i]*(i+1)})),
    ...[2,3,4,5].map(n=>({id:'oneKind'+n,name:'1×'+n,desc:'Nejméně '+n+' stejných kostek • součet '+n+' použitých kostek',group:'Stejné kostky',icon:String(n),score:d=>combination(d,[n])})),
    {id:'oneKind6',name:'1×6',desc:'Všech šest kostek má stejnou hodnotu • 45 bodů',group:'Stejné kostky',icon:'6',score:d=>combination(d,[6])>0?45:0},
    {id:'twoPairs',name:'2×2',desc:'Dvě dvojice, mohou mít stejnou hodnotu • součet 4 použitých kostek',group:'Kombinace',icon:'II',score:d=>pairScore(d,2)},
    {id:'doubleTriple',name:'2×3',desc:'Dvě různé trojice • součet 6 kostek',group:'Kombinace',icon:'III',score:d=>combination(d,[3,3])},
    {id:'threePairs',name:'3×2',desc:'Tři dvojice, mohou mít stejnou hodnotu • součet 6 kostek',group:'Kombinace',icon:'III',score:d=>pairScore(d,3)},
    {id:'threeTwo',name:'3+2',desc:'Trojice a dvojice různých hodnot • součet 5 použitých kostek',group:'Kombinace',icon:'+',score:d=>combination(d,[3,2])},
    {id:'fourTwo',name:'4+2',desc:'Čtveřice a dvojice různých hodnot • součet 6 kostek',group:'Kombinace',icon:'+',score:d=>combination(d,[4,2])},
    {id:'short',name:'Malá postupka',desc:'Pět po sobě jdoucích hodnot (1–5 nebo 2–6) • 15 bodů',group:'Kombinace',icon:'↗',score:d=>run(d,5)?15:0},
    {id:'long',name:'Velká postupka',desc:'Všech šest hodnot 1–6 • 25 bodů',group:'Kombinace',icon:'⇗',score:d=>run(d,6)?25:0},
    {id:'chance',name:'Šance',desc:'Volný součet všech šesti kostek',group:'Kombinace',icon:'+',score:sum},
  ];
  function tally(scores={}){
    // No bonuses: only the scores recorded in the individual categories.
    return {total:categories.reduce((n,c)=>n+(scores[c.id]??0),0)};
  }
  return {categories,tally,score:(id,d)=>categories.find(c=>c.id===id)?.score(d)??0};
});
