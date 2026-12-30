// A small, fixed damage sheet. Project the scars in each part's own space so
// they flex with the legs and stay put while the turret slews. No frame noise.
export function wearPaint(id:Record<string,number>) {
  return `
in vec3 local;
flat in highp int joint;
uniform vec4 wear;
uniform vec2 primer;
uniform sampler2D damageSheet;
vec3 finishPaint(vec3 base) {
  vec3 p=local*108.;
  vec2 uv;
  float amount=wear.x;
  if(joint==${id.L_Shoulder} || joint==${id.R_Shoulder}) {
    float strength=joint==${id.L_Shoulder} ? primer.x : primer.y;
    // Keep the bearing, drum and barrel intact. The field-fitted guard
    // carries two orange witness marks on unpainted steel.
    if (strength<=0. || length(p.yz)<78. || base.b<.4) return base;
    float line=p.y+.22*p.x;
    float grain=(base.r-.925)*.62;
    vec3 steel=vec3(.38,.415,.435)+grain;
    if (abs(p.x)>28.) steel*=.63;
    if (p.z>0. && line>25. && line<56.) {
      steel=(line>43. && line<49.) ? vec3(.115,.109,.112) : vec3(.98,.51,.105);
    }
    return mix(base,steel,strength);
  }
  if(joint==${id.Torso_Yaw}) {
    // Cylindrical unwrap around the cabin, from the antennae to the chin.
    uv=vec2(.5+atan(p.x,p.z)*.195, (310.-p.y)/640.);
    if (abs(uv.x-.5)>.49 || p.y<0. || p.y>310.) return base;
  } else if(joint==${id.Optics}) {
    // Thin fractured glass, with the orange lamp still operating on backup.
    uv=vec2(.79+p.x/640.,.76-p.y/640.);
    if(glow>.1) base*=mix(vec3(1.),vec3(.79,.32,.16)*wear.w,amount);
  } else if(joint>=${id.Dorsal_Hardpoint_Slide} && joint<=${id.Cell3}) {
    uv=vec2(.21+p.x/640.,.73-(p.y+.25*p.z)/640.);
  } else if (joint==${id.L_Toe_Cylinder} || joint==${id.R_Toe_Cylinder}) {
    float damage=joint==${id.L_Toe_Cylinder} ? wear.y : wear.z;
    float oil=smoothstep(-46.,-12.,p.y+6.*sin(p.x*.36));
    return mix(base,vec3(.19,.15,.13),damage*(.34+.62*oil));
  } else {
    bool left=joint>=${id.L_Hip} && joint<=${id.L_Ankle};
    if (!left && (joint<${id.R_Hip} || joint>${id.R_Ankle})) return base;
    amount=min(1.,1.35*(left ? wear.y : wear.z));
    bool shin=joint==${id.L_Knee} || joint==${id.R_Knee};
    bool foot=joint==${id.L_Ankle} || joint==${id.R_Ankle};
    float y=shin ? -p.y : foot ? 185.-p.y+.36*p.z : -p.y-.25*p.z;
    if (foot && p.z>58.) {
      // Chipped ivory toe plates, streaked back from their leading edges.
      y=169.-p.y+.22*p.z;
    }
    uv=vec2(.46+(p.x*(left?-1.:1.)-.29*p.z)/450.,.64+y/680.);
  }
  vec4 mark=texture(damageSheet,uv);
  vec3 paint=base*mix(vec3(1.),vec3(.75,.7,.67),amount);
  return mix(paint,mark.rgb,mark.a*amount);
}`;
}

export function damageSheet(gl:WebGL2RenderingContext) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const c=canvas.getContext('2d')!;
  c.scale(1.2,1.2);
  let seed=2383;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tau=2*Math.PI;
  function mark(x:number,y:number,r:number,stretch:number,tilt:number,cracks:number) {
    c.save(); c.translate(x,y); c.rotate(tilt); c.scale(stretch,1);
    const shade=c.createRadialGradient(0,0,0,0,0,r*2.6);
    shade.addColorStop(0,'#100f16'); shade.addColorStop(.37,'#1d1718e6');
    shade.addColorStop(.59,'#2f2221ac'); shade.addColorStop(1,'#34222100');
    c.fillStyle=shade; c.fillRect(-3*r,-3*r,6*r,6*r);
    for(let i=0;i<cracks;i++) {
      c.save();c.rotate((i+rand())*tau/cracks);
      const l=r*(1.45+rand()*2.35);
      c.beginPath();c.moveTo(0,0);c.lineTo(.45*l,-.09*l);c.lineTo(.58*l,.04*l);
      c.lineTo(.78*l,.02*l);c.lineTo(l,-.12*l);
      c.lineWidth=2.9;c.strokeStyle='#d5c2a391';c.stroke();
      c.lineWidth=1.75;c.strokeStyle='#130f12';c.stroke();
      c.restore();
    }
    // A bare rim along the lower lip and carbon-dark fractures within it.
    const points=Array.from({length:23},(_,i)=>{
      const a=tau*i/23, u=r*(.64+.59*rand());
      return [u*Math.cos(a),u*Math.sin(a)];
    });
    function chip(scale:number,drop:number,color:string) {
      c.beginPath(); for (const [x,y] of points)c.lineTo(x*scale,drop+y*scale);
      c.closePath(); c.fillStyle=color; c.fill();
    }
    chip(1.18,1.6,'#a89a87');chip(1.11,-.7,'#564740');chip(.96,0,'#181419');
    chip(.72,.1,'#090a0e');
    for(let i=0;i<95;i++){
      const a=rand()*tau, d=r*(.85+rand()**2*2), size=rand()**3*3+.45;
      c.fillStyle=rand()<.81?'#100e13b3':'#d3bfa3bc';
      c.fillRect(Math.cos(a)*d,Math.sin(a)*d,size,size*.79);
    }
    c.restore();
  }
  // Roof strike through the white stripe, graze above the optic, split cheek.
  mark(338,107,18,1.55,-.59,6);mark(297,132,7,1.7,-.63,2);
  mark(246,172,15,1.25,.4,4);mark(402,188,12,1.65,-.64,4);
  mark(502,185,34,1.32,.3,6);mark(130,198,32,1.32,.5,4);
  mark(175,93,10,1.35,.73,3);mark(443,69,7,1.05,0,2);
  mark(292,214,5,1.4,-.3,1);
  // Pod, thigh, shin, toe, and lens. Keep the cracks off neighbouring tiles.
  mark(120,429,12,1.15,.51,4);mark(279,421,14,1.4,.76,3);
  mark(331,522,21,1.48,-.55,5);mark(257,489,10,1.5,-.68,3);
  mark(273,600,9,1.5,-.45,2);mark(221,568,8,1.45,.44,2);mark(531,467,5.6,1.08,.3,6);
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
  return texture;
}
