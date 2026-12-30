// node tests/unit-status.mjs
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport('./src/'+name+'.ts',{configFile:false})).module;
const {commandStatus,drawStatus,interceptionStatus}=await load('commandStatus');
const {awarenessAt}=await load('intentOverlay');
const {stateNames}=await load('enemyAwareness');
const {TargetCards}=await load('targetCards');
const {toScreen}=await load('iso');
const enemy={id:8,team:'enemy',name:'Raider',kind:'mech',alive:true,active:true,x:9,y:8,px:9,py:8,
  hp:140,maxHp:160,weapons:[],awareness:{state:'suspicious'}};
const actor={id:1,team:'player',alive:true,order:'attack',target:enemy};
const world={paused:true,fcHold:true,fcSpan:6,fcClock:0,
  outlook:{awareness:[{t:1,enemy:8,state:'engaged'},{t:3,enemy:8,state:'searching'},{t:4,enemy:8,state:null}],end:6}};
const current=()=>commandStatus(enemy,awarenessAt(world,enemy))?.text;
for (const kind of ['turret','tank','mech']) {
  for(const [state,name] of Object.entries(stateNames)) {
    const status=commandStatus({...enemy,kind},state);
    assert.equal(status.text,name.toUpperCase());
    assert.equal(status.icon,state);
  }
}
for(const kind of ['radar','roost'])assert.equal(commandStatus({...enemy,kind},'unaware'),undefined);
for(const flag of ['jump','overloadUntil'])assert.equal(commandStatus({...enemy,[flag]:1},'engaged'),undefined);
for(const [t,label] of [[0,'SUSPICIOUS'],[1,'ENGAGED'],[3,'SEARCHING'],[4,undefined],[7,undefined],[2,'ENGAGED']]){
  world.fcClock=t;
  assert.equal(current(),label);
}
world.paused=false;
assert.equal(current(),'SUSPICIOUS');
const held={...actor,holdFire:true};
assert.equal(commandStatus(held).text,'HOLD FIRE');
assert.equal(commandStatus({...held,shutdown:1.2}).text,'DOWN 2s');
assert.equal(commandStatus({...held,shutdown:1.2,ventFrom:60}).text,'VENT 2s');
assert.equal(commandStatus(actor),undefined);

// Both teams must use the same foot anchor, including the handoff to the
// forecast. Every tag remains separate when multiple units reach a corner.
const pen=new Proxy({},{get:(_,key)=>(...args)=>{
  assert(args.every(Number.isFinite),String(key));
  return pen;
}});
for(const k of [.5,1,1.8]){
  const taken=[];
  const put=(status,x=205,y=150,boxes=taken)=>{
    const label={setText(text){this.width=text.length*7;return this},setPosition(x,y){this.x=x;this.y=y;return this},
      setScale(v){assert.equal(v,k);return this},setVisible(v){assert(v);return this}};
    drawStatus(pen,label,status,x,y,k,boxes,4,406);
    const box=boxes.at(-1);
    assert(box.x>=4 && box.x+box.w<=406);
    assert.equal(label.y,box.y+13*k);
    return label;
  };
  for(const s of [commandStatus(held),commandStatus({...held,shutdown:2,ventFrom:4}),interceptionStatus(),interceptionStatus(.5),
    ...Object.keys(stateNames).map(a=>commandStatus(enemy,a))]) {
    const label=put(s,205,150,[]);
    assert.equal(label.y,150);
    assert.equal(label.x,205+7*k);
    put(s);
  }
  put(commandStatus(enemy,'alert'),6);
  put(commandStatus(enemy,'engaged'),404);
  for(const [i,b] of taken.entries()) for(const c of taken.slice(0,i))
    assert(b.x>=c.x+c.w || b.x+b.w<=c.x || b.y>=c.y+c.h || b.y+b.h<=c.y);
}

// Targeting keeps the weapon panel and accessible state. Filter out the
// visible duplicate while the badge exists, and preserve the lost-contact row.
const elements={},attrs={},card={dataset:{},style:{setProperty(){}},classList:{toggle(){}},
  setAttribute(k,v){attrs[k]=v},querySelector(k){return elements[k]??={style:{},replaceChildren(){}}},remove(){}};
globalThis.document={createElement:()=>card,body:{appendChild(){}}};
const pos=toScreen(enemy.x,enemy.y);
Object.assign(world,{paused:true,seen:()=>true,sim:{player:[actor],units:[enemy],map:{}},
  cameras:{main:{width:390,zoom:1,worldView:{x:pos.x-190,y:pos.y-330}}},ui:{stackTop:650}});
const cards=new TargetCards();
for(const [t,state] of [[1,'Engaged'],[3,'Searching'],[4,'Out of sight'],[0,'Suspicious']]){
  world.fcClock=t;
  assert(cards.draw(world,1,1,1).has(enemy));
  assert(attrs['aria-label'].includes(state));
  assert.equal(elements.small.textContent,state==='Out of sight'?state:'');
}
const free=card.style.transform;
const [left,top]=free.match(/-?\d+/g).map(Number);
assert(cards.draw(world,1,1,1,[{x:left+pos.x-190,y:top+pos.y-330,w:116,h:54}]).has(enemy));
assert.notEqual(card.style.transform,free,'the card must avoid the space occupied by a status');
// Passive range targets have no AI history. They still use the default state.
world.sim.map.passive=true;
delete enemy.awareness;
assert(cards.draw(world,1,1,1).has(enemy));
assert(attrs['aria-label'].includes('Unaware'));
assert.equal(elements.small.textContent,'');
world.seen=()=>false;
assert.equal(cards.draw(world,1,1,1).size,0);
console.log('PASS five states, three enemy classes, Plan/Execute clocks, contact loss, shared placement, collisions and target cards');
