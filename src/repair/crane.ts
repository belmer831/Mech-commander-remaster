import { chassisScale, HW } from '../iso';
import { heading, passes } from './drill';

export type V = [number,number,number];
export const add=(a:V,b:V,s=1):V=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
export const mul=(a:V,s:number):V=>[a[0]*s,a[1]*s,a[2]*s];
export const cross=([x,y,z]:V,[a,b,c]:V):V=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const {sin,cos,PI}=Math;
const deg=PI/180;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(t:number)=>Math.min(1,Math.max(0,t));
const smooth=(t:number)=>t*t*(3-2*t);
export const scale=12.5*chassisScale('Light');
export const tileWidth=HW*Math.SQRT2/scale, radius=4.17, track=3.755;
export const up:V=[0,1,0];
export const radial=(angle:number):V=>[cos(angle),0,sin(angle)];
export function project([x,y,z]:V) {
  return {x:(x+z)*Math.SQRT1_2*scale, y:((z-x)*Math.SQRT1_2*.5-y*Math.sqrt(.75))*scale};
}
export type Sockets={R_Hip:number;Torso_Yaw:number};
function onShell(world:Float32Array,j:number,x:number,y:number,z:number):V {
  const row=(i:number)=>world[i]*x+world[i+4]*y+world[i+8]*z+world[i+12];
  const a=j*16;
  return [row(a),row(a+1),row(a+2)];
}
// K02 seam coordinates in the local frame of each plate. Follow the actual
// rendered pose (including the idle bob) rather than the simulation heading.
function seam(m:Float32Array,id:Sockets,k:number,u:number):V {
  if (k===0) return onShell(m,id.R_Hip,-.603+.182*u,-.97+.68*u,.94-.43*u+.025*sin(2*PI*u));
  if (k===1) return onShell(m,id.Torso_Yaw,-1.69,1.02+.39*u+.03*sin(2*PI*u),.85-1.14*u);
  return onShell(m,id.Torso_Yaw,1.69,1.51-.49*u,-.27+1.07*u);
}

export function pose(t:number,extension:number,offset:V,mech?:{world:Float32Array;id:Sockets}) {
  const step=(a:number,b:number)=>smooth(clamp((t-a)/(b-a)));
  const k=t<4.94?0:t<8.22?1:2;
  const [start,end]=passes[k], u=clamp((t-start)/(end-start));
  const reach=step(start-[.68,.53,.67][k],start)*(1-step(end,end+(k===0?.48:.53)))*extension;
  const heat=step(start,start+.048)*(1-step(end-.06,end))*extension;
  // Continuous rail travel: 144° at rest through 504° on return.
  const angle=heading+deg*(144+30*step(1.40,2.57)+9*step(2.65,4.35)+5*step(4.4,5.52)
    +12*step(5.55,7.1)+144*step(7.23,9.53)+22*step(9.58,11.32)+138*step(11.7,14.45));
  const out=radial(angle), inward=mul(out,-1), across=cross(inward,up);
  const foot=add(offset,out,track);
  const lift=step(1.47,2.41)*(1-step(11.9,13.56))*extension;
  const stalk=3.85+2.06*step(4.54,5.43)-.72*step(7.28,8.12)+.72*step(8.38,9.37);
  const home=.5+lift*(stalk-.5);
  const target=mech?seam(mech.world,mech.id,k,u):add(offset,radial(heading+(k===2?0:PI)),1.65);
  if (!mech) target[1]=k===0?3.25:5.94;
  const flat=add(target,foot,-1); flat[1]=0;
  const bearing=Math.atan2(dot(across,flat),dot(inward,flat));
  const az=mix(1.255*(1-lift),bearing,reach);
  const inwardAxis=add(mul(inward,cos(az)),across,sin(az));
  const pitch=mix(-9*deg*lift,deg*[-20+39*u,-12+30*u,20-38*u][k],reach);
  const tilt=mix(-.20-.5*lift,deg*[-48+52*u,8-62*u,-58+69*u][k],reach);
  // Back-solve both slides from the independent hinge and welder angles.
  const nib=.565;
  const length=mix(.68+.19*lift,(Math.hypot(...flat)-nib*cos(tilt))/cos(pitch),reach);
  const height=mix(home,target[1]-length*sin(pitch)-nib*sin(tilt),reach);
  const pivot=add(foot,up,height);
  const axis=add(mul(inwardAxis,cos(pitch)),up,sin(pitch));
  const nozzle=add(mul(inwardAxis,cos(tilt)),up,sin(tilt));
  const wrist=add(pivot,axis,length), tip=add(wrist,nozzle,nib);
  return {angle,foot,out,inwardAxis,pivot,axis,wrist,nozzle,tip,heat,height,length,target,k};
}
export type Pose = ReturnType<typeof pose>;
