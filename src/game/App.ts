import * as THREE from 'three';
import { Engine } from '../core/Engine';
import { fitUI, goFullscreen } from '../core/device';
import { Input } from '../core/Input';
import { Store } from '../core/Store';
import { World } from './World';
import { MatchHUD } from '../ui/MatchHUD';
import { Audio } from '../audio/AudioEngine';
import { h, clear } from '../ui/dom';
import { logo } from '../ui/logo';
import { BASE_TEAMS, nationById } from '../data/teams';
import { squad } from '../modes/squad';
import type { PlayerDef, StadiumId, TeamDef } from '../data/types';
import * as C from '../animation/clips';
import type { Clip } from '../animation/Animator';
import { Shots } from '../camera/CameraDirector';
import { PENALTY_SPOT, BALL } from '../physics/constants';
import { damp } from '../utils/math';
import type { PenaltySession } from './PenaltySession';
import { installMenuNav, pollMenuGamepad, closeDialog } from '../ui/menuNav';
import { ask } from '../ui/common';
import { quickSettings } from '../ui/settings';
import { finishing, TRAITS } from '../modes/skills';
import { progressListeners } from '../modes/progression';

const TIPS = [
  'Maximum power is rarely the best shot — release inside the green sweet zone.',
  'Tap shoot again at the moment of contact for a timed finish and tighter accuracy.',
  'Aggressive keepers commit early. A calm Panenka can punish them.',
  'In sudden death the pressure makes your aim drift. Train Composure in My Player to steady it.',
  'Every level brings 4 skill points. Spend them in My Player: each rating changes how you shoot or save.',
  'Traits unlock as you level up and climb the ranks. Equip two in My Player.',
  'As the keeper, diving too early lets clever takers send you the wrong way. Dive as the ball is struck.',
  'In goal, standing tall beats chips and soft shots: your reflexes do the rest.',
  'Stand off-centre in goal and takers are tempted by the bigger side. Bait them, then dive there.',
  'Every keeper has seven attributes. Check their card before the shootout: young keepers react, veterans read you.',
  'Finesse shots curl with Q/E. Bend the ball away from the keeper into the corner.',
  'Technical keepers read the ball flight. Pace and placement beat them.',
];

/** Application shell: owns the engine, the 3D world, the UI root and the active screen. */
export class App {
  engine: Engine;
  input: Input;
  world: World;
  hud = new MatchHUD();
  ui: HTMLElement;
  private screen: HTMLElement | null = null;
  session: PenaltySession | null = null;
  menuMode = true;
  paused = false;
  private pauseEl: HTMLElement | null = null;
  onPauseQuit: (() => void) | null = null;
  /** set by the running mode: the pause menu offers Restart (same setup, from the first kick) */
  restartable = false;
  /** shown above "Paused" */
  pauseTitle = '';
  private restartWanted = false;
  private pauseView: 'main' | 'settings' | 'controls' = 'main';
  private toastBox: HTMLElement | null = null;
  private wake: { release(): Promise<void> } | null = null;
  private wantWake = false;
  private deferred: string[] = [];
  private savedScale = 1;
  matchActive = false;
  menuExtraUpdate: ((dt: number) => void) | null = null;
  /** The main menu hub's stage box: the menu camera frames your player inside it (null or detached on other screens). */
  menuFrame: HTMLElement | null = null;
  /** From the hub: mouse parallax (-1..1 across the window) and drag-to-turn (radians around your player). */
  menuLook = { x: 0, y: 0, spin: 0 };
  private menuCelebUntil = 0;
  /** the menu player's idle pose and the way he faces: the hub's hero pose faces the camera, other pages keep the classic idle */
  private menuIdle: Clip = C.handsOnHips;
  private menuYaw = Math.PI * 0.85;
  /** the hub's portrait lights: a soft key from the camera side and a warm rim behind him (menus only, so matches never pay for them) */
  private heroKey: THREE.SpotLight | null = null;
  private heroRim: THREE.SpotLight | null = null;
  private heroLights(on: boolean) {
    if (!on && !this.heroKey) return;
    if (!this.heroKey) {
      const mk = (c: string, angle: number) => { const l = new THREE.SpotLight(c, 0, 0, angle, 0.85, 2); l.castShadow = false; l.visible = false; this.engine.scene.add(l, l.target); return l; };
      this.heroKey = mk('#fff1de', 0.5); this.heroRim = mk('#ffcf6e', 0.55);
    }
    // a change in the number of lights rebuilds shaders, so this flips only between menus and matches (behind a loading screen)
    if (this.heroKey.visible !== on) { this.heroKey.visible = on; this.heroRim!.visible = on; }
  }
  private safeProbe: HTMLElement | null = null;
  private aimCam = new THREE.PerspectiveCamera();
  private refit: () => void;
  private fpsEl: HTMLElement | null = null;

