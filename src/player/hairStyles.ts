/**
 * Hairstyles the game builds from the model's own scalp (Stage B2), so the model file doesn't grow:
 * - a fade and cornrows are drawn on the scalp cap by its shader (a fade also trims the short crop to the top);
 * - dreadlocks, box braids and the bun's knot are geometry made once from the cap's shape and shared by every player.
 * All of it is placed in the head bone's space, so it moves with the head exactly as the modelled hair does.
 */
import * as THREE from 'three';
import type { HairStyle } from '../data/types';

export type ExtraHair = 'dreads' | 'braids' | 'bun';
export const EXTRA_HAIR: readonly ExtraHair[] = ['dreads', 'braids', 'bun'];
/** the part name each generated style is listed under (near and far meshes) */
export const EXTRA_PART: Record<ExtraHair, string> = { dreads: 'HairDreads', braids: 'HairBraids', bun: 'HairBun' };
export function hairExtra(style: HairStyle): ExtraHair | null {
  return style === 'dreads' || style === 'braids' || style === 'bun' ? style : null;
}
/** what the scalp cap draws: as modelled, a fade, or cornrows */
export const CAP_PLAIN = 0, CAP_FADE = 1, CAP_CORNROWS = 2;
export function capPattern(style: HairStyle): number {
  return style === 'fade' ? CAP_FADE : style === 'cornrows' ? CAP_CORNROWS : CAP_PLAIN;
}

/** a seeded generator (the same model always gets the same locks) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The head as the generated hair sees it, in the head bone's space at rest. */
export interface HeadFrame {
  /** skull centre; up, forward (the way the face looks) and side directions */
  c: THREE.Vector3; U: THREE.Vector3; F: THREE.Vector3; S: THREE.Vector3;
  /** half sizes of the skull along S, U and F: an ellipsoid round c */
  a: THREE.Vector3;
  /** points on the haired scalp, with their outward normals */
  roots: { p: THREE.Vector3; n: THREE.Vector3 }[];
}

/** The skull frame from scalp points: forward and up as given, the centre half a head-width below the crown. */
export function frameFrom(scalp: THREE.Vector3[], up: THREE.Vector3, forward: THREE.Vector3): Omit<HeadFrame, 'roots'> {
  const U = up.clone().normalize();
  const F = forward.clone().addScaledVector(U, -forward.dot(U)).normalize();
  const S = new THREE.Vector3().crossVectors(U, F).normalize();
  let s0 = Infinity, s1 = -Infinity, f0 = Infinity, f1 = -Infinity, u1 = -Infinity;
  for (const p of scalp) {
    const s = p.dot(S), f = p.dot(F), u = p.dot(U);
    s0 = Math.min(s0, s); s1 = Math.max(s1, s); f0 = Math.min(f0, f); f1 = Math.max(f1, f); u1 = Math.max(u1, u);
  }
  const hs = (s1 - s0) / 2, hf = (f1 - f0) / 2;
  const c = new THREE.Vector3().addScaledVector(S, (s0 + s1) / 2).addScaledVector(F, (f0 + f1) / 2).addScaledVector(U, u1 - hs);
  return { c, U, F, S, a: new THREE.Vector3(hs, hs, hf) };
}

/** a point's place on the skull ellipsoid: (side, up, forward), where length 1 is the skull's surface */
export function skullCoords(p: THREE.Vector3, fr: Omit<HeadFrame, 'roots'>, out = new THREE.Vector3()) {
  const dx = p.x - fr.c.x, dy = p.y - fr.c.y, dz = p.z - fr.c.z;
  return out.set((dx * fr.S.x + dy * fr.S.y + dz * fr.S.z) / fr.a.x, (dx * fr.U.x + dy * fr.U.y + dz * fr.U.z) / fr.a.y, (dx * fr.F.x + dy * fr.F.y + dz * fr.F.z) / fr.a.z);
}
const SQ = Math.SQRT1_2;
/**
 * Where a vertex sits on the head, for the cap and hair shaders: (row, along, elevation, front).
 * row: the angle across the head (0 on the middle line); along: the angle over the head from the forehead (about 1.8)
 * back to the nape (about −1.4); elevation: the angle above the skull centre; front: how far it faces forward (−1…1).
 * Brows are marked by adding 4 to front.
 */
