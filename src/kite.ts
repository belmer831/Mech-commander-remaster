// Kestrel 02, finish D. Work in bind space so the angled panels stay on
// their original plates through recoil, jump, arm loss and collapse.
export function kitePaint(id: Record<string, number>) {
  return `
in vec3 local;
flat in highp int joint;
vec3 ink(highp int c) {
  return vec3(float((c>>16)&255), float((c>>8)&255), float(c&255))/255.;
}
vec3 finishPaint(vec3 base) {
  // The source atlas is a 4 by 4 grid, with row zero at the top.
  int tile = int(st.x*4.) + (3-int(st.y*4.))*4;
  float a=abs(local.x), y=local.y, z=local.z;
  bool hull=joint==${id.Torso_Yaw};
  bool pod=hull && a>.81;
  bool number=pod && tile==3 && a>1.68 && z>-.21 && z<.44 && y>.94;
  if (tile!=0 && tile!=1 && tile!=2 && tile!=7 && !number) return base;

  vec3 ivory=ink(0xe6e4cf), coral=ink(0xfa6346), red=ink(0xc53a2a), plum=ink(0x402f48);
  vec3 color=base;
  if (pod) {
    float sweep=z-.9*abs(a-1.3)-.9*(1.66-y);
    color=sweep<-.69 ? plum : sweep<-.41 ? coral : ivory;
    if (tile==2) color=red;
    if (number) color=ink(0x25303b);
  } else if (hull) {
    float nose=z+.9*a;
    color=nose<.11 ? plum : nose<.24 ? ivory : coral;
    if (z>1.55) color=red;
    if (tile==7) color=plum;
    if (tile==2) color=ink(0x414a51);
  } else if (joint==${id.L_Hip} || joint==${id.R_Hip}) {
    color=tile==0 ? coral : tile==7 ? ivory : plum;
  } else if (joint==${id.L_Hock} || joint==${id.R_Hock}) {
    color=tile==0 ? ivory : plum;
  } else if (joint==${id.L_Laser} || joint==${id.R_Laser}) {
    color=tile==1 ? plum : tile==2 ? coral : ivory;
  } else if (joint==${id.L_Ankle} || joint==${id.R_Ankle}) {
    color=tile==1 ? (z>.52 ? coral : plum) : ink(0x414a51);
  }
  // Retain the original swatch wear and surface grain.
  float swatch=tile==0 ? .851 : tile==1 ? .683 : tile==2 ? .333 : tile==7 ? .886 : .216;
  return color+vec3((base.r-swatch)*.83);
}`;
}
