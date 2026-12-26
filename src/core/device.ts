/** Device helpers for touch / mobile support. */
const hasWindow = typeof window !== 'undefined';

/** True on phones/tablets (coarse primary pointer) — decides touch controls and mobile defaults. */
export function isTouchDevice(): boolean {
  if (!hasWindow) return false;
  return (window.matchMedia?.('(pointer: coarse)').matches ?? false) || (navigator.maxTouchPoints > 0 && 'ontouchstart' in window && !window.matchMedia?.('(pointer: fine)').matches);
}

/** How to end an endless practice: both Esc and the pause button open the pause menu, which has Quit. */
export function finishHint(): string {
  return isTouchDevice() ? 'Pause to finish' : 'Esc to finish';
}

/**
 * Scale the DOM UI so the layout (designed for ≥ 960×540) fits small landscape screens.
 * Uses CSS `zoom` on #ui, so all screens, HUD and menus shrink together while staying crisp.
 */
export function fitUI(ui: HTMLElement, userScale: () => number = () => 1) {
  const apply = () => {
    const w = window.innerWidth, h = window.innerHeight;
    const portrait = h > w * 1.05;
    document.documentElement.classList.toggle('portrait', portrait);
    // landscape layouts are designed for 960×540, portrait ones for 430×760; the player's text-size choice multiplies it
    const base = portrait ? Math.max(0.6, Math.min(1, w / 430, h / 760)) : Math.max(0.5, Math.min(1, h / 560, w / 960));
    const z = Math.max(0.45, Math.min(1.4, base * userScale()));
    ui.style.setProperty('zoom', String(z));
    document.documentElement.style.setProperty('--uiz', String(z));
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 250));
  return apply;
}

export type OrientationPref = 'auto' | 'portrait' | 'landscape';

/** Lock or free the screen orientation. iPhone app: native lock. Browser: best effort (only works in fullscreen on some browsers). */
export async function applyOrientation(pref: OrientationPref) {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { ScreenOrientation } = await import('@capacitor/screen-orientation');
      if (pref === 'auto') await ScreenOrientation.unlock();
      else await ScreenOrientation.lock({ orientation: pref });
      return;
    }
  } catch { /* plugin missing */ }
  try {
    const o = screen.orientation as any;
    if (pref === 'auto') o?.unlock?.(); else await o?.lock?.(pref);
  } catch { /* browser refuses: fine, the game works either way */ }
}

/** Best-effort fullscreen for browsers (the iPhone app is always fullscreen). */
export async function goFullscreen(pref: OrientationPref) {
  try {
    const el = document.documentElement as any;
    if (!document.fullscreenElement && (el.requestFullscreen || el.webkitRequestFullscreen)) {
      await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen());
    }
    if (pref !== 'auto') await applyOrientation(pref);
  } catch { /* not supported */ }
}
