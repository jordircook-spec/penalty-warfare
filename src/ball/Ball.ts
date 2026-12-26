import * as THREE from 'three';
import { BALL, GOAL, GRAVITY } from '../physics/constants';
import { closestOnSegment, type Capsule } from '../physics/Colliders';
import { canvas } from '../stadium/textures';
import { ballDesign, type BallDesign } from '../modes/Season';
import type { Net } from '../stadium/Net';

export type BallEvent =
  | { type: 'post'; side: number; speed: number }
  | { type: 'bar'; speed: number }
  | { type: 'keeper'; part: Capsule['part']; speed: number; result: 'catch' | 'parry' | 'block' }
  | { type: 'goal' }
  | { type: 'wide' }
  | { type: 'over' }
  | { type: 'net'; speed: number }
  | { type: 'bounce'; speed: number }
  | { type: 'board'; speed: number };

/** Physical constants for an air-resistance + Magnus model (size-5 ball). */
const RHO = 1.2, AREA = Math.PI * BALL.r * BALL.r;
export const DRAG_K = (0.5 * RHO * 0.25 * AREA) / BALL.mass; // a = -k |v| v
export const MAGNUS_K = 0.0052;                                // a = k (ω × v)
const SPIN_DECAY = 0.35;

export function ballAccel(v: THREE.Vector3, w: THREE.Vector3, out: THREE.Vector3) {
  const s = v.length();
  out.set(0, -GRAVITY, 0);
  out.addScaledVector(v, -DRAG_K * s);
  const mx = w.y * v.z - w.z * v.y, my = w.z * v.x - w.x * v.z, mz = w.x * v.y - w.y * v.x;
  out.x += MAGNUS_K * mx; out.y += MAGNUS_K * my; out.z += MAGNUS_K * mz;
  return out;
}

