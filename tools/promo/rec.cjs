// Frame-by-frame recorder for promo captures of the real game.
// Time is faked (Playwright clock): every captured frame advances game time by exactly FRAME ms,
// CSS animations are stepped on the same clock, and the game's sound calls are logged with their times
// so they can be rendered afterwards with the game's own audio code.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const FRAME = 32; // the game renders on 16 ms rAF ticks; with its 30 fps cap that is one picture every 32 ms (31.25 fps)

const SAVE = (over = {}) => {
  const day = 86400000, now = Date.UTC(2026, 11, 20);
  const hist = [58, 60, 61, 63, 64, 66, 67, 69, 70, 72, 73, 74, 76, 77].map((o, i) => ({ t: now - (13 - i) * 2 * day, o }));
  return Object.assign({
    v: 2,
    settings: { quality: 'ultra', pace: 'quick', replays: 'off', autoFullscreen: false, hints: 'off', showFps: false, aimAssist: true },
    profile: { name: 'A. Rookie', nation: 'eng', nationAsked: true,
      look: { skin: '#8d5a3b', hair: 'fade', hairColor: '#120d0b', beard: false, facial: 'stubble', boots: '#ff4d00', gloves: '#e8e8e8', height: 1.02, build: 1.04, face: 2 } },
    missions: { tutorialOffered: true, tutorialDone: true }, keeperKicks: 99,
    career: { started: true, level: 14, xp: 16500, coins: 1840, reputation: 1600,
      owned: ['boots_black', 'gloves_white', 'run_standard', 'cel_fist'], completed: [],
      stats: { taken: 248, scored: 201, missed: 25, savedAgainst: 22, facedAsKeeper: 180, savesMade: 61, shootoutsWon: 38, shootoutsPlayed: 52, tournamentWins: 4, streak: 6, bestStreak: 19, woodwork: 7, panenkas: 5 },
      skills: { v: 1, val: { FIN: 82, PLA: 78, POW: 76, TIM: 80, CMP: 74, GK: 66 }, xp: { FIN: 40, PLA: 10, POW: 70, TIM: 20, CMP: 0, GK: 30 },
        bought: { FIN: 14, PLA: 10, POW: 8, TIM: 12, CMP: 8, GK: 4 }, paid: { FIN: 20, PLA: 14, POW: 10, TIM: 16, CMP: 10, GK: 4 },
        points: 4, resets: 0, traits: ['ice', 'curl'], ovrSeen: 77, tierSeen: 'gold', hist, drill: { day: '', xp: 0 } } },
    records: { fastest: 113, biggestWin: 3, mostSaves: 5, longest: 11, perfectTimings: 64 },
  }, over);
};

async function open({ w = 432, h = 768, dpr = 2.5, mobile = true, url = 'http://localhost:5173/', save = SAVE(), seed = 7, landscape = false } = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile,
    userAgent: mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' : undefined });
  const page = await ctx.newPage();
  page.setDefaultTimeout(300000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([save, seed]) => {
    localStorage.setItem('penalty-warfare-seen-version', '1.4.0');
    localStorage.setItem('penalty-kings-save', JSON.stringify(save));
    let s = seed >>> 0;
    Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__seed = (n) => { s = n >>> 0; };
    // scripted touches are synthetic pointers, which the browser refuses to capture: let that pass quietly
    const spc = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = function (id) { try { spc.call(this, id); } catch { /* synthetic pointer */ } };
    // CSS animations follow the fake clock: each one is placed at (fake now - when it was first seen)
    window.__syncAnims = () => {
      const now = performance.now();
      for (const a of document.getAnimations()) {
        if (a.__v0 === undefined) {
          // one that has already played out (and holds its end state) is left as it is
          if (a.playState === 'finished') { a.__done = true; a.__v0 = 0; continue; }
          a.__v0 = now; a.playbackRate = 1e-4;
        }
        if (a.__done) continue;
        try { a.currentTime = (now - a.__v0); } catch { /* ignore */ }
      }
    };
  }, [save, seed]);
  await page.clock.install({ time: Date.UTC(2026, 11, 21, 19, 30) });
  await page.goto(url);
  await page.waitForSelector('.menu-item', { timeout: 300000 });
  // log the game's sound calls (dev server: the same module instance the game uses)
  await page.evaluate(async () => {
    const { Audio } = await import('/src/audio/AudioEngine.ts');
    window.__A = Audio; window.__alog = [];
    const keys = ['kick', 'netHit', 'post', 'glove', 'thud', 'whistle', 'roar', 'groan', 'ooh', 'fanWhistles', 'setExcitement', 'startCrowd', 'stopCrowd', 'playMusic', 'ui', 'charge', 'chime'];
    for (const k of keys) { const o = Audio[k].bind(Audio); Audio[k] = (...a) => { window.__alog.push({ t: performance.now(), k, a }); return o(...a); }; }
  });
  for (let i = 0; ; i++) {
    try { await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2500); break; }
    catch (e) { if (i >= 6) throw e; }
  }
  const rec = { browser, ctx, page, errors, n: 0, dir: null, frames: [], marks: {},
    async t() { return page.evaluate(() => performance.now()); },
    /** advance one frame; capture it if a folder is set */
    async frame(capture = true) {
      await page.clock.runFor(FRAME);
      if (capture && rec.dir) {
        await page.evaluate(() => window.__syncAnims());
        const f = path.join(rec.dir, String(rec.n).padStart(5, '0') + '.png');
        // DRY=1: step and draw exactly as filming does, without saving frames (a fast way to see what a seed will do)
        if (!process.env.DRY) await page.screenshot({ path: f });
        rec.frames.push({ f, t: await rec.t() }); rec.n++;
      }
    },
    async frames_(n, capture = true) { for (let i = 0; i < n; i++) await rec.frame(capture); },
    /** advance time without capturing (and without drawing, which is the slow part) */
    async skip(ms) {
      await page.evaluate(() => { const e = window.__app.engine; if (!e.__render) { e.__render = e.composer.render.bind(e.composer); e.composer.render = () => {}; } });
      // in frame-sized steps, so CSS animations that start meanwhile are picked up on time
      for (let t = 0; t < ms; t += FRAME) { await page.clock.runFor(Math.min(FRAME, ms - t)); await page.evaluate(() => window.__syncAnims()); }
      await page.evaluate(() => { const e = window.__app.engine; if (e.__render) { e.composer.render = e.__render; delete e.__render; } });
    },
    async until(fn, arg, maxMs = 60000, capture = false) {
      for (let t = 0; t < maxMs; t += FRAME) { if (await page.evaluate(fn, arg)) return true; if (capture) await rec.frame(true); else await rec.skip(FRAME); }
      throw new Error('until: timed out ' + fn.toString().slice(0, 80));
    },
    start(dir) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); rec.dir = dir; rec.n = 0; rec.frames = []; },
    async stop(extra = {}) {
      const alog = await page.evaluate(() => window.__alog);
      const t0 = rec.frames.length ? rec.frames[0].t : 0;
      fs.writeFileSync(path.join(rec.dir, 'meta.json'), JSON.stringify({ frameMs: FRAME, t0, frames: rec.frames.length, times: rec.frames.map((f) => f.t), audio: alog.filter((e) => e.t >= t0 - 200), ...extra }, null, 1));
      rec.dir = null;
    },
    async close() { await browser.close(); },
  };
  return rec;
}
module.exports = { open, SAVE, FRAME };
