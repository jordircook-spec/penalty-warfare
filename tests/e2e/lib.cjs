// Shared helpers for the browser tests. They drive the real built game through window.__app (exposed by main.ts).
//
// Run them against the production build:
//   npm run build && npx vite preview --port 4173      (leave running)
//   node tests/e2e/keeper.e2e.cjs
// Options: E2E_URL=http://host:port/   E2E_GPU=1 (use the real GPU instead of software WebGL)   E2E_HEADED=1
let pw;
try { pw = require('playwright'); } catch {
  console.error('These browser tests need Playwright, which is not a dependency of the game.\nInstall it once with:  npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
const URL = process.env.E2E_URL || 'http://localhost:4173/';
const SOFT_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0, passes = 0;
function check(name, ok, detail) {
  if (ok) { passes++; console.log(`ok   ${name}`); }
  else { failures++; console.log(`FAIL ${name}${detail !== undefined ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`); }
  return ok;
}
function finish() {
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

async function launch() {
  try { await fetch(URL); } catch {
    console.error(`Nothing is serving the game at ${URL}.\nBuild and serve it first:  npm run build && npx vite preview --port 4173`);
    process.exit(2);
  }
  return pw.chromium.launch({ headless: !process.env.E2E_HEADED, args: process.env.E2E_GPU ? [] : SOFT_GL });
}

/** A fresh profile with a finished first run, Low graphics and Quick pace (software WebGL manages 1-2 fps). */
async function openGame(browser, { context = {}, settings = {}, init, fresh = false, setup, ignore } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...context });
  if (setup) await setup(ctx);       // e.g. network routes
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !(ignore && ignore.test(m.text()))) errors.push(m.text()); });
  await page.addInitScript(([s, fresh]) => {
    if (!fresh && !localStorage.getItem('penalty-kings-save')) {
      localStorage.setItem('penalty-kings-save', JSON.stringify({ v: 2, settings: { quality: 'low', pace: 'quick', replays: 'off', autoFullscreen: false, ...s }, profile: { nation: 'eng', nationAsked: true }, missions: { tutorialOffered: true } }));
    }
    // test probes: every kick's result and every timing call-out
    window.__e2e = { results: [], timings: [], holdAiWait: false };
    setInterval(() => {
      const ss = window.__app?.session;
      if (ss && !ss.__e2e) {
        ss.__e2e = true;
        const f = ss.resolveFn;
        ss.resolveFn = (r) => { window.__e2e.results.push(JSON.parse(JSON.stringify(r))); f(r); };
      }
      // keep the AI taker waiting at the spot while a test acts
      if (ss && window.__e2e.holdAiWait && ss.phase === 'aiWait') ss.phaseT = 0;
      // ...and on every simulation step too: this timer alone can miss, because at turbo 6 one slow frame is
      // 0.3 s of game time and the quick pace lets the taker go after 0.7 s
      const eng = window.__app?.engine;
      if (eng && !eng.__e2eHold) {
        eng.__e2eHold = true;
        eng.onUpdate(() => {
          const s2 = window.__app.session;
          if (s2 && window.__e2e.holdAiWait && s2.phase === 'aiWait') s2.phaseT = 0;
        });
      }
    }, 25);
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('timing')) window.__e2e.timings.push(n.textContent);
    }).observe(document, { childList: true, subtree: true });
  }, [settings, fresh]);
  if (init) await page.addInitScript(init);
  await page.goto(URL);
  await page.waitForSelector(fresh ? '.nation-tile, .menu-item' : '.menu-item');
  await sleep(800);
  const wn = page.locator('.whats-new .btn');
  if (await wn.count()) await wn.click();
  return { ctx, page, errors };
}

/** Click (or tap) through Training to a drill card; drill cards start straight away. */
async function startDrill(page, name, tap = false) {
  const go = (loc) => (tap ? loc.tap() : loc.click());
  await go(page.locator('.menu-item:has-text("Training")'));
  await sleep(600);
  await go(page.locator(`.event-card:has-text("${name}")`));
}

const state = (page) => page.evaluate(() => {
  const s = window.__app.session, k = window.__app.world.keeper;
  return s ? { phase: s.phase, role: s.cfg.userRole, standTall: s.standTall, kInput: s.kInput, kx: k.x, manualX: k.manualX, kState: k.state, diveSide: k.diveSide, results: window.__e2e.results.length } : null;
});

async function waitFor(page, fn, what, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (s && fn(s)) return s;
    await sleep(120);
  }
  throw new Error(`timed out waiting for ${what}: ${JSON.stringify(await state(page))}`);
}

/** Skip intros fast and stop at the next kick in goal, with the taker held at the spot. */
async function nextKeeperKick(page) {
  await page.evaluate(() => { window.__e2e.holdAiWait = true; window.__app.engine.turbo = 6; });
  const t0 = Date.now();
  for (;;) {
    const s = await state(page);
    if (s && s.phase === 'aiWait' && s.role === 'keeper') break;
    if (Date.now() - t0 > 120000) throw new Error('no keeper kick: ' + JSON.stringify(s));
    if (s && s.phase === 'intro') await page.keyboard.press('r');
    await sleep(150);
  }
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  return state(page);
}

/** Let the taker go and play the kick out; returns its result. */
async function playOut(page) {
  const before = await page.evaluate(() => window.__e2e.results.length);
  await page.evaluate(() => { window.__e2e.holdAiWait = false; window.__app.engine.turbo = 3; });
  const s = await waitFor(page, (x) => x.results > before || x.phase === 'react' || x.phase === 'done', 'the kick to finish');
  await page.evaluate(() => { window.__app.engine.turbo = 6; });
  await page.waitForFunction((b) => window.__e2e.results.length > b, before);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  return page.evaluate(() => window.__e2e.results[window.__e2e.results.length - 1]);
}

module.exports = { pw, URL, sleep, check, finish, launch, openGame, startDrill, state, waitFor, nextKeeperKick, playOut };
