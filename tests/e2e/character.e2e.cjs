// Browser test of the detailed footballer (src/assets/footballer.glb) in the real built game.
//  detailed: the model loads; every player on the pitch uses it; the skin follows the game's animation rig;
//            near and far detail switch with distance; skin, kit, beard and hands get their surface detail (and
//            Low quality drops the costly part); players differ; the Settings row reports it.
//  customise: My Player opens the card; the Locker Room's body, hair, facial hair and face sculpt change the model
//             and are saved; the card shows a rating and rank.
//  training: Training dresses your player in the reference sheet's own kit; matches use the team kit.
//  classic:  the Classic setting keeps the original players; switching back needs (and offers) a restart.
//  fallback: if the model cannot load, the game says so in Settings and plays on with classic players.
// Run against a served build (see lib.cjs). E2E_ONLY=detailed,customise picks tests.
const { URL, sleep, check, finish, launch, openGame, waitFor } = require('./lib.cjs');

const only = (process.env.E2E_ONLY || 'detailed,customise,training,classic,fallback').split(',');

/** every Humanoid the world shows: taker, keeper, the players around the box and the referee */
const humans = `(() => { const w = window.__app.world; return [w.taker.model, w.keeper.model, ...w.extras.map((e) => e.model), ...(w.referee ? [w.referee.model] : [])]; })()`;

async function settingsText(page) {
  await page.locator('.menu-item:has-text("Settings")').click(); await sleep(700);
  await page.locator('.tab', { hasText: /^Graphics$/ }).click(); await sleep(500);
  return page.locator('.set-desc, .row, div').filter({ hasText: 'Now using' }).last().innerText();
}

