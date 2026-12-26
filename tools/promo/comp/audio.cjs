// node audio.cjs <edl.json> <out.wav>
// Renders the trailer's sound offline: the game's own sound engine (src/audio/AudioEngine.ts) plays every sound the
// capture logged at its place in the edit, with the crowd bed running under the match shots, plus the original score.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const [edlPath, OUT] = process.argv.slice(2);
const EDL = JSON.parse(fs.readFileSync(edlPath, 'utf8'));
const music = fs.readFileSync(path.join(__dirname, 'music.js'), 'utf8');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:5173/@vite/client');
  const b64 = await page.evaluate(async ({ EDL, music }) => {
    let seed = 12345;
    const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    Math.random = rand;
    // the engine's own delayed calls (e.g. the crowd settling after a roar) were logged at their real times, so its timers are not needed here
    window.setTimeout = () => 0;
    const sr = 48000, total = EDL.total / EDL.fps;
    const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: Math.ceil(total * sr), sampleRate: sr });
    window.AudioContext = function () { return ctx; };
    const { Audio } = await import('/src/audio/AudioEngine.ts');
    Audio.init();
    // the crowd bed runs under the match shots and drops away for the menus and the end card
    const crowd = Audio.crowdBus.gain, base = crowd.value;
    const matchEnd = EDL.shots.find((s) => s.layout === 'framed').from / EDL.fps;
    crowd.setValueAtTime(base, 0);
    crowd.setValueAtTime(base, matchEnd - 0.1); crowd.linearRampToValueAtTime(base * 0.35, matchEnd + 0.6);
    crowd.setValueAtTime(base * 0.35, EDL.end.from / EDL.fps); crowd.linearRampToValueAtTime(0.0001, EDL.end.from / EDL.fps + 2.5);
    // sound effects sit a little under the music between the big moments
    const mus = ctx.createGain(); mus.gain.value = 0.62; mus.connect(ctx.destination);
    // eslint-disable-next-line no-new-func
    new Function('ctx', 'out', 'cue', 'rand', music + '\nscoreTrailer(ctx, out, cue, rand);')(ctx, mus, {
      goal: EDL.hits.goal, save: EDL.hits.save, fk: EDL.hits.fk, end: EDL.hits.end, total,
      cuts: EDL.shots.filter((s) => s.layout === 'framed' && !s.soft && s.from < EDL.end.from && !Object.values(EDL.hits).some((h) => Math.abs(h - s.from / EDL.fps) < 0.01)).map((s) => s.from / EDL.fps),
      soon: (EDL.end.from + 30) / EDL.fps, slows: EDL.slows,
    }, rand);
    // schedule the game's sounds: one suspend per render quantum (128 samples)
    const q = (t) => Math.ceil((t * sr) / 128) * 128 / sr;
    const groups = new Map();
    const add = (t, fn) => { const k = q(Math.max(0, t)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(fn); };
    add(0.001, () => { Audio.startCrowd(); Audio.setExcitement(0.38, 0.5); });
    for (const e of EDL.audio) add(e.t, () => { try { Audio[e.k](...(e.a || [])); } catch (err) { console.error('sound', e.k, err.message); } });
    for (const [t, fns] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
      if (t >= total) continue;
      ctx.suspend(t).then(() => { for (const f of fns) f(); ctx.resume(); });
    }
    const buf = await ctx.startRendering();
    // 32-bit float WAV
    const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
    const ab = new ArrayBuffer(44 + n * 8), v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 8, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 2, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 8, true); v.setUint16(32, 8, true); v.setUint16(34, 32, true); w(36, 'data'); v.setUint32(40, n * 8, true);
    for (let i = 0; i < n; i++) { v.setFloat32(44 + i * 8, L[i], true); v.setFloat32(48 + i * 8, R[i], true); }
    let s = ''; const u8 = new Uint8Array(ab);
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }, { EDL, music });
  fs.writeFileSync(OUT, Buffer.from(b64, 'base64'));
  if (errs.length) console.log('PAGE ERRORS', errs);
  await browser.close();
  console.log('wrote', OUT);
})().catch((e) => { console.error('FAILED', e.stack || e.message); process.exit(1); });
