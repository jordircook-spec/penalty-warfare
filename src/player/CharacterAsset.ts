import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Appearance } from '../data/types';
import type { Joint } from './Humanoid';
import { fabricNormalMap, skinNormalMap } from './BodyMesh';
import { BRAIDS, DREADS, EXTRA_HAIR, EXTRA_PART, buildBun, buildLocks, capShader, hairClipShader, hairTextures, prepareHead, type ExtraHair, type HeadFrame } from './hairStyles';

/**
 * The detailed footballer: a rigged glTF character (tools/character builds it) that the game's own animation
 * rig drives. Each joint of the game's rig moves one bone of the model (Mixamo bone names); the model's
 * other bones (spine middle, collar bones, fingers, toes) follow their parents.
 *
 * Load once at start-up with load(url); every Humanoid then asks for an instance(). If the file is missing,
 * fails to load or takes too long, the game keeps its classic procedural players.
 */

/** the model bone each joint of the game's rig drives */
export const BONE_OF: Record<Joint, string> = {
  hips: 'Hips', spine: 'Spine', chest: 'Spine2', neck: 'Neck', head: 'Head',
  shoulderL: 'LeftArm', elbowL: 'LeftForeArm', wristL: 'LeftHand',
  shoulderR: 'RightArm', elbowR: 'RightForeArm', wristR: 'RightHand',
  thighL: 'LeftUpLeg', kneeL: 'LeftLeg', ankleL: 'LeftFoot',
  thighR: 'RightUpLeg', kneeR: 'RightLeg', ankleR: 'RightFoot',
};
export const JOINT_PARENT: Record<Joint, Joint | null> = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  shoulderL: 'chest', elbowL: 'shoulderL', wristL: 'elbowL', shoulderR: 'chest', elbowR: 'shoulderR', wristR: 'elbowR',
  thighL: 'hips', kneeL: 'thighL', ankleL: 'kneeL', thighR: 'hips', kneeR: 'thighR', ankleR: 'kneeR',
};
const JOINT_LIST = Object.keys(BONE_OF) as Joint[];

/**
 * Skin lighting: light wraps a little past the shadow line and comes out reddened, as it does through real skin.
 * A cheap stand-in for subsurface scattering: one extra term per light, added to three.js's own physical shading.
 */
const SKIN_DIFFUSE = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const SKIN_PARS = THREE.ShaderChunk.lights_physical_pars_fragment.replace(SKIN_DIFFUSE, `${SKIN_DIFFUSE}
	float pwNL = dot( geometryNormal, directLight.direction );
	reflectedLight.directDiffuse += ( saturate( ( pwNL + 0.45 ) / 1.45 ) - saturate( pwNL ) ) * directLight.color * BRDF_Lambert( material.diffuseColor ) * vec3( 1.0, 0.4, 0.28 );`);
/** this three.js version still has the shading line the skin lighting builds on (if not, skin simply keeps plain lighting) */
export const SKIN_LIGHTING_OK = SKIN_PARS !== THREE.ShaderChunk.lights_physical_pars_fragment;
/** turns the skin lighting on for a material (a cloned material needs it again: three.js doesn't copy shader hooks) */
export function skinLighting(m: THREE.Material) {
  m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', SKIN_PARS); };
  m.customProgramCacheKey = () => 'pw-skin';
}
/**
 * Beard shadow: under a full beard the stubble layer is drawn denser (density.value multiplies its coverage), so the
 * gaps between the beard's hairs show shaded skin instead of bare skin and the beard reads as full, not speckled.
 */
export function stubbleDensity(m: THREE.Material) {
  const density = (m.userData.density ??= { value: 1 }) as { value: number };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.pwDensity = density;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float pwDensity;\nvoid main() {')
      .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n\tdiffuseColor.a = min( diffuseColor.a * pwDensity, 1.0 );');
  };
  m.customProgramCacheKey = () => 'pw-stubble';
}
/** a glTF material as three.js's physical material: the same colours, maps and settings, plus the extras given */
export function physical(m: THREE.MeshStandardMaterial, extra: THREE.MeshPhysicalMaterialParameters) {
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.defines = { STANDARD: '', PHYSICAL: '' };
  p.setValues(extra);
  return p;
}
/** a repeat of a generated detail texture; every player shares it, so removing a player must not free it */
const tiled = (t: THREE.Texture, rx: number, ry: number) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; c.userData.shared = true; return c; };
/**
 * Surface detail the model file doesn't carry, by material name: pores and soft lighting on the skin, a soft sheen
 * on the hair, a woven feel on the kit, glossy boots and wet eyes.
 */
