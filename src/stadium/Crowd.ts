import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { damp } from '../utils/math';

export interface Seat { pos: THREE.Vector3; yaw: number; home: number; color: THREE.Color; }

const SKINS = [0xe8bf9b, 0xd6a27e, 0xbb8360, 0x93603f, 0x6a4128, 0x4a2c1b];
const HAIRS = [0x1a1410, 0x2a1d14, 0x3b2a1c, 0x14110f, 0x5a4330, 0x8a6a45, 0x6d6a66, 0x241a12];

/**
 * One spectator. 'full' (~300 triangles) for the rows near the pitch, which close-ups show;
 * 'lite' (~90) for everyone further back, who are a few pixels tall on any screen.
 */
function spectatorGeometry(detail: 'full' | 'lite') {
  const full = detail === 'full';
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, part: number, arm: number) => {
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
    g.setAttribute('aArm', new THREE.Float32BufferAttribute(new Array(n).fill(arm), 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(1), 3));
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    parts.push(g);
  };
  const torso = new THREE.CylinderGeometry(0.17, 0.2, 0.55, full ? 7 : 5, 1, !full); torso.translate(0, 0.62, 0);
  add(torso, 0, 0);
  const legs = new THREE.BoxGeometry(0.32, 0.36, 0.3); legs.translate(0, 0.2, 0.08);
  add(legs, 2, 0);
  if (full) {
    const neck = new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6); neck.translate(0, 0.93, 0);
    add(neck, 1, 0);
  }
  const head = new THREE.IcosahedronGeometry(0.1, full ? 1 : 0); head.scale(0.88, 1.12, 0.98); head.translate(0, full ? 1.04 : 1.01, 0.005);
  add(head, 1, 0);
  // hair: a cap over the top and back of the head (part 3, coloured per spectator)
  const hair = new THREE.SphereGeometry(0.104, full ? 8 : 5, full ? 4 : 2, 0, Math.PI * 2, 0, Math.PI * 0.55); hair.scale(0.9, 1.05, 1.0); hair.rotateX(-0.35); hair.translate(0, full ? 1.055 : 1.025, -0.008);
  add(hair, 3, 0);
  const shoulders = new THREE.SphereGeometry(0.2, full ? 7 : 5, full ? 2 : 1, 0, Math.PI * 2, 0, Math.PI / 2); shoulders.scale(1.1, 0.35, 0.65); shoulders.translate(0, 0.86, 0);
  add(shoulders, 0, 0);
  for (const s of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.05, 0.045, 0.5, full ? 5 : 3, 1, !full); arm.translate(s * 0.23, 0.62, 0);
    add(arm, 0, s);
    const hand = full ? new THREE.IcosahedronGeometry(0.05, 0) : new THREE.OctahedronGeometry(0.05, 0); hand.translate(s * 0.23, 0.34, 0);
    add(hand, 1, s);
  }
  return mergeGeometries(parts)!;
}

/** Rows this close to the goal mouth (metres, horizontally) and this low get the detailed spectator. */
const NEAR_DIST = 34, NEAR_HEIGHT = 7.5;
/** The crowd is split into slices around the ground so the stands behind the camera are not drawn. */
const SECTORS = 8;

export class Crowd {
  /** all the spectators: a few instanced meshes (detailed near the pitch, light further back, one per slice of the ground) */
  mesh = new THREE.Group();
  uniforms = { uTime: { value: 0 }, uHome: { value: 0.15 }, uAway: { value: 0.15 }, uStand: { value: 0 }, uTense: { value: 0 } };
  private target = { home: 0.15, away: 0.15, stand: 0, tense: 0 };

