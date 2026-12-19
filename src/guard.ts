// One uncaught error inside a frame stops Phaser's animation loop for good (it only asks for the next frame after the
// current one returns), which looks like a frozen game until the app is reopened. Each scene's update runs through this
// instead: the error is logged and kept (newest first, in localStorage) so it can be read back from the debug menu, the
// player gets a short notice, and the game carries on with the next frame.
const KEY = 'mc_errors';
let shown = 0;
export function lastErrors(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}
export function guard(where: string, fn: () => void, notify?: (msg: string) => void) {
  try { fn(); } catch (e) {
    const err = e as Error, msg = `${where}: ${err?.message ?? e}`;
    console.error(msg, err);
    try {
      const list = lastErrors();
      if (list[0]?.split('\n')[0] !== msg) localStorage.setItem(KEY, JSON.stringify([`${msg}\n${(err?.stack ?? '').split('\n').slice(0, 6).join('\n')}`, ...list].slice(0, 5)));
    } catch { /* storage full or blocked: the console still has it */ }
    // a bug that throws every frame would flood the screen, so the notice shows at most once every few seconds
    const now = Date.now();
    if (notify && now - shown > 5000) { shown = now; notify('Something went wrong, but the game kept going. Debug menu > Last error shows what.'); }
  }
}
