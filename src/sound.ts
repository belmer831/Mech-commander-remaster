import { PC14 } from './items';
import { scanSignal } from './tankSight';
import { opening } from './launch';
import { LiftAudio, type LiftPhase } from './liftAudio';
import { music } from './music';
import { watchAudio } from './audioRecovery';
import { WardenRadio, type WardenCall } from './wardenRadio';
import type Phaser from 'phaser';

export type Cue =
  | 'power_on' | 'bastion_online' | 'bastion_lift' | 'traverse' | 'vent' | 'shutdown'
  | 'kestrel_step' | 'warden_step' | 'bastion_step'
  | 'jump_jets' | 'landing' | 'smoke' | 'overcharge'
  | 'pc_blast' | 'pc_arc' | 'pc_charge'
  | 'laser' | 'autocannon' | 'heavy_cannon' | 'sidewinder'
  | 'armor' | 'ricochet' | 'ground' | 'detonation' | 'component' | 'reactor'
  | 'refit' | 'salvage' | 'select' | 'contact' | 'execute' | 'heat';

const pref = 'mech-sound-effects';
function preference() {
  try { return localStorage.getItem(pref) !== 'off'; } catch { return true; }
}
type Voice = { source: AudioBufferSourceNode; priority: number };
const gap: Partial<Record<Cue, number>> = {
  contact: 1, heat: 1.2, select: .06, refit: 0, power_on: .5, traverse: .33,
  detonation: .07, armor: .065, ground: .065, sidewinder: .06, reactor: .075,
};

