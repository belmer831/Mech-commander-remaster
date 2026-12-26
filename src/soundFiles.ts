/// <reference types="vite/client" />
// A single lazy chunk keeps the 43 individual takes editable without a request
// per file. Each missile uses its own ejection, never a prerecorded volley.
const files = import.meta.glob<string>('./assets/sfx/*.mp3', {
  eager: true, query: '?inline', import: 'default',
});

export async function decode(context: AudioContext, add: (name: string, clip: AudioBuffer) => void) {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    try {
      const data = atob(url.slice(url.indexOf(',') + 1));
      const bytes = Uint8Array.from(data, c => c.charCodeAt(0));
      const name = path.split('/').pop()!.replace(/(_[ABC])?\.mp3$/, '');
      add(name, await context.decodeAudioData(bytes.buffer));
    } catch (error) {
      console.warn('Cannot decode sound', path, error);
    }
  }));
}
