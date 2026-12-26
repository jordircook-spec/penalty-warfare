import * as THREE from 'three';
import type { World } from './World';
import type { Input } from '../core/Input';
import type { MatchHUD } from '../ui/MatchHUD';
import { Replay } from './Replay';
import { Audio } from '../audio/AudioEngine';
import { Store } from '../core/Store';
import type { DifficultyDef } from '../data/difficulty';
import type { PlayerDef, ShotStyle, TeamDef, Kit } from '../data/types';
import { computeShot, shotError, simulateToPlane, STYLES, tracePath } from '../shooting/ShotModel';
import { haptic } from '../core/native';
import { tone } from '../ui/palette';
import { KeeperAI } from '../ai/KeeperAI';
import { AGE_LABEL, ageBand, ageOf, attrsOf, keeperAbility, overall, PERSONALITY_INFO } from '../data/keepers';
import { favourite, glanceTrust, tendency } from '../ai/Scouting';
import { mindPanel } from '../ui/mind';
import { exploitPosition, planAIShot, type AIShotPlan } from '../ai/TakerAI';
import { GOAL, PENALTY_SPOT, BALL } from '../physics/constants';
import { Shots } from '../camera/CameraDirector';
import { camLabel, KEEP_CAMS, keeperView, nextCam, SHOOT_CAMS, shooterView } from '../camera/penaltyViews';
import type { Runup } from '../player/Taker';
import { clamp, damp, gauss, rand } from '../utils/math';
import { FreeKickWall } from './Wall';
import { NEUTRAL_MODS, type SkillMods } from '../modes/skills';

export type Outcome = 'goal' | 'saved' | 'missed' | 'post' | 'crossbar';
export interface PenaltyResult {
  outcome: Outcome; style: ShotStyle; power: number; speedKmh: number; placement: THREE.Vector2 | null;
  intended: THREE.Vector2 | null; error: number; timing: string | null; shotSide: number; keeperSide: number; quality: number;
  targetHit?: number; caught: boolean;
  /** mind games: the side the taker glanced at before the run-up (0 = none), and what the keeper expected from it */
  glance: number; keeperRead: number;
  /** free kicks only */
  freeKick?: boolean; blocked?: boolean; distance?: number;
  /** you in goal: what you did and when (seconds from the strike, negative = before it), and where you stood */
  keeperInput?: KeeperInput;
}
export interface KeeperInput { action: 'dive' | 'jump' | 'block' | 'react' | 'none'; at: number | null; standX: number; timing: string | null; }
export interface Target { x: number; y: number; r: number; points: number; }

export interface PenaltyConfig {
  userRole: 'shooter' | 'keeper' | 'watch';
  shooter: PlayerDef; shooterTeam: TeamDef; shooterKit: Kit;
  keeperTeam: TeamDef; keeperKit: Kit;
  difficulty: DifficultyDef;
  pressure: number; decisive: boolean;
  keeperEnabled: boolean;
  runup: Runup; celebration: string;
  history: { shooterSides: number[]; keeperDives: number[] };
  replay: 'always' | 'goals' | 'off';
  intro: boolean;
  /** Show the pressure meter (with this explanation) and play the heartbeat. Set by full shootouts. */
  pressureReason?: string;
  shooterSide: 0 | 1;        // which crowd end celebrates (0 = home)
  targets?: Target[];
  forcedStyle?: ShotStyle;   // training drills
  /** the taker wears the detailed model's training kit (training and the tutorial) */
  trainingKit?: boolean;
  feedback?: boolean;
  keeperBoost?: number;      // challenge modifiers
  label?: string;
  /** Free kick from (x, z) with a wall of n defenders. The user always shoots. */
  freeKick?: { x: number; z: number; wall: number };
  /** 2-player mode: the other player already chose where the keeper dives (x across the goal, y height). */
  keeperDive?: { x: number; y: number };
  /** Psychological warfare: the AI keeper uses its scouting file on the player, may point at their favourite side, and reads glances. */
  mindGames?: boolean;
  /** Your player's trained skills and traits (single-player). Left out = equal terms (local 2 players). */
  mods?: SkillMods;
}

/** seconds: [normal, decisive] reaction after the ball is dead, and the AI taker's pause before running up */
const PACE = {
  cinematic: { react: [2.8, 3.6], ai: [1.4, 2.6] },
  standard: { react: [2.4, 3.2], ai: [1.1, 2.0] },
  quick: { react: [1.6, 2.4], ai: [0.7, 1.2] },
} as const;

type Phase = 'intro' | 'aim' | 'aiWait' | 'run' | 'flight' | 'react' | 'replay' | 'done';

/** You in goal */
const KEEPER_RANGE = 1.2;      // metres you may stand off-centre
const KEEPER_SHUFFLE = 2.0;    // m/s moving along the line with keys or the stick
const HUMAN_REACT = 0.2;       // s: your reflex reaction after the strike when you stand tall
// how far a standing keeper can still get to by reflex: 1.9 m, a little more with Goalkeeping (SkillMods.gkReactRange)
const TIMED: [number, number] = [-0.12, 0.03]; // s around the strike: a timed dive is more explosive

/**
 * Mouse in goal: where a click sends you, from its screen position (-1..1 each way, y up). The camera sits just
 * behind you, so the posts are off screen and the goal itself cannot be clicked: the screen stands for your goal
 * mouth instead. Its centre is the middle of the goal, its side edges are the posts (screen right is world -x),
 * the bottom is the grass and the upper part is under the bar.
 */
export function screenDiveTarget(nx: number, ny: number) {
  return { x: clamp(-nx * 3.9, -3.7, 3.7), y: clamp(1.2 + ny * 1.5, 0.15, 2.4) };
}

/**
 * Where a dive in a screen direction goes. ang in radians: 0 = screen right, PI/2 = straight up.
 * In the keeper's view screen right is world -x. Flat = mid height, up to ~50° = top corner,
 * down to ~35° = bottom corner, steeper than ~72° = jump (up) or get down (down).
 */
export function diveTarget(kx: number, ang: number) {
  const deg = (ang * 180) / Math.PI;
  const right = Math.abs(deg) <= 90, side = right ? -1 : 1;
  const up = right ? deg : deg > 0 ? 180 - deg : -180 - deg; // elevation, -90..90
  if (up > 72) return { x: kx + side * 0.3, y: 2.25 };
  if (up < -72) return { x: kx + side * 0.3, y: 0.3 };
  const y = up >= 0 ? 0.8 + 1.45 * Math.min(1, up / 50) : 0.8 - 0.6 * Math.min(1, -up / 35);
  const reach = 3.2 * clamp((80 - Math.abs(up)) / 30, 0.25, 1);
  return { x: clamp(kx + side * reach, -3.7, 3.7), y };
}

/** On-screen control tips: always, never, or until the player has the hang of it. */
function hintsOn(role: 'shoot' | 'keep') {
  const mode = Store.settings.hints, st = Store.career.stats;
  if (mode !== 'auto') return mode === 'always';
  return role === 'shoot' ? st.taken < 10 : (Store.data.keeperKicks ?? 0) < 6;
}
/** Aim assist: keep a target inside the posts and under the bar. */
function inFrame(v: THREE.Vector2) {
  v.x = clamp(v.x, -GOAL.halfWidth + 0.24, GOAL.halfWidth - 0.24);
  v.y = clamp(v.y, 0.14, GOAL.height - 0.2);
  return v;
}
let dotTex: THREE.Texture | null = null;
function dotTexture() {
  if (dotTex) return dotTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d')!, gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(cv);
  return dotTex;
}

function ringMesh(color: string, r0: number, r1: number) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 999;
  return m;
}

