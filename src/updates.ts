// The installed build comes from the running bundle, never from a cached page or a link.
const running: string = import.meta.env.VITE_GAME_BUILD;
export const buildLabel = running ? `Build ${running}` : import.meta.env.MODE === 'review' ? 'Review build' : 'Local build';

function newer(value: unknown, current: string): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{0,12}(?:\.[1-9]\d{0,6})?$/.test(value)) return false;
  const [run, attempt = 1] = value.split('.').map(Number);
  const [base, retry = 1] = current.split('.').map(Number);
  return run > base || (run === base && attempt > retry);
}

class Updates extends EventTarget {
  available = '';
  private dismissed = '';
  private request?: AbortController;
  get checking() { return !!this.request; }
  private failed = false;
  private checked = false;
  get enabled() { return !!running; }
  get prompt() { return !this.failed && !!this.available && this.available !== this.dismissed; }
  get status() {
    if (!this.checked || this.checking) return 'Checking…';
    if (this.failed) return 'Couldn’t check for updates';
    return this.available ? `Build ${this.available} available` : 'Up to date';
  }
  get action() { return this.available && !this.failed ? 'Refresh' : 'Check now'; }
  private changed() { this.dispatchEvent(new Event('change')); }

  start() {
    if (!this.enabled) return;
    const check = () => { if (!document.hidden) void this.check(); };
    // Coalesce pageshow and visibilitychange when iOS restores the same window.
    let timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) { this.request?.abort(); return; }
      timer = window.setTimeout(check, 150);
    };
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('pageshow', e => { if (e.persisted) schedule(); });
    window.addEventListener('online', schedule);
    schedule();
  }

  async check() {
    if (!this.enabled || this.checking) return;
    const abort = this.request = new AbortController();
    this.changed();
    const timer = setTimeout(() => abort.abort(), 7000);
    try {
      const response = await fetch(`./build.json?t=${Date.now()}`, { cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw new Error();
      const { build } = await response.json();
      if (!newer(build, '0')) throw new Error();
      this.available = newer(build, running) ? build : '';
      this.failed = false;
    } catch {
      // A missing file or a lost connection must never interrupt play.
      this.failed = true;
    } finally {
      clearTimeout(timer);
      this.checked = true;
      this.request = undefined;
      this.changed();
    }
  }

  later() { this.dismissed = this.available; this.changed(); }

  // Called only by an explicit tap in the hangar. Keep the origin and saved data.
  activate() {
    if (this.checking) return;
    if (!this.available || this.failed || !navigator.onLine) { void this.check(); return; }
    const url = new URL(location.href);
    url.searchParams.set('build', this.available);
    if (url.href === location.href) url.searchParams.set('refresh', String(Date.now()));
    location.replace(url.href);
  }
}

export const updates = new Updates();
