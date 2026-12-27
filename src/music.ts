import { opening } from './launch';
import { LiftAudio, type LiftPhase } from './liftAudio';
import type Phaser from 'phaser';
import type { Sim } from './sim';

const preference = 'mech-music';
function musicEnabled() {
  try { return localStorage.getItem(preference) !== 'off'; } catch { return true; }
}

const hangarURL = new URL('./assets/music/in-gear.mp3', import.meta.url).href;
const hangarSeconds = 128;
const liftURL = new URL('./assets/music/bastion-arrival.mp3', import.meta.url).href;
const patrolURL = new URL('./assets/music/vector-scout.mp3', import.meta.url).href;
const battleURL = new URL('./assets/music/vector-contact.mp3', import.meta.url).href;
type Layer = { source: AudioBufferSourceNode; gain: GainNode };

type Score = 'hangar' | 'first-contact';

class Music {
  private lift = new LiftAudio('music');
  enabled = musicEnabled();
  private manager?: Phaser.Sound.WebAudioSoundManager;
  private loading?: AbortController;
  private output?: GainNode;
  private score?: Score;
  private hangarPosition = 0;
  private panelOpen = false;
  private base?: Layer;
  private battle?: Layer;
  private battleBuffer?: AudioBuffer;
  private origin = 0;
  private lastSight = -Infinity;
  private engaged = false;
  private planning = true;
  private liftBuffer?: AudioBuffer;
  private lifting = false;

  start(manager: Phaser.Sound.BaseSoundManager, score: Score) {
    // Repairs and orientation changes recreate the hangar scene in place.
    if (score === 'hangar' && this.score === score && this.manager === manager) return;
    this.stop();
    const audio = manager as Phaser.Sound.WebAudioSoundManager;
    if (!audio.context || !audio.destination) return;
    this.manager = audio;
    this.score = score;
    this.panelOpen = false;
    this.planning = true;
    this.engaged = false;
    this.lastSight = -Infinity;
    document.addEventListener('visibilitychange', this.level);
    if (this.enabled) void this.load();
  }

  setPanelOpen(open: boolean) {
    if (this.score !== 'hangar' || this.panelOpen === open) return;
    this.panelOpen = open;
    this.level();
  }

  setEnabled(on: boolean) {
    if (this.enabled === on) return;
    this.enabled = on;
    try { localStorage.setItem(preference, on ? 'on' : 'off'); } catch { /* session only */ }
    if (!on) this.release(.04);
    else if (this.manager) {
      const ctx = this.manager.context;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      void this.load();
    }
  }

  private async load() {
    if (!this.manager || this.loading) return;
    const request = this.loading = new AbortController();
    const ctx = this.manager.context;
    const hangar = this.score === 'hangar';
    const decode = async (url: string) => {
      const r = await fetch(url, { signal: request.signal });
      if (!r.ok) throw new Error('Music HTTP ' + r.status);
      return ctx.decodeAudioData(await r.arrayBuffer());
    };
    // Keep the short reinforcement score independent of the combat download.
    if (!hangar) void decode(liftURL).then(buffer => {
      if (!request.signal.aborted) this.liftBuffer = buffer;
    }).catch(error => { if (!request.signal.aborted) console.warn('Lift music unavailable', error); });
    try {
      if (hangar && opening) await opening;
      if (request.signal.aborted) return;
      const base = await decode(hangar ? hangarURL : patrolURL);
      if (request.signal.aborted) return;
      this.output = ctx.createGain();
      this.output.gain.value = 0;
      this.output.connect(this.manager.destination);
      this.origin = ctx.currentTime + .04;
      this.base = hangar
        ? this.loop(base, hangarSeconds, this.origin, 1, this.hangarPosition)
        : this.loop(base, 48, this.origin, 1);
      this.level();
      if (hangar) return;
      // The larger combat cue never holds up the opening or the first tap.
      const battle = await decode(battleURL);
      if (request.signal.aborted) return;
      this.battleBuffer = battle;
      if (this.engaged) this.mix();
    } catch (error) {
      if (!request.signal.aborted) console.warn('Music unavailable', error);
    }
  }

  private loop(buffer: AudioBuffer, seconds: number, when: number, volume: number, offset = 0): Layer {
    const ctx = this.manager!.context;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    // Some decoders keep the MP3 encoder delay and trailing frame padding.
    source.loopStart = buffer.duration > seconds + .023 ? 1105 / 48000 : 0;
    source.loopEnd = Math.min(buffer.duration, source.loopStart + seconds);
    gain.gain.value = volume;
    source.connect(gain).connect(this.output!);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(when, source.loopStart + offset);
    return { source, gain };
  }

  // Vector Lock shares a one-second pulse at 120 bpm across both layers.
  // Use the audio clock for rhythm, simulation time for losing contact.
  update(sim: Sim, paused: boolean, phase?: LiftPhase) {
    if (this.score !== 'first-contact') return;
    const lifting = !!phase && !!this.liftBuffer && this.enabled && !paused;
    this.lift.sync(phase, !lifting, this.liftBuffer, this.manager?.destination);
    if (this.planning !== paused || this.lifting !== lifting) {
      this.lifting = lifting;
      this.planning = paused;
      this.level();
    }
    if (sim.units.some(e => e.team === 'enemy' && e.alive && !e.rise && sim.teamSees('player', e))) this.lastSight = sim.time;
    const engaged = sim.time - this.lastSight < 6;
    if (engaged === this.engaged) return;
    this.engaged = engaged;
    this.mix();
  }

  private mix() {
    if (!this.battleBuffer || !this.base) return;
    const now = this.manager!.context.currentTime;
    // Enter on the next pulse. Leave both clocks running so a new sighting
    // or a pause never replays the opening horn phrase.
    const beat = this.origin + Math.ceil(now + .025 - this.origin);
    if (!this.battle) this.battle = this.loop(this.battleBuffer, 88, beat, 0);
    const fade = this.engaged ? .34 : .95;
    this.base.gain.gain.setTargetAtTime(this.engaged ? 0 : 1, beat, fade);
    this.battle.gain.gain.setTargetAtTime(this.engaged ? 1 : 0, beat, fade);
  }

  private level = () => {
    if (!this.output) return;
    const gain = this.output.gain, now = this.output.context.currentTime;
    gain.cancelScheduledValues(now);
    if (document.hidden) gain.setValueAtTime(0, now);
    else if (this.score === 'hangar') gain.setTargetAtTime(this.panelOpen ? .36 : .44, now, .32);
    else if (this.lifting) gain.setTargetAtTime(.035, now, .16);
    else gain.setTargetAtTime(this.planning ? .29 : .49, now, .22);
  };

  private release(fade: number) {
    this.lift.pause();
    this.liftBuffer = undefined;
    this.lifting = false;
    this.loading?.abort();
    this.loading = undefined;
    if (this.output) {
      const { gain, context } = this.output;
      const now = context.currentTime;
      if (this.score === 'hangar' && this.base) {
        // Keep only the playhead between visits, not the decoded stereo track.
        this.hangarPosition = (this.hangarPosition + Math.max(0, now - this.origin)) % hangarSeconds;
      }
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + fade);
      this.base?.source.stop(now + fade);
      this.battle?.source.stop(now + fade);
    }
    this.output = this.base = this.battle = this.battleBuffer = undefined;
  }

  stop() {
    document.removeEventListener('visibilitychange', this.level);
    this.release(.45);
    this.lift.stop();
    this.manager = undefined;
    this.score = undefined;
  }
}
export const music = new Music();
