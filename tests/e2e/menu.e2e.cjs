// Browser test: the main menu hub. Every tile is a real button that opens its screen, the figures on the tiles come
// from the save, the camera frames your player inside his stage on a desktop and on iPhones in both orientations,
// tapping him plays your celebration (a tap beside him does not), dragging turns the camera, the keyboard / gamepad
// start on Play, nothing overlaps or runs off small screens, and Reduce Motion stops the menu's animations.
// Run against a served build (see lib.cjs).
const { pw, sleep, check, finish, launch, openGame } = require('./lib.cjs');

const only = (process.env.E2E_ONLY || 'hub,phones,reduce').split(',');

/** A save with known figures, so the tiles can be checked against it. */
function seed() {
  const d = new Date(), id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const tie = (a, b, w) => (w ? { a, b, sa: 5, sb: 4, w } : { a, b });
  localStorage.setItem('penalty-warfare-seen-version', '1.3.0');
  localStorage.setItem('penalty-kings-save', JSON.stringify({
    v: 2,
    settings: { quality: 'low', pace: 'quick', replays: 'off', autoFullscreen: false, ...(window.__menuTestSettings || {}) },
    profile: { nation: 'eng', nationAsked: true, name: 'T. Tester', celebration: 'arms' },
    missions: { tutorialOffered: true, tutorialDone: true, progress: { first_goal: 1, win_1: 1, goals_25: 7 }, claimed: [] },
    career: { started: true, xp: 5200, coins: 1234, reputation: 820, completed: ['e1', 'e2'],
      stats: { taken: 40, scored: 30, missed: 6, savedAgainst: 4, facedAsKeeper: 20, savesMade: 6, shootoutsWon: 5, shootoutsPlayed: 8, tournamentWins: 1, streak: 2, bestStreak: 9, woodwork: 1, panenkas: 0 },
      ...(window.__menuTestCareer || {}) },
    season: { id, sp: 2500 * 3 + 1000 },
    lastQuick: { home: 'user', away: 'bra', stadium: 'grand', difficulty: 'worldclass' },
    tourneys: { career: null, cup: { name: 'Warfare Cup', userId: 'user', difficulty: 'professional', stadium: 'grand', round: 1, eliminated: false, t: Date.now(),
      rounds: [
        [tie('user', 'fra', 'user'), tie('bra', 'arg', 'bra'), tie('esp', 'ger', 'esp'), tie('por', 'ned', 'por'), tie('ita', 'bel', 'ita'), tie('cro', 'uru', 'cro'), tie('mar', 'col', 'mar'), tie('jpn', 'den', 'jpn')],
        [tie('user', 'bra'), tie('esp', 'por'), tie('ita', 'cro'), tie('mar', 'jpn')],
      ] } },
  }));
}

