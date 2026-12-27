const {PI,tau,sin,cos,add,sub,mul,norm,cross,rotX,rotY,rotZ,I,o,Model}=require('./mesh.cjs');
const {write}=require('./export.cjs');
const concept={L1A:{width:2.75,length:5.06,reach:3.04},H1E:{width:3.82,length:5.68,reach:3.78,support:1.61}};
const {fenderPaint,cooler}=require('./livery.cjs');
const stance=1.15*.91, stub=.70;
for(const code of ['L1A','H1E']){
 const H=code==='H1E',marking=H?'Red fenders':'Red center stripe',ref=concept[code],w=ref.width*(H?1:stance),L=ref.length,F=L/2;
 const tw=H?.705:.574, tx=w/2-tw/2-.032, deck=H?1.405:1.252, r=H?1.385:.874;
 const gun=ref.reach*stub,aux=(ref.support||0)*stub,baseZ=H?-.245:-.07;
 const M=new Model(code,{marking,label:(H?'Heavy':'Light')+' tank',reference:ref,model:{width:w,length:L,exposedMain:gun,exposedSupport:aux},deck,baseZ,units:'Y up, +Z forward',scale:1});
 const box=M.box.bind(M),lathe=M.lathe.bind(M),local=M.local.bind(M),bind=M.bind.bind(M);
 const both=fn=>{for(const s of [-1,1])fn(s)};
 // The sloping upper deck rolls down to the tow beam and is cut into contiguous paint bands.
 const half=tx-tw/2+.055,band=H?.26:.218;
 const body=[[-F+.19,.32],[F-.29,.32],[F-.16,.41],[F-.052,.63],[F-.045,deck-.454],
 [F-.101,deck-.338],[F-.27,deck-.245],[F-.65,deck-.134],[F-1.18,deck-.041],[F-1.62,deck],[-F+.30,deck],[-F+.092,deck-.12],[-F+.079,.52]];
 const bands=[-half,-half+.048,-band-.015,-band,band,band+.015,half-.048,half].map((x,i)=>[x,(i===0||i===7)?.007:0,(i===0||i===7)?-.038:0]);
 M.sweep(body,bands,(i,j)=>{
   if(i===0||i===12)return 'joint';
   if(i<2)return 'dark';
   if(!H&&j===3)return i===2||i===11?'wine':i===5?'scarlet':'red';
   if(!H&&(j===2||j===4))return 'wine';
   if(j===0||j===6)return i>4?'tan':'clay';
   return i<3?'sienna':i<5||i===11?'tan':i===5?'sun':'sand'
 },'tan','tan');
 box([0,.48,0],[w-.46,.38,L-.82],'joint',.08,'iron');
 both(s=>{
   const x=tx*s;
   box([x,deck-.337,-.032],[tw+.005,.239,L-1.26],'joint',.048,'rim');
   const profile=H?[[ -F+.058,.773],[F-.15,.767],[F-.057,.849],[F-.015,.978],[F-.035,1.09],[F-.147,1.196],[F-.43,1.294],[F-.92,1.385],[F-1.62,1.43],[-F+.497,1.43],[-F+.282,1.388],[-F+.114,1.282],[-F+.022,1.15],[-F+.003,1.01]]:
   [[-F+.056,1.064],[F-.37,.912],[F-.13,.859],[F-.047,.835],[F,.89],[F-.062,.979],[F-.275,1.069],[F-.641,1.152],[F-1.28,1.231],[F-1.6,1.25],[-F+.376,1.25],[-F+.11,1.18],[-F+.025,1.096]];
   const q=tw/2+.032,e=H?.092:.046;
   const st=[[x-q,.009,-e*.48],[x-q+e,0,0],[x+q-e,0,0],[x+q,.009,-e*.48]];
   fenderPaint(M,H,()=>M.sweep(profile,st,(i,j)=>i===0?'sienna':j===1?i<3?'tan':'sand':i<=2?'ochre':i<=4?'cream':'sun',H?'sand':'tan',H?'sand':'tan'));
   if(H){
     // Fully armored skirts. Keep a single vertical service split and a narrow wear lip.
     for(const z of [-.91,1.06]){
       box([s*(w/2+.001),1.067,z],[.004,.593,.012],'tan');
       box([s*(w/2+.003),1.069,z-.012],[.004,.586,.010],'cream');
     }
     box([s*(w/2-.354),1.432,-.91],[.56,.006,.015],'tan');
     box([s*(w/2-.35),1.432,-1.96],[.47,.07,.19],'tan',.026,'sun');
   } else{
     box([s*(w/2-.315),deck+.025,-1.55],[.115,.048,.48],'iron',.018,'steel');
     box([s*(w/2-.272),deck+.067,-2.03],[.117,.191,.108],'slate',.013,'steel');
   }
   // Slotted tow lugs. The curved link is separate from the mount.
   const lug=s*(half-.228),z=F-.013;
   box([lug,.697,z-.012],[.165,.183,.115],'iron',.021,'metal');
   M.tube([[-.062,.72],[-.062,.551],[-.043,.527],[.043,.527],[.062,.551],[.062,.72]].map(([u,y])=>[u+lug,y,z+.077]),.027,'bright');
   lathe([lug-.089,.73,z+.066],'x',[[0,.04,'bronze'],[.178,.04,'brass']],10);
   // Engine covers, rear marker lights and a metal bumper.
   box([s*(w/2-.316),1.023,-F+.037],[.334,.208,.112],'charcoal',.027,'rim');
   box([s*(w/2-.316),1.046,-F-.019],[.191,.055,.02],'brake',.006,'scarlet');
   box([s*(half-.235),.682,-F+.051],[.344,.29,.203],'iron',.035,'metal');
   lathe([s*(half-.235),.682,-F+.014],'-z',[[0,.128,'joint'],[.141,.128,'metal'],[.16,.113,'steel'],[.16,.09,'black'],[.05,.09,'gap']],12);
 });
 if(!H)cooler(M,deck);
 else{
 const vent=H?-.5*L+.607:-.5*L+.768, vw=H?1.59:1.293, vl=H?.716:1.015;
 box([0,deck+.011,vent],[vw+.094,.155,vl+.117],'rim',.046,'metal','charcoal');
 box([0,deck+.094,vent],[vw-.042,.027,vl-.016],'black');
 const bars=H?4:5;
 for(let i=0;i<bars;i++)local([0,deck+.128,vent-vl*.365+vl*.73*i/(bars-1)],rotX(-.27),()=>box(o,[vw-.133,.074,.076],'trim',.013,'steel','charcoal'));
 }
 if(H){
   local([.601,1.303,1.936],rotX(.194),()=>{
     box(o,[.33,.048,.615],'tan',.017,'cream');
     box([0,.029,0],[.308,.032,.59],'sand',.016,'sun');
     for(const u of [-1,1])both(s=>lathe([s*.109,.04,.246*u],'y',[[0,.019,'tan'],[.01,.019,'bronze']],6))
   });
 }
 // Suspension and track loops. Each road wheel is attached to its own rotation pivot.
 both(s=>{
   const tag=s>0?'A':'B',x=s*tx, R=H?.443:.395,rc=H?.5024:.4495,G=F-R-.07;
   bind('Track_'+tag);
   box([x-s*.07,.563,0],[tw*.74,.538,L-.818],'joint',.064,'rubber');
   const cyc=4*G+tau*R, count=H?42:40, pitch=cyc/count;
   M.info.drive={pitch,radius:R,offset:tx,span:G};
   // Four rigid sections per belt keep the rig inside the 64-joint limit.
   // The straight runs slide, and the curved runs pivot around the end wheels.
   const belt=part=>'Belt_'+tag+'_'+part;
   const top=bind(belt('Top')),bottom=bind(belt('Bottom'));
   const rear=bind(belt('Rear'),0,[0,rc,-G]),front=bind(belt('Front'),0,[0,rc,G]);
   function at(u){
     let t=u<0?cyc+u:u%cyc;
     if(t<2*G)return [top,G-t,rc+R,0];
     t-=2*G;
     if(t<PI*R)return [rear,-R*sin(t/R),R*cos(t/R),-t/R];
     t-=PI*R;
     if(t<2*G)return [bottom,-G+t,rc-R,-PI];
     t-=2*G;
     return [front,R*sin(t/R),-R*cos(t/R),-PI-t/R];
   }
   const ph=H?.088:.082;
   for(let i=0;i<count;i++){
     const [joint,z,y,a]=at((i+.5)*pitch);
     M.node=M.nodes[joint];
     local([x,y,z],rotX(a),()=>{
       box(o,[tw,ph,pitch*.965],'track',.024,'rim','joint');
       box([0,ph*.495,0],[tw*.917,.015,pitch*.635],'track')
     })
   }
   const N=6;
   for(let j=0;j<N;j++){
     const end=j===0||j===N-1, wr=(end?R-.058:R-.064),z=(G-.008)*(j*2/(N-1)-1);
     const side=s===1?'x':'-x';
     bind('Wheel_'+tag+'_'+(j+1),0,[x,rc,z]);
     const d=tw*.464;
     lathe(o,side,[[-d*.98,wr*.91,'black'],[-d*.8,wr,'rubber'],[d*.63,wr,'track'],[d*.92,wr*.908,'black'],[d*.92,wr*.84,'metal'],[d*.98,wr*.78,'bronze'],[d*.98,wr*.44,'joint'],[d*.93,wr*.335,'dark'],[d*1.06,wr*.311,'bright'],[d*1.11,wr*.267,'nut']],16,'nut','track');
     if(!H&&j>0&&j<4){
       const sx=tx*s+s*(tw/2-.085),sz=z+G/(N-1);
       bind('Damper_'+tag+'_'+j,0,[sx,.501,sz]);
       lathe(o,'y',[[0,.108,'iron'],[.086,.108,'brass'],[.11,.102,'iron'],[.12,.062,'metal'],[.446,.062,'iron']],10);
       box([0,.458,0],[.185,.092,.173],'iron',.009,'metal');for(let k=0;k<4;k++){
         let y=.108+k*.081;
         lathe([0,y,0],'y',[[0,.086,'orange'],[.015,.107,'gold'],[.063,.107,'amber'],[.08,.083,'orange']],10)
       }
     }
   }
 });
 require('./turret.cjs')({M,H,deck,r,gun,aux,baseZ});
 write(M);
}
