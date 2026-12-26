import { h, clear } from './dom';
import { ask, nav, page, backBtn, chips } from './common';
import type { App } from '../game/App';
import { Store, defaultSettings, type Settings } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { isTouchDevice, applyOrientation } from '../core/device';
import { Monetization } from '../monetization/Monetization';
import { noAdsCard } from './screens';
import { haptic, hapticsSupported } from '../core/native';
import { Engine } from '../core/Engine';
import { VERSION, showWhatsNew } from './whatsNew';
import { CharacterAsset } from '../player/CharacterAsset';
import { KEEP_CAMS, SHOOT_CAMS } from '../camera/penaltyViews';

type Tab = 'gameplay' | 'controls' | 'access' | 'graphics' | 'audio' | 'data';
const TABS: [Tab, string][] = [['gameplay', 'Gameplay'], ['controls', 'Controls'], ['access', 'Accessibility'], ['graphics', 'Graphics'], ['audio', 'Audio'], ['data', 'Data & Help']];
let lastTab: Tab = 'gameplay';

type KeysOf<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];

function changed(app: App) { Store.save(); app.applySettings(); }

function row(label: string, control: HTMLElement, desc: string | HTMLElement = '') {
  return h('div', { class: 'set-row' }, h('div', { class: 'label' }, label), control, desc ? h('div', { class: 'set-desc' }, desc) : null);
}
/** A row of chips bound to one setting. */
function pick<K extends keyof Settings>(app: App, key: K, opts: [Settings[K], string][], label: string, desc: string | HTMLElement = '', after?: (v: Settings[K]) => void) {
  const s = Store.settings;
  return row(label, chips(opts.map(([v, l]) => ({ v: String(v), label: l })), String(s[key]), (v) => {
    const o = opts.find(([x]) => String(x) === v)!;
    s[key] = o[0];
    changed(app);
    after?.(o[0]);
  }), desc);
}
function toggle(app: App, key: KeysOf<boolean>, label: string, desc = '', after?: (v: boolean) => void) {
  return pick(app, key, [[true, 'On'], [false, 'Off']], label, desc, after as any);
}
/** A slider bound to a 0..1-ish number setting. `live` applies while dragging, otherwise on release. */
function slider(app: App, key: KeysOf<number>, label: string, min: number, max: number, step: number, fmt: (v: number) => string, opts: { desc?: string; live?: boolean; onRelease?: () => void } = {}) {
  const s = Store.settings;
  const val = h('b', { class: 'set-val' }, fmt(s[key]));
  const inp = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(s[key]), 'aria-label': label }) as HTMLInputElement;
  inp.oninput = () => { val.textContent = fmt(+inp.value); if (opts.live) { s[key] = +inp.value as any; app.applySettings(); } };
  inp.onchange = () => { s[key] = +inp.value as any; changed(app); opts.onRelease?.(); };
  return h('div', { class: 'set-row' }, h('div', { class: 'row set-sl' }, h('span', { class: 'label', style: { margin: 0 } }, label), h('div', { class: 'spacer' }), val), inp, opts.desc ? h('div', { class: 'set-desc' }, opts.desc) : null);
}
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** one line per camera: its name and what it shows */
const camDesc = (list: [string, string, string][]) => h('div', {}, ...list.map(([, l, d]) => h('div', {}, h('b', {}, l), ` · ${d}`)));
const card = (title: string, ...kids: (HTMLElement | null)[]) => h('div', { class: 'card' }, h('h3', {}, title), ...kids);

