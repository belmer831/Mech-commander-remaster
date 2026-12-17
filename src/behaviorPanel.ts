// Behavior sheet: an HTML overlay (like the hangar menus) for setting how each mech fights on its own.
// Used from the mission (the gear chip by the mech strip) and from a mech's hangar sheet.
import { RANGES, FALLBACKS, PRESETS, presetName, sameBeh, normBeh, type Behavior } from './behavior';
import { UIS } from './world';

export interface BehMech { name: string; cls: string; beh: Behavior; weapons: { name: string; short?: string; kind: string; range: number; off: boolean }[] }
// one or more mechs programmed together (several when the player opens it with several selected); the first one's settings and weapons are shown
interface Opts { mechs: BehMech[]; onChange: (b: Behavior) => void; onClose: () => void }

const KC: Record<string, string> = { ballistic: '#ffd07a', energy: '#7fdcff', missile: '#ff7ab8' };
const SH: Record<string, string> = { Autocannon: 'AC', Laser: 'LAS', 'Missile rack': 'SRM' };
const CSS = `
#beh{position:fixed;left:0;top:0;transform-origin:0 0;font:600 14px/1.35 "Chakra Petch",system-ui,sans-serif;color:#eef1f4;z-index:4;touch-action:manipulation}
#beh *{box-sizing:border-box}
#beh .scrim{position:absolute;inset:0;background:rgba(5,7,9,.55)}
#beh .box{position:absolute;left:50%;top:calc(8px + env(safe-area-inset-top));max-height:calc(100% - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom));transform:translateX(-50%);width:min(700px,calc(100% - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));background:#11151a;border:1px solid #3a424b;border-radius:14px;overflow-y:auto;padding:10px 16px 14px}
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
#beh .step{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#7fdcff;color:#0b0e11;font-size:11px;margin-right:6px;vertical-align:1px}
#beh .pre button.cus{border-style:dashed;cursor:default}#beh .pre button.cus.on{border-color:#ffc24a;color:#ffc24a;background:#2a2412}
#beh .flow{display:flex;align-items:center;gap:8px;margin:4px 0 0 100px;color:#7fdcff;font-size:12px}
#beh .flow i{display:block;width:2px;height:14px;background:#7fdcff;position:relative}
#beh .flow i:after{content:'';position:absolute;left:-4px;bottom:-5px;border:5px solid transparent;border-top-color:#7fdcff}
#beh .grp{border:1px solid #2c4654;border-left:3px solid #7fdcff;border-radius:10px;background:#0d151a;padding:4px 10px 6px;margin-top:4px}
#beh .grp .gh{display:flex;align-items:center;gap:8px;font-size:13px;color:#b6bfc8}
#beh .grp .gh b{color:#eef1f4}#beh .grp .gh .tag{margin-left:auto;font-size:12px;padding:2px 8px;border-radius:20px;background:#13232c;color:#7fdcff}
#beh .grp .gh .tag.cus{background:#2a2412;color:#ffc24a}
#beh .grp .row{grid-template-columns:84px 1fr}
@keyframes behflash{0%{background:rgba(127,220,255,.28)}100%{background:transparent}}
#beh .row.flash{animation:behflash 1.1s ease-out;border-radius:8px}
#beh.narrow .flow{margin-left:0}
#beh.narrow .row{grid-template-columns:1fr}#beh.narrow .desc,#beh.narrow .dia{grid-column:1}
`;

let root: HTMLDivElement | null = null;
export const behaviorOpen = () => !!root;
export function closeBehavior() { root?.remove(); root = null; }