export function headCoords(p: THREE.Vector3, fr: Omit<HeadFrame, 'roots'>, brow: boolean): [number, number, number, number] {
  const q = skullCoords(p, fr).normalize();
  // rows and their length are measured round a point at ear level, so the rows on the sides curve round the ear
  // (measured from the skull centre, the side rows would close into rings above it)
  const r = skullCoords(p, fr, new THREE.Vector3());
  r.y += ROW_DROP;
  r.normalize();
  const row = Math.asin(THREE.MathUtils.clamp(r.x, -1, 1));
  // the angle's wrap-round points down into the face, where there's no hair
  const along = Math.atan2((r.y + r.z) * SQ, (r.y - r.z) * SQ);
  return [row, along, Math.asin(THREE.MathUtils.clamp(q.y, -1, 1)), q.z + (brow ? 4 : 0)];
}
/** how far below the skull centre the cornrows' rows are measured from (in skull half-heights) */
const ROW_DROP = 0.6;

/** the vertices of the largest connected piece of a mesh (the scalp; the brows are separate pieces) */
export function largestPiece(g: THREE.BufferGeometry): Uint8Array {
  const n = g.attributes.position.count, parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i: number) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const idx = g.index;
  const tri = idx ? idx.count : n;
  for (let t = 0; t < tri; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    parent[find(a)] = find(b); parent[find(b)] = find(c);
  }
  const size = new Map<number, number>();
  for (let i = 0; i < n; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1); }
  let best = -1, most = -1;
  for (const [r, k] of size) if (k > most) { most = k; best = r; }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = find(i) === best ? 1 : 0;
  return out;
}

// ─────────────────────────────── locks: dreadlocks and box braids ───────────────────────────────
export interface LockOpts {
  /** least distance between two roots (metres) */
  spacing: number;
  /** length range (metres) */
  len: [number, number];
  /** radius at the root and at the tip (metres) */
  r: [number, number];
  /** segments along a lock and sides round it */
  seg: number; sides: number;
  /** how much the thickness wanders along a lock (0 = even, as braids are) */
  bulge: number;
  /** how low a lock may hang, in skull half-heights below the centre */
  low: number;
  seed: number;
}
export const DREADS: LockOpts = { spacing: 0.023, len: [0.13, 0.19], r: [0.0058, 0.0042], seg: 9, sides: 7, bulge: 0.14, low: 1.25, seed: 11 };
export const BRAIDS: LockOpts = { spacing: 0.0175, len: [0.17, 0.23], r: [0.0033, 0.0026], seg: 10, sides: 4, bulge: 0, low: 1.4, seed: 23 };

/** roots at least `spacing` apart, picked from the scalp points in a seeded order */
export function pickRoots(fr: HeadFrame, spacing: number, seed: number) {
  const r = rng(seed), order = fr.roots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const out: HeadFrame['roots'] = [], s2 = spacing * spacing;
  for (const i of order) {
    const c = fr.roots[i];
    if (out.every((o) => o.p.distanceToSquared(c.p) >= s2)) out.push(c);
  }
  return out;
}

/** The path of one lock: from its root it lies along the head, swept back off the face, and hangs. */
export function lockPath(fr: HeadFrame, root: { p: THREE.Vector3; n: THREE.Vector3 }, o: LockOpts, r: () => number): THREE.Vector3[] {
  const { c, U, F, S, a } = fr;
  const q0 = skullCoords(root.p, fr).normalize();
  // locks from higher up lie over the ones below them
  const layer = o.r[0] + 0.002 + 0.009 * THREE.MathUtils.clamp((q0.y + 0.2) / 1.2, 0, 1);
  const len = o.len[0] + (o.len[1] - o.len[0]) * r(), step = len / o.seg;
  const down = U.clone().negate();
  const n = root.n.clone().normalize();
  const downhill = down.clone().addScaledVector(n, -down.dot(n));
  if (downhill.lengthSq() < 1e-4) downhill.copy(F).negate();
  downhill.normalize();
  // swept back: the further forward the root, the harder it is combed back
  const dir = downhill.addScaledVector(n, 0.25).addScaledVector(F, -(0.35 + 0.9 * Math.max(0, q0.z))).normalize();
  const p = root.p.clone().addScaledVector(n, 0.002);
  const pts = [p.clone()];
  const wob = new THREE.Vector3(), d = new THREE.Vector3();
  const ax = a.x + layer, ay = a.y + layer, az = a.z + layer, faceZ = 0.3 * a.z;
  for (let i = 0; i < o.seg; i++) {
    wob.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.25);
    dir.addScaledVector(down, 0.3).add(wob).normalize();
    p.addScaledVector(dir, step);
    d.subVectors(p, c);
    let x = d.dot(S), y = d.dot(U), z = d.dot(F);
    // off the face: nothing hangs in front of the forehead below the hairline
    const face = y < 0.5 * a.y && z > faceZ;
    if (face) z = faceZ;
    // and outside the skull, inflated by this lock's layer (off the face, it is pushed out sideways and up)
    const k2 = (x / ax) ** 2 + (y / ay) ** 2 + (z / az) ** 2;
    if (k2 < 1) {
      if (face) {
        const rest = 1 - (z / az) ** 2, xy = (x / ax) ** 2 + (y / ay) ** 2;
        if (xy < 1e-9) y = ay * Math.sqrt(rest);
        else { const s = Math.sqrt(rest / xy); x *= s; y *= s; }
      } else { const s = 1 / Math.sqrt(k2); x *= s; y *= s; z *= s; }
    }
    p.copy(c).addScaledVector(S, x).addScaledVector(U, y).addScaledVector(F, z);
    dir.copy(p).sub(pts[pts.length - 1]).normalize();
    pts.push(p.clone());
    // no lower than the neck
    if (y < -o.low * a.y) break;
  }
  return pts;
}

