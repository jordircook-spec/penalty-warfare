import * as THREE from 'three';

/**
 * Procedural skinned body parts for the footballer rig.
 *
 * Every part is a "sweep": a stack of elliptical rings (bind pose, arms hanging, body-local metres)
 * skinned to the rig's bones with smooth blend zones at the joints. Because the body bends as one
 * continuous surface there are no visible segment joints at shoulders, elbows, hips or knees.
 */

export type BoneWeights = [number, number][]; // [bone index, weight]

export interface Ring { y: number; cx: number; cz: number; rx: number; rz: number; v: number; w: BoneWeights; }

/** One link of a weight chain, listed top → bottom. `y` is where this bone takes over going down. */
export interface ChainLink { bone: number; y: number; blend: number; }

/** Smooth weights along a vertical bone chain (top → bottom). */
export function chainWeights(y: number, chain: ChainLink[]): BoneWeights {
  const s = chain.map((c, k) => {
    if (k === 0) return 1;
    const t = Math.min(1, Math.max(0, (c.y + c.blend - y) / (2 * c.blend)));
    return t * t * (3 - 2 * t);
  });
  const out: BoneWeights = [];
  for (let k = 0; k < chain.length; k++) {
    const w = (k === 0 ? 1 : s[k]) * (k + 1 < chain.length ? 1 - s[k + 1] : 1);
    if (w > 1e-4) out.push([chain[k].bone, w]);
  }
  return out;
}

/**
 * Build a skinned tube from rings ordered top → bottom. u runs around the body
 * (0 = front centre, 0.25 = the body's +x side, 0.5 = back), v is given per ring.
 */
