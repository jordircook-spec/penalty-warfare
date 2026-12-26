import { Store } from './Store';

// The iPhone app's native bridge defines window.Capacitor before any page script runs, so no import is needed
// to tell the app from a browser. The plugins themselves are loaded on demand, in the app only: importing them
// up front would split the bundle, and the single-file build cannot load extra files from disk.
const native = typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.();
const SAVE_KEY = 'penalty-kings-save';
let hapticsMod: typeof import('@capacitor/haptics') | null = null;

/**
 * iPhone app only: iOS can clear a web view's storage when the phone runs low on space, so the save is
 * also kept in the app's own key-value store (UserDefaults). If web storage comes up empty, it is restored from there.
 */
export async function syncNativeSave(): Promise<boolean> {
  if (!native) return false;
  import('@capacitor/haptics').then((m) => { hapticsMod = m; }).catch(() => { /* older app build without the plugin */ });
  let restored = false;
  try {
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key: SAVE_KEY });
    // web storage empty (cleared by iOS), or its main save unreadable so only the older backup loaded:
    // the app's copy is at least as recent, so use it
    if (value && (Store.fresh || Store.recovered)) {
      try { Store.replace(JSON.parse(value)); restored = true; } catch { /* unreadable copy: keep what loaded; it overwrites the copy below */ }
    }
    let timer = 0, pending = '';
    const flush = () => { if (!pending) return; const v = pending; pending = ''; clearTimeout(timer); void Preferences.set({ key: SAVE_KEY, value: v }); };
    Store.setMirror((json) => { pending = json; clearTimeout(timer); timer = window.setTimeout(flush, 800); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    // bring the app's copy up to date now: it may be missing, unreadable or older than web storage
    void Preferences.set({ key: SAVE_KEY, value: JSON.stringify(Store.data) });
  } catch { /* plugin missing in an old build: web storage still works */ }
  return restored;
}

type Buzz = 'tick' | 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';
const VIBRATE: Record<Buzz, number | number[]> = { tick: 6, light: 10, medium: 18, heavy: 30, success: [12, 60, 18], warning: [24, 80, 24], error: [40, 60, 40] };

/**
 * Haptic feedback. The iPhone app uses the Taptic Engine; Android browsers use vibration.
 * Safari on iPhone gives websites no vibration at all, so there it does nothing.
 */
export function haptic(kind: Buzz) {
  if (!Store.settings.haptics) return;
  try {
    if (native) {
      const m = hapticsMod;
      if (!m) return; // still loading (first moment after launch)
      if (kind === 'success' || kind === 'warning' || kind === 'error') void m.Haptics.notification({ type: kind === 'success' ? m.NotificationType.Success : kind === 'warning' ? m.NotificationType.Warning : m.NotificationType.Error });
      else void m.Haptics.impact({ style: kind === 'light' || kind === 'tick' ? m.ImpactStyle.Light : kind === 'medium' ? m.ImpactStyle.Medium : m.ImpactStyle.Heavy });
    } else if (typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches) navigator.vibrate(VIBRATE[kind]);
  } catch { /* ignore */ }
}
export const hapticsSupported = () => native || (typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches);
