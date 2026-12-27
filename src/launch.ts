// Give the opening model first use of the connection. Never block sound
// on a missing model, a hidden bay or a device without WebGL 2.
let release: (() => void) | undefined;
let timeout: number;
export let opening: Promise<void> | undefined;
export function prioritizeBay() {
  opening = new Promise<void>(resolve => { release = resolve; });
  timeout = window.setTimeout(bayReady, 1800);
}
export function bayReady() {
  if (!release) return;
  clearTimeout(timeout);
  release();
  release = opening = undefined;
}
