import { HW, HH } from '../iso';

export type Canvas = CanvasRenderingContext2D;
export type Vertex = [number, number, number];
export type Paint = [string, string, string];
const rise = Math.sqrt(2 * (HW * HW - HH * HH));
export const project = ([x,y,z]: Vertex) => [(x-y)*HW, (x+y)*HH-z*rise] as const;
const cream: Paint = ['#fff0d8','#d6b9aa','#f2d6bf'];
export const steel: Paint = ['#726578','#292638','#453e54'];
const orange: Paint = ['#ffc25e','#db5026','#ff8137'];
export const ink = '#1c1a32';

// The same ground basis as toScreen. A local plane can be sloped, e.g. the glass,
// without changing its perspective relative to the keyboard or pavement.
export function plane(c: Canvas, origin: Vertex, u: Vertex, v: Vertex, draw: () => void) {
  c.save();
  c.transform(...project(u), ...project(v), ...project(origin));
  draw();
  c.restore();
}

export function box(c: Canvas, x: number, y: number, z: number, w: number, d: number, h: number, colors: Paint) {
  const X=x+w, Y=y+d, Z=z+h;
  function face(fill: string, ...corners: Vertex[]) {
    c.beginPath();
    for (const p of corners) c.lineTo(...project(p));
    c.closePath();
    c.fillStyle=fill; c.fill();
    c.strokeStyle='#241c3c88'; c.lineWidth=.29; c.stroke();
  }
  face(colors[1],[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]);
  face(colors[2],[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]);
  face(colors[0],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]);
}

export function rounded(c: Canvas, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.fillStyle=color;
  c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
}

// -1 is the idle prompt, 0..2 the transfer scan, 3 the latched check.
export function drawTerminal(c: Canvas, display = -1) {
  c.lineJoin='round';
  box(c,-.45,-.42,0,.9,.84,.09,steel);
  box(c,-.37,-.34,.09,.74,.68,.5,cream);
  // Paint the band flush on the two visible walls. A solid box would
  // draw its top through the pedestal and leave a shelf under the keyboard.
  const band = (origin: Vertex, across: Vertex, color: string) =>
    plane(c,origin,across,[0,0,1],()=>{
      c.fillStyle=color;
      c.fillRect(0,0,1,.085);
    });
  band([-.37,.34,.255],[.74,0,0],orange[1]);
  band([.37,.34,.255],[0,-.68,0],orange[2]);
  box(c,-.215,.345,.10,.43,.024,.43,steel);
  for (let i=0;i<5;i++) box(c,-.194,.37,.13+i*.076,.388,.02,.031,steel);
  for (const x of [-.392,.392]) for (const y of [-.375,.375])
    box(c,x-.027,y-.027,.092,.054,.054,.036,cream);

  // Rounded shell built back to front, from the orange spine to the raised bezel.
  // Vertical coordinates on the sloping front are measured down from the crown.
  const tilt=.29, up=Math.cos(tilt), lean=Math.sin(tilt);
  const front = (depth:number, draw:()=>void) =>
    plane(c,[0,-.023-depth*up,1.337-depth*lean],[1,0,0],[0,lean,-up],draw);
  for (let i=52;i>=0;i--) {
    const d=i*.008;
    front(d,()=>{
      const edge = i>49 ? '#ae472b' : i>45 ? '#ff8535' : '#e8c6af';
      const crown = i>49 ? '#e95e29' : i>45 ? '#ffaf4a' : '#ffe9d0';
      rounded(c,-.461,0,.922,.713,.142,edge);
      rounded(c,-.46,0,.875,.32,.13,crown);
    });
  }
  // Recessed cooling slots in the top and the sealed right cheek.
  plane(c,[0,-.023,1.34],[1,0,0],[0,-up,-lean],()=>{
    for(let j=-2;j<=2;j++) rounded(c,j*.092-.025,.105,.05,.164,.016,'#514356');
  });
  plane(c,[.462,-.023,1.337],[0,-up,-lean],[0,lean,-up],()=>{
    for(let j=0;j<3;j++) rounded(c,.062,.31+j*.073,.202,.039,.016,'#45394a');
  });
  front(0,()=>{
    rounded(c,-.46,0,.92,.713,.142,'#fff3d9');
    rounded(c,-.452,.019,.898,.694,.133,'#dcbfab');
    rounded(c,-.411,.052,.822,.62,.111,ink);
    rounded(c,-.365,.098,.73,.515,.075,'#085064');
    rounded(c,-.344,.115,.688,.47,.065,'#086978');
    c.save();c.clip();
    for(let i=0;i<16;i++){
      c.fillStyle='#042e4338'; c.fillRect(-.35,.116+i*.031,.71,.009);
    }
    c.fillStyle='#95ffff28';
    c.beginPath();c.moveTo(.1,.1);c.lineTo(.27,.1);c.lineTo(-.13,.61);c.lineTo(-.30,.61);c.fill();
    c.restore();
    c.strokeStyle='#78fff6';c.lineWidth=.072;
    if (display === 3) {
      c.strokeStyle='#a1fff1'; c.lineWidth=.088;
      c.beginPath();c.moveTo(-.213,.342);c.lineTo(-.06,.477);c.lineTo(.208,.194);c.stroke();
    } else if (display >= 0) {
      for (let row=0; row<3; row++) {
        c.fillStyle = display===row ? '#a5fff5' : '#29adb2';
        c.fillRect(-.223,.201+row*.116,.446,.065);
      }
    } else {
      c.beginPath();c.moveTo(-.216,.219);c.lineTo(-.055,.35);c.lineTo(-.216,.473);
      c.moveTo(.014,.464);c.lineTo(.225,.464);c.stroke();
    }
  });
  box(c,-.447,.151,.55,.894,.325,.113,steel);
  box(c,-.38,.476,.574,.76,.011,.048,['#b2ffff','#5afaf9','#29b7d6']);
  plane(c,[0,0,.667],[1,0,0],[0,1,0],()=>{
    rounded(c,-.39,.231,.78,.207,.025,ink);
    for(let j=0;j<3;j++) for(let i=0;i<9;i++)
      rounded(c,-.366+i*.083,.248+j*.062,.069,.046,.008,i===8&&j>0?'#ffa733':'#9b8da1');
  });
}