function surfaceLooks(): Record<string, THREE.MeshPhysicalMaterialParameters> {
  const pores = tiled(skinNormalMap(), 14, 14), weave = tiled(fabricNormalMap(), 12, 9);
  const skin = { roughness: 0.6, sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ff9a7a'), clearcoat: 0.06, clearcoatRoughness: 0.42, normalMap: pores, normalScale: new THREE.Vector2(0.16, 0.16) };
  const cloth = { sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#cfd6e0'), normalMap: weave, normalScale: new THREE.Vector2(0.3, 0.3) };
  return {
    Skin: skin, SkinLegs: skin,
    // (no anisotropic strand highlight: its tangent frame comes from texture derivatives, which tiny curl cards
    // make degenerate, and that lights single pixels up as white sparks)
    Hair: { roughness: 0.55, sheen: 0.25, sheenRoughness: 0.45 },
    Shirt: cloth, Sleeve: cloth, Shorts: cloth, Socks: cloth, Leggings: cloth,
    Boot: { clearcoat: 0.45, clearcoatRoughness: 0.3 },
    Eye: { clearcoat: 1, clearcoatRoughness: 0.04 },
  };
}

/** how far each finger bone curls towards the palm (radians, knuckle first): a relaxed footballer's hand */
export const FINGER_CURL: Record<string, [number, number, number]> = {
  Index: [0.22, 0.42, 0.28], Middle: [0.28, 0.5, 0.3], Ring: [0.34, 0.55, 0.32], Pinky: [0.4, 0.6, 0.34], Thumb: [0.1, 0.18, 0.2],
};
/** how far the thumb swings in towards the index finger (radians) */
const THUMB_IN = 0.3;
/**
 * The model's fingers are straight in its rest pose, which reads as a flat, stiff hand. Curl them a little, as a
 * footballer's hands are when standing and running. The game animates the wrists, so the fingers keep this pose in
 * every clip. The bend direction comes from the model's own hand (the palm faces the thigh when the arm hangs).
 */
export function relaxHands(scene: THREE.Object3D) {
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  for (const side of ['Left', 'Right'] as const) {
    const get = (n: string) => scene.getObjectByName('mixamorig' + side + 'Hand' + n) as THREE.Bone | undefined;
    const hand = get(''), i1 = get('Index1'), p1 = get('Pinky1'), m1 = get('Middle1');
    if (!hand || !i1 || !p1 || !m1) continue;
    const h = at(hand), body = at(scene.getObjectByName('mixamorigHips') ?? scene);
    const palm = new THREE.Vector3().crossVectors(at(i1).sub(at(p1)), at(m1).sub(h)).normalize();
    // the palm faces the body's middle
    const inward = new THREE.Vector3(body.x - h.x, 0, body.z - h.z);
    if (palm.dot(inward) < 0) palm.negate();
    // the thumb first swings in a little towards the index finger (the model's rest pose holds it wide)
    const t1 = get('Thumb1'), t2 = get('Thumb2'), i2 = get('Index2');
    const toward = t1 && t2 && i2 ? new THREE.Vector3().crossVectors(at(t2).sub(at(t1)), at(i2).sub(at(i1))) : null;
    if (t1?.parent && toward && toward.lengthSq() > 1e-12) {
      toward.normalize();
      const world = t1.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(toward, THUMB_IN));
      t1.quaternion.copy(t1.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
      t1.updateMatrixWorld(true);
    }
    for (const [finger, angles] of Object.entries(FINGER_CURL)) {
      const b1 = get(finger + '1'), b2 = get(finger + '2');
      if (!b1 || !b2) continue;
      const axis = new THREE.Vector3().crossVectors(at(b2).sub(at(b1)), palm);
      if (axis.lengthSq() < 1e-12) continue;
      axis.normalize();
      angles.forEach((a, k) => {
        const b = get(finger + (k + 1));
        if (!b || !b.parent) return;
        const world = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, a));
        b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
        b.updateMatrixWorld(true);
      });
    }
  }
}

/**
 * The shirt's texture wraps round the body with its seam at the front centre (u = 0 = 1). A thin strip down the back
 * of the neck is mapped to that front-centre column too: harmless while it was plain shirt colour, but the collar
 * trims (a V, a placket) are drawn there. Point the strip at the back centre (u = 0.5) instead. Returns how many
 * texture coordinates were moved.
 */
export function fixShirtNeck(scene: THREE.Object3D) {
  let moved = 0;
  scene.updateMatrixWorld(true);
  for (const name of ['Top', 'TopShort', 'Top_LOD1', 'TopShort_LOD1']) scene.getObjectByName(name)?.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || (m.material as THREE.Material).name !== 'Shirt') return;
    const pos = m.geometry.attributes.position, uv = m.geometry.attributes.uv as THREE.BufferAttribute | undefined;
    if (!uv) return;
    const P: THREE.Vector3[] = [];
    let top = -Infinity, cx = 0, cz = 0;
    for (let i = 0; i < pos.count; i++) { const v = m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld); P.push(v); top = Math.max(top, v.y); }
    // the neck's middle: halfway between the front and back of the shirt's top 12 cm (the front neckline dips lower)
    let z0 = Infinity, z1 = -Infinity, k = 0;
    for (const v of P) if (v.y > top - 0.12) { z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); cx += v.x; k++; }
    cx /= k; cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++) {
      const v = P[i], u = uv.getX(i);
      // (and below the collar band, which the shirt's own neckline already shows)
      if (v.y > top - 0.12 && v.z < cz - 0.01 && Math.abs(v.x - cx) < 0.02 && (u < 0.05 || u > 0.95)) { uv.setXY(i, 0.5, Math.max(uv.getY(i), 0.035)); moved++; }
    }
    if (moved) uv.needsUpdate = true;
  });
  return moved;
}