export function openBehavior(o: Opts) {
  closeBehavior();
  if (!document.getElementById('beh-css')) { const st = document.createElement('style'); st.id = 'beh-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = root = document.createElement('div'); el.id = 'beh';
  // laid out in the game's layout px, scaled to the phone like the rest of the UI
  Object.assign(el.style, { width: `${window.innerWidth / UIS}px`, height: `${window.innerHeight / UIS}px`, transform: `scale(${UIS})` });
  el.classList.toggle('narrow', window.innerWidth / UIS < 560);
  const lead = o.mechs[0];
  lead.beh = normBeh(lead.beh);
  const close = () => { closeBehavior(); o.onClose(); };
  // the preset the settings came from, so a tweak reads as "Custom, edited from X"; and which rows a preset just changed
  let base = presetName(lead.beh), flash = new Set<string>();
  const set = (b: Behavior) => { lead.beh = b; o.onChange({ ...b }); render(); flash = new Set(); };
  const render = () => {
    const m = lead, b = m.beh, name = presetName(b);
    const who = o.mechs.map(q => q.name).join(' + ');
    const pre = PRESETS.map(p => `<button class="${sameBeh(p.b, b) ? 'on' : ''}" data-a="pre" data-v="${p.name}">${p.name}<small>${p.desc.split(',')[0]}</small></button>`).join('')
      + `<button class="cus ${name === 'Custom' ? 'on' : ''}" tabindex="-1">Custom<small>${name === 'Custom' ? 'your own mix' : 'edit below'}</small></button>`;
    const fl = (k: string) => flash.has(k) ? ' flash' : '';
    const rng = RANGES.map(r => `<button class="${b.range === r.id ? 'on' : ''}" data-a="rng" data-v="${r.id}">${r.name}</button>`).join('');
    const cov = [['0', 'Off'], ['1', 'Seek cover']].map(([v, n]) => `<button class="${+b.cover === +v ? 'on' : ''}" data-a="cov" data-v="${v}">${n}</button>`).join('');
    const kite = [['0', 'Off'], ['1', 'Back off']].map(([v, n]) => `<button class="${+!!b.kite === +v ? 'on' : ''}" data-a="kite" data-v="${v}">${n}</button>`).join('');
    const fb = FALLBACKS.map(f => `<button class="${b.fallback === f.v ? 'on' : ''}" data-a="fb" data-v="${f.v}">${f.name}</button>`).join('');
    el.innerHTML = `<div class="scrim" data-a="close"></div><div class="box">
      <div class="hd"><h2>Behavior</h2><span class="who">${who}</span><button class="done" data-a="close">Done</button></div>
      <div class="row"><span class="lab"><span class="step">1</span>Profile</span><div class="seg pre">${pre}</div>
</div>
      <div class="flow"><i></i>${name === 'Custom' ? `Custom mix${base !== 'Custom' ? `, edited from ${base}` : ''}. Tap a profile to reset all four settings below.` : `${name} sets all four settings below. Change any of them to make your own.`}</div>
      <div class="grp"><div class="gh"><span class="step">2</span><b>Settings</b><span>fine-tune any of them</span><span class="tag ${name === 'Custom' ? 'cus' : ''}">${name === 'Custom' ? 'Custom' : `From ${name}`}</span></div>
      <div class="row${fl('range')}"><span class="lab">Engage at</span><div class="seg">${rng}</div>
        <div class="desc">${RANGES.find(r => r.id === b.range)!.desc}</div>${diagram(m)}</div>
      <div class="row${fl('cover')}"><span class="lab">Cover</span><div class="seg">${cov}</div>
        <div class="desc">${b.cover ? 'Stands behind barricades and wall corners where it still has a shot.' : 'Stands wherever it ends up.'}</div></div>
      <div class="row${fl('kite')}"><span class="lab">Keep distance</span><div class="seg">${kite}</div>
        <div class="desc">${b.kite ? 'Backs away from any enemy that gets inside its range setting, even while holding.' : 'Stands its ground when enemies close in.'}</div></div>
      <div class="row${fl('fallback')}"><span class="lab">Fall back</span><div class="seg">${fb}</div>
        <div class="desc">${b.fallback ? `Below ${b.fallback * 100}% armor it retreats out of every enemy's reach and stays out until you order it back in.` : 'Stays in the fight until you pull it out.'}</div></div>
      </div>
    </div>`;
  };
  // where the mech stands against its weapons' reach
  const diagram = (m: BehMech) => {
    const ws = m.weapons.filter(w => !w.off), b = m.beh;
    if (!ws.length) return '';
    const lo = Math.min(...ws.map(w => w.range)), hi = Math.max(...ws.map(w => w.range)), span = Math.max(10, hi + 1);
    const at = b.range === 'long' ? hi * 0.92 : lo * 0.9;
    const pct = (v: number) => `${(v / span) * 100}%`;
    const bars = ws.slice(0, 4).map(w => `<div class="wb"><i style="width:${pct(w.range)};background:${KC[w.kind]};opacity:${w.range >= at ? 1 : 0.3}"></i><span style="left:${pct(w.range)}">${w.short ?? SH[w.name] ?? w.name.slice(0, 3)} ${w.range}</span></div>`).join('');
    const reach = ws.filter(w => w.range >= at).length;
    const cap = b.range === 'hold' ? `Holds its spot. Shoots anything that comes within ${hi} tiles.` : `Stands about ${at.toFixed(1)} tiles off: ${reach === ws.length ? 'every weapon reaches' : `${reach} of ${ws.length} weapons reach`}.`;
    return `<div class="dia"><div class="trk"><span class="me"></span>${bars}${b.range === 'hold' ? '' : `<span class="foe" style="left:${pct(at)}"><b></b></span>`}</div><div class="cap"><span>${cap}</span><span>tiles</span></div></div>`;
  };
  el.addEventListener('click', e => {
    const t = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!t) return;
    const a = t.dataset.a!, v = t.dataset.v ?? '', b = { ...lead.beh };
    if (a === 'close') return close();
    if (a === 'pre') {
      // light up the settings the preset just changed, so it is clear it set them
      const nb = { ...PRESETS.find(p => p.name === v)!.b };
      flash = new Set((['range', 'cover', 'kite', 'fallback'] as const).filter(k => !!b[k] !== !!nb[k] || b[k] !== nb[k]));
      base = v; lead.beh = nb; o.onChange({ ...nb }); render(); flash = new Set(); return;
    }
    if (a === 'rng') b.range = v as Behavior['range'];
    else if (a === 'cov') b.cover = v === '1';
    else if (a === 'kite') b.kite = v === '1';
    else if (a === 'fb') b.fallback = +v;
    set(b);
  });
  // keep taps and swipes on the sheet away from the game underneath
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  render();
  document.body.appendChild(el);
}
