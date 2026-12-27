import type Phaser from 'phaser';
import type { Sim } from './sim';

const preference = 'mech-music';
function musicEnabled() {
  try { return localStorage.getItem(preference) !== 'off'; } catch { return true; }
}

const patrolURL = new URL('./assets/music/vector-scout.mp3', import.meta.url).href;
const battleURL = new URL('./assets/music/vector-contact.mp3', import.meta.url).href;
type Layer = { source: AudioBufferSourceNode; gain: GainNode };

// Vector Lock. Both arrangements have the same one-second pulse at 120 bpm.
// Use the audio clock for rhythm, simulation time for losing contact.
class FirstContactScore {
  enabled = musicEnabled();
  private manager?: Phaser.Sound.WebAudioSoundManager;
  private loading?: AbortController;
  private output?: GainNode;
  private patrol?: Layer;
  private battle?: Layer;
  private battleBuffer?: AudioBuffer;
  private origin = 0;
  private lastSight = -Infinity;
  private engaged = false;
  private planning = true;

  start(manager: Phaser.Sound.BaseSoundManager) {
    this.stop();
    const audio = manager as Phaser.Sound.WebAudioSoundManager;
    if (!audio.context || !audio.destination) return;
    this.manager = audio;
    this.planning = true;
    this.engaged = false;
    this.lastSight = -Infinity;
    document.addEventListener('visibilitychange', this.level);
    if (this.enabled) void this.load();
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
    const decode = async (url: string) => {
      const r = await fetch(url, { signal: request.signal });
      if (!r.ok) throw new Error('Music HTTP ' + r.status);
      return ctx.decodeAudioData(await r.arrayBuffer());
    };
    try {
      // The larger combat cue never holds up the opening or the first tap.
      const patrol = await decode(patrolURL);
      if (request.signal.aborted) return;
      this.output = ctx.createGain();
      this.output.gain.value = 0;
      this.output.connect(this.manager.destination);
      this.origin = ctx.currentTime + .04;
      this.patrol = this.loop(patrol, 48, this.origin, 1);
      this.level();
      const battle = await decode(battleURL);
      if (request.signal.aborted) return;
      this.battleBuffer = battle;
      if (this.engaged) this.mix();
    } catch (error) {
      if (!request.signal.aborted) console.warn('Music unavailable', error);
    }
  }

  private loop(buffer: AudioBuffer, seconds: number, when: number, volume: number): Layer {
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
    source.start(when, source.loopStart);
    return { source, gain };
  }

  update(sim: Sim, paused: boolean) {
    if (!this.manager) return;
    if (this.planning !== paused) {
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
    if (!this.battleBuffer || !this.patrol) return;
    const now = this.manager!.context.currentTime;
    // Enter on the next pulse. Leave both clocks running so a new sighting
    // or a pause never replays the opening horn phrase.
    const beat = this.origin + Math.ceil(now + .025 - this.origin);
    if (!this.battle) this.battle = this.loop(this.battleBuffer, 88, beat, 0);
    const fade = this.engaged ? .34 : .95;
    this.patrol.gain.gain.setTargetAtTime(this.engaged ? 0 : 1, beat, fade);
    this.battle.gain.gain.setTargetAtTime(this.engaged ? 1 : 0, beat, fade);
  }

  private level = () => {
    if (!this.output) return;
    const gain = this.output.gain, now = this.output.context.currentTime;
    gain.cancelScheduledValues(now);
    if (document.hidden) gain.setValueAtTime(0, now);
    else gain.setTargetAtTime(this.planning ? .29 : .49, now, .22);
  };

  private release(fade: number) {
    this.loading?.abort();
    this.loading = undefined;
    if (this.output) {
      const { gain, context } = this.output;
      const now = context.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + fade);
      this.patrol?.source.stop(now + fade);
      this.battle?.source.stop(now + fade);
    }
    this.output = this.patrol = this.battle = this.battleBuffer = undefined;
  }

  stop() {
    document.removeEventListener('visibilitychange', this.level);
    this.release(.45);
    this.manager = undefined;
  }
}
export const music = new FirstContactScore();