// ───────────────────────────── hand gestures (Stage B2) ─────────────────────────────
export type Gesture = 'relaxed' | 'fist' | 'point' | 'open' | 'cup';
type HandShape = { curl: Record<string, [number, number, number]>; spread: Record<string, number> };
const NO_SPREAD = { Index: 0, Middle: 0, Ring: 0, Pinky: 0, Thumb: 0 };
const FIST: Record<string, [number, number, number]> = { Index: [1.45, 1.6, 1.1], Middle: [1.5, 1.65, 1.1], Ring: [1.5, 1.65, 1.1], Pinky: [1.45, 1.55, 1.0], Thumb: [0.45, 0.55, 0.5] };
/** finger curls (knuckle first, radians towards the palm) and spread (radians across the palm; for the thumb, how far it
 *  swings in over the palm, so a fist closes over it) of each hand shape */
export const HAND_SHAPES: Record<Gesture, HandShape> = {
  relaxed: { curl: FINGER_CURL, spread: NO_SPREAD },
  fist: { curl: FIST, spread: { ...NO_SPREAD, Thumb: 0.85 } },
  point: { curl: { ...FIST, Index: [0.02, 0.04, 0.02], Thumb: [0.4, 0.5, 0.45] }, spread: { ...NO_SPREAD, Thumb: 0.75 } },
  open: { curl: { Index: [0.05, 0.06, 0.04], Middle: [0.05, 0.06, 0.04], Ring: [0.06, 0.07, 0.05], Pinky: [0.07, 0.08, 0.05], Thumb: [0, 0.05, 0.05] }, spread: { Index: -0.14, Middle: -0.03, Ring: 0.07, Pinky: 0.17, Thumb: -0.1 } },
  cup: { curl: { Index: [0.6, 0.6, 0.4], Middle: [0.65, 0.65, 0.4], Ring: [0.7, 0.65, 0.4], Pinky: [0.75, 0.7, 0.4], Thumb: [0.25, 0.3, 0.3] }, spread: { Index: -0.06, Middle: 0, Ring: 0.04, Pinky: 0.08, Thumb: 0.3 } },
};
/** the hand shapes that go with an animation clip: [left, right] */
const GESTURES: Record<string, [Gesture, Gesture]> = {
  fistPump: ['fist', 'fist'], gkCelebrate: ['fist', 'fist'], heroPose: ['relaxed', 'fist'], pointSky: ['point', 'point'], shush: ['relaxed', 'point'],
  kneeSlide: ['open', 'open'], aeroplane: ['open', 'open'], clap: ['open', 'open'], calmDown: ['open', 'open'], salute: ['relaxed', 'open'],
  heartHands: ['cup', 'cup'], handsOnHead: ['open', 'open'], gkFrustrated: ['open', 'open'],
  gkHoldStand: ['cup', 'cup'], gkLyingHold: ['cup', 'cup'],
  gkReady: ['open', 'open'], gkSet: ['open', 'open'], gkShuffle: ['open', 'open'], gkIntimidate: ['open', 'open'],
  gkDive: ['open', 'open'], gkDiveLow: ['open', 'open'], gkJump: ['open', 'open'], gkBlock: ['open', 'open'], gkLand: ['open', 'open'],
  gkPointLeft: ['point', 'open'], gkPointRight: ['open', 'point'],
};
export const gestureOf = (clip: string): [Gesture, Gesture] => GESTURES[clip] ?? ['relaxed', 'relaxed'];
/** one finger bone: its relaxed local rotation, and the curl and spread axes in its parent's frame */
interface HandBone { name: string; finger: string; k: number; q0: THREE.Quaternion; axis: THREE.Vector3; spreadAxis: THREE.Vector3 | null; }
/**
 * Measures the finger bones of the relaxed template (after relaxHands), so each player's hands can take any shape:
 * a bone's curl axis stays the same in its parent's frame, whatever the arm is doing.
 */
