// Behavior sheet: an HTML overlay (like the hangar menus) for setting how each mech fights on its own.
// Used from the mission (the gear chip by the mech strip) and from a mech's hangar sheet.
import { RANGES, FALLBACKS, PRESETS, presetName, normBeh, type Behavior } from './behavior';
import { UIS } from './world';

export interface BehMech { name: string; cls: string; beh: Behavior; weapons: { name: string; short?: string; kind: string; range: number; min?: number; off: boolean }[] }
// one or more mechs programmed together (several when the player opens it with several selected); the first one's settings and weapons are shown
interface Opts { mechs: BehMech[]; onChange: (b: Behavior) => void; onClose: () => void }

const KC: Record<string, string> = { ballistic: '#ffd07a', energy: '#7fdcff', missile: '#ff7ab8' };
const SH: Record<string, string> = { Autocannon: 'AC', Laser: 'LAS', 'Missile rack': 'SRM' };
const CSS = `
#beh{position:fixed;left:0;top:0;transform-origin:0 0;font:600 14px/1.35 "Chakra Petch",system-ui,sans-serif;color:#eef1f4;z-index:4;touch-action:manipulation}
#beh *{box-sizing:border-box}
#beh .scrim{position:absolute;inset:0;background:rgba(5,7,9,.55)}
#beh .box{position:absolute;left:50%;top:calc(8px + env(safe-area-inset-top));max-height:calc(100% - 16px - env(safe-area-inset-top) - var(--control-bottom));transform:translateX(-50%);width:min(700px,calc(100% - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));background:#11151a;border:1px solid #3a424b;border-radius:14px;overflow-y:auto;padding:10px 16px 14px}
#beh button{font:inherit;color:#eef1f4;background:#1c2127;border:1px solid #3e4852;border-radius:9px;min-height:36px;padding:0 10px;cursor:pointer}
#beh button.on{border-color:#7fdcff;color:#7fdcff;background:#13232c}
#beh .hd{display:flex;align-items:center;gap:8px;margin-bottom:4px}
#beh .hd h2{margin:0 6px 0 0;font-size:17px;letter-spacing:.04em}
#beh .who{flex:1;color:#7fdcff;font-size:15px}
#beh .done{background:#ff5a36;border-color:#ff7a5a;color:#170904;font-weight:700;padding:0 18px}
#beh .row{display:grid;grid-template-columns:92px 1fr;gap:6px 8px;align-items:center;margin-top:6px}
#beh .lab{color:#b6bfc8;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
#beh .seg{display:flex;gap:6px}#beh .seg button{flex:1;padding:0 4px}
#beh .pre button{display:flex;flex-direction:column;justify-content:center;line-height:1.1}
#beh .pre small{font-size:10px;color:#8f99a3;font-weight:600}#beh .pre .on small{color:#7fdcff;opacity:.8}
#beh .desc{grid-column:2;color:#b6bfc8;font-size:12px;margin-top:-2px}
#beh .dia{grid-column:2;position:relative;height:auto;background:#0b0e11;border:1px solid #262d34;border-radius:8px;padding:4px 10px}
#beh .trk{position:relative;margin-left:22px;margin-right:34px}
#beh .wb{position:relative;height:12px;margin:1px 0}
#beh .wb i{position:absolute;left:0;top:4px;height:5px;border-radius:3px}
#beh .wb span{position:absolute;top:-2px;font-size:10px;color:#9ba5af;padding-left:4px;white-space:nowrap}
#beh .me{position:absolute;left:-20px;top:50%;transform:translateY(-50%);width:14px;height:14px;border-radius:3px;background:#8fe388}
#beh .foe{position:absolute;top:-4px;bottom:-4px;width:0;border-left:2px dashed #ff5a36}
#beh .foe b{position:absolute;top:50%;left:-7px;transform:translateY(-50%) rotate(45deg);width:12px;height:12px;background:#ff5a36}
#beh .cap{display:flex;justify-content:space-between;font-size:11px;color:#8f99a3;margin-top:3px}
/* profiles are tabs; the selected tab opens onto the settings panel below it */
#beh .tabs{display:flex;gap:4px;margin-top:6px;padding:0 6px;position:relative;z-index:1}
#beh .tab{flex:1;display:flex;flex-direction:column;justify-content:center;line-height:1.15;min-height:44px;border-radius:10px 10px 0 0;border:1px solid #2a333c;border-bottom:none;background:#222a32;color:#c9d1d8;font-size:15px}
#beh .tab small{font-size:10px;color:#8f99a3}
#beh .tab.on{background:#12313f;border-color:#3d8fb0;color:#ffffff;margin-bottom:-1px;padding-bottom:1px;box-shadow:inset 0 3px 0 #7fdcff}
#beh .tab.on small{color:#9fe4ff}
#beh .pnl{border:1px solid #3d8fb0;border-radius:10px;background:#12313f;padding:4px 12px 10px}
#beh .pnl.cus{border-color:#a8822e;background:#1f1d14}
#beh .pnl .row{grid-template-columns:96px 1fr}
#beh .pnl .lab{color:#c3d3dc}
#beh .pnl button{background:#0d1a21;border-color:#2b4250}
#beh .pnl button.on{background:#7fdcff;border-color:#7fdcff;color:#06141b;font-weight:700}
#beh .pnl.cus button{background:#14130d;border-color:#3d3a2a}#beh .pnl.cus button.on{background:#ffd07a;border-color:#ffd07a;color:#1d1505}
#beh .pnl .dia{background:#0a1519;border-color:#24404d}
@keyframes behflash{0%,50%,100%{box-shadow:0 0 0 0 rgba(127,220,255,0)}20%,70%{box-shadow:0 0 0 3px rgba(127,220,255,.9)}}
#beh .row.flash .seg button.on{animation:behflash 1.2s ease-out}
#beh.narrow .row{grid-template-columns:1fr}#beh.narrow .desc,#beh.narrow .dia{grid-column:1}
#beh .row.off{opacity:.4;pointer-events:none}#beh .note{font-size:11px;color:#8f99a3;margin-top:6px}
`;

