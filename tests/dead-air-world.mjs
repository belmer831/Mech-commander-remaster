import {runnerImport} from 'vite';
globalThis.window={innerWidth:390,innerHeight:844,devicePixelRatio:2};
globalThis.document={hidden:false,createElement(){return {addEventListener(){},getContext(){return null}}}};
globalThis.location={search:''};
export const {module:game}=await runnerImport('./src/world.ts',{configFile:false,plugins:[{
  name:'headless-dead-air',enforce:'pre',
  resolveId(id){
    if(id==='./debrief')return '\0debrief';
    if(id==='virtual:scene'||id.endsWith('.css')||id==='./sound')return '\0mock';
  },
  load(id){
    if(id==='\0debrief')return 'export function showDebrief(){throw Error("Unexpected campaign report")}';
    if(id==='\0mock')return 'export default {Scene:class{},Renderer:{WebGL:{Pipelines:{SinglePipeline:class{}}}},Textures:{FilterMode:{LINEAR:1}},Math:{Clamp:(n,lo,hi)=>Math.max(lo,Math.min(n,hi))}}; export const sfx={play(){}}';
  },
  transform(code,id){
    code=code.replaceAll("'phaser'","'virtual:scene'");
    if(id.endsWith('/src/hunterRenderer.ts'))code+='\nexport {models};';
    if(id.endsWith('/src/world.ts'))code+='\nexport {UI} from "./ui"; export {campaign, unlockMechs, saveCampaign} from "./campaign";';
    if(id.endsWith('/src/world.ts'))code+='\nexport {sfx,Hunter}; export {models} from "./hunterRenderer"; export {chargeParticles} from "./pc14Charge";';
    if(id.endsWith('/src/world.ts'))code+='\nexport {AirMission, CombatReactor, RUPTURE, profileFor, TUTS, toScreen, squadView}; export {Portrait} from "./portrait"; export {lockAt} from "./intentOverlay";';
    return code;
  }
}]});