// ─────────────────────────────── tabs ───────────────────────────────
function gameplayTab(app: App) {
  return [
    card('Match',
      pick(app, 'pace', [['cinematic', 'Cinematic'], ['standard', 'Standard'], ['quick', 'Quick']], 'Match pace',
        'Cinematic plays every walk-up and celebration in full. Standard keeps the big moments. Quick goes straight to the next kick.'),
      pick(app, 'replays', [['always', 'Every penalty'], ['goals', 'Goals & decisive'], ['off', 'Off']], 'Replays', 'Slow-motion replays after penalties. Always skippable.'),
      pick(app, 'hints', [['always', 'Always'], ['auto', 'Until learned'], ['off', 'Off']], 'Control hints', '“Until learned” hides the on-screen tips once you have taken 10 penalties, and the goalkeeping tips after 6 kicks in goal.')),
    card('Cameras',
      pick(app, 'camShoot', SHOOT_CAMS.map(([v, l]) => [v, l] as [Settings['camShoot'], string]), 'Taking a penalty', camDesc(SHOOT_CAMS)),
      pick(app, 'camKeep', KEEP_CAMS.map(([v, l]) => [v, l] as [Settings['camKeep'], string]), 'In goal', camDesc(KEEP_CAMS)),
      h('div', { class: 'set-desc' }, isTouchDevice() ? 'Switch mid-match with the camera button at the top right while you aim or wait in goal.' : 'Switch mid-match with V, the camera button at the top right, or the left stick press on a controller.')),
    card('Assists',
      toggle(app, 'aimAssist', 'Aim assist', 'Steadies the aim under pressure and keeps the target inside the goal frame.'),
      toggle(app, 'showTrajectory', 'Shot path preview', 'Draws the path the ball will take while you aim, including curve. Timing, pressure and the keeper still decide it.')),
  ];
}

function controlsTab(app: App) {
  const touch = isTouchDevice();
  const ref = (rows: [string, string][]) => h('div', {}, ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('span', { class: 'muted' }, v))));
  return [
    card('Shooting',
      slider(app, 'mouseSensitivity', 'Aim sensitivity', 0.3, 2, 0.05, pct),
      pick(app, 'powerMode', [['hold', 'Hold & release'], ['tap', 'Tap – tap']], 'Power bar', 'Hold & release: hold to charge, let go to strike. Tap – tap: tap once to start the bar, tap again to lock the power.'),
      hapticsSupported() ? toggle(app, 'haptics', 'Vibration', 'Feel the strike, the woodwork and every goal.', (v) => v && haptic('medium')) : null),
    touch ? card('Touch layout',
      pick(app, 'hand', [['right', 'Right-handed'], ['left', 'Left-handed']], 'Shoot button side', 'Left-handed puts the SHOOT button and shot controls on the left.'),
      pick(app, 'buttonSize', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], 'Button size')) : null,
    card(touch ? 'Touch controls' : 'Keyboard & mouse', touch
      ? ref([['Aim', 'Drag anywhere on the pitch'], ['Power', Store.settings.powerMode === 'tap' ? 'Tap SHOOT to start, tap again to lock' : 'Hold SHOOT, release to strike'], ['Timed finish', 'Tap SHOOT again as the boot meets the ball'], ['Shot type', 'Tap Driven · Power · Finesse · Chip · Panenka'], ['Curve', '◀ ▶ buttons'], ['Look / bluff', 'LOOK ◀ ▶ while lining up'], ['Move (in goal)', 'Drag left or right'], ['Dive (in goal)', 'Swipe: flat mid, up high, down low; straight up jumps'], ['Stand tall (in goal)', 'Tap: react to chips and soft shots'], ['Skip / Pause', 'Tap the screen / ❚❚ button']])
      : ref([['Aim', 'Mouse / WASD / arrows'], ['Charge & shoot', Store.settings.powerMode === 'tap' ? 'Click or Space to start, again to lock' : 'Hold left click or Space'], ['Timed finish', 'Press again at contact'], ['Shot type', '1 – 5 (keys shown on the buttons)'], ['Curve', 'Q / E or mouse wheel'], ['Look / bluff', 'Z / C'], ['Move (in goal)', 'A / D'], ['Dive (in goal)', '← → (hold W high, S low), ↑ jump, numpad 1–9, or click a spot'], ['Stand tall (in goal)', 'Space or numpad 5'], ['Skip', 'R or click'], ['Camera', 'V'], ['Pause', 'Esc'], ['Menus', 'Arrows, Enter, Esc to go back']])),
    touch ? null : card('Controller', ref([['Aim', 'Left stick'], ['Charge & shoot', Store.settings.powerMode === 'tap' ? 'Tap A, tap again to lock' : 'Hold A, release'], ['Curve', 'LB / RB'], ['Shot type', 'X Finesse · Y Chip'], ['Look / bluff', 'LT / RT'], ['Move (in goal)', 'Left stick'], ['Dive (in goal)', 'Flick the right stick (up jumps)'], ['Stand tall (in goal)', 'A'], ['Skip', 'View / Back'], ['Pause', 'Menu / Start'], ['Menus', 'D-pad or stick, A select, B back']])),
  ];
}