async function detailed(browser) {
  const { ctx, page, errors } = await openGame(browser);
  const info = await page.evaluate(() => ({ state: window.__chars.state, active: window.__chars.active, ms: window.__chars.loadMs, count: window.__chars.count, h: window.__chars.height }));
  check('the detailed model loads', info.state === 'ready' && info.active, info);
  check(`it loads in reasonable time (${info.ms} ms)`, info.ms > 0 && info.ms < 20000, info.ms);
  check(`a full-size footballer (${info.h.toFixed(2)} m)`, info.h > 1.7 && info.h < 1.9, info.h);
  const people = await page.evaluate(`${humans}.map((m) => !!m.detail)`);
  check(`every player on the pitch uses it (${people.length})`, people.length >= 3 && people.every(Boolean), people);

  // the skin follows the game's rig: raise the taker's left arm and bend his right knee, then find where the
  // vertices bound to the hands, head and feet really are (the same sum the GPU does)
  const rig = await page.evaluate(() => {
    const h = window.__app.world.taker.model, d = h.detail;
    const meshes = [];
    for (const node of d.levels[0]) node.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
    const V = meshes[0].position.constructor;
    const keep = Object.fromEntries(Object.entries(h.j).map(([k, o]) => [k, o.quaternion.clone()]));
    h.j.shoulderL.rotation.set(0, 0, 2.5); h.j.kneeR.rotation.set(1.4, 0, 0);
    h.root.updateMatrixWorld(true);
    const pairs = { LeftHand: 'wristL', RightHand: 'wristR', Head: 'head', LeftFoot: 'ankleL', RightFoot: 'ankleR', RightLeg: 'kneeR' };
    const out = {};
    for (const [bone, joint] of Object.entries(pairs)) {
      const sum = new V(), p = new V();
      let n = 0;
      for (const mesh of meshes) {
        const b = mesh.skeleton.bones.findIndex((x) => x.name === 'mixamorig' + bone);
        const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        for (let i = 0; i < g.attributes.position.count && n < 600; i++) {
          if (si.getX(i) !== b || sw.getX(i) < 0.95) continue;
          mesh.applyBoneTransform(i, p.fromBufferAttribute(g.attributes.position, i)).applyMatrix4(mesh.matrixWorld);
          sum.add(p); n++;
        }
      }
      sum.divideScalar(Math.max(1, n));
      const j = h.j[joint].getWorldPosition(new V());
      out[bone] = { n, dist: +sum.distanceTo(j).toFixed(3), y: +sum.y.toFixed(2) };
    }
    out.headY = h.j.head.getWorldPosition(new V()).y;
    for (const [k, q] of Object.entries(keep)) h.j[k].quaternion.copy(q);
    return out;
  });
  const near = (b, m) => rig[b].n > 10 && rig[b].dist < m;
  check('the raised left hand is where the rig put it', near('LeftHand', 0.14) && rig.LeftHand.y > rig.headY, rig.LeftHand);
  check('the other hand too', near('RightHand', 0.14), rig.RightHand);
  check('the head', near('Head', 0.2), rig.Head);
  check('both feet', near('LeftFoot', 0.14) && near('RightFoot', 0.14), [rig.LeftFoot, rig.RightFoot]);
  check('the bent knee', near('RightLeg', 0.3), rig.RightLeg);

  // near and far detail by size on screen
  const lod = await page.evaluate(() => {
    const cam = window.__app.engine.camera, d = window.__app.world.taker.model.detail;
    const save = { p: cam.position.clone(), q: cam.quaternion.clone() };
    const hips = d.bones.hips.getWorldPosition(cam.position.clone());
    const at = (dist) => { cam.position.copy(hips).add({ x: 0, y: 0.3, z: dist }); cam.lookAt(hips); cam.updateMatrixWorld(); window.__chars.updateLods(cam, 'high'); return d.lod; };
    const r = { close: at(2), far: at(40), closeAgain: at(2) };
    const parts = (lv) => d.levels[lv].length;
    r.nearParts = parts(0); r.farParts = parts(1);
    cam.position.copy(save.p); cam.quaternion.copy(save.q);
    return r;
  });
  check('close up: full detail; far away: the light version', lod.close === 0 && lod.far === 1 && lod.closeAgain === 0, lod);

  // surface detail: soft skin and fabric sheen, a shaded beard, relaxed hands; Low quality leaves out the costlier
  // extras and raising the quality brings them back
  const surf = await page.evaluate(() => {
    const d = window.__app.world.taker.model.detail, chars = window.__chars, M = d.mats;
    const bend = (side) => {
      const hand = d.bones[side === 'Left' ? 'wristL' : 'wristR'], V = hand.position.constructor;
      const at = (n) => hand.getObjectByName('mixamorig' + side + 'Hand' + n).getWorldPosition(new V());
      const h = hand.getWorldPosition(new V()), m1 = at('Middle1'), m3 = at('Middle3');
      return +(m1.clone().sub(h).angleTo(m3.clone().sub(m1)) * 180 / Math.PI).toFixed(1);
    };
    const r = { beardShade: M.Stubble.userData.density?.value, bendL: bend('Left'), bendR: bend('Right') };
    // (the tests run at Low quality: try High, then Low, then put the game's own tier back)
    const cam = window.__app.engine.camera, tier = window.__app.engine.tier;
    const now = () => ({ surfaces: chars.surfaces, skin: M.Skin.isMeshPhysicalMaterial && M.Skin.sheen > 0, shirt: M.Shirt.isMeshPhysicalMaterial && !!M.Shirt.normalMap });
    chars.updateLods(cam, 'high'); r.high = now();
    chars.updateLods(cam, 'low'); r.low = now();
    chars.updateLods(cam, tier); r.back = { tier, ...now() };
    return r;
  });
  check('skin and kit get the soft sheen and woven detail', surf.high.surfaces && surf.high.skin && surf.high.shirt, surf);
  check('a full beard shades the skin between its hairs', surf.beardShade === 2, surf.beardShade);
  check(`relaxed hands: the fingers curl (${surf.bendL}°, ${surf.bendR}°)`, surf.bendL > 20 && surf.bendR > 20, surf);
  check('Low quality draws the players without the costlier extras (and the game\'s own setting is kept)', !surf.low.surfaces && !surf.low.skin && !surf.low.shirt
    && surf.back.surfaces === (surf.back.tier !== 'low') && surf.back.skin === surf.back.surfaces, surf);

  // the people on the pitch differ
  const looks = await page.evaluate(`${humans}.filter((m) => m.detail && !m.keeper).map((m) => {
    let body = null; m.detail.parts.get('Body').forEach((n) => n.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'Skin' && o.morphTargetInfluences) body = o; }));
    const vis = (p) => (m.detail.parts.get(p) || []).some((o) => o.userData.variantOn !== false);
    return JSON.stringify([body ? body.morphTargetInfluences.map((x) => x.toFixed(2)) : null, m.detail.mats.Skin.color.getHexString(), vis('Hair'), vis('HairShort'), vis('Beard'), vis('Leggings')]);
  })`);
  check(`the players around the box all look different (${new Set(looks).size} of ${looks.length})`, looks.length >= 2 && new Set(looks).size === looks.length, looks.length);
  const hero = await page.evaluate(() => {
    const d = window.__app.world.taker.model.detail, vis = (p) => d.parts.get(p).some((o) => o.userData.variantOn !== false);
    return { hair: vis('Hair'), beard: vis('Beard'), leggings: vis('Leggings'), gloves: vis('Gloves') };
  });
  check('your player starts as the reference footballer (swept-back hair, beard, leggings)', hero.hair && hero.beard && hero.leggings && !hero.gloves, hero);

  const txt = await settingsText(page);
  check('Settings › Graphics says detailed players are in use', /Now using detailed players/.test(txt), txt);
  check('no errors in the browser console (detailed)', errors.length === 0, errors);
  await ctx.close();
}

