/** Every sound is synthesised on the spot: no files to load, and nothing borrowed. */
import { attach, setMusic } from './music'
let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null
let volume = 0.6, music = 0
let last: Record<string, number> = {}

export const setVolume = (v: number, m: number) => { volume = v; music = m; if (master) master.gain.value = v * 0.5; setMusic(m) }
/** browsers only allow sound after a touch or a key */
export function wake() {
  if (volume <= 0 && music <= 0) return
  if (!ctx) {
    try {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = volume * 0.5
      const c = ctx.createDynamicsCompressor()
      master.connect(c); c.connect(ctx.destination)
      attach(ctx, c)
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    } catch { ctx = null }
  }
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {})
}
/** nothing should be heard from a page nobody is looking at */
export function hush(hidden: boolean) { if (!ctx) return; if (hidden) void ctx.suspend().catch(() => {}); else void ctx.resume().catch(() => {}) }
const env = (t: number, a: number, peak: number, d: number) => { const g = ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(master!); return g }
function tone(f: number, at: number, d: number, peak: number, type: OscillatorType = 'sine', to?: number, a = 0.004) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator()
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d)
  o.connect(env(t, a, peak, d)); o.start(t); o.stop(t + a + d + 0.05)
}
function hiss(f: number, q: number, at: number, d: number, peak: number, type: BiquadFilterType = 'bandpass', to?: number, a = 0.002) {
  const t = ctx!.currentTime + at, s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter()
  s.buffer = noise; s.playbackRate.value = 0.9 + Math.random() * 0.2; b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = q; if (to) b.frequency.exponentialRampToValueAtTime(to, t + d)
  s.connect(b); b.connect(env(t, a, peak, d)); s.start(t, Math.random() * 0.4); s.stop(t + a + d + 0.05)
}
const bell = (f: number, at: number, d: number, p: number) => { tone(f, at, d, p); tone(f * 2.76, at, d * 0.5, p * 0.3); tone(f * 5.4, at, d * 0.25, p * 0.12) }
const v = () => 0.94 + Math.random() * 0.12
const S: Record<string, () => void> = {
  tap: () => tone(620, 0, 0.05, 0.1, 'triangle', 420),
  chop: () => { hiss(900 * v(), 1.4, 0, 0.07, 0.5); tone(150 * v(), 0, 0.12, 0.45, 'triangle', 80) },
  mine: () => { bell(1500 * v(), 0, 0.22, 0.14); hiss(3200, 2, 0, 0.04, 0.35) },
  splash: () => { hiss(700, 0.8, 0, 0.3, 0.3, 'bandpass', 1800, 0.03); tone(420 * v(), 0.05, 0.12, 0.1, 'sine', 760) },
  rustle: () => { hiss(2600 * v(), 0.7, 0, 0.12, 0.16, 'highpass', undefined, 0.03); hiss(3400, 0.7, 0.1, 0.1, 0.12, 'highpass', undefined, 0.02) },
  coins: () => { for (let i = 0; i < 3; i++) bell(2100 * v() + i * 260, i * 0.045, 0.16, 0.08) },
  fire: () => { hiss(500, 0.5, 0, 0.35, 0.22, 'lowpass', 1600, 0.05); hiss(3000, 4, 0.08, 0.03, 0.2) },
  sizzle: () => hiss(4200, 0.8, 0, 0.4, 0.13, 'highpass', undefined, 0.05),
  anvil: () => { bell(980 * v(), 0, 0.5, 0.2); hiss(2400, 1.2, 0, 0.05, 0.4) },
  craft: () => { hiss(1500 * v(), 2, 0, 0.05, 0.25); hiss(1700 * v(), 2, 0.12, 0.05, 0.22) },
  brew: () => { for (let i = 0; i < 4; i++) tone(260 + Math.random() * 240, i * 0.07, 0.07, 0.12, 'sine', 640) },
  rune: () => { tone(330, 0, 0.5, 0.1, 'sine', 990, 0.06); bell(1320, 0.1, 0.5, 0.07) },
  dig: () => { hiss(600 * v(), 0.8, 0, 0.14, 0.35, 'lowpass', undefined, 0.02) },
  hit: () => { hiss(1300 * v(), 1, 0, 0.07, 0.45); tone(190 * v(), 0, 0.1, 0.3, 'square', 70) },
  crit: () => { hiss(1900, 1, 0, 0.12, 0.6); tone(240, 0, 0.2, 0.4, 'sawtooth', 60); bell(1800, 0.02, 0.2, 0.08) },
  hurt: () => { tone(130 * v(), 0, 0.16, 0.35, 'triangle', 60); hiss(420, 0.8, 0, 0.09, 0.35) },
  miss: () => hiss(1500, 0.7, 0, 0.12, 0.1, 'bandpass', 500, 0.02),
  special: () => { hiss(500, 1, 0, 0.3, 0.4, 'bandpass', 3600, 0.08); tone(110, 0.1, 0.35, 0.4, 'sawtooth', 50); bell(880, 0.12, 0.5, 0.1) },
  warn: () => { tone(220, 0, 0.18, 0.2, 'square', 200); tone(220, 0.22, 0.18, 0.2, 'square', 200) },
  block: () => { bell(620, 0, 0.3, 0.2); hiss(1800, 2, 0, 0.05, 0.4) },
  eat: () => { hiss(1000, 1.4, 0, 0.05, 0.25); hiss(900, 1.4, 0.1, 0.05, 0.22) },
  open: () => { hiss(300, 0.8, 0, 0.18, 0.3, 'lowpass', 900, 0.03); [523, 659, 784].forEach((f, i) => bell(f, 0.14 + i * 0.07, 0.5, 0.09)) },
  level: () => { [392, 523, 659, 784, 1047].forEach((f, i) => { bell(f, i * 0.085, 0.8, 0.13); tone(f / 2, i * 0.085, 0.4, 0.06, 'triangle') }) },
  mastery: () => { [659, 880].forEach((f, i) => bell(f, i * 0.08, 0.4, 0.07)) },
  star: () => { [1568, 2093, 2637, 3136].forEach((f, i) => bell(f, i * 0.06, 1.1, 0.05)); hiss(5000, 0.8, 0, 0.9, 0.05, 'highpass', 9000, 0.15) },
  boss: () => { tone(55, 0, 1.6, 0.5, 'sawtooth', 41, 0.02); tone(82, 0, 1.4, 0.25, 'triangle', 55, 0.02); hiss(180, 0.7, 0, 1.1, 0.5, 'lowpass', 60, 0.01); tone(110, 0.32, 1.1, 0.2, 'square', 73, 0.05) },
  rare: () => { [523, 784, 1047, 1568, 2093].forEach((f, i) => bell(f, i * 0.07, 1.4, 0.12)); tone(131, 0, 1.2, 0.18, 'triangle', undefined, 0.05); hiss(6000, 0.6, 0.1, 1, 0.05, 'highpass', undefined, 0.3) },
  quest: () => { [440, 554, 659, 880].forEach((f, i) => bell(f, i * 0.12, 0.9, 0.12)); [220, 277, 330].forEach((f) => tone(f, 0.36, 1.2, 0.06, 'triangle', undefined, 0.1)) },
  death: () => { [220, 196, 165, 110].forEach((f, i) => tone(f, i * 0.2, 0.6, 0.16, 'triangle')) },
  bad: () => { tone(200, 0, 0.1, 0.12, 'square', 160) },
}
export type Sfx = keyof typeof S
export function play(name: string, gap = 40) {
  if (!ctx || volume <= 0 || document.hidden || ctx.state !== 'running') return
  const now = performance.now()
  if (now - (last[name] ?? 0) < gap) return
  last[name] = now
  try { S[name]?.() } catch { /* a dropped sound is not worth stopping for */ }
}
export const SKILL_SOUND: Record<string, string> = { woodcutting: 'chop', mining: 'mine', fishing: 'splash', foraging: 'rustle', hunter: 'rustle', archaeology: 'dig', thieving: 'coins', cartography: 'rustle', firemaking: 'fire', cooking: 'sizzle', smithing: 'anvil', fletching: 'craft', crafting: 'craft', herblore: 'brew', runecrafting: 'rune', construction: 'chop', prayer: 'rune', farming: 'dig' }
