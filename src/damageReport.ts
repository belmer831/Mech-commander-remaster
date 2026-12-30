import type Phaser from 'phaser';
import type { Actor, HitHow, HitLog, Sim } from './sim';
import { RELAY_BASE, RELAY_TEXTURE } from './radarArt';
import { SPR } from './art';
// "Break it down": damage dealt (up) and taken (down) over the fight, in bars of a few seconds each. The bar picked is
// broken down underneath: who did the damage, against whom, how it landed and how much. Opens on top of the end screen.

const BARS = 24; // at most this many bars, so each stays wide enough to tap on a phone
const WIDTHS = [2, 4, 5, 8, 10, 15, 20, 30, 60, 120, 300];
const HOW: Record<HitHow, string> = { gunship:'Twin autocannons', behind: 'From behind', cover: 'In cover', open: 'In the open', jump: 'Jump landing', blast: 'Explosion', air:'Bombing run', fire: 'Burning fuel' };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const num = (n: number) => Math.round(n).toLocaleString('en-US');
const sum = (l: { n: number }[]) => l.reduce((a, h) => a + h.n, 0);
const typeOf = (a: Actor) => a.kind==='roost'?'Launch facility':a.kind === 'air' ? a.name.startsWith('H3')?'Gunship':'Strike drone' : a.kind === 'mech' ? `${a.cls} mech` : a.kind === 'tank' ? 'Vehicle' : a.kind === 'radar' ? 'Support' : a.kind === 'turret' ? 'Emplacement' : a.team === 'player' ? 'Set off by you' : 'Set off by the enemy';

export interface Row { by: Actor; to: string; how: string; n: number }
// hits added up per attacker and target (whole fight: per attacker), biggest first. The numbers shown add up to the total shown.
export function rows(hits: HitLog[], whole = false): Row[] {
  const m = new Map<string, { by: Actor; to: Set<string>; how: Set<HitHow>; n: number }>();
  for (const h of hits) {
    const k = h.by.name + (whole ? '' : '>' + h.to.name), g = m.get(k) ?? { by: h.by, to: new Set<string>(), how: new Set<HitHow>(), n: 0 };
    g.n += h.n; g.to.add(h.to.name); g.how.add(h.how); m.set(k, g);
  }
  const list = [...m.values()].sort((a, b) => b.n - a.n), shown = list.map(g => Math.floor(g.n));
  let left = Math.round(sum(hits)) - shown.reduce((a, n) => a + n, 0);
  for (const i of list.map((_, i) => i).sort((a, b) => (list[b].n % 1) - (list[a].n % 1))) if (left > 0) { shown[i]++; left--; }
  return list.map((g, i) => ({ by: g.by, n: shown[i], to: g.to.size > 2 ? `${g.to.size} targets` : [...g.to].join(', '), how: g.how.size > 2 ? 'Several ways' : [...g.how].map((h, j) => j ? HOW[h].toLowerCase() : HOW[h]).join(', ') }));
}
// how long a bar lasts, and how many there are, for a fight this long
export function binning(time: number) {
  const w = WIDTHS.find(w => time / w <= BARS) ?? Math.ceil(time / BARS);
  return { w, n: Math.max(1, Math.ceil(time / w)) };
}

// a unit's own sprite, cropped to a small square picture
const icons = new Map<string, string>();
export function unitIcon(tex: Phaser.Textures.TextureManager, a: Actor): string {
  const key = `${a.team}_${a.kind}`, had = icons.get(key); if (had !== undefined) return had;
  const layers = a.kind === 'mech' ? [`legs_${a.team}_1`, `torso_${a.team}_1`] : a.kind === 'tank' ? ['hull_1', 'tturret_1'] : a.kind === 'turret' ? ['tbase', 'tgun_2'] : a.kind==='radar' ? [RELAY_TEXTURE] : [];
  if (!layers.length || !layers.every(k => tex.exists(k))) return '';
  const c = document.createElement('canvas'), S = 96, mid = a.kind === 'radar' ? 80 : a.kind === 'mech' ? 74 : 90, half = a.kind === 'mech' ? 46 : 38; c.width = c.height = S;
  const x = c.getContext('2d'); if (!x) return '';
  if(a.kind==='radar') for(const i of [RELAY_BASE,0]) {
    const f=tex.getFrame(RELAY_TEXTURE,i);
    x.drawImage(f.source.image as HTMLImageElement,f.cutX+SPR/2-half,f.cutY+mid-half,half*2,half*2,0,0,S,S);
  }
  else for (const k of layers) { const src = tex.get(k).getSourceImage() as HTMLCanvasElement, f = src.width / SPR; x.drawImage(src, (SPR / 2 - half) * f, (mid - half) * f, half * 2 * f, half * 2 * f, 0, 0, S, S); }
  let url = ''; try { url = c.toDataURL(); } catch { /* no picture then */ }
  icons.set(key, url); return url;
}

