// Heavy tank recognition marks. Split the actual paint faces for the runtime, Blender and GLB.
const {add,sub,mul,rotY,tau,sin,cos}=require('./mesh.cjs');
const splittable=(points,f,side)=>{
 const out=[];
 for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length],va=f(a)*side,vb=f(b)*side;
   if(va>=0)out.push(a);
   if(va*vb<0)out.push(add(a,mul(sub(b,a),va/(va-vb))))
 }
 return out;
};
// Apply a sequence of paints to convex deck panels, in model space.
function slice(M,pts,f,breaks,colors){
 let rest=pts;
 for(let i=0;i<=breaks.length;i++){
    const delta=v=>f(v)-breaks[i];
    const part=i===breaks.length?rest:splittable(rest,delta,-1);
    if(part.length>=3)M.face(part,colors[i]);
    if(i<breaks.length)rest=splittable(rest,delta,1)
 }
}
function fenderPaint(M,heavy,build){
 if(!heavy){build();return}
 // Carry the light tank's 06-A coverage onto the larger H1E deck.
 // The corner breaks are measured in the reference model's X and Z coordinates.
 const {width,length}=M.info.model,face=M.face;
 const plane=([x,y,z])=>z*(5.06/length)-.55*Math.abs(x)*(2.877875/width);
 M.face=function paintPanel(points,c){
   const hi=c==='sun'||c==='cream',lo=c==='ochre'||c==='sienna'||c==='tan';
   const red=hi?'scarlet':lo?'wine':'red';
   this.face=face;
   try{slice(this,points,plane,[-2.516,-.14],[red,c,red])}
   finally{this.face=paintPanel}
 };
 try{build()}finally{M.face=face}
}
function cooler(M,deck){
 const r=.66,oz=-1.735;
 M.local([0,deck,oz],x=>x,()=>{
    const lathe=M.lathe.bind(M);
    // Canted blades sit below a machined ring with four cast fasteners.
    lathe([0,0,0],'y',[[-.094,r*.94,'bronze'],[.008,r*1.018,'dark'],[.036,r,'trim'],[.093,r*.98,'steel'],[.128,r*.92,'rim'],[.128,r*.807,'black'],[.039,r*.78,'gap']],36,'gap','joint');
    for(let i=0;i<8;i++){
       M.local([0,0,0],rotY(i*tau/8),()=>{
         const blade=[[.032,.084,.119],[.135,.059,.097],[.311,.06,.395],[.157,.094,.48],[-.035,.102,.473]];
         const bottom=blade.map(([x,y,z])=>[x,.032,z]);
         M.face([blade[2],blade[1],blade[0]],'charcoal');
         M.face([blade[3],blade[2],blade[0]],'rim');
         M.face([blade[4],blade[3],blade[0]],'trim');
         for(let j=0;j<5;j++){const k=(j+1)%5;M.face([blade[j],blade[k],bottom[k],bottom[j]],'joint')}
       })
    }
    lathe([0,0,0],'y',[[.027,.198,'black'],[.106,.195,'trim'],[.132,.155,'steel'],[.132,.116,'iron'],[.143,.113,'brass']],20,'brass');
    for(let i=0;i<4;i++){
       const a=tau*(i+.5)/4;
       lathe([.569*sin(a),.124,.569*cos(a)],'y',[[0,.026,'bronze'],[.012,.024,'bright']],6)
    }
 })
}
module.exports={fenderPaint,cooler};
