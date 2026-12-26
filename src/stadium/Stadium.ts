import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { StadiumDef } from '../data/stadiums';
import { GOAL, PENALTY_SPOT } from '../physics/constants';
import { Crowd, type Seat } from './Crowd';
import { Net } from './Net';
import { adBoardTexture, aisleTexture, roofSpillTexture, buildingTexture, canvas, fenceTexture, flagTexture, glassTextures, grassTexture, graffitiTexture, noiseTexture, seatTexture, skyMaterial, tex, shade, BRANDS } from './textures';
import { seeded } from '../utils/math';

export interface StadiumOptions { def: StadiumDef; homeColor: string; awayColor: string; quality: 'low' | 'medium' | 'high' | 'ultra'; }

const PITCH_W = 68, PITCH_L = 105;
const CZ = PITCH_L / 2;

interface PathPt { p: THREE.Vector2; n: THREE.Vector2; }
function roundedRectPath(ax: number, az: number, r: number, cz: number): PathPt[] {
  const out: PathPt[] = [];
  const cx0 = ax - r, cz0 = az - r;
  const straight = (x0: number, z0: number, x1: number, z1: number, n: THREE.Vector2) => {
    const L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.ceil(L / 6));
    for (let i = 0; i < k; i++) out.push({ p: new THREE.Vector2(x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k), n: n.clone() });
  };
  const arc = (ccx: number, ccz: number, a0: number) => {
    const k = 10;
    for (let i = 0; i < k; i++) {
      const a = a0 + (i / k) * (Math.PI / 2);
      const n = new THREE.Vector2(Math.cos(a), Math.sin(a));
      out.push({ p: new THREE.Vector2(ccx + n.x * r, ccz + n.y * r), n });
    }
  };
  straight(ax, cz - cz0, ax, cz + cz0, new THREE.Vector2(1, 0));
  arc(cx0, cz + cz0, 0);
  straight(cx0, cz + az, -cx0, cz + az, new THREE.Vector2(0, 1));
  arc(-cx0, cz + cz0, Math.PI / 2);
  straight(-ax, cz + cz0, -ax, cz - cz0, new THREE.Vector2(-1, 0));
  arc(-cx0, cz - cz0, Math.PI);
  straight(-cx0, cz - az, cx0, cz - az, new THREE.Vector2(0, -1));
  arc(cx0, cz - cz0, Math.PI * 1.5);
  return out;
}

type StripKind = 'tread' | 'riser' | 'fascia' | 'wall' | 'roof' | 'roofTop' | 'glass';

export class Stadium {
  group = new THREE.Group();
  crowd?: Crowd;
  net: Net;
  key!: THREE.DirectionalLight;
  private animated: ((dt: number, t: number) => void)[] = [];
  private adTextures: THREE.Texture[] = [];
  readonly def: StadiumDef;
  /** Solid planes the ball can hit behind the goal (z) */
  boardZ = -4.2;

  constructor(private opt: StadiumOptions) {
    this.def = opt.def;
    const night = opt.def.time !== 'day';
    this.buildSky();
    this.buildPitch();
    this.buildGoal(0, true);
    this.buildGoal(PITCH_L, false);
    this.net = new Net(opt.def.kind === 'street' ? '#e8e8e8' : '#f4f4f4');
    this.group.add(this.net.group);
    if (opt.def.kind === 'street') this.buildStreet();
    else this.buildBowl();
    if (opt.def.kind !== 'street') { this.buildAdBoards(); this.buildPitchsideCameras(); }
    this.buildLights(night);
  }

  private fillRate() { return { low: 0.18, medium: 0.35, high: 0.55, ultra: 0.8 }[this.opt.quality]; }

