import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import type { Quality } from './Store';

export type Tier = 'low' | 'medium' | 'high' | 'ultra';
const TIERS: Tier[] = ['low', 'medium', 'high', 'ultra'];
/**
 * Rendered pixels per screen point for each tier. iPhones have 3x screens: below about 1.5 pixels per point the
 * picture looks soft and jagged, so phones never go lower. Computers sit much further from the eyes.
 */
const PHONE_PR: Record<Tier, number> = { low: 1.5, medium: 1.75, high: 2, ultra: 3 };
const DESK_PR: Record<Tier, number> = { low: 1, medium: 1.25, high: 1.5, ultra: 2 };
/** multisample anti-aliasing per tier (cheap on the iPhone's tile-based GPU; also smooths hair cards) */
const MSAA: Record<Tier, number> = { low: 2, medium: 4, high: 4, ultra: 4 };
const isPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/**
 * Renders the scene into a multisampled target and copies the smoothed result into the effect chain.
 * Replaces the old SMAA post pass: sharper edges for less GPU work on phones.
 */
class SceneMsaaPass extends Pass {
  private rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private copy = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false });
  private quad = new FullScreenQuad(this.copy);
  constructor(private scene: THREE.Scene, private camera: THREE.Camera) { super(); this.needsSwap = false; }
  get samples() { return this.rt.samples; }
  set samples(n: number) { if (n !== this.rt.samples) { this.rt.dispose(); this.rt.samples = n; } }
  setSize(w: number, h: number) { this.rt.setSize(w, h); }
  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const out = this.renderToScreen ? null : read;
    renderer.setRenderTarget(this.rt.samples ? this.rt : out);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (!this.rt.samples) return;
    this.copy.uniforms.tDiffuse.value = this.rt.texture;
    renderer.setRenderTarget(out);
    this.quad.render(renderer);
  }
  dispose() { this.rt.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

/** Cinematic grade: vignette, subtle film grain, slow-motion desaturation. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.32 },
    uSlowmo: { value: 0 },
    uGrain: { value: 0.014 },
    uSat: { value: 0.9 },
    uContrast: { value: 1.06 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVignette; uniform float uSlowmo; uniform float uGrain; uniform float uSat; uniform float uContrast;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float vig = smoothstep(0.85, 0.2, length(d) * (1.0 + uVignette));
      c.rgb *= mix(1.0, vig, 0.85);
      float l0 = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(vec3(l0), c.rgb, uSat);
      c.rgb = (c.rgb - 0.18) * uContrast + 0.18;
      c.rgb = max(c.rgb, 0.0);
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(c.rgb, vec3(l) * vec3(1.02, 1.0, 0.95), uSlowmo * 0.45);
      // letterbox bars during replay
      float bar = step(abs(d.y), 0.5 - 0.06 * uSlowmo);
      c.rgb *= bar;
      c.rgb += (hash(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = c;
    }`,
};

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1200);
  composer!: EffectComposer;
  bloom!: UnrealBloomPass;
  grade!: ShaderPass;
  private scenePass!: SceneMsaaPass;
  private updaters = new Set<(dt: number, t: number) => void>();
  private last = performance.now();
  time = 0;
  timeScale = 1;
  /** last frame's real (unscaled, clamped) duration: for UI timers that must ignore slow motion */
  realDt = 0;
  /** Debug/testing only: simulation steps per rendered frame (?turbo=N). */
  turbo = Math.max(1, Math.min(8, Number(new URLSearchParams(location.search).get('turbo')) || 1));
  fps = 60;
  /** frame-rate cap: 60 (default) or 30 (battery saver) */
  fpsCap: 30 | 60 = 60;
  private quality: Quality = 'high';
  /** the concrete detail tier in use ('auto' resolves to one of these and may step down) */
  tier: Tier = 'high';
  /** dynamic resolution multiplier (auto quality only); never takes the picture below the tier's floor */
  resScale = 1;
  private lastRender = 0;
  private win = { frames: 0, time: 0, sq: 0, slow: 0, fast: 0, spikes: 0 };
  /** a step down that Auto is still judging: it is undone unless the frame rate improved */
  private trial: { before: number; n: number; undo: () => void } | null = null;
  private holdUntil = 0;
  /** seconds in a row that ran at a steady 30 fps: the browser's cap (iPhone Low Power Mode), not a slow GPU */
  private steady30 = 0;
  /** called when auto quality changes the tier or resolution (for the FPS overlay) */
  onQualityChange?: () => void;
  /** WebGL context lost / restored */
  contextLost = false;
  onContext?: (lost: boolean) => void;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.buildComposer();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    // phones can drop the GPU context (backgrounded a long time, low memory): stop drawing and wait for it to come back
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; this.onContext?.(true); });
    canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.resize(); this.onContext?.(false); });
  }

  private buildComposer() {
    this.composer = new EffectComposer(this.renderer);
    this.scenePass = new SceneMsaaPass(this.scene, this.camera);
    this.composer.addPass(this.scenePass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.6, 0.86);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }
  /** multisample anti-aliasing samples in use */
  get msaaSamples() { return this.scenePass.samples; }

  applyQuality(q: Quality) {
    this.quality = q;
    this.resScale = 1;
    this.trial = null; this.holdUntil = 0; this.steady30 = 0;
    this.win = { frames: 0, time: 0, sq: 0, slow: 0, fast: 0, spikes: 0 };
    this.setTier(q === 'auto' ? Engine.autoTier() : q);
  }
  /** Starting tier for 'auto': iPhones with 3x screens (iPhone X and later, except the XR, 11 and SE) start at High, other phones at Medium. */
  static autoTier(): Tier {
    if (isPhone()) return window.devicePixelRatio >= 3 ? 'high' : 'medium';
    const cores = navigator.hardwareConcurrency ?? 4;
    return cores >= 4 ? 'high' : 'medium';
  }
  private setTier(t: Tier) {
    this.tier = t;
    this.renderer.shadowMap.enabled = t !== 'low';
    this.bloom.enabled = t !== 'low';
    this.scenePass.samples = Math.min(MSAA[t], this.renderer.capabilities.maxSamples || 4);
    this.applyPixelRatio();
  }
  /** the tier's full pixel ratio on this screen */
  private tierPR(t = this.tier) { return Math.min(window.devicePixelRatio || 1, (isPhone() ? PHONE_PR : DESK_PR)[t]); }
  /** lowest resScale Auto may use: 1.5 pixels per point on sharp (2x/3x) screens, 1 on others */
  private minScale(t = this.tier) { const pr = this.tierPR(t); return Math.min(1, Math.min(pr, (window.devicePixelRatio || 1) >= 2 ? 1.5 : 1) / pr); }
  private applyPixelRatio() {
    this.renderer.setPixelRatio(this.tierPR() * Math.max(this.minScale(), this.resScale));
    this.resize();
    this.onQualityChange?.();
  }

  get qualityLevel() { return this.quality; }
  /** Rendered resolution as a fraction of the screen's native pixels (for the FPS overlay). */
  get renderScale() { return this.renderer.getPixelRatio() / window.devicePixelRatio; }

  /**
   * Auto quality: called once a second with the measured frame rate and frame-time jitter (ms). Lowers the
   * resolution (down to the tier's floor), then the detail tier. Every step down is a trial: if the game is no
   * faster two seconds later, the GPU was not the limit (a busy CPU, or the browser holding 30 fps) and it is undone.
   */
  private adapt(fps: number, jitter: number) {
    this.steady30 = Math.abs(fps - 30) < 1.5 && jitter < 3 ? this.steady30 + 1 : 0;
    const target = this.fpsCap === 30 || this.steady30 >= 2 ? 30 : 60;
    const w = this.win, now = performance.now();
    if (this.trial) {
      const t = this.trial;
      if (++t.n < 2) return;
      this.trial = null;
      if (fps < t.before * 1.08) { t.undo(); this.holdUntil = now + 120000; }
      return;
    }
    if (fps < target * 0.85) { w.slow++; w.fast = 0; } else if (fps > target * 0.96) { w.fast++; w.slow = 0; } else { w.slow = 0; w.fast = 0; }
    if (w.slow >= 2 && now > this.holdUntil) {
      w.slow = 0;
      const res = this.resScale, tier = this.tier, min = this.minScale();
      if (res > min + 0.001) { this.resScale = Math.max(min, res - 0.1); this.applyPixelRatio(); }
      else if (tier !== 'low' && fps < target * 0.75) {
        // keep today's sharpness on the lower tier; its own floor still applies
        const pr = this.renderer.getPixelRatio(), lower = TIERS[TIERS.indexOf(tier) - 1];
        this.resScale = Math.min(1, pr / this.tierPR(lower));
        this.setTier(lower);
      } else return;
      this.trial = { before: fps, n: 0, undo: () => { this.resScale = res; if (this.tier !== tier) this.setTier(tier); else this.applyPixelRatio(); } };
    } else if (w.fast >= 4 && this.resScale < 1) {
      w.fast = 0;
      this.resScale = Math.min(1, this.resScale + 0.05); this.applyPixelRatio();
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  onUpdate(fn: (dt: number, t: number) => void) {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.contextLost) return;
      const now = performance.now();
      // battery saver: skip display refreshes to hold ~30 fps (time keeps accumulating, so nothing slows down)
      if (this.fpsCap < 60 && now - this.lastRender < 1000 / this.fpsCap - 2) return;
      this.lastRender = now;
      const real = Math.max((now - this.last) / 1000, 1e-4);
      if (this.quality === 'auto' && !document.hidden) {
        const w = this.win;
        if (real > 0.25) w.spikes++; // loading hitches and tab switches are not the GPU's fault
        else { w.frames++; w.time += real; w.sq += real * real; }
        if (w.time >= 1) {
          const mean = w.time / w.frames, jitter = Math.sqrt(Math.max(0, w.sq / w.frames - mean * mean)) * 1000;
          if (!w.spikes) this.adapt(w.frames / w.time, jitter);
          w.frames = 0; w.time = 0; w.sq = 0; w.spikes = 0;
        }
      }
      const raw = Math.min(real, 1 / 20);
      this.last = now;
      this.fps = this.fps * 0.95 + (1 / real) * 0.05;
      this.realDt = raw;
      const dt = raw * this.timeScale;
      for (let i = 0; i < this.turbo; i++) {
        this.time += dt;
        for (const fn of this.updaters) fn(dt, this.time);
      }
      (this.grade.uniforms.uTime as any).value = now * 0.001;
      this.composer.render(raw);
    };
    loop();
  }
}