function accessTab(app: App) {
  return [
    card('Vision',
      toggle(app, 'colorblind', 'Colour-blind friendly', 'Goal / miss markers use blue and orange with ✓ / ✕ marks instead of green and red.'),
      slider(app, 'uiScale', 'Text & menu size', 0.85, 1.3, 0.05, pct, { desc: 'Scales every menu and the match overlay.' })),
    card('Motion',
      toggle(app, 'reduceMotion', 'Reduce motion', 'Turns off screen shake, pulsing effects and sliding transitions.'),
      toggle(app, 'cameraShake', 'Camera shake', 'Impact shake on strikes, posts and saves.')),
  ];
}

function graphicsTab(app: App) {
  const s = Store.settings;
  const live = h('div', { class: 'set-live' });
  const tick = () => {
    if (!live.isConnected) return;
    const e = app.engine;
    live.textContent = `Now: ${Math.round(e.fps)} fps · ${e.tier[0].toUpperCase()}${e.tier.slice(1)} detail · ${e.renderer.getPixelRatio().toFixed(2)} pixels per point · ${e.msaaSamples}× anti-aliasing`;
    setTimeout(tick, 500);
  };
  setTimeout(tick, 0);
  const autoDesc = () => `Auto starts at ${Engine.autoTier()[0].toUpperCase()}${Engine.autoTier().slice(1)} on this device and keeps the picture sharp: to stay smooth it trims the resolution a little (never below 1.5 pixels per point on iPhone screens), then the detail. A phone in Low Power Mode runs games at 30 fps; Auto recognises that and keeps the quality.`;
  const fixedDesc = 'Fixed detail level: resolution, shadows, bloom and crowd density. Every level is anti-aliased.';
  const qDesc = h('div', {}, s.quality === 'auto' ? autoDesc() : fixedDesc);
  return [
    card('Display',
      pick(app, 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Quality', qDesc, (v) => {
        const before = app.engine.tier;
        app.engine.applyQuality(v);
        qDesc.textContent = v === 'auto' ? autoDesc() : fixedDesc;
        if (app.engine.tier !== before) app.toast('Crowd density updates at the next stadium');
      }),
      pick(app, 'fpsCap', [[60, '60 fps'], [30, '30 fps · battery saver']], 'Frame rate', '30 fps uses roughly half the battery and keeps the phone cooler.'),
      live,
      toggle(app, 'showFps', 'Show FPS counter')),
    card('Players', playersRow(app)),
    card('Screen',
      pick(app, 'orientation', [['auto', 'Auto-rotate'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], 'Orientation', 'Play upright or sideways. Auto-rotate follows how you hold your phone.', (v) => void applyOrientation(v)),
      isTouchDevice() && !Monetization.available ? toggle(app, 'autoFullscreen', 'Auto fullscreen', 'In a phone browser: go fullscreen on first touch (where the browser allows).') : null),
  ];
}

