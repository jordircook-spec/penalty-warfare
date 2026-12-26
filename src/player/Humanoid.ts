import * as THREE from 'three';
import type { Appearance, Badge, Kit } from '../data/types';
import { drawBadge } from '../ui/badge';
import { shade } from '../stadium/textures';
import { hairShell, beardShell, skinNormalMap, sweep, rings, vLin, headGeometry, headSurface, fabricNormalMap, eyeTexture, type ChainLink, type BoneWeights } from './BodyMesh';
import { CharacterAsset, EXPRESSIONS, HAIR_MESHES, gestureOf, hairModel, moodOf, poseHands, seededRandom, skinColour, variationOf, type CharacterInstance } from './CharacterAsset';
import { EXTRA_HAIR, EXTRA_PART, capPattern, hairExtra } from './hairStyles';

const WARM = new THREE.Color('#ff8f70'), WHITE = new THREE.Color('#ffffff');
/** how much denser the stubble layer is drawn under a full beard */
const BEARD_SHADOW = 2;

export type Joint = 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'shoulderL' | 'elbowL' | 'wristL' | 'shoulderR' | 'elbowR' | 'wristR'
  | 'thighL' | 'kneeL' | 'ankleL' | 'thighR' | 'kneeR' | 'ankleR';
export const JOINTS: Joint[] = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR', 'thighL', 'kneeL', 'ankleL', 'thighR', 'kneeR', 'ankleR'];

/** Bone lengths (metres, at height scale 1) */
export const BONES = { hipY: 1.0, spine: 0.1, chest: 0.2, neck: 0.23, head: 0.08, shoulderX: 0.19, shoulderY: 0.2, upperArm: 0.29, foreArm: 0.26, hipX: 0.095, thigh: 0.45, shin: 0.45 };

export interface KitTextures { shirt: THREE.CanvasTexture; sleeve: THREE.CanvasTexture; shorts: THREE.CanvasTexture; socks: THREE.CanvasTexture; }

