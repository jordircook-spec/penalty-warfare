import * as THREE from 'three';
import type { App } from '../game/App';
import { clip } from '../animation/Animator';
import { STAND } from '../animation/clips';
import { PENALTY_SPOT } from '../physics/constants';
import { Audio } from '../audio/AudioEngine';

/** Procedural gold trophy (original design). */
export function makeTrophy() {
  const g = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: '#f2c14e', metalness: 1, roughness: 0.18, clearcoat: 1 });
  const base = new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.4, metalness: 0.3 });
  const cup = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.02], [0.04, 0.05], [0.03, 0.14], [0.05, 0.2], [0.12, 0.27], [0.15, 0.38], [0.14, 0.42], [0.0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  g.add(new THREE.Mesh(cup, gold));
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 32), base); b.position.y = -0.04; g.add(b);
  for (const s of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 10, 24, Math.PI * 1.2), gold);
    handle.position.set(s * 0.15, 0.3, 0); handle.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 1.6;
    g.add(handle);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

const lift = clip('trophyLift', 1.4, true, [
  { t: 0, p: { ...STAND, shoulderL: [-2.6, 0, 0.35], shoulderR: [-2.6, 0, -0.35], elbowL: [-0.4, 0, 0], elbowR: [-0.4, 0, 0], head: [-0.45, 0, 0], chest: [-0.15, 0, 0] } },
  { t: 0.7, p: { ...STAND, shoulderL: [-2.9, 0, 0.25], shoulderR: [-2.9, 0, -0.25], elbowL: [-0.15, 0, 0], elbowR: [-0.15, 0, 0], head: [-0.55, 0, 0], chest: [-0.2, 0, 0], pos: [0, 0.05, 0] } },
]);

/** Confetti particle system. */
function confetti(scene: THREE.Object3D) {
  const n = 1400;
  const geo = new THREE.PlaneGeometry(0.06, 0.035);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const cols = ['#f5c518', '#ffffff', '#ff3d5a', '#3ad0ff', '#2ee87a'].map((c) => new THREE.Color(c));
  const P = Array.from({ length: n }, () => ({ p: new THREE.Vector3((Math.random() - 0.5) * 14, 6 + Math.random() * 10, PENALTY_SPOT + (Math.random() - 0.5) * 14), v: Math.random() * 0.8 + 0.6, r: Math.random() * 6, s: Math.random() * 4 }));
  P.forEach((_, i) => mesh.setColorAt(i, cols[i % cols.length]));
  scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  return {
    update(dt: number, t: number) {
      P.forEach((c, i) => {
        c.p.y -= c.v * dt; c.p.x += Math.sin(t * 2 + c.s) * dt * 0.4;
        if (c.p.y < 0) c.p.y = 12;
        q.setFromEuler(e.set(t * c.r, t * c.r * 0.7, 0));
        m.compose(c.p, q, one); mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

/** Trophy presentation: champion lifts the cup under confetti. Returns a cleanup function. */
export function trophyCeremony(app: App) {
  const w = app.world;
  const tk = w.taker;
  tk.pos.set(0, 0, PENALTY_SPOT + 1);
  tk.yaw = 0;
  tk.state = 'idle';
  tk.anim.play(lift, { fade: 0.4 });
  tk.sync();
  w.keeper.model.root.visible = false;
  w.ball.mesh.visible = false; w.ball.shadowBlob.visible = false;
  const trophy = makeTrophy();
  w.root.add(trophy);
  const c = confetti(w.root);
  w.stadium?.react(1, 1, 1, 0);
  Audio.roar(1.5); Audio.playMusic('victory');
  w.extrasReact(0);
  const center = new THREE.Vector3(0, 1.9, PENALTY_SPOT + 1);
  w.director.go('trophy', (t) => ({ pos: new THREE.Vector3(Math.sin(t * 0.25) * 3.6, 1.3 + Math.sin(t * 0.3) * 0.3, PENALTY_SPOT + 1 + Math.cos(t * 0.25) * 3.6), look: center, fov: 38 }), 1);
  app.menuExtraUpdate = (dt) => {
    const hl = tk.model.hand('L'), hr = tk.model.hand('R');
    trophy.position.copy(hl.add(hr).multiplyScalar(0.5)).add(new THREE.Vector3(0, 0.02, 0));
    c.update(dt, w.engine.time);
  };
  return () => {
    app.menuExtraUpdate = null;
    w.root.remove(trophy); c.dispose();
    w.ball.mesh.visible = true; w.ball.shadowBlob.visible = true;
    w.keeper.model.root.visible = true;
  };
}
