/// <reference types="vite/client" />
// A single lazy chunk keeps individual takes editable without a request
// per file. Each missile uses its own ejection, never a prerecorded volley.
const files = import.meta.glob<string>('./assets/sfx/*.mp3', {
  eager: true, query: '?inline', import: 'default',
});

export async function decode(context: AudioContext, decoded: Set<string>, signal: AbortSignal,
  add: (name: string, clip: AudioBuffer) => void) {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    if (signal.aborted || decoded.has(path)) return;
    try {
      const data = atob(url.slice(url.indexOf(',') + 1));
      const bytes = Uint8Array.from(data, c => c.charCodeAt(0));
      const name = path.split('/').pop()!.replace(/(_[ABC])?\.mp3$/, '');
      const clip = await context.decodeAudioData(bytes.buffer);
      if (signal.aborted) return;
      decoded.add(path);
      add(name, clip);
    } catch (error) {
      if (!signal.aborted) console.warn('Cannot decode sound', path, error);
    }
  }));
  return decoded.size === Object.keys(files).length;
}

// Preserve the short metal crack, then bring in the lower pressure wave and
// one quiet street reflection. Both source buffers are decoded at the context rate.
export function heavyReport(ctx:AudioContext, crack:AudioBuffer, boom:AudioBuffer) {
  const rate=ctx.sampleRate;
  const length=Math.ceil(Math.max(crack.length/.91,boom.length/.66+rate*.114));
  const out=ctx.createBuffer(1,length,rate), samples=out.getChannelData(0);
  const layer=(buffer:AudioBuffer,pitch:number,delay:number,gain:number)=>{
    const src=buffer.getChannelData(0);
    for(let i=Math.round(delay*rate),x=0;i<length && x<src.length-1;i++,x+=pitch) {
      const j=Math.floor(x);
      samples[i]+=gain*(src[j]+(src[j+1]-src[j])*(x-j));
    }
  };
  layer(crack,.91,0,.98);
  layer(boom,.66,.012,.89);
  layer(boom,.71,.114,.22);
  for(let i=0;i<length;i++) samples[i]=Math.tanh(samples[i]*1.5);
  return out;
}
