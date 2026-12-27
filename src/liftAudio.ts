export type LiftPhase = 'doors' | 'ascent' | 'lock';
type Region = { start: number; loop?: [number, number] };

// Regions in seconds. Keep the hatch and lock impacts outside the loops.
// Only sustained sounds repeat when the simulation slows.
const machinery: Record<LiftPhase, Region> = {
  doors: { start: 0, loop: [1.13, 2.26] },
  ascent: { start: 2.26, loop: [4.5, 7.94] },
  lock: { start: 7.94 },
};
const music: Record<LiftPhase, Region> = {
  doors: { start: 0, loop: [.33, 2.33] },
  ascent: { start: 2.33, loop: [3.98, 7.98] },
  lock: { start: 7.98 },
};

// Follow the animation at phase changes. The audio clock runs uninterrupted
// between them, preserving pitch even at half speed or on a slow device.
export class LiftAudio {
  private playing?: { source: AudioBufferSourceNode; level: GainNode; start: number };
  private phase?: LiftPhase;
  private offset = 0;

  constructor(private part: 'music' | 'machinery') {}

  sync(phase: LiftPhase | undefined, paused: boolean, buffer?: AudioBuffer, bus?: AudioNode) {
    if (phase !== this.phase) {
      this.stop();
      this.phase = phase;
    }
    if (!phase) return;
    if (paused || !buffer || !bus || bus.context.state !== 'running' || document.hidden) {
      this.pause();
      return;
    }
    if (this.playing) return;
    const region = (this.part === 'music' ? music : machinery)[phase];
    const ctx = bus.context, now = ctx.currentTime;
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = buffer;
    let offset = region.start + this.offset;
    if (region.loop) {
      const [start, end] = region.loop;
      source.loop = true;
      source.loopStart = start;
      source.loopEnd = end;
      if (offset >= end) offset = start + (offset - start) % (end - start);
    } else if (offset >= buffer.duration) return;
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(this.part === 'music' ? .49 : .92, now + .018);
    source.connect(level).connect(bus);
    source.onended = () => { source.disconnect(); level.disconnect(); };
    source.start(now, offset);
    this.playing = { source, level, start: now };
  }

  pause() {
    if (!this.playing) return;
    const { source, level, start } = this.playing, now = level.context.currentTime;
    this.offset += now - start;
    this.playing = undefined;
    level.gain.cancelScheduledValues(now);
    level.gain.setTargetAtTime(0, now, .009);
    source.stop(now + .05);
  }

  stop() {
    this.pause();
    this.phase = undefined;
    this.offset = 0;
  }
}
