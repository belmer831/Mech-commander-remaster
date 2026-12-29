import type Phaser from 'phaser';

// Phaser owns the Web Audio context and handles normal focus changes. A phone
// can restore the page before the audio device is ready, even leaving resume()
// pending. Verify progress on the audio clock, independent of the game loop.
export function watchAudio(manager: Phaser.Sound.WebAudioSoundManager, hooks: {
  enabled(): boolean;
  hide(): void;
  show(): void;
  connect(): void;
  online(): void;
}) {
  let ctx = manager.context;
  let away = document.hidden, played = ctx.state === 'running';
  let timer = 0, stalledAt: number | undefined;
  const visible = () => !away && !document.hidden;
  const resume = () => {
    if (visible() && hooks.enabled() && ctx.state !== 'running' && ctx.state !== 'closed')
      void ctx.resume().catch(() => {}); // A gesture may still be required.
  };
  const check = (retry = true) => {
    if (timer || !played || !visible() || !hooks.enabled()) return;
    const start = ctx.currentTime;
    timer = window.setTimeout(() => {
      timer = 0;
      if (!visible() || !hooks.enabled()) return;
      if (ctx.state === 'running' && ctx.currentTime > start) {
        stalledAt = undefined;
        return;
      }
      if (!retry || ctx.state === 'closed') {
        stalledAt = ctx.currentTime;
        return;
      }
      // The first wake may have raced the OS. Only cycle a stalled device.
      const device = ctx;
      void device.suspend().catch(() => {}).then(() => {
        if (device === ctx) resume();
      });
      check(false);
    }, retry ? 350 : 750);
  };
  const state = () => {
    if (ctx.state === 'running') {
      played = true;
      if (visible()) hooks.online();
    } else if (!manager.gameLostFocus) check();
  };
  const cancel = () => {
    clearTimeout(timer);
    timer = 0;
    stalledAt = undefined;
  };
  const hide = () => {
    if (away) return;
    away = true;
    cancel();
    hooks.hide();
  };
  const show = () => {
    if (document.hidden) return;
    away = false;
    resume();
    hooks.show();
    check();
  };
  const visibility = () => document.hidden ? hide() : show();
  const gesture = () => {
    if (!visible() || !hooks.enabled()) return;
    // Only replace a previously unlocked device that is still stuck after
    // both checks. The new context must be created inside the real gesture.
    if (ctx.state === 'closed' || (stalledAt !== undefined && ctx.currentTime === stalledAt)) {
      let next: AudioContext;
      try { next = new AudioContext(); } catch { resume(); return; }
      cancel();
      ctx.removeEventListener('statechange', state);
      hooks.hide();
      const { mute, volume } = manager;
      // Phaser closes the old context itself. Avoid closing it twice.
      if (ctx.state === 'closed') Object.assign(manager, { context: null });
      manager.setAudioContext(next);
      manager.mute = mute;
      manager.volume = volume;
      ctx = next;
      played = ctx.state === 'running';
      ctx.addEventListener('statechange', state);
      hooks.connect();
      hooks.show();
    }
    stalledAt = undefined;
    resume();
  };
  const gestures = ['pointerdown', 'touchend', 'keydown'];
  for (const key of gestures) window.addEventListener(key, gesture, true);
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', show);
  window.addEventListener('focus', show);
  document.addEventListener('visibilitychange', visibility);
  ctx.addEventListener('statechange', state);
  return () => {
    away = true;
    cancel();
    ctx.removeEventListener('statechange', state);
    for (const key of gestures) window.removeEventListener(key, gesture, true);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pageshow', show);
    window.removeEventListener('focus', show);
    document.removeEventListener('visibilitychange', visibility);
  };
}