/** Tubes along paths, tapering to a point, as one geometry (uv: u round the tube, v along it in units of ~1 cm). */
export function tubes(paths: THREE.Vector3[][], o: LockOpts, seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), v = new THREE.Vector3();
  for (const P of paths) {
    if (P.length < 2) continue;
    const base = pos.length / 3, rings = P.length, ring = o.sides + 1;
    let along = 0;
    for (let i = 0; i < rings; i++) {
      T.copy(P[Math.min(i + 1, rings - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
      if (i === 0) {
        N.set(0, 1, 0).cross(T);
        if (N.lengthSq() < 1e-6) N.set(1, 0, 0).cross(T);
        N.normalize();
      } else {
        // parallel transport: the ring doesn't twist
        N.addScaledVector(T, -N.dot(T)).normalize();
        along += P[i].distanceTo(P[i - 1]);
      }
      B.crossVectors(T, N);
      const t = i / (rings - 1);
      const rad = (o.r[0] + (o.r[1] - o.r[0]) * t) * (1 + o.bulge * (r() * 2 - 1));
      for (let k = 0; k <= o.sides; k++) {
        const th = (k / o.sides) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
        v.copy(N).multiplyScalar(cs).addScaledVector(B, sn);
        pos.push(P[i].x + v.x * rad, P[i].y + v.y * rad, P[i].z + v.z * rad);
        nor.push(v.x, v.y, v.z);
        uv.push(k / o.sides, along * 100);
      }
      if (i > 0) for (let k = 0; k < o.sides; k++) {
        const a0 = base + (i - 1) * ring + k, a1 = a0 + 1, b0 = a0 + ring, b1 = b0 + 1;
        index.push(a0, b0, a1, a1, b0, b1);
      }
    }
    // the tip closes in a short point
    const last = P[rings - 1], tip = base + rings * ring;
    T.copy(last).sub(P[rings - 2]).normalize();
    pos.push(last.x + T.x * o.r[1], last.y + T.y * o.r[1], last.z + T.z * o.r[1]);
    nor.push(T.x, T.y, T.z);
    uv.push(0.5, along * 100 + 0.5);
    for (let k = 0; k < o.sides; k++) { const a0 = base + (rings - 1) * ring + k; index.push(a0, tip, a0 + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/**
 * The near and far geometry of one style of locks. The far one keeps every other lock of the near one, along the
 * same paths with half the points, thicker and with fewer sides: the same silhouette for a fraction of the triangles.
 */
export function buildLocks(fr: HeadFrame, o: LockOpts): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const r = rng(o.seed);
  const paths = pickRoots(fr, o.spacing, o.seed).map((root) => lockPath(fr, root, o, r));
  const near = tubes(paths, o, o.seed + 1);
  const farPaths = paths.filter((_, i) => i % 2 === 0).map((P) => P.filter((_, k) => k % 2 === 0 || k === P.length - 1));
  const far = tubes(farPaths, { ...o, r: [o.r[0] * 1.4, o.r[1] * 1.4], sides: Math.max(3, Math.ceil(o.sides / 2)), bulge: 0 }, o.seed + 2);
  return [near, far];
}

// ─────────────────────────────── the bun: a knot of hair high on the back of the head ───────────────────────────────
export function buildBun(fr: HeadFrame, far: boolean): THREE.BufferGeometry {
  const { c, U, F, a } = fr;
  // on the skull, up and back from the crown, raised over the swept-back hair
  const q = new THREE.Vector3(0, 0.78, -0.62).normalize();
  const surf = c.clone().addScaledVector(U, q.y * a.y).addScaledVector(F, q.z * a.z);
  const out = U.clone().multiplyScalar(q.y / a.y).addScaledVector(F, q.z / a.z).normalize();
  const centre = surf.clone().addScaledVector(out, 0.03);
  const look = new THREE.Matrix4().lookAt(new THREE.Vector3(), out, U.clone().cross(out).lengthSq() > 1e-6 ? U : F);
  const place = (g: THREE.BufferGeometry, k: number) => { g.applyMatrix4(look); g.translate(centre.x + out.x * k, centre.y + out.y * k, centre.z + out.z * k); return g; };
  const core = new THREE.SphereGeometry(0.03, far ? 8 : 18, far ? 6 : 12);
  core.scale(1, 1, 0.78);
  // the coil round it, its strands running round the knot
  const coil = new THREE.TorusGeometry(0.026, 0.0125, far ? 6 : 10, far ? 12 : 28);
  const uvs = coil.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getY(i), uvs.getX(i) * 6);
  const parts = [place(core, 0.004), place(coil, -0.007)];
  // merge (both indexed)
  const g = new THREE.BufferGeometry();
  const P: number[] = [], Nn: number[] = [], UV: number[] = [], I: number[] = [];
  for (const part of parts) {
    const base = P.length / 3;
    P.push(...(part.attributes.position.array as Float32Array));
    Nn.push(...(part.attributes.normal.array as Float32Array));
    UV.push(...(part.attributes.uv.array as Float32Array));
    const ix = part.index!;
    for (let i = 0; i < ix.count; i++) I.push(base + ix.getX(i));
    part.dispose();
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

// ─────────────────────────────── shaders ───────────────────────────────
const BUMP = /* glsl */`
vec3 pwBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 sx = normalize(dFdx(surf_pos)), sy = normalize(dFdy(surf_pos));
  vec3 r1 = cross(sy, surf_norm), r2 = cross(surf_norm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surf_norm - grad);
}`;
const VERT = (s: string) => s
  .replace('#include <common>', '#include <common>\nattribute vec4 pwHead;\nvarying vec4 vPwHead;')
  .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPwHead = pwHead;');
/** how much hair a fade keeps at a point: all on top and at the front, graded down to skin on the sides and back */
const FADE_KEEP = /* glsl */`
float pwFront(vec4 h) { return h.w > 2.0 ? h.w - 4.0 : h.w; }
float pwKeep(vec4 h, float lo, float hi) { return smoothstep(lo, hi, h.z + 0.45 * max(pwFront(h), 0.0)); }`;

/** The scalp cap's patterns (style: 0 as modelled, 1 a fade, 2 cornrows). The brows are never changed. */
export function capShader(m: THREE.Material) {
  const style = (m.userData.capStyle ??= { value: CAP_PLAIN }) as { value: number };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.pwStyle = style;
    shader.vertexShader = VERT(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float pwStyle;\nvarying vec4 vPwHead;\n${FADE_KEEP}\n${BUMP}`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
        float pwH = 0.0;
        if (pwStyle > 0.5 && vPwHead.w < 2.0) {
          if (pwStyle < 1.5) {
            // a skin fade: full on top, graded to bare skin round the sides and back
            diffuseColor.a *= pwKeep(vPwHead, 0.04, 0.52);
          } else {
            // cornrows: rows braided tight to the scalp from the forehead back to the nape, bare partings between
            float u = fract(vPwHead.x / 0.2) - 0.5;
            float s = fract(vPwHead.y / 0.1 + abs(u) * 1.4);
            float body = 1.0 - smoothstep(0.31, 0.4, abs(u));
            float plait = smoothstep(0.0, 0.22, s) * (1.0 - smoothstep(0.72, 1.0, s));
            pwH = body * (1.0 - 3.2 * u * u) * (0.55 + 0.45 * plait);
            float line = smoothstep(0.12, 0.5, diffuseColor.a);
            diffuseColor.rgb *= mix(0.85, (0.5 + 0.5 * plait) * (1.0 - 1.2 * u * u), body);
            diffuseColor.a = line * mix(0.12, 1.0, body);
          }
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nif (pwH > 0.0) normal = pwBump(-vViewPosition, normal, vec2(dFdx(pwH), dFdy(pwH)) * 0.9, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'pw-cap';
}
/** The hair cards: under a fade, the short crop keeps only its top. */
export function hairClipShader(m: THREE.Material) {
  const clip = (m.userData.fadeClip ??= { value: 0 }) as { value: number };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.pwClip = clip;
    shader.vertexShader = VERT(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float pwClip;\nvarying vec4 vPwHead;\n${FADE_KEEP}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (pwClip > 0.5) diffuseColor.a *= pwKeep(vPwHead, 0.5, 0.72);');
  };
  m.customProgramCacheKey = () => 'pw-hairclip';
}

// ─────────────────────────────── surface textures for the generated hair ───────────────────────────────
/** A tiling normal map drawn from a height function h(u, v) in 0…1 (u and v in 0…1). */
export function normalTexture(size: number, h: (u: number, v: number) => number, strength: number) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = h(x / size, y / size);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(size, size);
  const at = (x: number, y: number) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    img.data[i] = (0.5 - dx / l / 2) * 255; img.data[i + 1] = (0.5 + dy / l / 2) * 255; img.data[i + 2] = (0.5 + 0.5 / l) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.userData.shared = true;
  return t;
}
/** felted locks (dreads), plaits (braids) and fine strands (the bun) */
export function hairTextures() {
  const r = rng(5);
  // felt: knots of fibres all over, a little fuzz along the lock
  const blobs = Array.from({ length: 70 }, () => [r(), r(), 0.03 + r() * 0.06, r() * 2 - 1] as const);
  const felt = normalTexture(128, (u, v) => {
    let h = 0.5 + 0.12 * Math.sin((u * 9 + v * 2.1) * Math.PI * 2) * Math.sin(v * 21 * Math.PI);
    for (const [bu, bv, br, s] of blobs) {
      const du = Math.min(Math.abs(u - bu), 1 - Math.abs(u - bu)), dv = Math.min(Math.abs(v - bv), 1 - Math.abs(v - bv));
      const d = Math.hypot(du, dv) / br;
      if (d < 1) h += s * 0.22 * (1 - d * d);
    }
    return h;
  }, 3);
  // plaits: three strands crossing, a chevron every centimetre
  const braid = normalTexture(64, (u, v) => {
    const s = (((v * 2 + 2 * Math.abs(((u * 3) % 1) - 0.5)) % 1) + 1) % 1;
    return Math.min(1, s / 0.25) * Math.min(1, (1 - s) / 0.3);
  }, 2.2);
  // strands: fine grooves along v
  const lines = Array.from({ length: 40 }, () => [r(), 0.3 + r() * 0.7] as const);
  const strands = normalTexture(128, (u) => {
    let h = 0;
    for (const [lu, a] of lines) { const d = Math.min(Math.abs(u - lu), 1 - Math.abs(u - lu)) * 128; h += a * Math.exp(-d * d * 0.6); }
    return h * 0.6;
  }, 1.5);
  return { felt, braid, strands };
}

// ─────────────────────────────── reading the scalp from the loaded model ───────────────────────────────
const firstSkinned = (o: THREE.Object3D | undefined) => {
  let m: THREE.SkinnedMesh | null = null;
  o?.traverse((x) => { if (!m && (x as THREE.SkinnedMesh).isSkinnedMesh) m = x as THREE.SkinnedMesh; });
  return m as THREE.SkinnedMesh | null;
};
/** reads a texture's alpha (downsized) where the image can be drawn; null otherwise */
function alphaSampler(tex: THREE.Texture | null | undefined) {
  const img = tex?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!img || typeof document === 'undefined') return null;
  try {
    const S = 256, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data, flip = !!tex!.flipY;
    return (u: number, v: number) => {
      const x = Math.min(S - 1, Math.max(0, Math.floor(u * S))), y = Math.min(S - 1, Math.max(0, Math.floor((flip ? 1 - v : v) * S)));
      return d[(y * S + x) * 4 + 3] / 255;
    };
  } catch { return null; }
}
/**
 * Reads the scalp from the loaded model at rest: the head frame, root points where the cap shows hair, and a pwHead
 * attribute on the cap and on every haircut (near and far), so the shaders know where each point sits on the head.
 * Positions are in the head bone's frame at rest, in metres (its scale left out).
 */
export function prepareHead(scene: THREE.Object3D, haircuts: readonly string[]): HeadFrame | null {
  const head = scene.getObjectByName('mixamorigHead');
  const cap = firstSkinned(scene.getObjectByName('HairCap'));
  if (!head || !cap) return null;
  scene.updateMatrixWorld(true);
  const hp = new THREE.Vector3(), hq = new THREE.Quaternion();
  head.matrixWorld.decompose(hp, hq, new THREE.Vector3());
  const toHead = new THREE.Matrix4().compose(hp, hq, new THREE.Vector3(1, 1, 1)).invert();
  // (three's skinned meshes skin the point in getVertexPosition themselves; older versions left that to the caller)
  const skins = Object.prototype.hasOwnProperty.call(THREE.SkinnedMesh.prototype, 'getVertexPosition');
  const headPts = (m: THREE.SkinnedMesh) => {
    const n = m.geometry.attributes.position.count, out: THREE.Vector3[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3();
      m.getVertexPosition(i, v);
      if (!skins) m.applyBoneTransform(i, v);
      out[i] = v.applyMatrix4(m.matrixWorld).applyMatrix4(toHead);
    }
    return out;
  };
  const capPts = headPts(cap), scalpMask = largestPiece(cap.geometry);
  const scalp = capPts.filter((_, i) => scalpMask[i]);
  if (scalp.length < 30) return null;
  const mean = (pts: THREE.Vector3[]) => pts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(pts.length);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hq.clone().invert());
  // forward: from the middle of the scalp towards the eyes
  const eyes = firstSkinned(scene.getObjectByName('Eyes'));
  const fwd = eyes ? mean(headPts(eyes)).sub(mean(scalp)) : new THREE.Vector3(0, 0, 1).applyQuaternion(hq.clone().invert());
  const base = frameFrom(scalp, up, fwd);
  const mark = (m: THREE.SkinnedMesh, pts: THREE.Vector3[], scalpOf: Uint8Array | null) => {
    const arr = new Float32Array(pts.length * 4);
    pts.forEach((p, i) => arr.set(headCoords(p, base, scalpOf ? !scalpOf[i] : false), i * 4));
    m.geometry.setAttribute('pwHead', new THREE.BufferAttribute(arr, 4));
  };
  mark(cap, capPts, scalpMask);
  const farCap = firstSkinned(scene.getObjectByName('HairCap_LOD1'));
  if (farCap) mark(farCap, headPts(farCap), largestPiece(farCap.geometry));
  for (const name of haircuts) for (const n of [name, name + '_LOD1']) {
    const node = scene.getObjectByName(n);
    node?.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) mark(m, headPts(m), null); });
  }
  // roots: points spread over the scalp's area where its texture shows hair
  const alpha = alphaSampler((cap.material as THREE.MeshStandardMaterial).map);
  const uv = cap.geometry.attributes.uv, idx = cap.geometry.index;
  const tris: [number, number, number, number][] = [];
  let total = 0;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const count = idx ? idx.count : capPts.length;
  for (let t = 0; t < count; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    if (!scalpMask[a] || !scalpMask[b] || !scalpMask[c]) continue;
    total += e1.subVectors(capPts[b], capPts[a]).cross(e2.subVectors(capPts[c], capPts[a])).length() / 2;
    tris.push([a, b, c, total]);
  }
  const r = rng(3), roots: HeadFrame['roots'] = [], q = new THREE.Vector3();
  for (let k = 0; k < 6000 && tris.length; k++) {
    const x = r() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid][3] < x) lo = mid + 1; else hi = mid; }
    const [a, b, c] = tris[lo];
    let s = r(), t = r();
    if (s + t > 1) { s = 1 - s; t = 1 - t; }
    const w = 1 - s - t;
    const p = new THREE.Vector3().addScaledVector(capPts[a], w).addScaledVector(capPts[b], s).addScaledVector(capPts[c], t);
    if (alpha) {
      const u = uv.getX(a) * w + uv.getX(b) * s + uv.getX(c) * t, v = uv.getY(a) * w + uv.getY(b) * s + uv.getY(c) * t;
      if (alpha(u, v) < 0.6) continue;
    } else {
      skullCoords(p, base, q).normalize();
      if (q.y < -0.35 || (q.z > 0.5 && q.y < 0.5)) continue;
    }
    const n = e1.subVectors(capPts[b], capPts[a]).cross(e2.subVectors(capPts[c], capPts[a])).normalize().clone();
    if (n.dot(q.subVectors(p, base.c)) < 0) n.negate();
    roots.push({ p, n });
  }
  return { ...base, roots };
}
