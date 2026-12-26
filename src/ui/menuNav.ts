/**
 * Menu navigation for keyboard and gamepad, plus "back" handling:
 *  - arrow keys / d-pad / left stick move focus spatially between buttons, chips and tiles;
 *  - Enter / Space / (A) activate, Esc / Backspace / (B) go back;
 *  - the browser back button or iOS swipe-back never leaves the game: it goes back a screen,
 *    or opens the pause menu during a match.
 * Gameplay input (Input.ts) is untouched: this only acts while a menu, dialog or the pause menu is showing.
 */
import { Audio } from '../audio/AudioEngine';

export interface NavHost {
  /** a match / drill is running (gameplay owns the keys unless paused) */
  readonly matchActive: boolean;
  readonly paused: boolean;
  togglePause(): void;
}

const FOCUSABLE = 'button:not(:disabled), [role=button], input:not([type=hidden]), select, a[href], [tabindex="0"]';

/** The layer the player is interacting with: the top dialog if any, else the current screen. */
function topLayer(): HTMLElement | null {
  const ui = document.getElementById('ui');
  if (!ui) return null;
  const modals = ui.querySelectorAll<HTMLElement>('.modal, .handoff');
  if (modals.length) return modals[modals.length - 1];
  const screens = ui.querySelectorAll<HTMLElement>('.screen:not(.out)');
  return screens.length ? screens[screens.length - 1] : null;
}

function visible(el: HTMLElement) {
  if (el.closest('[aria-hidden=true]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden';
}

function candidates(layer: HTMLElement) {
  return [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => visible(el) && !el.closest('.locked'));
}

/** Is a menu / dialog accepting navigation right now? */
export function uiLayerActive(host: NavHost) {
  if (document.querySelector('#ui .modal, #ui .handoff')) return true;
  return !host.matchActive || host.paused;
}

function preferredStart(layer: HTMLElement, list: HTMLElement[]) {
  // [data-start] marks a screen's main action (the hub's Play card), which may not come first in the page
  return layer.querySelector<HTMLElement>('[data-start]') ?? layer.querySelector<HTMLElement>('.menu-item') ?? layer.querySelector<HTMLElement>('.btn.primary:not(:disabled)') ?? list[0];
}

/** Move focus to the nearest focusable element in a direction (spatial navigation). */
export function moveFocus(dx: number, dy: number) {
  const layer = topLayer();
  if (!layer) return;
  const list = candidates(layer);
  if (!list.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !layer.contains(cur) || cur === layer) { focusEl(preferredStart(layer, list)); return; }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const along = dx ? (bx - ax) * dx : (by - ay) * dy;
    if (along <= 2) continue;
    // distance across the movement axis counts more, so we stay in the same row / column
    const across = dx ? Math.abs(by - ay) : Math.abs(bx - ax);
    // overlapping edges (same row/column) get a bonus
    const overlap = dx ? (b.bottom > a.top && b.top < a.bottom) : (b.right > a.left && b.left < a.right);
    const score = along + across * (overlap ? 0.5 : 2.5);
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) focusEl(best);
}

function focusEl(el: HTMLElement) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  el.classList.add('kb-focus');
  Audio.ui('move');
}

/** Click the current screen's / dialog's back or cancel control. Returns false if there is none (main menu). */
export function goBack(): boolean {
  const layer = topLayer();
  const b = layer?.querySelector<HTMLElement>('[data-back]');
  // a tab page hides its Back button (Home is in the tab bar) but Escape / controller B still use it
  if (b && (visible(b) || b.closest('.foot-hidden'))) { b.click(); return true; }
  return false;
}

