// Local units = 1 world pixel in the plane of the ground. Orthographic camera
// at 30 degrees. The base's run is equal to its rise (45 degree revetment).
import {doorPose,hoverLift,ROOST} from './roost';
type C=CanvasRenderingContext2D;
type P=[number,number];
const tau=Math.PI*2,ink='#302222',cream='#ffebbf',cinnabar='#cc3925';
const ellipse=(c:C,x:number,y:number,r:number,h:number,fill:string|CanvasGradient,edge?:string,width=1)=>{
  c.beginPath();c.ellipse(x,y,r,h,0,0,tau);paint(c,fill,edge,width);
};
function paint(c:C,fill:string|CanvasGradient,edge?:string,width=1){
  c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
function panel(c:C,p:P[],fill:string|CanvasGradient,edge?:string,width=1){
  c.beginPath();for(const [x,y] of p)c.lineTo(x,y);c.closePath();paint(c,fill,edge,width);
}
function grad(c:C,x:number,y:number,dx:number,dy:number,...colors:string[]){
  const g=c.createLinearGradient(x,y,dx,dy);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
}
function slab(c:C,x:number,y:number,w:number,h:number,col:string){
  c.fillStyle=col;c.fillRect(x,y,w,h);
}
function both(c:C,draw:(side:number)=>void){
  for(const side of [-1,1]){
    c.save();c.scale(side,1);draw(side);c.restore();
  }
}

export function hummingbird(c:C,t:number,yaw:number,bank=0){
  c.save();c.scale(1,.5);c.rotate(yaw-Math.PI/4);
  c.transform(Math.cos(bank),Math.sin(bank)*.26,0,1,0,0);
  both(c,()=>{
    panel(c,[[3,22],[32,-5],[31,-11],[11,-18],[4,-13]],'#75261e',ink,1.6);
    panel(c,[[3,25],[32,-3],[31,-9],[10,-16],[4,-10]],grad(c,0,24,18,-13,'#ff9162','#ef452c','#ad2018'),ink,.9);
    panel(c,[[5,20],[31,-4],[31,-2],[5,23]],'#ff9e60');
    for(const k of [0,3])panel(c,[[7+k,8],[9+k,8],[12+k,2],[10+k,2]],cream);
    ellipse(c,17,-3,10,10,'#ff7952','#772417');
    ellipse(c,17,-3,9,9,'#171719','#623931');
    c.save();c.translate(17,-3);c.rotate(t*17);
    for(let j=0;j<7;j++){
      panel(c,[[0,0],[4,-7],[1,-8],[-1,-1]],'#685b50');
      c.rotate(tau/7);
    }
    ellipse(c,0,0,2.7,2.7,'#c19263',ink);c.restore();
    panel(c,[[6,-7],[9,-26],[13,-27],[12,-10]],cinnabar,ink,1.25);
    panel(c,[[9,-26],[11,-26],[8,-11],[6,-10]],'#ffb674');
    slab(c,1.2,24,1.6,9,'#241b1b');slab(c,1.5,28,.6,4,'#ded5b1');
  });
  panel(c,[[-3,28],[-6,4],[-5,-19],[0,-24],[5,-19],[6,4],[3,28]],
    grad(c,-6,0,6,0,'#a06b49','#ffdda2','#fff3cd','#c18b57'),ink,1.4);
  slab(c,-3.2,22,6.4,5,'#30231e');slab(c,-2.3,23,4.6,1.5,'#ffb633');
  slab(c,-5,-13,10,.85,'#9b7150');slab(c,-5,6,10,.8,'#9b7150');
  c.restore();
}
function structure(c:C){
  // The interior is clipped to the projected mouth, so hoops disappear behind the near lip.
  ellipse(c,0,0,54,27,grad(c,-50,0,50,0,'#2c2a2b','#555855','#263137','#4d5150','#29272a'));
  for(const y of [5,17,27]){
    ellipse(c,0,y,53,26,'transparent','#151d1f',4);
    ellipse(c,0,y-.8,53,26,'transparent','#8a7360',1.25);
  }
  both(c,()=>{
    for(const x of [17,39]){
      const y=-Math.sqrt(54*54-x*x)/2;
      slab(c,x-2,y+4,4,29,'#1f1d1e');slab(c,x-1,y+4,1.5,29,'#b48d61');
      for(const b of [14,23])slab(c,x-3,y+b,6,3.2,'#bc864d');
    }
    slab(c,20,-20,8,1.6,cream);
    slab(c,49,-8,6,14,'#151719');
  });
  ellipse(c,0,28,50,24,'#817161','#28292a',2);
  c.save();c.clip();
  for(let x=-49;x<50;x+=2.5)slab(c,x,3,1,40,'#413a34');
  for(let y=5;y<43;y+=2.5)slab(c,-50,y,100,1,'#4e4640');
  ellipse(c,0,28,25,12,'#695f53','#ae956f',1.6);
  for(const x of [-30,28])slab(c,x,9,3,24,'#bb966c');
  c.restore();
}
function lid(c:C,drop:number,slide:number){
  c.save();c.translate(0,drop*5);c.scale(1,.5);
  both(c,side=>{
    c.translate(55*slide+.34,0);
    c.beginPath();c.arc(0,0,54,-Math.PI/2,Math.PI/2);c.closePath();
    paint(c,grad(c,0,-45,22,54,'#941c15','#c8281e','#df4328','#b7271b'),'#571810',1.5);
    c.beginPath();c.arc(0,0,50,-Math.PI/2,Math.PI/2);c.strokeStyle='#95281d';c.lineWidth=1;c.stroke();
    panel(c,[[5,11],[13,-6],[43,-20],[36,-3]],'#281f1f','#8c271d',2);
    panel(c,[[5,11],[36,-3],[43,-20],[37,-1]],'#ff8460');
    for(let i=0;i<4;i++){
      const x=14+i*5.3,y=-5-2.45*i;
      panel(c,[[x,y],[x+2.6,y-1],[x+6,y+7],[x+3.5,y+8]],'#ad9d85');
    }
    panel(c,[[.65,13],[20,6],[.65,21]],cream);
    slab(c,.25,-49,.6,98,'#fa8c5b');
    if(side===1){c.font='italic bold 10px Arial';c.fillStyle=cream;c.fillText('03',25,15)}
  });
  c.restore();
  if(drop)ellipse(c,0,2,53,27,'transparent','#48160e55',6*drop);
}

const rise=16;
const sample=(i:number,foot:boolean):P=>{
  const a=i*tau/80, shoulder=Math.pow(Math.max(0,Math.cos(a-.22)),6);
  const z=rise+shoulder*3, r=64+shoulder*10+(foot?z:0);
  return [Math.cos(a)*r,Math.sin(a)*r*.5+(foot?0:-z*Math.sqrt(.75))];
};
export function paintRoost(c:C,t:number,age:number,alive:boolean){
  const {drop,slide,lift}=doorPose(age);
  c.lineJoin='round';
  ellipse(c,6,4,86,42,'#3d23184c');
  const ring=Array.from({length:81},(_,i)=>sample(i,false));
  // Sample the two radii in ground space before projecting to the 2:1 diamond.
  const foot=Array.from({length:80},(_,i)=>sample(i,true));
  panel(c,foot,grad(c,-78,-8,84,1,'#dcb792','#cda075','#b58960','#845734','#60412a'),'#815030',1.3);
  // A narrow footing, two construction seams and a louver recessed in the right shoulder.
  function wall(i:number,v:number):P{
    const [x,y]=sample(i,false),[u,w]=sample(i,true);
    return [x+(u-x)*v,y+(w-y)*v];
  }
  for(let i=0;i<40;i++)panel(c,[wall(i,.91),wall(i+1,.91),foot[i+1],foot[i]],'#45260e36');
  for(const i of [14,32]){
    panel(c,[ring[i],foot[i],wall(i+.24,1),wall(i+.08,0)],'#59372087');
    panel(c,[ring[i],foot[i],wall(i-.18,1)],'#ffe8be76');
  }
  const grille=(a:number,b:number,h:number,k:number,fill:string,edge?:string)=>
    panel(c,[wall(a,h),wall(b,h),wall(b,k),wall(a,k)],fill,edge,.75);
  grille(.75,7.3,.1,.91,'#533421','#cc9462');
  grille(1.25,6.9,.16,.85,'#241d1a','#342118');
  for(const v of [.32,.55,.77])grille(1.35,6.78,v,v+.065,'#86674c');
  panel(c,ring,grad(c,-58,-33,47,17,'#f9dbac','#debc90','#f3d2a1','#be9570'),'#ffe3b8',1.15);
  // Flush maintenance hatch on the sloped vent shoulder.
  panel(c,[[55,-17],[68,-15],[69,-7],[54,-9]],'#ab3626','#682819',1);
  slab(c,58,-13,6,2.4,ink);slab(c,59,-11.8,4,1,'#e0bd87');
  for(const [x,y] of [[56,-16],[67,-14],[55,-10],[68,-8]])ellipse(c,x,y,.65,.46,ink);
  c.save();c.translate(0,-14);
  ellipse(c,0,0,55,27.5,'#211c1d','#7e5034',2.3);c.clip();
  structure(c);
  const craftY=11-lift*(hoverLift-3);
  const rising=alive && age>=0 && age<ROOST.clear;
  const drawCraft=()=>{c.save();c.translate(0,craftY);hummingbird(c,t,Math.PI/4);c.restore()};
  if(rising && craftY>=0){ellipse(c,0,19,22,8,'#1c161771');drawCraft()}
  if(alive&&slide<1)lid(c,drop,slide);
  if(!alive){
    ellipse(c,0,0,55,28,'#221d1dc9');
    for(let i=0;i<12;i++){
      const x=Math.sin(i*5)*37,y=Math.cos(i*5)*18;
      panel(c,[[x-12,y-5],[x,y+5],[x+9,y-2]],i%2?'#61332b':'#473b36',ink);
    }
  }
  c.restore();
  if(rising&&craftY<0){c.save();c.translate(0,-14);drawCraft();c.restore()}
  if(alive&&age>.45&&age<4.6){
    const puff=Math.sin((age-.45)/4.15*Math.PI);
    for(let i=0;i<26;i++){
      const a=i*2.4+age*.8,r=73+Math.sin(i*3.7+age*4)*8+18*puff;
      c.globalAlpha=puff*(.11+.075*Math.sin(i*1.41));
      ellipse(c,Math.cos(a)*r,Math.sin(a)*r*.5-3,13,6,'#ffdaa1');
    }
    c.globalAlpha=1;
  }
}