/**
 * One penalty kick from walk-up to replay. Used by every mode. The outcome is decided purely by the
 * physics simulation (goal-line crossing, posts, keeper contact) — never scripted.
 */
export class PenaltySession {
  phase: Phase = 'intro';
  private t = 0;
  private phaseT = 0;
  private replay: Replay;
  private keeperAI: KeeperAI | null = null;
  private aiPlan: AIShotPlan | null = null;
  // user shooter state
  private aimPt = new THREE.Vector2(0, 1.2);
  private glance = 0;
  private keeperRead = 0;
  private sway = new THREE.Vector2();
  private power = 0;
  private charging = false;
  private chargeT = 0;
  private sweetTicked = false;
  /** shot path preview (dotted line) */
  private path: THREE.Points | null = null;
  private pathT = 0;
  private style: ShotStyle = 'normal';
  private curve = 0;
  private locked: { target: THREE.Vector2; power: number; style: ShotStyle; curve: number } | null = null;
  private timingPress: number | null = null;
  private lastCharge = 0;
  // keeper user state
  private kbAim = false;
  /** where you want to stand along the line (metres from the centre) */
  private moveX = 0;
  private dragFrom: number | null = null;
  private standTall = false;
  private reacted = false;
  private padFlick = false;
  private kInput: KeeperInput = { action: 'none', at: null, standX: 0, timing: null };
  private takerSwitched = false;
  private scratchV = new THREE.Vector3();
  // flight
  private kickTime = -1;
  private kickRecT = 0;
  private outcome: Outcome | null = null;
  private outcomeT = 0;
  private firstWood: 'post' | 'crossbar' | null = null;
  private caught = false;
  private shotInfo: { speed: number; intended: THREE.Vector2 | null; error: number; quality: number; power: number; style: ShotStyle } | null = null;
  private crossing: THREE.Vector2 | null = null;
  private timingLabel: string | null = null;
  private reticle = new THREE.Group();
  private errRing: THREE.Mesh;
  private keeperReticle = new THREE.Group();
  private targetsGroup = new THREE.Group();
  private introStep = 0;
  private resolveFn!: (r: PenaltyResult) => void;
  private raycaster = new THREE.Raycaster();
  private skipLatch = false;
  /** where the ball is struck from (penalty spot, or the free-kick position) */
  private spot = new THREE.Vector3(0, BALL.r, PENALTY_SPOT);
  private wall: FreeKickWall | null = null;
  private wallHit = false;
  private keeperTouched = false;
  done: Promise<PenaltyResult>;

