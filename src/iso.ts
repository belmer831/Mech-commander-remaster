// Isometric projection helpers. World units are tiles; tile (i,j) spans [i,i+1) x [j,j+1).
export const TW = 64, TH = 32, HW = TW / 2, HH = TH / 2;
export const MW = 56, MH = 56;
export const OX = MH * HW + 64, OY = 160;
export const MAP_PX_W = (MW + MH) * HW + 128, MAP_PX_H = (MW + MH) * HH + OY + 120;

// Apply class size once, before the camera projects the model in either view.
export function chassisScale(cls: string) {
  return cls === 'Light' ? .85 : cls === 'Heavy' ? 1.18 : 1;
}

export function toScreen(x: number, y: number) {
  return { x: (x - y) * HW + OX, y: (x + y) * HH + OY };
}
export function toWorld(sx: number, sy: number) {
  const a = (sx - OX) / HW, b = (sy - OY) / HH;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
export const DIRS = 16;
export function dirIndex(theta: number) {
  const s = (Math.PI * 2) / DIRS;
  return ((Math.round(theta / s) % DIRS) + DIRS) % DIRS;
}
export function angDiff(a: number, b: number) {
  // modulo, not a loop: a huge or infinite angle must never spin forever (that hangs the whole page)
  const T = Math.PI * 2, d = (((b - a) % T) + T) % T;
  return Number.isFinite(d) ? (d > Math.PI ? d - T : d) : 0;
}
export function lerpAng(a: number, b: number, t: number) { return a + angDiff(a, b) * t; }