  constructor() {
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    this.ui = document.getElementById('ui')!;
    this.engine = new Engine(canvas);
    this.engine.applyQuality(Store.settings.quality);
    this.input = new Input(canvas);
    this.hud.bindInput(this.input);
    this.refit = fitUI(this.ui, () => Store.settings.uiScale);
    // phones: first touch goes fullscreen + landscape where the browser allows it (Android); harmless elsewhere
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && Store.settings.autoFullscreen) goFullscreen(Store.settings.orientation); });
    this.world = new World(this.engine);
    this.applySettings();
    const unlock = () => { Audio.init(); Audio.startCrowd(); if (this.menuMode) Audio.playMusic('menu'); };
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });
    this.engine.onUpdate((dt, t) => this.update(dt, t));
    installMenuNav(this);
    // leaving the app (home button, call, notification centre, another tab or window) pauses the match and the sound
    const away = () => { if (this.matchActive && !this.paused && !document.querySelector('.handoff')) this.togglePause(); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { away(); Audio.suspend(); } else Audio.resume();
      this.wantWake = false; this.syncWake();
    });
    window.addEventListener('blur', away);
    window.addEventListener('pagehide', away);
    this.engine.onContext = (lost) => this.graphicsLost(lost);
    // level-ups bring skill points and can unlock traits; rank-ups can unlock traits (shown after the match)
    progressListeners.add((e) => {
      if (e.level > e.fromLevel) this.toast(`Level ${e.level}! +${e.points} skill points to spend in My Player`, 5000);
      const opened = (n: number | undefined, from: number, to: number) => !!n && n > from && n <= to;
      for (const t of TRAITS) if (opened(t.level, e.fromLevel, e.level) || opened(t.rank, e.fromRank, e.rank)) this.toast(`Trait unlocked: ${t.name}. Equip it in My Player`, 5000);
    });
  }

  private lostEl: HTMLElement | null = null;
  /** The GPU context went away: pause, say so, and offer a reload if it doesn't come back on its own. */
  private graphicsLost(lost: boolean) {
    this.lostEl?.remove(); this.lostEl = null;
    if (!lost) { this.toast('Graphics restored'); return; }
    if (this.matchActive && !this.paused) this.togglePause();
    const reload = h('button', { class: 'btn primary', style: { display: 'none' }, onclick: () => { Store.save(); location.reload(); } }, 'Reload game');
    this.lostEl = h('div', { class: 'modal gfx-lost' }, h('div', { class: 'box', style: { textAlign: 'center' } },
      h('h2', {}, 'Graphics paused'), h('div', { class: 'muted' }, 'Your phone needed the graphics memory back. Recovering…'),
      h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Your progress is saved.'), reload));
    this.ui.append(this.lostEl);
    setTimeout(() => { reload.style.display = ''; }, 4000);
  }

  /** The pause menu's Restart was chosen: the mode should run the same setup again. */
  takeRestart() { const r = this.restartWanted; this.restartWanted = false; return r; }

  /** Keep the screen awake during matches (2-player hand-offs, keeper's long waits). */
  private syncWake() {
    const want = this.matchActive && !document.hidden;
    if (want === this.wantWake) return;
    this.wantWake = want;
    const wl = (navigator as any).wakeLock;
    if (want && wl) wl.request('screen').then((l: any) => { if (this.wantWake) this.wake = l; else void l.release(); }).catch(() => {});
    else if (!want && this.wake) { void this.wake.release().catch(() => {}); this.wake = null; }
  }

  /** Apply every setting that has a live effect. Called at start and whenever Settings change. */
  applySettings() {
    const s = Store.settings, html = document.documentElement;
    this.engine.fpsCap = s.fpsCap;
    if (this.world) this.world.director.shakeEnabled = s.cameraShake && !s.reduceMotion;
    html.classList.toggle('lefty', s.hand === 'left');
    html.dataset.btn = s.buttonSize;
    html.classList.toggle('cb', s.colorblind);
    html.classList.toggle('reduce-motion', s.reduceMotion);
    this.refit?.();
    Audio.applyVolumes();
    this.showFpsCounter(s.showFps);
  }
  private showFpsCounter(on: boolean) {
    if (!on) { this.fpsEl?.remove(); this.fpsEl = null; return; }
    if (this.fpsEl) return;
    const el = h('div', { class: 'fps-counter' });
    this.fpsEl = el;
    document.body.append(el);
    const tick = () => {
      if (this.fpsEl !== el) return;
      const e = this.engine;
      el.textContent = `${Math.round(e.fps)} FPS · ${e.tier.toUpperCase()}${Store.settings.quality === 'auto' ? ' (AUTO)' : ''} · ${e.renderer.getPixelRatio().toFixed(2)}× RES · MSAA ${e.msaaSamples}×`;
      setTimeout(tick, 500);
    };
    tick();
  }

  get userTeam(): TeamDef {
    const p = Store.profile;
    const nat = p.nation ? nationById(p.nation) : undefined;
    const base = nat ?? BASE_TEAMS[0];
    const user = userPlayer();
    const lvl = Math.min(15, Store.career.level);
    // your own club fields the squad you named and styled (Locker Room → Squad); a nation fields its own players.
    // Either way the five of you take penalties in the order you set.
    const sq = squad();
    const mates = nat ? base.takers.slice(1, 5).map((t) => ({ ...t }))
      : sq.mates.map((m, i) => ({ ...base.takers[i + 1], name: m.name, number: m.number, look: { ...m.look }, skill: 72 + lvl }));
    // a national teammate wearing your shirt number takes a free one
    if (nat) for (const m of mates) if (m.number === p.number) m.number = [7, 9, 11, 8, 4, 6, 14, 17, 19, 20].find((n) => n !== p.number && !mates.some((o) => o.number === n)) ?? 99;
    const five = [user, ...mates];
    return {
      id: 'user', name: p.team.name, short: p.team.short, city: nat ? nat.city : 'Home', rating: nat ? nat.rating : 78 + lvl,
      kit: { ...p.team.kit }, away: nat ? { ...nat.away } : { primary: p.team.kit.secondary, secondary: p.team.kit.primary, pattern: 'plain', shorts: p.team.kit.secondary, socks: p.team.kit.secondary },
      gkKit: { ...p.team.gkKit }, badge: { ...p.team.badge },
      takers: sq.order.map((i) => five[i]),
      keeper: nat ? { ...base.keeper, look: { ...base.keeper.look, gloves: Store.profile.look.gloves } }
        : { ...base.keeper, name: sq.keeper.name, number: sq.keeper.number, look: { ...sq.keeper.look, gloves: Store.profile.look.gloves } },
      custom: !nat, nation: nat?.id,
    };
  }
  /** Your team first, then every nation (yours is not listed twice). */
  get allTeams(): TeamDef[] { const n = Store.profile.nation; return [this.userTeam, ...BASE_TEAMS.filter((t) => t.id !== n)]; }

  /** Build the stadium and the menu scene. `progress` reports each step (the start-up screen shows it). */
  async boot(progress: (text: string, p: number) => void = (t, p) => this.loading(`${t}…`, p)) {
    this.ui.append(this.hud.el);
    this.hud.el.style.display = 'none';
    // never wait long for the fonts: some in-app viewers are slow to report them ready
    await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 3000))]);
    this.engine.start();
    progress('Building the stadium', 0.6);
    await this.world.load('grand', this.userTeam, BASE_TEAMS[1]);
    progress('Preparing the menu', 0.92);
    this.loading(null);
    this.enterMenuScene();
  }

  /**
   * Cinematic menu background: player idling by the ball, keeper on his line, slow orbit. `hub`: the main menu, where
   * he turns to face the camera in his hero pose (fist to the chest) and the camera frames him inside the hub's stage.
   */
  enterMenuScene(cam: 'orbit' | 'custom' = 'orbit', hub = false) {
    const wasMenu = this.menuMode && !this.matchActive && this.world.director.name === 'menu';
    this.menuMode = true;
    this.matchActive = false;
    this.hud.el.style.display = 'none';
    const w = this.world;
    const p = userPlayer();
    w.taker.model.setLook(p.look);
    w.taker.model.setKit(Store.profile.team.kit, p.number, Store.profile.team.badge, p.name.split(' ').pop());
    w.taker.pos.set(0.8, 0, PENALTY_SPOT + 0.9);
    this.menuYaw = hub ? App.HUB_YAW : Math.PI * 0.85;
    // between menu pages he turns round (the orbit camera eases his yaw); anywhere else he is placed facing the right way
    if (!wasMenu || cam !== 'orbit') w.taker.yaw = this.menuYaw;
    w.taker.state = 'idle';
    this.menuIdle = hub ? C.heroPose : C.handsOnHips;
    w.taker.anim.play(this.menuIdle, { fade: 0.35 });
    w.taker.sync();
    this.menuLook.spin = 0; this.menuCelebUntil = 0;
    w.ball?.place(new THREE.Vector3(0, BALL.r, PENALTY_SPOT));
    const ut = this.userTeam;
    const opp = BASE_TEAMS.find((t) => t.id !== Store.profile.nation)!;
    w.keeper.model.setLook(opp.keeper.look);
    w.keeper.model.setKit(opp.gkKit, 1, opp.badge);
    w.keeper.reset(0);
    w.keeper.model.root.visible = true;
    void ut;
    w.stadium?.react(0.3, 0.3, 0, 0);
    if (cam === 'orbit') this.menuCamera();
    if (Audio.ctx) Audio.playMusic('menu');
    Audio.setExcitement(0.3);
  }
  /**
   * The menu's slow orbit around your player. On the main menu hub the camera also frames him inside the hub's
   * stage box (any screen shape, portrait or landscape), follows the mouse a little and turns when the stage is
   * dragged; on other menu pages it keeps the classic framing. The two blend smoothly as screens change.
   */
  /** the way the player faces on the hub: towards the camera, with the side stand behind him */
  static readonly HUB_YAW = -Math.PI / 2;
  menuCamera() {
    const classic = new THREE.Vector3(0.6, 1.15, PENALTY_SPOT + 0.8);
    const tk = this.world.taker, cam = this.engine.camera, aim = this.aimCam;
    const T = new THREE.Vector3(), P = new THREE.Vector3(), L = new THREE.Vector3(), v = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3();
    // top/bottom: the slice of his height to fit in the stage (fractions); front: 1 = camera in front of him, 0 = orbit
    const s = { w: 0, cx: 0, cy: 0, R: 4.6, lx: 0, ly: 0, spin: 0, top: 1.06, bottom: -0.06, wide: 1.1, front: 0, lift: 0.12 };
    let box: ReturnType<App['stageBox']> = null, probed = -1;
    this.world.director.go('menu', (t, dt) => {
      if (t - probed > 0.25 || t < probed) { probed = t; box = this.stageBox(); }
      // turning round between pages (an angle eased the short way)
      const dy = Math.atan2(Math.sin(this.menuYaw - tk.yaw), Math.cos(this.menuYaw - tk.yaw));
      if (Math.abs(dy) > 1e-4 && tk.state === 'idle') { tk.yaw += dy * (1 - Math.exp(-6 * dt)); tk.sync(); }
      const a = 2.4 + Math.sin(t * 0.06) * 0.5;
      const pos = new THREE.Vector3(classic.x + Math.sin(a) * 4.2, 1.35 + Math.sin(t * 0.1) * 0.15, classic.z + Math.cos(a) * 4.2);
      const look = classic.clone().add(new THREE.Vector3(-0.9, -0.1, 0));
      s.w = damp(s.w, box ? 1 : 0, 3.2, dt);
      if (!box && s.w < 0.002) { s.w = 0; return { pos, look, fov: 34 }; }
      const ph = 1.86 * (Store.profile.look.height || 1);
      const ty = Math.tan(THREE.MathUtils.degToRad(17)), tx = ty * cam.aspect;
      if (box) {
        // the slice of the player the stage asks for (his whole height by default, plus a little room) fills the
        // stage's height, unless the stage is narrow
        const span = (box.top - box.bottom) * ph;
        const R = THREE.MathUtils.clamp(Math.max(span / (2 * box.hf * ty), box.wide / (2 * box.wf * tx)), 1.4, 16);
        const snap = s.w < 0.05, k = (a0: number, b0: number) => (snap ? b0 : damp(a0, b0, 4, dt));
        s.cx = k(s.cx, box.cx); s.cy = k(s.cy, box.cy); s.R = k(s.R, R);
        s.top = k(s.top, box.top); s.bottom = k(s.bottom, box.bottom); s.wide = k(s.wide, box.wide);
        s.front = k(s.front, box.front ? 1 : 0); s.lift = k(s.lift, box.front ? -0.06 : 0.12);
      }
      s.lx = damp(s.lx, this.menuLook.x, 2.5, dt);
      s.ly = damp(s.ly, this.menuLook.y, 2.5, dt);
      s.spin = damp(s.spin, this.menuLook.spin, 7, dt);
      // in front of him (a three-quarter view that sways a little) on the hub, else the slow orbit
      const fa = tk.yaw + 0.34 + Math.sin(t * 0.09) * 0.08;
      const base = a + Math.atan2(Math.sin(fa - a), Math.cos(fa - a)) * s.front;
      const ang = base + s.spin - s.lx * 0.1, elev = 0.06 * (1 - s.front) + s.ly * 0.035;
      T.set(tk.pos.x, ph * (s.top + s.bottom) * 0.5, tk.pos.z);
      P.set(T.x + Math.sin(ang) * s.R * Math.cos(elev), T.y + s.lift + Math.sin(elev) * s.R, T.z + Math.cos(ang) * s.R * Math.cos(elev));
      // aim so that his middle lands on the stage's centre (a few corrections converge exactly)
      aim.fov = 34; aim.aspect = cam.aspect; aim.near = cam.near; aim.far = cam.far; aim.updateProjectionMatrix();
      L.copy(T);
      for (let i = 0; i < 3; i++) {
        aim.position.copy(P); aim.lookAt(L); aim.updateMatrixWorld(true);
        v.copy(T).project(aim);
        rt.setFromMatrixColumn(aim.matrixWorld, 0); up.setFromMatrixColumn(aim.matrixWorld, 1);
        const d = P.distanceTo(L);
        L.addScaledVector(rt, -(s.cx - v.x) * tx * d).addScaledVector(up, -(s.cy - v.y) * ty * d);
      }
      // light his face and pick him out of the crowd (fades with the hub framing)
      const k = s.front * s.w;
      this.heroLights(true);
      const hk = this.heroKey!, rim = this.heroRim!;
      hk.intensity = 38 * k; rim.intensity = 70 * k;
      if (k > 0.001) {
        const dx = P.x - T.x, dz = P.z - T.z, dl = Math.hypot(dx, dz) || 1, cx = dx / dl, cz = dz / dl;
        const rot = (a: number, d: number, up: number, out: THREE.Vector3) => out.set(T.x + (cx * Math.cos(a) - cz * Math.sin(a)) * d, T.y + up, T.z + (cx * Math.sin(a) + cz * Math.cos(a)) * d);
        rot(0.55, 3.2, 1.1, hk.position); hk.target.position.set(T.x, T.y + 0.15, T.z);
        rot(Math.PI - 0.7, 3.0, 1.9, rim.position); rim.target.position.set(T.x, T.y + 0.2, T.z);
        hk.target.updateMatrixWorld(); rim.target.updateMatrixWorld();
      }
      return { pos: pos.lerp(P, s.w), look: look.lerp(L, s.w), fov: 34 };
    }, 1.2);
  }
  /**
   * Where the hub's stage box sits on the canvas: its centre in NDC and its size as fractions of the canvas, or null
   * when the hub is not showing. Measured as fractions of its screen element, which fills #ui (inside the safe
   * areas), so it holds whatever the UI zoom is and however the browser reports zoomed boxes.
   */
  private stageBox() {
    const el = this.menuFrame;
    if (!el || !el.isConnected || el.closest('.out') || this.matchActive) return null;
    const scr = el.closest<HTMLElement>('.screen');
    if (!scr) return null;
    const a = el.getBoundingClientRect(), b = scr.getBoundingClientRect();
    if (a.width < 1 || a.height < 1 || b.width < 1 || b.height < 1) return null;
    if (!this.safeProbe) {
      const p = this.safeProbe = document.createElement('div');
      p.style.cssText = 'position:fixed;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);top:env(safe-area-inset-top,0px);bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;z-index:-1';
      document.body.append(p);
    }
    const u = this.safeProbe.getBoundingClientRect(), c = this.engine.renderer.domElement.getBoundingClientRect();
    if (c.width < 1 || c.height < 1) return null;
    const x = u.left + ((a.left - b.left) / b.width) * u.width, y = u.top + ((a.top - b.top) / b.height) * u.height;
    const w = (a.width / b.width) * u.width, hh = (a.height / b.height) * u.height;
    // what to frame, from the stage's data attributes: the slice of his height (top/bottom fractions), the width
    // that must fit (m), and whether the camera stands in front of him
    const d = el.dataset, num = (v: string | undefined, def: number) => (v != null && v !== '' && Number.isFinite(+v) ? +v : def);
    return { cx: ((x + w / 2 - c.left) / c.width) * 2 - 1, cy: 1 - ((y + hh / 2 - c.top) / c.height) * 2, hf: hh / c.height, wf: w / c.width,
      top: num(d.top, 1.06), bottom: num(d.bottom, -0.06), wide: num(d.wide, 1.1), front: d.front === '1' };
  }
  /** A tap on the hub's stage (client px): if it landed on your player he does your celebration. */
  menuPoke(x: number, y: number) {
    if (!this.menuMode || this.matchActive || this.world.director.name !== 'menu') return false;
    const tk = this.world.taker, cam = this.engine.camera, c = this.engine.renderer.domElement.getBoundingClientRect();
    const sc = Store.profile.look.height || 1;
    const px = (p: THREE.Vector3) => { p.project(cam); return { x: c.left + ((p.x + 1) / 2) * c.width, y: c.top + ((1 - p.y) / 2) * c.height }; };
    const feet = px(new THREE.Vector3(tk.pos.x, 0, tk.pos.z)), head = px(new THREE.Vector3(tk.pos.x, 1.9 * sc, tk.pos.z));
    const tall = Math.abs(feet.y - head.y);
    if (tall < 10) return false;
    const hit = y > head.y - tall * 0.08 && y < feet.y + tall * 0.05 && Math.abs(x - (feet.x + head.x) / 2) < tall * 0.3;
    if (!hit) return false;
    this.menuCelebrate();
    return true;
  }
  /** Your equipped celebration, once, then back to the idle pose (taps while it plays are ignored). */
  menuCelebrate() {
    const now = performance.now();
    if (now < this.menuCelebUntil) return false;
    const tk = this.world.taker;
    const clip = C.CELEBRATIONS[Store.profile.celebration] ?? C.fistPump;
    const dur = clip.loop ? Math.max(2.4, clip.duration * 2.5) : clip.duration + 0.9;
    this.menuCelebUntil = now + dur * 1000 + 60000; // cleared when he is back to idle
    tk.anim.play(clip, { fade: 0.25, restart: true });
    Audio.roar(0.3);
    // back to idle once the clip has played for dur in game time (the animator's clock keeps counting through loops),
    // so a slow frame rate never cuts it short
    const back = () => {
      if (!this.menuMode || this.matchActive || this.world.director.name !== 'menu' || tk.anim.currentName !== clip.name) return;
      if (tk.anim.time < dur - 0.05) { setTimeout(back, 200); return; }
      tk.anim.play(this.menuIdle, { fade: 0.5 });
      this.menuCelebUntil = 0;
    };
    setTimeout(back, dur * 1000);
    return true;
  }
  /** Locker Room / profile camera: the whole player, or (face) a close-up of the head for the face sliders. */
  customiseCamera(face = false) {
    const tk = this.world.taker;
    tk.pos.set(0, 0, PENALTY_SPOT + 1);
    tk.yaw = face ? 0.12 : 0.3;
    tk.anim.play(C.idle, { fade: 0.3 });
    tk.sync();
    const z = PENALTY_SPOT + 1, cam = this.engine.camera;
    // landscape: the player stands right of the panel. Portrait: centred in the clear top of the screen that
    // 'stage' pages leave (checked every frame, so turning the phone reframes him)
    const tall = () => cam.aspect < 1;
    if (face) {
      const hy = 1.66 * (Store.profile.look.height || 1);
      const head = new THREE.Vector3(0, hy, z);
      this.world.director.go('custom', (t) => (tall()
        ? { pos: new THREE.Vector3(Math.sin(t * 0.3) * 0.12, hy + 0.02, z + 2.5), look: new THREE.Vector3(0, hy - 0.32, z), fov: 30 }
        : { pos: new THREE.Vector3(-0.32 + Math.sin(t * 0.3) * 0.12, hy + 0.04, z + 1.25), look: head.clone().add(new THREE.Vector3(-0.2, 0, 0)), fov: 30 }), 0.6);
      return;
    }
    const target = new THREE.Vector3(0, 0.98, z);
    this.world.director.go('custom', (t) => (tall()
      ? { pos: new THREE.Vector3(-0.6 + Math.sin(t * 0.25) * 0.5, 1.0, z + 11.9), look: new THREE.Vector3(-0.05, -0.57, z), fov: 30 }
      : { pos: new THREE.Vector3(-1.1 + Math.sin(t * 0.25) * 0.4, 1.15, z + 4.1), look: target.clone().add(new THREE.Vector3(-0.85, 0, 0)), fov: 32 }), 0.8);
  }

  private update(dt: number, t: number) {
    const inp = this.input;
    if (this.heroKey?.visible && (this.matchActive || this.world.director.name !== 'menu')) this.heroLights(false);
    inp.pollGamepad(dt);
    pollMenuGamepad(this, this.engine.realDt);
    this.syncWake();
    if (!this.matchActive && this.deferred.length) { const d = this.deferred; this.deferred = []; d.forEach((t, i) => setTimeout(() => this.toast(t), 400 + i * 250)); }
    if ((inp.wasPressed('pause') || (this.paused && inp.wasPressed('back'))) && this.matchActive && !closeDialog()) {
      if (this.paused && this.pauseView !== 'main') this.renderPause('main');
      else this.togglePause();
    }
    if (!this.paused) {
      if (this.session) this.session.update(dt);
      else {
        // menu / idle animation
        this.world.taker.update(dt);
        this.world.keeper.updatePreKick(dt, 0.3);
        this.world.keeper.update(dt, this.world.ball?.pos ?? null);
        this.world.ball?.update(dt);
        this.menuExtraUpdate?.(dt);
      }
      this.world.update(dt, t);
      Audio.tickChant(dt, !this.session || this.session.phase === 'intro');
    }
    inp.endFrame();
  }

  // ───────────────────────── screens ─────────────────────────
  show(el: HTMLElement | null) {
    const old = this.screen;
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 300); }
    this.screen = el;
    if (el) { el.classList.add('screen'); this.ui.append(el); }
  }

  private loadingEl: HTMLElement | null = null;
  loading(text: string | null, progress = 0, vs?: { home: TeamDef; away: TeamDef; badge: (t: TeamDef) => string }) {
    if (text === null) { const el = this.loadingEl; this.loadingEl = null; if (el) { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 500); } return; }
    if (!this.loadingEl) {
      this.loadingEl = h('div', { class: 'loading' });
      this.ui.append(this.loadingEl);
    }
    clear(this.loadingEl);
    this.loadingEl.append(
      vs ? h('div', { class: 'vs' }, h('div', { style: { textAlign: 'center' } }, h('img', { src: vs.badge(vs.home) }), h('div', {}, vs.home.name)), h('div', { style: { color: 'var(--gold)', fontSize: '48px' } }, 'VS'), h('div', { style: { textAlign: 'center' } }, h('img', { src: vs.badge(vs.away) }), h('div', {}, vs.away.name)))
        : logo(64),
      h('div', { class: 'bar' }, h('i', { style: { width: `${progress * 100}%` } })),
      h('div', { class: 'display', style: { fontSize: '18px', letterSpacing: '.2em' } }, text),
      h('div', { class: 'tip' }, 'TIP: ' + TIPS[Math.floor(Math.random() * TIPS.length)]),
    );
  }

  /** Stacked notifications: newest at the bottom, at most 3, tap to dismiss, repeats are merged. */
  toast(text: string, ms = 3600) {
    // never cover the HUD mid-kick: notifications that arrive during play wait for the final whistle
    if (this.matchActive && !this.paused) { if (!this.deferred.includes(text)) this.deferred.push(text); return; }
    if (!this.toastBox?.isConnected) { this.toastBox = h('div', { class: 'toasts', 'aria-live': 'polite' }); this.ui.append(this.toastBox); }
    const box = this.toastBox;
    if ([...box.children].some((c) => c.textContent === text && !c.classList.contains('bye'))) return;
    const bye = () => { if (t.classList.contains('bye')) return; t.classList.add('bye'); setTimeout(() => t.remove(), 300); };
    const t = h('div', { class: 'toast', onclick: bye }, text);
    box.append(t);
    const live = [...box.children].filter((c) => !c.classList.contains('bye'));
    if (live.length > 3) (live[0] as HTMLElement).click();
    setTimeout(bye, ms);
  }

  togglePause() {
    if (this.paused) {
      this.paused = false; this.engine.timeScale = this.savedScale; this.pauseEl?.remove(); this.pauseEl = null;
      document.querySelectorAll('#ui .modal.dialog').forEach((d) => d.remove());
      // the key / button that pressed Resume (Space, A) must not also start a shot
      this.input.endFrame();
      return;
    }
    if (!this.matchActive) return;
    this.paused = true; this.savedScale = this.engine.timeScale || 1; this.engine.timeScale = 0;
    this.pauseEl = h('div', { class: 'modal pause' });
    this.ui.append(this.pauseEl);
    this.renderPause('main');
  }
  private renderPause(view: 'main' | 'settings' | 'controls') {
    const el = this.pauseEl;
    if (!el) return;
    this.pauseView = view;
    clear(el);
    const go = (v: 'main' | 'settings' | 'controls') => () => { Audio.ui(v === 'main' ? 'back' : 'select'); this.renderPause(v); };
    const box = h('div', { class: 'box pause-box' });
    if (view === 'main') {
      const quit = async () => {
        if (!(await ask('Quit this match?', 'Quit', 'Keep playing'))) return;
        this.togglePause(); this.onPauseQuit?.();
      };
      const restart = async () => {
        if (!(await ask('Restart from the first kick?', 'Restart', 'Keep playing'))) return;
        this.restartWanted = true; this.togglePause(); this.onPauseQuit?.();
      };
      box.append(
        this.pauseTitle ? h('div', { class: 'crumb' }, this.pauseTitle) : '',
        h('h2', {}, 'Paused'),
        h('button', { class: 'btn primary', 'data-back': '', onclick: () => { Audio.ui('select'); this.togglePause(); } }, 'Resume'),
        this.restartable ? h('button', { class: 'btn', onclick: restart }, 'Restart') : '',
        h('div', { class: 'pause-row' },
          h('button', { class: 'btn', onclick: go('settings') }, 'Settings'),
          h('button', { class: 'btn', onclick: go('controls') }, 'Controls')),
        h('button', { class: 'btn ghost', onclick: quit }, 'Quit match'));
    } else if (view === 'settings') {
      box.append(h('h2', {}, 'Settings'), quickSettings(this), h('div', { class: 'muted pause-note' }, 'More options in Settings on the main menu.'), h('button', { class: 'btn primary', 'data-back': '', onclick: go('main') }, '‹ Back'));
    } else {
      const touch = document.documentElement.classList.contains('touch');
      const tap = Store.settings.powerMode === 'tap';
      let pad = false;
      try { pad = [...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected); } catch { /* not allowed */ }
      const rows: [string, string][] = pad
        ? [['Aim', 'Left stick'], ['Power', tap ? 'Tap A, tap again to lock' : 'Hold A, release'], ['Curve', 'LB / RB'], ['Shot type', 'X Finesse · Y Chip'], ['Look / bluff', 'LT / RT'], ['In goal: move', 'Left stick'], ['In goal: dive', 'Flick the right stick (up jumps)'], ['In goal: stand tall', 'A'], ['Skip', 'View / Back'], ['Pause', 'Menu / Start']]
        : touch
        ? [['Aim', 'Drag on the pitch'], ['Power', tap ? 'Tap SHOOT, tap again to lock' : 'Hold SHOOT, release'], ['Timed finish', 'Tap SHOOT at contact'], ['Shot type', 'Tap the shot buttons'], ['Curve', '◀ ▶'], ['Look / bluff', 'LOOK ◀ ▶'], ['In goal: move', 'Drag'], ['In goal: dive', 'Swipe (angle sets the height)'], ['In goal: stand tall', 'Tap'], ['Skip', 'Tap the screen']]
        : [['Aim', 'Mouse / WASD'], ['Power', tap ? 'Click or Space, again to lock' : 'Hold click or Space'], ['Timed finish', 'Press again at contact'], ['Shot type', '1 – 5'], ['Curve', 'Q / E or wheel'], ['Look / bluff', 'Z / C'], ['In goal: move', 'A / D'], ['In goal: dive', '← → (W high, S low) · ↑ jump · or click'], ['In goal: stand tall', 'Space'], ['Skip / Pause', 'R / Esc']];
      box.append(h('h2', {}, 'Controls'), h('div', { class: 'pause-keys' }, ...rows.map(([k, v]) => h('div', { class: 'kv' }, h('span', {}, k), h('span', { class: 'muted' }, v)))), h('button', { class: 'btn primary', 'data-back': '', onclick: go('main') }, '‹ Back'));
    }
    el.append(box);
  }
}

/** Play for a nation ('' = back to your own club). Copies the nation's kits and flag badge into the profile. */
export function setNation(id: string) {
  const p = Store.profile;
  if (!p.nation && id) p.club = { name: p.team.name, short: p.team.short, kit: { ...p.team.kit }, gkKit: { ...p.team.gkKit }, badge: { ...p.team.badge } };
  const n = id ? nationById(id) : undefined;
  if (n) {
    p.nation = n.id;
    Object.assign(p.team, { name: n.name, short: n.short, kit: { ...n.kit }, gkKit: { ...n.gkKit }, badge: { ...n.badge } });
  } else {
    p.nation = '';
    if (p.club) Object.assign(p.team, { ...p.club, kit: { ...p.club.kit }, gkKit: { ...p.club.gkKit }, badge: { ...p.club.badge } });
  }
  p.nationAsked = true;
  Store.save();
}

export function userPlayer(): PlayerDef {
  const p = Store.profile;
  return { name: p.name, number: p.number, style: 'placement', skill: finishing(), look: { ...p.look }, you: true };
}

export type { StadiumId };