  constructor(private world: World, private input: Input, private hud: MatchHUD, private cfg: PenaltyConfig) {
    this.replay = new Replay(world);
    this.done = new Promise((r) => (this.resolveFn = r));
    // reticle
    const outer = ringMesh('#ffffff', 0.17, 0.2), inner = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), new THREE.MeshBasicMaterial({ color: '#f5c518', depthTest: false, transparent: true }));
    inner.renderOrder = 999;
    this.errRing = ringMesh('#f5c518', 0.97, 1.0);
    (this.errRing.material as THREE.MeshBasicMaterial).opacity = 0.45;
    this.reticle.add(outer, inner, this.errRing);
    this.reticle.position.z = 0.05;
    const kr = ringMesh('#3ad0ff', 0.22, 0.27), kd = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ color: '#3ad0ff', depthTest: false, transparent: true }));
    kd.renderOrder = 999;
    this.keeperReticle.add(kr, kd);
    this.keeperReticle.position.z = 0.4;
    this.reticle.visible = this.keeperReticle.visible = false;
    world.root.add(this.reticle, this.keeperReticle, this.targetsGroup);
    if (cfg.targets) for (const tg of cfg.targets) {
      const ring = ringMesh(tg.points >= 3 ? (Store.settings.colorblind ? '#ff8c1a' : '#ff4d6d') : tg.points === 2 ? '#f5c518' : tone.good, tg.r - 0.04, tg.r);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(tg.r - 0.04, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, depthWrite: false }));
      ring.position.set(tg.x, tg.y, 0.03); disc.position.set(tg.x, tg.y, 0.02);
      this.targetsGroup.add(ring, disc);
    }
    this.style = cfg.forcedStyle ?? 'normal';
    this.setup();
  }

  private get isShooter() { return this.cfg.userRole === 'shooter'; }
  private get isKeeper() { return this.cfg.userRole === 'keeper'; }
  /** what your skills and traits change (equal terms when the config has none) */
  private get mods() { return this.cfg.mods ?? NEUTRAL_MODS; }

  private setup() {
    const w = this.world, c = this.cfg;
    if (c.freeKick) { this.spot.set(c.freeKick.x, BALL.r, c.freeKick.z); c.intro = false; c.userRole = 'shooter'; }
    w.ball.place(this.spot.clone());
    w.stadium?.net.reset();
    // dress the taker
    const tk = w.taker;
    tk.model.setLook(c.shooter.look);
    tk.model.setKit(c.shooterKit, c.shooter.number, c.shooterTeam.badge, c.shooter.name.split(' ').pop());
    if (c.trainingKit && c.userRole === 'shooter') tk.model.setTrainingKit();
    tk.runup = c.runup;
    tk.ballPos.copy(this.spot);
    tk.goalDir.set(-this.spot.x, 0, -this.spot.z).normalize();
    tk.onContact = () => this.onContact();
    tk.onPlant = () => Audio.step();
    // keeper
    const kp = w.keeper;
    const kd = c.keeperTeam.keeper;
    kp.model.setLook(kd.look);
    kp.model.setKit(c.keeperKit, kd.number, c.keeperTeam.badge, kd.name.split(' ').pop());
    kp.personality = kd.personality;
    const d = c.difficulty, boost = c.keeperBoost ?? 0;
    // AI keepers play with the difficulty level adjusted by their own attributes. You in goal always get the
    // same body (reach, speed, hands), so your saves come from your reads, whichever nation you play for.
    const ab = keeperAbility(d, attrsOf(kd), boost);
    // (your Goalkeeping skill and traits lengthen, quicken and steady that body; they never tell you where the shot is going)
    kp.reach = this.isKeeper ? this.mods.gkReach : ab.reach;
    kp.diveSpeed = this.isKeeper ? this.mods.gkDive : ab.diveSpeed;
    kp.catchSkill = this.isKeeper ? this.mods.gkCatch : ab.catchSkill;
    kp.positioning = this.isKeeper ? 0.5 : ab.positioning;
    kp.model.root.visible = c.keeperEnabled;
    kp.reset(0);
    if (!this.isKeeper && c.keeperEnabled) {
      this.keeperAI = new KeeperAI(kp, d, kd.personality, ab);
      if (c.freeKick) this.keeperAI.prepareFreeKick(clamp(-this.spot.x * 0.05, -0.6, 0.6));
      else {
        const runAngle = c.runup === 'long' ? 0.42 : 0.5;
        const scout = c.mindGames ? tendency(Store.scout) : undefined;
        if (scout) scout.confidence *= this.mods.scoutWeight; // Mind Games trait
        this.keeperAI.prepare({ side: c.history.shooterSides }, runAngle, c.shooter.style, scout, c.pressure);
        if (c.mindGames) {
          // the keeper lets you know he has done his homework
          const fav = favourite(Store.scout);
          if (fav && fav.side !== 0 && kd.personality !== 'reflex' && Math.random() < 0.65) kp.gesture = { kind: 'point', side: fav.side };
        }
        // a stutter run-up freezes anticipation; experienced keepers are fooled less often
        if (c.runup === 'stutter' && Math.random() < 0.65 - 0.3 * ab.experience) this.keeperAI.prepare({ side: [] }, runAngle, '', undefined, c.pressure);
        if (c.keeperDive) this.keeperAI.force(c.keeperDive.x, c.keeperDive.y);
      }
    }
    if (c.freeKick && c.freeKick.wall > 0) {
      this.wall = new FreeKickWall(c.freeKick.wall, this.spot, c.keeperTeam, c.keeperTeam.kit);
      w.root.add(this.wall.group);
    }
    if (kp.homeX !== 0) kp.reset(kp.homeX);
    if (this.isKeeper) kp.manualX = 0; // you position him
    w.ball.colliders = [];
    w.ball.keeperContact = (part, speed) => {
      if (part === 'wall') { this.wallHit = true; return 'block'; }
      this.keeperTouched = true;
      const r = kp.contact(part, speed);
      if (r === 'catch') { kp.catchBall(); w.ball.attached = () => kp.holdPoint(); this.caught = true; }
      return r;
    };
    if (this.cfg.userRole !== 'shooter') this.aiPlan = planAIShot(c.shooter.style, d, c.shooter.skill / 100, c.pressure, c.history.keeperDives);
    // camera & intro
    this.phase = 'intro'; this.phaseT = 0; this.introStep = 0;
    if (c.intro) {
      tk.walkIn(new THREE.Vector3(-3, 0, PENALTY_SPOT + 9));
      w.ball.place(new THREE.Vector3(0.6, BALL.r, PENALTY_SPOT + 0.6));
      w.ball.attached = () => this.carriedBall();
      this.camTakerWalk();
      this.hud.intro('Penalty taker', c.shooter.name);
      Audio.setExcitement(0.45);
    } else {
      tk.setAtMark();
      this.startAimPhase();
    }
    this.hud.setTaker(c.shooter.name, c.shooter.number, c.shooterTeam.name, `${c.shooter.style.toUpperCase()} · ${c.shooter.skill} OVR`, c.keeperEnabled ? `vs ${kd.name} · GK ${overall(attrsOf(kd))} · ${PERSONALITY_INFO[kd.personality].label}` : 'Training');
    this.world.stadium?.react(0.3, 0.3, c.decisive ? 1 : 0, c.decisive ? 1 : 0);
  }

  /** Ball carried under the arm during the walk-in. */
  private carriedBall() {
    const tk = this.world.taker;
    if (tk.state === 'walkIn') return tk.model.world('wristR', new THREE.Vector3(), new THREE.Vector3(0.02, -0.12, 0.1));
    return this.spot.clone();
  }

  // ───────────────────────── cameras ─────────────────────────
  private camTakerWalk() {
    const tk = this.world.taker;
    const head = () => tk.model.world('head', new THREE.Vector3(), new THREE.Vector3(0, 0.1, 0));
    this.world.director.go('takerWalk', Shots.follow(head, new THREE.Vector3(1.2, -0.1, -2.6), new THREE.Vector3(0, -0.05, 0), 30, 3), 0);
  }
  private camKeeperClose() {
    const kp = this.world.keeper;
    const look = () => kp.model.world('head', new THREE.Vector3(), new THREE.Vector3(0, 0.08, 0));
    this.world.director.go('keeperClose', Shots.dolly(new THREE.Vector3(1.6, 1.0, 4.2), new THREE.Vector3(0.9, 1.15, 3.0), look, 3, 32, 26), 0);
  }
  private camTakerFace() {
    const tk = this.world.taker;
    const head = tk.model.world('head', new THREE.Vector3(), new THREE.Vector3(0, 0.1, 0));
    const fwd = new THREE.Vector3(Math.sin(tk.yaw), 0, Math.cos(tk.yaw));
    const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const a = head.clone().addScaledVector(fwd, 2.2).addScaledVector(side, 0.6).add(new THREE.Vector3(0, -0.15, 0));
    const b = head.clone().addScaledVector(fwd, 1.5).addScaledVector(side, 0.45).add(new THREE.Vector3(0, -0.1, 0));
    this.world.director.go('takerFace', Shots.dolly(a, b, head, 2.6, 28, 24), 0);
  }
  private camGameplay(blend = 0.9) {
    if (this.isKeeper) {
      const kp = this.world.keeper, at = new THREE.Vector3();
      this.world.director.go('keeperView', keeperView(Store.settings.camKeep, () => at.set(kp.x, 0, kp.z), () => kp.state !== 'ready' && kp.state !== 'idle'), blend);
    } else if (this.cfg.userRole === 'watch') {
      this.world.director.go('side', Shots.dolly(new THREE.Vector3(13, 2.0, 9), new THREE.Vector3(11, 1.8, 7.5), new THREE.Vector3(0, 1, 4.5), 8, 36, 34), blend);
    } else if (this.cfg.freeKick) {
      // behind the ball, looking over the wall at the goal
      const s = this.spot, dir = new THREE.Vector3(-s.x, 0, -s.z).normalize(), dist = Math.hypot(s.x, s.z);
      // ball at the bottom, wall in the middle, goal at the top
      const back = 5.5, camY = 2.8, ahead = 11;
      const pos = s.clone().addScaledVector(dir, -back).addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), 0.35).setY(camY);
      const look = s.clone().addScaledVector(dir, ahead).setY(camY - Math.tan(10.8 * Math.PI / 180) * (ahead + back));
      this.world.director.go('fkBehind', () => {
        const aspect = innerWidth / Math.max(1, innerHeight);
        // tall enough for ball + goal; on narrow screens widen so the whole goal stays in shot
        const vfov = Math.max(40, 2 * Math.atan(Math.tan((30 * Math.PI / 180) / 2) / aspect) * 180 / Math.PI);
        return { pos, look, fov: vfov };
      }, blend);
    } else {
      // your chosen view (Broadcast is the TV angle); pressure slowly creeps the lens in while you stand over the ball
      const tension = this.cfg.pressureReason !== undefined ? this.cfg.pressure : 0;
      const tk = this.world.taker, at = tk.state === 'waiting' || tk.state === 'running' || tk.state === 'kicking' ? tk.pos : tk.runStart;
      this.world.director.go('behind', shooterView(Store.settings.camShoot, tension, at.clone(), this.spot), blend);
    }
  }
  /** the penalty camera can be changed now: you are aiming, running up, or waiting in goal */
  private get camLive() {
    const c = this.cfg;
    if (c.userRole === 'watch' || c.freeKick || this.world.director.name === 'ballTrack') return false;
    return this.isShooter ? this.phase === 'aim' || this.phase === 'run' : this.isKeeper && (this.phase === 'aiWait' || this.phase === 'run');
  }
  /** next camera for your role (HUD button, V, left stick press): kept for later kicks and saved in Settings */
  private cycleCamera() {
    if (!this.camLive) return;
    const s = Store.settings;
    let name: string;
    if (this.isKeeper) { s.camKeep = nextCam(KEEP_CAMS, s.camKeep); name = camLabel(KEEP_CAMS, s.camKeep); }
    else { s.camShoot = nextCam(SHOOT_CAMS, s.camShoot); name = camLabel(SHOOT_CAMS, s.camShoot); }
    Store.save();
    Audio.ui('move');
    this.camGameplay(0.45);
    this.hud.camTag(`Camera: ${name}`);
  }
  private camFlight() {
    const b = this.world.ball;
    if (this.isKeeper) return;
    // ball-tracking push-in toward goal
    // broadcast camera holds its position and gently follows the ball with a slight push-in
    const start = this.world.director.frame.pos.clone();
    const startLook = this.world.director.frame.look.clone();
    const fov0 = this.world.director.frame.fov;
    this.world.director.go('ballTrack', (t) => {
      const k = Math.min(1, t / 0.9);
      const e = 1 - Math.pow(1 - k, 3);
      const target = b.pos.clone().lerp(new THREE.Vector3(0, 1.0, 0), 0.6);
      // (never into the grass: the Low camera starts a few centimetres above it)
      return { pos: start.clone().lerp(new THREE.Vector3(start.x + b.pos.x * 0.1, Math.max(0.24, start.y - 0.3), start.z - 3), e), look: startLook.clone().lerp(target, 0.35 + e * 0.35), fov: fov0 * (1 - 0.08 * e) };
    }, 0.0);
  }
  private camReaction() {
    const w = this.world, o = this.outcome!;
    if (o === 'saved' && this.cfg.keeperEnabled) {
      const kp = w.keeper;
      const look = () => kp.model.world('chest', new THREE.Vector3());
      w.director.go('keeperReact', Shots.follow(look, new THREE.Vector3(2.0, 0.3, 4.2), new THREE.Vector3(0, 0, 0), 34, 2.5), 0);
    } else {
      const tk = w.taker;
      const look = () => tk.model.world('chest', new THREE.Vector3());
      // frame the taker from the front, whichever way the reaction animation turns them
      const off = () => {
        const fwd = new THREE.Vector3(Math.sin(tk.yaw), 0, Math.cos(tk.yaw));
        const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
        return fwd.multiplyScalar(o === 'goal' ? 4.4 : 3.6).addScaledVector(side, o === 'goal' ? 1.4 : -1.2).setY(0.35);
      };
      w.director.go('takerReact', Shots.follow(look, off, new THREE.Vector3(0, 0.2, 0), 34, 2.2), 0);
    }
    w.director.handheld = 1;
  }
  private camReplay() {
    const w = this.world, b = this.replay.ballAt;
    const pick = this.outcome === 'saved' ? 0 : this.outcome === 'goal' ? (Math.random() < 0.6 ? 1 : 2) : Math.floor(rand(0, 3));
    if (pick === 0) w.director.go('replayKeeper', Shots.follow(() => b.clone().lerp(new THREE.Vector3(0, 1, 0), 0.5), new THREE.Vector3(5.5, 0.6, 3.5), new THREE.Vector3(0, 0, 0), 30, 3), 0);
    else if (pick === 1) w.director.go('replayGoal', (t) => ({ pos: new THREE.Vector3(1.2 - t * 0.2, 0.55, -3.4), look: b.clone().lerp(new THREE.Vector3(0, 1, 6), 0.35), fov: 42 }), 0);
    else w.director.go('replaySide', (t) => ({ pos: new THREE.Vector3(-9.5, 1.3 + t * 0.1, 9.2 - t * 0.6), look: b.clone().lerp(new THREE.Vector3(0, 1, 5), 0.3), fov: 38 }), 0);
  }

  // ───────────────────────── phases ─────────────────────────
  private startAimPhase() {
    this.phase = this.isShooter ? 'aim' : 'aiWait';
    this.phaseT = 0;
    this.camGameplay(this.cfg.intro ? 0 : 0.6);
    this.hud.intro(null);
    Audio.whistle();
    // the crowd hushes as the stakes rise
    Audio.setExcitement(Math.max(0.1, 0.32 - this.cfg.pressure * 0.22), 1.2);
    if (this.cfg.pressureReason !== undefined && this.cfg.userRole !== 'watch') {
      const p = this.cfg.pressure;
      this.hud.pressure(p, this.cfg.pressureReason);
      Audio.heartbeat(p >= 0.45 ? (p - 0.45) / 0.55 * 0.85 + 0.15 : 0);
    }
    if (this.cfg.decisive) Audio.playMusic('tension');
    if (this.isShooter) {
      this.hud.showAim(true);
      this.hud.setStyle(this.style, this.mods.sweetTop);
      this.hud.setPower(0);
      this.hud.setCurve(0);
      this.hud.onStyle = (s) => { if (!this.cfg.forcedStyle && this.phase === 'aim' && !this.locked) { this.style = s; this.hud.setStyle(s, this.mods.sweetTop); Audio.ui('move'); } };
      const tap = Store.settings.powerMode === 'tap';
      this.hud.hint(!hintsOn('shoot') ? null : this.hud.touch
        ? `<b>Drag</b> on the pitch to aim · ${tap ? '<b>Tap SHOOT</b> to start the power bar, tap again in the green' : '<b>Hold SHOOT</b> to charge, release in the green'} · ◀ ▶ curve`
        : `Aim with the mouse · ${tap ? '<b>Click</b>/<span class="kbd">Space</span> to start the power bar, again to shoot' : '<b>Hold</b> click/<span class="kbd">Space</span> to charge, release to shoot'} · <span class="kbd">1-5</span> shot type · <span class="kbd">Q</span>/<span class="kbd">E</span> curve`);
      this.hud.action('shoot');
      this.reticle.visible = true;
      const c = this.cfg;
      if (c.mindGames && c.keeperEnabled && !c.freeKick) {
        this.hud.onLook = (side) => this.setGlance(side);
        this.hud.mind(mindPanel(Store.scout, this.world.keeper.gesture?.side ?? 0, c.keeperTeam.keeper));
      }
    } else if (this.isKeeper) {
      this.hud.showAim(false, true);
      const k = (t: string) => `<span class="kbd">${t}</span>`;
      this.hud.hint(!hintsOn('keep') ? null : this.hud.touch
        ? `<b>Drag</b> to move along your line · <b>Swipe</b> to dive (angle sets the height, up jumps) · <b>Tap</b> to stand tall and react · Dive as the ball is struck`
        : this.input.pad.on
        ? `<b>Left stick</b> move · <b>Right stick</b> dive (up jumps) · <b>A</b> stand tall and react · Dive as the ball is struck`
        : `${k('A')} ${k('D')} move · ${k('←')} ${k('→')} dive (hold ${k('W')} high, ${k('S')} low) · ${k('↑')} jump · ${k('Space')} stand tall and react · or <b>click</b> where to dive`);
      this.hud.action(null);
      this.keeperReticle.visible = false;
    } else this.hud.hint(null);
    this.replay.start();
  }

  private setGlance(side: number) {
    if (this.phase !== 'aim' || this.locked) return;
    this.glance = this.glance === side ? 0 : side;
    this.world.taker.look = this.glance;
    this.hud.setLook(this.glance);
    Audio.ui('move');
  }

  private beginRun(style: ShotStyle) {
    if (this.glance && this.keeperAI) this.keeperRead = this.keeperAI.readGlance(this.glance, glanceTrust(Store.scout));
    // You in goal standing off-centre: the taker sees the bigger side and is tempted by it (smarter takers more so).
    if (this.isKeeper && this.aiPlan) exploitPosition(this.aiPlan, this.world.keeper.x, this.cfg.difficulty);
    this.hud.mind(null); this.hud.onLook = undefined;
    this.world.taker.startRun(style);
    this.phase = 'run'; this.phaseT = 0;
    if (this.isShooter) {
      this.hud.hint(!hintsOn('shoot') ? null : this.hud.touch ? 'Tap <b>STRIKE</b> as the boot meets the ball for a <b>timed finish</b>' : 'Tap shoot again as the boot meets the ball for a <b>timed finish</b>');
      this.hud.action('strike');
    }
  }

  private onContact() {
    const w = this.world, c = this.cfg, kp = w.keeper;
    let input;
    if (this.isShooter && this.locked) {
      let errScale = 1;
      const m = this.mods;
      if (this.timingPress !== null) {
        const dt = Math.abs(this.timingPress);
        if (dt < m.perfectWin) { this.timingLabel = 'Perfect'; errScale = m.perfectScale; this.hud.timing('Perfect timing', tone.good); }
        else if (dt < m.goodWin) { this.timingLabel = 'Good'; errScale = 0.75; this.hud.timing('Good timing', '#f5c518'); }
        else if (dt < 0.25) { this.timingLabel = 'Okay'; errScale = 1; this.hud.timing(this.timingPress < 0 ? 'Slightly early' : 'Slightly late', '#cfd6e4'); }
        else { this.timingLabel = 'Poor'; errScale = 1.35; this.hud.timing(this.timingPress < 0 ? 'Too early' : 'Too late', tone.bad); }
      }
      const ls = this.locked.style;
      errScale *= m.err[ls] * (c.decisive ? m.decisiveErr : 1);
      input = { target: this.locked.target, power: this.locked.power, style: ls, curve: this.locked.curve, skill: c.shooter.skill / 100, pressure: c.pressure, composure: m.composure, errorScale: errScale, loft: !!c.freeKick,
        speedScale: m.speed[ls], sweetTop: m.sweetTop, overLift: m.overLift, curlScale: m.curl };
    } else {
      const plan = this.aiPlan!;
      const target = plan.target.clone();
      // keeper-dependent: switch late if the keeper moved first
      if (plan.watchKeeper && kp.diveStartTime >= 0 && w.engine.time - kp.diveStartTime > 0.1) {
        const diveSide = kp.diveSide || Math.sign(kp.x - kp.homeX) || (Math.random() < 0.5 ? -1 : 1);
        target.x = -diveSide * rand(2.2, 3.0); target.y = rand(0.3, 1.0);
        this.takerSwitched = true;
      }
      input = { target, power: plan.power, style: plan.style, curve: plan.curve, skill: c.shooter.skill / 100, pressure: c.pressure, composure: c.difficulty.takerComposure, errorScale: 0.6 + c.difficulty.takerError };
      this.style = plan.style;
    }
    const shot = computeShot(w.ball.pos.clone(), input);
    w.ball.attached = null;
    w.ball.kick(shot.vel, shot.spin, shot.knuckle);
    this.kickTime = w.engine.time;
    this.kickRecT = this.replay.duration;
    this.keeperAI?.onKick(w.engine.time);
    this.wall?.jump();
    if (this.isKeeper) this.keeperTimingAtStrike();
    this.shotInfo = { speed: shot.speed, intended: input.target.clone(), error: shot.error, quality: shot.quality, power: input.power, style: input.style };
    const pred = simulateToPlane(w.ball.pos, shot.vel, shot.spin);
    this.crossing = pred ? new THREE.Vector2(pred.x, pred.y) : null;
    Audio.kick(input.power);
    if (this.isShooter) haptic(input.power > 0.8 ? 'heavy' : 'medium');
    Audio.heartbeat(0); this.hud.pressure(null);
    w.director.impact(0.4 + input.power * 0.4);
    this.phase = 'flight'; this.phaseT = 0;
    this.hud.camButton(false);
    if (this.isShooter) this.hud.action(null);
    this.reticle.visible = false;
    this.hud.hint(null);
    this.hud.showAim(false);
    this.camFlight();
    if (c.decisive) w.engine.timeScale = 0.55;
  }

  private resolve(o: Outcome) {
    if (this.outcome) return;
    this.outcome = o;
    this.outcomeT = this.replay.duration;
    const w = this.world, c = this.cfg;
    const shooterTeamGood = o === 'goal';
    const shooterSide = c.shooterSide, other = (1 - shooterSide) as 0 | 1;
    w.engine.timeScale = 1;
    const speedKmh = this.shotInfo ? Math.round(this.shotInfo.speed * 3.6) : 0;
    const statLine = this.shotInfo ? `${speedKmh} km/h · ${STYLES[this.shotInfo.style].label}${this.timingLabel ? ` · ${this.timingLabel} timing` : ''}` : '';
    const decisiveSub = c.decisive ? (shooterTeamGood ? 'Huge moment!' : 'What a moment!') : '';
    switch (o) {
      case 'goal': this.hud.banner('goal', 'Goal!', decisiveSub || c.shooter.name, statLine); break;
      case 'saved':
        if (this.wallHit && !this.keeperTouched) this.hud.banner('saved', 'Blocked!', 'Into the wall', statLine);
        else this.hud.banner('saved', this.caught ? 'Held!' : 'Saved!', c.keeperTeam.keeper.name, statLine);
        break;
      case 'missed': this.hud.banner('miss', 'Missed', (this.crossing && this.crossing.y > GOAL.height) ? 'Over the bar' : 'Wide of the post', statLine); break;
      case 'post': this.hud.banner('post', 'Post!', 'Off the woodwork', statLine); break;
      case 'crossbar': this.hud.banner('post', 'Crossbar!', 'Off the woodwork', statLine); break;
    }
    if (c.userRole === 'shooter') haptic(o === 'goal' ? 'success' : 'warning');
    else if (c.userRole === 'keeper') haptic(o === 'goal' ? 'light' : 'success');
    // crowd & audio
    const homeGood = (shooterSide === 0) === shooterTeamGood;
    const exHome = homeGood ? 1 : 0.05, exAway = homeGood ? 0.05 : 1;
    w.stadium?.react(exHome, exAway, 1, 0);
    if (shooterTeamGood) Audio.roar(c.decisive ? 1.4 : 1); else if (o === 'post' || o === 'crossbar') { Audio.ooh(); Audio.groan(); } else { Audio.roar(0.7); Audio.groan(); }
    Audio.playMusic('none');
    // actors
    if (o === 'goal') {
      w.taker.celebrate(c.celebration);
      if (w.keeper.state !== 'down' && w.keeper.state !== 'falling') w.keeper.dejected(); else setTimeout(() => w.keeper.dejected(), 900);
    } else {
      w.taker.dejected(o !== 'saved');
      if (o === 'saved') setTimeout(() => w.keeper.celebrate(), this.caught ? 900 : 500);
    }
    w.extrasReact(shooterTeamGood ? shooterSide : other);
    this.phase = 'react'; this.phaseT = 0;
    this.hud.action(null);
    this.keeperReticle.visible = false;
    if (c.feedback && this.shotInfo) {
      const s = this.shotInfo;
      const sweet = [STYLES[s.style].sweet[0], STYLES[s.style].sweet[1] + this.mods.sweetTop];
      this.hud.feedback([
        ['Result', o.toUpperCase()],
        ['Shot type', STYLES[s.style].label],
        ['Power', `${Math.round(s.power * 100)}%${s.power >= sweet[0] && s.power <= sweet[1] ? ' ✓' : s.power > sweet[1] ? ' (over)' : ' (under)'}`],
        ['Ball speed', `${speedKmh} km/h`],
        ['Accuracy', s.intended ? `${Math.max(0, Math.round(100 - s.error * 60))}%` : '—'],
        ['Miss distance', s.intended ? `${(s.error * 100).toFixed(0)} cm` : '—'],
        ['Timing', this.timingLabel ?? 'Not used'],
      ]);
    }
  }

  private finishFlight() {
    const w = this.world;
    const b = w.ball;
    if (this.outcome) return;
    if (b.outcomeEvent === 'goal') return this.resolve('goal');
    if (this.caught) return this.resolve('saved');
    const since = w.engine.time - this.kickTime;
    const away = b.vel.z > 0.3 && b.pos.z > 0.8;
    const stopped = b.vel.length() < 0.8 && since > 0.8;
    const crossedOut = b.outcomeEvent === 'wide' || b.outcomeEvent === 'over';
    if (crossedOut || away || stopped || since > 3.5) {
      if (b.touchedKeeper) return this.resolve('saved');
      if (this.firstWood) return this.resolve(this.firstWood);
      return this.resolve('missed');
    }
  }

  private wantSkip() {
    const s = this.input.wasPressed('skip') || this.input.wasPressed('confirm') || this.input.clicked;
    return s;
  }

  // ───────────────────────── update ─────────────────────────
  update(dt: number) {
    const w = this.world, inp = this.input;
    this.t += dt; this.phaseT += dt;
    if (this.phase === 'replay') {
      w.engine.timeScale = 1;
      const going = this.replay.update(dt);
      (w.engine.grade.uniforms.uSlowmo as any).value = damp((w.engine.grade.uniforms.uSlowmo as any).value, 1, 6, dt);
      w.stadium?.update(dt * 0.35, w.engine.time);
      w.director.update(dt);
      if (!going || this.wantSkip()) this.end();
      return;
    }
    (w.engine.grade.uniforms.uSlowmo as any).value = damp((w.engine.grade.uniforms.uSlowmo as any).value, 0, 6, dt);
    const live = this.camLive;
    this.hud.camButton(live);
    if (live && inp.wasPressed('camera')) this.cycleCamera();

    // actors
    w.taker.update(dt);
    const ballVisible = this.phase === 'flight' || this.phase === 'react' ? w.ball.pos : w.ball.pos;
    if (this.cfg.keeperEnabled) {
      if (this.phase === 'aim' || this.phase === 'aiWait' || this.phase === 'run' || this.phase === 'intro') w.keeper.updatePreKick(dt, w.taker.state === 'running' || w.taker.state === 'kicking' ? w.taker.approach : 0);
      w.keeper.update(dt, ballVisible);
      w.ball.colliders = this.wall ? [...w.keeper.colliders, ...this.wall.colliders] : w.keeper.colliders;
    } else if (this.wall) w.ball.colliders = this.wall.colliders;
    this.wall?.update(dt);
    w.ball.update(dt);
    this.replay.record(dt);

    // ball events → audio/camera
    for (const e of w.ball.drain()) {
      if (e.type === 'post' || e.type === 'bar') {
        Audio.post(e.speed); w.director.impact(0.6);
        if (this.cfg.userRole !== 'watch') haptic('heavy');
        if (!this.firstWood) this.firstWood = e.type === 'bar' ? 'crossbar' : 'post';
        if (!w.ball.outcomeEvent) Audio.ooh();
      } else if (e.type === 'keeper') { Audio.glove(e.speed); w.director.impact(0.3); if (this.isKeeper) haptic('medium'); }
      else if (e.type === 'net') Audio.netHit(e.speed);
      else if (e.type === 'bounce' || e.type === 'board') Audio.thud(Math.min(0.5, e.speed / 20));
    }

    switch (this.phase) {
      case 'intro': this.updateIntro(); break;
      case 'aim': this.updateAim(dt); break;
      case 'aiWait':
        this.updateKeeperInput(dt);
        if (this.phaseT > PACE[Store.settings.pace].ai[this.cfg.decisive ? 1 : 0]) this.beginRun(this.aiPlan!.style);
        break;
      case 'run':
        this.updateKeeperInput(dt);
        if (this.isShooter && (inp.wasPressed('shoot') || inp.clicked) && this.timingPress === null) {
          this.timingPress = -w.taker.timeToContact;
        }
        this.keeperAI?.update(w.engine.time, w.ball.pos, w.ball.vel, w.ball.spin, w.taker.timeToContact);
        break;
      case 'flight':
        this.updateKeeperInput(dt);
        this.standTallReflex();
        if (this.isShooter && (inp.wasPressed('shoot') || inp.clicked) && this.timingPress === null && w.engine.time - this.kickTime < 0.3) {
          // late press after contact (already struck) — counts for feedback only
        }
        this.keeperAI?.update(w.engine.time, w.ball.pos, w.ball.vel, w.ball.spin, -1);
        this.finishFlight();
        break;
      case 'react': {
        if (this.phaseT > 0.35 && this.phaseT < 0.5 && !this.skipLatch) { this.camReaction(); this.skipLatch = true; }
        this.hud.skip(this.phaseT > 0.8);
        const dur = PACE[Store.settings.pace].react[this.cfg.decisive ? 1 : 0];
        if (this.phaseT > dur || (this.phaseT > 0.8 && this.wantSkip())) this.startReplayOrEnd();
        break;
      }
    }
  }

  private updateIntro() {
    const w = this.world, tk = w.taker;
    if (this.phaseT > 0.6 && this.wantSkip()) {
      tk.setAtMark(); w.ball.attached = null; w.ball.place(this.spot.clone());
      return this.startAimPhase();
    }
    if (this.introStep === 0 && tk.state === 'placing') {
      this.introStep = 1;
      w.ball.attached = null;
      setTimeout(() => { if (this.phase === 'intro') w.ball.place(this.spot.clone()); }, 450);
    }
    if (this.introStep === 1 && tk.state === 'backing') {
      this.introStep = 2;
      this.camKeeperClose();
      const gk = this.cfg.keeperTeam.keeper, ga = attrsOf(gk), gAge = ageOf(gk);
      this.hud.intro('Goalkeeper', this.cfg.keeperEnabled ? gk.name : '', this.cfg.keeperEnabled ? `${gAge} · ${AGE_LABEL[ageBand(gAge)]} · ${PERSONALITY_INFO[gk.personality].label} · ${overall(ga)} OVR` : '');
      if (!this.cfg.keeperEnabled) this.hud.intro(null);
    }
    if (this.introStep === 2 && tk.state === 'waiting') {
      this.introStep = 3;
      this.camTakerFace();
      this.hud.intro(this.cfg.decisive ? 'This could decide it' : null, this.cfg.decisive ? c(this.cfg.shooter.name) : '');
      this.phaseT = 0;
    }
    if (this.introStep === 3 && this.phaseT > 1.6) this.startAimPhase();
    function c(s: string) { return s; }
  }

  private pointerOnGoal(z = GOAL.goalPlaneZ): THREE.Vector2 | null {
    const cam = this.world.engine.camera;
    this.raycaster.setFromCamera(new THREE.Vector2(this.input.mouse.x, this.input.mouse.y), cam);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, p)) return null;
    return new THREE.Vector2(clamp(p.x, -5.5, 5.5), clamp(p.y, 0.1, 3.8));
  }

  private updateAim(dt: number) {
    const inp = this.input, c = this.cfg;
    if (!this.locked) {
      // aim: mouse or keyboard
      const kx = (inp.isHeld('right') ? 1 : 0) - (inp.isHeld('left') ? 1 : 0), ky = (inp.isHeld('up') ? 1 : 0) - (inp.isHeld('down') ? 1 : 0);
      if (kx || ky) { this.kbAim = true; this.aimPt.x = clamp(this.aimPt.x + kx * dt * 3.2, -5, 5); this.aimPt.y = clamp(this.aimPt.y + ky * dt * 2.2, 0.1, 3.6); }
      else if (inp.mouse.inside && !this.kbAim) { const p = this.pointerOnGoal(); if (p) this.aimPt.lerp(p, 1 - Math.exp(-18 * dt * Store.settings.mouseSensitivity)); }
      if (inp.mouse.inside && this.kbAim && (Math.abs(inp.mouse.x) > 0)) { /* keep keyboard until mouse moves */ }
      // style & curve
      if (!c.forcedStyle) {
        const map: [any, ShotStyle][] = [['style1', 'normal'], ['style2', 'power'], ['style3', 'placed'], ['style4', 'chip'], ['style5', 'panenka']];
        for (const [a, s] of map) if (inp.wasPressed(a)) { this.style = s; this.hud.setStyle(s, this.mods.sweetTop); Audio.ui('move'); }
      }
      if (this.style !== 'panenka') {
        if (inp.isHeld('curveL')) this.curve = clamp(this.curve - dt * 1.6, -1, 1);
        if (inp.isHeld('curveR')) this.curve = clamp(this.curve + dt * 1.6, -1, 1);
        if (inp.wheel) this.curve = clamp(this.curve + inp.wheel * 0.12, -1, 1);
      } else this.curve = 0;
      this.hud.setCurve(this.curve);
      if (c.mindGames && c.keeperEnabled && !c.freeKick) { if (inp.wasPressed('lookL')) this.setGlance(-1); if (inp.wasPressed('lookR')) this.setGlance(1); }
      if (Store.settings.aimAssist) inFrame(this.aimPt);
      // charge: hold & release, or tap to start the bar and tap again to lock it
      const tapMode = Store.settings.powerMode === 'tap';
      const pressedNow = inp.wasPressed('shoot') || inp.mousePressed;
      const pressing = inp.isHeld('shoot') || inp.mouse.down;
      if (!this.charging && pressedNow) { this.charging = true; this.power = 0; this.chargeT = this.t; this.sweetTicked = false; }
      else if (this.charging) {
        const lock = tapMode ? pressedNow && this.t - this.chargeT > 0.1 : !pressing;
        if (!lock) {
          this.power = Math.min(1, this.power + dt / 1.15);
          if (this.t - this.lastCharge > 0.08) { Audio.charge(this.power); this.lastCharge = this.t; }
          if (!this.sweetTicked && this.power >= STYLES[this.style].sweet[0]) { this.sweetTicked = true; haptic('tick'); }
        } else {
          // lock the shot
          const target = this.aimPt.clone().add(this.sway);
          if (Store.settings.aimAssist) inFrame(target);
          this.clearPath();
          this.locked = { target, power: Math.max(0.05, this.power), style: this.style, curve: this.curve };
          this.hud.setPower(this.power, true);
          this.beginRun(this.style);
          return;
        }
        this.hud.setPower(this.power);
      }
    }
    // pressure sway (composure): reticle drifts in tense moments
    const assist = Store.settings.aimAssist;
    const amp = (c.pressure * (1 - this.mods.composure * 0.7) * 0.32 * this.mods.swayScale + 0.02) * (assist ? 0.4 : 1);
    this.sway.set(Math.sin(this.t * 1.7) * amp + Math.sin(this.t * 3.1) * amp * 0.4, Math.cos(this.t * 1.3) * amp * 0.6);
    const shown = this.aimPt.clone().add(this.sway);
    if (assist) inFrame(shown);
    this.reticle.position.set(shown.x, shown.y, 0.05);
    // never let the Keeper's File hide where you are aiming
    const sp = this.scratchV.set(shown.x, shown.y, GOAL.goalPlaneZ).project(this.world.engine.camera);
    this.hud.mindAvoid(((sp.x + 1) / 2) * innerWidth, ((1 - sp.y) / 2) * innerHeight);
    if (!this.locked && Store.settings.showTrajectory) { this.pathT -= dt; if (this.pathT <= 0) { this.pathT = 0.15; this.drawPath(shown); } }
    else if (this.path) this.clearPath();
    const mo = this.mods;
    const err = shotError({ target: shown, power: this.charging ? this.power : STYLES[this.style].sweet[0], style: this.style, curve: this.curve, skill: c.shooter.skill / 100, pressure: c.pressure, composure: mo.composure, errorScale: mo.err[this.style], sweetTop: mo.sweetTop, overLift: mo.overLift });
    this.errRing.scale.set(Math.max(0.15, err.sigma * 1.3), Math.max(0.12, err.sigma * 0.95 + err.lift * 0.3), 1);
    (this.errRing.material as THREE.MeshBasicMaterial).color.set(err.sigma > 0.55 ? tone.bad : err.sigma > 0.32 ? tone.warn : tone.good);
  }

  /** Shot path preview: where a clean strike with the current aim, power, style and curve would travel. */
  private drawPath(target: THREE.Vector2) {
    const c = this.cfg, st = STYLES[this.style];
    const power = this.charging ? Math.max(this.power, 0.05) : (st.sweet[0] + st.sweet[1]) / 2;
    const origin = this.spot.clone();
    const mo = this.mods;
    const shot = computeShot(origin, { target: target.clone(), power, style: this.style, curve: this.curve, skill: c.shooter.skill / 100, pressure: 0, composure: 1, errorScale: 0, loft: !!c.freeKick, speedScale: mo.speed[this.style], sweetTop: mo.sweetTop, curlScale: mo.curl }, true);
    const pts = tracePath(origin, shot.vel, shot.spin, 1 / 45).filter((p) => p.distanceTo(origin) > 0.45);
    if (pts.length < 2) { this.clearPath(); return; }
    const pos = new Float32Array(pts.length * 3), col = new Float32Array(pts.length * 3);
    const a = new THREE.Color('#ffffff'), b = new THREE.Color('#f5c518'), m = new THREE.Color();
    pts.forEach((p, i) => { pos.set([p.x, p.y, p.z], i * 3); m.copy(a).lerp(b, i / (pts.length - 1)); col.set([m.r, m.g, m.b], i * 3); });
    if (!this.path) {
      this.path = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.15, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true }));
      this.path.renderOrder = 998;
      this.path.frustumCulled = false;
      this.world.root.add(this.path);
    }
    const g = this.path.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
  }
  private clearPath() {
    if (!this.path) return;
    this.world.root.remove(this.path);
    this.path.geometry.dispose(); (this.path.material as THREE.Material).dispose();
    this.path = null;
  }

  /** You in goal: move along the line, dive by direction (swipe, arrows, numpad, right stick or a mouse click), or stand tall. */
  private updateKeeperInput(dt: number) {
    if (!this.isKeeper) return;
    const inp = this.input, kp = this.world.keeper;
    if (kp.state !== 'ready') { this.keeperReticle.visible = false; return; }
    // ── move along the line (in this view screen right is world -x) ──
    if (!this.standTall) {
      const keys = (inp.keyHeld('KeyD') ? 1 : 0) - (inp.keyHeld('KeyA') ? 1 : 0);
      if (keys) this.moveX -= keys * KEEPER_SHUFFLE * dt;
      if (inp.pad.on && Math.abs(inp.pad.lx) > 0.22) this.moveX -= inp.pad.lx * KEEPER_SHUFFLE * dt;
      if (inp.drag) {
        if (this.dragFrom === null) this.dragFrom = this.moveX;
        this.moveX = this.dragFrom - ((inp.drag.x - inp.drag.x0) / Math.min(innerWidth, 800)) * 4;
      } else this.dragFrom = null;
      this.moveX = clamp(this.moveX, -KEEPER_RANGE, KEEPER_RANGE);
      kp.manualX = this.moveX;
    }
    // ── dive ──
    const Q = Math.PI / 4;
    let ang: number | null = null;
    if (inp.swipe) ang = Math.atan2(-inp.swipe.dy, inp.swipe.dx);
    const tilt = inp.keyHeld('KeyW') ? 1 : inp.keyHeld('KeyS') ? -0.75 : 0;
    if (inp.keyPressed('ArrowRight')) ang = tilt * Q;
    else if (inp.keyPressed('ArrowLeft')) ang = Math.PI - tilt * Q;
    else if (inp.keyPressed('ArrowUp')) ang = Math.PI / 2;
    else if (inp.keyPressed('ArrowDown')) ang = -Math.PI / 2;
    const numpad: [string, number][] = [['Numpad7', 3 * Q], ['Numpad8', 2 * Q], ['Numpad9', Q], ['Numpad4', Math.PI], ['Numpad6', 0], ['Numpad1', -3.3 * Q], ['Numpad2', -2 * Q], ['Numpad3', -0.7 * Q]];
    for (const [code, a] of numpad) if (inp.keyPressed(code)) ang = a;
    if (inp.pad.on) {
      const m = Math.hypot(inp.pad.rx, inp.pad.ry);
      if (m > 0.75 && !this.padFlick) { this.padFlick = true; ang = Math.atan2(-inp.pad.ry, inp.pad.rx); }
      else if (m < 0.4) this.padFlick = false;
    }
    if (ang !== null) { this.humanDive(diveTarget(kp.x, ang)); return; }
    // mouse: the blue ring follows the pointer; click to dive that way
    const mouse = inp.lastDevice === 'kbm' && inp.mouse.inside;
    if (mouse) {
      const p = this.pointerOnGoal(this.keeperReticle.position.z);
      if (p) this.keeperReticle.position.set(p.x, p.y, this.keeperReticle.position.z);
      if (inp.mousePressed) { this.humanDive(screenDiveTarget(inp.mouse.x, inp.mouse.y)); return; }
    }
    this.keeperReticle.visible = mouse && !this.standTall;
    // stand tall and react: tap, Space, A or numpad 5
    if (inp.tap || inp.wasPressed('shoot') || inp.keyPressed('Numpad5')) this.setStandTall();
  }

  /** Seconds from the strike: negative = before it. Before the run-up starts it is simply "very early". */
  private strikeOffset() {
    const w = this.world;
    if (this.kickTime >= 0) return w.engine.time - this.kickTime;
    const t = w.taker.timeToContact;
    return this.phase === 'run' && t >= 0 ? -t : -5;
  }

  private humanDive(t: { x: number; y: number }) {
    const w = this.world, kp = w.keeper;
    const off = this.strikeOffset();
    const timed = off >= TIMED[0] && off <= TIMED[1];
    const standX = kp.x;
    kp.diveTo(t, w.engine.time, timed ? 1.1 : 1);
    if (kp.state === 'ready') return; // could not dive
    this.standTall = false;
    this.kInput = { action: kp.state === 'jump' ? 'jump' : kp.state === 'block' ? 'block' : 'dive', at: off, standX, timing: null };
    this.keeperReticle.visible = false;
    this.hud.hint(null);
    Audio.ui('move');
    // after the strike you are reacting to what you saw: say so now (earlier dives are judged at the strike)
    if (off > TIMED[1]) { this.kInput.timing = 'Reaction'; this.hud.timing('Reaction dive', '#cfd6e4'); }
  }

  private setStandTall() {
    if (this.standTall) return;
    const kp = this.world.keeper;
    this.standTall = true;
    kp.manualX = kp.x; // set your feet
    this.kInput = { action: 'react', at: this.strikeOffset(), standX: kp.x, timing: 'Stood tall' };
    this.hud.timing('Standing tall', '#9fe8ff');
    this.hud.hint(null);
    this.keeperReticle.visible = false;
  }

  /** You stood tall: after a reflex delay your keeper goes for anything he can still reach. */
  private standTallReflex() {
    const w = this.world, kp = w.keeper;
    if (!this.isKeeper || !this.standTall || this.reacted || this.kickTime < 0 || kp.state !== 'ready') return;
    if (w.engine.time - this.kickTime < HUMAN_REACT) return;
    this.reacted = true;
    const pred = simulateToPlane(w.ball.pos, w.ball.vel, w.ball.spin, kp.z);
    if (!pred || Math.abs(pred.x) > GOAL.halfWidth + 0.4 || pred.y > GOAL.height + 0.3) return; // going wide or over
    if (Math.abs(pred.x - kp.x) > this.mods.gkReactRange) return; // out of reach: beaten (Goalkeeping widens the range a little)
    kp.diveTo({ x: pred.x + gauss() * 0.12, y: Math.max(0.1, pred.y + gauss() * 0.1) }, w.engine.time);
  }

  /** At the strike: judge the timing of a dive you already made. */
  private keeperTimingAtStrike() {
    const kp = this.world.keeper;
    if (kp.diveStartTime < 0 || this.kInput.action === 'react' || this.kInput.at === null) return;
    const off = this.kInput.at;
    if (this.takerSwitched) { this.kInput.timing = 'Read'; this.hud.timing('Too early: the taker saw you go', tone.bad); }
    else if (off >= TIMED[0]) { this.kInput.timing = 'Timed'; this.hud.timing('Timed dive', tone.good); }
    else { this.kInput.timing = 'Early'; this.hud.timing('Early guess', '#f5c518'); }
  }

  private startReplayOrEnd() {
    this.hud.clearBanner();
    this.hud.skip(false);
    this.hud.feedback(null);
    const mode = this.cfg.replay;
    const want = mode === 'always' || (mode === 'goals' && (this.outcome === 'goal' || this.cfg.decisive)) || (mode !== 'off' && this.cfg.decisive);
    if (want && this.kickTime >= 0 && this.replay.play(Math.max(0, this.kickRecT - 1.0), this.outcomeT + 1.1, 0.32)) {
      this.phase = 'replay';
      this.camReplay();
      this.world.director.handheld = 0;
      this.hud.replay(true);
      this.hud.hideTaker();
    } else this.end();
  }

  private end() {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.hud.action(null);
    this.hud.replay(false); this.hud.skip(false); this.hud.clearBanner(); this.hud.hint(null); this.hud.feedback(null); this.hud.showAim(false);
    (this.world.engine.grade.uniforms.uSlowmo as any).value = 0;
    this.world.director.handheld = 0;
    this.world.engine.timeScale = 1;
    this.world.root.remove(this.reticle, this.keeperReticle, this.targetsGroup);
    const s = this.shotInfo;
    let targetHit: number | undefined;
    if (this.cfg.targets && this.crossing && this.outcome === 'goal') {
      targetHit = 0;
      for (const tg of this.cfg.targets) if (this.crossing.distanceTo(new THREE.Vector2(tg.x, tg.y)) < tg.r) targetHit = Math.max(targetHit, tg.points);
    }
    const kp = this.world.keeper;
    this.resolveFn({
      outcome: this.outcome ?? 'missed', style: s?.style ?? this.style, power: s?.power ?? 0, speedKmh: s ? Math.round(s.speed * 3.6) : 0,
      placement: this.crossing, intended: s?.intended ?? null, error: s?.error ?? 0, timing: this.timingLabel,
      shotSide: this.crossing ? (Math.abs(this.crossing.x) < 0.8 ? 0 : Math.sign(this.crossing.x)) : 0,
      keeperSide: kp.diveStartTime < 0 ? 0 : kp.diveSide, quality: s?.quality ?? 0,
      targetHit, caught: this.caught, glance: this.glance, keeperRead: this.keeperRead,
      freeKick: !!this.cfg.freeKick, blocked: this.wallHit && !this.keeperTouched, distance: Math.round(Math.hypot(this.spot.x, this.spot.z)),
      keeperInput: this.isKeeper ? { ...this.kInput, standX: this.kInput.action === 'none' ? kp.x : this.kInput.standX } : undefined,
    });
    if (this.isKeeper) Store.data.keeperKicks = (Store.data.keeperKicks ?? 0) + 1;
    this.wall?.dispose(); this.wall = null;
  }

  dispose() {
    this.clearPath();
    // the aiming rings and target markers are made for each kick: free their GPU buffers too
    for (const g of [this.reticle, this.keeperReticle, this.targetsGroup]) g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    });
    this.hud.mind(null); this.hud.onLook = undefined;
    this.world.taker.look = 0;
    Audio.heartbeat(0); this.hud.pressure(null);
    this.wall?.dispose(); this.wall = null;
    this.world.root.remove(this.reticle, this.keeperReticle, this.targetsGroup);
    this.world.engine.timeScale = 1;
  }
}