  constructor(seats: Seat[]) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aPart; attribute float aArm; attribute float aPhase; attribute float aSide; attribute vec3 aSkin; attribute vec3 aHair;
          uniform float uTime, uHome, uAway, uStand, uTense;`)
        .replace('#include <color_vertex>', `
          vColor = mix(instanceColor.rgb, aSkin, step(0.5, aPart) * step(aPart, 1.5));
          if (aPart > 1.5 && aPart < 2.5) vColor = instanceColor.rgb * 0.25 + vec3(0.05);
          if (aPart > 2.5) vColor = aHair;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = vec3(position);
          float ex = mix(uAway, uHome, aSide);
          float ph = aPhase * 6.2831;
          float jump = max(0.0, sin(uTime * (7.0 + aPhase * 3.0) + ph)) * smoothstep(0.55, 1.0, ex) * 0.22;
          float sway = sin(uTime * 1.3 + ph) * 0.03 * (1.0 - uTense);
          float stand = max(uStand, smoothstep(0.4, 0.8, ex));
          if (abs(aPart - 2.0) > 0.1) transformed.y += stand * 0.28 + jump;
          transformed.x += sway * transformed.y;
          if (abs(aArm) > 0.5) {
            float raise = smoothstep(0.45, 0.95, ex) * (2.6 + 0.4 * sin(uTime * 8.0 + ph)) + uTense * 1.2 * step(0.5, fract(aPhase * 7.0));
            float sy = 0.86 + stand * 0.28 + jump; float c = cos(raise), s = sin(raise);
            float dy = transformed.y - sy; float dz = transformed.z;
            transformed.y = sy + dy * c - dz * s; transformed.z = dy * s + dz * c;
            transformed.x += aArm * sin(raise) * 0.06;
          }`);
    };
    // bucket the seats: detail level x slice of the ground (by angle around the pitch centre)
    let cx = 0, cz = 0;
    for (const st of seats) { cx += st.pos.x; cz += st.pos.z; }
    cx /= Math.max(1, seats.length); cz /= Math.max(1, seats.length);
    const buckets = new Map<string, Seat[]>();
    for (const st of seats) {
      const near = Math.hypot(st.pos.x, st.pos.z) < NEAR_DIST && st.pos.y < NEAR_HEIGHT;
      const a = Math.atan2(st.pos.z - cz, st.pos.x - cx);
      const sector = Math.floor(((a + Math.PI) / (Math.PI * 2)) * SECTORS) % SECTORS;
      const key = `${near ? 'full' : 'lite'}:${sector}`;
      const b = buckets.get(key);
      if (b) b.push(st); else buckets.set(key, [st]);
    }
    const geos = { full: spectatorGeometry('full'), lite: spectatorGeometry('lite') };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const [key, list] of buckets) {
      const geo = geos[key.split(':')[0] as 'full' | 'lite'].clone();
      const n = list.length;
      const phase = new Float32Array(n), side = new Float32Array(n), skin = new Float32Array(n * 3), hairC = new Float32Array(n * 3);
      const im = new THREE.InstancedMesh(geo, mat, n);
      list.forEach((st, i) => {
        q.setFromAxisAngle(up, st.yaw);
        const s = 0.92 + Math.random() * 0.16;
        sc.set(s, s, s);
        m.compose(st.pos, q, sc);
        im.setMatrixAt(i, m);
        im.setColorAt(i, st.color);
        phase[i] = Math.random();
        side[i] = st.home;
        const k = new THREE.Color(SKINS[Math.floor(Math.random() * SKINS.length)]).convertSRGBToLinear();
        skin[i * 3] = k.r; skin[i * 3 + 1] = k.g; skin[i * 3 + 2] = k.b;
        const hc = Math.random() < 0.12 ? k.clone().multiplyScalar(1.02) : new THREE.Color(HAIRS[Math.floor(Math.random() * HAIRS.length)]).convertSRGBToLinear();
        hairC[i * 3] = hc.r; hairC[i * 3 + 1] = hc.g; hairC[i * 3 + 2] = hc.b;
      });
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
      geo.setAttribute('aSide', new THREE.InstancedBufferAttribute(side, 1));
      geo.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 3));
      geo.setAttribute('aHair', new THREE.InstancedBufferAttribute(hairC, 3));
      im.instanceMatrix.needsUpdate = true;
      // cull whole slices that are off screen; pad the bounds for jumping fans and raised arms
      im.computeBoundingSphere();
      if (im.boundingSphere) im.boundingSphere.radius += 1.5;
      im.frustumCulled = true;
      im.receiveShadow = false;
      im.castShadow = false;
      this.mesh.add(im);
    }
    geos.full.dispose(); geos.lite.dispose();
  }

  /** excitement 0..1 per side; stand 0/1; tense 0/1 */
  react(home: number, away: number, stand = 0, tense = 0) { this.target = { home, away, stand, tense }; }

  update(dt: number, t: number) {
    const u = this.uniforms;
    u.uTime.value = t;
    u.uHome.value = damp(u.uHome.value, this.target.home, 4, dt);
    u.uAway.value = damp(u.uAway.value, this.target.away, 4, dt);
    u.uStand.value = damp(u.uStand.value, this.target.stand, 3, dt);
    u.uTense.value = damp(u.uTense.value, this.target.tense, 3, dt);
  }
}
