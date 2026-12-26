import { h, clear } from './dom';
import { badgeDataURL } from './badge';
import type { ShotStyle, TeamDef } from '../data/types';
import { STYLES } from '../shooting/ShotModel';
import type { Input, Action } from '../core/Input';
import { isTouchDevice } from '../core/device';
import { Store } from '../core/Store';

export type PenMark = 'goal' | 'miss' | 'pending';

/** In-match overlay: scorebug, taker card, aiming controls, banners, replay tag. */
export class MatchHUD {
  el = h('div', { class: 'hud' });
  private scorebug = h('div', { class: 'scorebug' });
  private card = h('div');
  private aim = h('div', { class: 'aimbox', style: { display: 'none' } });
  private hintEl = h('div', { class: 'hint', style: { opacity: '0' } });
  private bannerEl = h('div', { class: 'banner' });
  private replayEl = h('div', { class: 'replay-tag', style: { display: 'none' } }, h('i'), 'REPLAY', h('span', { class: 's' }, 'Press R / click to skip'));
  private skipEl = h('div', { class: 'skip', style: { display: 'none' } }, 'Press R or click to skip');
  private introEl = h('div');
  private feedbackEl = h('div', { class: 'feedback' });
  private powerFill!: HTMLElement;
  private powerSweet!: HTMLElement;
  private powerLock!: HTMLElement;
  private curveTick!: HTMLElement;
  private styleBtns = new Map<ShotStyle, HTMLElement>();
  private curveRow!: HTMLElement;
  onStyle?: (s: ShotStyle) => void;
  onLook?: (side: number) => void;
  private mindEl = h('div', { class: 'mind', style: { display: 'none' } });
  private lookBtns: HTMLElement[] = [];
  private pressureEl = h('div', { class: 'pressure', style: { display: 'none' } });
  private vignette = h('div', { class: 'pressure-vignette' });
  // touch controls
  private input: Input | null = null;
  private actionBtn = h('button', { class: 'touch-action', style: { display: 'none' } });
  private pauseBtn = h('button', { class: 'touch-pause', 'aria-label': 'Pause' }, h('i'), h('i'));
  /** change the penalty camera (V on a keyboard, the left stick press on a controller) */
  private camBtn = h('button', { class: 'hud-cam', 'aria-label': 'Change camera', title: 'Change camera (V)', style: { display: 'none' },
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8.5a2 2 0 0 1 2-2h2.2l1.5-2h6.6l1.5 2H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/></svg>' });
  private camOn = false;
  private camTagEl = h('div', { class: 'cam-tag', role: 'status', 'aria-live': 'polite' });
  private curveBtns: HTMLElement[] = [];
  private actionMode: 'shoot' | 'dive' | 'strike' | null = null;

  constructor() {
    this.el.append(this.vignette, this.scorebug, this.card, this.aim, this.hintEl, this.bannerEl, this.replayEl, this.skipEl, this.introEl, this.feedbackEl, this.mindEl, this.pressureEl, this.actionBtn, this.pauseBtn, this.camBtn, this.camTagEl);
    this.buildAim();
    this.setTouch(isTouchDevice());
  }

  /** Wire on-screen buttons to the input layer (virtual presses), so touch and keyboard share one code path. */
  bindInput(inp: Input) {
    this.input = inp;
    const hold = (el: HTMLElement, a: Action) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture?.(e.pointerId); el.classList.add('down'); inp.press(a); });
      const up = () => { el.classList.remove('down'); inp.release(a); };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold(this.actionBtn, 'shoot');
    hold(this.pauseBtn, 'pause');
    hold(this.camBtn, 'camera');
    hold(this.curveBtns[0], 'curveL');
    hold(this.curveBtns[1], 'curveR');
    // switch to touch layout the moment a finger is used (covers hybrid laptops too)
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); }, { capture: true });
  }

  get touch() { return this.el.classList.contains('touch'); }
  /** show the camera button only while the penalty camera can be changed */
  camButton(on: boolean) { if (on !== this.camOn) { this.camOn = on; this.camBtn.style.display = on ? '' : 'none'; } }
  /** a short label naming the camera you switched to */
  camTag(text: string) {
    const el = this.camTagEl;
    el.textContent = text;
    // on a portrait phone, sit just under the player card and the keeper's file (with its Look buttons), not on them
    let top = '';
    if (document.documentElement.classList.contains('portrait')) {
      const base = this.el.getBoundingClientRect().top;
      const low = Math.max(...[this.card, this.mindEl].filter((e) => e.offsetParent !== null).map((e) => e.getBoundingClientRect().bottom));
      if (low > base) top = `${Math.round(low - base + 10)}px`;
    }
    el.style.top = top;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  private setTouch(on: boolean) {
    this.el.classList.toggle('touch', on);
    this.curveBtns[0].textContent = on ? '◀' : 'Q'; this.curveBtns[1].textContent = on ? '▶' : 'E';
    this.skipEl.textContent = on ? 'Tap to skip' : 'Press R or click to skip';
    (this.replayEl.querySelector('.s') as HTMLElement).textContent = on ? 'Tap to skip' : 'Press R / click to skip';
  }

  /** Big contextual touch button: SHOOT (hold to charge), STRIKE (timing tap during run-up) or DIVE. */
  action(mode: 'shoot' | 'dive' | 'strike' | null) {
    if (mode === this.actionMode) return;
    this.actionMode = mode;
    if (!mode) { this.actionBtn.style.display = 'none'; this.actionBtn.classList.remove('down'); this.input?.release('shoot'); return; }
    this.actionBtn.style.display = '';
    this.actionBtn.dataset.mode = mode;
    this.actionBtn.innerHTML = mode === 'shoot' ? `<b>SHOOT</b><small>${Store.settings.powerMode === 'tap' ? 'tap · tap' : 'hold · release'}</small>` : mode === 'strike' ? '<b>STRIKE</b><small>tap on contact</small>' : '<b>DIVE</b><small>or tap the goal</small>';
  }

  private buildAim() {
    const styles = h('div', { class: 'styles' });
    (Object.keys(STYLES) as ShotStyle[]).forEach((s) => {
      const b = h('button', { class: 'style-btn', title: STYLES[s].desc, onpointerdown: (e: Event) => { e.stopPropagation(); this.onStyle?.(s); } }, h('span', { class: 'k' }, STYLES[s].key), STYLES[s].label);
      this.styleBtns.set(s, b);
      styles.append(b);
    });
    this.powerSweet = h('div', { class: 'sweet' });
    this.powerFill = h('div', { class: 'fill' });
    this.powerLock = h('div', { class: 'lock' });
    const power = h('div', { class: 'power' }, this.powerSweet, this.powerFill, this.powerLock);
    this.curveTick = h('i');
    this.curveBtns = [h('span', { class: 'kbd cbtn' }, 'Q'), h('span', { class: 'kbd cbtn' }, 'E')];
    this.curveRow = h('div', { class: 'curve' }, h('span', {}, 'Curve'), this.curveBtns[0], h('div', { class: 'bar' }, this.curveTick), this.curveBtns[1]);
    const row = h('div', { class: 'aim-row' }, h('span', {}, 'Power'), this.curveRow);
    this.aim.append(styles, row, power);
  }

  setScore(home: TeamDef, away: TeamDef, hs: number, as: number, hMarks: PenMark[], aMarks: PenMark[], current: 0 | 1 | null, suddenDeath: boolean) {
    clear(this.scorebug);
    const marks = (m: PenMark[], cur: boolean) => {
      const row = h('div', { class: 'pen-row' });
      const n = Math.max(5, m.length + (cur ? 0 : 0));
      let curSet = false;
      for (let i = 0; i < n; i++) {
        const v = m[i] ?? 'pending';
        const isCur = cur && !curSet && v === 'pending';
        if (isCur) curSet = true;
        row.append(h('div', { class: `pen ${v === 'goal' ? 'goal' : v === 'miss' ? 'miss' : ''} ${isCur ? 'cur' : ''}` }));
      }
      return row;
    };
    this.scorebug.append(
      h('div', { class: 'sb-main', style: { '--hc': home.kit.primary, '--ac': away.kit.primary } as any },
        h('div', { class: 'sb-team home' }, home.short, h('img', { src: badgeDataURL(home.badge, 64) })),
        h('div', { class: 'sb-score' }, String(hs), h('span', { class: 'dash' }, '–'), String(as)),
        h('div', { class: 'sb-team away' }, h('img', { src: badgeDataURL(away.badge, 64) }), away.short)),
      h('div', { class: 'sb-pens' }, marks(hMarks, current === 0), marks(aMarks, current === 1)),
    );
    if (suddenDeath) this.scorebug.append(h('div', { class: 'sb-tag' }, 'SUDDEN DEATH'));
    this.scorebug.style.display = '';
  }
  hideScore() { this.scorebug.style.display = 'none'; }

  setTaker(name: string, number: number, team: string, meta: string, vs: string) {
    clear(this.card);
    // a narrow card (portrait) wraps its lines only between the "·" parts, never inside one ("86 OVR", "Shot-stopper")
    const parts = (s: string) => s.split(' · ').flatMap((c, i, all) => (i < all.length - 1 ? [h('span', { class: 'nb' }, `${c} ·`), ' '] : [h('span', { class: 'nb' }, c)]));
    this.card.append(h('div', { class: 'player-card' }, h('div', { class: 'num' }, String(number)), h('div', { class: 'info' }, h('div', { class: 'nm' }, name), h('div', { class: 'meta' }, ...parts(`${team} · ${meta}`)), h('div', { class: 'vs' }, ...parts(vs)))));
  }
  hideTaker() { clear(this.card); }

  /** Pressure meter + heartbeat vignette. p in 0..1, null hides both. */
  pressure(p: number | null, reason = '') {
    if (p === null) { this.pressureEl.style.display = 'none'; this.vignette.style.opacity = '0'; return; }
    const lvl = p >= 0.9 ? 'EXTREME' : p >= 0.7 ? 'HIGH' : p >= 0.45 ? 'TENSE' : 'CALM';
    clear(this.pressureEl);
    this.pressureEl.className = `pressure lv-${lvl.toLowerCase()}`;
    this.pressureEl.append(h('span', { class: 'pr-heart' }, '♥'), h('b', {}, lvl), h('div', { class: 'pr-bar' }, h('i', { style: { width: `${Math.round(p * 100)}%` } })), reason ? h('span', { class: 'pr-why' }, reason) : '');
    const bpm = 64 + Math.max(0, (p - 0.45) / 0.55) * 72;
    this.pressureEl.style.setProperty('--beat', `${(60 / bpm).toFixed(2)}s`);
    this.vignette.style.setProperty('--beat', `${(60 / bpm).toFixed(2)}s`);
    this.vignette.style.opacity = String(Math.max(0, Math.min(1, (p - 0.4) * 1.6)));
    this.pressureEl.style.display = '';
  }

  /** Mind-games panel: the keeper's file on the player plus glance (bluff) buttons. null hides it. */
  mind(file: HTMLElement | null) {
    clear(this.mindEl);
    this.mindRect = null; this.mindEl.classList.remove('faded');
    if (!file) { this.mindEl.style.display = 'none'; return; }
    const touch = this.touch;
    this.lookBtns = [-1, 1].map((side) => h('button', { class: 'look-btn', title: 'Glance at a side: bluff or tell the truth', onpointerdown: (e: Event) => { e.preventDefault(); e.stopPropagation(); this.onLook?.(side); } },
      side < 0 ? h('span', {}, '◀ ', h('b', {}, 'LOOK')) : h('span', {}, h('b', {}, 'LOOK'), ' ▶'), touch ? '' : h('span', { class: 'kbd' }, side < 0 ? 'Z' : 'C')));
    this.mindEl.append(file, h('div', { class: 'look-row' }, this.lookBtns[0], h('span', { class: 'look-tip' }, 'Glance at a side · bluff or tell the truth'), this.lookBtns[1]));
    this.mindEl.style.display = '';
  }
  /** Fade the Keeper's File while the aim point (screen px) is behind it, so it never hides your target. */
  mindAvoid(x: number, y: number) {
    if (this.mindEl.style.display === 'none') return;
    const now = performance.now();
    if (!this.mindRect || now - this.mindRectAt > 400) { this.mindRect = this.mindEl.getBoundingClientRect(); this.mindRectAt = now; }
    const r = this.mindRect, m = 28;
    this.mindEl.classList.toggle('faded', x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m);
  }
  private mindRect: DOMRect | null = null;
  private mindRectAt = 0;
  setLook(side: number) {
    this.lookBtns.forEach((b, i) => b.classList.toggle('on', side === (i === 0 ? -1 : 1)));
  }

  showAim(on: boolean, keeperMode = false) {
    this.aim.style.display = on && !keeperMode ? '' : 'none';
  }
  /** sweetTop: how much further your Power skill stretches the green zone */
  setStyle(s: ShotStyle, sweetTop = 0) {
    this.styleBtns.forEach((b, k) => b.classList.toggle('on', k === s));
    const lo = STYLES[s].sweet[0], hi = Math.min(1, STYLES[s].sweet[1] + sweetTop);
    this.powerSweet.style.left = `${lo * 100}%`; this.powerSweet.style.width = `${(hi - lo) * 100}%`;
    this.curveRow.style.opacity = s === 'panenka' ? '0.3' : '1';
  }
  setPower(p: number, locked = false) {
    this.powerFill.style.width = `${Math.min(1, p) * 100}%`;
    this.powerLock.style.display = locked ? 'block' : 'none';
    this.powerLock.style.left = `calc(${Math.min(1, p) * 100}% - 1px)`;
    this.powerFill.style.filter = p > 0.98 ? 'brightness(1.5)' : '';
  }
  setCurve(c: number) { this.curveTick.style.left = `calc(${50 + c * 50}% - 2px)`; }

  hint(text: string | null) {
    if (!text) { this.hintEl.style.opacity = '0'; return; }
    this.hintEl.innerHTML = text;
    this.hintEl.style.opacity = '1';
  }

  banner(kind: 'goal' | 'saved' | 'miss' | 'post', big: string, sub: string, stats = '') {
    clear(this.bannerEl);
    this.bannerEl.classList.remove('out');
    this.bannerEl.append(h('div', { class: `big ${kind}` }, big), h('div', { class: 'sub' }, sub));
    if (stats) this.bannerEl.append(h('div', { class: 'stats' }, stats));
  }
  clearBanner() {
    if (!this.bannerEl.firstChild) return;
    this.bannerEl.classList.add('out');
    setTimeout(() => { if (this.bannerEl.classList.contains('out')) clear(this.bannerEl); }, 400);
  }

  timing(text: string, color: string) {
    const t = h('div', { class: 'timing', style: { color } }, text);
    this.el.append(t);
    setTimeout(() => t.remove(), 1000);
  }

  replay(on: boolean) { this.replayEl.style.display = on ? 'flex' : 'none'; }
  skip(on: boolean) { this.skipEl.style.display = on ? '' : 'none'; }

  intro(title: string | null, name = '', sub = '') {
    clear(this.introEl);
    if (title) this.introEl.append(h('div', { class: 'intro-card' }, h('div', { class: 't' }, title), h('div', { class: 'n' }, name), sub ? h('div', { class: 's' }, sub) : ''));
  }

  feedback(rows: [string, string][] | null, title = 'Shot Analysis') {
    clear(this.feedbackEl);
    if (!rows) return;
    this.feedbackEl.append(h('div', { class: 'card' }, h('h3', {}, title), ...rows.map(([k, v]) => h('div', { class: 'fb-row' }, h('span', {}, k), h('b', {}, v)))));
  }
}
