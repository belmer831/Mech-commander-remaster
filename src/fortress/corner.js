// Gate 07 corner kit. Origin is the back vertex of tile (0,0), as in toScreen.
// xDir and yDir are the signs of the two runs leaving the tile.
// Supplied context sets the translation and pixel density; draw once when baking art.
import { crown } from './a2.js';

const Z = 32 * Math.sqrt(1.5);
const point = ([x,y,z]) => [32*(x-y),16*(x+y)-Z*z];
const project = (ctx, pts) => {
  ctx.beginPath();
  for (const p of pts) ctx.lineTo(...point(p));
};
function plate(ctx, paint, pts, bleed = .12) {
  project(ctx, pts);
  ctx.closePath();
  ctx.fillStyle = paint;
  ctx.fill();
  if (bleed) {
    ctx.lineWidth = bleed;
    ctx.strokeStyle = paint;
    ctx.stroke();
  }
}
function line(ctx, paint, w, pts) {
  project(ctx, pts);
  ctx.lineWidth = w;
  ctx.strokeStyle = paint;
  ctx.stroke();
}
function check(x,y){
  if (![1,-1].includes(x) || ![1,-1].includes(y)) throw new RangeError('Expected two axis signs (1 or -1)');
}

// Return the eight vertices of a horizontal section. The only large cut
// belongs to the exposed outside edge. The other edges mate to square bays.
function section(xDir,yDir,h,outer,cut) {
  const W = 0, E = xDir===-1 ? outer : 1;
  const N = 0, S = yDir===-1 ? outer : 1;
  const a = xDir===1 && yDir===1 ? cut : 0;
  const b = xDir===-1 && yDir===1 ? cut : 0;
  const d = xDir===-1 && yDir===-1 ? cut : 0;
  const e = xDir===1 && yDir===-1 ? cut : 0;
  return [[W+a,N,h],[E-b,N,h],[E,N+b,h],[E,S-d,h],
          [E-d,S,h],[W+e,S,h],[W,S-e,h],[W,N+a,h]];
}
function slope(ctx, lower, upper, colors) {
  // Visible normals +x, +x+y and +y. Side-facing bevels project edge on.
  // Sloping faces on the silhouette can project to narrow triangles.
  for (const j of [1,5,2,3,4]) {
    if(lower[j][0]===lower[j+1][0] && lower[j][1]===lower[j+1][1] &&
       upper[j][0]===upper[j+1][0] && upper[j][1]===upper[j+1][1])continue;
    plate(ctx,colors[Math.min(2,Math.max(0,j-2))],[lower[j],lower[j+1],upper[j+1],upper[j]]);
  }
}
function inset(ctx, a,b,start,end,lo,hi,paint){
  const p=(t,z)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z];
  plate(ctx,paint,[p(start,lo),p(end,lo),p(end,hi),p(start,hi)],0);
}
export function paintCorner(ctx,xDir=-1,yDir=-1) {
  check(xDir,yDir);
  ctx.save();
  ctx.lineJoin='round';
  const ring=(...s)=>section(xDir,yDir,...s);
  const cut=.30;
  // Put a continuous liner under the two outward-facing panels. The
  // sub-pixel lap at the seams prevents bright ground showing through
  // independent antialiased edges, including when baking at 3x density.
  if(xDir<0 && yDir<0){
    for(const side of [-1,1]){
      const p=(x,y,h)=>side<0?[x,y,h]:[y,x,h];
      plate(ctx,'#4a344a',[p(-.026,.805,.2),p(.72,.805,.2),
        p(.72,.805,2.83),p(-.026,.805,2.83)],0);
    }
  }
  let last=ring(0,1,cut);
  function course(z,d,c,right,center,left){
    const next=ring(z,d,c);
    slope(ctx,last,next,[right,center,left]);
    last=next;
  }
  // The boot, rail and shoulder levels line up with the existing rib.
  course(.19,1,cut,'#38273e','#2a1c34','#221833');
  course(.22,1,cut,'#916758','#735163','#604054');
  course(.47,1,cut,'#d5a58f','#c69381','#ae8583');
  course(.648,.907,cut,'#ffdec0','#f6ccab','#ecc2a6');
  const foot=last;
  course(2.705,.907,cut,'#ebbaa3','#d1a08e','#bd9994');
  for(let j=2;j<=4;j++){
    const a=foot[j],b=foot[j+1];
    if(a[0]===b[0] && a[1]===b[1])continue;
    // Recessed expansion joint beside each wall panel.
    if (j!==3) {
      const band=(l,r,p)=>inset(ctx,a,b,j===2?l:1-r,j===2?r:1-l,.648,2.705,p);
      band(0,.135,j===2?'#956e6a':'#745468');
      band(.032,.085,'#483247');
      band(.136,.165,'#ffe0c1');
    } else {
      inset(ctx,a,b,.105,.895,.78,2.61,'#f6c6a8');
      inset(ctx,a,b,.105,.895,.807,2.61,'#895f61');
      inset(ctx,a,b,.16,.84,.836,2.57,'#ac7e78');
      for(const z of [.925,2.41]) inset(ctx,a,b,.34,.66,z,z+.052,'#5f4252');
    }
    line(ctx,'#ffdbb7',.54,[a,b]);
    line(ctx,'#ffdab6',.46,[a,last[j]]);
  }
  // The inner tip of the support closes under the mitred fascia.
  const [depth,height]=crown[0];
  const seat=ring(height,depth,cut);
  if(xDir>0 && yDir>0)seat[3]=seat[4]=[depth,depth,height];
  slope(ctx,last,seat,['#be9185','#a57872','#94707a']);
  paintRail(ctx,xDir,yDir);
  // A single folded rib bisects the joint. Its footprint stays inside
  // the same tile when a wall is turned through any quarter rotation.
  const cross=(t,r,h)=>{
    const a=xDir>0?1-t:t, b=yDir>0?1-t:t;
    return [[a+xDir*r,b-yDir*r,h],[a-xDir*r,b+yDir*r,h]];
  };
  const strap=(w,h,base,tip)=>{
    const A=cross(.176,w,h), B=cross(.685,w,h), C=cross(.82,w,2.975),D=cross(.82,w,base);
    const top=tip?'#ff9d38':'#ffe0c1';
    if(!tip){
      const A1=cross(.176,w,3.09),B1=cross(.685,w,3.09);
      if(xDir!==yDir){
        const k=xDir===1?0:1;
        plate(ctx,k?'#a97676':'#77586a',[A1[k],B1[k],C[k],B[k],A[k]]);
      }
      if(xDir===1 && yDir===1)plate(ctx,'#e4b096',[A1[0],A1[1],A[1],A[0]]);
    }
    plate(ctx,top,[...A,B[1],B[0]]);
    if(xDir<0 || yDir<0){
      plate(ctx,tip?'#f47822':'#ffdab8',[...B,C[1],C[0]]);
      if(xDir===yDir)plate(ctx,tip?'#b34814':'#d09e89',[...C,D[1],D[0]]);
    }
  };
  strap(.15,3.19,2.81,false);
  strap(.066,3.197,2.87,true);
  ctx.restore();
}

