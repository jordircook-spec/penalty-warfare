// node shots.cjs <portrait|landscape|store|storeraw> <outdir> <seg,seg,...> [mode=video|stills]
// Films scripted moments of the real game (dev server) frame by frame, or takes single stills at marked moments.
const fs = require('fs'); const path = require('path');
const { open, SAVE } = require('./rec.cjs'); const S = require('./seg.cjs');
const VIEW = { portrait: { w: 432, h: 768, dpr: 2.5 }, landscape: { w: 960, h: 540, dpr: 2 }, store: { w: 430, h: 776, dpr: 3 }, storeraw: { w: 430, h: 932, dpr: 3 } };
const [orient, OUT, segList, mode = 'video'] = process.argv.slice(2);
const view = VIEW[orient];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function session(save, seed) {
  const rec = await open({ ...view, save });
  await rec.skip(1500);
  await rec.page.evaluate((n) => window.__seed(n), seed);
  rec.marks = {};
  rec.mark = async (name) => {
    if (mode === 'stills') {
      const was = rec.dir; rec.dir = OUT;
      await rec.page.clock.runFor(32); // draw the current moment (skipped frames are not drawn)
      await rec.page.evaluate(() => window.__syncAnims());
      await rec.page.screenshot({ path: path.join(OUT, `${orient}-${name}.png`) });
      rec.dir = was; log('still', name);
    } else rec.marks[name] = rec.n;
  };
  rec.begin = (name) => { if (mode === 'video') rec.start(path.join(OUT, name)); };
  rec.end = async (extra) => { if (mode === 'video' && rec.dir) await rec.stop({ marks: rec.marks, ...extra }); rec.marks = {}; };
  return rec;
}
const inAim = () => { const s = window.__app.session; return s && s.phase === 'aim' && s.cfg.userRole === 'shooter' && !s.locked && !s.charging; };
const inKeep = () => { const s = window.__app.session; return s && s.cfg.userRole === 'keeper' && s.phase === 'aiWait'; };
const reacting = () => window.__app.session && window.__app.session.phase === 'react';

/** Play on in goal (and take the penalties in between) for up to `turns` kicks: films a diving save and its replay, then returns true. */
async function keeperShots(rec, turns) {
  for (let k = 0; k < turns; k++) {
    await S.wait(rec, () => { const s = window.__app.session; return !window.__app.matchActive || !!(s && ((s.cfg.userRole === 'keeper' && s.phase === 'aiWait') || (s.cfg.userRole === 'shooter' && s.phase === 'aim' && !s.locked && !s.charging))); }, null, 2000);
    const st = await S.sess(rec);
    if (!st || !(await rec.page.evaluate(() => window.__app.matchActive))) break;
    if (st.role === 'shooter') { await S.shoot(rec, { x: 2.6, y: 1.1, aimFrames: 4, settle: 1, timed: false }); continue; }
    // film only kicks the taker means to put within reach (his plan; the dive itself reacts to the real strike)
    const plan = await rec.page.evaluate(() => { const t = window.__app.session.aiPlan.target; return [t.x, t.y]; });
    const film = Math.abs(plan[0]) > 1.8 && Math.abs(plan[0]) < 3.1 && plan[1] > 0.5 && plan[1] < 1.7; // wide and mid-height: where a full-stretch dive puts the gloves
    log('keeper kick planned at', plan.map((v) => v.toFixed(2)).join(','), film ? 'filming' : 'not filming');
    await S.wait(rec, () => { const w = window.__app.world; return w.taker.state === 'running' || w.taker.state === 'kicking' || window.__app.session.kickTime >= 0; }, null, 600);
    // the edit uses about a second of the run-up: start filming 1.4 s before the strike (the dive reacts to the real strike)
    if (film) { await S.wait(rec, () => { const s = window.__app.session, t = window.__app.world.taker.timeToContact; return s.kickTime >= 0 || (t >= 0 && t < 1.4); }, null, 600); rec.begin('save'); }
    // dive the right way as the ball is struck (inside the timed-dive window)
    await S.wait(rec, () => window.__app.session.kickTime >= 0 && !!window.__app.session.crossing, null, 400);
    const c = (await S.sess(rec)).crossing;
    // a full-stretch dive at the ball's height, as a swipe that way gives on iPhone (the trailer shows iPhone controls)
    await rec.page.evaluate(() => { const s = window.__app.session, c = s.crossing; if (Math.abs(c.x) > 0.6) s.humanDive({ x: Math.sign(c.x) * 3.2, y: Math.min(2.3, c.y + 0.2) }); else s.setStandTall(); });
    const keep = film && Math.abs(c[0]) > 2.0 && Math.abs(c[0]) < 3.35 && c[1] > 0.55 && c[1] < 1.9; // a glove save: out wide at mid height (a low shot is met by the body)
    log('keeper kick struck at', c.map((v) => v.toFixed(2)).join(','), film && !keep ? '(out of reach: not kept)' : '');
    if (film && !keep) { rec.dir = null; }
    await rec.mark('dive');
    await S.adv(rec, 9); await rec.mark('save');
    await S.wait(rec, reacting, null, 200);
    const o2 = (await S.sess(rec)).outcome;
    if (o2 !== 'saved') rec.dir = null; // not this one: stop filming
    await S.adv(rec, 34);
    await rec.end({ outcome: o2 });
    log('save attempt', o2, keep ? '(filmed)' : '');
    if (o2 === 'saved' && keep) { await SEG.replay(rec, 'save_replay'); return true; }
  }
  return false;
}

