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
  outlook:{awareness:[{t:1,enemy:8,state:'engaged'},{t:3,enemy:8,state:'searching'},{t:4,enemy:8,state:null},{t:5,enemy:8,state:'unaware'}],end:6}};
const current=()=>commandStatus(enemy,awarenessAt(world,enemy))?.text;
for (const kind of ['turret','tank','mech']) {
  for(const [state,name] of Object.entries(stateNames)) {
    const status=commandStatus({...enemy,kind},state);
    if(state==='unaware') {
      assert.equal(status,undefined,kind);
      continue;
    }
    assert.equal(status.text,name.toUpperCase());
    assert.equal(status.icon,state);
  }
}
for(const kind of ['radar','roost'])assert.equal(commandStatus({...enemy,kind},'engaged'),undefined);
for(const flag of ['jump','overloadUntil'])assert.equal(commandStatus({...enemy,[flag]:1},'engaged'),undefined);
for(const [t,label] of [[0,'SUSPICIOUS'],[1,'ENGAGED'],[3,'SEARCHING'],[4,undefined],[5,undefined],[7,undefined],[2,'ENGAGED']]){
  world.fcClock=t;
  assert.equal(current(),label);
}
world.paused=false;
assert.equal(current(),'SUSPICIOUS');
enemy.awareness.state='unaware';
assert.equal(current(),undefined);
enemy.awareness.state='suspicious';
const held={...actor,holdFire:true};
assert.equal(commandStatus(held).text,'HOLD FIRE');
assert.equal(commandStatus({...held,shutdown:1.2}).text,'DOWN 2s');
assert.equal(commandStatus({...held,shutdown:1.2,ventFrom:60}).text,'VENT 2s');
assert.equal(commandStatus(actor),undefined);

// Both teams must use the same foot anchor, including the handoff to the
// forecast. Neither nearby badges nor screen edges may move that anchor.
const pen=new Proxy({},{get:(_,key)=>(...args)=>{
  assert(args.every(Number.isFinite),String(key));
  return pen;
}});
for(const k of [.5,1,1.8]){
  const taken=[];
  const put=(status,x=205,y=150,boxes=taken)=>{
    const label={setText(text){this.width=text.length*7;return this},setPosition(x,y){this.x=x;this.y=y;return this},
      setScale(v){assert.equal(v,k);return this},setVisible(v){assert(v);return this}};
    drawStatus(pen,label,status,x,y,k,boxes);
    const box=boxes.at(-1);
    assert(Math.abs(box.x+box.w/2-x)<1e-6);
    assert.equal(label.x,x+7*k);
    assert.equal(label.y,y);
    assert.equal(label.y,box.y+13*k);
    return label;
  };
  for(const s of [commandStatus(held),commandStatus({...held,shutdown:2,ventFrom:4}),interceptionStatus(),interceptionStatus(.5),
    ...Object.keys(stateNames).filter(a=>a!=='unaware').map(a=>commandStatus(enemy,a))]) {
    const label=put(s,205,150,[]);
    assert.equal(label.y,150);
    assert.equal(label.x,205+7*k);
    put(s);
  }
  put(commandStatus(enemy,'alert'),6);
  put(commandStatus(enemy,'engaged'),404);
  // Three held units cross at the same point in both draw orders.
  for(const dx of [-40,-10,0,10,40]) {
    const trio=[];
    for(const x of [205+dx,205,205-dx]) put(commandStatus(held),x,150,trio);
    assert.equal(trio.length,3);
    assert.deepEqual(trio.map(b=>b.y),Array(3).fill(150-13*k));
  }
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
for(const [t,state] of [[1,'Engaged'],[3,'Searching'],[4,'Out of sight'],[5,''],[0,'Suspicious']]){
  world.fcClock=t;
  assert(cards.draw(world,1,1,1).has(enemy));
  assert.equal(attrs['aria-label'],'Raider 88%'+(state?' · '+state:''));
  assert.equal(elements.small.textContent,state==='Out of sight'?state:'');
}
const free=card.style.transform;
const [left,top]=free.match(/-?\d+/g).map(Number);
assert(cards.draw(world,1,1,1,[{x:left+pos.x-190,y:top+pos.y-330,w:116,h:54}]).has(enemy));
assert.notEqual(card.style.transform,free,'the card must avoid the space occupied by a status');
// Passive targets have no AI history. Keep their weapon card without a badge or loss message.
world.sim.map.passive=true;
delete enemy.awareness;
assert(cards.draw(world,1,1,1).has(enemy));
assert.equal(current(),undefined);
assert.equal(attrs['aria-label'],'Raider 88%');
assert.equal(elements.small.textContent,'');
world.seen=()=>false;
assert.equal(cards.draw(world,1,1,1).size,0);
console.log('PASS quiet default, four visible states, three enemy classes, Plan/Execute clocks, contact loss, fixed anchors, crossing formations and target cards');