async function customise(browser) {
  const { ctx, page, errors } = await openGame(browser);
  await page.locator('.menu-item:has-text("My Player")').click(); await sleep(1000);
  check('My Player opens the player card', await page.locator('.pcard').count() === 1);
  await page.locator('button', { hasText: /Edit player/ }).click(); await sleep(1200);
  /** sets the i-th slider on the page the way a finger drag ends: input, then change on release */
  const setRange = (i, v) => page.locator('input[type=range]').nth(i).evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  const size = () => page.evaluate(() => { const s = window.__app.world.taker.model.root.scale; return { w: +s.x.toFixed(3), h: +s.y.toFixed(3) }; });
  const s0 = await size();
  await setRange(0, 108); await setRange(1, 112); await sleep(300);
  const s1 = await size();
  check('Height and Build sliders resize the player (taller, then broader for his height)', s1.h > s0.h + 0.02 && s1.w / s1.h > s0.w / s0.h + 0.02, { s0, s1 });

  await page.locator('.chip', { hasText: /^Face & Hair$/ }).click(); await sleep(1200);
  const chipsText = await page.locator('.chips .chip').allTextContents();
  const all = chipsText.join(' | ');
  const CUTS = ['Swept back', 'Short crop', 'Fade', 'Short sides, long top', 'Man bun', 'Curls', 'Afro', 'Cornrows', 'Box braids', 'Dreadlocks', 'Long', 'Buzz cut', 'Bald'];
  check(`all ${CUTS.length} haircuts on offer: ${CUTS.join(', ')}`, CUTS.every((s) => all.includes(s)), all.slice(0, 400));
  check('five faces to choose from', ['Original', 'Face 2', 'Face 5'].every((s) => all.includes(s)));
  check('three facial hair choices', ['Clean shaven', 'Stubble', 'Short beard'].every((s) => all.includes(s)));
  const sliders = await page.locator('.sculpt input[type=range]').count();
  check(`face sculpt sliders (${sliders})`, sliders === 10, sliders);
  const vis = () => page.evaluate(() => {
    const d = window.__app.world.taker.model.detail, v = (p) => d.parts.get(p).some((o) => o.userData.variantOn !== false);
    let body = null; d.parts.get('Body').forEach((n) => n.traverse((o) => { if (o.isSkinnedMesh && o.morphTargetInfluences && o.material.name === 'Skin') body = o; }));
    const dict = body.morphTargetDictionary, inf = body.morphTargetInfluences;
    const m = Object.fromEntries(Object.keys(dict).map((k) => [k, +inf[dict[k]].toFixed(3)]));
    let afro = 0;
    d.parts.get('HairCurly').forEach((n) => n.traverse((o) => { if (o.isMesh && o.morphTargetDictionary && 'afro' in o.morphTargetDictionary) afro = Math.max(afro, o.morphTargetInfluences[o.morphTargetDictionary.afro]); }));
    const gen = (p) => (d.parts.get(p) ?? []).some((o) => o.userData.variantOn === true);
    const capMat = d.mats.HairCap, hairMat = d.mats.Hair;
    return { hair: v('Hair'), short: v('HairShort'), top: v('HairTop'), curly: v('HairCurly'), long: v('HairLong'), cap: v('HairCap'), afro, beard: v('Beard'), m, shape: Object.keys(dict).filter((k) => k !== 'blink').reduce((s, k) => s + inf[dict[k]], 0),
      dreads: gen('HairDreads'), braids: gen('HairBraids'), bun: gen('HairBun'), capStyle: capMat?.userData.capStyle?.value, clip: hairMat?.userData.fadeClip?.value,
      genTris: ['HairDreads', 'HairBraids', 'HairBun'].map((p) => (d.parts.get(p) ?? []).map((o) => o.geometry.index.count / 3)) };
  });
  const before = await vis();
  await page.locator('.chip', { hasText: /^Short crop$/ }).click(); await sleep(400);
  const crop = await vis();
  check('Short crop swaps the hair model', before.hair && !before.short && crop.short && !crop.hair && crop.cap, { before: { ...before, m: 0 }, crop: { ...crop, m: 0 } });
  // the newer cuts: each shows its own mesh and only that one (the afro is the curls grown by a shape key)
  const onlyCut = (x, key) => ['hair', 'short', 'top', 'curly', 'long'].every((k) => x[k] === (k === key)) && x.cap;
  const cut = async (label) => { await page.locator('.chip', { hasText: new RegExp(`^${label}$`) }).click(); await sleep(400); return vis(); };
  const curls = await cut('Curls'), afro = await cut('Afro'), long = await cut('Long'), top = await cut('Short sides, long top');
  check('Curls: the curly hair, not grown out', onlyCut(curls, 'curly') && curls.afro === 0, { ...curls, m: 0 });
  check('Afro: the same curls grown out by the afro shape', onlyCut(afro, 'curly') && afro.afro === 1, { ...afro, m: 0 });
  check('Long: the long hair', onlyCut(long, 'long'), { ...long, m: 0 });
  check('Short sides, long top: its own hair model', onlyCut(top, 'top'), { ...top, m: 0 });
  // Stage B2: the styles the game draws or builds from the scalp
  const fade = await cut('Fade'), rows = await cut('Cornrows'), dreads = await cut('Dreadlocks'), braids = await cut('Box braids'), bun = await cut('Man bun');
  const noGen = (x) => !x.dreads && !x.braids && !x.bun;
  check('Fade: the short crop trimmed to the top over a faded cap', onlyCut(fade, 'short') && fade.capStyle === 1 && fade.clip === 1 && noGen(fade), { ...fade, m: 0 });
  check('Cornrows: drawn on the cap, no haircut over it', ['hair', 'short', 'top', 'curly', 'long'].every((k) => !rows[k]) && rows.cap && rows.capStyle === 2 && rows.clip === 0 && noGen(rows), { ...rows, m: 0 });
  check('Dreadlocks: generated locks on the head, nothing else', dreads.dreads && !dreads.braids && !dreads.bun && !dreads.hair && dreads.cap && dreads.capStyle === 0, { ...dreads, m: 0 });
  check('Box braids: their own finer locks', braids.braids && !braids.dreads && !braids.short && braids.cap, { ...braids, m: 0 });
  check('Man bun: the swept-back hair with a knot', bun.bun && onlyCut(bun, 'hair') && !bun.dreads, { ...bun, m: 0 });
  const [dT, bT, kT] = dreads.genTris;
  check(`generated hair within budget near and far (dreads ${dT}, braids ${bT}, bun ${kT} triangles)`, dT.length === 2 && dT[0] <= 18000 && dT[1] <= dT[0] / 4 && bT[0] <= 18000 && bT[1] <= bT[0] / 4 && kT[0] < 2000, dreads.genTris);
  const backToTop = await cut('Short sides, long top');
  check('switching away from a generated style hides it again', noGen(backToTop) && backToTop.capStyle === 0, { ...backToTop, m: 0 });
  await page.locator('.chip', { hasText: /^Bald$/ }).click(); await sleep(400);
  const bald = await vis();
  check('Bald: no hair at all', !bald.hair && !bald.short && !bald.cap, { ...bald, m: 0 });
  await page.locator('.chip', { hasText: /^Short beard$/ }).click(); await sleep(400);
  check('Short beard adds the beard', (await vis()).beard);
  await page.locator('.chip', { hasText: /^Clean shaven$/ }).click(); await sleep(400);
  check('Clean shaven removes the beard', !(await vis()).beard);
  await page.locator('.chip', { hasText: /^Face 3$/ }).click(); await sleep(400);
  const f3 = await vis();
  check('another face changes the face shape (the original has none)', before.shape === 0 && f3.shape > 0.3, { before: before.shape, after: f3.shape });
  // sculpt: the Jaw slider runs from narrow (-100) to wide (+100), each end its own shape
  const sculpt = (i, v) => page.locator('.sculpt input[type=range]').nth(i).evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await sculpt(0, 100); await sleep(300);
  const wide = await vis();
  await sculpt(0, -100); await sleep(300);
  const narrow = await vis();
  check('the Jaw slider sculpts a wide jaw at one end and a narrow one at the other', wide.m.jawWide === 1 && wide.m.jawNarrow === 0 && narrow.m.jawNarrow === 1 && narrow.m.jawWide === 0,
    { wide: [wide.m.jawWide, wide.m.jawNarrow], narrow: [narrow.m.jawWide, narrow.m.jawNarrow] });
  await sculpt(3, 100); await sleep(300);
  const nose = await vis();
  check('the Nose size slider changes the nose', nose.m.noseBig === 1, nose.m.noseBig);
  check('a sculpted face shows as Custom', await page.locator('.chip.on', { hasText: /^Custom$/ }).count() === 1);
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).profile.look);
  check('the choices are saved', save.face === 2 && save.hair === 'bald' && save.beard === false && save.facial === 'none' && save.sculpt?.jawWide === -1 && save.sculpt?.noseBig === 1 && save.height === 1.08 && save.build === 1.12, save);
  await page.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/customise.png` : '/dev/null' }).catch(() => {});
  await page.locator('button', { hasText: /Randomise face/ }).click(); await sleep(400);
  const rnd = await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).profile.look.sculpt);
  check('Randomise face makes a new face', !!rnd && Object.keys(rnd).length === 10 && JSON.stringify(rnd) !== JSON.stringify(save.sculpt), rnd);
  await page.locator('button', { hasText: /^Back to preset$/ }).click(); await sleep(400);
  const back = await page.evaluate(() => JSON.parse(localStorage.getItem('penalty-kings-save')).profile.look);
  check('Back to preset returns to Face 3', back.sculpt === undefined && back.face === 2, back);

  // the player card
  await page.locator('.chip', { hasText: /^Player & Body$/ }).click(); await sleep(600);
  await page.locator('button', { hasText: /View your player card/ }).click(); await sleep(1200);
  const card = await page.evaluate(() => ({
    ovr: document.querySelector('.pcard .ovr')?.textContent, attrs: document.querySelectorAll('.pcard .attr').length,
    rank: document.querySelector('.rank-row .display')?.textContent, name: document.querySelector('.pcard .pname')?.textContent,
  }));
  check('the player card: overall rating, six ratings and a rank', +card.ovr >= 40 && +card.ovr <= 60 && card.attrs === 6 && card.rank === 'Unknown' && !!card.name, card);
  await page.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/profile.png` : '/dev/null' }).catch(() => {});
  await page.locator('[data-back]').first().click(); await sleep(800);
  await page.locator('.profile-chip').click(); await sleep(1000);
  check('the main menu profile chip opens the player card', await page.locator('.pcard').count() === 1);
  check('no errors in the browser console (customise)', errors.length === 0, errors);
  await ctx.close();
}

