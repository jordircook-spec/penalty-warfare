// The detailed footballer: the model file keeps the contract the game relies on, and every player gets a
// stable, slightly different look. (Loading and drawing it in a browser is covered by tests/e2e/character.e2e.cjs.)
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { BONE_OF, JOINT_PARENT, OWN, FACE_MORPHS, EXPRESSIONS, HAIR_MESHES, hairModel, moodOf, seededRandom, variationOf, skinColour, SKIN_LIGHTING_OK, skinLighting, stubbleDensity, physical, relaxHands } from '../src/player/CharacterAsset';
import type { Appearance, HairStyle } from '../src/data/types';
import { CAP_CORNROWS, CAP_FADE, CAP_PLAIN, capPattern, hairExtra } from '../src/player/hairStyles';
import { HAIR_STYLES } from '../src/data/teams';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };

// ── the model file (src/assets/footballer.glb, built by tools/character) ──
const FILE = new URL('../src/assets/footballer.glb', import.meta.url);
const bin = readFileSync(FILE);
ok(bin.readUInt32LE(0) === 0x46546c67 && bin.readUInt32LE(4) === 2, 'the model is a glTF 2.0 binary');
const gltf = JSON.parse(bin.subarray(20, 20 + bin.readUInt32LE(12)).toString('utf8'));
const size = statSync(FILE).size;
ok(size < 4.5e6, `small enough to ship in the app (${(size / 1e6).toFixed(2)} MB)`);
const nodes: any[] = gltf.nodes;
const skins: any[] = gltf.skins ?? [];
ok(skins.length === 1, `one skeleton shared by every mesh (${skins.length})`);
const boneNames = new Set<string>(skins[0]?.joints.map((i: number) => nodes[i].name));
ok([...boneNames].every((n) => n.startsWith('mixamorig:')), `Mixamo bone names (${boneNames.size} bones)`);
const missing = Object.values(BONE_OF).filter((b) => !boneNames.has('mixamorig:' + b));
ok(missing.length === 0, `every joint of the game's rig has its bone${missing.length ? ` (missing ${missing})` : ''}`);
for (const extra of ['Spine1', 'LeftShoulder', 'RightShoulder', 'LeftToeBase', 'RightToeBase', 'LeftHandIndex1', 'RightHandThumb1'])
  ok(boneNames.has('mixamorig:' + extra), `the full Mixamo skeleton: ${extra}`);
// each driven bone hangs below the bone of its parent joint, as the game's rig does
const parentOf = new Map<number, number>();
nodes.forEach((n, i) => (n.children ?? []).forEach((c: number) => parentOf.set(c, i)));
const index = (name: string) => nodes.findIndex((n) => n.name === 'mixamorig:' + name);
const mapped = new Map(Object.entries(BONE_OF).map(([j, b]) => [index(b), j]));
const wrong = Object.entries(BONE_OF).filter(([j, b]) => {
  let p = parentOf.get(index(b));
  while (p !== undefined && !mapped.has(p)) p = parentOf.get(p);
  return (p === undefined ? null : mapped.get(p)) !== (JOINT_PARENT as Record<string, string | null>)[j];
});
ok(wrong.length === 0, `the bone hierarchy matches the game's rig${wrong.length ? ` (${wrong.map(([j]) => j)})` : ''}`);

