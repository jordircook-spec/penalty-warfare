import * as THREE from 'three';
import { JOINTS, type Humanoid, type Joint } from '../player/Humanoid';

export type Euler3 = [number, number, number];
export type Pose = Partial<Record<Joint, Euler3>> & { pos?: Euler3 };
export interface Key { t: number; p: Pose; }
export interface Clip { name: string; duration: number; loop: boolean; keys: Key[]; events?: { t: number; name: string }[]; }

const CH: (Joint | 'pos')[] = [...JOINTS, 'pos'];

export function mirrorPose(p: Pose): Pose {
  const o: Pose = {};
  for (const k of Object.keys(p) as (Joint | 'pos')[]) {
    const v = p[k]!;
    if (k === 'pos') { o.pos = [-v[0], v[1], v[2]]; continue; }
    const m = (k.endsWith('L') ? k.slice(0, -1) + 'R' : k.endsWith('R') ? k.slice(0, -1) + 'L' : k) as Joint;
    o[m] = [v[0], -v[1], -v[2]];
  }
  return o;
}
export function mergePose(...ps: Pose[]): Pose { return Object.assign({}, ...ps); }
export function addPose(base: Pose, add: Pose): Pose {
  const o: Pose = { ...base };
  for (const k of Object.keys(add) as (Joint | 'pos')[]) {
    const a = add[k]!, b = base[k] ?? [0, 0, 0];
    o[k] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  return o;
}
export function clip(name: string, duration: number, loop: boolean, keys: Key[], events?: Clip['events']): Clip { return { name, duration, loop, keys, events }; }

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};

/** Sample a clip at time t into out (channel → euler). */
export function sample(c: Clip, t: number, out: Map<string, Euler3>) {
  const K = c.keys, n = K.length;
  let tt = c.loop ? ((t % c.duration) + c.duration) % c.duration : Math.min(Math.max(t, 0), c.duration);
  let i = 0;
  while (i < n - 1 && K[i + 1].t <= tt) i++;
  let i0: number, i1: number, i2: number, i3: number, f: number;
  if (c.loop) {
    i1 = i; i2 = (i + 1) % n;
    const t1 = K[i1].t, t2 = i2 === 0 ? c.duration : K[i2].t;
    if (tt < K[0].t) { i1 = n - 1; i2 = 0; }
    f = (tt - t1) / Math.max(1e-5, t2 - t1);
    i0 = (i1 - 1 + n) % n; i3 = (i2 + 1) % n;
  } else {
    if (i >= n - 1) { i1 = i2 = n - 1; f = 0; } else { i1 = i; i2 = i + 1; f = (tt - K[i1].t) / Math.max(1e-5, K[i2].t - K[i1].t); }
    i0 = Math.max(0, i1 - 1); i3 = Math.min(n - 1, i2 + 1);
  }
  f = Math.min(1, Math.max(0, f));
  for (const ch of CH) {
    const g = (k: number) => K[k].p[ch] ?? ZERO;
    const a = g(i0), b = g(i1), d = g(i2), e = g(i3);
    if (!K[i0].p[ch] && !K[i1].p[ch] && !K[i2].p[ch] && !K[i3].p[ch]) { out.set(ch, ZERO); continue; }
    out.set(ch, [cr(a[0], b[0], d[0], e[0], f), cr(a[1], b[1], d[1], e[1], f), cr(a[2], b[2], d[2], e[2], f)]);
  }
}
const ZERO: Euler3 = [0, 0, 0];

interface Layer { clip: Clip; time: number; speed: number; weight: number; target: number; fade: number; }

export class Animator {
  private layers: Layer[] = [];
  private tmp = new Map<string, Euler3>();
  private qa = new THREE.Quaternion();
  private e = new THREE.Euler();
  private acc = new Map<string, { q: THREE.Quaternion; pos: THREE.Vector3; w: number }>();
  onEvent?: (name: string, clip: string) => void;
  /** procedural additive overrides applied after blending (e.g. head look-at) */
  overrides: Pose = {};

  constructor(public model: Humanoid) {
    for (const ch of CH) this.acc.set(ch, { q: new THREE.Quaternion(), pos: new THREE.Vector3(), w: 0 });
  }

  get current() { return this.layers[this.layers.length - 1]; }
  get currentName() { return this.current?.clip.name ?? ''; }
  get time() { return this.current?.time ?? 0; }

  play(c: Clip, opts: { fade?: number; speed?: number; restart?: boolean; at?: number } = {}) {
    const top = this.current;
    if (top && top.clip === c && !opts.restart) { if (opts.speed !== undefined) top.speed = opts.speed; return; }
    const fade = opts.fade ?? 0.2;
    for (const l of this.layers) { l.target = 0; l.fade = fade; }
    this.layers.push({ clip: c, time: opts.at ?? 0, speed: opts.speed ?? 1, weight: fade <= 0 ? 1 : 0, target: 1, fade });
    if (fade <= 0) this.layers = [this.layers[this.layers.length - 1]];
  }
  setSpeed(s: number) { if (this.current) this.current.speed = s; }

  update(dt: number) {
    if (!this.layers.length) return;
    for (const l of this.layers) {
      const prev = l.time;
      l.time += dt * l.speed;
      if (l === this.current && l.clip.events) {
        for (const ev of l.clip.events) {
          if (l.clip.loop) {
            const a = prev % l.clip.duration, b = l.time % l.clip.duration;
            if ((a <= ev.t && b > ev.t) || (b < a && (ev.t >= a || ev.t < b))) this.onEvent?.(ev.name, l.clip.name);
          } else if (prev <= ev.t && l.time > ev.t) this.onEvent?.(ev.name, l.clip.name);
        }
      }
      const step = l.fade <= 0 ? 1 : dt / l.fade;
      l.weight = l.target > l.weight ? Math.min(l.target, l.weight + step) : Math.max(l.target, l.weight - step);
    }
    this.layers = this.layers.filter((l) => l.weight > 0.001 || l === this.current);
    // blend
    for (const a of this.acc.values()) a.w = 0;
    for (const l of this.layers) {
      sample(l.clip, l.time, this.tmp);
      for (const ch of CH) {
        const v = this.tmp.get(ch) ?? ZERO;
        const a = this.acc.get(ch)!;
        const w = l.weight;
        if (w <= 0) continue;
        const nw = a.w + w, f = w / nw;
        if (ch === 'pos') { if (a.w === 0) a.pos.set(v[0], v[1], v[2]); else a.pos.lerp(new THREE.Vector3(v[0], v[1], v[2]), f); }
        else {
          this.qa.setFromEuler(this.e.set(v[0], v[1], v[2], 'XYZ'));
          if (a.w === 0) a.q.copy(this.qa); else a.q.slerp(this.qa, f);
        }
        a.w = nw;
      }
    }
    const m = this.model;
    for (const j of JOINTS) {
      const a = this.acc.get(j)!;
      m.j[j].quaternion.copy(a.q);
      const o = this.overrides[j];
      if (o) m.j[j].quaternion.multiply(this.qa.setFromEuler(this.e.set(o[0], o[1], o[2], 'XYZ')));
    }
    const p = this.acc.get('pos')!.pos;
    const po = this.overrides.pos;
    m.j.hips.position.set(m.rest.hips.x + p.x + (po?.[0] ?? 0), m.rest.hips.y + p.y + (po?.[1] ?? 0), m.rest.hips.z + p.z + (po?.[2] ?? 0));
    m.tick(dt, this.currentName);
  }
}
