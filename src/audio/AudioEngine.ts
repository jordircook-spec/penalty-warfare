import { Store } from '../core/Store';

/**
 * Procedural audio: every sound is synthesised at runtime (no external samples).
 * Buses: crowd, sfx, music → master. Crowd has a continuous bed whose level/brightness
 * follows match tension, plus one-shot reactions (roar, groan, "ooh", whistles, chants).
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private crowdBus!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private bed?: { gain: GainNode; filter: BiquadFilterNode; murmur: GainNode };
  private excitement = 0.3;
  private music?: { stop: () => void; kind: string };
  private chantTimer = 0;
  private started = false;
  private reverb!: ConvolverNode;

  /** Silence everything (e.g. while a full-screen ad is showing). */
  suspend() { void this.ctx?.suspend(); }
  resume() { if (this.ctx?.state === 'suspended') void this.ctx.resume(); }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.crowdBus = ctx.createGain(); this.crowdBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.connect(this.master);
    // noise buffer (pinkish)
    const len = ctx.sampleRate * 4;
    this.noise = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = this.noise.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      }
    }
    // stadium reverb impulse
    this.reverb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3) * 0.5; }
    this.reverb.buffer = ir;
    const rg = ctx.createGain(); rg.gain.value = 0.25;
    this.reverb.connect(rg).connect(this.master);
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = Store.settings;
    this.master.gain.value = s.master;
    this.crowdBus.gain.value = s.crowd;
    this.sfxBus.gain.value = s.sfx;
    this.musicBus.gain.value = s.music * 0.5;
  }

  private now() { return this.ctx!.currentTime; }
  private src(loop = false) {
    const s = this.ctx!.createBufferSource(); s.buffer = this.noise; s.loop = loop;
    s.loopStart = 0; s.playbackRate.value = 1; return s;
  }
  private env(g: GainNode, a: number, peak: number, d: number, t = this.now()) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  // ───────────────────────── crowd bed ─────────────────────────
  startCrowd() {
    if (!this.ctx || this.bed) return;
    const ctx = this.ctx;
    const s = this.src(true); s.start(0, Math.random() * 3);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0.0;
    s.connect(f).connect(g).connect(this.crowdBus);
    // murmur modulation layer
    const s2 = this.src(true); s2.start(0, Math.random() * 3); s2.playbackRate.value = 0.7;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 350; f2.Q.value = 1.2;
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.35;
    const lg = ctx.createGain(); lg.gain.value = 0.15;
    lfo.connect(lg).connect(g2.gain); lfo.start();
    s2.connect(f2).connect(g2).connect(g);
    this.bed = { gain: g, filter: f, murmur: g2 };
    this.setExcitement(this.excitement, 2);
    this.started = true;
  }
  stopCrowd() {
    if (!this.bed || !this.ctx) return;
    this.bed.gain.gain.setTargetAtTime(0, this.now(), 0.5);
    const b = this.bed; this.bed = undefined;
    setTimeout(() => b.gain.disconnect(), 3000);
  }
  /** 0 = hushed, 0.3 = normal, 1 = roaring */
  setExcitement(x: number, tc = 0.8) {
    this.excitement = x;
    if (!this.bed || !this.ctx) return;
    const t = this.now();
    this.bed.gain.gain.setTargetAtTime(0.25 + x * 0.9, t, tc);
    this.bed.filter.frequency.setTargetAtTime(450 + x * 1500, t, tc);
  }

  roar(size = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    for (const [fq, q, amp] of [[900, 0.5, 1.2], [2200, 0.8, 0.5], [400, 0.6, 0.8]] as const) {
      const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q;
      const g = ctx.createGain(); s.connect(f).connect(g).connect(this.crowdBus); g.connect(this.reverb);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(amp * size, t + 0.25); g.gain.setTargetAtTime(amp * size * 0.6, t + 0.6, 0.8); g.gain.setTargetAtTime(0.0001, t + 3.5, 1.2);
      s.start(t, Math.random() * 2); s.stop(t + 9);
    }
    this.vocal(t, [180, 240, 300], 'ahh', 1.8 * size, 3.5);
    this.setExcitement(0.9); setTimeout(() => this.setExcitement(0.4, 2), 5000);
  }
  groan() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + 2);
    const g = ctx.createGain(); s.connect(f).connect(g).connect(this.crowdBus);
    this.env(g, 0.15, 0.9, 2.2, t); s.start(t, Math.random()); s.stop(t + 3);
    this.vocal(t, [220, 165, 140], 'ooh-down', 1.4, 2.2);
  }
  ooh() {
    if (!this.ctx) return;
    this.vocal(this.now(), [200, 260, 330], 'ooh', 1.5, 1.8);
    this.setExcitement(0.7); setTimeout(() => this.setExcitement(0.35, 1.5), 2500);
  }
  /** Massed voices: detuned saws through formant filters. */
  private vocal(t: number, freqs: number[], shape: 'ahh' | 'ooh' | 'ooh-down', amp: number, dur: number) {
    const ctx = this.ctx!;
    const out = ctx.createGain(); out.connect(this.crowdBus); out.connect(this.reverb);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = shape === 'ahh' ? 800 : 450; f1.Q.value = 3;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = shape === 'ahh' ? 1250 : 900; f2.Q.value = 4;
    const mix = ctx.createGain(); mix.connect(f1).connect(out); mix.connect(f2).connect(out);
    for (const base of freqs) for (let k = 0; k < 6; k++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const fr = base * (1 + (Math.random() - 0.5) * 0.06);
      o.frequency.setValueAtTime(fr, t);
      if (shape === 'ooh') { o.frequency.linearRampToValueAtTime(fr * 1.25, t + dur * 0.4); o.frequency.linearRampToValueAtTime(fr * 0.95, t + dur); }
      if (shape === 'ooh-down') o.frequency.exponentialRampToValueAtTime(fr * 0.6, t + dur);
      if (shape === 'ahh') o.frequency.linearRampToValueAtTime(fr * 1.1, t + 0.3);
      const g = ctx.createGain(); g.gain.value = 0.02;
      o.connect(g).connect(mix); o.start(t); o.stop(t + dur + 0.5);
    }
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(amp * 0.25, t + 0.2); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  /** Rhythmic clap + chant pattern (call every frame; it self-schedules). */
  tickChant(dt: number, active: boolean) {
    if (!this.ctx || !this.started) return;
    this.chantTimer -= dt;
    if (!active || this.chantTimer > 0) return;
    this.chantTimer = 7 + Math.random() * 7;
    const t = this.now() + 0.05;
    const beat = 0.42;
    const pattern = [0, 1, 2, 4, 5, 6, 8, 9, 10, 11];
    for (const b of pattern) this.clap(t + b * beat * 0.5, 0.5);
    for (let i = 0; i < 3; i++) this.vocal(t + i * beat * 2, [150, 196], 'ahh', 0.7, beat * 1.6);
  }
  private clap(t: number, amp: number) {
    const ctx = this.ctx!;
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7;
    const g = ctx.createGain(); s.connect(f).connect(g).connect(this.crowdBus); g.connect(this.reverb);
    this.env(g, 0.005, amp, 0.12, t); s.start(t, Math.random() * 3); s.stop(t + 0.3);
  }
  fanWhistles(n = 6) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const st = t + Math.random() * 1.5, fr = 1800 + Math.random() * 1400;
      o.frequency.setValueAtTime(fr, st); o.frequency.linearRampToValueAtTime(fr * (0.8 + Math.random() * 0.4), st + 0.5);
      const g = ctx.createGain(); o.connect(g).connect(this.crowdBus);
      this.env(g, 0.03, 0.05, 0.6, st); o.start(st); o.stop(st + 0.8);
    }
  }

  // ───────────────────────── sfx ─────────────────────────
  whistle(long = false) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const dur = long ? 1.1 : 0.4;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2900;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 3150;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 28; const lg = ctx.createGain(); lg.gain.value = 180;
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.setValueAtTime(0.22, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g); g.connect(this.sfxBus); g.connect(this.reverb);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + 0.1); }
  }
  kick(power: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); g.connect(this.reverb);
    this.env(g, 0.003, 0.6 + power * 0.6, 0.18, t); o.start(t); o.stop(t + 0.3);
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1;
    const g2 = ctx.createGain(); s.connect(f).connect(g2).connect(this.sfxBus);
    this.env(g2, 0.001, 0.5 + power * 0.5, 0.06, t); s.start(t); s.stop(t + 0.15);
  }
  netHit(speed: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1500;
    const g = ctx.createGain(); s.connect(f).connect(g).connect(this.sfxBus);
    this.env(g, 0.01, Math.min(0.8, speed / 30), 0.45, t); s.start(t, Math.random()); s.stop(t + 0.6);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.2);
    const g2 = ctx.createGain(); o.connect(g2).connect(this.sfxBus); this.env(g2, 0.005, 0.3, 0.25, t); o.start(t); o.stop(t + 0.3);
  }
  post(speed: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const amp = Math.min(1, speed / 22);
    for (const [fq, a, d] of [[523, 0.3, 1.4], [1347, 0.2, 1.0], [2211, 0.15, 0.7], [3420, 0.1, 0.5], [180, 0.4, 0.4]] as const) {
      const o = ctx.createOscillator(); o.frequency.value = fq * (0.98 + Math.random() * 0.04);
      const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); g.connect(this.reverb);
      this.env(g, 0.002, a * amp, d, t); o.start(t); o.stop(t + d + 0.1);
    }
    this.kick(amp * 0.6);
  }
  glove(speed: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); this.env(g, 0.002, Math.min(0.8, speed / 25), 0.12, t); o.start(t); o.stop(t + 0.2);
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    const g2 = ctx.createGain(); s.connect(f).connect(g2).connect(this.sfxBus); this.env(g2, 0.002, 0.5, 0.08, t); s.start(t); s.stop(t + 0.15);
  }
  thud(amp = 0.4) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const s = this.src(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = ctx.createGain(); s.connect(f).connect(g).connect(this.sfxBus); this.env(g, 0.004, amp, 0.12, t); s.start(t, Math.random()); s.stop(t + 0.2);
  }
  step() { this.thud(0.12); }
  ui(kind: 'move' | 'select' | 'back' = 'move') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const o = ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(kind === 'select' ? 660 : kind === 'back' ? 330 : 880, t);
    if (kind === 'select') o.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
    const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); this.env(g, 0.002, 0.08, 0.09, t); o.start(t); o.stop(t + 0.15);
  }
  /** a bright rising arpeggio for rewards (the daily supply crate opening); gold: a longer, higher one */
  chime(gold = false) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = this.now();
    const notes = gold ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, i) => {
      const t = t0 + i * 0.075;
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); this.env(g, 0.004, 0.085, 0.4, t); o.start(t); o.stop(t + 0.55);
    });
  }
  charge(p: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = this.now();
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 300 + p * 500;
    const g = ctx.createGain(); o.connect(g).connect(this.sfxBus); this.env(g, 0.002, 0.03, 0.05, t); o.start(t); o.stop(t + 0.08);
  }

  // ───────────────────────── heartbeat (pressure) ─────────────────────────
  private hb: { timer: number; bpm: number; amp: number } | null = null;
  /** Clutch-moment heartbeat. intensity 0 stops it; 1 = racing and loud. */
  heartbeat(intensity: number) {
    if (intensity <= 0.01) { if (this.hb) { clearTimeout(this.hb.timer); this.hb = null; } return; }
    const bpm = 64 + intensity * 72, amp = 0.18 + intensity * 0.42;
    if (this.hb) { this.hb.bpm = bpm; this.hb.amp = amp; return; }
    this.hb = { timer: 0, bpm, amp };
    const beat = () => {
      if (!this.hb) return;
      if (this.ctx) { const t = this.now(); this.thump(t, this.hb.amp); this.thump(t + 0.16, this.hb.amp * 0.65); }
      this.hb.timer = window.setTimeout(beat, 60000 / this.hb.bpm);
    };
    beat();
  }
  private thump(t: number, amp: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
    const g = ctx.createGain(); o.connect(f).connect(g).connect(this.sfxBus);
    this.env(g, 0.012, amp, 0.16, t); o.start(t); o.stop(t + 0.3);
  }

  // ───────────────────────── music ─────────────────────────
  playMusic(kind: 'menu' | 'tension' | 'victory' | 'none') {
    if (!this.ctx) return;
    if (this.music?.kind === kind) return;
    this.music?.stop(); this.music = undefined;
    if (kind === 'none') return;
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(this.musicBus);
    const t0 = this.now();
    out.gain.linearRampToValueAtTime(1, t0 + 2);
    const nodes: AudioScheduledSourceNode[] = [];
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'tension' ? 500 : 1400; lp.connect(out);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.38; const fb = ctx.createGain(); fb.gain.value = 0.35;
    lp.connect(delay).connect(fb).connect(delay); delay.connect(out);
    let timer = 0;
    if (kind === 'menu') {
      // slow evolving chord progression (original)
      const prog = [[220, 277.2, 329.6, 440], [196, 246.9, 293.7, 392], [174.6, 220, 261.6, 349.2], [196, 246.9, 329.6, 392]];
      let i = 0;
      const play = () => {
        const t = this.now();
        for (const f of prog[i % prog.length]) for (const det of [-4, 4]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 4.2);
          o.connect(g).connect(lp); o.start(t); o.stop(t + 4.3); nodes.push(o);
        }
        // pulse
        for (let b = 0; b < 8; b++) {
          const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = prog[i % prog.length][0] / 2;
          const g = ctx.createGain(); const st = t + b * 0.5; g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.03, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.3);
          o.connect(g).connect(lp); o.start(st); o.stop(st + 0.35); nodes.push(o);
        }
        i++;
      };
      play(); timer = window.setInterval(play, 4000);
    } else if (kind === 'tension') {
      for (const f of [55, 82.4, 110.0, 116.5]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = 0.035; o.connect(g).connect(lp); o.start(); nodes.push(o);
      }
      lp.frequency.setValueAtTime(200, t0); lp.frequency.linearRampToValueAtTime(900, t0 + 12);
      const beat = () => {
        const t = this.now();
        for (const off of [0, 0.22]) {
          const o = ctx.createOscillator(); o.frequency.setValueAtTime(60, t + off); o.frequency.exponentialRampToValueAtTime(35, t + off + 0.15);
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + off); g.gain.exponentialRampToValueAtTime(0.5, t + off + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.2);
          o.connect(g).connect(out); o.start(t + off); o.stop(t + off + 0.25); nodes.push(o);
        }
      };
      beat(); timer = window.setInterval(beat, 900);
    } else if (kind === 'victory') {
      const t = this.now();
      const seq = [[261.6, 329.6, 392], [293.7, 370, 440], [329.6, 415.3, 493.9], [392, 493.9, 587.3, 784]];
      seq.forEach((ch, i) => ch.forEach((f) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const g = ctx.createGain(); const st = t + i * 0.32; const d = i === 3 ? 3 : 0.3;
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.05, st + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, st + d);
        o.connect(g).connect(lp); o.start(st); o.stop(st + d + 0.1); nodes.push(o);
      }));
    }
    this.music = {
      kind,
      stop: () => {
        clearInterval(timer);
        const t = this.now();
        out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 1);
        setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } }); out.disconnect(); }, 1200);
      },
    };
  }
}

export const Audio = new AudioEngine();