const ARROW = (d: string) => `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const CROSS = 'M-3.500 -3.500L3.500 3.500M3.500 -3.500L-3.500 3.500';

export function showBreakdown(sim: Sim, icon: (a: Actor) => string) {
  const host = document.getElementById('sbx'); if (!host) return;
  host.querySelector('#dmg')?.remove();
  const time = Math.max(sim.endTime || sim.time, ...sim.log.map(h => h.s + 0.01), 1), { w: step, n: N } = binning(time);
  const taken = sim.log.filter(h => h.to.team === 'player'), dealt = sim.log.filter(h => h.to.team !== 'player');
  const inBar = (l: HitLog[], i: number) => l.filter(h => Math.min(N - 1, Math.floor(h.s / step)) === i);
  const T = Array.from({ length: N }, (_, i) => rows(inBar(taken, i))), D = Array.from({ length: N }, (_, i) => rows(inBar(dealt, i)));
  const lost = Array.from({ length: N }, (_, i) => sim.losses.filter(l => Math.min(N - 1, Math.floor(l.s / step)) === i));
  const maxT = Math.max(...T.map(sum)), maxD = Math.max(...D.map(sum));
  // opens on the bar where the squad was hurt most
  let pick = maxT > 0 ? T.findIndex(r => sum(r) === maxT) : D.findIndex(r => sum(r) === maxD);

  const el = document.createElement('div'); el.id = 'dmg';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Damage over the fight');
  el.innerHTML = `<div class="in">
    <header><button data-d="back" aria-label="Back to the report">${ARROW('M12.5 4L6.5 10l6 6')}</button><h2>Break it down</h2><span>Damage ratio <b>${sim.taken ? (sim.dealt / sim.taken).toFixed(1) + '×' : sim.dealt ? 'Clean' : '–'}</b></span></header>
    <div class="key"><span><i class="d"></i>You dealt ${num(sim.dealt)}</span><span><i class="t"></i>You took ${num(sim.taken)}</span><span class="x"><svg width="11" height="11" viewBox="-5.5 -5.5 11 11" aria-hidden="true"><path d="${CROSS}"/></svg>kill</span></div>
    <div class="graph"></div>
    <div class="when"><div aria-live="polite"><b></b><small></small></div><button data-d="all">Whole fight</button><button class="sq" data-d="prev" aria-label="Earlier bar">${ARROW('M12.5 4L6.5 10l6 6')}</button><button class="sq" data-d="next" aria-label="Later bar">${ARROW('M7.5 4l6 6-6 6')}</button></div>
    <div class="lists"></div></div>`;
  host.appendChild(el);
  const q = <E extends HTMLElement>(s: string) => el.querySelector<E>(s)!, plot = q('.graph');

  const chart = () => {
    const W = plot.clientWidth, H = plot.clientHeight; if (!W || !H) return;
    const top = 18, foot = 18, room = H - top - foot - 14, k = room / Math.max(1, maxD + maxT), zero = top + maxD * k + 1, pw = W / N, gap = pw > 9 ? 2 : 1;
    let s = pick >= 0 ? `<rect class="band" x="${pick * pw}" y="0" width="${pw}" height="${H - foot}" rx="3"/>` : '';
    for (let i = 0; i < N; i++) for (const [cls, r, dir] of [['d', D[i], -1], ['t', T[i], 1]] as const) {
      // the bar picked shows one piece per line of its table, the biggest nearest the middle line
      const segs = i === pick ? r.map(x => x.n) : [sum(r)]; let y = zero + dir;
      segs.forEach((n, j) => {
        if (!n) return;
        const full = n * k, h = Math.max(1, full - (j < segs.length - 1 ? 1.5 : 0));
        s += `<rect class="${cls}${pick < 0 || i === pick ? ' on' : ''}" x="${i * pw + gap / 2}" y="${dir < 0 ? y - h : y}" width="${pw - gap}" height="${h}" rx="${Math.min(2, h / 2)}"/>`; y += dir * full;
      });
    }
    s += `<path class="zero" d="M0 ${zero}H${W}"/>`;
    lost.forEach((l, i) => {
      const x = (i + 0.5) * pw;
      if (l.some(o => o.team === 'enemy')) s += `<path class="kill" transform="translate(${x} 8)" d="${CROSS}"/>`;
      if (l.some(o => o.team === 'player')) s += `<path class="kill own" transform="translate(${x} ${H - foot - 7})" d="${CROSS}"/>`;
    });
    // a time under every whole minute (or two, five...), kept clear of the end time
    const tick = [15, 30, 60, 120, 300, 600].find(t => time / t <= 5) ?? 1200, span = N * step;
    for (let t = 0; t < time; t += tick) { const x = t / span * W; if (x < W - 64) s += `<text x="${x}" y="${H - 3}"${t ? ' text-anchor="middle"' : ''}>${clock(t)}</text>`; }
    s += `<text x="${W}" y="${H - 3}" text-anchor="end">${clock(time)}</text>`;
    plot.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Damage dealt above the line and taken below it, ${step} seconds a bar">${s}</svg>`;
  };
  const table = (title: string, cls: string, r: Row[]) => !r.length ? '' : `<section><h3><i class="${cls}"></i>${title}<b>${num(sum(r))}</b></h3>
    <table><thead><tr><th scope="col">Who</th><th scope="col">Against</th><th scope="col">Damage</th></tr></thead><tbody>${r.map(x => {
      const src = icon(x.by);
      return `<tr><th scope="row"><div><span class="pic">${src ? `<img src="${src}" alt="">` : '<i class="flame"></i>'}</span><span>${esc(x.by.name)}<small>${esc(typeOf(x.by))}</small></span></div></th><td>${esc(x.to)}<small>${x.how}</small></td><td>${num(x.n)}</td></tr>`;
    }).join('')}</tbody></table></section>`;
  const draw = () => {
    const all = pick < 0, t = all ? rows(taken, true) : T[pick], d = all ? rows(dealt, true) : D[pick];
    q('.when b').textContent = all ? `0:00 to ${clock(time)}` : `${clock(pick * step)} to ${clock(Math.min(time, (pick + 1) * step))}`;
    q('.when small').textContent = all ? 'Everything added up' : lost[pick].map(l => `${l.name} ${l.team === 'player' ? 'lost' : 'destroyed'}`).join(', ') || 'Tap or slide on the chart';
    q('[data-d="all"]').setAttribute('aria-pressed', String(all));
    q<HTMLButtonElement>('[data-d="prev"]').disabled = pick === 0; q<HTMLButtonElement>('[data-d="next"]').disabled = pick === N - 1;
    q('.lists').innerHTML = table('Damage you took', 't', t) + table('Damage you dealt', 'd', d) || `<p>No damage in these ${step} seconds.</p>`;
    q('.lists').scrollTop = 0; chart();
  };
  const go = (i: number) => { if (i !== pick) { pick = i; draw(); } };
  const at = (e: PointerEvent) => { const r = plot.getBoundingClientRect(); return Math.min(N - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * N))); };
  plot.addEventListener('pointerdown', e => { try { plot.setPointerCapture(e.pointerId); } catch { /* the slide just ends at the edge */ } go(at(e)); });
  plot.addEventListener('pointermove', e => { if (e.buttons) go(at(e)); });
  let last = pick; // the bar to come back to from the whole fight
  el.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.d; if (!a) return;
    e.stopPropagation();
    if (a === 'back') { ro.disconnect(); el.remove(); host.querySelector<HTMLElement>('[data-b="breakdown"]')?.focus(); }
    else if (a === 'all') { if (pick >= 0) { last = pick; go(-1); } else go(last); }
    else if (pick < 0) go(last);
    else go(Math.min(N - 1, Math.max(0, pick + (a === 'prev' ? -1 : 1))));
  });
  const ro = new ResizeObserver(() => { if (el.isConnected) chart(); else ro.disconnect(); });
  ro.observe(plot); draw(); q('[data-d="back"]').focus({ preventScroll: true });
}