// Sweep each strip of the straight A2 rail around the bend at its real
// elevation. The short lap at each port is along the rail, never across
// it, so independent antialiasing cannot expose the background.
function paintRail(ctx, xDir, yDir) {
  const edge=(sign)=>sign<0?-.03:1.03;
  const sections=crown.map(([depth,z])=>{
    const cut=xDir===yDir ? (xDir<0 ? Math.min(.30,Math.max(0,depth-.61)) :
      Math.min(.19,Math.max(0,.22-depth))) : 0;
    return [[edge(xDir),depth,z],[depth+xDir*cut,depth,z],
      [depth,depth+yDir*cut,z],[depth,edge(yDir),z]];
  });
  // Back the top with a solid skin before laying down the recessed track.
  const rim=sections[1], back=sections[sections.length-1];
  plate(ctx,'#ffdabd',[...rim,...back.slice().reverse()],0);
  for(let j=1;j<sections.length;j++){
    const section=sections[j],prev=sections[j-1];
    const [,,ink,sun]=crown[j];
    for(let i=0;i<3;i++){
      const color=i===2 && sun ? sun : ink;
      plate(ctx,color,[prev[i],prev[i+1],section[i+1],section[i]],.19);
    }
  }
  line(ctx,'#ffe5b8',.51,rim);
}