// One mixer per game. Keep decoded clips when the phone replaces the device.
class SoundEffects {
  private lift = new LiftAudio('machinery');
  enabled = preference();
  private master?: GainNode;
  private radio?: WardenRadio;
  private context?: AudioContext;
  private loading?: AbortController;
  private decoded = new Set<string>();
  private complete = false;
  private away = false;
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
    let disconnect = this.connect(manager);
    const dispose = watchAudio(manager, {
      enabled: () => this.enabled || music.enabled,
      online: this.online,
      hide: () => {
        this.away = true;
        this.stop(false);
        this.cancelLoad();
        music.hide();
      },
      connect: () => {
        disconnect();
        disconnect = this.connect(manager);
      },
      show: () => {
        this.away = false;
        music.show();
        if (!opening) this.load();
        this.online();
      },
    });
    game.events.once('destroy', () => {
      dispose();
      music.stop();
      this.stop();
      this.cancelLoad();
      disconnect();
      this.master = this.context = undefined;
      this.clips.clear();
      this.scans.clear();
      this.decoded.clear();
      this.complete = false;
    });
    if (opening) void opening.then(() => this.load());
    else this.load();
  }

  private connect(manager: Phaser.Sound.WebAudioSoundManager) {
    const ctx = this.context = manager.context;
    const master = this.master = ctx.createGain();
    master.gain.value = .82;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 5;
    limiter.ratio.value = 10;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    master.connect(limiter).connect(manager.destination);
    // Keep speech centered and independent of the combat voice limit.
    this.radio = new WardenRadio(limiter, active => {
      master.gain.setTargetAtTime(active ? .34 : .82, ctx.currentTime, active ? .04 : .18);
      music.setRadio(active);
    });
    return () => {
      this.radio?.stop();
      this.radio = undefined;
      master.disconnect();
      limiter.disconnect();
    };
  }

  warden(call: WardenCall) {
    if (this.enabled && !this.away && !document.hidden) this.radio?.call(call);
  }

  private cancelLoad() {
    this.loading?.abort();
    this.loading = undefined;
  }

  private load() {
    const ctx = this.context;
    if (!this.enabled || !ctx || this.loading || this.complete || this.away || document.hidden) return;
    const request = this.loading = new AbortController();
    void import('./soundFiles').then(bank => bank.decode(ctx, this.decoded, request.signal, (cue, buffer) => {
      const group = this.clips.get(cue) ?? [];
      group.push(buffer);
      this.clips.set(cue, group);
      if (cue === 'power_on' || cue === this.firstTap?.cue) this.online();
      // Pair decoded takes once. One spatial voice keeps both layers on the same tick.
      if (cue==='autocannon' || cue==='detonation') {
        const cracks=this.clips.get('autocannon'), booms=this.clips.get('detonation');
        const shots=this.clips.get('heavy_cannon')??[];
        if(cracks && booms && shots.length<Math.min(cracks.length,booms.length)) {
          shots.push(bank.heavyReport(ctx,cracks[shots.length],booms[shots.length]));
          this.clips.set('heavy_cannon',shots);
        }
      }
    })).then(complete => {
      if (!request.signal.aborted) this.complete = complete;
    }).catch(e => console.warn('Sound effects unavailable', e))
      .finally(() => { if (this.loading === request) this.loading = undefined; });
  }

  // A direct training link can open before any gesture unlocks the context.
  // Keep just the opening power-up and the tap that unlocks it, never combat.
  deploy() {
    this.activation = this.enabled;
    this.load();
    this.online();
  }
  private online = () => {
    if (this.away || document.hidden || this.context?.state !== 'running') return;
    this.radio?.online();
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
    const ctx = this.context;
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
  }

  updateLift(phase: LiftPhase | undefined, paused: boolean) {
    this.lift.sync(phase, paused || this.away || !this.enabled, this.clips.get('bastion_lift')?.[0], this.master);
  }

  private scans = new Map<boolean,AudioBuffer>();
  syncScan(offset:number|undefined, locked:boolean, rate:number) {
    const ctx=this.context;
    let buffer=this.scans.get(locked);
    if(!buffer && ctx && offset!==undefined && this.enabled && rate>0) {
      buffer=scanSignal(ctx,locked);
      this.scans.set(locked,buffer);
    }
    this.syncPhase('h1e',offset,rate,buffer);
  }

  // Follow the visible PC-14's actual simulation cursor
  // instead of allowing the audio clock to complete a cancelled/paused charge.
  private phases = new Map<string,{source:AudioBufferSourceNode; gain:GainNode; start:number; rate:number; offset:number}>();
  syncPhase(cue:'pc_charge'|'pc_arc'|'siren'|'h1e', offset:number|undefined, rate:number, buffer?:AudioBuffer) {
    const ctx=this.context, clip=buffer??this.clips.get(cue)?.[0], master=this.master, old=this.phases.get(cue);
    // Map both the playback cursor and rate to the recording, including resumes.
    if(cue==='pc_charge' && clip && offset!==undefined) {
      const stretch=clip.duration/PC14.charge;
      offset*=stretch;
      rate*=stretch;
    }
    const audible=this.enabled && !this.away && ctx?.state==='running' && !document.hidden && master && clip &&
      offset!==undefined && offset>=0 && offset<clip.duration && rate>0;
    if(old) {
      const time=old.gain.context.currentTime;
      if(audible && old.source.buffer===clip && old.rate===rate && Math.abs(offset!-old.offset-(time-old.start)*rate)<.10)return;
      old.gain.gain.cancelScheduledValues(time);
      old.gain.gain.setTargetAtTime(0,time,.009);
      old.source.stop(time+.043);
      this.phases.delete(cue);
    }
    if(!audible || !ctx || !clip || !master || offset===undefined) return;
    const start=ctx.currentTime, source=ctx.createBufferSource(), gain=ctx.createGain();
    source.buffer=clip; source.playbackRate.value=rate;
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(cue==='pc_charge'?.52:cue==='siren'?.97:.76,start+.02);
    source.connect(gain).connect(master);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(start,offset);
    this.phases.set(cue,{source,gain,rate,start,offset});
  }

  private engine?:{source:AudioBufferSourceNode;gain:GainNode;pan:StereoPannerNode;filter:BiquadFilterNode};
  // A short noise loop through a resonant filter. Position drives both the
  // pitch sweep and stereo image. Never run a separate wall-clock flyover.
  flyby(position?:number) {
    const c=this.context;
    if(position===undefined||position < -2.5||!c||!this.master||!this.enabled||this.away||document.hidden||c.state!=='running'){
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

  // A second swap takes over the tool sound instead of stacking motors.
  private tool?: {source:AudioBufferSourceNode; level:GainNode};
  refit(install:boolean) {
    if (this.tool) {
      const {source,level}=this.tool, now=level.context.currentTime;
      level.gain.setTargetAtTime(0,now,.009);
      source.stop(now+.04);
      this.tool=undefined;
    }
    if (install) this.play('refit');
  }

  stop(resetLift = true) {
    this.radio?.stop();
    this.tool=undefined;
    this.flyby();
    this.syncPhase('pc_charge',undefined,0);
    this.syncPhase('pc_arc',undefined,0);
    this.syncPhase('siren',undefined,0);
    this.syncPhase('h1e',undefined,0);
    if (resetLift) this.lift.stop(); else this.lift.pause();
    this.activation = false;
    this.firstTap = undefined;
    for (const { source } of this.voices) source.stop();
    this.voices.clear();
    this.last.clear();
  }

  play(cue: Cue, gain = 1, pan = 0, offset = 0, duration?: number) {
    if (cue==='heavy_cannon' && !this.clips.has(cue)) cue='autocannon';
    const ctx = this.context, clips = this.clips.get(cue);
    if (!this.enabled || !ctx || !this.master || this.away || document.hidden) return;
    if (!clips?.length || ctx.state !== 'running') {
      if (cue === 'select' || cue === 'execute') this.firstTap = { cue, expires: performance.now() + 300 };
      return;
    }
    const now = ctx.currentTime;
    if (now - (this.last.get(cue) ?? -Infinity) < (gap[cue] ?? .035)) return;
    const priority = cue === 'bastion_online' || cue === 'pc_blast' || cue==='heavy_cannon' ? 4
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
    if (cue==='refit') this.tool={source,level};
    const voice = { source, priority };
    source.onended = () => {
      if (this.tool?.source===source) this.tool=undefined;
      this.voices.delete(voice); source.disconnect(); level.disconnect();
    };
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
