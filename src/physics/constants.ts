/** World units are metres. The goal line runs along X at z = 0; the pitch extends toward +Z. */
export const GOAL = {
  halfWidth: 3.66,      // inner half-width (7.32m)
  height: 2.44,
  postR: 0.06,          // 12cm posts
  lineZ: -0.06,         // post centre line (line occupies z ∈ [-0.12, 0])
  goalPlaneZ: -0.12,    // back edge of the goal line: ball must wholly cross this
  depth: 2.2,
};
export const PENALTY_SPOT = 11;
export const BALL = { r: 0.11, mass: 0.43 };
export const GRAVITY = 9.81;
