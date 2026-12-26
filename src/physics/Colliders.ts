import * as THREE from 'three';

export interface Capsule { a: THREE.Vector3; b: THREE.Vector3; r: number; vel: THREE.Vector3; part: 'hand' | 'arm' | 'body' | 'head' | 'leg' | 'foot' | 'wall'; }

const ab = new THREE.Vector3(), ap = new THREE.Vector3();
/** Closest point on segment ab to p. */
export function closestOnSegment(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3, out: THREE.Vector3) {
  ab.subVectors(b, a);
  const l2 = ab.lengthSq();
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ap.subVectors(p, a).dot(ab) / l2)) : 0;
  return out.copy(a).addScaledVector(ab, t);
}