let cleanup: (() => void) | undefined;
let root: HTMLDivElement | null = null;
export const behaviorOpen = () => !!root;
export function closeBehavior() { cleanup?.(); cleanup = undefined; root?.remove(); root = null; }

export function openBehavior(o: Opts) {
  closeBehavior();
  if (!document.getElementById('beh-css')) { const st = document.createElement('style'); st.id = 'beh-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = root = document.createElement('div'); el.id = 'beh';
  // Avoid shrinking the touch controls in portrait.
  const layout = () => {
    const { clientWidth: width, clientHeight: height } = document.body;
    const scale = height > width ? 1 : UIS;
    Object.assign(el.style, { width: `${width / scale}px`, height: `${height / scale}px`, transform: `scale(${scale})` });
    el.classList.toggle('narrow', width / scale < 560);
  };
  layout();
  const observer = new ResizeObserver(layout);
  observer.observe(document.body);
  cleanup = () => observer.disconnect();
  const lead = o.mechs[0];
  lead.beh = normBeh(lead.beh);
  const close = () => { closeBehavior(); o.onClose(); };
  // A toggle can coincidentally match another preset. Only an explicit preset tap changes the base.
  let base = lead.beh.base ?? presetName(lead.beh), flash = new Set<string>();
  const set = (b: Behavior) => {
    b.base = base;
    lead.beh = b; o.onChange({ ...b }); render(); flash = new Set(); };
  const render = () => {
    const m = lead, b = m.beh, name = presetName(b);
    const who = o.mechs.map(q => q.name).join(' + ');
    const cus = name === 'Custom' || name !== base;
    const pre = PRESETS.map(p => {
      const selected = p.name === (cus ? base : name);
      return `<button class="tab ${selected?'on':''}" data-a="pre" data-v="${p.name}">${p.name}${selected && cus?'<small>Customized</small>':''}</button>`;
    }).join('');
    const description = cus ? 'Customized for this loadout' : PRESETS.find(p=>p.name===name)?.desc ?? 'Customized for this loadout';
    const fl = (k: string) => flash.has(k) ? ' flash' : '';
    const rng = RANGES.map(r => `<button class="${b.range === r.id ? 'on' : ''}" data-a="rng" data-v="${r.id}">${r.name}</button>`).join('');
    const cov = [['0', 'Off'], ['1', 'Seek cover']].map(([v, n]) => `<button class="${+b.cover === +v ? 'on' : ''}" data-a="cov" data-v="${v}">${n}</button>`).join('');
    const stick = [['0', 'No'], ['1', 'Yes']].map(([v, n]) => `<button class="${+!!b.stick === +v ? 'on' : ''}" data-a="stick" data-v="${v}">${n}</button>`).join('');
    const kite = [['0', 'Off'], ['1', 'Back off']].map(([v, n]) => `<button class="${+!!b.kite === +v ? 'on' : ''}" data-a="kite" data-v="${v}">${n}</button>`).join('');
    const hold = b.range === 'hold' ? ' off' : '';
    const fb = FALLBACKS.map(f => `<button class="${b.fallback === f.v ? 'on' : ''}" data-a="fb" data-v="${f.v}">${f.name}</button>`).join('');
    const garage=!!document.querySelector('#hud.s3-garage');
    const done='<button class="done" data-a="close">Done</button>';
    el.innerHTML = `<div class="scrim" data-a="close"></div><div class="box">
      <div class="hd"><h2>Behavior</h2><span class="who">${who}</span>${garage?'':done}</div>
      <div class="tabs">${pre}</div><p class="description">${description}</p>
      <div class="pnl ${cus ? 'cus' : ''}">
      <div class="row${fl('range')}"><span class="lab">Engage at</span><div class="seg">${rng}</div>
        ${diagram(m)}</div>
      <div class="row${fl('cover')}"><span class="lab">Cover</span><div class="seg">${cov}</div></div>
      <div class="row${fl('stick')}${hold}"><span class="lab">Stick to cover</span><div class="seg">${stick}</div>
        <span class="desc">${b.stick ? 'Stays in cover you send it to and shoots what it can reach. Hit from an open side, it fights that attacker as if in the open, then returns.' : 'Leaves cover to pursue enemies.'}</span></div>
      <div class="row${fl('kite')}${hold}"><span class="lab">Keep distance</span><div class="seg">${kite}</div></div>
      <div class="row${fl('fallback')}${hold}"><span class="lab">Fall back</span><div class="seg">${fb}</div></div>
      ${b.range === 'hold' ? '<div class="note">Hold never moves on its own, so Stick to cover, Keep distance and Fall back don\'t apply. Your orders still move it.</div>' : ''}
      </div>
      ${garage?`<div class="return-behavior">${done}</div>`:''}
    </div>`;
  };
  // where the mech stands against its weapons' reach
  const diagram = (m: BehMech) => {
    const ws = m.weapons.filter(w => !w.off), b = m.beh;
    if (!ws.length) return '';
    const lo = Math.min(...ws.map(w => w.range)), hi = Math.max(...ws.map(w => w.range)), span = Math.max(10, hi + 1);
    const at = b.range === 'long' ? hi * 0.92 : lo * 0.9;
    const pct = (v: number) => `${(v / span) * 100}%`;
    const bars = ws.slice(0, 4).map(w => `<div class="wb"><i style="${w.min ? `margin-left:${pct(w.min)};` : ''}width:${pct(w.range - (w.min ?? 0))};background:${KC[w.kind]};opacity:${w.range >= at ? 1 : 0.3}"></i><span style="left:${pct(w.range)}">${w.short ?? SH[w.name] ?? w.name.slice(0, 3)} ${w.range}</span></div>`).join('');
    const reach = ws.filter(w => w.range >= at).length;
    const cap = b.range === 'hold' ? `Holds its spot. Shoots anything that comes within ${hi} tiles.` : `Stands about ${at.toFixed(1)} tiles off: ${reach === ws.length ? 'every weapon reaches' : `${reach} of ${ws.length} weapons reach`}.`;
    return `<div class="dia"><div class="trk"><span class="me"></span>${bars}${b.range === 'hold' ? '' : `<span class="foe" style="left:${pct(at)}"><b></b></span>`}</div><div class="cap"><span>${cap}</span><span>tiles</span></div></div>`;
  };
  el.addEventListener('click', e => {
    const t = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!t) return;
    const a = t.dataset.a!, v = t.dataset.v ?? '', b = { ...lead.beh };
    if (t.closest('.off')) return;
    if (a === 'close') return close();
    if (a === 'pre') {
      // light up the settings the preset just changed, so it is clear it set them
      const nb = { ...PRESETS.find(p => p.name === v)!.b };
      flash = new Set((['range', 'cover', 'stick', 'kite', 'fallback'] as const).filter(k => !!b[k] !== !!nb[k] || b[k] !== nb[k]));
      base = v; lead.beh = nb; o.onChange({ ...nb }); render(); flash = new Set(); return;
    }
    if (a === 'rng') b.range = v as Behavior['range'];
    else if (a === 'cov') b.cover = v === '1';
    else if (a === 'stick') b.stick = v === '1';
    else if (a === 'kite') b.kite = v === '1';
    else if (a === 'fb') b.fallback = +v;
    set(b);
  });
  // keep taps and swipes on the sheet away from the game underneath
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  render();
  document.body.appendChild(el);
}
