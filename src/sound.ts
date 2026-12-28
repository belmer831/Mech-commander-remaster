import { opening } from './launch';
import { LiftAudio, type LiftPhase } from './liftAudio';
import { music } from './music';
import type Phaser from 'phaser';

export type Cue =
  | 'power_on' | 'bastion_online' | 'traverse' | 'vent' | 'shutdown'
  | 'kestrel_step' | 'warden_step' | 'bastion_step'
  | 'jump_jets' | 'landing' | 'smoke' | 'overcharge'
  | 'laser' | 'autocannon' | 'sidewinder'
  | 'armor' | 'ricochet' | 'ground' | 'detonation' | 'component' | 'reactor'
  | 'salvage' | 'select' | 'contact' | 'execute' | 'heat';

const pref = 'mech-sound-effects';
function preference() {
  try { return localStorage.getItem(pref) !== 'off'; } catch { return true; }
}
type Voice = { source: AudioBufferSourceNode; priority: number };
const gap: Partial<Record<Cue, number>> = {
  contact: 1, heat: 1.2, select: .06, power_on: .5, traverse: .33,
  detonation: .07, armor: .065, ground: .065, sidewinder: .06, reactor: .075,
};

// One mixer per game. Phaser owns the audio context, device interruption and
// focus handling. No sounds are added to the simulation or save files.
class SoundEffects {
  private lift = new LiftAudio('machinery');
  enabled = preference();
  private master?: GainNode;
  private context?: AudioContext;
  private loading = false;
  private activation = false;
  private firstTap?: { cue: 'select' | 'execute'; expires: number };
  private clips = new Map<string, AudioBuffer[]>();
  private next = new Map<Cue, number>();
  private last = new Map<Cue, number>();
  private voices = new Set<Voice>();

  init(game: Phaser.Game) {
    const manager = game.sound as Phaser.Sound.WebAudioSoundManager;
    const ctx = manager?.context;
    if (!ctx || !manager.destination || this.context) return;
    this.context = ctx;
    const master = this.master = ctx.createGain();
    master.gain.value = .82;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 5;
    limiter.ratio.value = 10;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    master.connect(limiter).connect(manager.destination);

    // Capture before a HUD panel consumes the first touch on mobile.
    const unlock = () => {
      if ((this.enabled || music.enabled) && ctx.state !== 'running' && ctx.state !== 'closed')
        void ctx.resume().catch(() => {});
    };
    const visibility = () => { if (document.hidden) this.stop(false); };
    const gestures = ['pointerdown', 'touchend', 'keydown'];
    for (const key of gestures) window.addEventListener(key, unlock, true);
    document.addEventListener('visibilitychange', visibility);
    ctx.addEventListener('statechange', this.online);
    game.events.once('destroy', () => {
      music.stop();
      this.stop();
      for (const key of gestures) window.removeEventListener(key, unlock, true);
      document.removeEventListener('visibilitychange', visibility);
      ctx.removeEventListener('statechange', this.online);
      master.disconnect(); limiter.disconnect();
      this.master = this.context = undefined;
      this.clips.clear();
    });
    if (opening) void opening.then(() => this.load());
    else this.load();
  }

  private load() {
    const ctx = this.context;
    if (!this.enabled || !ctx || this.loading || this.clips.size) return;
    this.loading = true;
    void import('./soundFiles').then(bank => bank.decode(ctx, (cue, buffer) => {
      if (this.context !== ctx) return;
      const group = this.clips.get(cue) ?? [];
      group.push(buffer);
      this.clips.set(cue, group);
      if (cue === 'power_on' || cue === this.firstTap?.cue) this.online();
    })).catch(e => console.warn('Sound effects unavailable', e))
      .finally(() => { this.loading = false; });
  }

  // A direct training link can open before any gesture unlocks the context.
  // Keep just the opening power-up and the tap that unlocks it, never combat.
  deploy() {
    this.activation = this.enabled;
    this.load();
    this.online();
  }
  private online = () => {
    if (this.context?.state !== 'running') return;
    if (this.activation && this.clips.has('power_on')) {
      this.activation = false;
      this.play('power_on', .8);
    }
    const tap = this.firstTap;
    if (tap && this.clips.has(tap.cue)) {
      this.firstTap = undefined;
      if (performance.now() < tap.expires) this.play(tap.cue);
    }
  };