  // ───────────────────────────────── sky ─────────────────────────────────
  private buildSky() {
    const t = this.def.time;
    const m = t === 'day' ? skyMaterial('#2d6fd1', '#a9d1f5', '#ffffff', 0)
      : t === 'dusk' ? skyMaterial('#141a3c', '#e07a4a', '#ffb070', 0.3)
        : skyMaterial('#02040b', '#0b1530', '#2a3d75', 1);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m);
    sky.position.z = CZ;
    sky.renderOrder = -1;
    this.group.add(sky);
  }

  // ──────────────────────────────── pitch ────────────────────────────────
  private buildPitch() {
    const street = this.def.kind === 'street';
    const base: [number, number, number] = street ? [52, 120, 70] : this.def.time === 'day' ? [80, 134, 60] : [70, 122, 54];
    const stripeTile = 11; // two 5.5m stripes per tile
    const gtex = tex(grassTexture(base, street ? 0.04 : 0.11, 7), { repeat: [PITCH_W / stripeTile * 1.6, 1], aniso: 16 });
    gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping;
    const rough = tex(noiseTexture(256, 9, 0.7, 1), { repeat: [60, 60], srgb: false });
    const size = street ? [44, 60] : [PITCH_W + 30, PITCH_L + 30];
    const geo = new THREE.PlaneGeometry(size[0], size[1], 1, 1);
    geo.rotateX(-Math.PI / 2);
    // UVs in metres so stripes are 5.5m bands parallel to the goal line
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 8, (pos.getZ(i)) / stripeTile);
    gtex.repeat.set(1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: gtex, roughnessMap: rough, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
    const pitch = new THREE.Mesh(geo, mat);
    pitch.position.set(0, 0, street ? 18 : CZ);
    // Shift UVs so a stripe boundary lands on the goal line
    for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getZ(i) + pitch.position.z) / stripeTile);
    pitch.receiveShadow = true;
    this.group.add(pitch);
    // surrounding ground
    if (!street) {
      const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: this.def.time === 'day' ? '#3d6b2c' : '#20381a', roughness: 1 }));
      outer.position.set(0, -0.02, CZ);
      outer.receiveShadow = true;
      this.group.add(outer);
    }
    this.buildLines(street);
  }

  private buildLines(street: boolean) {
    const W = 0.12, parts: THREE.BufferGeometry[] = [];
    const rect = (x0: number, z0: number, x1: number, z1: number) => {
      const g = new THREE.PlaneGeometry(Math.abs(x1 - x0) || W, Math.abs(z1 - z0) || W).rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      parts.push(g);
    };
    const hline = (x0: number, x1: number, z: number) => rect(x0, z - W / 2, x1, z + W / 2);
    const vline = (x: number, z0: number, z1: number) => rect(x - W / 2, z0, x + W / 2, z1);
    const arc = (cx: number, cz: number, r: number, a0: number, a1: number) => {
      const g = new THREE.RingGeometry(r - W / 2, r + W / 2, 96, 1, a0, a1 - a0).rotateX(-Math.PI / 2);
      g.translate(cx, 0, cz);
      parts.push(g);
    };
    const disc = (cx: number, cz: number, r: number) => { const g = new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2); g.translate(cx, 0, cz); parts.push(g); };
    const end = (zg: number, dir: number) => {
      const gz = (d: number) => zg + dir * d;
      const ghw = GOAL.halfWidth;
      // area boxes
      for (const [hw, depth] of [[ghw + 5.5, 5.5], [ghw + 16.5, 16.5]]) {
        vline(-hw, Math.min(zg, gz(depth)), Math.max(zg, gz(depth)));
        vline(hw, Math.min(zg, gz(depth)), Math.max(zg, gz(depth)));
        hline(-hw - W / 2, hw + W / 2, gz(depth));
      }
      disc(0, gz(PENALTY_SPOT), 0.13);
      // penalty arc (outside the area only): angle where circle exits z = 16.5
      const a = Math.acos((16.5 - PENALTY_SPOT) / 9.15);
      // RingGeometry angles measured from +x toward -z after rotateX(-90°) → +z direction in world is angle -90°
      if (dir > 0) arc(0, gz(PENALTY_SPOT), 9.15, -Math.PI / 2 - a, -Math.PI / 2 + a);
      else arc(0, gz(PENALTY_SPOT), 9.15, Math.PI / 2 - a, Math.PI / 2 + a);
    };
    if (street) {
      hline(-20, 20, -0.06);
      vline(-20, -0.06, 40); vline(20, -0.06, 40);
      end(0, 1);
    } else {
      hline(-PITCH_W / 2, PITCH_W / 2, -0.06);
      hline(-PITCH_W / 2, PITCH_W / 2, PITCH_L + 0.06);
      vline(-PITCH_W / 2, -0.06, PITCH_L + 0.06);
      vline(PITCH_W / 2, -0.06, PITCH_L + 0.06);
      hline(-PITCH_W / 2, PITCH_W / 2, CZ);
      arc(0, CZ, 9.15, 0, Math.PI * 2);
      disc(0, CZ, 0.15);
      end(0, 1); end(PITCH_L, -1);
      for (const [x, z, a0] of [[-34, 0, -Math.PI / 2], [34, 0, Math.PI], [-34, 105, 0], [34, 105, Math.PI / 2]] as const) arc(x, z, 1, a0, a0 + Math.PI / 2);
    }
    const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }))!;
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 0.3 });
    const lines = new THREE.Mesh(geo, mat);
    lines.position.y = 0.004;
    lines.receiveShadow = true;
    this.group.add(lines);
  }

  // ──────────────────────────────── goals ────────────────────────────────
  private buildGoal(zg: number, main: boolean) {
    const g = new THREE.Group();
    const street = this.def.kind === 'street';
    const mat = new THREE.MeshStandardMaterial({ color: street ? '#f6f6f6' : '#fdfdfd', roughness: 0.25, metalness: 0.1 });
    const R = GOAL.postR, hw = GOAL.halfWidth + R, H = GOAL.height + R;
    const post = new THREE.CylinderGeometry(R, R, H, 24);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(post, mat); m.position.set(s * hw, H / 2, 0); m.castShadow = true; g.add(m);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, hw * 2 + R * 2, 24), mat);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, GOAL.height + R, 0); bar.castShadow = true; g.add(bar);
    // back stanchions (thin, dark) supporting the net
    const sm = new THREE.MeshStandardMaterial({ color: '#d8d8d8', roughness: 0.5, metalness: 0.4 });
    const P = Net.profile;
    for (const s of [-1, 1]) {
      const pts = P.map(([z, y]) => new THREE.Vector3(s * hw, y, z - GOAL.lineZ));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.022, 8), sm);
      tube.castShadow = true;
      g.add(tube);
    }
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, hw * 2, 8), sm);
    ground.rotation.z = Math.PI / 2; ground.position.set(0, 0.02, P[2][0] - GOAL.lineZ); g.add(ground);
    g.position.set(0, 0, zg + (main ? GOAL.lineZ : -GOAL.lineZ));
    if (!main) {
      g.rotation.y = Math.PI;
      // static net for the far goal
      const nm = new THREE.MeshStandardMaterial({ map: tex(netTexture2(), { repeat: [20, 8] }), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 2.6), nm);
      back.position.set(0, 1.2, -1.7); back.rotation.x = -0.5; g.add(back);
    }
    this.group.add(g);
  }

  // ──────────────────────────────── bowl ─────────────────────────────────
  private buildBowl() {
    const d = this.def;
    const intl = d.kind === 'international';
    const tiers = d.tiers;
    const ax = PITCH_W / 2 + 7, az = PITCH_L / 2 + 9, r0 = 16;
    const path = roundedRectPath(ax, az, r0, CZ);
    const strips: { a: [number, number]; b: [number, number]; kind: StripKind }[] = [];
    const rows: { d: number; h: number }[] = [];
    /** every seat row as a step (for the aisle stairs) */
    const steps: { d: number; h: number; depth: number; rise: number }[] = [];
    // tier layout (d = outward offset from inner edge, h = height). Between the tiers a glass-fronted hospitality
    // level sits under the overhang of the tier above: a walkway, the glass, then the upper tier's soffit and fascia.
    const layout = [
      { d0: 0, h0: 1.1, rows: 24, depth: 0.8, rise: 0.42 },
      { d0: 17.6, h0: 17.2, rows: 20, depth: 0.82, rise: 0.52 },
      { d0: 32.6, h0: 33.0, rows: 18, depth: 0.85, rise: 0.6 },
    ].slice(0, tiers);
    let lastD = 0, lastH = 0;
    layout.forEach((L, ti) => {
      if (ti === 0) strips.push({ a: [0, 0], b: [0, L.h0], kind: 'fascia' });
      else {
        const glassD = lastD + 1.4, soffit = L.h0 - 2.6;
        strips.push({ a: [lastD, lastH], b: [glassD, lastH], kind: 'tread' }); // walkway in front of the boxes
        strips.push({ a: [glassD, lastH], b: [glassD, soffit], kind: 'glass' });
        strips.push({ a: [L.d0, soffit], b: [glassD, soffit], kind: 'wall' }); // soffit
        strips.push({ a: [L.d0, soffit], b: [L.d0, L.h0], kind: 'fascia' });
      }
      let dd = L.d0, hh = L.h0;
      for (let i = 0; i < L.rows; i++) {
        strips.push({ a: [dd, hh], b: [dd + L.depth, hh], kind: 'tread' });
        rows.push({ d: dd + L.depth * 0.45, h: hh });
        steps.push({ d: dd, h: hh, depth: L.depth, rise: L.rise });
        strips.push({ a: [dd + L.depth, hh], b: [dd + L.depth, hh + L.rise], kind: 'riser' });
        dd += L.depth; hh += L.rise;
      }
      lastD = dd; lastH = hh;
    });
    const topH = lastH + 5;
    strips.push({ a: [lastD, lastH], b: [lastD, topH], kind: 'wall' });
    // roof: cantilever from the back wall inward
    const roofInner = intl ? 6 : 4;
    strips.push({ a: [lastD + 0.5, topH + 1], b: [roofInner, topH + 6], kind: 'roof' });
    strips.push({ a: [roofInner, topH + 6.6], b: [lastD + 0.5, topH + 2], kind: 'roofTop' });
    // catwalk under the floodlight ring along the roof's front edge
    strips.push({ a: [roofInner - 0.5, topH + 5.25], b: [roofInner + 1.9, topH + 5.25], kind: 'wall' });

    // materials
    const accent = d.accent;
    // Grand Arena: orange seats under a white canopy roof; Night Lights blue; the national stadium red
    const seatC1 = intl ? '#c8102e' : d.id === 'night' ? '#1a3a8a' : '#d8581a';
    const whiteRoof = d.id !== 'night';
    const [glassC, glassE] = glassTextures(d.id.length * 7 + 3);
    const glassTex = tex(glassC, {}), glassEm = tex(glassE, {});
    glassTex.wrapS = glassEm.wrapS = THREE.RepeatWrapping;
    const seatTex = tex(seatTexture(seatC1, shade(seatC1, 0.4)), { repeat: [1, 1] });
    seatTex.wrapS = seatTex.wrapT = THREE.RepeatWrapping;
    const fasciaTex = tex(adBoardTexture(11), {});
    fasciaTex.wrapS = THREE.RepeatWrapping;
    this.adTextures.push(fasciaTex);
    const mats: Record<StripKind, THREE.Material> = {
      tread: new THREE.MeshStandardMaterial({ color: '#4a4c52', roughness: 0.95 }),
      riser: new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.7 }),
      fascia: new THREE.MeshStandardMaterial({ map: fasciaTex, emissive: '#ffffff', emissiveMap: fasciaTex, emissiveIntensity: 0.12, roughness: 0.75 }),
      wall: new THREE.MeshStandardMaterial({ color: '#2a2c31', roughness: 0.9 }),
      // the scene's env map is a capture of the floodlit pitch, so a white underside would glow green with it: the canopy
      // skips it (Lambert) and takes a neutral floodlight spill instead, brightest at the front edge by the lights
      roof: whiteRoof ? (d.time === 'day'
        ? new THREE.MeshLambertMaterial({ color: '#d4d8de', emissive: '#8f949c', side: THREE.DoubleSide }) // sunlit membrane: evenly bright
        : new THREE.MeshLambertMaterial({ color: '#c3c8cf', emissive: '#ffffff', emissiveMap: tex(roofSpillTexture(), { aniso: 2 }), emissiveIntensity: 0.6, side: THREE.DoubleSide }))
        : new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide }),
      roofTop: new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ map: glassTex, emissive: '#ffffff', emissiveMap: glassEm, emissiveIntensity: d.time === 'day' ? 0.45 : d.time === 'dusk' ? 0.95 : 1.25, roughness: 0.16, metalness: 0.35, envMapIntensity: 1.3 }),
    };
    const kinds = Object.keys(mats) as StripKind[];
    const geos: Record<string, { pos: number[]; uv: number[] }> = {};
    kinds.forEach((k) => (geos[k] = { pos: [], uv: [] }));
    // cumulative arc length per path point
    const N = path.length;
    for (const s of strips) {
      const G = geos[s.kind];
      let acc = 0;
      for (let i = 0; i < N; i++) {
        const p0 = path[i], p1 = path[(i + 1) % N];
        const A0 = p0.p.clone().addScaledVector(p0.n, s.a[0]), B0 = p0.p.clone().addScaledVector(p0.n, s.b[0]);
        const A1 = p1.p.clone().addScaledVector(p1.n, s.a[0]), B1 = p1.p.clone().addScaledVector(p1.n, s.b[0]);
        const len = A0.distanceTo(A1);
        const u0 = acc, u1 = acc + len;
        acc = u1;
        const scaleU = s.kind === 'fascia' ? 1 / 40 : s.kind === 'riser' ? 1 / 4.1 : s.kind === 'glass' ? 1 / 6 : 1 / 8;
        const quad = [[A0, s.a[1], u0, 0], [A1, s.a[1], u1, 0], [B1, s.b[1], u1, 1], [A0, s.a[1], u0, 0], [B1, s.b[1], u1, 1], [B0, s.b[1], u0, 1]] as const;
        for (const [v, y, u, vv] of quad) { G.pos.push(v.x, y, v.y); G.uv.push(u * scaleU, vv); }
      }
    }
    for (const k of kinds) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(geos[k].pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(geos[k].uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mats[k]);
      m.receiveShadow = k !== 'fascia';
      if (k === 'roof' || k === 'wall') m.castShadow = false;
      this.group.add(m);
    }
    // floodlight strip under the roof inner edge
    const lampGeo = new THREE.BoxGeometry(1.6, 0.5, 0.9);
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.def.time === 'day' ? '#bfc6d6' : '#fffaf0').multiplyScalar(this.def.time === 'day' ? 1 : 6) });
    const lampPts: THREE.Vector3[] = [];
    /** step along the bowl at an offset: cb gets the point, its normal, the path parameter (segment + fraction) and the segment's length there */
    const walk = (dOff: number, spacing: number, cb: (p: THREE.Vector2, n: THREE.Vector2, t: number, segL: number) => void) => {
      let carry = 0;
      for (let i = 0; i < N; i++) {
        const p0 = path[i], p1 = path[(i + 1) % N];
        const A = p0.p.clone().addScaledVector(p0.n, dOff), B = p1.p.clone().addScaledVector(p1.n, dOff);
        const L = A.distanceTo(B);
        let s = carry;
        while (s < L) {
          const f = s / L;
          const n = p0.n.clone().lerp(p1.n, f).normalize();
          cb(A.clone().lerp(B, f), n, i + f, L);
          s += spacing;
        }
        carry = s - L;
      }
    };
    const pointAt = (t: number, dOff: number) => {
      const i = ((Math.floor(t) % N) + N) % N, f = t - Math.floor(t), p0 = path[i], p1 = path[(i + 1) % N];
      return p0.p.clone().addScaledVector(p0.n, dOff).lerp(p1.p.clone().addScaledVector(p1.n, dOff), f);
    };
    const segLenAt = (t: number, dOff: number) => {
      const i = ((Math.floor(t) % N) + N) % N, p0 = path[i], p1 = path[(i + 1) % N];
      return p0.p.clone().addScaledVector(p0.n, dOff).distanceTo(p1.p.clone().addScaledVector(p1.n, dOff));
    };

    // aisles: stairs up every tier, splitting the seats into blocks. On the straights they sit every 12 m,
    // symmetric about the middle (so either side of the goal behind it); two in each corner.
    const aisles: number[] = [];
    const straightSeg = (i: number) => path[i].n.distanceTo(path[(i + 1) % N].n) < 1e-6;
    for (let i = 0; i < N;) {
      const straight = straightSeg(i);
      let j = i; while (j < N && straightSeg(j) === straight) j++;
      if (straight) {
        const segL = path[i].p.distanceTo(path[(i + 1) % N].p), mid = (segL * (j - i)) / 2;
        for (let o = 6; o < mid - 2; o += 12) aisles.push(i + (mid - o) / segL, i + (mid + o) / segL);
      } else aisles.push(i + (j - i) / 3, i + (2 * (j - i)) / 3);
      i = j;
    }
    const AISLE_HALF = 0.6;
    const inAisle = (t: number, segL: number, margin: number) => aisles.some((a) => {
      let dt = t - a; dt -= Math.round(dt / N) * N;
      return Math.abs(dt) * segL < AISLE_HALF + margin;
    });
    {
      const pos: number[] = [], uv: number[] = [];
      const quad = (a: THREE.Vector2, ya: number, b: THREE.Vector2, yb: number, c: THREE.Vector2, yc: number, e: THREE.Vector2, ye: number, v0: number, v1: number) => {
        for (const [p, y, u, v] of [[a, ya, 0, v0], [b, yb, 1, v0], [c, yc, 1, v1], [a, ya, 0, v0], [c, yc, 1, v1], [e, ye, 0, v1]] as const) { pos.push(p.x, y, p.y); uv.push(u, v); }
      };
      for (const t of aisles) {
        const ends = (dOff: number) => { const w = AISLE_HALF / segLenAt(t, dOff); return [pointAt(t - w, dOff), pointAt(t + w, dOff)]; };
        for (const st of steps) {
          // two half-height steps per seat row; the yellow nosing (v = 1) runs along the front edge of each tread
          const dM = st.d + st.depth / 2, dB = st.d + st.depth - 0.015, hM = st.h + st.rise / 2;
          const [a0, a1] = ends(st.d), [m0, m1] = ends(dM), [b0, b1] = ends(dB);
          quad(a0, st.h + 0.015, a1, st.h + 0.015, m1, st.h + 0.015, m0, st.h + 0.015, 1, 0.2);
          quad(m0, st.h, m1, st.h, m1, hM, m0, hM, 0.4, 0.5);
          quad(m0, hM, m1, hM, b1, hM, b0, hM, 1, 0.2);
          quad(b0, hM, b1, hM, b1, st.h + st.rise, b0, st.h + st.rise, 0.4, 0.5);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const stairs = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex(aisleTexture(), { aniso: 4 }), roughness: 0.92, side: THREE.DoubleSide }));
      stairs.receiveShadow = true;
      this.group.add(stairs);
    }

    // white steel ribs under the roof, from the back wall out to the floodlight ring
    {
      const ribs: THREE.Matrix4[] = [];
      const up = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), sc = new THREE.Vector3(), mid = new THREE.Vector3();
      walk(roofInner, 7.5, (p, n) => {
        const back = new THREE.Vector3(p.x + n.x * (lastD + 0.5 - roofInner), topH + 0.45, p.y + n.y * (lastD + 0.5 - roofInner));
        const front = new THREE.Vector3(p.x, topH + 5.45, p.y);
        const dir = front.clone().sub(back), len = dir.length();
        q.setFromUnitVectors(up, dir.normalize());
        mid.copy(back).add(front).multiplyScalar(0.5);
        ribs.push(new THREE.Matrix4().compose(mid, q, sc.set(1, 1, len)));
      });
      const ribMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.75, 1), new THREE.MeshLambertMaterial({ color: whiteRoof ? '#eef0f3' : '#6b707a', emissive: whiteRoof ? '#7d8188' : '#2a2c31' }), ribs.length);
      ribs.forEach((m, i) => ribMesh.setMatrixAt(i, m));
      this.group.add(ribMesh);
    }
    walk(roofInner + 0.6, 2.2, (p) => lampPts.push(new THREE.Vector3(p.x, topH + 5.6, p.y)));
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampPts.length);
    const m4 = new THREE.Matrix4();
    lampPts.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); lamps.setMatrixAt(i, m4); });
    this.group.add(lamps);

    // crowd
    const fill = this.fillRate() * (intl ? 1.1 : 1);
    const home = new THREE.Color(this.opt.homeColor), away = new THREE.Color(this.opt.awayColor);
    const neutrals = ['#222222', '#e6e6e6', '#3b4a6b', '#6b6b6b', '#8a5a3a', '#1f3b2a'].map((c) => new THREE.Color(c));
    const seats: Seat[] = [];
    const rnd = seeded(42);
    for (const row of rows) {
      walk(row.d, 0.62, (p, n, t, segL) => {
        if (rnd() > fill || inAisle(t, segL, 0.22)) return;
        // sections: behind our goal = home end; far end corner = away fans
        const awayEnd = p.y > CZ + 40 && p.x > 0;
        const homeSide = !awayEnd && (p.y < CZ - 10 || rnd() < 0.7);
        const c = rnd() < 0.72 ? (homeSide ? home : away).clone() : neutrals[Math.floor(rnd() * neutrals.length)].clone();
        c.multiplyScalar(0.75 + rnd() * 0.4);
        seats.push({ pos: new THREE.Vector3(p.x, row.h, p.y), yaw: Math.atan2(-n.x, -n.y), home: homeSide ? 1 : 0, color: c });
      });
    }
    this.crowd = new Crowd(seats);
    this.group.add(this.crowd.mesh);

    if (intl) this.buildFlags(path, topH + 6.6, roofInner);
    if (d.id === 'night') this.buildPylons();
    // giant screen behind far end
    this.buildScreen(new THREE.Vector3(0, topH - 4, CZ + az + 24), Math.PI);
    void accent;
  }

  private buildScreen(pos: THREE.Vector3, yaw: number) {
    const [c, g] = canvas(1024, 512);
    const grd = g.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, '#0d1b3d'); grd.addColorStop(1, '#02050f');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#f5c518'; g.font = '900 italic 120px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center';
    g.fillText('PENALTY WARFARE', 512, 230);
    g.fillStyle = '#fff'; g.font = '600 46px Inter, Arial'; g.fillText('PENALTY SHOOTOUT', 512, 320);
    const t = tex(c);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.6, 1.6, 1.6) }));
    scr.position.copy(pos); scr.rotation.y = yaw;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(25, 13, 0.8), new THREE.MeshStandardMaterial({ color: '#111' }));
    frame.position.copy(pos); frame.rotation.y = yaw; frame.translateZ(-0.45);
    this.group.add(scr, frame);
  }

  private buildFlags(path: PathPt[], y: number, dOff: number) {
    const flagGeo = new THREE.PlaneGeometry(3, 2, 12, 6);
    flagGeo.translate(1.5, 0, 0);
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 5, 6);
    const pm = new THREE.MeshStandardMaterial({ color: '#ddd', metalness: 0.6, roughness: 0.4 });
    const uniforms = { uTime: { value: 0 } };
    const flags: THREE.Mesh[] = [];
    for (let i = 0; i < path.length; i += 3) {
      const p = path[i].p.clone().addScaledVector(path[i].n, dOff + 1);
      const m = new THREE.MeshStandardMaterial({ map: tex(flagTexture(i * 13 + 5)), side: THREE.DoubleSide, roughness: 0.8 });
      m.onBeforeCompile = (s) => {
        s.uniforms.uTime = uniforms.uTime;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', `vec3 transformed = position; float w = position.x / 3.0;
            transformed.z += sin(position.x * 2.2 - uTime * 6.0 + ${(i * 0.7).toFixed(2)}) * 0.25 * w;
            transformed.y += sin(position.x * 1.3 - uTime * 4.0) * 0.08 * w;`);
      };
      const f = new THREE.Mesh(flagGeo, m);
      f.position.set(p.x, y + 4, p.y);
      f.rotation.y = Math.random() * 6;
      const po = new THREE.Mesh(pole, pm); po.position.set(p.x, y + 2.5, p.y);
      this.group.add(f, po);
      flags.push(f);
    }
    this.animated.push((dt, t) => (uniforms.uTime.value = t));
  }

  private buildPylons() {
    const coneMat = new THREE.MeshBasicMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(8) });
    const steel = new THREE.MeshStandardMaterial({ color: '#555b66', metalness: 0.7, roughness: 0.4 });
    for (const [x, z] of [[-62, -22], [62, -22], [-62, 127], [62, 127]]) {
      const g = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 60, 8), steel);
      mast.position.y = 30; g.add(mast);
      const head = new THREE.Group();
      head.position.y = 61;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.6), steel); head.add(panel);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), lampMat);
        l.position.set(-4.5 + i * 3, -2.2 + j * 2.2, 0.35); head.add(l);
      }
      g.add(head);
      g.position.set(x, 0, z);
      const target = new THREE.Vector3(0, 0, CZ * 0.6);
      head.lookAt(target.clone().sub(g.position).add(new THREE.Vector3(0, 61, 0)).add(g.position));
      // volumetric cone
      const L = target.distanceTo(new THREE.Vector3(x, 61, z));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(22, L, 24, 1, true), coneMat);
      cone.geometry.translate(0, -L / 2, 0);
      cone.position.set(x, 61, z);
      cone.lookAt(target);
      cone.rotateX(-Math.PI / 2);
      this.group.add(g, cone);
    }
  }

  /** Remote cameras on low tripods behind the goal, between the net and the advertising boards. */
  private buildPitchsideCameras() {
    const parts: THREE.BufferGeometry[] = [];
    const dark: THREE.BufferGeometry[] = [];
    const xs: number[] = [];
    for (let x = -10.5; x <= 10.5; x += 1.75) if (Math.abs(x) > 0.5) xs.push(x + (Math.sin(x * 7.1) * 0.25));
    for (const x of xs) {
      const z = -3.2 + Math.sin(x * 3.3) * 0.15;
      const h = 0.55 + (Math.abs(Math.sin(x * 5.7)) * 0.2);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const leg = new THREE.CylinderGeometry(0.012, 0.012, h * 1.05, 4);
        leg.translate(0, h / 2, 0); leg.rotateX(0.32); leg.rotateY(a);
        leg.translate(x, 0, z); dark.push(leg);
      }
      const body = new THREE.BoxGeometry(0.16, 0.13, 0.2); body.translate(x, h + 0.08, z); dark.push(body);
      const lens = new THREE.CylinderGeometry(0.045, 0.05, 0.26, 10); lens.rotateX(Math.PI / 2); lens.translate(x, h + 0.08, z + 0.2); parts.push(lens);
    }
    const lensMat = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.35, metalness: 0.6 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.55, metalness: 0.3 });
    const m1 = new THREE.Mesh(mergeGeometries(parts)!, lensMat), m2 = new THREE.Mesh(mergeGeometries(dark)!, bodyMat);
    m1.castShadow = m2.castShadow = true;
    this.group.add(m1, m2);
  }

  private buildAdBoards() {
    const t1 = tex(adBoardTexture(3)); t1.wrapS = THREE.RepeatWrapping;
    const t2 = tex(adBoardTexture(8)); t2.wrapS = THREE.RepeatWrapping;
    this.adTextures.push(t1, t2);
    const H = 0.95;
    const mk = (w: number, t: THREE.Texture, rep: number) => {
      const tt = t.clone(); tt.repeat.set(rep, 1); tt.needsUpdate = true; this.adTextures.push(tt);
      const m = new THREE.MeshStandardMaterial({ map: tt, emissive: '#ffffff', emissiveMap: tt, emissiveIntensity: 0.42, roughness: 0.35 });
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.15), [new THREE.MeshStandardMaterial({ color: '#111' }), new THREE.MeshStandardMaterial({ color: '#111' }), new THREE.MeshStandardMaterial({ color: '#111' }), new THREE.MeshStandardMaterial({ color: '#111' }), m, new THREE.MeshStandardMaterial({ color: '#0b0b0b' })]);
      board.castShadow = true;
      return board;
    };
    // behind the goal (angled boards either side, gap behind net for photographers)
    const behind = mk(60, t1, 3);
    behind.position.set(0, H / 2, this.boardZ);
    this.group.add(behind);
    for (const s of [-1, 1]) {
      const side = mk(PITCH_L - 6, t2, 5);
      side.rotation.y = -s * Math.PI / 2;
      side.position.set(s * (PITCH_W / 2 + 3.5), H / 2, CZ);
      this.group.add(side);
    }
    const far = mk(60, t2, 3); far.rotation.y = Math.PI; far.position.set(0, H / 2, PITCH_L + 4.2); this.group.add(far);
    // ad scroll
    this.animated.push((dt) => { for (const t of this.adTextures) t.offset.x = (t.offset.x + dt * 0.02) % 1; });
  }

  // ──────────────────────────────── street ───────────────────────────────
  private buildStreet() {
    const steel = new THREE.MeshStandardMaterial({ color: '#2b2e35', metalness: 0.8, roughness: 0.35 });
    const fence = tex(fenceTexture(), { repeat: [60, 8] });
    const fenceMat = new THREE.MeshStandardMaterial({ map: fence, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5, color: '#9aa0a8' });
    const cage = { x: 21, z0: -6, z1: 42, h: 6 };
    const wall = (w: number, x: number, z: number, ry: number) => {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, cage.h), fenceMat.clone());
      (f.material as THREE.MeshStandardMaterial).map = fence.clone();
      (f.material as THREE.MeshStandardMaterial).map!.repeat.set(w / 0.6, cage.h / 0.6);
      (f.material as THREE.MeshStandardMaterial).map!.needsUpdate = true;
      f.position.set(x, cage.h / 2, z); f.rotation.y = ry;
      this.group.add(f);
    };
    wall(cage.x * 2, 0, cage.z0, 0);
    wall(cage.x * 2, 0, cage.z1, Math.PI);
    wall(cage.z1 - cage.z0, -cage.x, (cage.z0 + cage.z1) / 2, Math.PI / 2);
    wall(cage.z1 - cage.z0, cage.x, (cage.z0 + cage.z1) / 2, -Math.PI / 2);
    for (let x = -cage.x; x <= cage.x; x += 6) for (const z of [cage.z0, cage.z1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, cage.h, 8), steel); p.position.set(x, cage.h / 2, z); this.group.add(p);
    }
    for (let z = cage.z0; z <= cage.z1; z += 6) for (const x of [-cage.x, cage.x]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, cage.h, 8), steel); p.position.set(x, cage.h / 2, z); this.group.add(p);
    }
    // kickboards
    const kb = new THREE.MeshStandardMaterial({ color: '#0e0f14', roughness: 0.6 });
    const kbBack = new THREE.Mesh(new THREE.BoxGeometry(cage.x * 2, 0.9, 0.12), kb); kbBack.position.set(0, 0.45, cage.z0 + 0.1); this.group.add(kbBack);
    this.boardZ = cage.z0 + 0.2;
    // concrete ground outside
    const conc = new THREE.Mesh(new THREE.PlaneGeometry(220, 220).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.95, map: tex(noiseTexture(256, 5, 0.6, 1), { repeat: [40, 40] }) }));
    conc.position.set(0, -0.01, 18); conc.receiveShadow = true; this.group.add(conc);
    // graffiti walls & buildings
    for (const [x, z, ry, w] of [[0, -16, 0, 70], [-34, 18, Math.PI / 2, 70], [34, 18, -Math.PI / 2, 70]] as const) {
      const gm = new THREE.MeshStandardMaterial({ map: tex(graffitiTexture(x * 3 + z + 9)), roughness: 0.9 });
      const wl = new THREE.Mesh(new THREE.PlaneGeometry(w, 9), gm); wl.position.set(x, 4.5, z); wl.rotation.y = ry; wl.receiveShadow = true; this.group.add(wl);
    }
    const rnd = seeded(77);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, R = 75 + rnd() * 30;
      const w = 14 + rnd() * 18, h = 20 + rnd() * 50;
      const bt = tex(buildingTexture(i), { repeat: [Math.ceil(w / 12), Math.ceil(h / 24)] });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), new THREE.MeshStandardMaterial({ map: bt, emissive: '#ffffff', emissiveMap: bt, emissiveIntensity: 0.55, roughness: 0.8 }));
      b.position.set(Math.cos(a) * R, h / 2, 18 + Math.sin(a) * R);
      b.lookAt(0, h / 2, 18);
      this.group.add(b);
    }
    // string lights over the cage
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf7a').multiplyScalar(5) });
    const bulbGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const z = cage.z0 + 4 + k * 7.5;
      for (let i = 0; i <= 30; i++) {
        const f = i / 30, x = -cage.x + f * cage.x * 2;
        pts.push(new THREE.Vector3(x, cage.h + 1.5 - Math.sin(f * Math.PI) * 1.4, z));
      }
    }
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, pts.length);
    pts.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    this.group.add(bulbs);
    // neon sign (original)
    const [c, g] = canvas(1024, 256);
    g.clearRect(0, 0, 1024, 256);
    g.font = '900 italic 150px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3cac'; g.shadowBlur = 30; g.fillStyle = '#ff8fd0'; g.fillText('STREET KINGS', 512, 128);
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, color: new THREE.Color(2.5, 2.5, 2.5), depthWrite: false }));
    neon.position.set(0, 7.5, -15.8); this.group.add(neon);
    // bleachers + standing crowd
    const seats: Seat[] = [];
    const home = new THREE.Color(this.opt.homeColor), away = new THREE.Color(this.opt.awayColor);
    const bm = new THREE.MeshStandardMaterial({ color: '#5a5f69', metalness: 0.6, roughness: 0.5 });
    const fill = Math.min(1, this.fillRate() * 1.6);
    for (const side of [-1, 1]) for (let r = 0; r < 6; r++) {
      const x = side * (cage.x + 2 + r * 0.9), h = r * 0.5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 44), bm); step.position.set(x, h + 0.4, 18); step.receiveShadow = true; this.group.add(step);
      for (let z = -3; z < 40; z += 0.65) if (rnd() < fill) {
        const homeSide = side < 0 ? rnd() < 0.8 : rnd() < 0.3;
        seats.push({ pos: new THREE.Vector3(x, h + 0.46, z), yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, home: homeSide ? 1 : 0, color: (homeSide ? home : away).clone().multiplyScalar(0.7 + rnd() * 0.5) });
      }
    }
    for (let x = -cage.x + 1; x < cage.x; x += 0.6) for (let r = 0; r < 3; r++) if (rnd() < fill) {
      seats.push({ pos: new THREE.Vector3(x + rnd() * 0.3, 0.05 + 0.25, cage.z0 - 1 - r * 0.8), yaw: 0, home: 1, color: home.clone().multiplyScalar(0.7 + rnd() * 0.5) });
    }
    this.crowd = new Crowd(seats);
    this.crowd.uniforms.uStand.value = 1;
    this.group.add(this.crowd.mesh);
  }

  // ──────────────────────────────── lights ───────────────────────────────
  private buildLights(night: boolean) {
    const t = this.def.time, street = this.def.kind === 'street';
    const hemi = new THREE.HemisphereLight(t === 'day' ? '#bcd8ff' : street ? '#4a3a6a' : '#7d8db8', t === 'day' ? '#3d5a2a' : '#1a2412', t === 'day' ? 1.1 : street ? 0.5 : 0.65);
    this.group.add(hemi);
    const key = new THREE.DirectionalLight(t === 'day' ? '#fff4e0' : t === 'dusk' ? '#ffe2c4' : street ? '#ffd9a8' : '#eef4ff', t === 'day' ? 3.2 : street ? 2.0 : 2.6);
    const kp = t === 'day' ? new THREE.Vector3(-30, 55, 40) : t === 'dusk' ? new THREE.Vector3(-35, 45, 30) : new THREE.Vector3(25, 50, 36);
    key.position.copy(kp);
    key.target.position.set(0, 0, 6);
    key.castShadow = true;
    const sm = this.opt.quality === 'ultra' ? 4096 : this.opt.quality === 'high' ? 2048 : 1024;
    key.shadow.mapSize.set(sm, sm);
    const sc = key.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 10; sc.far = 140;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    this.key = key;
    this.group.add(key, key.target);
    // fill lights simulating opposite floodlight banks (no shadows: cheap)
    const fills: [number, number, number, string, number][] = street
      ? [[-15, 9, 30, '#ff5fb0', 0.9], [15, 9, 30, '#40d8ff', 0.9], [0, 9, -4, '#ffcf7a', 1.2]]
      : [[-40, 40, -20, '#e8eeff', 0.9], [40, 40, 60, '#e8eeff', 0.7], [0, 35, 80, '#fff4e8', 0.5]];
    for (const [x, y, z, c, i] of fills) {
      const d = new THREE.DirectionalLight(c, (night ? 1 : 0.6) * i);
      d.position.set(x, y, z); d.target.position.set(0, 0, 8);
      this.group.add(d, d.target);
    }
    if (street) { const pl = new THREE.PointLight('#ffcf7a', 60, 40, 1.6); pl.position.set(0, 7, 6); this.group.add(pl); }
  }

  /** Ambient crowd state for the HUD/audio director. home/away in 0..1 */
  react(home: number, away: number, stand = 0, tense = 0) { this.crowd?.react(home, away, stand, tense); }

  update(dt: number, t: number) {
    this.crowd?.update(dt, t);
    this.net.update(Math.min(dt, 1 / 30));
    for (const f of this.animated) f(dt, t);
  }

  dispose() { disposeTree(this.group); }
}

/** Free GPU resources (geometries, materials, textures, shadow maps, bone textures) under an object. */
export function disposeTree(root: THREE.Object3D) {
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) (o as THREE.Light).dispose();
    // a skinned body keeps its bone matrices in a GPU texture that only the skeleton frees
    const sk = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).skeleton : null;
    if (sk && !skeletons.has(sk)) { skeletons.add(sk); sk.dispose(); }
    const m = o as THREE.Mesh;
    // the detailed player model's geometry and textures are shared by every player (userData.shared)
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[];
    if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => {
      if (x.userData.shared) return;
      Object.values(x).forEach((v) => { if (v instanceof THREE.Texture && !v.userData.shared) v.dispose(); });
      x.dispose();
    });
  });
}

function netTexture2() {
  const [c, g] = canvas(64, 64);
  g.strokeStyle = '#fff'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
  return c;
}
void BRANDS;