// the parts the game switches between, each with a light far version where it needs one
const meshNodes = new Set(nodes.filter((n) => n.mesh !== undefined).map((n) => n.name as string));
const parts = ['Body', 'Eyes', 'Brows', 'Eyelashes', 'Hair', 'HairShort', 'HairTop', 'HairCurly', 'HairLong', 'HairCap', 'Beard', 'Stubble', 'Top', 'TopShort', 'Shorts', 'Leggings', 'SocksLow', 'SocksHigh', 'Boots', 'Gloves'];
const noParts = parts.filter((p) => !meshNodes.has(p));
ok(noParts.length === 0, `every switchable part is there${noParts.length ? ` (missing ${noParts})` : ''}`);
const hipsParent = parentOf.get(index('Hips'));
const loose = nodes.filter((n, i) => n.mesh !== undefined && parentOf.get(i) !== hipsParent).map((n) => n.name);
ok(hipsParent !== undefined && loose.length === 0, `every part sits beside the skeleton, where the game looks for it${loose.length ? ` (not: ${loose})` : ''}`);
const noFar = parts.filter((p) => !['Brows', 'Eyelashes', 'Stubble'].includes(p) && !meshNodes.has(p + '_LOD1'));
ok(noFar.length === 0, `every big part has a far version${noFar.length ? ` (missing ${noFar})` : ''}`);
const matNames = new Set<string>(gltf.materials.map((m: any) => m.name));
const noMat = [...OWN, 'SkinLegs'].filter((m) => !matNames.has(m));
ok(noMat.length === 0, `the materials players recolour are there${noMat.length ? ` (missing ${noMat})` : ''}`);
const body = gltf.meshes[nodes.find((n) => n.name === 'Body').mesh];
const bodyMats = body.primitives.map((p: any) => gltf.materials[p.material].name);
ok(bodyMats.includes('Skin') && bodyMats.includes('SkinLegs'), 'the skin under the leggings is its own part (hidden while they are worn)');
const targets: string[] = body.extras?.targetNames ?? [];
const faceNames = FACE_MORPHS.flat();
ok(faceNames.every((m) => targets.includes(m)) && targets.includes('blink'), `face shapes and blinking (${targets.length} shapes)`);
ok(body.primitives.every((p: any) => (p.targets ?? []).length === targets.length), 'every part of the body mesh carries every shape');
const shapesOf = (name: string): string[] => gltf.meshes[nodes.find((n) => n.name === name).mesh].extras?.targetNames ?? [];
ok(EXPRESSIONS.every((e) => targets.includes(e)), `expressions on the face (${EXPRESSIONS.join(', ')})`);
ok(['Beard', 'Stubble'].every((m) => shapesOf(m).includes('mouthOpen') && shapesOf(m).includes('smile')) && shapesOf('Brows').includes('browsDown'), 'the beard, stubble and brows move with the face');
ok(['Beard', 'Stubble', 'Brows', 'Hair'].every((m) => shapesOf(m).includes('jawWide') || shapesOf(m).includes('browHeavy')), 'and follow the face shapes players are given');
ok(shapesOf('HairCurly').includes('afro') && shapesOf('HairCurly_LOD1').includes('afro'), 'the curls grow into an afro (a shape on both levels of detail)');
const capMat = gltf.materials.find((m: any) => m.name === 'HairCap');
ok(capMat?.alphaMode === 'BLEND', 'the clipped scalp and brows are blended (a little scalp shows through a buzz cut)');

// ── hair styles: the detailed model's haircuts cover every saved style ──
const styles: HairStyle[] = ['buzz', 'short', 'quiff', 'afro', 'bun', 'mohawk', 'long', 'bald', 'curly', 'fade', 'cornrows', 'dreads', 'braids'];
const hm = Object.fromEntries(styles.map((s) => [s, hairModel(s)]));
ok(hm.quiff === 'Hair' && hm.short === 'HairShort' && hm.buzz === 'cap' && hm.bald === 'none', 'swept back, short crop, buzz cut and bald');
ok(hm.long === 'HairLong' && hm.mohawk === 'HairTop' && hm.curly === 'HairCurly' && hm.afro === 'HairCurly', 'long, short sides with a long top, curls and afro have their own models');
ok(styles.every((s) => [...HAIR_MESHES, 'cap', 'none'].includes(hm[s])), 'every saved style shows as one of them');
ok(new Set(Object.values(hm)).size === 7, `seven modelled outlines across the ${styles.length} styles (${new Set(Object.values(hm)).size})`);
// the styles the game draws or builds itself (src/player/hairStyles.ts)
ok(hm.fade === 'HairShort' && capPattern('fade') === CAP_FADE && hairExtra('fade') === null, 'a fade: the short crop trimmed to the top, the cap faded');
ok(hm.cornrows === 'cap' && capPattern('cornrows') === CAP_CORNROWS && hairExtra('cornrows') === null, 'cornrows: drawn on the cap');
ok(hm.dreads === 'cap' && hairExtra('dreads') === 'dreads' && hm.braids === 'cap' && hairExtra('braids') === 'braids', 'dreadlocks and box braids: generated locks over the cap');
ok(hm.bun === 'Hair' && hairExtra('bun') === 'bun', 'the man bun: the swept-back hair with a generated knot');
ok(styles.filter((s) => s !== 'fade' && s !== 'cornrows').every((s) => capPattern(s) === CAP_PLAIN), 'every other style keeps the cap as modelled');
ok(HAIR_STYLES.length === styles.length && styles.every((s) => HAIR_STYLES.includes(s)), 'squad players are given every style');
ok(HAIR_MESHES.every((m) => meshNodes.has(m) && meshNodes.has(m + '_LOD1')), 'every haircut is in the model, near and far');