const SEG = {
  // a top-corner penalty from the Player camera, and its slow-motion replay (the diving save is the save scene)
  async pen() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const sv = SAVE(); sv.career.skills.val.GK = 99; sv.career.skills.traits = ['ice', 'cats']; sv.settings.replays = 'always';
      sv.settings.camShoot = 'player'; // over your shoulder (version 1.4 camera), with the Grand Arena's new stands behind the goal
      const rec = await session(sv, (+process.env.PEN_SEED || 100) + attempt); // PEN_SEED: the first match's seed (each retry adds 1)
      try {
        await S.quickPlay(rec, { first: 'home', diff: 'Amateur' });
        await S.wait(rec, inAim, null, 900);
        await rec.skip(600);
        await rec.page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.click())); // dismiss the coin-toss note
        await rec.skip(400);
        rec.begin('pen');
        await S.adv(rec, 10); await rec.mark('aim0');
        await S.shoot(rec, { x: -2.85, y: 1.95, style: 'normal', power: 0.68, aimFrames: 16, settle: 4, mark: rec.mark });
        await S.wait(rec, reacting, null, 300);
        const o = (await S.sess(rec)).outcome;
        await S.adv(rec, 8); await rec.mark('goal');
        await S.adv(rec, 40);
        await rec.end({ outcome: o });
        log('pen kick', o);
        if (o !== 'goal') { await rec.close(); continue; }
        await SEG.replay(rec, 'pen_replay');
        await rec.close(); return;
      } catch (e) { log('pen error', e.message); }
      await rec.close();
    }
    throw new Error('pen: no goal after 6 matches');
  },
  // the diving save on its own (pen films one too): plays on in goal over whole matches until a shot out wide at mid height
  // is saved by a full-stretch dive. SAVE_SEED: the first match's seed (each retry adds 1)
  async save() {
    for (let attempt = 0; attempt < 8; attempt++) {
      const sv = SAVE(); sv.career.skills.val.GK = 99; sv.career.skills.traits = ['ice', 'cats']; sv.settings.replays = 'always';
      sv.settings.camShoot = 'player';
      const rec = await session(sv, (+process.env.SAVE_SEED || 300) + attempt);
      try {
        await S.quickPlay(rec, { first: 'away', diff: 'Amateur' });
        if (await keeperShots(rec, 30)) { await rec.close(); return; }
      } catch (e) { log('save error', e.message); }
      await rec.close();
    }
    throw new Error('save: no save after 8 matches');
  },
  // the slow-motion replay the game plays after a kick: from just before the strike to just after the ball arrives
  async replay(rec, name) {
    await S.wait(rec, () => window.__app.session && window.__app.session.phase === 'replay', null, 400);
    await rec.skip(2500);
    rec.begin(name);
    await S.adv(rec, 46); await rec.mark(name);
    if (mode === 'stills' && name === 'save_replay') { // App Store still: choose the frame where the ball meets the keeper
      let at = 46; for (const k of [58, 60, 62, 63, 64, 66]) { await S.adv(rec, k - at); at = k; await rec.mark(name + '_' + k); }
      await S.adv(rec, 90 - at);
    } else await S.adv(rec, 44);
    await rec.end();
  },
  async fk() {
    const rec = await session(SAVE(), 7);
    await S.click(rec, '.menu-item', 'Free Kicks'); await rec.skip(900);
    await rec.page.evaluate(() => { [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === 'Central · 20 m').click(); });
    await S.click(rec, '.event-card', 'Practice a Spot');
    await S.wait(rec, inAim, null, 900);
    await rec.skip(700);
    rec.begin('fk');
    await S.adv(rec, 8); await rec.mark('fk_aim');
    await S.shoot(rec, { x: 2.7, y: 2.1, style: 'placed', power: 0.62, curve: -0.7, aimFrames: 16, settle: 4 });
    await S.wait(rec, () => { const w = window.__app.world; return w.ball.pos.z < 9.5; }, null, 200); await rec.mark('fk_wall');
    await S.wait(rec, reacting, null, 300);
    const o = (await S.sess(rec)).outcome;
    await S.adv(rec, 6); await rec.mark('fk_goal');
    await S.adv(rec, 34);
    await rec.end({ outcome: o }); log('fk', o);
    await rec.close();
    if (o !== 'goal') throw new Error('fk: ' + o);
  },
  async creator() {
    const rec = await session(SAVE(), 9);
    await S.click(rec, '.menu-item', 'My Player'); await rec.skip(900);
    await S.click(rec, 'button', 'Edit player'); await rec.skip(900);
    await rec.page.evaluate(() => { [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === 'Face & Hair').click(); });
    await rec.skip(1400);
    rec.begin('creator');
    await S.adv(rec, 8);
    for (const cut of ['Cornrows', 'Dreadlocks', 'Box braids', 'Man bun', 'Fade']) {
      await rec.page.evaluate((cut) => { [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === cut).click(); }, cut);
      await S.adv(rec, 15); await rec.mark('hair_' + cut.replace(/\s/g, ''));
    }
    await rec.end(); await rec.close();
  },
  async glow() {
    // one +1 in Finishing lifts the card from 74 (Silver) to 75 (Gold)
    const sv = SAVE(); const sk = sv.career.skills;
    sk.val = { FIN: 80, PLA: 76, POW: 74, TIM: 76, CMP: 72, GK: 64 }; sk.ovrSeen = 74; sk.tierSeen = 'silver';
    sk.hist = sk.hist.slice(0, 12).map((p, i) => ({ t: p.t, o: [58, 60, 61, 63, 64, 66, 67, 69, 70, 72, 73, 74][i] }));
    const rec = await session(sv, 11);
    await S.click(rec, '.menu-item', 'My Player'); await rec.skip(1000);
    await rec.page.evaluate(() => { [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim().startsWith('Skills')).click(); });
    await rec.skip(700);
    rec.begin('glow');
    await S.adv(rec, 10); await rec.mark('skills');
    await rec.page.evaluate(() => { const row = [...document.querySelectorAll('.sk-row')].find((r) => r.querySelector('.sk-id')?.textContent === 'FIN'); row.querySelector('.sk-plus').click(); });
    await S.adv(rec, 14); await rec.mark('skills_after');
    await rec.page.evaluate(() => { [...document.querySelectorAll('.chip')].find((e) => e.textContent.trim() === 'Card').click(); });
    await S.adv(rec, 40); await rec.mark('card_gold');
    await S.adv(rec, 16);
    await rec.end(); await rec.close();
  },
  async hub() {
    const rec = await session(SAVE(), 13);
    await rec.skip(800);
    rec.begin('hub');
    for (let i = 0; i < 80; i++) {
      await rec.page.evaluate((k) => { window.__app.menuLook.spin = -0.22 + k * 0.4; }, i / 79);
      if (i === 12) await rec.page.evaluate(() => { const a = window.__app, p = a.world.taker.pos.clone(); p.y += 1.1; p.project(a.engine.camera); a.menuPoke(((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight); });
      await S.adv(rec, 1);
      if (i === 40) await rec.mark('hub');
    }
    // where the 2 Players tile sits (fractions of the screen), for the trailer's highlight box
    const twoP = await rec.page.evaluate(() => { const r = document.querySelector('.ht-duo').getBoundingClientRect(); return { x: r.x / innerWidth, y: r.y / innerHeight, w: r.width / innerWidth, h: r.height / innerHeight, r: 16 / innerWidth }; });
    await rec.end({ twoP }); await rec.close();
  },
  // the free daily supply crate: day 7 of a run, the gold one (the odds, then the open and its rewards)
  async crate() {
    const sv = SAVE(); sv.crate = { day: '2026-12-20', streak: 6, total: 13 };
    const rec = await session(sv, 19);
    await rec.skip(700);
    await S.click(rec, '.hub-crate'); await rec.skip(600);
    rec.begin('crate');
    await S.adv(rec, 20); await rec.mark('crate_odds');
    await S.click(rec, '.cr-go');
    await S.adv(rec, 76); await rec.mark('crate_open'); // shake, burst at 0.95 s, then the rewards count up
    await S.adv(rec, 24);
    await rec.end(); await rec.close();
  },
  // the penalty cameras, switched with the in-match camera button: Broadcast, Player, Low, High
  async cams() {
    const sv = SAVE(); sv.settings.camShoot = 'broadcast';
    const rec = await session(sv, 21);
    await S.quickPlay(rec, { first: 'home', diff: 'Amateur' });
    await S.wait(rec, inAim, null, 900);
    await rec.skip(600);
    await rec.page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.click())); // the coin-toss note
    await rec.skip(1500);
    rec.begin('cams');
    await S.adv(rec, 24); await rec.mark('cam_broadcast');
    for (const v of ['player', 'low', 'high']) {
      await S.adv(rec, 6);
      await S.ptr(rec, '.hud-cam', 'pointerdown'); await S.adv(rec, 1); await S.ptr(rec, '.hud-cam', 'pointerup');
      await S.adv(rec, 22); await rec.mark('cam_' + v); // the 0.45 s blend has settled; the camera's name is up
    }
    await S.adv(rec, 10);
    await rec.end(); await rec.close();
  },
  // your own club's squad in the Locker Room: open a teammate and give them new looks (the 3D model follows)
  async squad() {
    const sv = SAVE(); sv.profile.nation = '';
    const rec = await session(sv, 23);
    await S.click(rec, '.tab-customise'); await rec.skip(1600);
    await rec.page.evaluate(() => [...document.querySelectorAll('.tab-row .chip')].find((c) => c.textContent === 'Squad').click());
    await rec.skip(900);
    rec.begin('squad');
    await S.adv(rec, 12); await rec.mark('squad_list');
    await rec.page.evaluate(() => document.querySelectorAll('.sq-ed')[0].click());
    await S.adv(rec, 22); await rec.mark('squad_edit');
    for (let i = 0; i < 3; i++) {
      await rec.page.evaluate(() => [...document.querySelectorAll('.sq-editor .btn')].find((b) => b.textContent === 'Random look').click());
      await S.adv(rec, 15);
    }
    await rec.mark('squad_new');
    await S.adv(rec, 8);
    await rec.end(); await rec.close();
  },
  async season() {
    const rec = await session(SAVE(), 15);
    if (orient.startsWith('store')) {
      // App Store screenshot: the Season Pass as the iPhone app draws it once the App Store has answered. This is the
      // game's own native code path (season.ts); the price is the one in the StoreKit configuration. Only this capture
      // browser is changed, never the game.
      await rec.page.evaluate(async () => {
        const { Monetization } = await import('/src/monetization/Monetization.ts');
        Object.assign(Monetization, { available: true, storeKnown: true, purchasesReady: true, passPrice: '£2.99' });
        document.documentElement.classList.add('native-app');
      });
    }
    await S.click(rec, '.menu-item', 'Season Pass'); await rec.skip(1200);
    rec.begin('season');
    await S.adv(rec, 20); await rec.mark('season');
    await S.adv(rec, 30);
    await rec.end(); await rec.close();
  },
  async nations() {
    const rec = await session(SAVE(), 17);
    await S.click(rec, '.menu-item', 'Quick Play'); await rec.skip(1200);
    rec.begin('nations');
    await S.adv(rec, 16); await rec.mark('nations');
    await rec.page.evaluate(() => { const g = document.querySelector('.team-grid'); if (g) g.scrollTop = 0; });
    for (let i = 0; i < 30; i++) { await rec.page.evaluate((k) => { const g = document.querySelector('.team-grid'); if (g) g.scrollTop = k * 14; }, i); await S.adv(rec, 1); }
    await rec.end(); await rec.close();
  },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // one segment that fails (say, no save in six matches) is reported, and the others are still filmed
  const failed = [];
  for (const name of segList.split(',')) {
    const t0 = Date.now(); log('segment', name, orient, mode);
    try { await SEG[name](); } catch (e) { failed.push(name); log('segment', name, 'FAILED', e.message); continue; }
    log('segment', name, 'done in', ((Date.now() - t0) / 60000).toFixed(1), 'min');
  }
  if (failed.length) { console.error('FAILED segments:', failed.join(',')); process.exit(1); }
})().catch((e) => { console.error('FAILED', e.stack || e.message); process.exit(1); });
