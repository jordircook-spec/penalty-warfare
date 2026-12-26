import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import { Stadium, disposeTree } from '../stadium/Stadium';
import { stadium as stadiumDef } from '../data/stadiums';
import type { StadiumId, TeamDef } from '../data/types';
import { Ball } from '../ball/Ball';
import { Taker } from '../player/Taker';
import { Keeper } from '../goalkeeper/Keeper';
import { Humanoid } from '../player/Humanoid';
import { CharacterAsset } from '../player/CharacterAsset';
import { Animator } from '../animation/Animator';
import * as C from '../animation/clips';
import { PENALTY_SPOT } from '../physics/constants';
import { CameraDirector } from '../camera/CameraDirector';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

interface Extra { model: Humanoid; anim: Animator; base: THREE.Vector3; team: 0 | 1; }

/** Owns the 3D scene for a match: stadium, ball, the active taker and keeper, plus background people. */
export class World {
  stadium: Stadium | null = null;
  ball!: Ball;
  taker = new Taker();
  keeper = new Keeper();
  director: CameraDirector;
  extras: Extra[] = [];
  referee?: { model: Humanoid; anim: Animator };
  root = new THREE.Group();
  private envRT?: THREE.WebGLRenderTarget;
  stadiumId: StadiumId | null = null;
  paused = false;

  constructor(public engine: Engine) {
    engine.scene.add(this.root);
    this.director = new CameraDirector(engine.camera);
    this.root.add(this.taker.model.root, this.keeper.model.root);
    const fill = new THREE.PointLight('#fff1e0', 2.2, 9, 1.6);
    engine.camera.add(fill);
    fill.position.set(0.4, 0.6, 0.5);
    engine.scene.add(engine.camera);
    // detailed players: near or light version by how much of the screen each one fills
    if (CharacterAsset.active) engine.onUpdate(() => CharacterAsset.updateLods(engine.camera, engine.tier));
    this.keeper.onSound = (n) => { if (n === 'land') Audio.thud(0.5); else if (n === 'step') Audio.step(); };
    this.taker.onFoot = () => Audio.step();
  }

  /** (Re)build the stadium. Returns a promise so the loading screen can update. */
  async load(id: StadiumId, home: TeamDef, away: TeamDef) {
    if (this.stadium) { this.root.remove(this.stadium.group); this.stadium.dispose(); this.stadium = null; }
    if (this.ball) { this.root.remove(this.ball.mesh, this.ball.shadowBlob, this.ball.trail); [this.ball.mesh, this.ball.shadowBlob, this.ball.trail].forEach(disposeTree); }
    await tick();
    const def = stadiumDef(id);
    this.stadium = new Stadium({ def, homeColor: home.kit.primary, awayColor: away.kit.primary, quality: this.engine.tier });
    this.stadiumId = id;
    this.root.add(this.stadium.group);
    const fogCol = def.time === 'day' ? '#a9c4e0' : def.time === 'dusk' ? '#4a3a4a' : '#05070f';
    this.engine.scene.fog = new THREE.Fog(fogCol, 140, 700);
    await tick();
    this.ball = new Ball(this.stadium.net);
    this.ball.boardZ = this.stadium.boardZ;
    this.root.add(this.ball.mesh, this.ball.shadowBlob, this.ball.trail);
    this.ball.place(new THREE.Vector3(0, 0.11, PENALTY_SPOT));
    this.buildExtras(home, away, def.kind === 'street');
    await tick();
    this.buildEnv();
    this.engine.bloom.strength = def.time === 'day' ? 0.25 : def.kind === 'street' ? 0.7 : 0.5;
    this.engine.renderer.toneMappingExposure = def.time === 'day' ? 0.95 : 1.05;
  }

  private buildEnv() {
    const r = this.engine.renderer;
    const pm = new THREE.PMREMGenerator(r);
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(0.5, 800, cubeRT);
    cc.position.set(0, 6, 20);
    const hidden = [this.taker.model.root, this.keeper.model.root];
    hidden.forEach((h) => (h.visible = false));
    cc.update(r, this.engine.scene);
    hidden.forEach((h) => (h.visible = true));
    this.envRT?.dispose();
    this.envRT = pm.fromCubemap(cubeRT.texture);
    this.engine.scene.environment = this.envRT.texture;
    (this.engine.scene as any).environmentIntensity = 0.6;
    cubeRT.dispose(); pm.dispose();
  }

  private buildExtras(home: TeamDef, away: TeamDef, street: boolean) {
    for (const e of this.extras) { this.root.remove(e.model.root); disposeTree(e.model.root); }
    if (this.referee) { this.root.remove(this.referee.model.root); disposeTree(this.referee.model.root); }
    this.extras = [];
    const q = this.engine.tier;
    const per = q === 'low' ? 2 : q === 'medium' ? 3 : 4;
    const cz = street ? 30 : 52.5;
    [home, away].forEach((team, ti) => {
      for (let i = 0; i < per; i++) {
        const p = team.takers[(i + 1) % team.takers.length];
        const m = new Humanoid(false);
        m.setLook(p.look);
        m.setKit(team.kit, p.number, team.badge, p.name.split(' ').pop());
        const x = (ti === 0 ? -1 : 1) * (1.2 + i * 0.75);
        const base = new THREE.Vector3(x, 0, cz);
        m.root.position.copy(base);
        m.root.rotation.y = Math.PI;
        const anim = new Animator(m);
        anim.play(i % 2 ? C.idle : C.handsOnHips, { fade: 0, at: Math.random() * 3 });
        // arms around each other: simple shoulder raise
        this.root.add(m.root);
        this.extras.push({ model: m, anim, base, team: ti as 0 | 1 });
      }
    });
    const ref = new Humanoid(false);
    ref.setLook({ skin: '#c68a62', hair: 'buzz', hairColor: '#141010', beard: false, boots: '#111', gloves: '#fff', height: 1, build: 1 });
    ref.setKit({ primary: '#1a1a1a', secondary: '#f5c518', pattern: 'plain', shorts: '#111111', socks: '#111111' }, 0, null);
    ref.root.position.set(-9.5, 0, 13.5);
    ref.root.rotation.y = Math.PI * 0.75;
    const ranim = new Animator(ref);
    ranim.play(C.idle, { fade: 0 });
    this.root.add(ref.root);
    this.referee = { model: ref, anim: ranim };
  }

  /** Teammate reactions in the centre circle: team 0/1 celebrate or despair. */
  extrasReact(celebrating: 0 | 1 | null) {
    for (const e of this.extras) {
      if (celebrating === null) e.anim.play(Math.random() < 0.5 ? C.idle : C.handsOnHips, { fade: 0.5 });
      else if (e.team === celebrating) e.anim.play(Math.random() < 0.5 ? C.fistPump : C.clap, { fade: 0.3, at: Math.random() });
      else e.anim.play(Math.random() < 0.6 ? C.handsOnHead : C.crouchDespair, { fade: 0.5 });
    }
  }

  update(dt: number, t: number) {
    this.stadium?.update(dt, t);
    this.director.update(dt);
    for (const e of this.extras) e.anim.update(dt);
    this.referee?.anim.update(dt);
    // only update shadow camera around the action
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0));