// ── stable random numbers ──
const seq = (k: string) => { const r = seededRandom(k); return Array.from({ length: 8 }, r); };
ok(JSON.stringify(seq('a')) === JSON.stringify(seq('a')), 'the same key gives the same numbers');
ok(JSON.stringify(seq('a')) !== JSON.stringify(seq('b')), 'different keys give different numbers');
{
  const r = seededRandom('spread'); let sum = 0, lo = 1, hi = 0;
  for (let i = 0; i < 20000; i++) { const x = r(); sum += x; lo = Math.min(lo, x); hi = Math.max(hi, x); }
  ok(lo >= 0 && hi < 1 && Math.abs(sum / 20000 - 0.5) < 0.01, `evenly spread in [0, 1) (mean ${(sum / 20000).toFixed(3)})`);
}

// ── every player slightly different ──
const look = (o: Partial<Appearance> = {}): Appearance => ({ skin: '#c58c64', hair: 'quiff', hairColor: '#1d1712', beard: true, boots: '#e9e1cc', height: 1, build: 1, face: 0, ...o } as Appearance);
const hero = variationOf(look(), false);
ok(Object.keys(hero.morphs).length === 0 && hero.head === 1 && hero.leggings, 'face 0 is the reference character exactly (no face changes, leggings on)');
ok(JSON.stringify(variationOf(look({ face: 2 }), false)) === JSON.stringify(variationOf(look({ face: 2 }), false)), 'the same player always looks the same');
ok(JSON.stringify(variationOf(look({ face: 1 }), false).morphs) !== JSON.stringify(variationOf(look({ face: 2 }), false).morphs), 'face choices differ');
const rnd = seededRandom('squad');
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const squad = Array.from({ length: 400 }, (_, i) => look({
  skin: pick(['#f1c8a5', '#d9a67e', '#b97d55', '#8a5a3c', '#5b3a26']), hair: pick(styles), hairColor: pick(['#1d1712', '#3b2a1e', '#7a5a3a', '#c9a36a']),
  beard: rnd() < 0.4, boots: pick(['#e9e1cc', '#111', '#e33', '#2d6cdf']), height: 0.9 + rnd() * 0.2, build: 0.9 + rnd() * 0.2, face: i % 5 ? 1 + (i % 4) : undefined,
}));
const vars = squad.map((a, i) => variationOf(a, i % 7 === 0));
const amounts = vars.flatMap((v) => Object.values(v.morphs));
ok(amounts.every((x) => x > 0 && x <= 0.85), `face changes stay subtle (0 to 0.85, ${amounts.length} in all)`);
ok(vars.every((v) => FACE_MORPHS.every((m) => typeof m === 'string' || !(m[0] in v.morphs && m[1] in v.morphs))), 'opposite traits never both');
ok(vars.every((v) => v.head >= 0.975 && v.head <= 1.025), 'head size within 2.5%');
const sigs = new Set(vars.map((v) => JSON.stringify(v.morphs)));
ok(sigs.size >= 380, `${sigs.size} different faces in a squad of 400`);
const outfield = vars.filter((_, i) => i % 7 !== 0), keepers = vars.filter((_, i) => i % 7 === 0);
const share = (l: typeof vars) => l.filter((v) => v.leggings).length / l.length;
ok(share(outfield) > 0.25 && share(outfield) < 0.45 && share(keepers) > 0.4, `some wear leggings (outfield ${Math.round(share(outfield) * 100)}%, keepers ${Math.round(share(keepers) * 100)}%)`);
ok(vars.every((v, i) => (squad[i].beard ? v.stubble === 1 : v.stubble === 0 || (v.stubble >= 0.25 && v.stubble <= 0.7))), 'bearded players get full stubble, others some or none');
ok(vars.some((v, i) => !squad[i].beard && v.stubble === 0) && vars.some((v, i) => !squad[i].beard && v.stubble > 0), 'clean-shaven and stubbled players both appear');

// ── the face follows the action ──
const [smileC, , ] = moodOf('kneeSlide'), roar = moodOf('fistPump'), sad = moodOf('crouchDespair'), dive = moodOf('gkDive'), kick = moodOf('kick_power');
ok(smileC > 0.5 && roar[1] > 0.5 && moodOf('gkCelebrate')[0] > 0.3, 'celebrations smile and shout');
ok(sad[0] === 0 && sad[2] > 0.5 && moodOf('gkFrustrated')[2] > 0.5, 'a frown in despair');
ok(dive[2] > 0.4 && kick[2] > 0.3 && kick[0] === 0, 'effort in a dive and a kick');
ok(moodOf('idle').every((x) => x === 0) && moodOf('handsOnHips').every((x) => x === 0), 'a calm face otherwise');
ok([...['fistPump', 'kneeSlide', 'aeroplane', 'crouchDespair', 'gkDive', 'idle'].map(moodOf), kick].every((m) => m.every((x) => x >= 0 && x <= 0.9)), 'expressions stay within natural limits');

