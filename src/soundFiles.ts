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
