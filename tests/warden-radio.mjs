// Deterministic mixer test. The mission tests separately drive the real rescue.
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const {WardenRadio}=(await runnerImport('./src/wardenRadio.ts',{configFile:false})).module;
const requests=[],starts=[],levels=[],nodes=[];
globalThis.document={hidden:false};
globalThis.fetch=async(url,{signal})=>{
  const name=new URL(url).pathname.split('/').at(-1);
  return {ok:true,arrayBuffer:()=>new Promise(resolve=>requests.push({name,resolve,signal}))};
};
const context={
  state:'suspended',
  decodeAudioData:async name=>name,
  createBufferSource(){
    const node={
      connect(){},disconnect(){},stop(){this.stopped=true;},
      start(){starts.push(this.buffer);},
    };
    nodes.push(node);
    return node;
  }
};
const radio=new WardenRadio({context},on=>levels.push(on));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
assert.equal(requests.length,0);
radio.call('bridge');
await tick();
assert.equal(requests.length,2);
for(const req of requests.toReversed())req.resolve(req.name);
await tick();
assert.deepEqual(starts,[],'cold mobile launch waits for audio unlock');
context.state='running';
radio.online();radio.online();
assert.deepEqual(starts,['warden-bridge.mp3']);
nodes[0].onended();
radio.call('ruins');
radio.online();
assert.deepEqual(starts,['warden-bridge.mp3','warden-ruins.mp3']);
assert.deepEqual(levels,[true,false,true]);
radio.stop();
assert(nodes[1].stopped);
radio.call('bridge');
nodes[1].onended();
assert.equal(levels.at(-1),true,'previous audio must not raise the mix under the next call');
nodes[2].onended();
assert.equal(levels.at(-1),false);
assert.equal(starts.at(-1),'warden-bridge.mp3');
assert.equal(requests.length,2,'reuse decoded audio');
const cold=new WardenRadio({context},on=>levels.push(on));
cold.call('bridge');
await tick();
cold.stop();
for(const req of requests.slice(2)){assert(req.signal.aborted);req.resolve(req.name);}
await tick();
cold.online();
assert.equal(starts.length,3,'exiting during decode must not leak dialogue into the bay');
context.state='suspended';
radio.call('bridge');
radio.stop();
context.state='running';
radio.online();
assert.equal(starts.length,3,'muting must clear pending speech');
console.log('PASS  Warden radio unlock, one-shot playback, mix recovery, cancellation and reuse');