// ── skin tone: the texture's plain skin times this colour gives the chosen tone ──
const c = skinColour('#ffffff');
ok(Math.abs(c.r - 1 / 0.75) < 1e-6 && c.r === c.g && c.g === c.b, 'white skin colour lifts the texture to full brightness');

// ── surface detail (the shader hooks find their places in this three.js version) ──
ok(SKIN_LIGHTING_OK, 'skin lighting: three.js still has the diffuse line it adds to');
const hook = (m: THREE.Material, src: string) => {
  const shader = { fragmentShader: src, vertexShader: '', uniforms: {} as Record<string, unknown> } as unknown as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  return shader as unknown as { fragmentShader: string; uniforms: Record<string, unknown> };
};
const skinMat = new THREE.MeshPhysicalMaterial();
skinLighting(skinMat);
ok(hook(skinMat, THREE.ShaderLib.physical.fragmentShader).fragmentShader.includes('pwNL'), 'skin lighting: the wrap term reaches the skin shader');
const stubMat = new THREE.MeshStandardMaterial();
stubbleDensity(stubMat);
const stubShader = hook(stubMat, THREE.ShaderLib.standard.fragmentShader);
ok(stubShader.fragmentShader.includes('uniform float pwDensity;') && stubShader.fragmentShader.includes('diffuseColor.a * pwDensity'), 'beard shade: the density reaches the stubble shader');
ok(stubShader.uniforms.pwDensity === stubMat.userData.density && (stubMat.userData.density as { value: number }).value === 1, 'beard shade: one live value per material, 1 until a beard asks for more');
const glb = new THREE.MeshStandardMaterial({ name: 'Shirt', color: '#123456', roughness: 0.7, map: new THREE.Texture() });
const up = physical(glb, { sheen: 0.25 });
ok(up.isMeshPhysicalMaterial && up.name === 'Shirt' && up.color.getHexString() === '123456' && up.map === glb.map && up.roughness === 0.7 && up.sheen === 0.25 && 'PHYSICAL' in up.defines!,
  'a model material becomes a physical one with the same colour, texture and settings, plus its extras');

// ── relaxed hands, on a simple hand hanging at each side of the hips: fingers straight down, index in front ──
const rig = new THREE.Group();
const bone = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => { const b = new THREE.Bone(); b.name = 'mixamorig' + name; b.position.set(x, y, z); parent.add(b); return b; };
const hipsBone = bone('Hips', rig, 0, 1, 0);
for (const [side, s] of [['Left', 1], ['Right', -1]] as const) {
  const hand = bone(side + 'Hand', hipsBone, s * 0.25, -0.2, 0);
  for (const [f, z] of [['Index', 0.025], ['Middle', 0.008], ['Ring', -0.008], ['Pinky', -0.025]] as const) {
    let p: THREE.Object3D = bone(side + 'Hand' + f + '1', hand, 0, -0.09, z);
    for (let k = 2; k <= 4; k++) p = bone(side + 'Hand' + f + k, p, 0, -0.03, 0);
  }
  // the thumb comes forward and down from the front of the hand
  let p: THREE.Object3D = bone(side + 'HandThumb1', hand, 0, -0.04, 0.035);
  for (let k = 2; k <= 4; k++) p = bone(side + 'HandThumb' + k, p, 0, -0.02, 0.025);
}
rig.updateMatrixWorld(true);
const world = (n: string) => rig.getObjectByName('mixamorig' + n)!.getWorldPosition(new THREE.Vector3());
const before = new Map<string, THREE.Vector3>();
for (const side of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) before.set(side + f, world(side + 'Hand' + f + '4'));
relaxHands(rig);
for (const side of ['Left', 'Right']) {
  const inward = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => {
    const a = world(side + 'Hand' + f + '4'), b = before.get(side + f)!, knuckle = world(side + 'Hand' + f + '1');
    return { f, moved: +(Math.abs(b.x) - Math.abs(a.x)).toFixed(3), down: a.y < knuckle.y - 0.02 };
  });
  ok(inward.every((r) => r.moved > 0.01 && r.down), `${side.toLowerCase()} hand: every finger curls towards the palm (the body side) and still hangs down`);
  const thumbGap = (p: THREE.Vector3) => p.distanceTo(world(side + 'HandIndex4'));
  ok(thumbGap(world(side + 'HandThumb4')) < thumbGap(before.get(side + 'Thumb')!), `${side.toLowerCase()} hand: the thumb swings in towards the index finger`);
}
let unit = true;
rig.traverse((o) => { if ((o as THREE.Bone).isBone && Math.abs(o.quaternion.length() - 1) > 1e-6) unit = false; });
ok(unit, 'the hand pose only turns bones (no stretching or shearing)');

console.log(fail ? `\n${fail} character checks FAILED` : '\nall character checks passed');
process.exit(fail ? 1 : 0);
