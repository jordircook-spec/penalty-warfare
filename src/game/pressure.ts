/**
 * Pressure index for a kick, 0 (nothing riding on it) .. 1 (everything). Drives the HUD meter,
 * heartbeat, vignette, crowd hush and camera creep, and feeds the shot model's composure error
 * (aim sway + spread) for human and AI takers alike.
 */
export interface PressureInput {
  round: number;            // 1-based kick number for this team
  suddenDeath: boolean;
  winIfScore: boolean;      // the shooting team wins if this goes in
  loseIfMiss: boolean;      // the shooting team loses if this is missed
  userShooting: boolean;    // wording: the user is the taker (else the keeper)
  stakes: number;           // 0..1 how big the occasion is (final = 1)
  stage?: string;           // e.g. "Final"
}

export function pressureIndex(o: PressureInput): { p: number; reason: string } {
  let p = [0.2, 0.25, 0.32, 0.42, 0.5][Math.min(4, Math.max(0, o.round - 1))];
  let reason = o.suddenDeath ? 'Sudden death' : `Kick ${o.round}`;
  if (o.loseIfMiss) {
    p = o.suddenDeath ? 0.9 : 0.82;
    reason = o.userShooting ? 'Miss and it\u2019s over' : 'Save it and you win';
  } else if (o.winIfScore) {
    p = 0.76;
    reason = o.userShooting ? 'Score to win' : 'Save it or it\u2019s over';
  }
  p += 0.12 * Math.max(0, Math.min(1, o.stakes));
  if (o.stage && o.stakes >= 0.6) reason = `${o.stage} · ${reason}`;
  return { p: Math.min(1, p), reason };
}
