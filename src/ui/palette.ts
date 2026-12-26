import { Store } from '../core/Store';

/** Feedback colours used from code (3D rings, timing text). Colour-blind mode swaps green/red for blue/orange. */
export const tone = {
  get good() { return Store.settings.colorblind ? '#3fa9ff' : '#2ee87a'; },
  get bad() { return Store.settings.colorblind ? '#ff8c1a' : '#ff3d5a'; },
  get warn() { return Store.settings.colorblind ? '#f5e0a0' : '#ffb020'; },
};