  setEnabled(on: boolean) {
    if (this.enabled === on) return;
    this.enabled = on;
    try { localStorage.setItem(pref, on ? 'on' : 'off'); } catch { /* session only */ }
    if (!on) return this.stop(false);
    this.load();
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => {});
  }

  updateLift(phase: LiftPhase | undefined, paused: boolean) {
    this.lift.sync(phase, paused || !this.enabled, this.clips.get('bastion_lift')?.[0], this.master);
  }

  private engine?:{source:AudioBufferSourceNode;gain:GainNode;pan:StereoPannerNode;filter:BiquadFilterNode};
  // A short noise loop through a resonant filter. Position drives both the
  // pitch sweep and stereo image. Never run a separate wall-clock flyover.
  flyby(position?:number) {
    const c=this.context;
    if(position===undefined||position < -2.5||!c||!this.master||!this.enabled||document.hidden||c.state!=='running'){
      const e=this.engine;
      if(e){
        const now=e.gain.context.currentTime;
        e.gain.gain.setTargetAtTime(0,now,.016);
        e.source.stop(now+.07);
        this.engine=undefined;
      }
      return;
    }
    if(!this.engine){
      const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();
      const buf=c.createBuffer(1,c.sampleRate,c.sampleRate),data=buf.getChannelData(0);
      let seed=137;
      for(let i=0;i<data.length;i++){seed=seed*16807%2147483647;data[i]=seed/1073741824-1;}
      source.buffer=buf;source.loop=true;filter.type='lowpass';filter.Q.value=11;
      gain.gain.value=0;
      source.connect(filter).connect(gain).connect(pan).connect(this.master);
      source.start();this.engine={source,gain,pan,filter};
    }
    const {gain,filter,pan}=this.engine,t=c.currentTime,pass=Math.tanh(position*2);
    filter.frequency.setTargetAtTime(530-210*pass,t,.09);
    pan.pan.setTargetAtTime(.75*pass,t,.045);
    gain.gain.setTargetAtTime(.33/(1+3*position*position),t,.06);
  }

  stop(resetLift = true) {
    this.flyby();
    if (resetLift) this.lift.stop(); else this.lift.pause();
    this.activation = false;
    this.firstTap = undefined;
    for (const { source } of this.voices) source.stop();
    this.voices.clear();
    this.last.clear();
  }

  play(cue: Cue, gain = 1, pan = 0, offset = 0, duration?: number) {
    const ctx = this.context, clips = this.clips.get(cue);
    if (!this.enabled || !ctx || !this.master || document.hidden) return;
    if (!clips?.length || ctx.state !== 'running') {
      if (cue === 'select' || cue === 'execute') this.firstTap = { cue, expires: performance.now() + 300 };
      return;
    }
    const now = ctx.currentTime;
    if (now - (this.last.get(cue) ?? -Infinity) < (gap[cue] ?? .035)) return;
    const priority = cue === 'bastion_online' ? 4
      : cue === 'salvage' || cue === 'power_on' || cue === 'reactor' || cue === 'contact' || cue === 'heat' || cue === 'shutdown' ? 3
      : cue.endsWith('_step') || cue === 'traverse' ? 0 : gain < .45 ? 1 : 2;
    // Reserve room for alerts, direct fire and a dying reactor in a busy fight.
    if (this.voices.size >= 12) {
      let victim: Voice | undefined;
      for (const v of this.voices)
        if (v.priority < (victim?.priority ?? priority)) victim = v;
      if (!victim) return;
      victim.source.stop();
      this.voices.delete(victim);
    }
    const index = (this.next.get(cue) ?? 0) % clips.length;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = clips[index];
    source.connect(level);
    level.gain.value = gain;
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      level.connect(stereo).connect(this.master);
    } else level.connect(this.master);
    const voice = { source, priority };
    source.onended = () => { this.voices.delete(voice); source.disconnect(); level.disconnect(); };
    if (duration) {
      level.gain.setValueAtTime(gain, now + duration - .008);
      level.gain.linearRampToValueAtTime(0, now + duration);
    }
    source.start(now, offset, duration ?? source.buffer.duration - offset);
    this.voices.add(voice);
    this.last.set(cue, now);
    this.next.set(cue, index + 1);
  }
}
export const sfx = new SoundEffects();