/** Detailed (rigged model) or classic players. Players are built when the game starts, so this needs a restart. */
function playersRow(app: App) {
  const status = () => {
    const using = CharacterAsset.active ? 'detailed' : 'classic';
    const failed = CharacterAsset.state === 'failed' ? ` The detailed model could not load here (${CharacterAsset.error}), so classic players are in use.` : '';
    return `Detailed: fully modelled, rigged players, each one a little different. Classic: the lighter original players, for older phones. Now using ${using} players.${failed}`;
  };
  const desc = h('div', {}, status());
  const restart = h('button', { class: 'btn small', style: { display: 'none', marginTop: '8px' }, onclick: () => location.reload() }, 'Restart now');
  const wrap = h('div', {}, pick(app, 'players', [['detailed', 'Detailed'], ['classic', 'Classic']], 'Player models', desc, (v) => {
    const now = CharacterAsset.active ? 'detailed' : 'classic';
    restart.style.display = v !== now ? '' : 'none';
    desc.textContent = v !== now ? `${status()} Restart the game to switch to ${v} players.` : status();
  }), restart);
  return wrap;
}

function audioTab(app: App) {
  return [
    card('Volume',
      slider(app, 'master', 'Master', 0, 1, 0.01, pct, { live: true }),
      slider(app, 'crowd', 'Crowd', 0, 1, 0.01, pct, { live: true }),
      slider(app, 'sfx', 'Effects', 0, 1, 0.01, pct, { live: true, onRelease: () => Audio.ui('select') }),
      slider(app, 'music', 'Music', 0, 1, 0.01, pct, { live: true }),
      h('div', { class: 'set-desc' }, 'Sound pauses automatically when you leave the game.')),
  ];
}

function dataTab(app: App, rerender: () => void) {
  const native = Monetization.available;
  const saved = Store.lastSaved ? new Date(Store.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  return [
    card('Help',
      h('div', { class: 'set-desc', style: { marginTop: 0 } }, 'New to Penalty Warfare, or want a refresher?'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); nav.tutorial(); } }, 'Replay tutorial'),
        h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); showWhatsNew(true); } }, 'What’s new'))),
    card('Your save',
      h('div', { class: 'set-desc', style: { marginTop: 0 } }, `Progress saves automatically after every kick${native ? ', on this iPhone and in the app’s own storage' : ' in this browser'}.${saved ? ` Last saved ${saved}.` : ''}`),
      h('div', { class: 'set-desc' }, 'A backup code holds your whole career, kits, season progress and settings. Keep it in Notes to move to another device or recover after reinstalling.'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); void exportModal(app); } }, 'Copy backup code'),
        h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); importModal(); } }, 'Restore from code'))),
    card('Reset',
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn small', onclick: async () => {
          if (!(await ask('Put every setting back to default? Your progress is kept.', 'Reset settings'))) return;
          Store.data.settings = defaultSettings(); changed(app); app.engine.applyQuality(Store.settings.quality); void applyOrientation(Store.settings.orientation);
          app.toast('Settings reset'); rerender();
        } }, 'Reset settings'),
        h('button', { class: 'btn small', onclick: async () => { if (await ask('Reset all career progress?', 'Reset career', 'Cancel', true)) { Store.resetCareer(); app.toast('Career reset'); } } }, 'Reset career'),
        h('button', { class: 'btn small danger', onclick: async () => { if (await ask('Erase everything: profile, kits, career, season progress and settings?', 'Erase all', 'Cancel', true)) { Store.resetAll(); location.reload(); } } }, 'Erase all data'))),
    native ? noAdsCard(app) : null,
    h('div', { class: 'set-about' }, `Penalty Warfare ${VERSION}`),
  ];
}