const tileText = (page, cls) => page.evaluate((c) => document.querySelector(`.${c}`)?.textContent ?? '', cls);
/** wait until the menu camera has finished moving in (software WebGL runs at a few frames a second) */
async function settle(page) {
  for (let i = 0; i < 120; i++) {
    if (await page.evaluate(() => window.__app.world.director.name === 'menu' && window.__app.world.director.t > 2.5)) return;
    await sleep(400);
  }
}
/** where the player's feet, middle and head are on screen, and the stage box */
const framing = (page) => page.evaluate(() => {
  const a = window.__app, cam = a.engine.camera, tk = a.world.taker, c = a.engine.renderer.domElement.getBoundingClientRect();
  const at = (y) => { const v = tk.pos.clone(); v.y = y; v.project(cam); return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height }; };
  const s = document.querySelector('.hub-stage').getBoundingClientRect();
  return { feet: at(0), mid: at(0.93), head: at(1.86), stage: { left: s.left, top: s.top, right: s.right, bottom: s.bottom, width: s.width, height: s.height } };
});
const inside = (p, r, tol) => p.x > r.left - tol * r.width && p.x < r.right + tol * r.width && p.y > r.top - tol * r.height && p.y < r.bottom + tol * r.height;
/** every control of the hub sits on screen and no two overlap */
const layout = (page) => page.evaluate(() => {
  const els = [...document.querySelectorAll('.hub .menu-item, .hub .profile-chip, .hub-coins, .hub-ticker')];
  const R = els.map((e) => ({ n: (e.className.split(' ').find((c) => c.startsWith('t-') || c.startsWith('mi-') || c.startsWith('hub-') || c === 'profile-chip')) || e.className, r: e.getBoundingClientRect() }));
  const off = R.filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.width < 20 || r.height < 20).map((x) => x.n);
  const hits = [];
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i].r, b = R[j].r;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) hits.push(`${R[i].n} × ${R[j].n}`);
  }
  return { off, hits };
});
/** visible labels whose text is cut short (an ellipsis) or spills out of its box */
const cut = (page) => page.evaluate(() => [...document.querySelectorAll('.hub .hc-name, .hub .hc-sub, .hub .t-kick, .hub .t-title, .hub .t-sub, .hub .t-theme, .hub .t-match, .hub .pm-name, .hub .pm-rank, .hub .pm-cta, .hub .hub-gear')]
  .filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className.split(' ')[0]}: ${e.textContent}`));

async function hub(browser) {
  const { ctx, page, errors } = await openGame(browser, { init: seed });
  await page.waitForSelector('.hub .t-play');
  check('the menu is a hub of 10 real buttons', (await page.locator('.menu-item').count()) === 10);
  const labels = ['Quick Play', '2 Players', 'Free Kicks', 'Tournament', 'Career', 'Season Pass', 'Missions', 'Training', 'My Player', 'Settings'];
  const dupes = [];
  for (const l of labels) { const n = await page.locator(`.menu-item:has-text("${l}")`).count(); if (n !== 1) dupes.push(`${l}: ${n}`); }
  check('each mode name is on exactly one tile', dupes.length === 0, dupes);

  // the figures come from the save
  const play = await tileText(page, 't-play');
  check('Play shows your last Quick Play setup', /BRA/.test(play) && /World Class/.test(play), play);
  const season = await tileText(page, 't-season');
  check('the Season Pass tile shows the season, the time left and your tier', /Season \d+ · \d+[dhm]/.test(season) && /3\/30/.test(season), season);
  const missions = await tileText(page, 't-missions');
  check('the Missions tile counts missions done and rewards to collect', /2 of 20 done/.test(missions) && /2 to collect/.test(missions), missions);
  const cup = await tileText(page, 't-cup');
  check('the Tournament tile shows the cup in progress', /In progress/.test(cup) && /Quarter-finals up next/.test(cup), cup);
  const career = await tileText(page, 't-career');
  check('the Career tile shows the next event and your rank', /Event 3 of 12/.test(career) && /Rising Star · 820 reputation/.test(career), career);
  const chip = await page.locator('.profile-chip').innerText();
  check('the top bar shows your name, level and coins', /T\. TESTER|T\. Tester/i.test(chip) && /6/.test(chip) && (await page.locator('.hub-coins').innerText()).includes('1,234'), chip);
  check('and your rank with its number', (await page.locator('.hc-sub').textContent()) === 'Rank 4 · Rising Star');
  check('your player card shows a rating', /^\d{2}$/.test((await page.locator('.pm-ovr b').innerText()).trim()));
  // the ticker cycles every 5 s through facts from this save only (no last match or fastest goal in it yet)
  const facts = ['Tap your player to celebrate · drag to turn the camera', 'Penalties scored: 30 of 40 (75%)', 'Shootouts won: 5 of 8', 'Best run: 9 penalties in a row', 'Rank: Rising Star · 580 reputation to Star'];
  const t1 = (await page.locator('.tk-t').innerText()).trim();
  await sleep(5600);
  const t2 = (await page.locator('.tk-t').innerText()).trim();
  check('the ticker cycles through real figures from your save', facts.includes(t1) && facts.includes(t2) && t1 !== t2, [t1, t2]);

  // keyboard / gamepad start on Play
  await page.keyboard.press('ArrowDown'); await sleep(300);
  check('arrow keys / the d-pad start on the Play card', await page.evaluate(() => document.activeElement?.classList.contains('t-play')));

  // the camera frames the player inside his stage
  await settle(page);
  const f = await framing(page);
  check('the camera frames your player inside his stage (desktop)', inside(f.mid, f.stage, 0) && inside(f.head, f.stage, 0.06) && inside(f.feet, f.stage, 0.06), f);
  const lay = await layout(page);
  check('nothing overlaps or runs off the screen (desktop)', !lay.off.length && !lay.hits.length, lay);
  const c0 = await cut(page);
  check('no label is cut short (desktop)', !c0.length, c0);

  // drag to turn
  const s = f.stage;
  await page.mouse.move(s.left + s.width * 0.85, s.top + s.height * 0.5); await page.mouse.down();
  await page.mouse.move(s.left + s.width * 0.25, s.top + s.height * 0.5, { steps: 8 }); await page.mouse.up(); await sleep(500);
  const spin = await page.evaluate(() => window.__app.menuLook.spin);
  check('dragging across the stage turns the camera around your player', Math.abs(spin) > 0.3, spin);
  check('a drag is not a tap (no celebration)', await page.evaluate(() => window.__app.world.taker.anim.currentName) === 'handsOnHips');

  // tiles open their screens; leaving the hub hands the camera back to the classic framing
  await page.locator('.menu-item:has-text("Tournament")').click(); await sleep(1200);
  check('Tournament resumes the cup in progress', /Quarter-finals/.test(await page.locator('.resume-card').innerText().catch(() => '')));
  check('off the hub, the menu camera stops framing the stage', await page.evaluate(() => window.__app.stageBox() === null && window.__app.world.director.name === 'menu'));
  await page.locator('[data-back]').first().click(); await sleep(1200);
  await page.locator('.menu-item:has-text("Season Pass")').click(); await sleep(1200);
  check('Season Pass opens the pass', (await page.locator('.page-head').first().innerText().catch(() => '')).toLowerCase().includes('season'));
  await page.locator('[data-back]').first().click(); await sleep(1200);
  await page.locator('.menu-item:has-text("Missions")').click(); await sleep(1200);
  check('Missions opens the missions', (await page.locator('.page-head').first().innerText().catch(() => '')).toLowerCase().includes('mission'));
  await page.locator('[data-back]').first().click(); await sleep(1200);
  await page.locator('.menu-item:has-text("Career")').click(); await sleep(1200);
  check('Career opens the career hub', (await page.locator('.page-head').first().innerText().catch(() => '')).toLowerCase().includes('career'));
  await page.locator('[data-back]').first().click(); await sleep(1200);
  await page.locator('.menu-item:has-text("My Player")').click(); await sleep(1200);
  check('your player card opens your profile', (await page.locator('.pcard').count()) > 0);
  await page.locator('[data-back]').first().click(); await sleep(1200);
  check('and back to the hub', (await page.locator('.hub .t-play').count()) === 1);
  check('no errors in the browser console (hub)', errors.length === 0, errors);
  await ctx.close();
}

async function phones(browser) {
  const ip = pw.devices['iPhone 15 Pro'];
  const shapes = [
    ['iPhone portrait', { ...ip }],
    ['iPhone landscape', { ...ip, viewport: { width: ip.viewport.height, height: ip.viewport.width } }],
    ['iPhone SE', { ...pw.devices['iPhone SE'] }],
  ];
  for (const [name, dev] of shapes) {
    const { ctx, page, errors } = await openGame(browser, { context: { ...dev, deviceScaleFactor: 1 }, init: seed });
    await page.waitForSelector('.hub .t-play');
    await settle(page);
    const f = await framing(page);
    check(`the camera frames your player inside his stage (${name})`, inside(f.mid, f.stage, 0) && inside(f.head, f.stage, 0.06) && inside(f.feet, f.stage, 0.06), f);
    const lay = await layout(page);
    check(`nothing overlaps or runs off the screen (${name})`, !lay.off.length && !lay.hits.length, lay);
    const c0 = await cut(page);
    check(`no label is cut short (${name})`, !c0.length, c0);
    if (name === 'iPhone portrait') {
      const s = f.stage, side = f.mid.x - s.left > s.right - f.mid.x ? s.left + 6 : s.right - 6;
      await page.touchscreen.tap(side, s.top + s.height * 0.3); await sleep(600);
      check('a tap beside your player does nothing', await page.evaluate(() => window.__app.world.taker.anim.currentName) === 'handsOnHips');
      await page.touchscreen.tap(f.mid.x, f.mid.y); await sleep(600);
      check('tapping your player plays your celebration', await page.evaluate(() => window.__app.world.taker.anim.currentName) === 'aeroplane');
      check('and the tap hint is retired', await page.evaluate(() => localStorage.getItem('pw-hub-poked')) === '1');
      await page.waitForFunction(() => window.__app.world.taker.anim.currentName === 'handsOnHips', null, { timeout: 120000 }).catch(() => {});
      check('then he goes back to his idle pose', await page.evaluate(() => window.__app.world.taker.anim.currentName) === 'handsOnHips');
      await page.locator('.menu-item:has-text("Quick Play")').tap(); await sleep(1000);
      check('tapping Play opens Quick Play', (await page.locator('text=Kick Off').count()) > 0);
    }
    check(`no errors in the browser console (${name})`, errors.length === 0, errors);
    await ctx.close();
  }
  // the top rank with a five-figure balance, at the installed app's full-screen sizes (no Safari bars): where
  // "Rank 7 · Penalty Warlord" has no room, the name alone is shown
  const full = [['app portrait', { ...ip, viewport: { width: 393, height: 852 } }], ['app landscape', { ...ip, viewport: { width: 852, height: 393 } }]];
  for (const [name, dev] of full) {
    const { ctx, page, errors } = await openGame(browser, { context: { ...dev, deviceScaleFactor: 1 }, init: () => { window.__menuTestCareer = { reputation: 4200, coins: 12345 }; } });
    await page.addInitScript(seed); await page.reload(); await page.waitForSelector('.hub .t-play'); await sleep(800);
    const sub = await page.locator('.hc-sub').textContent(), c0 = await cut(page);
    check(`the top rank and a big balance fit the top bar (${name})`, !c0.length && /^(Rank 7 · )?Penalty Warlord$/.test(sub) && (await page.locator('.hub-coins').innerText()).includes('12,345'), { sub, cut: c0 });
    if (name === 'app landscape') check('with room, the rank keeps its number', sub === 'Rank 7 · Penalty Warlord', sub);
    check(`no errors in the browser console (${name}, top rank)`, errors.length === 0, errors);
    await ctx.close();
  }
}

async function reduce(browser) {
  const { ctx, page, errors } = await openGame(browser, { init: () => { window.__menuTestSettings = { reduceMotion: true }; }, context: {} });
  // the seed runs after this flag is set: reload with it so the save carries Reduce Motion
  await page.addInitScript(seed); await page.reload(); await page.waitForSelector('.hub .t-play'); await sleep(800);
  const anim = await page.evaluate(() => ['.t-play', '.t-shine', '.t-go', '.mi-player', '.hub-brand'].map((s) => getComputedStyle(document.querySelector(s) ?? document.body, s === '.t-go' ? '::before' : null).animationName));
  check('Reduce Motion stops the menu animations', anim.every((n) => n === 'none'), anim);
  await page.mouse.move(900, 400); await sleep(300);
  check('and the mouse no longer sways the camera', await page.evaluate(() => window.__app.menuLook.x === 0 && window.__app.menuLook.y === 0));
  check('no errors in the browser console (reduce motion)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  if (only.includes('hub')) await hub(browser);
  if (only.includes('phones')) await phones(browser);
  if (only.includes('reduce')) await reduce(browser);
  await browser.close();
  finish();
})();