export function handRig(scene: THREE.Object3D): Record<'Left' | 'Right', HandBone[]> {
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const out = { Left: [] as HandBone[], Right: [] as HandBone[] };
  for (const side of ['Left', 'Right'] as const) {
    const get = (n: string) => scene.getObjectByName('mixamorig' + side + 'Hand' + n) as THREE.Bone | undefined;
    const hand = get(''), i1 = get('Index1'), p1 = get('Pinky1'), m1 = get('Middle1');
    if (!hand || !i1 || !p1 || !m1) continue;
    const h = at(hand), body = at(scene.getObjectByName('mixamorigHips') ?? scene);
    const palm = new THREE.Vector3().crossVectors(at(i1).sub(at(p1)), at(m1).sub(h)).normalize();
    if (palm.dot(new THREE.Vector3(body.x - h.x, 0, body.z - h.z)) < 0) palm.negate();
    // the thumb swings in about the axis relaxHands used (towards the index finger)
    const t1 = get('Thumb1'), t2 = get('Thumb2'), i2 = get('Index2');
    const thumbIn = t1 && t2 && i2 ? new THREE.Vector3().crossVectors(at(t2).sub(at(t1)), at(i2).sub(at(i1))).normalize() : null;
    for (const finger of Object.keys(FINGER_CURL)) {
      const b1 = get(finger + '1'), b2 = get(finger + '2');
      if (!b1 || !b2) continue;
      const axis = new THREE.Vector3().crossVectors(at(b2).sub(at(b1)), palm);
      if (axis.lengthSq() < 1e-12) continue;
      axis.normalize();
      for (let k = 0; k < 3; k++) {
        const b = get(finger + (k + 1));
        if (!b?.parent) continue;
        const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        out[side].push({ name: b.name, finger, k, q0: b.quaternion.clone(), axis: axis.clone().applyQuaternion(pq),
          // spreading turns the whole finger about the palm's normal (the side matters: mirror it on the left)
          spreadAxis: k !== 0 ? null : finger === 'Thumb' ? (thumbIn ? thumbIn.clone().applyQuaternion(pq) : null) : palm.clone().multiplyScalar(side === 'Left' ? -1 : 1).applyQuaternion(pq) });
      }
    }
  }
  return out;
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
/** Moves one player's hands towards the shapes [left, right] (k = 0..1 of the way), returns whether anything moved. */
export function poseHands(inst: CharacterInstance, want: [Gesture, Gesture], k: number) {
  let moved = false;
  (['Left', 'Right'] as const).forEach((side, s) => {
    const shape = HAND_SHAPES[want[s]];
    for (const hb of inst.hands[side]) {
      const st = inst.handState[hb.name] ?? (inst.handState[hb.name] = { curl: FINGER_CURL[hb.finger][hb.k], spread: 0 });
      const tc = shape.curl[hb.finger][hb.k], ts = hb.k === 0 ? shape.spread[hb.finger] ?? 0 : 0;
      if (Math.abs(tc - st.curl) < 0.002 && Math.abs(ts - st.spread) < 0.002) continue;
      st.curl += (tc - st.curl) * k; st.spread += (ts - st.spread) * k;
      const bone = inst.boneByName.get(hb.name);
      if (!bone) continue;
      qa.setFromAxisAngle(hb.axis, st.curl - FINGER_CURL[hb.finger][hb.k]);
      bone.quaternion.copy(qa).multiply(hb.q0);
      if (hb.spreadAxis && st.spread) bone.quaternion.premultiply(qb.setFromAxisAngle(hb.spreadAxis, st.spread));
      moved = true;
    }
  });
  return moved;
}

/** materials each player gets a copy of (skin tone, hair colour, kit, boots, gloves); the rest are shared */
export const OWN = ['Skin', 'Hair', 'HairCap', 'Beard', 'Stubble', 'Shirt', 'Sleeve', 'Shorts', 'Socks', 'Boot', 'Glove'] as const;
type OwnMat = typeof OWN[number];
/** closed surfaces: their back faces are never seen */
const CLOSED = new Set(['Skin', 'SkinLegs', 'Eye', 'Teeth', 'Tongue', 'Boot', 'Sole', 'Stud', 'Leggings', 'Socks', 'Glove']);
/** meshes that cast shadows (hair cards, lashes and stubble are too fine to matter) */
const SHADOW = new Set(['Body', 'Top', 'TopShort', 'Shorts', 'Leggings', 'SocksLow', 'SocksHigh', 'Boots', 'Hair', 'HairShort', 'HairTop', 'HairCurly', 'HairLong', 'HairCap', 'Gloves', 'Beard']);
/** linear value of plain skin in the skin texture (tools/character/skin.py SKIN_BASE) */
const SKIN_TEX = 0.75;
/** the face shapes squad players are given (pairs are opposite directions of one trait) */
export const FACE_MORPHS: (string | [string, string])[] = [['jawWide', 'jawNarrow'], 'chinLong', ['cheeksFull', 'cheekbones'], 'noseBig', 'noseWide', 'noseHook', 'lipsFull', 'browHeavy', 'eyesBig', 'earsOut'];

/** facial expression shapes of the model (the face, beard, stubble and brows all carry them) */
export const EXPRESSIONS = ['smile', 'mouthOpen', 'browsDown'] as const;
type Mood = readonly [smile: number, mouthOpen: number, browsDown: number];
const FOCUS: Mood = [0, 0.2, 0.45], NEUTRAL: Mood = [0, 0, 0];
const MOODS: Record<string, Mood> = {
  heroPose: [0.12, 0, 0.32], salute: [0.25, 0, 0.15], heartHands: [0.85, 0.15, 0], pointSky: [0.6, 0.45, 0], takeBow: [0.55, 0, 0], calmDown: [0.35, 0.1, 0.35],
  // celebrations
  fistPump: [0.45, 0.7, 0.35], kneeSlide: [0.8, 0.5, 0], aeroplane: [0.85, 0.4, 0], clap: [0.7, 0.15, 0], shush: [0.3, 0, 0.25],
  gkCelebrate: [0.5, 0.65, 0.3], gkHoldStand: [0.35, 0, 0], gkLyingHold: [0.3, 0.1, 0],
  // disappointment
  crouchDespair: [0, 0.1, 0.8], handsOnHead: [0, 0.35, 0.7], gkFrustrated: [0, 0.25, 0.75], sadWalk: [0, 0, 0.6],
  // effort and concentration
  gkDive: [0, 0.35, 0.6], gkDiveLow: [0, 0.35, 0.6], gkJump: [0, 0.35, 0.6], gkBlock: [0, 0.3, 0.6], gkIntimidate: [0.2, 0.3, 0.5],
  gkReady: [0, 0, 0.3], gkSet: [0, 0, 0.3], gkShuffle: [0, 0, 0.3], gkPointLeft: [0, 0.1, 0.3], gkPointRight: [0, 0.1, 0.3], run: [0, 0.1, 0.25],
};
/** The face that goes with an animation clip: joy when celebrating, a frown in despair, effort in a dive or a kick. */
export function moodOf(clip: string): Mood {
  return MOODS[clip] ?? (clip.startsWith('kick_') ? FOCUS : NEUTRAL);
}

/** the modelled haircuts (each a mesh with a near and a far level), plus the clipped cap alone and bald */
export const HAIR_MESHES = ['Hair', 'HairShort', 'HairTop', 'HairCurly', 'HairLong'] as const;
export type HairModel = (typeof HAIR_MESHES)[number] | 'cap' | 'none';
export function hairModel(style: Appearance['hair']): HairModel {
  switch (style) {
    case 'quiff': case 'bun': return 'Hair';
    case 'fade': return 'HairShort';
    case 'cornrows': case 'dreads': case 'braids': return 'cap';
    case 'long': return 'HairLong';
    case 'mohawk': return 'HairTop';
    case 'afro': case 'curly': return 'HairCurly';
    case 'buzz': return 'cap';
    case 'bald': return 'none';
    default: return 'HairShort';
  }
}

/** A stable pseudo-random generator from any string (the same player always gets the same face). */
export function seededRandom(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => {
    h += 0x6d2b79f5; let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Per-player variation picked from the appearance: face shape, head size, facial hair, legwear. */
export interface Variation { morphs: Record<string, number>; head: number; leggings: boolean; stubble: number; beard: boolean; }
/** The player creator's sliders: [sculpt key, label, low end, high end]; paired sliders run −1..1. */
export const SCULPT: [key: string, label: string, low: string, high: string][] = [
  ['jawWide', 'Jaw', 'Narrow', 'Wide'], ['chinLong', 'Chin', 'Short', 'Long'], ['cheeksFull', 'Cheeks', 'Sharp', 'Full'],
  ['noseBig', 'Nose size', 'Small', 'Big'], ['noseWide', 'Nose width', 'Narrow', 'Wide'], ['noseHook', 'Nose bridge', 'Straight', 'Curved'],
  ['lipsFull', 'Lips', 'Thin', 'Full'], ['browHeavy', 'Brow', 'Smooth', 'Heavy'], ['eyesBig', 'Eyes', 'Narrow', 'Wide'], ['earsOut', 'Ears', 'Flat', 'Out'],
];
export const PAIRED: Record<string, string> = { jawWide: 'jawNarrow', cheeksFull: 'cheekbones' };
/** Face shapes from creator sliders: paired keys drive their opposite shape when negative. */
export function sculptMorphs(sculpt: Record<string, number>) {
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(sculpt)) {
    const v = Math.max(-1, Math.min(1, Number(raw) || 0));
    if (v > 0) out[k] = v;
    else if (v < 0 && PAIRED[k]) out[PAIRED[k]] = -v;
  }
  return out;
}
/** Slider values that reproduce a set of face shapes (to start the sliders from a preset face). */
export function morphsToSculpt(morphs: Record<string, number>) {
  const out: Record<string, number> = {};
  for (const [k] of SCULPT) out[k] = morphs[k] ?? (PAIRED[k] ? -(morphs[PAIRED[k]] ?? 0) : 0);
  return out;
}
export function variationOf(a: Appearance, keeper: boolean): Variation {
  const rnd = seededRandom(JSON.stringify([a.skin, a.hair, a.hairColor, a.beard, a.boots, a.height, a.build, a.face ?? -1]));
  const morphs: Record<string, number> = {};
  const hero = a.face === 0;
  for (const m of FACE_MORPHS) {
    const r = rnd(), v = rnd();
    if (hero) continue;
    const name = typeof m === 'string' ? m : m[r < 0.5 ? 0 : 1];
    const amt = Math.max(0, v * 1.35 - 0.45);         // about a third of traits stay neutral
    if (amt > 0) morphs[name] = Math.min(0.85, amt);
  }
  const head = hero || a.sculpt ? 1 : 0.975 + rnd() * 0.05;
  const legRoll = rnd() < (keeper ? 0.55 : 0.35);
  const leggings = a.legs ? a.legs === 'leggings' : hero || legRoll;
  const facial = a.facial ?? (a.beard ? 'beard' : undefined);
  const stubRoll = rnd() < 0.3 ? 0 : 0.25 + rnd() * 0.45;
  const stubble = facial === 'beard' ? 1 : facial === 'stubble' ? 0.6 : facial === 'none' ? 0 : stubRoll;
  return { morphs: a.sculpt ? sculptMorphs(a.sculpt) : morphs, head, leggings, stubble, beard: facial === 'beard' };
}

export interface CharacterInstance {
  /** holds the skinned meshes; add it anywhere under the character (the bones place every vertex) */
  root: THREE.Group;
  bones: Record<Joint, THREE.Bone>;
  skeleton: THREE.Skeleton;
  /** 'Hair' -> the near mesh (and the far one, if it has one); multi-material meshes are groups */
  parts: Map<string, THREE.Object3D[]>;
  /** near and far level-of-detail sets */
  levels: [THREE.Object3D[], THREE.Object3D[]];
  /** this player's own copies of the recoloured materials (a model may leave some out) */
  mats: Partial<Record<OwnMat, THREE.MeshStandardMaterial>>;
  lod: 0 | 1;
  /** the character's height in metres, for the screen-size level-of-detail choice */
  height: number;
  /** forced level (tests, close-ups); null = by screen size */
  forceLod: 0 | 1 | null;
  /** the finger bones (hand gestures), found by name, and where each one is now */
  hands: Record<'Left' | 'Right', HandBone[]>;
  boneByName: Map<string, THREE.Bone>;
  handState: Record<string, { curl: number; spread: number }>;
  /** this player's materials for the hairstyles the game generates (dreads, braids, the bun's knot) */
  genMats: Partial<Record<ExtraHair, THREE.MeshStandardMaterial>>;
}

class Asset {
  state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
  error = '';
  loadMs = 0;
  /** use the detailed model when it is ready (false: classic players, set from the settings) */
  enabled = true;
  /** rest offsets of the game's rig, measured on the model (local to each joint's parent) */
  rest = {} as Record<Joint, THREE.Vector3>;
  /** height of the model standing in its rest pose */
  height = 1.83;
  private offset = {} as Record<Joint, THREE.Quaternion>;
  private template: THREE.Group | null = null;
  private hands: Record<'Left' | 'Right', HandBone[]> = { Left: [], Right: [] };
  /** the head as the generated hairstyles see it, and their shared geometry [near, far] */
  head: HeadFrame | null = null;
  /** texture coordinates moved off the shirt's front seam at the back of the neck (fixShirtNeck) */
  shirtFix = 0;
  private genGeo: Partial<Record<ExtraHair, [THREE.BufferGeometry, THREE.BufferGeometry]>> = {};
  private genTex: ReturnType<typeof hairTextures> | null = null;
  private live: WeakRef<CharacterInstance>[] = [];
  private pending: Promise<boolean> | null = null;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  /** the surface extras each material was given (surfaceLooks) */
  private looks: Record<string, THREE.MeshPhysicalMaterialParameters> = {};
  /** whether the players are drawn with those extras (Low quality leaves them off) */
  surfaces = true;

  get active() { return this.enabled && this.state === 'ready'; }

  /** Load and prepare the model. Resolves false (classic players) on any failure or after timeoutMs. */
  load(url: string, timeoutMs = 20000): Promise<boolean> {
    if (this.pending) return this.pending;
    this.state = 'loading';
    const t0 = performance.now();
    this.pending = (async () => {
      try {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('three/examples/jsm/libs/meshopt_decoder.module.js'),
        ]);
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        let timer = 0;
        const gltf = await Promise.race([
          // the one-file game carries the model as a data URL: read it directly (some viewers block fetching it)
          url.startsWith('data:') ? loader.parseAsync(dataUrlBytes(url), '') : loader.loadAsync(url),
          new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error(`took longer than ${timeoutMs / 1000} s`)), timeoutMs); }),
        ]).finally(() => clearTimeout(timer));
        this.prepare(gltf.scene);
        this.state = 'ready';
      } catch (e) {
        this.state = 'failed';
        this.error = String((e as Error)?.message ?? e);
        console.warn('Detailed player model unavailable, using classic players:', e);
      }
      this.loadMs = Math.round(performance.now() - t0);
      return this.state === 'ready';
    })();
    return this.pending;
  }

  /** Materials, shadows and the rest pose of the loaded scene (done once). */
  private prepare(scene: THREE.Group) {
    scene.updateMatrixWorld(true);
    const bone = (n: string) => {
      const b = scene.getObjectByName('mixamorig' + n) as THREE.Bone | undefined;
      if (!b) throw new Error(`the model has no bone ${n}`);
      return b;
    };
    for (const j of JOINT_LIST) bone(BONE_OF[j]);
    // shared resources are never disposed with a player
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isMesh) return;
      m.geometry.userData.shared = true;
      for (const mat of [m.material].flat() as THREE.MeshStandardMaterial[]) {
        mat.userData.shared = true;
        for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.userData.shared = true;
        if (CLOSED.has(mat.name)) mat.side = THREE.FrontSide;
        // hair and beard cards: with the renderer's multisampling, alpha-to-coverage gives soft strand edges
        // instead of the hard, flickering cut-out of a plain alpha test
        if (mat.alphaTest > 0) mat.alphaToCoverage = true;
        for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) t.anisotropy = 4;
      }
    });
    const looks = this.looks = surfaceLooks(), upgraded = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!m.isMesh || Array.isArray(mat) || !looks[mat.name]) return;
      let up = upgraded.get(mat);
      if (!up) {
        up = physical(mat, looks[mat.name]);
        if (mat.name === 'Skin' || mat.name === 'SkinLegs') skinLighting(up);
        upgraded.set(mat, up);
      }
      m.material = up;
    });
    // --- rest pose: the game's rig stands with straight arms hanging at its sides and straight legs; turn the
    // model's arms and legs to match (its spine, neck and head keep their shape), then measure it.
    const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    const align = (name: string, child: string, dir: THREE.Vector3) => {
      const b = bone(name);
      b.getWorldPosition(v1); bone(child).getWorldPosition(v2);
      const cur = v2.sub(v1).normalize();
      const turn = q1.setFromUnitVectors(cur, dir);
      const world = b.getWorldQuaternion(q2).premultiply(turn);
      b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
      b.updateMatrixWorld(true);
    };
    const keepWorld = (name: string, world: THREE.Quaternion) => {
      const b = bone(name);
      b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
      b.updateMatrixWorld(true);
    };
    const ankleY0 = (bone('LeftFoot').getWorldPosition(v1).y + bone('RightFoot').getWorldPosition(v2).y) / 2;
    const footQ = { Left: bone('LeftFoot').getWorldQuaternion(new THREE.Quaternion()), Right: bone('RightFoot').getWorldQuaternion(new THREE.Quaternion()) };
    const down = new THREE.Vector3(0, -1, 0);
    const abd = THREE.MathUtils.degToRad(4);         // arms clear the hips
    for (const [side, s] of [['Left', 1], ['Right', -1]] as const) {
      const arm = new THREE.Vector3(s * Math.sin(abd), -Math.cos(abd), 0);
      align(side + 'UpLeg', side + 'Leg', down);
      align(side + 'Leg', side + 'Foot', down);
      keepWorld(side + 'Foot', footQ[side]);
      align(side + 'Arm', side + 'ForeArm', arm);
      align(side + 'ForeArm', side + 'Hand', arm);
      if (scene.getObjectByName('mixamorig' + side + 'HandMiddle1')) align(side + 'Hand', side + 'HandMiddle1', arm);
    }
    scene.updateMatrixWorld(true);
    relaxHands(scene);
    this.hands = handRig(scene);
    this.shirtFix = fixShirtNeck(scene);
    // the feet stay on the ground: straight legs are a little shorter than the model's apart stance
    const ankleY1 = (bone('LeftFoot').getWorldPosition(v1).y + bone('RightFoot').getWorldPosition(v2).y) / 2;
    const lift = new THREE.Vector3(0, ankleY0 - ankleY1, 0);
    const P = {} as Record<Joint, THREE.Vector3>;
    for (const j of JOINT_LIST) {
      const b = bone(BONE_OF[j]);
      P[j] = b.getWorldPosition(new THREE.Vector3()).add(lift);
      this.offset[j] = b.getWorldQuaternion(new THREE.Quaternion());
    }
    for (const j of JOINT_LIST) {
      const p = JOINT_PARENT[j];
      this.rest[j] = p ? P[j].clone().sub(P[p]) : P[j].clone();
    }
    const box = new THREE.Box3().setFromObject(scene.getObjectByName('Body') ?? scene);
    this.height = box.max.y - box.min.y;
    // the hairstyles the game generates from the scalp (a model without a cap just doesn't offer them)
    try {
      this.head = prepareHead(scene, HAIR_MESHES);
      if (this.head) this.genGeo = {
        dreads: buildLocks(this.head, DREADS),
        braids: buildLocks(this.head, BRAIDS),
        bun: [buildBun(this.head, false), buildBun(this.head, true)],
      };
    } catch (e) { console.warn('generated hairstyles unavailable', e); this.head = null; this.genGeo = {}; }
    this.template = scene;
  }

  /** A new copy of the model for one player: shares geometry and textures, owns its materials and bones. */
  instance(): CharacterInstance | null {
    if (!this.active || !this.template) return null;
    const root = cloneSkinned(this.template) as THREE.Group;
    root.name = 'footballer';
    const byName = new Map<string, THREE.Bone>();
    const meshes: THREE.SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) byName.set(o.name, o as THREE.Bone);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
    });
    const bones = {} as Record<Joint, THREE.Bone>;
    for (const j of JOINT_LIST) bones[j] = byName.get('mixamorig' + BONE_OF[j])!;
    // one skeleton for every mesh of this player: the bone matrices are worked out and uploaded once a frame
    const skeleton = meshes[0].skeleton;
    const mats: CharacterInstance['mats'] = {};
    const mine = (m: THREE.MeshStandardMaterial) => {
      const name = (m.name === 'SkinLegs' ? 'Skin' : m.name) as OwnMat;
      if (!(OWN as readonly string[]).includes(name)) return m;
      // the model's own textures are kept for the training kit (setKit replaces them with team kits)
      if (!mats[name]) {
        const c = m.clone(); c.name = name; c.userData = { orig: { map: m.map, color: m.color.getHex() } };
        if (name === 'Skin') skinLighting(c);
        if (name === 'Stubble') stubbleDensity(c);
        if (name === 'HairCap') capShader(c);
        if (name === 'Hair') hairClipShader(c);
        mats[name] = c;
      }
      return mats[name];
    };
    for (const m of meshes) {
      if (m.skeleton !== skeleton) m.bind(skeleton, m.bindMatrix);
      m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      // the skin of the legs is its own mesh, hidden while leggings cover it
      if (mat.name === 'SkinLegs') m.userData.skinLegs = true;
      m.material = mine(mat);
    }
    // parts and levels of detail: the armature's child nodes named 'Body', 'Body_LOD1', ...
    const holder = bones.hips.parent!;
    const parts = new Map<string, THREE.Object3D[]>();
    const near: THREE.Object3D[] = [], far: THREE.Object3D[] = [];
    const lodNames = new Set(holder.children.map((c) => c.name));
    for (const node of [...holder.children]) {
      if ((node as THREE.Bone).isBone) continue;
      const isFar = node.name.endsWith('_LOD1');
      const base = node.name.replace(/_LOD1$/, '');
      if (!parts.has(base)) parts.set(base, []);
      parts.get(base)!.push(node);
      if (isFar) far.push(node);
      else { near.push(node); if (!lodNames.has(base + '_LOD1') && !['Brows', 'Eyelashes', 'Stubble'].includes(base)) far.push(node); }
      node.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = SHADOW.has(base);
        m.receiveShadow = true;
      });
    }
    // the game's rig drives the mapped bones: they are re-parented to its joints by the Humanoid
    for (const j of JOINT_LIST) { bones[j].position.set(0, 0, 0); bones[j].quaternion.copy(this.offset[j]); bones[j].scale.set(1, 1, 1); }
    // generated hairstyles: shared geometry on the head bone, a material of this player's own (the hair colour)
    const genMats: CharacterInstance['genMats'] = {};
    if (this.head) {
      const tex = this.genTex ??= hairTextures();
      const look: Record<ExtraHair, [THREE.Texture, number, number]> = { dreads: [tex.felt, 0.8, 1.1], braids: [tex.braid, 0.6, 1.2], bun: [tex.strands, 0.55, 0.8] };
      for (const k of EXTRA_HAIR) {
        const geo = this.genGeo[k];
        if (!geo) continue;
        const [map, rough, ns] = look[k];
        const mat = genMats[k] = new THREE.MeshStandardMaterial({ name: 'HairGen', color: '#2b1d14', roughness: rough, normalMap: map, normalScale: new THREE.Vector2(ns, ns) });
        const meshes = geo.map((g, i) => {
          const m = new THREE.Mesh(g, mat);
          m.name = EXTRA_PART[k] + (i ? '_LOD1' : '');
          m.castShadow = i === 0; m.receiveShadow = true; m.frustumCulled = false;
          m.userData.variantOn = false; m.visible = false;
          bones.head.add(m);
          (i ? far : near).push(m);
          return m;
        });
        parts.set(EXTRA_PART[k], meshes);
      }
    }
    const inst: CharacterInstance = { root, bones, skeleton, parts, levels: [near, far], mats, lod: 0, height: this.height, forceLod: null, hands: this.hands, boneByName: byName, handState: {}, genMats };
    this.setLevel(inst, 1);
    this.live.push(new WeakRef(inst));
    return inst;
  }

  /**
   * The costlier surface extras (sheen, clear coat, strand highlights, pore and weave detail) on or off. Each adds work
   * for every pixel of a player, so Low quality draws the players without them. Colours and textures stay.
   */
  setSurfaces(on: boolean) {
    if (on === this.surfaces) return;
    this.surfaces = on;
    const apply = (mat: THREE.Material | undefined) => {
      const m = mat as THREE.MeshPhysicalMaterial | undefined, look = m && this.looks[m.name];
      if (!m?.isMeshPhysicalMaterial || !look) return;
      m.sheen = on ? look.sheen ?? 0 : 0;
      m.clearcoat = on ? look.clearcoat ?? 0 : 0;
      m.anisotropy = on ? look.anisotropy ?? 0 : 0;
      m.normalMap = on ? (look.normalMap as THREE.Texture | undefined) ?? null : null;
      m.needsUpdate = true;
    };
    this.template?.traverse((o) => { if ((o as THREE.Mesh).isMesh) [(o as THREE.Mesh).material].flat().forEach(apply); });
    for (const ref of this.live) { const inst = ref.deref(); if (inst) Object.values(inst.mats).forEach(apply); }
  }

  /** Show one level of detail. Variant meshes (hair styles, shirts, socks) keep their own visibility flags. */
  setLevel(inst: CharacterInstance, lod: 0 | 1) {
    inst.lod = lod;
    const show = new Set(inst.levels[lod]);
    for (const list of inst.levels) for (const o of list) o.userData.lodOn = show.has(o);
    for (const [, nodes] of inst.parts) for (const o of nodes) o.visible = !!o.userData.lodOn && o.userData.variantOn !== false;
  }

  /**
   * Once a frame: near detail for players that fill a fair part of the screen, the light version for the rest.
   * Uses the camera's field of view, so a zoomed replay camera also gets the detailed model.
   */
  updateLods(camera: THREE.PerspectiveCamera, tier: string) {
    const k = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.setSurfaces(tier !== 'low');
    const near = tier === 'low' ? 0.55 : 0.28;      // share of the screen height
    const p = this.tmp, sc = this.tmp2;
    let alive = 0;
    for (const ref of this.live) {
      const inst = ref.deref();
      if (!inst) continue;
      this.live[alive++] = ref;
      if (!inst.root.parent) continue;
      inst.bones.hips.getWorldPosition(p);
      const d = Math.max(0.1, p.distanceTo(camera.position));
      const share = (inst.height * inst.root.parent.getWorldScale(sc).y * k) / d;
      const want: 0 | 1 = inst.forceLod ?? (inst.lod === 0 ? (share > near * 0.85 ? 0 : 1) : (share > near ? 0 : 1));
      if (want !== inst.lod) this.setLevel(inst, want);
    }
    this.live.length = alive;
  }

  /** number of detailed players alive (for tests and the FPS overlay) */
  get count() { return this.live.filter((r) => r.deref()).length; }
}

export const CharacterAsset = new Asset();

/** Skin tone: the texture's plain skin times this colour gives the chosen tone. */
export function skinColour(hex: string, out = new THREE.Color()) {
  return out.set(hex).multiplyScalar(1 / SKIN_TEX);
}

/** The bytes of a base64 data URL, without fetching it. */
function dataUrlBytes(url: string): ArrayBuffer {
  const b64 = url.slice(url.indexOf(',') + 1);
  const from = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array }).fromBase64;
  if (from) return from(b64).buffer as ArrayBuffer;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
