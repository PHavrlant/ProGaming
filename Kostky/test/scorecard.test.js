'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Rules=require('../public/rules.js');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const source=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../public/style.css'),'utf8');
function scorecard(mobile=false){
  const table={innerHTML:'',parentElement:{scrollTop:35,scrollLeft:17},style:{values:{},setProperty(key,value){this.values[key]=value}}};
  const players=[{id:'p1',name:'Miri',scores:{number1:2},total:2},{id:'p2',name:'Petr',scores:{},total:0}];
  const room={players,turn:'p1',phase:'game',rolls:1,dice:[4,4,4,6,6,1]};
  const context=vm.createContext({
    $:id=>{assert.equal(id,'scoreTable');return table}, Rules, smallScreen:{matches:mobile},
    showAllScores:false,selected:null,view:'game',canScore:()=>true,updateControls:()=>{},
    current:{me:players[0],room},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')
  });
  const a=source.indexOf('function renderScores(r){'),b=source.indexOf('function updateControls(){',a);
  const c=source.indexOf("$('scoreTable').onclick=e=>{"),d=source.indexOf("$('scoreConfirm').onclick",c);
  assert.ok(a>=0&&b>a&&c>=0&&d>c);
  vm.runInContext(source.slice(a,b)+source.slice(c,d),context);
  context.renderScores(room);
  return {table,room,context};
}
test('compact score table renders 19 rows, two blank 4px dividers and one title',()=>{
  const {table}=scorecard();
  assert.ok(!html.includes('class="score-head"'));
  assert.ok(!html.includes('id="scoreHint"'));
  assert.equal((table.innerHTML.match(/Bodovací karta/g)||[]).length,1);
  assert.equal((table.innerHTML.match(/class="category-row"/g)||[]).length,19);
  assert.equal((table.innerHTML.match(/class="group-gap"/g)||[]).length,2);
  assert.ok(!table.innerHTML.includes('class="group-row"'));
  assert.equal((table.innerHTML.match(/class="category-icon"/g)||[]).length,19);
  assert.ok(!table.innerHTML.includes('<th>Kategorie</th>'));
  assert.ok(table.innerHTML.includes('Petr'));
  assert.ok(table.innerHTML.includes('data-category="oneKind3"'));
  assert.ok(table.innerHTML.includes('Celkem'));
  assert.match(css,/#scoreTable \.group-gap td\{height:4px!important/);
  assert.equal(table.parentElement.scrollTop,35);
  assert.equal(table.parentElement.scrollLeft,17);
});
test('mobile toggle is in the table header and switches between own score and all players',()=>{
  const {table,context}=scorecard(true);
  assert.match(table.innerHTML,/<thead>[\s\S]+data-score-toggle[\s\S]+<\/thead>/);
  assert.ok(!table.innerHTML.includes('Petr'));
  assert.equal(table.style.values['--score-player-count'],'1');
  table.onclick({target:{closest:selector=>selector==='button[data-score-toggle]'?{}:null}});
  assert.equal(context.showAllScores,true);
  assert.equal(table.style.values['--score-player-count'],'2');
  assert.ok(table.innerHTML.includes('Petr'));
  assert.ok(table.innerHTML.includes('Jen já'));
  table.onclick({target:{closest:selector=>selector==='button[data-score-toggle]'?{}:null}});
  assert.equal(context.showAllScores,false);
  assert.equal(table.style.values['--score-player-count'],'1');
  assert.ok(!table.innerHTML.includes('Petr'));
  table.onclick({target:{closest:selector=>selector==='button[data-category]'?{dataset:{category:'oneKind3'}}:null}});
  assert.equal(context.selected,'oneKind3');
});

test('fixed colgroup and score row spacing are unchanged when score buttons appear and disappear',()=>{
  const {table,room,context}=scorecard();
  const columns=()=>table.innerHTML.match(/<colgroup>[\s\S]*?<\/colgroup>/)[0];
  const baseColumns=columns();
  assert.equal((baseColumns.match(/score-player-col/g)||[]).length,2);
  assert.equal(table.style.values['--score-player-count'],'2');
  assert.match(table.innerHTML,/data-category="oneKind3"/);
  room.rolls=0;
  context.renderScores(room);
  assert.equal(columns(),baseColumns);
  assert.ok(!table.innerHTML.includes('data-category="oneKind3"'));
  room.turn='p2';room.rolls=2;
  context.renderScores(room);
  assert.equal(columns(),baseColumns);
  assert.equal(table.style.values['--score-player-count'],'2');
  room.turn='p1';room.players[0].scores.oneKind3=12;
  context.renderScores(room);
  assert.equal(columns(),baseColumns);
  assert.ok(!table.innerHTML.includes('data-category="oneKind3"'));
  assert.ok(table.innerHTML.includes('class="filled">12'));
  assert.match(css,/#scoreTable\s*\{[^}]*table-layout:fixed/);
  assert.match(css,/#scoreTable \.category-row td\{height:22px;padding-top:1px;padding-bottom:1px\}/);
});
test('scorecard previews repeated-value pairs using the same scoring rules as server',()=>{
  const {table,room,context}=scorecard();
  room.dice=[6,6,6,6,2,2];
  context.renderScores(room);
  assert.match(table.innerHTML,/data-category="twoPairs"[^>]*>24<\/button>/);
  assert.match(table.innerHTML,/data-category="threePairs"[^>]*>28<\/button>/);
  room.dice=[6,6,6,6,1,2];
  context.renderScores(room);
  assert.match(table.innerHTML,/data-category="twoPairs"[^>]*>24<\/button>/);
  assert.match(table.innerHTML,/data-category="threePairs"[^>]*>0<\/button>/);
});