// The roll-up shutter and contents share the same vertical wall plane.
export function drawGarage(c: Canvas, lift: number) {
  const body: Paint=['#f8dfc7','#bfa6a1','#e4c7b3'];
  box(c,-1.5,-.5,0,3,1,.16,steel);
  box(c,-1.5,-.5,.16,3,1,1.37,body);
  box(c,-1.52,-.52,1.53,3.04,1.04,.14,cream);
  box(c,-1.42,-.42,1.67,2.84,.84,.024,body);
  box(c,-1.24,-.314,1.69,1.08,.64,.115,cream);
  for(let i=0;i<8;i++) box(c,-1.15+i*.121,-.268,1.805,.076,.52,.024,steel);
  for(let i=0;i<3;i++) box(c,.76,-.27+i*.2,1.7,.48,.126,.04,steel);
  box(c,1.5,-.49,.39,.016,.98,.088,orange);
  for(let i=0;i<4;i++) box(c,1.5,-.263,.79+i*.124,.02,.56,.042,steel);
  plane(c,[0,.508,1.46],[1,0,0],[0,0,-1],()=>{
    c.beginPath();c.rect(-1.28,0,2.56,1.46);c.clip();
    c.fillStyle=ink;c.fillRect(-1.28,0,2.56,1.46);
    c.fillStyle='#295168';c.fillRect(-1.27,.09,2.54,1.36);
    for(const [x,y] of [[-.99,.81],[.12,.81],[.61,.81],[.35,.32]]){
      rounded(c,x,y,.47,.47,.036,'#202436');
      rounded(c,x+.033,y+.032,.403,.401,.016,'#b96341');
      c.fillStyle='#ffa655';c.fillRect(x+.035,y+.042,.4,.056);
      c.fillStyle=ink;c.fillRect(x+.085,y,.043,.45);c.fillRect(x+.33,y,.043,.45);
    }
    c.fillStyle='#81ffed';c.fillRect(-1.24,1.37,2.48,.035);
    c.translate(0,-1.46*lift);
    for(let i=0;i<9;i++){
      c.fillStyle='#37334a';c.fillRect(-1.3,i*.15,2.6,.16);
      c.fillStyle='#625d70';c.fillRect(-1.3,i*.15+.031,2.6,.12);
      c.fillStyle='#948596';c.fillRect(-1.3,i*.15+.026,2.6,.014);
    }
    c.fillStyle='#ffe2ba';c.font='900 0.64px Arial';c.textAlign='center';c.fillText('07',0,.96);
    c.fillStyle=ink;c.fillRect(-1.3,1.34,2.6,.13);
    c.fillStyle='#ffaa48';
    for(let i=-5;i<=5;i++){
      const x=i*.244;c.beginPath();c.moveTo(x-.12,1.46);c.lineTo(x-.02,1.35);
      c.lineTo(x+.10,1.35);c.lineTo(x,1.46);c.fill();
    }
  });
  const lamp=lift===1?'#5dfff3':'#ffc260';
  for(const x of [-1.52,1.27]){
    box(c,x,.39,0,.25,.18,.27,steel);
    box(c,x,.39,.27,.25,.18,.083,orange);
    box(c,x,.39,.353,.25,.18,1.16,cream);
    box(c,x+.042,.57,.62,.164,.013,.66,steel);
    box(c,x+.079,.586,.68,.095,.01,.54,[lamp,lamp,lamp]);
  }
}
