// Browser test: the main menu hub. Every tile and tab is a real button that opens its screen, the figures on the
// tiles come from the save, the free daily crate opens once and pays real coins, the camera frames your player (front
// on, waist up) inside his stage on a desktop and on iPhones in both orientations, tapping him plays your celebration
// (a tap beside him does not), dragging turns the camera, the keyboard / gamepad start on Play, nothing overlaps or
// runs off small screens, and Reduce Motion stops the menu's animations.
// Run against a served build (see lib.cjs).
const { pw, sleep, check, finish, launch, openGame } = require('./lib.cjs');

const only = (process.env.E2E_ONLY || 'hub,tabs,phones,reduce').split(',');

/** A save with known figures, so the tiles can be checked against it. */
function seed() {
  const d = new Date(), id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const tie = (a, b, w) => (w ? { a, b, sa: 5, sb: 4, w } : { a, b });
  localStorage.setItem('penalty-warfare-seen-version', '1.4.0');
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
const IDLE = 'heroPose';
/** wait until the menu camera has finished moving in (software WebGL runs at a few frames a second) */
async function settle(page) {
  for (let i = 0; i < 120; i++) {
    if (await page.evaluate(() => window.__app.world.director.name === 'menu' && window.__app.world.director.t > 2.5)) return;
    await sleep(400);
  }
}
/** where the player's waist, chest and head are on screen, his tap box, and the stage box */
const framing = (page) => page.evaluate(() => {
  const a = window.__app, cam = a.engine.camera, tk = a.world.taker, c = a.engine.renderer.domElement.getBoundingClientRect();
  const at = (y) => { const v = tk.pos.clone(); v.y = y; v.project(cam); return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height }; };
  const s = document.querySelector('.hub-stage').getBoundingClientRect();
  const feet = at(0), head = at(1.86), tall = feet.y - head.y;
  return { waist: at(1.0), chest: at(1.4), head, feet, tall, stage: { left: s.left, top: s.top, right: s.right, bottom: s.bottom, width: s.width, height: s.height } };
});
const inside = (p, r, tol) => p.x > r.left - tol * r.width && p.x < r.right + tol * r.width && p.y > r.top - tol * r.height && p.y < r.bottom + tol * r.height;
const framed = (f) => inside(f.chest, f.stage, 0) && inside(f.head, f.stage, 0.06) && inside(f.waist, f.stage, 0.06);
/** every control of the hub sits on screen and no two overlap */
const layout = (page) => page.evaluate(() => {
  const els = [...document.querySelectorAll('.hub .menu-item')];
  const name = (e) => { const c = e.className.split(' '); return c.find((x) => /^(ht-|tab-)/.test(x)) || c.find((x) => /^(t-|mi-|hub-)/.test(x) || x === 'profile-chip') || e.className; };
  const R = els.map((e) => ({ n: name(e), r: e.getBoundingClientRect() }));
  const off = R.filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.width < 20 || r.height < 20).map((x) => x.n);
  const hits = [];
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const a = R[i].r, b = R[j].r;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) hits.push(`${R[i].n} × ${R[j].n}`);
  }
  return { off, hits };
});
/** visible labels whose text is cut short (an ellipsis) or spills out of its box */
const cut = (page) => page.evaluate(() => [...document.querySelectorAll('.hub .hc-name, .hub .hc-sub, .hub .ht-kick, .hub .ht-title, .hub .ht-sub, .hub .hs-kick, .hub .hs-title, .hub .hs-theme, .hub .hp-a, .hub .hp-b, .hub .pm-name, .hub .hub-myplayer, .hub .cr-l, .hub .tab')]
  .filter((e) => e.offsetParent !== null && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className.split(' ')[0]}: ${e.textContent}`));
const head = (page) => page.locator('.page-head').first().innerText().catch(() => '');
const back = async (page) => { await page.locator('[data-back]').first().click(); await sleep(1200); };

async function hub(browser) {
  const { ctx, page, errors } = await openGame(browser, { init: seed });
  await page.waitForSelector('.hub .t-play');
  const n = await page.locator('.hub .menu-item').count();
  check('the menu is a hub of 19 real buttons (14 on the hub, 5 tabs)', n === 19 && (await page.locator('.hub .tab').count()) === 5, n);
  const labels = ['Quick Play', '2 Players', 'Free Kicks', 'Tournament', 'Career', 'Season Pass', 'Missions', 'Training', 'My Player', 'Records', 'Customise', 'Store', 'More'];
  const dupes = [];
  for (const l of labels) { const k = await page.locator(`.menu-item:has-text("${l}")`).count(); if (k !== 1) dupes.push(`${l}: ${k}`); }
  check('each mode name is on exactly one button', dupes.length === 0, dupes);
  check('the gear is the Settings button', (await page.locator('.hub-gear[aria-label="Settings"]').count()) === 1);

  // the figures come from the save
  const season = await tileText(page, 'hub-season');
  check('the Season Pass banner shows the season, the time left and your tier', /Season \d+ · \d+[DHM]/.test(season) && /3\/30/.test(season) && /left/.test(season), season);
  const missions = await tileText(page, 'ht-missions');
  check('the Missions tile counts missions done, with a badge for rewards to collect', /2 of 20 done/.test(missions) && (await page.locator('.ht-missions .badge-count').innerText().catch(() => '')) === '2', missions);
  const cup = await tileText(page, 'ht-tour');
  check('the Tournament tile shows the next round of the cup in progress', /Quarter-finals next/.test(cup), cup);
  const chip = await page.locator('.profile-chip').innerText();
  check('the top shows your name, level and coins', /T\. TESTER|T\. Tester/i.test(chip) && /6/.test(chip) && (await page.locator('.hub-coins').innerText()).includes('1,234'), chip);
  check('and your rank with its number', (await page.locator('.hc-sub').textContent()) === 'Rank 4 · Rising Star');
  check('your player card shows a rating and your nation', /^\d{2}$/.test((await page.locator('.pm-ovr b').innerText()).trim()) && (await page.locator('.mi-player .pm-side img').count()) === 1);
  check('the welcome line is shown', /Welcome back,\s*Champion/i.test(await page.locator('.hub-welcome').innerText()));

  // keyboard / gamepad start on Play
  await page.keyboard.press('ArrowDown'); await sleep(300);
  check('arrow keys / the d-pad start on the Play Now bar', await page.evaluate(() => document.activeElement?.classList.contains('t-play')));

  // the camera frames the player inside his stage, front on, in his hero pose
  await settle(page);
  const f = await framing(page);
  check('the camera frames your player inside his stage, waist up (desktop)', framed(f), f);
  check('he faces the camera in his hero pose', await page.evaluate(() => {
    const a = window.__app, tk = a.world.taker, cam = a.engine.camera.position;
    const fx = Math.sin(tk.yaw), fz = Math.cos(tk.yaw), dx = cam.x - tk.pos.x, dz = cam.z - tk.pos.z;
    return (fx * dx + fz * dz) / Math.hypot(dx, dz) > 0.6 && tk.anim.currentName === 'heroPose';
  }));
  const lay = await layout(page);
  check('nothing overlaps or runs off the screen (desktop)', !lay.off.length && !lay.hits.length, lay);
  const c0 = await cut(page);
  check('no label is cut short (desktop)', !c0.length, c0);

  // a tap beside him does nothing; dragging turns the camera and is not a tap
  const s = f.stage, side = f.waist.x - s.left > s.right - f.waist.x ? s.left + 8 : s.right - 8;
  if (Math.abs(side - f.waist.x) > f.tall * 0.32) {
    await page.mouse.click(side, (f.head.y + f.chest.y) / 2); await sleep(500);
    check('a tap beside your player does nothing', await page.evaluate(() => window.__app.world.taker.anim.currentName) === IDLE);
  }
  await page.mouse.move(s.left + s.width * 0.85, s.top + s.height * 0.5); await page.mouse.down();
  await page.mouse.move(s.left + s.width * 0.25, s.top + s.height * 0.5, { steps: 8 }); await page.mouse.up(); await sleep(500);
  const spin = await page.evaluate(() => window.__app.menuLook.spin);
  check('dragging across the stage turns the camera around your player', Math.abs(spin) > 0.3, spin);
  check('a drag is not a tap (no celebration)', await page.evaluate(() => window.__app.world.taker.anim.currentName) === IDLE);

  // the free daily crate: opens once, pays real coins, then counts down to tomorrow's
  check('the free crate is ready on a new day', /Free crate/i.test(await page.locator('.hub-crate').innerText()));
  await page.locator('.hub-crate').click(); await sleep(900);
  check('the crate shows the 7-day streak and the odds before you open it',
    (await page.locator('.cr-day').count()) === 7 && /45%/.test(await page.locator('.cr-odds').textContent()) && /never sold/i.test(await page.locator('.crate-box').textContent()));
  await page.locator('.cr-go').click();
  await page.waitForFunction(() => /Collect/i.test(document.querySelector('.cr-go')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  const paid = await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')));
  const rewards = await page.locator('.cr-rw').count();
  check('opening it pays coins into your save and shows what you got', paid.career.coins > 1234 && paid.crate.streak === 1 && rewards >= 2, { coins: paid.career.coins, crate: paid.crate, rewards });
  await page.locator('.cr-go').click(); await sleep(900);
  check('the coins on the hub update', (await page.locator('.hub-coins').innerText()).includes(paid.career.coins.toLocaleString('en-GB')));
  check('and the crate now counts down to tomorrow', /^\d+[hm]/.test((await page.locator('.hub-crate .cr-l').innerText()).trim().toLowerCase()), await page.locator('.hub-crate .cr-l').innerText());
  await page.locator('.hub-crate').click(); await sleep(900);
  check('a second open on the same day pays nothing', /OK/i.test(await page.locator('.cr-go').innerText()) && await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).crate.total) === 1);
  await page.locator('.cr-go').click(); await sleep(700);

  // tiles open their screens; leaving the hub hands the camera back to the classic framing
  await page.locator('.menu-item:has-text("Tournament")').click(); await sleep(1200);
  check('Tournament resumes the cup in progress', /Quarter-finals/.test(await page.locator('.resume-card').innerText().catch(() => '')));
  check('off the hub, the menu camera stops framing the stage', await page.evaluate(() => window.__app.stageBox() === null && window.__app.world.director.name === 'menu'));
  await back(page);
  await page.locator('.menu-item:has-text("Season Pass")').click(); await sleep(1200);
  check('Season Pass opens the pass', (await head(page)).toLowerCase().includes('season'));
  await back(page);
  await page.locator('.menu-item:has-text("Missions")').click(); await sleep(1200);
  check('Missions opens the missions', (await head(page)).toLowerCase().includes('mission'));
  await back(page);
  await page.locator('.menu-item:has-text("Career")').click(); await sleep(1200);
  check('Career opens the career hub', (await head(page)).toLowerCase().includes('career'));
  await back(page);
  await page.locator('.menu-item:has-text("My Player")').click(); await sleep(1200);
  check('My Player opens your profile', (await page.locator('.pcard').count()) > 0);
  await back(page);
  await page.locator('.mi-player').click(); await sleep(1200);
  check('so does your card', (await page.locator('.pcard').count()) > 0);
  await back(page);
  await page.locator('.hub-coins').click(); await sleep(1200);
  check('the coins open the Store at the ways to earn more', (await head(page)).toLowerCase().includes('store') && (await page.locator('#store-coins').count()) === 1);
  await page.locator('.tab-home').click(); await sleep(1200);
  check('and Home goes back to the hub', (await page.locator('.hub .t-play').count()) === 1);
  check('no errors in the browser console (hub)', errors.length === 0, errors);
  await ctx.close();
}

async function tabs(browser) {
  const { ctx, page, errors } = await openGame(browser, { context: { ...pw.devices['iPhone 15 Pro'], deviceScaleFactor: 1 }, init: seed });
  await page.waitForSelector('.hub .t-play');
  const visit = [
    ['records', 'Records', async () => (await page.locator('.page').first().innerText()).includes('30')],
    ['customise', 'Customise', async () => /locker room/i.test(await head(page))],
    ['store', 'Store', async () => /Daily supply crate/i.test(await page.locator('.page').first().innerText())],
    ['more', 'More', async () => /settings/i.test(await page.locator('.page').first().innerText()) && /fictional/i.test(await page.locator('.page').first().innerText())],
  ];
  for (const [id, title, ok] of visit) {
    await page.locator(`.tab-${id}`).tap(); await sleep(1300);
    const on = await page.locator(`.tab-${id}.on`).count();
    check(`the ${title} tab opens its screen, with the tab bar and ${title} lit`, on === 1 && (await head(page)).toLowerCase().includes(title.toLowerCase()) && await ok(), await head(page));
    const bar = await page.evaluate(() => { const b = document.querySelector('.tabbar')?.getBoundingClientRect(); return b ? b.bottom <= innerHeight + 1 && b.top > innerHeight * 0.8 : false; });
    check(`the tab bar sits at the bottom (${title})`, bar);
  }
  await page.locator('.tab-more').tap(); await sleep(1200);
  await page.locator('.more-row:has-text("Settings")').tap(); await sleep(1200);
  check('More → Settings opens the settings', (await head(page)).toLowerCase().includes('settings'));
  await back(page);
  await page.locator('.tab-home').tap(); await sleep(1300);
  check('Home brings back the hub', (await page.locator('.hub .t-play').count()) === 1);
  check('no errors in the browser console (tabs)', errors.length === 0, errors);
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
    check(`the camera frames your player inside his stage, waist up (${name})`, framed(f), f);
    const lay = await layout(page);
    check(`nothing overlaps or runs off the screen (${name})`, !lay.off.length && !lay.hits.length, lay);
    const c0 = await cut(page);
    check(`no label is cut short (${name})`, !c0.length, c0);
    if (name === 'iPhone portrait') {
      await page.touchscreen.tap(f.chest.x, f.chest.y); await sleep(600);
      check('tapping your player plays your celebration', await page.evaluate(() => window.__app.world.taker.anim.currentName) === 'aeroplane');
      check('and the tap hint is retired', await page.evaluate(() => localStorage.getItem('pw-hub-poked')) === '1');
      await page.waitForFunction((idle) => window.__app.world.taker.anim.currentName === idle, IDLE, { timeout: 120000 }).catch(() => {});
      check('then he goes back to his hero pose', await page.evaluate(() => window.__app.world.taker.anim.currentName) === IDLE);
      await page.locator('.menu-item:has-text("Quick Play")').tap(); await sleep(1000);
      check('tapping Play Now opens Quick Play', (await page.locator('text=Kick Off').count()) > 0);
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
    check(`the top rank and a big balance fit (${name})`, !c0.length && /^(Rank 7 · )?Penalty Warlord$/.test(sub) && (await page.locator('.hub-coins').innerText()).includes('12,345'), { sub, cut: c0 });
    check(`no errors in the browser console (${name}, top rank)`, errors.length === 0, errors);
    await ctx.close();
  }
}

async function reduce(browser) {
  const { ctx, page, errors } = await openGame(browser, { init: () => { window.__menuTestSettings = { reduceMotion: true }; }, context: {} });
  // the seed runs after this flag is set: reload with it so the save carries Reduce Motion
  await page.addInitScript(seed); await page.reload(); await page.waitForSelector('.hub .t-play'); await sleep(800);
  const anim = await page.evaluate(() => [['.hp-shine', '::after'], ['.pm-sheen', null], ['.hub-crate .cr-art', null], ['.hub-bolt', null], ['.hs-glow', null]]
    .map(([s, pe]) => { const e = document.querySelector(s); return e ? getComputedStyle(e, pe).animationName : 'none'; }));
  check('Reduce Motion stops the menu animations', anim.every((n) => n === 'none'), anim);
  await page.mouse.move(900, 400); await sleep(300);
  check('and the mouse no longer sways the camera', await page.evaluate(() => window.__app.menuLook.x === 0 && window.__app.menuLook.y === 0));
  check('no errors in the browser console (reduce motion)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  if (only.includes('hub')) await hub(browser);
  if (only.includes('tabs')) await tabs(browser);
  if (only.includes('phones')) await phones(browser);
  if (only.includes('reduce')) await reduce(browser);
  await browser.close();
  finish();
})();
