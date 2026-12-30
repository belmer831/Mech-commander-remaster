import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
import progress from './training-progress.cjs';
const {TUT_LIST,nextTraining,loadStars,recordTut}=(await runnerImport('./src/tutorials.ts',{configFile:false})).module;
const order=progress.order;
assert.deepEqual(TUT_LIST.map(t=>t.id),order);
assert.deepEqual(TUT_LIST.map(t=>t.n),order.map((_,i)=>i+1));
assert.equal(TUT_LIST[2].title,'Dead Air');
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const win=id=>recordTut({id,stars:[true,true,true]});
for(const id of order){
  assert.equal(nextTraining()?.id,id);
  win(id);
}
assert.equal(nextTraining(),undefined);
store.clear();
for(const id of order)if(id!=='tutAir')win(id);
const original=loadStars();
assert.equal(nextTraining().id,'tutAir');
recordTut({id:'tutAir',stars:[false,false,false]});
assert.deepEqual(loadStars(),original);
win('tutAir');
assert.deepEqual(loadStars(),{...original,tutAir:3});
assert.equal(nextTraining(),undefined);
console.log('PASS Dead Air follows the crossing, preserves legacy stars and completes the training sequence');