export function makeKitTextures(kit: Kit, number: number, badge: Badge | null, name?: string): KitTextures {
  const S = 512;
  const mk = () => { const c = document.createElement('canvas'); c.width = S; c.height = S; return [c, c.getContext('2d')!] as const; };
  const [c, g] = mk();
  g.fillStyle = kit.primary; g.fillRect(0, 0, S, S);
  g.fillStyle = kit.secondary;
  // u: 0 front centre, 0.25 player's left side, 0.5 back, 0.75 right. v: canvas top = neck
  switch (kit.pattern) {
    case 'stripes': for (let x = 0; x < S; x += 64) g.fillRect(x + 16, 0, 32, S); break;
    case 'pinstripe': for (let x = 0; x < S; x += 24) g.fillRect(x, 0, 3, S); break;
    case 'hoops': for (let y = 40; y < S; y += 90) g.fillRect(0, y, S, 44); break;
    case 'halves': g.fillRect(S / 2, 0, S / 2, S); break;
    case 'sash': g.save(); g.beginPath(); g.moveTo(S * 0.15, 0); g.lineTo(S * 0.25, 0); g.lineTo(S * 0.9, S); g.lineTo(S * 0.8, S); g.closePath(); g.fill(); g.restore();
      g.beginPath(); g.moveTo(S * -0.85, 0); g.lineTo(S * -0.75, 0); g.lineTo(S * -0.1, S); g.lineTo(S * -0.2, S); g.fill(); break;
    case 'chevron': g.beginPath(); g.moveTo(S * -0.2, S * 0.2); g.lineTo(0, S * 0.42); g.lineTo(S * 0.2, S * 0.2); g.lineTo(S * 0.2, S * 0.3); g.lineTo(0, S * 0.52); g.lineTo(S * -0.2, S * 0.3); g.fill();
      g.beginPath(); g.moveTo(S * 0.8, S * 0.2); g.lineTo(S, S * 0.42); g.lineTo(S * 1.2, S * 0.2); g.lineTo(S * 1.2, S * 0.3); g.lineTo(S, S * 0.52); g.lineTo(S * 0.8, S * 0.3); g.fill(); break;
  }
  // collar & side panels: every kit has its own neck (a plain crew, a V insert or a buttoned placket) and cuffs
  const { collar, cuff } = kitTrim(kit);
  // (the front of the neckline sits a little lower on the texture than the back: front trims reach further down)
  g.fillStyle = kit.secondary; g.fillRect(0, 0, S, collar === 'crew' ? 14 : 12);
  if (collar === 'v') {
    // the V at the front centre (u = 0, which wraps round to u = 1)
    g.strokeStyle = kit.secondary; g.lineWidth = 12; g.lineJoin = 'miter';
    for (const x0 of [0, S]) { g.beginPath(); g.moveTo(x0 - S * 0.085, 0); g.lineTo(x0, S * 0.15); g.lineTo(x0 + S * 0.085, 0); g.stroke(); }
  } else if (collar === 'placket') {
    // a buttoned placket down from the neck
    for (const x0 of [0, S]) {
      g.fillStyle = shade(kit.primary, -0.12); g.fillRect(x0 - S * 0.018, 0, S * 0.036, S * 0.2);
      g.fillStyle = kit.secondary; g.fillRect(x0 - S * 0.018, 0, 3, S * 0.2); g.fillRect(x0 + S * 0.018 - 3, 0, 3, S * 0.2); g.fillRect(x0 - S * 0.018, S * 0.2 - 3, S * 0.036, 3);
      for (const y of [0.09, 0.15]) { g.beginPath(); g.arc(x0, S * y, 4, 0, Math.PI * 2); g.fill(); }
    }
  }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(S * 0.22, 0, S * 0.06, S); g.fillRect(S * 0.72, 0, S * 0.06, S);
  // fabric weave
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < S; y += 4) g.fillRect(0, y, S, 1);
  // number on the back
  const numCol = contrast(kit.primary, kit.secondary);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${Math.round(S * 0.36)}px "Barlow Condensed", Impact, sans-serif`;
  g.lineWidth = 8; g.strokeStyle = shade(numCol === '#ffffff' ? '#000000' : kit.primary, -0.4);
  g.strokeText(String(number), S * 0.5, S * 0.47);
  g.fillStyle = numCol; g.fillText(String(number), S * 0.5, S * 0.47);
  if (name) { g.font = `700 ${Math.round(S * 0.07)}px "Barlow Condensed", Arial Narrow, sans-serif`; g.fillText(name.toUpperCase(), S * 0.5, S * 0.2); }
  // front: small number + crest
  g.font = `800 ${Math.round(S * 0.1)}px "Barlow Condensed", Impact, sans-serif`;
  g.fillText(String(number), S * 0.93, S * 0.3);
  if (badge) drawBadge(g, badge, S * 0.075, S * 0.28, S * 0.1);
  const shirt = new THREE.CanvasTexture(c);

  const [c2, g2] = mk();
  g2.fillStyle = kit.primary; g2.fillRect(0, 0, S, S);
  if (kit.pattern === 'hoops') { g2.fillStyle = kit.secondary; for (let y = 40; y < S; y += 90) g2.fillRect(0, y, S, 44); }
  g2.fillStyle = kit.secondary;
  if (cuff === 'band') g2.fillRect(0, S - 50, S, 50);
  else if (cuff === 'stripes') { g2.fillRect(0, S - 22, S, 22); g2.fillRect(0, S - 56, S, 14); }
  else g2.fillRect(0, S - 14, S, 14);
  const sleeve = new THREE.CanvasTexture(c2);

  const [c3, g3] = mk();
  g3.fillStyle = kit.shorts; g3.fillRect(0, 0, S, S);
  g3.fillStyle = kit.shorts === kit.secondary ? kit.primary : kit.secondary;
  g3.fillRect(S * 0.22, 0, 14, S); g3.fillRect(S * 0.72, 0, 14, S);
  g3.fillRect(0, S - 18, S, 18);
  const shorts = new THREE.CanvasTexture(c3);

  const [c4, g4] = mk();
  g4.fillStyle = kit.socks; g4.fillRect(0, 0, S, S);
  g4.fillStyle = kit.socks === kit.secondary ? kit.primary : kit.secondary;
  g4.fillRect(0, 30, S, 40);
  g4.fillStyle = 'rgba(0,0,0,0.08)'; for (let x = 0; x < S; x += 6) g4.fillRect(x, 0, 2, S);
  const socks = new THREE.CanvasTexture(c4);
  for (const t of [shirt, sleeve, shorts, socks]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = true; }
  return { shirt, sleeve, shorts, socks };
}

/** a kit's neck and cuffs, fixed by its colours and pattern (so every kit keeps the same trim) */
export function kitTrim(kit: Kit): { collar: 'crew' | 'v' | 'placket'; cuff: 'band' | 'stripes' | 'thin' } {
  let h = 2166136261;
  for (const ch of kit.primary + kit.secondary + kit.pattern + kit.shorts) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h >>>= 0;
  return { collar: (['crew', 'v', 'placket'] as const)[h % 3], cuff: (['band', 'stripes', 'thin'] as const)[(h >>> 8) % 3] };
}

/**
 * Grass stains on one player's own kit textures: a keeper who lands on his side (left/right, the player's own) and a
 * knee slide (the knees). They build up over a match; a new kit starts clean.
 */
export function stainKit(t: KitTextures, where: 'left' | 'right' | 'knees', seed: number) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const smear = (tex: THREE.CanvasTexture, u: number, v0: number, v1: number, w: number, n: number) => {
    const cv = tex.image as HTMLCanvasElement, g = cv.getContext('2d');
    if (!g) return;
    const S = cv.width;
    // drawn at x and again one width over, so a smear across the front centre wraps round the seam
    const twice = (x: number, draw: (x: number) => void) => { draw(x); if (x < S * 0.15) draw(x + S); if (x > S * 0.85) draw(x - S); };
    g.save();
    g.lineCap = 'round';
    // a faint wash where he hit the ground...
    const cx = u * S, cy = (v0 + v1) / 2 * S;
    twice(cx, (x) => { g.fillStyle = `rgba(74,92,40,${0.06 + r() * 0.04})`; g.beginPath(); g.ellipse(x, cy, w * S * 0.45, (v1 - v0) * S * 0.45, 0, 0, Math.PI * 2); g.fill(); });
    // ...and fine streaks of grass and a little mud along the slide
    for (let i = 0; i < n; i++) {
      const x = (u + (r() - 0.5) * w) * S, y = (v0 + r() * (v1 - v0)) * S, len = S * (0.03 + r() * 0.09), tilt = (r() - 0.5) * 0.35;
      g.strokeStyle = r() < 0.75 ? `rgba(${52 + r() * 22},${80 + r() * 28},${26 + r() * 14},${0.14 + r() * 0.16})` : `rgba(${92 + r() * 20},${72 + r() * 12},${44 + r() * 10},${0.1 + r() * 0.12})`;
      g.lineWidth = 1.5 + r() * 4;
      twice(x, (x) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(tilt) * len, y + Math.cos(tilt) * len); g.stroke(); });
    }
    g.restore();
    tex.needsUpdate = true;
  };
  if (where === 'knees') {
    // the front of the shorts' hem and the socks' fronts
    smear(t.shorts, 0, 0.72, 0.98, 0.2, 22);
    smear(t.socks, 0, 0.0, 0.3, 0.22, 14);
    return;
  }
  const u = where === 'left' ? 0.25 : 0.75;
  smear(t.shorts, u, 0.25, 0.95, 0.16, 30);
  smear(t.shirt, u, 0.45, 0.95, 0.14, 18);
}

function contrast(a: string, b: string) {
  const la = new THREE.Color(a).getHSL({ h: 0, s: 0, l: 0 }).l, lb = new THREE.Color(b).getHSL({ h: 0, s: 0, l: 0 }).l;
  return Math.abs(la - lb) > 0.25 ? b : la > 0.5 ? '#111111' : '#ffffff';
}

/**
 * A procedurally modelled footballer. The rig is a hierarchy of joints; mesh segments hang from joints.
 * Implements the `CharacterModel` contract (joints map, world-space queries, appearance setters) so a
 * skinned glTF character could be dropped in behind the same interface.
 */
export class Humanoid {
  root = new THREE.Group();        // world placement (position on ground, yaw)
  body = new THREE.Group();        // whole-body orientation (used for dives)
  j = {} as Record<Joint, THREE.Object3D>;
  rest = {} as Record<Joint, THREE.Vector3>;
  mats: Record<string, THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = {};
  private hairGroup = new THREE.Group();
  private beard?: THREE.Mesh;
  private gloveMeshes: THREE.Mesh[] = [];
  private handMeshes: THREE.Mesh[] = [];
  private kitTex?: KitTextures;
  /** goalkeeper gloves and top on */
  private gear = false;
  scale = 1;
  heldItem?: THREE.Object3D;
  /** the detailed rigged model when it is in use; null = the classic procedural body */
  readonly detail: CharacterInstance | null;
  private blink = { next: 1 + Math.random() * 3, t: -1, targets: [] as [THREE.Mesh, number][] };
  /** the detailed model's expression shapes (smile, open mouth, frown) on each mesh that has them, and their current weights */
  private expr = { meshes: [] as [THREE.Mesh, number[]][], now: [0, 0, 0] };
  /** sweat: builds while running, kicking and diving; a new kit (a new match) starts fresh */
  sweat = 0;
  /** this player's own skin shine (some players' skin is oilier than others') */
  private skinRough = 0.6;
  private stains = 0;

  constructor(public keeper = false) {
    this.root.add(this.body);
    this.detail = CharacterAsset.instance();
    if (this.detail) { this.buildDetailed(this.detail); return; }
    const fabric = fabricNormalMap();
    const cloth = (rough: number, sheen: number) => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: rough, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'), normalMap: fabric, normalScale: new THREE.Vector2(0.28, 0.28), side: THREE.DoubleSide });
    const pores = skinNormalMap();
    this.mats.skin = new THREE.MeshPhysicalMaterial({ color: '#d29f7a', roughness: 0.58, sheen: 0.22, sheenColor: new THREE.Color('#ff9a7a'), sheenRoughness: 0.6, clearcoat: 0.1, clearcoatRoughness: 0.45, normalMap: pores, normalScale: new THREE.Vector2(0.18, 0.18) });
    this.mats.face = new THREE.MeshPhysicalMaterial({ color: '#d29f7a', roughness: 0.55, sheen: 0.22, sheenColor: new THREE.Color('#ff9a7a'), sheenRoughness: 0.6, clearcoat: 0.14, clearcoatRoughness: 0.4, vertexColors: true, normalMap: pores, normalScale: new THREE.Vector2(0.22, 0.22) });
    this.mats.stubble = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.9, transparent: true, opacity: 0.2, depthWrite: false });
    this.mats.shirt = cloth(0.7, 0.55);
    this.mats.sleeve = cloth(0.7, 0.55);
    this.mats.shorts = cloth(0.6, 0.5);
    this.mats.socks = cloth(0.85, 0.3);
    this.mats.boots = new THREE.MeshPhysicalMaterial({ color: '#111111', roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35 });
    this.mats.sole = new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: 0.5 });
    this.mats.hair = new THREE.MeshPhysicalMaterial({ color: '#2b1d14', roughness: 0.75, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color('#8a7060') });
    const irises = ['#3b2414', '#4a2e1a', '#5a3a1e', '#2e1c10', '#6b5a2e', '#3f6a8a', '#4d6b3a'];
    this.mats.eye = new THREE.MeshPhysicalMaterial({ map: eyeTexture(irises[Math.floor(Math.random() * irises.length)]), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
    this.mats.lips = new THREE.MeshStandardMaterial({ color: '#8a4a3a', roughness: 0.5 });
    this.mats.glove = new THREE.MeshPhysicalMaterial({ color: '#e8e8e8', roughness: 0.5, clearcoat: 0.3 });
    this.build();
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }

  private joint(name: Joint, parent: THREE.Object3D, pos: [number, number, number]) {
    const o = new THREE.Bone();
    o.name = name;
    o.position.set(...pos);
    parent.add(o);
    this.j[name] = o;
    this.rest[name] = o.position.clone();
    return o;
  }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, pos: [number, number, number] = [0, 0, 0], rot?: [number, number, number]) {
    const me = new THREE.Mesh(g, m);
    me.position.set(...pos);
    if (rot) me.rotation.set(...rot);
    parent.add(me);
    return me;
  }

  /**
   * Detailed model: the same joints as the classic rig (so every animation, replay and save works unchanged),
   * spaced to the model's proportions; each joint carries one bone of the model's skeleton.
   */
  private buildDetailed(d: CharacterInstance) {
    const R = CharacterAsset.rest;
    const at = (j: Joint) => R[j].toArray() as [number, number, number];
    const hips = this.joint('hips', this.body, at('hips'));
    const spine = this.joint('spine', hips, at('spine'));
    const chest = this.joint('chest', spine, at('chest'));
    const neck = this.joint('neck', chest, at('neck'));
    this.joint('head', neck, at('head'));
    for (const L of ['L', 'R'] as const) {
      const sh = this.joint(`shoulder${L}`, chest, at(`shoulder${L}`));
      const el = this.joint(`elbow${L}`, sh, at(`elbow${L}`));
      this.joint(`wrist${L}`, el, at(`wrist${L}`));
      const th = this.joint(`thigh${L}`, hips, at(`thigh${L}`));
      const kn = this.joint(`knee${L}`, th, at(`knee${L}`));
      this.joint(`ankle${L}`, kn, at(`ankle${L}`));
    }
    for (const j of JOINTS) this.j[j].add(d.bones[j]);
    this.body.add(d.root);
    for (const nodes of d.parts.values()) for (const n of nodes) n.traverse((o) => {
      const m = o as THREE.Mesh;
      const i = m.morphTargetDictionary?.blink;
      if (i !== undefined) this.blink.targets.push([m, i]);
      const e = EXPRESSIONS.map((n) => m.morphTargetDictionary?.[n] ?? -1);
      if (e.some((x) => x >= 0)) this.expr.meshes.push([m, e]);
    });
    this.setKeeperGear(this.keeper);
  }

  /** Show or hide one variant part of the detailed model (both levels of detail). */
  private variant(part: string, on: boolean) {
    for (const o of this.detail?.parts.get(part) ?? []) { o.userData.variantOn = on; o.visible = on && o.userData.lodOn !== false; }
  }

  /** Once a frame (from the animator): the detailed model blinks every few seconds and its face follows the action. */
  tick(dt: number, clip = '') {
    const ex = this.expr;
    if (ex.meshes.length) {
      const want = moodOf(clip), k = 1 - Math.exp(-dt * 7);
      let moved = false;
      for (let i = 0; i < 3; i++) {
        const d = want[i] - ex.now[i];
        if (Math.abs(d) > 0.002) { ex.now[i] += d * k; moved = true; } else if (d !== 0) { ex.now[i] = want[i]; moved = true; } // settle exactly, not 0.002 short
      }
      if (moved) for (const [m, idx] of ex.meshes) for (let i = 0; i < 3; i++) if (idx[i] >= 0) m.morphTargetInfluences![idx[i]] = ex.now[i];
    }
    // the hands go with the action: fists in a fist pump, a pointed finger, open palms in goal, the ball held
    if (this.detail?.hands.Left.length) poseHands(this.detail, gestureOf(clip), 1 - Math.exp(-dt * 12));
    // effort brings a sheen of sweat to the skin
    if (this.sweat < 0.7 && /^(run|kick_|gkDive|gkJump|gkBlock|kneeSlide|fistPump)/.test(clip)) {
      this.sweat = Math.min(0.7, this.sweat + dt * 0.025);
      this.applySkinShine();
    }
    const b = this.blink;
    if (!b.targets.length) return;
    b.next -= dt;
    if (b.next <= 0 && b.t < 0) { b.t = 0; b.next = 2 + Math.random() * 4; }
    if (b.t < 0) return;
    b.t += dt;
    const k = b.t < 0.07 ? b.t / 0.07 : Math.max(0, 1 - (b.t - 0.07) / 0.1);
    for (const [m, i] of b.targets) m.morphTargetInfluences![i] = k;
    if (b.t > 0.17) b.t = -1;
  }

  private build() {
    const B = BONES, M = this.mats;
    const hips = this.joint('hips', this.body, [0, B.hipY, 0]);
    const spine = this.joint('spine', hips, [0, B.spine, 0]);
    const chest = this.joint('chest', spine, [0, B.chest, 0]);
    const neck = this.joint('neck', chest, [0, B.neck, 0]);
    const head = this.joint('head', neck, [0, B.head, 0]);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R';
      const sh = this.joint(`shoulder${L}` as Joint, chest, [s * B.shoulderX, B.shoulderY, 0]);
      const el = this.joint(`elbow${L}` as Joint, sh, [0, -B.upperArm, 0]);
      this.joint(`wrist${L}` as Joint, el, [0, -B.foreArm, 0]);
      const th = this.joint(`thigh${L}` as Joint, hips, [s * B.hipX, -0.06, 0]);
      const kn = this.joint(`knee${L}` as Joint, th, [0, -B.thigh, 0]);
      this.joint(`ankle${L}` as Joint, kn, [0, -B.shin, 0]);
    }
    this.buildSkinnedBody();
    this.buildHead(head);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R';
      this.buildHand(this.j[`wrist${L}` as Joint], s);
      this.buildBoot(this.j[`ankle${L}` as Joint]);
    }
    void neck; void spine;
    this.setKeeperGear(this.keeper);
  }

  /** One continuous, skinned body: skin, shirt + sleeves, shorts and socks all bend smoothly at the joints. */
  private buildSkinnedBody() {
    const M = this.mats;
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(JOINTS.map((n) => this.j[n] as THREE.Bone));
    const I = (n: Joint) => JOINTS.indexOf(n);
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const sm = new THREE.SkinnedMesh(g, m);
      sm.frustumCulled = false;
      this.body.add(sm);
      sm.bind(skeleton, new THREE.Matrix4());
      return sm;
    };
    const keeper = this.keeper;
    // neck
    const neckChain: ChainLink[] = [{ bone: I('head'), y: 0, blend: 0 }, { bone: I('neck'), y: 1.61, blend: 0.03 }, { bone: I('chest'), y: 1.55, blend: 0.03 }];
    add(sweep(rings([[1.69, 0.054, 0.056, -0.012], [1.65, 0.058, 0.061, -0.01], [1.62, 0.061, 0.063, -0.008], [1.595, 0.066, 0.065, -0.01], [1.57, 0.082, 0.07, -0.012], [1.53, 0.118, 0.077, -0.012], [1.5, 0.14, 0.08, -0.01]], 0, neckChain, () => 0.5), 24, false, false), M.skin);
    // torso (shirt): v is stretched so the number and name sit on the upper back
    const torsoV = (y: number) => y < 1.1 ? 0.25 * (y - 0.865) / 0.235 : y < 1.3 ? 0.25 + 0.33 * (y - 1.1) / 0.2 : 0.58 + 0.42 * Math.min(1, (y - 1.3) / 0.275);
    const torsoChain: ChainLink[] = [{ bone: I('neck'), y: 0, blend: 0 }, { bone: I('chest'), y: 1.55, blend: 0.025 }, { bone: I('spine'), y: 1.3, blend: 0.08 }, { bone: I('hips'), y: 1.1, blend: 0.06 }];
    add(sweep(rings([
      [1.585, 0.078, 0.07, -0.01], [1.57, 0.112, 0.08, -0.01], [1.548, 0.155, 0.094, -0.008], [1.52, 0.19, 0.106, -0.006],
      [1.485, 0.208, 0.116, -0.004], [1.43, 0.206, 0.128, 0.004], [1.36, 0.198, 0.134, 0.01], [1.28, 0.18, 0.13, 0.01],
      [1.2, 0.162, 0.12, 0.006], [1.12, 0.152, 0.112, 0.002], [1.04, 0.153, 0.11, 0], [0.96, 0.161, 0.115, -0.002], [0.9, 0.166, 0.118, -0.002], [0.865, 0.168, 0.119, -0.002],
    ], 0, torsoChain, torsoV), 40, false, false), M.shirt);
    // shorts: pelvis + two legs
    const pelvisChain: ChainLink[] = [{ bone: I('spine'), y: 0, blend: 0 }, { bone: I('hips'), y: 1.08, blend: 0.04 }];
    add(sweep(rings([[1.09, 0.15, 0.11], [1.04, 0.166, 0.122, -0.006], [0.985, 0.172, 0.124, -0.012], [0.955, 0.154, 0.11, -0.01], [0.94, 0.1, 0.082, -0.006]], 0, pelvisChain, vLin(0.66, 1.09)), 36, false, true), M.shorts);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R';
      const cx = s * BONES.hipX;
      const legChain: ChainLink[] = [{ bone: I('hips'), y: 0, blend: 0 }, { bone: I(`thigh${L}` as Joint), y: 0.96, blend: 0.05 }, { bone: I(`knee${L}` as Joint), y: 0.49, blend: 0.04 }, { bone: I(`ankle${L}` as Joint), y: 0.06, blend: 0.02 }];
      add(sweep(rings([
        [1.02, 0.074, 0.084, -0.01], [0.97, 0.092, 0.098, -0.01], [0.9, 0.092, 0.094, -0.002], [0.8, 0.088, 0.088, 0.004], [0.72, 0.082, 0.08, 0.006], [0.64, 0.072, 0.07, 0.006],
        [0.57, 0.06, 0.06, 0.004], [0.52, 0.053, 0.055, 0.004], [0.48, 0.051, 0.053, 0.003], [0.44, 0.054, 0.057, -0.008], [0.38, 0.061, 0.066, -0.016], [0.31, 0.056, 0.06, -0.013],
        [0.23, 0.043, 0.045, -0.006], [0.15, 0.033, 0.035], [0.09, 0.029, 0.031], [0.05, 0.028, 0.031],
      ], cx, legChain, () => 0.5), 24, false, true), M.skin);
      add(sweep(rings([[1.05, 0.092, 0.116, -0.012], [0.99, 0.102, 0.12, -0.016], [0.92, 0.102, 0.108, -0.01], [0.8, 0.097, 0.096, 0.002], [0.72, 0.094, 0.092, 0.006], [0.705, 0.094, 0.092, 0.006]], cx, legChain, vLin(0.66, 1.09)), 28, false, false), M.shorts);
      add(sweep(rings([
        [0.47, 0.058, 0.06, -0.006], [0.44, 0.06, 0.063, -0.008], [0.38, 0.067, 0.072, -0.016], [0.31, 0.062, 0.066, -0.013],
        [0.23, 0.05, 0.052, -0.006], [0.15, 0.04, 0.042], [0.09, 0.036, 0.038], [0.055, 0.036, 0.038],
      ], cx, legChain, vLin(0.055, 0.47)), 24, false, false), M.socks);
      // arm (skin) and sleeve
      const ax = s * BONES.shoulderX;
      const armChain: ChainLink[] = [{ bone: I('chest'), y: 0, blend: 0 }, { bone: I(`shoulder${L}` as Joint), y: 1.49, blend: 0.045 }, { bone: I(`elbow${L}` as Joint), y: 1.21, blend: 0.035 }, { bone: I(`wrist${L}` as Joint), y: 0.95, blend: 0.015 }];
      const arm: [number, number, number, number?][] = [
        [1.53, 0.034, 0.036, -0.004], [1.515, 0.052, 0.052, -0.002], [1.49, 0.061, 0.058], [1.45, 0.058, 0.057], [1.4, 0.052, 0.055, 0.006], [1.32, 0.05, 0.053, 0.007],
        [1.25, 0.042, 0.044], [1.215, 0.039, 0.041, -0.003], [1.17, 0.046, 0.043], [1.1, 0.043, 0.038], [1.03, 0.034, 0.03], [0.97, 0.028, 0.023], [0.945, 0.027, 0.022],
      ];
      add(sweep(rings(arm, ax, armChain, () => 0.5), 20, true, true), M.skin);
      const sleeve = keeper ? arm.slice(0, -1) : arm.filter(([y]) => y >= 1.32);
      const sy0 = sleeve[sleeve.length - 1][0];
      add(sweep(rings(sleeve, ax, armChain, vLin(sy0, 1.53), keeper ? 0.011 : 0.008), 24, true, false), M.sleeve);
    }
  }

  private buildHand(wr: THREE.Object3D, s: number) {
    const M = this.mats;
    const grp = new THREE.Group(); wr.add(grp);
    const palm = new THREE.CapsuleGeometry(0.022, 0.045, 4, 12); palm.scale(0.62, 1, 1.55); palm.translate(0, -0.048, 0.002);
    grp.add(new THREE.Mesh(palm, M.skin));
    [-0.024, -0.008, 0.008, 0.023].forEach((z, i) => {
      const len = [0.036, 0.046, 0.048, 0.044][i];
      const f = new THREE.CapsuleGeometry(0.0082, len, 3, 8); f.translate(0, -len / 2 - 0.006, 0);
      const m = new THREE.Mesh(f, M.skin); m.position.set(s * 0.002, -0.08, z); m.rotation.z = -s * 0.32; grp.add(m);
    });
    const th = new THREE.CapsuleGeometry(0.0095, 0.036, 3, 8); th.translate(0, -0.022, 0);
    const tm = new THREE.Mesh(th, M.skin); tm.position.set(-s * 0.006, -0.035, 0.03); tm.rotation.set(-0.55, 0, -s * 0.35); grp.add(tm);
    this.handMeshes.push(grp as unknown as THREE.Mesh);
    const glove = new THREE.CapsuleGeometry(0.05, 0.1, 4, 12); glove.scale(1.05, 1, 0.6); glove.translate(0, -0.085, 0);
    this.gloveMeshes.push(this.mesh(glove, M.glove, wr));
  }

  private buildBoot(an: THREE.Object3D) {
    const M = this.mats;
    // rings run heel → toe along the foot, then the sweep is turned to lie along +z
    const W: BoneWeights = [[0, 1]];
    const mk = (rows: [number, number, number, number][], grow = 0) => {
      const g = sweep(rows.map(([y, rx, rz, cz]) => ({ y, cx: 0, cz, rx: rx + grow, rz: rz + grow * 0.3, v: 0.5, w: W })), 24, true, true);
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0, 0.005);
      return g;
    };
    const upper: [number, number, number, number][] = [[0.068, 0.028, 0.03, -0.032], [0.055, 0.04, 0.046, -0.024], [0.02, 0.046, 0.052, -0.02], [-0.03, 0.049, 0.046, -0.03], [-0.08, 0.05, 0.036, -0.04], [-0.12, 0.048, 0.029, -0.046], [-0.16, 0.04, 0.022, -0.05], [-0.185, 0.026, 0.016, -0.053], [-0.198, 0.014, 0.01, -0.055]];
    this.mesh(mk(upper), M.boots, an);
    const sole: [number, number, number, number][] = [[0.07, 0.03, 0.008, -0.066], [0.05, 0.044, 0.008, -0.068], [-0.06, 0.05, 0.008, -0.068], [-0.16, 0.044, 0.007, -0.066], [-0.2, 0.02, 0.006, -0.062]];
    this.mesh(mk(sole, 0.003), M.sole, an);
    // studs
    for (const [x, z] of [[0.025, 0.12], [-0.025, 0.12], [0.028, 0.05], [-0.028, 0.05], [0.018, -0.03], [-0.018, -0.03]]) {
      const st = new THREE.CylinderGeometry(0.006, 0.0075, 0.012, 8);
      this.mesh(st, M.sole, an, [x, -0.078, z + 0.005]);
    }
  }

  private buildHead(head: THREE.Object3D) {
    const M = this.mats;
    this.mesh(headGeometry(), M.face, head);
    const tmp = new THREE.Vector3();
    const surf = (x: number, y: number, z: number) => { const d = new THREE.Vector3(x, y, z).normalize(); return { p: headSurface(d.x, d.y, d.z, tmp.clone()).p, d }; };
    for (const s of [-1, 1]) {
      // eyes (wet, textured), lids and brows
      const e = surf(s * 0.355, 0.2, 0.91);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0122, 24, 16), M.eye);
      eye.position.copy(e.p).addScaledVector(e.d, -0.0072); eye.position.x += s * 0.001;
      head.add(eye);
      const lidU = new THREE.SphereGeometry(0.0134, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.34); lidU.rotateX(0.22);
      this.mesh(lidU, M.skin, head, [eye.position.x, eye.position.y, eye.position.z]);
      const lidD = new THREE.SphereGeometry(0.013, 24, 6, 0, Math.PI * 2, Math.PI * 0.76, Math.PI * 0.24); lidD.rotateX(-0.22);
      this.mesh(lidD, M.skin, head, [eye.position.x, eye.position.y, eye.position.z]);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6; const b = surf(s * (0.14 + 0.4 * t), 0.315 + 0.025 * Math.sin(Math.PI * t) - 0.035 * t, 0.9); pts.push(b.p.clone().addScaledVector(b.d, 0.0018)); }
      const brow = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.0042, 6, false);
      // taper from a full inner end to a fine tail, and flatten onto the brow ridge
      const bp = brow.attributes.position as THREE.BufferAttribute, curve = new THREE.CatmullRomCurve3(pts), c = new THREE.Vector3();
      for (let i = 0; i <= 14; i++) {
        curve.getPointAt(i / 14, c);
        const k = 1 - 0.65 * (i / 14);
        for (let r = 0; r <= 6; r++) { const vi = i * 7 + r; bp.setXYZ(vi, c.x + (bp.getX(vi) - c.x) * k, c.y + (bp.getY(vi) - c.y) * k * 0.7, c.z + (bp.getZ(vi) - c.z) * k * 0.45); }
      }
      brow.computeVertexNormals();
      this.mesh(brow, M.hair, head);
      // ears
      const ea = surf(s * 1, 0.04, -0.12);
      const ear = new THREE.SphereGeometry(0.031, 16, 12); ear.scale(0.3, 1, 0.62);
      const em = this.mesh(ear, M.skin, head, [ea.p.x + s * 0.004, ea.p.y, ea.p.z]); em.rotation.y = s * 0.4;
      const lobe = new THREE.SphereGeometry(0.011, 10, 8); lobe.scale(0.5, 1, 0.8);
      this.mesh(lobe, M.skin, head, [ea.p.x + s * 0.003, ea.p.y - 0.026, ea.p.z + 0.006]);
    }
    head.add(this.hairGroup);
  }

  private setHair(style: Appearance['hair']) {
    this.hairGroup.children.forEach((c) => (c as THREE.Mesh).geometry?.dispose());
    this.hairGroup.clear();
    const M = this.mats.hair;
    const add = (g: THREE.BufferGeometry, p: [number, number, number], r?: [number, number, number]) => {
      const m = new THREE.Mesh(g, M); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; this.hairGroup.add(m);
    };
    const shell = (thick: number, o: { front?: number; side?: number; back?: number; crown?: number } = {}) => add(hairShell({ front: 0.96, ...o, thick }), [0, 0, 0]);
    switch (style) {
      case 'buzz': shell(0.0025, { front: 0.98 }); break;
      case 'short': shell(0.008, { crown: 0.006 }); break;
      case 'quiff': shell(0.007, { crown: 0.004 }); { const q = new THREE.SphereGeometry(0.05, 18, 12); q.scale(1.1, 0.55, 1); add(q, [0, 0.205, 0.045], [0.35, 0, 0]); } break;
      case 'afro': { const g = new THREE.IcosahedronGeometry(0.128, 4); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(p.getX(i) * 140) * Math.cos(p.getY(i) * 120) * Math.sin(p.getZ(i) * 130)) * 0.035; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.scale(1.05, 0.9, 1.02); g.computeVertexNormals(); add(g, [0, 0.17, -0.025]); } shell(0.01, { front: 1.0 }); break;
      case 'bun': shell(0.005); add(new THREE.SphereGeometry(0.038, 16, 12), [0, 0.2, -0.085]); break;
      // (the classic players' nearest look for the styles the detailed model draws itself)
      case 'fade': shell(0.0025, { front: 0.98 }); { const q = new THREE.SphereGeometry(0.05, 18, 12); q.scale(1.15, 0.35, 1.25); add(q, [0, 0.2, 0.0]); } break;
      case 'cornrows': shell(0.004, { front: 0.98 }); break;
      case 'dreads': case 'braids': shell(0.01, { back: 2.15, side: 1.6, crown: 0.004 }); { const b = new THREE.CapsuleGeometry(0.07, 0.09, 4, 14); b.scale(1.15, 1, 0.55); add(b, [0, 0.04, -0.075], [-0.15, 0, 0]); } break;
      case 'mohawk': shell(0.0018); { const m = new THREE.CapsuleGeometry(0.014, 0.16, 4, 10); m.rotateX(Math.PI / 2); m.scale(1, 2.2, 1); add(m, [0, 0.225, -0.005], [0.15, 0, 0]); } break;
      case 'long': shell(0.01, { back: 2.15, side: 1.6, crown: 0.004 }); { const b = new THREE.CapsuleGeometry(0.07, 0.09, 4, 14); b.scale(1.15, 1, 0.55); add(b, [0, 0.04, -0.075], [-0.15, 0, 0]); } break;
      case 'curly': shell(0.012, { crown: 0.008 }); for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2 * 2.3, h = i / 34; const r = 0.092 - h * 0.03; add(new THREE.IcosahedronGeometry(0.022, 1), [Math.sin(a) * r, 0.17 + h * 0.06, Math.cos(a) * r * 1.05 - 0.01]); } break;
      case 'bald': break;
    }
  }

  setLook(a: Appearance) {
    if (this.detail) { this.setLookDetailed(a, this.detail); return; }
    this.mats.skin.color.set(a.skin);
    this.mats.face.color.set(a.skin);
    (this.mats.face as THREE.MeshPhysicalMaterial).sheenColor.set(shade(a.skin, 0.2));
    (this.mats.skin as THREE.MeshPhysicalMaterial).sheenColor.set(shade(a.skin, 0.2));
    this.mats.lips.color.set(shade(a.skin, -0.35));
    this.mats.hair.color.set(a.hairColor);
    this.mats.boots.color.set(a.boots);
    this.mats.glove.color.set(a.gloves);
    this.setHair(a.hair);
    if (this.beard) { this.beard.removeFromParent(); this.beard.geometry.dispose(); this.beard = undefined; }
    // full beard, or (most of the time) a light stubble shadow like real players
    if (a.beard) {
      this.beard = new THREE.Mesh(beardShell(), this.mats.hair);
      this.j.head.add(this.beard);
    }
    (this.mats.stubble as THREE.MeshStandardMaterial).color.set(a.hairColor);
    this.scale = a.height;
    this.root.scale.set(a.height * (0.97 + (a.build - 1) * 0.3), a.height, a.height * (0.97 + (a.build - 1) * 0.3));
    this.hairGroup.traverse((o) => (o.castShadow = true));
  }

  /** Detailed model: colours, hair style, beard and the player's own variation of the face and legwear. */
  private setLookDetailed(a: Appearance, d: CharacterInstance) {
    const M = d.mats;
    if (M.Skin) skinColour(a.skin, M.Skin.color);
    for (const k of ['Hair', 'HairCap', 'Beard', 'Stubble'] as const) M[k]?.color.set(a.hairColor);
    // the soft sheen follows the player's own skin tone and hair colour
    const sheen = (m: THREE.Material | undefined) => (m as THREE.MeshPhysicalMaterial | undefined)?.isMeshPhysicalMaterial ? (m as THREE.MeshPhysicalMaterial).sheenColor : null;
    sheen(M.Skin)?.set(a.skin).lerp(WARM, 0.45);
    sheen(M.Hair)?.set(a.hairColor).lerp(WHITE, 0.3);
    M.Boot?.color.set(a.boots);
    M.Glove?.color.set(a.gloves);
    const v = variationOf(a, this.keeper);
    // skin shine differs from player to player
    this.skinRough = 0.6 * (0.82 + 0.36 * seededRandom(a.skin + a.hair + a.hairColor + (a.face ?? 0))());
    this.applySkinShine();
    let hair = hairModel(a.hair);
    // a model file without the newer cuts falls back to the short crop
    if (hair !== 'cap' && hair !== 'none' && !d.parts.has(hair)) hair = 'HairShort';
    for (const m of HAIR_MESHES) this.variant(m, hair === m);
    this.variant('HairCap', hair !== 'none');
    // the styles the game draws or builds itself: a fade, cornrows, dreadlocks, box braids, the bun's knot
    const extra = hairExtra(a.hair);
    for (const k of EXTRA_HAIR) this.variant(EXTRA_PART[k], extra === k);
    for (const m of Object.values(d.genMats)) m.color.set(a.hairColor);
    const capStyle = M.HairCap?.userData.capStyle as { value: number } | undefined;
    if (capStyle) capStyle.value = capPattern(a.hair);
    const clip = M.Hair?.userData.fadeClip as { value: number } | undefined;
    if (clip) clip.value = a.hair === 'fade' ? 1 : 0;
    this.variant('Beard', v.beard);
    this.variant('Stubble', v.stubble > 0);
    if (M.Stubble) {
      M.Stubble.opacity = v.stubble;
      // a full beard also shades the skin between its hairs
      const density = M.Stubble.userData.density as { value: number } | undefined;
      if (density) density.value = v.beard ? BEARD_SHADOW : 1;
    }
    this.variant('Leggings', v.leggings);
    this.variant('SocksLow', v.leggings);
    this.variant('SocksHigh', !v.leggings);
    for (const o of d.parts.get('Body') ?? []) o.traverse((m) => { if (m.userData.skinLegs) m.visible = !v.leggings; });
    for (const nodes of d.parts.values()) for (const n of nodes) n.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.morphTargetDictionary || !m.morphTargetInfluences) return;
      for (const [name, i] of Object.entries(m.morphTargetDictionary)) {
        if (name === 'afro') m.morphTargetInfluences[i] = a.hair === 'afro' ? 1 : 0;
        else if (name !== 'blink' && !(EXPRESSIONS as readonly string[]).includes(name)) m.morphTargetInfluences[i] = v.morphs[name] ?? 0;
      }
    });
    d.bones.head.scale.setScalar(v.head);
    this.scale = a.height;
    const w = a.height * (0.97 + (a.build - 1) * 0.3);
    this.root.scale.set(w, a.height, w);
  }

  /** Grass stains where this player went to ground: the side a keeper landed on (his own left or right) or the knees. */
  grassStain(where: 'left' | 'right' | 'knees') {
    if (!this.kitTex || this.stains >= 6) return;
    this.stains++;
    stainKit(this.kitTex, where, this.stains * 977 + (where === 'knees' ? 7 : where === 'left' ? 13 : 29));
  }
  /** the skin's shine: the player's own, plus sweat (wetter skin is glossier) */
  private applySkinShine() {
    const m = this.detail?.mats.Skin as THREE.MeshPhysicalMaterial | undefined;
    if (!m) return;
    m.roughness = this.skinRough * (1 - 0.35 * this.sweat);
    // (clear coat only where the surface extras are on; turning it on or off would rebuild the shader)
    if (m.isMeshPhysicalMaterial && m.clearcoat > 0) m.clearcoat = 0.06 + 0.22 * this.sweat;
  }

  setKit(kit: Kit, number: number, badge: Badge | null, name?: string) {
    if (this.kitTex) Object.values(this.kitTex).forEach((t) => t.dispose());
    const t = makeKitTextures(kit, number, badge, name);
    this.kitTex = t;
    this.stains = 0;
    this.sweat = 0;
    this.applySkinShine();
    if (this.detail) {
      // glTF texture coordinates start at the top of the image
      const M = this.detail.mats;
      for (const [m, map] of [[M.Shirt, t.shirt], [M.Sleeve, t.sleeve], [M.Shorts, t.shorts], [M.Socks, t.socks]] as const) {
        map.flipY = false;
        if (!m) continue;
        m.map = map; m.color.set('#ffffff'); m.needsUpdate = true;
      }
      this.variant('Top', this.gear);
      this.variant('TopShort', !this.gear);
      return;
    }
    this.mats.shirt.map = t.shirt; this.mats.shirt.color.set('#ffffff');
    this.mats.sleeve.map = t.sleeve; this.mats.sleeve.color.set('#ffffff');
    this.mats.shorts.map = t.shorts; this.mats.shorts.color.set('#ffffff');
    this.mats.socks.map = t.socks; this.mats.socks.color.set('#ffffff');
    for (const m of [this.mats.shirt, this.mats.sleeve, this.mats.shorts, this.mats.socks]) m.needsUpdate = true;
  }

  /**
   * The detailed model's own outfit from the reference sheet: black long-sleeve training top, black shorts,
   * compression leggings and white socks. Returns false for classic players (they keep the team kit).
   */
  setTrainingKit() {
    const d = this.detail;
    if (!d) return false;
    for (const k of ['Shirt', 'Sleeve', 'Shorts', 'Socks'] as const) {
      const m = d.mats[k], o = m?.userData.orig as { map: THREE.Texture | null; color: number } | undefined;
      if (!m || !o) continue;
      m.map = o.map; m.color.setHex(o.color); m.needsUpdate = true;
    }
    this.variant('Top', true);
    this.variant('TopShort', false);
    this.variant('Leggings', true);
    this.variant('SocksLow', true);
    this.variant('SocksHigh', false);
    for (const o of d.parts.get('Body') ?? []) o.traverse((m) => { if (m.userData.skinLegs) m.visible = false; });
    return true;
  }

  setKeeperGear(on: boolean) {
    this.gear = on;
    if (this.detail) {
      // goalkeepers: gloves and the long-sleeve top; outfield players: the short-sleeve match shirt
      this.variant('Gloves', on);
      this.variant('Top', on);
      this.variant('TopShort', !on);
      return;
    }
    this.gloveMeshes.forEach((g) => (g.visible = on));
    this.handMeshes.forEach((g) => (g.visible = !on));
  }

  /** World position of a joint (optionally with a local offset in the joint frame). */
  world(j: Joint, out = new THREE.Vector3(), local?: THREE.Vector3) {
    const o = this.j[j];
    if (local) return out.copy(local).applyMatrix4(o.matrixWorld);
    return out.setFromMatrixPosition(o.matrixWorld);
  }
  /** Palm centre (hand/glove) in world space. */
  hand(side: 'L' | 'R', out = new THREE.Vector3()) { return this.world(side === 'L' ? 'wristL' : 'wristR', out, new THREE.Vector3(0, -0.085, 0)); }
  foot(side: 'L' | 'R', out = new THREE.Vector3()) { return this.world(side === 'L' ? 'ankleL' : 'ankleR', out, new THREE.Vector3(0, -0.04, 0.1)); }
}
