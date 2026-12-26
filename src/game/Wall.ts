import * as THREE from 'three';
import { Humanoid } from '../player/Humanoid';
import { Animator, type Clip } from '../animation/Animator';
import { STAND } from '../animation/clips';
import type { Capsule } from '../physics/Colliders';
import type { TeamDef, Kit } from '../data/types';
import { GOAL } from '../physics/constants';
import { disposeTree } from '../stadium/Stadium';

/** Defenders' pose in a wall: shoulders hunched, hands covering. */
const WALL_POSE: Clip = {
  name: 'wallStand', duration: 1.4, loop: true, keys: [
    { t: 0, p: { ...STAND, spine: [0.1, 0, 0], chest: [0.06, 0, 0], head: [0.05, 0, 0], shoulderL: [0.35, 0.2, 0.32], shoulderR: [0.35, -0.2, -0.32], elbowL: [-1.75, 0, 0], elbowR: [-1.75, 0, 0], kneeL: [0.12, 0, 0], kneeR: [0.12, 0, 0] } },
    { t: 0.7, p: { ...STAND, spine: [0.12, 0, 0], chest: [0.06, 0, 0], head: [0.08, 0.04, 0], shoulderL: [0.35, 0.2, 0.32], shoulderR: [0.35, -0.2, -0.32], elbowL: [-1.8, 0, 0], elbowR: [-1.8, 0, 0], kneeL: [0.18, 0, 0], kneeR: [0.18, 0, 0], pos: [0, -0.015, 0] } },
    { t: 1.4, p: { ...STAND, spine: [0.1, 0, 0], chest: [0.06, 0, 0], head: [0.05, 0, 0], shoulderL: [0.35, 0.2, 0.32], shoulderR: [0.35, -0.2, -0.32], elbowL: [-1.75, 0, 0], elbowR: [-1.75, 0, 0], kneeL: [0.12, 0, 0], kneeR: [0.12, 0, 0] } },
  ],
};

interface Member { model: Humanoid; anim: Animator; base: THREE.Vector3; delay: number; caps: Capsule[]; }

/**
 * A defensive wall for free kicks, 9.15 m from the ball. The end player lines up with the near post
 * and the rest extend toward the middle; everyone jumps a moment after the strike.
 */
export class FreeKickWall {
  group = new THREE.Group();
  colliders: Capsule[] = [];
  private members: Member[] = [];
  private kickT = -1;
  private t = 0;

  constructor(n: number, ball: THREE.Vector3, team: TeamDef, kit: Kit) {
    const side = Math.abs(ball.x) < 1.5 ? (ball.x <= 0 ? -1 : 1) : Math.sign(ball.x);
    const post = new THREE.Vector3(side * (GOAL.halfWidth + 0.25), 0, 0);
    const toPost = post.clone().sub(ball.clone().setY(0)).normalize();
    const end = ball.clone().setY(0).addScaledVector(toPost, 9.15);
    // spread toward the goal centre, perpendicular to the line to the ball
    const perp = new THREE.Vector3(toPost.z, 0, -toPost.x);
    if (perp.x * side > 0) perp.negate();
    const face = Math.atan2(ball.x - end.x, ball.z - end.z);
    for (let i = 0; i < n; i++) {
      const p = team.takers[(i + 1) % team.takers.length];
      const m = new Humanoid(false);
      m.setLook(p.look);
      m.setKit(kit, p.number, team.badge, p.name.split(' ').pop());
      const base = end.clone().addScaledVector(perp, i * 0.56 + 0.15);
      m.root.position.copy(base);
      m.root.rotation.y = face + (Math.random() - 0.5) * 0.12;
      const anim = new Animator(m);
      anim.play(WALL_POSE, { fade: 0, at: Math.random() * 1.4 });
      const caps: Capsule[] = [
        { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.2, vel: new THREE.Vector3(), part: 'wall' },  // legs + body
        { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.12, vel: new THREE.Vector3(), part: 'wall' }, // head
      ];
      this.members.push({ model: m, anim, base, delay: 0.04 + Math.random() * 0.1, caps });
      this.colliders.push(...caps);
      this.group.add(m.root);
    }
    this.update(0);
  }

  /** Call the moment the ball is struck: the wall jumps. */
  jump() { this.kickT = this.t; }

  update(dt: number) {
    this.t += dt;
    for (const m of this.members) {
      let y = 0, vy = 0;
      if (this.kickT >= 0) {
        const s = this.t - this.kickT - m.delay, T = 0.62;
        if (s > 0 && s < T) { y = Math.sin((s / T) * Math.PI) * 0.36; vy = Math.cos((s / T) * Math.PI) * 0.36 * Math.PI / T; }
      }
      const s = m.model.scale ?? 1;
      m.model.root.position.set(m.base.x, y, m.base.z);
      m.model.root.updateMatrixWorld(true);
      m.anim.update(dt);
      m.caps[0].a.set(m.base.x, 0.18 + y, m.base.z); m.caps[0].b.set(m.base.x, 1.45 * s + y, m.base.z); m.caps[0].vel.set(0, vy, 0);
      m.caps[1].a.set(m.base.x, 1.6 * s + y, m.base.z); m.caps[1].b.set(m.base.x, 1.76 * s + y, m.base.z); m.caps[1].vel.set(0, vy, 0);
    }
  }

  dispose() {
    this.group.removeFromParent();
    disposeTree(this.group);
  }
}