async function training(browser) {
  const { ctx, page, errors } = await openGame(browser);
  const outfit = () => page.evaluate(() => {
    const d = window.__app.world.taker.model.detail, on = (p) => d.parts.get(p).some((o) => o.userData.variantOn !== false);
    return { longTop: on('Top'), matchShirt: on('TopShort'), leggings: on('Leggings'), ownShirt: d.mats.Shirt.map === d.mats.Shirt.userData.orig.map, ownShorts: d.mats.Shorts.map === d.mats.Shorts.userData.orig.map };
  });
  await page.locator('.menu-item:has-text("Training")').click(); await sleep(600);
  await page.locator('.event-card:has-text("Power Training")').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'the first training shot', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const t = await outfit();
  check("in Training you wear the reference sheet's own kit (long-sleeve top, shorts, leggings)", t.longTop && !t.matchShirt && t.leggings && t.ownShirt && t.ownShorts, t);
  await page.screenshot({ path: process.env.E2E_SHOTS ? `${process.env.E2E_SHOTS}/training-kit.png` : '/dev/null' }).catch(() => {});
  // a match afterwards: back in the team kit
  await page.goto(URL); await page.waitForSelector('.menu-item'); await sleep(800);
  const wn = page.locator('.whats-new .btn'); if (await wn.count()) await wn.click();
  await page.locator('.menu-item:has-text("Quick Play")').click(); await sleep(700);
  await page.locator('.chip', { hasText: /^Home$/ }).click();
  await page.locator('text=Kick Off').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'our first kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const m = await outfit();
  check('in a match: the team kit and short-sleeve match shirt', !m.longTop && m.matchShirt && !m.ownShirt, m);
  check('no errors in the browser console (training kit)', errors.length === 0, errors);
  await ctx.close();
}