/** A confirmation dialog is open (e.g. "Quit match?"): cancel it. */
export function closeDialog(): boolean {
  const d = document.querySelectorAll<HTMLElement>('#ui .modal.dialog');
  if (!d.length) return false;
  d[d.length - 1].querySelector<HTMLElement>('[data-back]')?.click();
  return true;
}

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return (tag === 'INPUT' && !['range', 'color', 'checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type)) || tag === 'TEXTAREA' || el.isContentEditable;
}

export function installMenuNav(host: NavHost) {
  // drop the keyboard-focus highlight as soon as the mouse or a finger is used
  window.addEventListener('pointerdown', () => document.querySelectorAll('.kb-focus').forEach((e) => e.classList.remove('kb-focus')), { capture: true });

  window.addEventListener('keydown', (e) => {
    if (!uiLayerActive(host)) return;
    if (isTyping(e.target)) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); return; }
    const dirs: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const d = dirs[e.key];
    const active = document.activeElement as HTMLElement | null;
    if (d) {
      // sliders keep their own arrow behaviour
      if (active?.tagName === 'INPUT' && (active as HTMLInputElement).type === 'range' && d[0]) return;
      e.preventDefault(); moveFocus(d[0], d[1]); return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && active && active !== document.body && topLayer()?.contains(active)) {
      if (active.tagName === 'BUTTON' || active.getAttribute('role') === 'button' || active.tagName === 'A') { e.preventDefault(); active.click(); }
      return;
    }
    if (e.key === 'Enter' && !e.repeat) {
      // nothing focused: Enter presses the screen's main button (Kick Off, Rematch, Continue, Resume…)
      const layer = topLayer();
      const main = layer ? [...layer.querySelectorAll<HTMLElement>('.btn.primary:not(:disabled)')].filter(visible).pop() : null;
      if (main) { e.preventDefault(); main.click(); }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Backspace') {
      // during a match Esc is the pause key (handled by the game loop)
      if (host.matchActive) return;
      if (closeDialog() || goBack()) { e.preventDefault(); Audio.ui('back'); }
    }
  });

  // browser back / iOS swipe-back: stay in the game
  try {
    history.pushState({ pw: 1 }, '');
    window.addEventListener('popstate', () => {
      try { history.pushState({ pw: 1 }, ''); } catch { /* ignore */ }
      if (closeDialog()) return;
      if (host.matchActive) { if (!host.paused) host.togglePause(); return; }
      goBack();
    });
  } catch { /* file:// pages may refuse history changes; nothing to guard then */ }
}

// ───────────── gamepad in menus ─────────────
const pad = { prev: [] as boolean[], repeat: 0, dir: '' };
/** Poll once per frame while a menu or dialog is showing. */
export function pollMenuGamepad(host: NavHost, dt: number) {
  const p = (navigator.getGamepads?.() ?? []).find((g) => g && g.connected);
  if (!p) return;
  const btn = (i: number) => !!p.buttons[i]?.pressed;
  const pressed = (i: number) => btn(i) && !pad.prev[i];
  const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
  const dir = btn(12) || ay < -0.6 ? 'u' : btn(13) || ay > 0.6 ? 'd' : btn(14) || ax < -0.6 ? 'l' : btn(15) || ax > 0.6 ? 'r' : '';
  if (dir) {
    if (dir !== pad.dir) { pad.repeat = 0.38; step(dir); } else { pad.repeat -= dt; if (pad.repeat <= 0) { pad.repeat = 0.12; step(dir); } }
  }
  pad.dir = dir;
  if (uiLayerActive(host)) {
    if (pressed(0)) { const a = document.activeElement as HTMLElement | null; if (a && a !== document.body && topLayer()?.contains(a)) a.click(); else moveFocus(0, 1); }
    if (pressed(1) && !host.matchActive) { if (closeDialog() || goBack()) Audio.ui('back'); }
  }
  for (let i = 0; i < p.buttons.length; i++) pad.prev[i] = btn(i);
  function step(d: string) { if (!uiLayerActive(host)) return; moveFocus(d === 'l' ? -1 : d === 'r' ? 1 : 0, d === 'u' ? -1 : d === 'd' ? 1 : 0); }
}