export function sweep(rings: Ring[], seg = 32, capTop = true, capBottom = true): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [];
  const pushW = (w: BoneWeights) => {
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((a, b) => a + b[1], 0) || 1;
    for (let k = 0; k < 4; k++) { si.push(top[k]?.[0] ?? 0); sw.push(top[k] ? top[k][1] / sum : 0); }
  };
  for (const r of rings) {
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      pos.push(r.cx + Math.sin(th) * r.rx, r.y, r.cz + Math.cos(th) * r.rz);
      uv.push(j / seg, r.v);
      pushW(r.w);
    }
  }
  const row = seg + 1;
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * row + j, b = (i + 1) * row + j, c = (i + 1) * row + j + 1, d = i * row + j + 1;
      idx.push(a, b, c, a, c, d);
    }
  }
  const pole = (r: Ring, dy: number, top: boolean, ringIndex: number) => {
    const p = pos.length / 3;
    pos.push(r.cx, r.y + dy, r.cz); uv.push(0.5, r.v); pushW(r.w);
    for (let j = 0; j < seg; j++) {
      const a = ringIndex * row + j, b = ringIndex * row + j + 1;
      if (top) idx.push(p, a, b); else idx.push(p, b, a);
    }
  };
  if (capTop) { const r = rings[0]; pole(r, Math.min(r.rx, r.rz) * 0.45, true, 0); }
  if (capBottom) { const r = rings[rings.length - 1]; pole(r, -Math.min(r.rx, r.rz) * 0.45, false, rings.length - 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  // weld the shading across the u seam (front centre)
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < rings.length; i++) {
    const a = i * row, b = i * row + seg;
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b);
    const l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** Profile row: [y, rx, rz, cz offset?] → rings with weights from a chain and v mapped linearly (or by fn). */
export function rings(profile: [number, number, number, number?][], cx: number, chain: ChainLink[], v: (y: number) => number, grow = 0): Ring[] {
  return profile.map(([y, rx, rz, cz]) => ({ y, cx, cz: cz ?? 0, rx: rx + grow, rz: rz + grow, v: v(y), w: chainWeights(y, chain) }));
}

/** Linear map of y in [y0, y1] onto v in [v0, v1]. */
export const vLin = (y0: number, y1: number, v0 = 0, v1 = 1) => (y: number) => v0 + ((y - y0) / (y1 - y0)) * (v1 - v0);

/* ───────────────────────── head ───────────────────────── */

const g2 = (d: number, s: number) => Math.exp(-(d * d) / (s * s));

/** Head radii and centre (head-bone local). */
export const HEAD = { cx: 0, cy: 0.112, cz: 0.004, rx: 0.08, ry: 0.112, rz: 0.1 };

/**
 * Sculpted head surface: a displaced ellipsoid. Returns the surface point for a unit direction,
 * plus a colour multiplier (lips, cheeks, eye sockets) used as vertex colour over the skin tone.
 */
export function headSurface(nx: number, ny: number, nz: number, out = new THREE.Vector3()): { p: THREE.Vector3; tint: [number, number, number] } {
  const H = HEAD;
  let rx = H.rx, ry = H.ry, rz = H.rz;
  // jaw and chin: narrower and a little forward toward the bottom
  const low = Math.max(0, -ny);
  rx *= 1 - 0.27 * Math.pow(low, 1.5);
  rz *= 1 - 0.1 * Math.pow(low, 2) * (nz < 0 ? 2.2 : 0.3);
  // fuller back of the skull, flatter temples
  if (nz < 0 && ny > -0.2) rz *= 1 + 0.06 * (-nz) * (1 - Math.abs(ny));
  rx *= 1 - 0.05 * g2(ny - 0.35, 0.25) * g2(nz - 0.35, 0.4);
  let x = nx * rx, y = ny * ry, z = nz * rz;
  const front = Math.max(0, nz);
  let d = 0; // displacement along the outward direction (metres)
  let tint: [number, number, number] = [1, 1, 1];
  const ax = Math.abs(nx);
  // brow ridge and deep-set eye sockets
  d += 0.007 * g2(ny - 0.37, 0.07) * g2(ax - 0.33, 0.24) * front;
  const sock = g2(ny - 0.2, 0.1) * g2(ax - 0.36, 0.13) * front;
  d -= 0.009 * sock;
  // strong, angular jawline (gonial angle) and a defined chin
  d += 0.004 * g2(ny + 0.52, 0.11) * g2(ax - 0.8, 0.14) * (1 - Math.abs(nz) * 0.4);
  d -= 0.003 * g2(ny + 0.25, 0.12) * g2(ax - 0.7, 0.14) * front; // hollow under the cheekbone
  // cheekbones
  d += 0.0045 * g2(ny - 0.04, 0.1) * g2(ax - 0.62, 0.14) * front;
  // nose: bridge → tip, nostril wings
  const nose = g2(nx, 0.075) * front;
  const along = Math.max(0, Math.min(1, (0.3 - ny) / 0.36)); // 0 at bridge top, 1 at the tip
  d += nose * (ny < 0.3 && ny > -0.13 ? 0.003 + 0.012 * Math.pow(along, 1.3) : 0) * g2(Math.max(0, ny - 0.3), 0.06);
  d += 0.0075 * g2(ny + 0.08, 0.055) * g2(nx, 0.09) * front; // tip / columella
  d += 0.0048 * g2(ny + 0.1, 0.045) * g2(ax - 0.13, 0.05) * front; // wings
  // philtrum, lips, mouth line, chin
  const lipsU = g2(ny + 0.3, 0.035) * g2(nx, 0.2) * front;
  const lipsL = g2(ny + 0.4, 0.04) * g2(nx, 0.17) * front;
  d += 0.0055 * lipsU + 0.0068 * lipsL;
  d -= 0.004 * g2(ny + 0.35, 0.013) * g2(nx, 0.2) * front; // mouth line
  d += 0.0095 * g2(ny + 0.66, 0.11) * g2(nx, 0.24) * front; // chin
  d -= 0.003 * g2(ny + 0.52, 0.05) * g2(nx, 0.25) * front; // under-lip groove
  // nasolabial softness
  d -= 0.002 * g2(ny + 0.2, 0.1) * g2(ax - 0.22, 0.05) * front;
  const l = Math.hypot(x, y, z);
  x += (x / l) * d; y += (y / l) * d; z += (z / l) * d;
  out.set(H.cx + x, H.cy + y, H.cz + z);
  // colour: lips, cheeks, eye socket shadow, slightly darker scalp line & jaw
  const lip = Math.min(1, (lipsU + lipsL) * 1.6) * g2(ny + 0.35, 0.09);
  const cheek = g2(ny + 0.02, 0.14) * g2(ax - 0.5, 0.18) * front;
  const noseRed = g2(ny + 0.05, 0.12) * g2(nx, 0.12) * front;
  const jaw = Math.max(0, Math.min(1, (-ny - 0.28) / 0.25)) * (nz > -0.3 ? 1 : 0) * (1 - lip);
  tint = [
    1 - 0.14 * lip - 0.16 * sock + 0.03 * cheek + 0.02 * noseRed - 0.05 * jaw,
    1 - 0.32 * lip - 0.2 * sock - 0.05 * cheek - 0.04 * noseRed - 0.05 * jaw,
    1 - 0.28 * lip - 0.15 * sock - 0.04 * cheek - 0.04 * noseRed - 0.03 * jaw,
  ];
  return { p: out, tint };
}

export function headGeometry(wSeg = 72, hSeg = 56) {
  const g = new THREE.SphereGeometry(1, wSeg, hSeg);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    const s = headSurface(v.x, v.y, v.z);
    p.setXYZ(i, s.p.x, s.p.y, s.p.z);
    col.set(s.tint, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Hair shell that hugs the sculpted head: covers the scalp down to a hairline that sits high at the
 * forehead, above the ears at the sides and low at the nape. `thick(top, edge)` gives the offset.
 */
export function hairShell(opts: { front?: number; side?: number; back?: number; thick: number; crown?: number; edgeThin?: number }, wSeg = 48, hSeg = 18) {
  const front = opts.front ?? 1.08, side = opts.side ?? 1.38, back = opts.back ?? 1.95;
  const pos: number[] = [], idx: number[] = [];
  const dir = new THREE.Vector3(), out = new THREE.Vector3();
  for (let j = 0; j <= hSeg; j++) {
    const t = j / hSeg;
    for (let i = 0; i <= wSeg; i++) {
      const phi = (i / wSeg) * Math.PI * 2; // 0 = front (+z)
      const cz = Math.cos(phi), sx = Math.sin(phi);
      // polar limit blends front → side → back
      const lim = cz >= 0 ? side + (front - side) * cz * cz : side + (back - side) * cz * cz;
      const th = t * lim;
      dir.set(Math.sin(th) * sx, Math.cos(th), Math.sin(th) * cz);
      const s = headSurface(dir.x, dir.y, dir.z, out).p;
      const n = out.clone().sub(new THREE.Vector3(HEAD.cx, HEAD.cy, HEAD.cz)).normalize();
      const edge = Math.min(1, (1 - t) / (opts.edgeThin ?? 0.25));
      const k = opts.thick * (0.25 + 0.75 * edge) + (opts.crown ?? 0) * Math.pow(1 - t, 2) + 0.0012;
      pos.push(s.x + n.x * k, s.y + n.y * k, s.z + n.z * k);
    }
  }
  const W = wSeg + 1;
  for (let j = 0; j < hSeg; j++) for (let i = 0; i < wSeg; i++) {
    const a = j * W + i, b = a + 1, c = a + W + 1, d = a + W;
    idx.push(a, d, c, a, c, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Short beard following the jaw: lower face below the cheekbones, leaving the lips clear. */
export function beardShell(wSeg = 40, hSeg = 14) {
  const pos: number[] = [], idx: number[] = [], holes: boolean[] = [];
  const dir = new THREE.Vector3(), out = new THREE.Vector3(), c = new THREE.Vector3(HEAD.cx, HEAD.cy, HEAD.cz);
  for (let j = 0; j <= hSeg; j++) {
    const ny = -0.08 - (j / hSeg) * 0.88; // cheek line → under the chin
    for (let i = 0; i <= wSeg; i++) {
      const a = -1.75 + (i / wSeg) * 3.5; // around the front, ear to ear
      const r = Math.sqrt(Math.max(0, 1 - ny * ny));
      dir.set(Math.sin(a) * r, ny, Math.cos(a) * r);
      const p = headSurface(dir.x, dir.y, dir.z, out).p;
      const n = p.clone().sub(c).normalize();
      const lip = Math.exp(-((ny + 0.35) ** 2) / 0.012) * Math.exp(-(a * a) / 0.18);
      const edge = Math.min(1, j / 2.5, (wSeg - i) / 3, i / 3);
      const k = 0.0045 * edge * (1 - 0.92 * lip) + 0.0008;
      pos.push(p.x + n.x * k, p.y + n.y * k, p.z + n.z * k);
      holes.push(lip > 0.45);
    }
  }
  const W = wSeg + 1;
  for (let j = 0; j < hSeg; j++) for (let i = 0; i < wSeg; i++) {
    const a = j * W + i, b = a + 1, cc = a + W + 1, d = a + W;
    if (holes[a] || holes[b] || holes[cc] || holes[d]) continue;
    idx.push(a, b, cc, a, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ───────────────────────── textures ───────────────────────── */

let fabricNormal: THREE.Texture | null = null;
/** Tileable knit/mesh normal map for kit fabric (generated once). */
export function fabricNormalMap() {
  if (fabricNormal) return fabricNormal;
  const S = 128;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cell = Math.sin((x / S) * Math.PI * 2 * 16) * Math.sin((y / S) * Math.PI * 2 * 16);
    const rib = Math.sin(((x + (y % 8 < 4 ? 2 : 0)) / S) * Math.PI * 2 * 32);
    h[y * S + x] = cell * 0.6 + rib * 0.4;
  }
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!; const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)];
    const hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const nx = -hx * 0.5, ny = -hy * 0.5, nz = 1, l = Math.hypot(nx, ny, nz);
    const o = (y * S + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18, 18);
  fabricNormal = t;
  return t;
}

let skinNormal: THREE.Texture | null = null;
/** Fine skin-pore normal map (generated once) so skin doesn't look like smooth plastic. */
export function skinNormalMap() {
  if (skinNormal) return skinNormal;
  const S = 256, h = new Float32Array(S * S);
  for (let i = 0; i < 2600; i++) { const x = Math.floor(Math.random() * S), y = Math.floor(Math.random() * S); h[y * S + x] -= 1; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] += (Math.random() - 0.5) * 0.35;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!; const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], hy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const nx = -hx * 0.35, ny = -hy * 0.35, l = Math.hypot(nx, ny, 1), o = (y * S + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6);
  skinNormal = t; return t;
}

/** Eye texture: sclera, iris with radial fibres, pupil, limbal ring. Iris centred at u=0.25 (faces +z on a three.js sphere). */
export function eyeTexture(irisColor: string) {
  const W = 256, Hh = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ddd3c6'; g.fillRect(0, 0, W, Hh);
  // faint veins toward the corners
  g.strokeStyle = 'rgba(190,90,80,.25)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) { g.beginPath(); const y = 40 + Math.random() * 48; g.moveTo(W * 0.25 + (i % 2 ? 60 : -60), y); g.quadraticCurveTo(W * 0.25 + (i % 2 ? 90 : -90), y + (Math.random() - 0.5) * 30, W * 0.25 + (i % 2 ? 125 : -125), y + (Math.random() - 0.5) * 40); g.stroke(); }
  const cx = W * 0.25, cy = Hh * 0.5, R = 25;
  const grd = g.createRadialGradient(cx, cy, 4, cx, cy, R);
  grd.addColorStop(0, irisColor); grd.addColorStop(0.75, irisColor); grd.addColorStop(1, '#1a120c');
  g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.18)';
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7); g.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9); g.stroke(); }
  g.fillStyle = '#060404'; g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
