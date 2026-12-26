import { Store } from './Store';

/**
 * The start-up screen (#boot in index.html, drawn before any script runs) and its safety net.
 *
 * - step(): what start-up is doing now, with a progress bar. The spinner is a CSS animation, which phones keep
 *   turning even while the page is busy building shaders, so a slow start never looks frozen.
 * - A start that never reached the menu (on phones usually because the page ran out of memory and was closed)
 *   is noticed by the next start, which then uses lighter settings, one step per failed start: Low graphics
 *   quality first, then Classic players as well. The player is told what changed and where to change it back.
 * - A start that takes long shows the step it is on and offers that lighter start straight away.
 * - A start-up error is shown with its message instead of leaving the loading screen up.
 */
const KEY = 'pw-boot';
/** a start mark older than this is from another day, not a failed start */
const RECENT_MS = 15 * 60_000;
/** seconds before the help and the lighter-start button appear */
const SLOW_S = 25;
type Mark = { t: number; n: number; step: string };

const readMark = (): Mark | null => {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || 'null');
    return m && typeof m.t === 'number' && typeof m.n === 'number' ? m : null;
  } catch { return null; }
};
const writeMark = (m: Mark | null) => {
  try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch { /* storage switched off: no crash detection */ }
};

/** One step lighter. Returns what changed, or null when the lightest settings are already in use. */
function lighten(): string | null {
  const s = Store.settings;
  if (s.quality !== 'low') { s.quality = 'low'; Store.save(); return 'Quality is now Low'; }
  if (s.players !== 'classic') { s.players = 'classic'; Store.save(); return 'Player models are now Classic'; }
  return null;
}

class BootScreen {
  private el: HTMLElement | null = null;
  private t0 = 0;
  private current = 'Starting';
  private mark: Mark = { t: 0, n: 1, step: 'Starting' };
  private failedBefore = 0;
  private lastStep = '';
  private timer = 0;
  private lastError = '';
  private helpShown = false;
  /** set when this start uses lighter settings because the last one did not finish: shown once the menu is up */
  notice = '';
  finished = false;

  private onError = (e: ErrorEvent) => { this.lastError = String(e.message || e.error || 'error'); };
  private onRejection = (e: PromiseRejectionEvent) => { this.lastError = String((e.reason as Error)?.message ?? e.reason); };

  /** First thing at start-up: remember that a start is under way and watch the clock. */
  begin() {
    (window as any).__pwStarted = true;
    this.el = document.getElementById('boot');
    this.t0 = performance.now();
    const prev = readMark();
    if (prev && Date.now() - prev.t < RECENT_MS) { this.failedBefore = prev.n; this.lastStep = prev.step; }
    this.mark = { t: Date.now(), n: this.failedBefore + 1, step: this.current };
    writeMark(this.mark);
    window.addEventListener('error', this.onError);
    window.addEventListener('unhandledrejection', this.onRejection);
    this.timer = window.setInterval(() => this.watch(), 1000);
  }

  /** After the save has loaded: if the last start did not finish, use lighter settings for this one. */
  lightenIfLastFailed() {
    if (!this.failedBefore) return;
    const changed = lighten();
    if (changed) {
      const where = this.lastStep && this.lastStep !== 'Starting' ? ` (it stopped at “${this.lastStep}”)` : '';
      this.notice = `The game didn't finish starting last time${where}, so it's using lighter settings: ${changed}. You can change it back in Settings → Graphics.`;
    }
  }

  step(name: string, progress: number) {
    this.current = name;
    this.mark.step = name;
    writeMark(this.mark);
    if (!this.el) return;
    const st = this.el.querySelector('.bt-step');
    if (st) st.textContent = `${name}…`;
    const bar = this.el.querySelector<HTMLElement>('.bt-bar i');
    if (bar) bar.style.width = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`;
    if (this.helpShown) this.watch();
  }

  /** The menu is up: hide the screen. The start counts as finished once the menu has been drawing for a few seconds. */
  done() {
    if (this.finished) return;
    this.finished = true;
    clearInterval(this.timer);
    window.removeEventListener('error', this.onError);
    window.removeEventListener('unhandledrejection', this.onRejection);
    window.setTimeout(() => writeMark(null), 4000);
    const el = this.el;
    if (!el) return;
    el.style.pointerEvents = 'none';
    el.style.opacity = '0';
    window.setTimeout(() => el.remove(), 450);
  }

  /** Start-up failed with an error: say so, with the message, and offer the ways out. */
  fail(e: unknown) {
    if (this.finished) return;
    this.finished = true;
    clearInterval(this.timer);
    writeMark(null);
    const msg = String((e as Error)?.message ?? e);
    const noGL = /webgl|context/i.test(msg);
    this.help(noGL
      ? 'This viewer can’t show 3D graphics (WebGL 2 is switched off or not supported here). Open the game in Safari or from its web link.'
      : `The game couldn’t start: ${msg}`, true);
    const st = this.el?.querySelector('.bt-step');
    if (st) st.textContent = 'Couldn’t start';
    this.el?.querySelector('.bt-spin')?.remove();
  }

  private watch() {
    if (this.finished || !this.el) return;
    const s = Math.round((performance.now() - this.t0) / 1000);
    if (s < SLOW_S) return;
    const err = this.lastError ? ` Last message: ${this.lastError.slice(0, 160)}` : '';
    this.help(`Still on “${this.current}” after ${s} seconds. Phones can take a while to get the 3D ready, especially the first time.${err}`, false);
  }

  /** The help text under the bar, with the lighter-start button (and Try again after an error). */
  private help(text: string, error: boolean) {
    const box = this.el?.querySelector<HTMLElement>('.bt-help');
    if (!box) return;
    box.hidden = false;
    let p = box.querySelector('p');
    if (!p) { p = document.createElement('p'); box.append(p); }
    p.textContent = text;
    if (this.helpShown && !error) return;
    this.helpShown = true;
    box.querySelectorAll('button').forEach((b) => b.remove());
    const s = Store.settings;
    const canLighten = s.quality !== 'low' || s.players !== 'classic';
    const btn = (label: string, primary: boolean, go: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = primary ? 'bt-btn' : 'bt-btn ghost';
      b.textContent = label;
      b.addEventListener('click', go);
      box.append(b);
    };
    if (canLighten) btn('Start with lighter graphics', true, () => { lighten(); writeMark(null); location.reload(); });
    if (error || !canLighten) btn('Try again', !canLighten, () => { writeMark(null); location.reload(); });
    if (!canLighten && !error) {
      const q = document.createElement('p');
      q.textContent = 'It’s already using the lightest settings. Closing other apps frees memory for the game.';
      box.append(q);
    }
  }
}

export const Boot = new BootScreen();
// for the browser tests, like window.__app
(window as any).__boot = Boot;
