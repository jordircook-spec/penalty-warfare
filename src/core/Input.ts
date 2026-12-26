/**
 * Unified input layer. Gameplay code reads abstract actions (aim vector, charge, confirm, curve...)
 * so mouse/keyboard and gamepad map onto the same API.
 */
export type Action = 'shoot' | 'confirm' | 'back' | 'curveL' | 'curveR' | 'skip' | 'style1' | 'style2' | 'style3' | 'style4' | 'style5' | 'pause' | 'up' | 'down' | 'left' | 'right' | 'lookL' | 'lookR' | 'camera';

const KEYMAP: Record<string, Action> = {
  Space: 'shoot', Enter: 'confirm', Escape: 'pause', Backspace: 'back',
  KeyQ: 'curveL', KeyE: 'curveR', KeyR: 'skip', KeyZ: 'lookL', KeyC: 'lookR', KeyV: 'camera',
  Digit1: 'style1', Digit2: 'style2', Digit3: 'style3', Digit4: 'style4', Digit5: 'style5',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

/**
 * When an input event happened. Gestures are timed from these rather than from when the handler runs, so a slow
 * frame in the middle of a flick or a tap (a busy moment on an older phone) does not make it look slower than it was.
 */
const stamp = (e: Event) => (e.timeStamp > 0 ? e.timeStamp : performance.now());

export class Input {
  /** Normalised pointer, -1..1 */
  mouse = { x: 0, y: 0, down: false, inside: false };
  private held = new Set<Action>();
  private pressed = new Set<Action>();
  private released = new Set<Action>();
  private mouseClicked = false;
  private mouseReleased = false;
  wheel = 0;
  lastDevice: 'kbm' | 'pad' | 'touch' = 'kbm';
  /** True once the player has used a touch screen: gameplay switches to on-screen buttons. */
  touch = false;
  private tapped = false;
  private touchStart: { x: number; y: number; t: number } | null = null;
  private padPrev: boolean[] = [];
  /** Raw keys by code (held / pressed this frame): the keeper uses A/D to move and the arrows to dive. */
  private codesHeld = new Set<string>();
  private codesPressed = new Set<string>();
  /** Gamepad sticks, -1..1 (y down); on = a pad is connected. */
  pad = { lx: 0, ly: 0, rx: 0, ry: 0, on: false };
  /** A finger on the pitch: where it started and where it is now (CSS px). */
  drag: { x0: number; y0: number; x: number; y: number; t0: number } | null = null;
  private dragId = -1;
  private trail: { x: number; y: number; t: number }[] = [];
  private swiped: { dx: number; dy: number; speed: number } | null = null;

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.codesHeld.has(e.code)) this.codesPressed.add(e.code);
      this.codesHeld.add(e.code);
      const a = KEYMAP[e.code];
      if (!a) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT') e.preventDefault();
      }
      if (!this.held.has(a)) this.pressed.add(a);
      this.held.add(a);
      this.lastDevice = 'kbm';
    });
    window.addEventListener('keyup', (e) => {
      this.codesHeld.delete(e.code);
      const a = KEYMAP[e.code];
      if (!a) return;
      this.held.delete(a);
      this.released.add(a);
    });
    const setPos = (e: PointerEvent) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
      this.mouse.inside = true;
    };
    target.addEventListener('pointermove', (e) => {
      // touch: only drags aim (a resting finger generates no moves); mouse: hover aims
      setPos(e);
      if (e.pointerType !== 'touch') this.lastDevice = 'kbm';
      else if (this.drag && e.pointerId === this.dragId) {
        this.drag.x = e.clientX; this.drag.y = e.clientY;
        const now = stamp(e);
        this.trail.push({ x: e.clientX, y: e.clientY, t: now });
        while (this.trail.length > 2 && now - this.trail[0].t > 200) this.trail.shift();
      }
    });
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        // a finger on the pitch aims (drag) or taps (skip / timing / keeper dive) — it never charges a shot;
        // charging uses the on-screen SHOOT button, which feeds press('shoot') / release('shoot').
        this.touch = true; this.lastDevice = 'touch';
        setPos(e);
        this.touchStart = { x: e.clientX, y: e.clientY, t: stamp(e) };
        if (!this.drag) {
          this.drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: stamp(e) };
          this.dragId = e.pointerId;
          this.trail = [{ x: e.clientX, y: e.clientY, t: stamp(e) }];
        }
        return;
      }
      if (e.button !== 0) return;
      this.mouse.down = true;
      this.mouseClicked = true;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') {
        const s = this.touchStart;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 22 && stamp(e) - s.t < 400) this.tapped = true;
        this.touchStart = null;
        if (this.drag && e.pointerId === this.dragId) {
          // a flick (fast at the moment of release) is a swipe; its direction is the last ~140 ms of movement
          const d = this.drag, now = stamp(e);
          const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
          const old = this.trail.find((p) => now - p.t <= 140) ?? this.trail[0];
          const fx = e.clientX - old.x, fy = e.clientY - old.y, speed = Math.hypot(fx, fy) / Math.max(16, now - old.t);
          if (!this.tapped && dist >= 36 && speed >= 0.35) {
            const recent = Math.hypot(fx, fy) > 18;
            this.swiped = { dx: recent ? fx : e.clientX - d.x0, dy: recent ? fy : e.clientY - d.y0, speed };
          }
          this.drag = null; this.dragId = -1; this.trail = [];
        }
        return;
      }
      if (e.button !== 0) return;
      if (this.mouse.down) this.mouseReleased = true;
      this.mouse.down = false;
    });
    window.addEventListener('pointercancel', () => { this.touchStart = null; this.drag = null; this.dragId = -1; this.trail = []; });
    // keys held while the window loses focus never send keyup
    window.addEventListener('blur', () => { this.codesHeld.clear(); });
    target.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
  }

  isHeld(a: Action) { return this.held.has(a); }
  wasPressed(a: Action) { return this.pressed.has(a); }
  wasReleased(a: Action) { return this.released.has(a); }
  /** Mouse click or a touch tap on the pitch this frame. */
  get clicked() { return this.mouseClicked || this.tapped; }
  /** Mouse button pressed this frame (not touch taps) — used to start charging a shot. */
  get mousePressed() { return this.mouseClicked; }
  /** A touch tap on the pitch this frame. */
  get tap() { return this.tapped; }
  /** A touch flick on the pitch that ended this frame: direction in CSS px (y down) and speed in px/ms. */
  get swipe() { return this.swiped; }
  /** Raw key state by KeyboardEvent.code. */
  keyHeld(code: string) { return this.codesHeld.has(code); }
  keyPressed(code: string) { return this.codesPressed.has(code); }

  /** Virtual buttons (on-screen touch controls). */
  press(a: Action) { if (!this.held.has(a)) this.pressed.add(a); this.held.add(a); }
  release(a: Action) { if (this.held.has(a)) { this.held.delete(a); this.released.add(a); } }
  get mouseUp() { return this.mouseReleased; }

  /** Gamepad support: left stick drives virtual pointer, A = shoot, LB/RB curve, LT/RT look, X/Y styles, B back. */
  pollGamepad(dt: number) {
    const pads = navigator.getGamepads?.() ?? [];
    const p = pads.find((g) => g && g.connected);
    if (!p) { this.pad.on = false; return; }
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    this.pad = { lx: ax, ly: ay, rx: p.axes[2] ?? 0, ry: p.axes[3] ?? 0, on: true };
    if (Math.hypot(this.pad.rx, this.pad.ry) > 0.5) this.lastDevice = 'pad';
    if (Math.abs(ax) > 0.15 || Math.abs(ay) > 0.15) {
      this.mouse.x = Math.max(-1, Math.min(1, this.mouse.x + ax * dt * 1.6));
      this.mouse.y = Math.max(-1, Math.min(1, this.mouse.y - ay * dt * 1.6));
      this.lastDevice = 'pad';
    }
    const map: [number, Action][] = [[0, 'shoot'], [1, 'back'], [2, 'style3'], [3, 'style4'], [4, 'curveL'], [5, 'curveR'], [6, 'lookL'], [7, 'lookR'], [9, 'pause'], [8, 'skip'], [10, 'camera']];
    for (const [i, a] of map) {
      const b = !!p.buttons[i]?.pressed;
      if (b && !this.padPrev[i]) { this.pressed.add(a); this.held.add(a); this.lastDevice = 'pad'; }
      if (!b && this.padPrev[i]) { this.held.delete(a); this.released.add(a); }
      this.padPrev[i] = b;
    }
  }

  /** Call at the end of every frame. */
  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mouseClicked = false;
    this.mouseReleased = false;
    this.tapped = false;
    this.swiped = null;
    this.codesPressed.clear();
    this.wheel = 0;
  }
}