async function classic(browser) {
  const { ctx, page, errors } = await openGame(browser, { settings: { players: 'classic' } });
  const info = await page.evaluate(`({ state: window.__chars.state, count: window.__chars.count, detailed: ${humans}.some((m) => m.detail) })`);
  check('Classic: the model is not even downloaded and the original players are used', info.state === 'idle' && info.count === 0 && !info.detailed, info);
  const txt = await settingsText(page);
  check('Settings › Graphics says classic players are in use', /Now using classic players/.test(txt), txt);
  await page.locator('.chip', { hasText: /^Detailed$/ }).click(); await sleep(500);
  const restart = page.locator('.btn:has-text("Restart now")');
  check('choosing Detailed offers a restart', await restart.isVisible());
  await restart.click();
  await page.waitForSelector('.menu-item'); await sleep(1500);
  const after = await page.evaluate(`({ state: window.__chars.state, detailed: ${humans}.every((m) => m.detail) })`);
  check('after the restart every player is detailed', after.state === 'ready' && after.detailed, after);
  check('no errors in the browser console (classic)', errors.length === 0, errors);
  await ctx.close();
}

async function fallback(browser) {
  // every request for the model fails (offline first run, a blocked or broken download)
  const { ctx, page, errors } = await openGame(browser, { setup: (c) => c.route('**/*.glb', (r) => r.abort()), ignore: /Failed to load resource/ });
  const info = await page.evaluate(`({ state: window.__chars.state, error: window.__chars.error, detailed: ${humans}.some((m) => m.detail) })`);
  check('a model that cannot load: the game still starts, with classic players', info.state === 'failed' && !info.detailed, info);
  const txt = await settingsText(page);
  check('Settings explains why', /could not load/.test(txt) && /classic players are in use/.test(txt), txt);
  // and a penalty plays out
  await page.goto(URL); await page.waitForSelector('.menu-item'); await sleep(800);
  const wn = page.locator('.whats-new .btn'); if (await wn.count()) await wn.click();
  await page.locator('.menu-item:has-text("Quick Play")').click(); await sleep(700);
  await page.locator('.chip', { hasText: /^Home$/ }).click();
  await page.locator('text=Kick Off').click();
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await waitFor(page, (s) => s.phase === 'aim' && s.role === 'shooter', 'our first kick', 240000);
  await page.evaluate(() => { window.__app.engine.turbo = 1; });
  const n = await page.evaluate(() => window.__e2e.results.length);
  await page.keyboard.down('Space'); await sleep(400); await page.keyboard.up('Space');
  await page.evaluate(() => { window.__app.engine.turbo = 4; });
  await page.waitForFunction((b) => window.__e2e.results.length > b, n, { timeout: 180000 });
  const r = await page.evaluate(() => window.__e2e.results[window.__e2e.results.length - 1]);
  check('and a penalty plays out with the classic players', ['goal', 'saved', 'missed', 'post', 'bar'].includes(r.outcome), r.outcome);
  check('no errors in the browser console (fallback)', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  const browser = await launch();
  const tests = { detailed, customise, training, classic, fallback };
  for (const name of only) {
    console.log(`\n── ${name} ──`);
    try { await tests[name](browser); } catch (e) { check(`${name} ran to the end`, false, String(e).split('\n')[0]); }
  }
  await browser.close();
  finish();
})();