function ballTexture(d: BallDesign = ballDesign()) {
  const [c, g] = canvas(1024, 512);
  g.fillStyle = d.base; g.fillRect(0, 0, 1024, 512);
  // original panel graphic: interlocking swooshes
  const cols = d.cols;
  for (let k = 0; k < 6; k++) {
    g.save();
    g.translate((k * 1024) / 6 + 80, 256);
    g.rotate(k % 2 ? 0.5 : -0.5);
    g.fillStyle = cols[k % 3];
    g.beginPath(); g.moveTo(-90, -40); g.quadraticCurveTo(0, -140, 90, -40); g.quadraticCurveTo(0, -90, -90, -40); g.fill();
    g.beginPath(); g.moveTo(-70, 60); g.quadraticCurveTo(0, 150, 80, 50); g.quadraticCurveTo(0, 100, -70, 60); g.fill();
    g.restore();
  }
  // seams
  const dark = parseInt(d.base.slice(1, 3), 16) + parseInt(d.base.slice(3, 5), 16) + parseInt(d.base.slice(5, 7), 16) < 300;
  g.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.25)'; g.lineWidth = 3;
  for (let x = 0; x < 1024; x += 170) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 60, 170, x - 60, 340, x, 512); g.stroke(); }
  g.beginPath(); g.moveTo(0, 256); g.lineTo(1024, 256); g.stroke();
  g.fillStyle = d.ink; g.font = '800 italic 44px "Barlow Condensed", Arial'; g.fillText(d.label, 470, 300);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Ball {
  mesh: THREE.Mesh;
  shadowBlob: THREE.Mesh;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  spin = new THREE.Vector3();
  prev = new THREE.Vector3();
  active = false;
  /** When set, ball follows this function (held by keeper / at feet) */
  attached: (() => THREE.Vector3) | null = null;
  crossedLine = false;
  outcomeEvent: 'goal' | 'wide' | 'over' | null = null;
  touchedKeeper = false;
  touchedWood = false;
  events: BallEvent[] = [];
  knuckle = 0;
  colliders: Capsule[] = [];
  /** Called on keeper contact; decides catch/parry. */
  keeperContact?: (part: Capsule['part'], speed: number, point: THREE.Vector3) => 'catch' | 'parry' | 'block';
  boardZ = -4.2;
  private acc = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  time = 0;
  trail: THREE.Mesh;
  private trailPts: THREE.Vector3[] = [];

  /** Swap the ball's design (season reward balls). */
  setDesign(d: BallDesign = ballDesign()) {
    const m = this.mesh.material as THREE.MeshPhysicalMaterial;
    m.map?.dispose(); m.map = ballTexture(d); m.needsUpdate = true;
  }

  constructor(private net: Net) {
    const g = new THREE.SphereGeometry(BALL.r, 48, 32);
    const m = new THREE.MeshPhysicalMaterial({ map: ballTexture(), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = true;
    this.shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    // motion trail ribbon
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 2 * 3), 3));
    tg.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(24 * 2), 1));
    const idx: number[] = [];
    for (let i = 0; i < 23; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0,0.97,0.9), vA*0.35); }',
    }));
    this.trail.frustumCulled = false;
  }

  place(p: THREE.Vector3) {
    this.pos.copy(p); this.prev.copy(p); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0);
    this.active = false; this.attached = null; this.crossedLine = false; this.outcomeEvent = null;
    this.touchedKeeper = false; this.touchedWood = false; this.events = []; this.time = 0; this.knuckle = 0;
    this.trailPts = [];
    this.mesh.quaternion.identity();
    this.sync();
  }

  kick(v: THREE.Vector3, w: THREE.Vector3, knuckle = 0) {
    this.vel.copy(v); this.spin.copy(w); this.active = true; this.attached = null; this.knuckle = knuckle; this.time = 0;
  }

  update(dt: number) {
    if (this.attached) {
      const p = this.attached();
      this.vel.subVectors(p, this.pos).divideScalar(Math.max(dt, 1e-4));
      this.pos.copy(p);
      this.mesh.rotateX(dt * 2);
      this.sync();
      return;
    }
    if (!this.active) { this.sync(); return; }
    const sub = Math.max(4, Math.ceil(this.vel.length() * dt / 0.03));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) this.step(h);
    // visual spin
    const wl = this.spin.length() + this.rollSpin();
    if (wl > 1e-3) {
      const axis = this.spin.lengthSq() > 1e-4 ? this.tmp.copy(this.spin).normalize() : this.tmp.set(-this.vel.z, 0, this.vel.x).normalize();
      this.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, wl * dt));
    }
    this.sync();
    this.updateTrail();
  }

  private rollSpin() { return this.pos.y < BALL.r + 0.01 ? Math.hypot(this.vel.x, this.vel.z) / BALL.r : 0; }

  private step(h: number) {
    this.time += h;
    this.prev.copy(this.pos);
    ballAccel(this.vel, this.spin, this.acc);
    // knuckleball wobble for low-spin power shots
    if (this.knuckle > 0 && this.time < 0.8) {
      const t = this.time;
      this.acc.x += Math.sin(t * 23 + this.knuckle * 10) * 2.2 * this.knuckle;
      this.acc.y += Math.cos(t * 17 + this.knuckle * 7) * 1.4 * this.knuckle;
    }
    this.vel.addScaledVector(this.acc, h);
    this.pos.addScaledVector(this.vel, h);
    this.spin.multiplyScalar(Math.exp(-SPIN_DECAY * h));

    this.collideGround();
    this.collideFrame();
    this.collideKeeper(h);
    this.collideNet(h);
    this.collideBoards();
    this.checkLine();
  }

  private collideGround() {
    const r = BALL.r;
    if (this.pos.y >= r) return;
    this.pos.y = r;
    if (this.vel.y < -0.6) {
      const sp = -this.vel.y;
      this.vel.y = sp * 0.58;
      // friction impulse at contact; spin couples into horizontal velocity
      const vx = this.vel.x + this.spin.z * r * 0.4, vz = this.vel.z - this.spin.x * r * 0.4;
      this.vel.x = vx * 0.86; this.vel.z = vz * 0.86;
      this.spin.multiplyScalar(0.5);
      if (sp > 1.5) this.events.push({ type: 'bounce', speed: sp });
    } else {
      this.vel.y = 0;
      // rolling resistance on grass
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 0) {
        const dec = Math.min(hs, (0.9 + hs * 0.08) / 60);
        this.vel.x -= (this.vel.x / hs) * dec; this.vel.z -= (this.vel.z / hs) * dec;
      }
      this.spin.multiplyScalar(0.98);
    }
  }

  private segCollide(a: THREE.Vector3, b: THREE.Vector3, rad: number, rest: number, vel: THREE.Vector3 | null): THREE.Vector3 | null {
    const c = closestOnSegment(a, b, this.pos, this.tmp);
    const d = this.tmp2.subVectors(this.pos, c);
    const dist = d.length(), R = rad + BALL.r;
    if (dist >= R || dist < 1e-6) return null;
    const n = d.divideScalar(dist);
    this.pos.copy(c).addScaledVector(n, R + 1e-4);
    const rel = vel ? this.vel.clone().sub(vel) : this.vel.clone();
    const vn = rel.dot(n);
    if (vn < 0) {
      const vt = rel.clone().addScaledVector(n, -vn);
      rel.copy(vt.multiplyScalar(0.85)).addScaledVector(n, -vn * rest);
      this.vel.copy(rel);
      if (vel) this.vel.add(vel);
      // spin disruption
      this.spin.multiplyScalar(0.4).add(new THREE.Vector3().crossVectors(n, vt).multiplyScalar(-1 / BALL.r * 0.2));
      return n.clone().multiplyScalar(-vn);
    }
    return null;
  }

  private collideFrame() {
    const hw = GOAL.halfWidth + GOAL.postR, H = GOAL.height + GOAL.postR, z = GOAL.lineZ;
    for (const s of [-1, 1]) {
      const hit = this.segCollide(new THREE.Vector3(s * hw, 0, z), new THREE.Vector3(s * hw, H, z), GOAL.postR, 0.72, null);
      if (hit) { this.touchedWood = true; this.events.push({ type: 'post', side: s, speed: hit.length() }); }
    }
    const bar = this.segCollide(new THREE.Vector3(-hw, H, z), new THREE.Vector3(hw, H, z), GOAL.postR, 0.68, null);
    if (bar) { this.touchedWood = true; this.events.push({ type: 'bar', speed: bar.length() }); }
  }

  private collideKeeper(h: number) {
    for (const c of this.colliders) {
      const closest = closestOnSegment(c.a, c.b, this.pos, new THREE.Vector3());
      if (closest.distanceTo(this.pos) >= c.r + BALL.r) continue;
      const relSpeed = this.vel.clone().sub(c.vel).length();
      if (this.touchedKeeper && relSpeed < 1) continue;
      const result = this.keeperContact?.(c.part, relSpeed, closest) ?? 'parry';
      if (!this.touchedKeeper) this.events.push({ type: 'keeper', part: c.part, speed: relSpeed, result });
      this.touchedKeeper = true;
      if (result === 'catch') return; // controller attaches the ball
      const rest = c.part === 'hand' ? (result === 'parry' ? 0.5 : 0.3) : c.part === 'leg' || c.part === 'foot' ? 0.45 : 0.25;
      this.segCollide(c.a, c.b, c.r, rest, c.vel);
      // gloves/limbs push the ball away from goal when parried
      if (c.part === 'hand' && result === 'parry') this.vel.z = Math.max(this.vel.z, Math.abs(this.vel.z) * 0.15);
    }
    void h;
  }

  private collideNet(h: number) {
    const p = this.pos, v = this.vel, r = BALL.r;
    const hw = GOAL.halfWidth + GOAL.postR;
    const zl = GOAL.lineZ;
    if (p.z > zl + 0.3 || p.z < zl - GOAL.depth - 1.2 || Math.abs(p.x) > hw + 0.8 || p.y > GOAL.height + 1) return;
    const K = 2600, C = 30;
    let hit = 0;
    const inside = p.z < zl && Math.abs(p.x) < hw + 0.3;
    const backZ = (y: number) => zl - 1.1 - ((GOAL.height - y) / GOAL.height) * (GOAL.depth - 1.1);
    if (inside && p.y < GOAL.height + 0.3) {
      // back panel (sloped) — spring-damper against the rest surface
      const pen = backZ(p.y) - (p.z - r);
      if (pen > 0) { const a = K * pen - C * 2 * v.z; v.z += a * h; v.x *= 1 - 3 * h; v.y *= 1 - 2 * h; hit += pen; }
      // roof
      if (p.z < zl - 0.1) { const pen2 = p.y + r - (GOAL.height + 0.02); if (pen2 > 0 && Math.abs(p.x) < hw) { v.y += (-K * pen2 - C * 2 * v.y) * h; hit += pen2; } }
      // side panels (from inside)
      for (const s of [-1, 1]) {
        const pen3 = s * (p.x + s * r) - hw;
        if (pen3 > 0 && Math.abs(p.x) < hw + 0.3) { v.x += (-s * K * pen3 - C * 2 * v.x) * h; hit += pen3; }
      }
    } else if (p.z < zl && p.z > backZ(Math.min(p.y, GOAL.height)) - 0.2) {
      // from outside: side netting & roof act as membranes
      for (const s of [-1, 1]) {
        if (s * p.x > hw && s * p.x < hw + r && p.y < GOAL.height) { const pen = hw + r - s * p.x; v.x += s * (K * pen + (s * v.x < 0 ? C * Math.abs(v.x) : 0)) * h; hit += pen; }
      }
      if (p.y > GOAL.height && p.y < GOAL.height + r + 0.02 && Math.abs(p.x) < hw) { const pen = GOAL.height + r + 0.02 - p.y; v.y += (K * 0.5 * pen + (v.y < 0 ? -C * v.y : 0)) * h; v.x *= 1 - 2 * h; v.z *= 1 - 2 * h; hit += pen; }
    }
    const visual = this.net.collideBall(p, r);
    if ((hit > 0.02 || visual > 0.05) && !this.events.some((e) => e.type === 'net')) this.events.push({ type: 'net', speed: v.length() });
  }

  private collideBoards() {
    const p = this.pos, r = BALL.r;
    if (p.z - r < this.boardZ && p.z > this.boardZ - 0.6 && p.y < 0.95 && Math.abs(p.x) < 30 && this.vel.z < 0) {
      const sp = -this.vel.z;
      this.pos.z = this.boardZ + r;
      this.vel.z = sp * 0.35; this.vel.x *= 0.7;
      this.events.push({ type: 'board', speed: sp });
    }
    if (p.z < -12 || p.y > 30) { this.vel.set(0, 0, 0); this.active = false; }
  }

  private checkLine() {
    if (this.outcomeEvent) return;
    const zLine = GOAL.goalPlaneZ - BALL.r; // ball wholly over the line
    if (this.prev.z >= zLine && this.pos.z < zLine) {
      const f = (this.prev.z - zLine) / (this.prev.z - this.pos.z);
      const x = this.prev.x + (this.pos.x - this.prev.x) * f, y = this.prev.y + (this.pos.y - this.prev.y) * f;
      if (Math.abs(x) < GOAL.halfWidth && y < GOAL.height) { this.outcomeEvent = 'goal'; this.events.push({ type: 'goal' }); }
      else if (y >= GOAL.height && Math.abs(x) < GOAL.halfWidth + 1.5) { this.outcomeEvent = 'over'; this.events.push({ type: 'over' }); }
      else { this.outcomeEvent = 'wide'; this.events.push({ type: 'wide' }); }
      this.crossedLine = true;
    }
  }

  private updateTrail() {
    const sp = this.vel.length();
    this.trailPts.unshift(this.pos.clone());
    if (this.trailPts.length > 24) this.trailPts.pop();
    const pa = this.trail.geometry.attributes.position as THREE.BufferAttribute, al = this.trail.geometry.attributes.alpha as THREE.BufferAttribute;
    const w = BALL.r * 0.7;
    for (let i = 0; i < 24; i++) {
      const p = this.trailPts[Math.min(i, this.trailPts.length - 1)] ?? this.pos;
      pa.setXYZ(i * 2, p.x, p.y + w, p.z); pa.setXYZ(i * 2 + 1, p.x, p.y - w, p.z);
      const a = (1 - i / 24) * Math.min(1, Math.max(0, (sp - 14) / 12));
      al.setX(i * 2, a); al.setX(i * 2 + 1, a);
    }
    pa.needsUpdate = true; al.needsUpdate = true;
  }

  sync() {
    this.mesh.position.copy(this.pos);
    this.shadowBlob.position.set(this.pos.x, 0.006, this.pos.z);
    const hgt = Math.max(0, this.pos.y - BALL.r);
    const s = 1 + hgt * 0.6;
    this.shadowBlob.scale.set(s, 1, s);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.35 / (1 + hgt * 1.5);
  }

  /** Returns and clears pending events. */
  drain() { const e = this.events; this.events = []; return e; }
}
