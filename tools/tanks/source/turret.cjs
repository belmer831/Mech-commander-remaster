const {PI,tau,sin,cos,add,sub,mul,norm,cross,rotX,rotY,rotZ,I,o}=require('./mesh.cjs');
module.exports=({M,H,deck,r,gun,aux,baseZ})=>{
 const box=M.box.bind(M),lathe=M.lathe.bind(M),local=M.local.bind(M),bind=M.bind.bind(M);

 const id=bind('Turret',0,[0,deck+.008,baseZ]);
 // Bearing races and the shallow cast dome. The bevel breaks are intentional at mobile resolution.
 lathe(o,'y',[[0,r*1.059,'clay'],[.010,r*1.054,'dark'],[.018,r*1.015,'black'],[.036,r*1.018,'iron'],[.091,r*1.018,'metal'],[.115,r*.984,'rubber'],[.149,r*.895,'black'],[.203,r*.891,'joint']],36);
 const size=H?40:32,offset=H?-.171:0, stripe=H?.204:.159;
 // Colored ribbons on the crown follow the curved metal. Cheeks reach up either side of the mantlet.
 const ringData=H?[[.135,.89],[.177,.975],[.23,1],[.327,.99],[.698,.836],[.784,.774],[.797,.77],[.825,.722],[.835,.69],[.847,.675],[.878,.675],[.896,.649],[.905,.58]]:
 [[.179,.914],[.207,.976],[.241,1],[.303,.985],[.622,.833],[.7,.771],[.724,.715],[.743,.688],[.77,.682],[.791,.65],[.811,.586]];
 const top=ringData.at(-1)[0];
 function color(j,i){
   const a=tau*(i+.5)/size,isFront=cos(a)>.05;
   let X=r*ringData[j][1]*sin(a);
   const middle=Math.abs(X-offset)<(H?.488:.237)&&isFront;
   if(j<1)return 'joint';
   if(H&&j<=5&&(!middle||j<3))return ['','rubber','charcoal','slate','trim','iron'][j];
   if(middle&&j>2&&Math.abs(X-offset)<stripe*1.15)return j===4||j===6?'scarlet':'red';
   if(j===1)return 'ochre';
   if(j===2)return 'tan';
   if(j===4)return 'cream';
   if(j===5)return H?'tan':'sun';
   if(j===(H?8:6))return H?'sienna':'tan';
   if(j===(H?10:8))return 'sun';
   return 'sand'
 }
 const rings=ringData.map(([y,rc])=>Array.from({length:size},(_,i)=>{
   let a=tau*i/size;return [r*rc*sin(a),y,r*rc*cos(a)]
 }));


 const topStripe=offset+stripe,bottomStripe=offset-stripe;
 // Split faces at the paint boundaries, including the beveled hatch rim. No decals or overlapping faces.
 function cut(points,x,sign){
    const out=[];
    for(let k=0;k<points.length;k++){
      const a=points[k],b=points[(k+1)%points.length],va=sign*(a[0]-x),vb=sign*(b[0]-x);
      if(va>=0)out.push(a);
      if(va*vb<0)out.push(add(a,mul(sub(b,a),va/(va-vb))))
    }
    return out
 }
 function strip(pts,base,red){
    const left=cut(pts,bottomStripe,-1),right=cut(pts,topStripe,1),fill=cut(cut(pts,bottomStripe,1),topStripe,-1);
    for(let [p,c] of [[left,base],[right,base],[fill,red]])if(p.length>2)M.face(p,c)
 }
 for(let j=0;j<rings.length-1;j++){
   for(let i=0;i<size;i++){
     let k=(i+1)%size;
     const pts=[rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]];
     const c=color(j,i);
     if(H){
       // Retain the dark cheek armor. Wrap the rear face of the turret in red.
       const back=cos(tau*(i+.5)/size)<-.32 && (j===3||j===4);
       const base=['red','scarlet'].includes(c)?(j===4?'cream':'sand'):c;
       M.face(pts,back?(j===4?'scarlet':'red'):base);
     }else if(j>=5||(cos(tau*(i+.5)/size)>0&&j>=3))
        strip(pts,['red','scarlet'].includes(c)?(j===4?'cream':'sand'):c,j===4||j===6?'scarlet':j===8?'wine':'red');
     else M.face(pts,c)
   }
 }
 M.face([...rings[0]].reverse(),'charcoal');if(H)M.face(rings.at(-1),'sand');else strip(rings.at(-1),'sand','red');
 if(H){
   box([-.195,top+.058,-.496],[.569,.13,.263],'sand',.048,'sun','bronze');
   box([-.195,top+.14,-.503],[.343,.083,.12],'slate',.022,'metal','joint');
   box([.582,top+.024,0],[.19,.071,.393],'cream',.03,'sun','ochre');
 } else{
   for(let s of [-1,1]){
     box([s*.324,top+.042,-.003],[.202,.085,.315],'cream',.035,'sun','tan');
     for(let k of [-1,1])lathe([s*.324,top+.08,k*.098],'y',[[0,.017,'sienna'],[.01,.017,'tan']],6)
   }
 }
 // Small fixed optical periscope under the brow. The lens is emissive through its own recessed bezel.
 for(let a of (H?[.509]:[.671,-.671])){
   const y=H?.634:.462,rho=H?r*.878:r*.915;
   local([rho*sin(a),y,rho*cos(a)],rotY(a),()=>local(o,rotX(-.39),()=>{
     const w=H?.422:.323;
     box([0,0,-.015],[w+.096,.167,.079],H?'trim':'ochre',.021,H?'metal':'cream',H?'slate':'tan');
     box([0,0,.031],[w,.125,.035],'joint',.013,'rim','black');
     box([0,0,.052],[w-.067,.062,.013],'amber');
     box([0,.002,.061],[w*.54,.038,.006],'fire')
   }))
 }
 // Back service panel, paired air slots and marker. Keep detail quiet at the front.
 for(const s of [-1,1]){
  const a=PI+s*.50, z=H?r*.928:r*.905;
  local([sin(a)*z,H?.484:.455,cos(a)*z],rotY(a),()=>local(o,rotX(-.402),()=>{
    const span=H?.436:.292;
    box([0,0,-.015],[span+.044,.262,.113],H?'charcoal':'tan',.018,'metal',H?'slate':'ochre');
    for(let i=-1;i<=1;i++)box([0,i*.064,.048],[span,.034,.028],'black',.007,'rim')
  }))
 }
 const mainY=H?.446:.405, mount=H?1.432:.955;
 const mainX=offset;
 // Shaped mantlet. Fixed cradle and moving gun are distinct nodes.
 const frontBox=(p,d,c,b,top,edge)=>local(p,rotX(PI/2),()=>box(o,d,c,b,top,edge));
 const scale=H?1:.686;
 frontBox([mainX,mainY,mount-.245*scale],[.707*scale,.54*scale,.53*scale],'iron',.083*scale,'metal','charcoal');
 frontBox([mainX,mainY,mount-.068*scale],[.605*scale,.246*scale,.452*scale],'slate',.048*scale,'trim','joint');
 lathe([mainX,mainY,mount],'z',[[-.045,.237*scale,'joint'],[.074,.237*scale,'steel'],[.086,.221*scale,'iron'],[.086,.185*scale,'black'],[.044,.18*scale,'gap']],20);
 const main=bind('Main_Recoil',id,[mainX,mainY,mount+.086]);
 // All exposed lengths are measured from the stationary cradle lip to the leading muzzle face.
 if(H){
   lathe(o,'z',[[-.42,.175,'iron'],[.419,.175,'metal'],[.45,.165,'rim'],[.45,.143,'joint'],[.472,.143,'steel'],[.495,.134,'trim'],[1.28,.134,'iron'],[1.293,.14,'metal'],[1.327,.14,'rubber'],[1.337,.125,'slate'],[gun-.532,.125,'iron']],20);
   // Rounded rectangular muzzle brake with a real recessed bore and two cutoff ports.
   const rows=[[gun-.654,.155,2.6],[gun-.591,.196,3.6],[gun-.049,.196,3.6],[gun-.014,.179,3.0],[gun,.165,2.7],[gun,.132,2],[gun-.037,.12,2],[gun-.424,.12,2]];
   let loops=rows.map(([z,k,n])=>Array.from({length:20},(_,i)=>{
     const t=-i*tau/20,foo=x=>Math.sign(x)*Math.pow(Math.abs(x),2/n)*k;
     return [foo(sin(t)),foo(cos(t)),z]
   }));
   M.loft(loops,['metal','slate','metal','steel','rim','joint','gap'],'iron','black');
   for(let s of [-1,1])box([s*.196,0,gun-.268],[.015,.117,.226],'gap',.006,'iron','black');
 }else{
   lathe(o,'z',[[-.304,.109,'rim'],[.478,.109,'steel'],[.505,.096,'metal'],[.505,.076,'iron'],[.548,.076,'slate'],[gun-.436,.076,'steel'],[gun-.41,.09,'iron'],[gun-.294,.09,'joint'],[gun-.284,.098,'trim'],[gun-.203,.098,'joint'],[gun-.191,.108,'metal'],[gun-.024,.108,'bright'],[gun,.094,'rim'],[gun,.067,'black'],[gun-.26,.067,'gap']],16);
 }
 bind('Main_Muzzle',main,[0,0,gun]);
 if(H){
   M.node=M.nodes[id];
   const a=.628,z=1.193,y=.375;
   frontBox([a,y,z-.112],[.432,.494,.322],'slate',.044,'trim','charcoal');
   lathe([a,y,z],'z',[[0,.149,'electro'],[.167,.149,'steel'],[.188,.138,'iron'],[.188,.101,'black'],[.158,.101,'gap']],16);
   const sub=bind('Auto_Recoil',id,[a,y,z+.188]);
   lathe(o,'z',[[-.22,.101,'rim'],[.133,.101,'bright'],[.157,.086,'steel'],[aux-.159,.086,'bright'],[aux-.149,.106,'metal'],[aux-.019,.106,'alloy'],[aux,.098,'steel'],[aux,.07,'black'],[aux-.149,.07,'gap']],16);
   bind('Auto_Muzzle',sub,[0,0,aux])
 }
}