// ─────────────────────────────── screen ───────────────────────────────
export function settingsScreen(app: App, tab: Tab = lastTab) {
  lastTab = tab;
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const body = h('div', { class: 'grid set-grid' });
  const render = () => {
    clear(tabsEl); clear(body);
    for (const [id, label] of TABS) {
      tabsEl.append(h('button', { class: `tab ${id === lastTab ? 'on' : ''}`, role: 'tab', 'aria-selected': String(id === lastTab), onclick: () => { if (id === lastTab) return; Audio.ui('move'); lastTab = id; render(); body.parentElement?.scrollTo?.(0, 0); } }, label));
    }
    const cards = lastTab === 'gameplay' ? gameplayTab(app) : lastTab === 'controls' ? controlsTab(app) : lastTab === 'access' ? accessTab(app)
      : lastTab === 'graphics' ? graphicsTab(app) : lastTab === 'audio' ? audioTab(app) : dataTab(app, render);
    body.append(...cards.filter(Boolean) as HTMLElement[]);
    tabsEl.querySelector('.tab.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  render();
  app.show(page('Options', 'Settings', h('div', {}, tabsEl, body), h('div', { class: 'row' }, backBtn())));
}

/** The handful of settings worth changing mid-match (pause menu). */
export function quickSettings(app: App) {
  return h('div', { class: 'quick-set' },
    pick(app, 'pace', [['cinematic', 'Cinematic'], ['standard', 'Standard'], ['quick', 'Quick']], 'Match pace'),
    pick(app, 'replays', [['always', 'All'], ['goals', 'Goals'], ['off', 'Off']], 'Replays'),
    toggle(app, 'aimAssist', 'Aim assist'),
    slider(app, 'master', 'Volume', 0, 1, 0.01, pct, { live: true }));
}

// ─────────────────────────────── backup codes ───────────────────────────────
function modal(...kids: (HTMLElement | null)[]) {
  const m = h('div', { class: 'modal dialog' }, h('div', { class: 'box code-box' }, ...kids));
  document.getElementById('ui')!.append(m);
  return m;
}
async function exportModal(app: App) {
  const code = Store.exportCode();
  let copied = false;
  try { await navigator.clipboard.writeText(code); copied = true; } catch { /* clipboard blocked: the code is shown to copy by hand */ }
  const ta = h('textarea', { class: 'code', readonly: '', spellcheck: 'false' }) as HTMLTextAreaElement;
  ta.value = code;
  const close = () => { Audio.ui('back'); m.remove(); };
  const m = modal(
    h('h2', {}, 'Backup code'),
    h('div', { class: 'set-desc' }, copied ? 'Copied to your clipboard ✓  Paste it somewhere safe, like Notes.' : 'Select the code below and copy it somewhere safe, like Notes.'),
    ta,
    h('div', { class: 'row wrap', style: { justifyContent: 'center' } },
      typeof navigator.share === 'function' ? h('button', { class: 'btn primary small', onclick: () => { void navigator.share({ title: 'Penalty Warfare save', text: code }).catch(() => {}); } }, 'Share…') : null,
      h('button', { class: 'btn small', onclick: async () => { ta.select(); try { await navigator.clipboard.writeText(code); app.toast('Code copied'); } catch { document.execCommand?.('copy'); } } }, 'Copy again'),
      h('button', { class: 'btn small', 'data-back': '', onclick: close }, 'Done')));
  setTimeout(() => { ta.focus(); ta.select(); }, 50);
}
function importModal() {
  const ta = h('textarea', { class: 'code', placeholder: 'Paste your PW1… backup code here', spellcheck: 'false' }) as HTMLTextAreaElement;
  const err = h('div', { class: 'set-err' });
  const close = () => { Audio.ui('back'); m.remove(); };
  const m = modal(
    h('h2', {}, 'Restore save'),
    h('div', { class: 'set-desc' }, 'This replaces the progress on this device with the progress in the code.'),
    ta, err,
    h('div', { class: 'row wrap', style: { justifyContent: 'center' } },
      h('button', { class: 'btn primary small', onclick: async () => {
        const r = Store.readCode(ta.value);
        if (!r.data) { err.textContent = r.error ?? 'That code could not be read.'; Audio.ui('back'); return; }
        const lvl = r.data.career?.level ?? 1, name = r.data.profile?.name ?? 'Player';
        if (!(await ask(`Restore ${name}, career level ${lvl}? Your current progress here will be replaced.`, 'Restore', 'Cancel', true))) return;
        Store.replace(r.data);
        location.reload();
      } }, 'Restore'),
      h('button', { class: 'btn small', 'data-back': '', onclick: close }, 'Cancel')));
  setTimeout(() => ta.focus(), 50);
}
