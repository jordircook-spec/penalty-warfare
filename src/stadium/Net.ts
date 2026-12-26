import * as THREE from 'three';
import { netTexture, tex } from './textures';
import { GOAL } from '../physics/constants';

/**
 * Verlet cloth goal net. Three panels (roof+back as one strip, two sides) built from particles
 * held by distance constraints. The ball pushes particles out of its volume, giving a real bulge;
 * the ball itself is decelerated by a spring-damper against the rest surface (see Ball physics).
 */
interface Panel { pos: Float32Array; prev: Float32Array; rest: Float32Array; pinned: Uint8Array; cons: Int32Array; len: Float32Array; geo: THREE.BufferGeometry; }

export class Net {
  group = new THREE.Group();
  panels: Panel[] = [];
  private mat: THREE.MeshStandardMaterial;
  /** Profile polyline in (z,y) from crossbar to ground at the back */
  static profile: [number, number][] = [[GOAL.lineZ - 0.04, GOAL.height + 0.04], [GOAL.lineZ - 1.1, GOAL.height - 0.05], [GOAL.lineZ - GOAL.depth, 0]];

  constructor(color = '#f4f4f4') {
    const t = tex(netTexture(), { repeat: [1, 1], srgb: true });
    this.mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, color, roughness: 0.8, transparent: false });
    this.buildMain();
    this.buildSide(-1);
    this.buildSide(1);
  }

  setColor(c: string) { this.mat.color.set(c); }

  private sampleProfile(s: number): [number, number] {
    const P = Net.profile;
    const segs: number[] = [];
    let tot = 0;
    for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); segs.push(l); tot += l; }
    let d = s * tot;
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) {
        const f = Math.min(1, d / segs[i]);
        return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f];
      }
      d -= segs[i];
    }
    return P[P.length - 1];
  }

  private makePanel(cols: number, rows: number, at: (i: number, j: number) => THREE.Vector3, pin: (i: number, j: number) => boolean, uvScale: [number, number]): Panel {
    const n = cols * rows;
    const pos = new Float32Array(n * 3), pinned = new Uint8Array(n);
    const uv = new Float32Array(n * 2);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i, p = at(i, j);
      pos.set([p.x, p.y, p.z], k * 3);
      pinned[k] = pin(i, j) ? 1 : 0;
      uv[k * 2] = (i / (cols - 1)) * uvScale[0];
      uv[k * 2 + 1] = (j / (rows - 1)) * uvScale[1];
    }
    const cons: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (i < cols - 1) cons.push(k, k + 1);
      if (j < rows - 1) cons.push(k, k + cols);
      if (i < cols - 1 && j < rows - 1) idx.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
    }
    const len = new Float32Array(cons.length / 2);
    for (let c = 0; c < len.length; c++) {
      const a = cons[c * 2] * 3, b = cons[c * 2 + 1] * 3;
      len[c] = Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]) * 1.01;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    const panel: Panel = { pos, prev: pos.slice(), rest: pos.slice(), pinned, cons: new Int32Array(cons), len, geo };
    this.panels.push(panel);
    return panel;
  }

  private buildMain() {
    const cols = 40, rows = 26, hw = GOAL.halfWidth + GOAL.postR;
    this.makePanel(cols, rows, (i, j) => {
      const [z, y] = this.sampleProfile(j / (rows - 1));
      return new THREE.Vector3(-hw + (2 * hw * i) / (cols - 1), y, z);
    }, (i, j) => j === 0 || j === rows - 1 || i === 0 || i === cols - 1, [cols * 0.62, rows * 0.62]);
  }

  private buildSide(side: number) {
    const cols = 14, rows = 16, x = side * (GOAL.halfWidth + GOAL.postR);
    this.makePanel(cols, rows, (i, j) => {
      const v = j / (rows - 1);
      const [pz, py] = this.sampleProfile(1 - v); // follows the back profile from ground up
      const y = py;
      const zFront = GOAL.lineZ - 0.04;
      const z = zFront + (pz - zFront) * (i / (cols - 1));
      return new THREE.Vector3(x, y, z);
    }, (i, j) => i === 0 || i === cols - 1 || j === 0 || j === rows - 1, [cols * 0.55, rows * 0.55]);
  }

  /** Push cloth particles out of the ball. Returns total displacement (used for sound). */
  collideBall(c: THREE.Vector3, r: number) {
    let hit = 0;
    const rr = r + 0.03;
    for (const p of this.panels) {
      const P = p.pos;
      for (let k = 0; k < P.length; k += 3) {
        const dx = P[k] - c.x, dy = P[k + 1] - c.y, dz = P[k + 2] - c.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < rr * rr && !p.pinned[k / 3]) {
          const d = Math.sqrt(d2) || 1e-4, push = (rr - d) / d;
          P[k] += dx * push; P[k + 1] += dy * push; P[k + 2] += dz * push;
          hit += rr - d;
        }
      }
    }
    return hit;
  }

  update(dt: number) {
    const g = -2.0 * dt * dt, damping = 0.94;
    for (const p of this.panels) {
      const P = p.pos, Q = p.prev, R = p.rest;
      for (let k = 0; k < P.length; k += 3) {
        if (p.pinned[k / 3]) continue;
        const x = P[k], y = P[k + 1], z = P[k + 2];
        P[k] += (x - Q[k]) * damping + (R[k] - x) * 0.02;
        P[k + 1] += (y - Q[k + 1]) * damping + g + (R[k + 1] - y) * 0.02;
        P[k + 2] += (z - Q[k + 2]) * damping + (R[k + 2] - z) * 0.02;
        Q[k] = x; Q[k + 1] = y; Q[k + 2] = z;
        if (P[k + 1] < 0.01) P[k + 1] = 0.01;
      }
      for (let it = 0; it < 3; it++) {
        const C = p.cons;
        for (let c = 0; c < p.len.length; c++) {
          const a = C[c * 2] * 3, b = C[c * 2 + 1] * 3;
          const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
          if (d <= p.len[c]) continue; // nets are slack: only resist stretching
          const diff = (d - p.len[c]) / d * 0.5;
          const pa = p.pinned[a / 3], pb = p.pinned[b / 3];
          const wa = pa ? 0 : pb ? 1 : 0.5, wb = pb ? 0 : pa ? 1 : 0.5;
          P[a] += dx * diff * 2 * wa; P[a + 1] += dy * diff * 2 * wa; P[a + 2] += dz * diff * 2 * wa;
          P[b] -= dx * diff * 2 * wb; P[b + 1] -= dy * diff * 2 * wb; P[b + 2] -= dz * diff * 2 * wb;
        }
      }
      (p.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  snapshot(): Float32Array[] { return this.panels.map((p) => p.pos.slice()); }
  restore(s: Float32Array[]) {
    s.forEach((a, i) => { this.panels[i].pos.set(a); this.panels[i].prev.set(a); (this.panels[i].geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; });
  }
  reset() { for (const p of this.panels) { p.pos.set(p.rest); p.prev.set(p.rest); (p.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; } }
}
