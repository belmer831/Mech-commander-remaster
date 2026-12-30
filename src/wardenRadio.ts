// Separate URLs keep the rescue dialogue out of the shared effects bank.
const calls = {
  bridge: new URL('./assets/radio/warden-bridge.mp3', import.meta.url).href,
  ruins: new URL('./assets/radio/warden-ruins.mp3', import.meta.url).href,
};
export type WardenCall = keyof typeof calls;

// Only one transmission can own the channel. Fetching, decoding and the
// first mobile audio unlock can finish in any order.
export class WardenRadio {
  private pending?: WardenCall;
  private source?: AudioBufferSourceNode;
  private buffers = new Map<WardenCall, AudioBuffer>();
  private requests = new Map<WardenCall, AbortController>();

  constructor(private output: AudioNode, private duck: (active: boolean) => void) {}

  call(name: WardenCall) {
    this.pending = name;
    this.online();
    // Warm the rescue response during the briefing, never during game startup.
    for (const key of Object.keys(calls) as WardenCall[]) {
      if (!this.buffers.has(key) && !this.requests.has(key)) void this.load(key);
    }
  }

  private async load(name: WardenCall) {
    const request = new AbortController();
    this.requests.set(name, request);
    try {
      const r = await fetch(calls[name], { signal: request.signal });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const clip = await this.output.context.decodeAudioData(await r.arrayBuffer());
      if (request.signal.aborted) return;
      this.buffers.set(name, clip);
      this.online();
    } catch (error) {
      if (!request.signal.aborted) console.warn('Warden radio unavailable', name, error);
    } finally {
      if (this.requests.get(name) === request) this.requests.delete(name);
    }
  }

  online() {
    const ctx = this.output.context;
    if (!this.pending || ctx.state !== 'running' || document.hidden) return;
    const clip = this.buffers.get(this.pending);
    if (!clip) return;
    this.pending = undefined;
    this.source?.stop();
    const source = this.source = ctx.createBufferSource();
    source.buffer = clip;
    source.connect(this.output);
    source.onended = () => {
      source.disconnect();
      if (this.source !== source) return;
      this.source = undefined;
      this.duck(false);
    };
    this.duck(true);
    source.start();
  }

  stop() {
    this.pending = undefined;
    for (const request of this.requests.values()) request.abort();
    this.requests.clear();
    if (this.source) {
      this.source.stop();
      this.source = undefined;
      this.duck(false);
    }
  }
}
