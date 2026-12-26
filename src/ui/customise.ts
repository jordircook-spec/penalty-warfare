import type { App } from '../game/App';
import { h, clear } from './dom';
import { page, backBtn, chips, swatches, nav, ask } from './common';
import { badgeDataURL } from './badge';
import { flagDataURL } from './flags';
import { Store, type SquadMate } from '../core/Store';
import { SKIN_TONES, HAIR_COLORS, HAIR_STYLES, nationById } from '../data/teams';
import { ITEMS } from '../data/items';
import type { BadgeEmblem, BadgePattern, BadgeShape, HairStyle, KitPattern } from '../data/types';
import * as C from '../animation/clips';
import { Audio } from '../audio/AudioEngine';
import { ownedSeasonItems, ballDesign } from '../modes/Season';
import { CharacterAsset, hairModel, SCULPT, PAIRED, variationOf, morphsToSculpt } from '../player/CharacterAsset';
import { SEASON_CELEBRATIONS } from '../modes/Season';
import { withTabs } from './tabs';
import { defaultSquad, KEEPER_NAME, moveInOrder, numberTakenBy, randomLook, squad, SQUAD_HAIR, swapNumberWithYou } from '../modes/squad';

const DETAILED_HAIR: [HairStyle, string][] = [['quiff', 'Swept back'], ['short', 'Short crop'], ['fade', 'Fade'], ['mohawk', 'Short sides, long top'], ['bun', 'Man bun'], ['curly', 'Curls'], ['afro', 'Afro'], ['cornrows', 'Cornrows'], ['braids', 'Box braids'], ['dreads', 'Dreadlocks'], ['long', 'Long'], ['buzz', 'Buzz cut'], ['bald', 'Bald']];
/** the detailed-model style a saved hairstyle shows as */
function detailedHair(h: HairStyle): HairStyle {
  if (DETAILED_HAIR.some(([v]) => v === h)) return h;
  return hairModel(h) === 'Hair' ? 'quiff' : 'short';
}

const KIT_COLORS = ['#ffffff', '#111111', '#c8102e', '#0d1b3d', '#0057b8', '#6cabdd', '#008f4c', '#ffd400', '#f5c518', '#ff7a00', '#5b2a86', '#a50044', '#7a1f2b', '#00c2a8', '#ff2e88', '#9aa0a8'];

/** `tab`: opened from the Customise tab, so the tab bar shows (leaving by it applies your changes first). */
export type LockerTab = 'player' | 'face' | 'kit' | 'badge' | 'squad' | 'style' | 'season';
export function customiseScreen(app: App, back?: () => void, inTabs = false, start: LockerTab = 'player') {
  app.enterMenuScene('custom');
  app.customiseCamera();
  const P = Store.profile, owned = (id: string) => Store.career.owned.includes(id) || ITEMS.find((i) => i.id === id)?.price === 0;
  const w = app.world;
  const apply = (keeperPreview = false) => {
    w.taker.model.setLook(P.look);
    w.taker.model.setKeeperGear(keeperPreview);
    w.taker.model.setKit(keeperPreview ? P.team.gkKit : P.team.kit, keeperPreview ? 1 : P.number, P.team.badge, P.name.split(' ').pop());
    Store.save();
  };
  apply();
  let tab: LockerTab = start;
  /** the squad member being edited: 1..4 a teammate, 'gk' your goalkeeper (shown on the 3D model meanwhile) */
  let editing: number | 'gk' | null = null;
  const showMate = (m: SquadMate, keeper: boolean) => {
    w.taker.model.setLook(keeper ? { ...m.look, gloves: P.look.gloves } : m.look);
    w.taker.model.setKeeperGear(keeper);
    w.taker.model.setKit(keeper ? P.team.gkKit : P.team.kit, m.number, P.team.badge, m.name.split(' ').pop());
    Store.save();
  };
  const content = h('div');
  const tabs = h('div', { class: 'chips tab-row', style: { marginBottom: '14px' } });
  const badgeImg = h('img', { src: badgeDataURL(P.team.badge, 160), style: { width: '110px' } }) as HTMLImageElement;
  const refreshBadge = () => { badgeImg.src = badgeDataURL(P.team.badge, 160); apply(); };
  const section = (label: string, el: HTMLElement) => h('div', { style: { marginBottom: '16px' } }, h('div', { class: 'label' }, label), el);

  const renderTabs = () => {
    clear(tabs);
    for (const [k, l] of [['player', 'Player & Body'], ['face', 'Face & Hair'], ['kit', 'Team & Kits'], ['badge', 'Badge'], ['squad', 'Squad'], ['style', 'Run-up & Celebration'], ['season', '★ Season Items']] as const)
      tabs.append(h('div', { class: `chip ${tab === k ? 'on' : ''}`, onclick: () => {
        const was = tab; tab = k; Audio.ui('move');
        if ((was === 'face') !== (k === 'face')) app.customiseCamera(k === 'face');
        if (was === 'squad' && k !== 'squad' && editing !== null) { editing = null; apply(); }
        renderTabs(); render();
      } }, l));
    // keep the chosen tab in sight in the scrolling chip row (it may open on Squad, off to the right)
    requestAnimationFrame(() => { const on = tabs.querySelector<HTMLElement>('.chip.on'); if (on) tabs.scrollLeft = Math.max(0, on.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2); });
  };
  const render = () => {
    clear(content);
    if (tab === 'player') {
      const name = h('input', { type: 'text', value: P.name, maxlength: '18' }) as HTMLInputElement;
      name.oninput = () => { P.name = name.value || 'Player'; apply(); };
      const num = h('input', { type: 'text', inputmode: 'numeric', value: String(P.number), maxlength: '2', style: { width: '80px' } }) as HTMLInputElement;
      num.oninput = () => { const n = parseInt(num.value); if (n >= 1 && n <= 99) { if (n !== P.number) swapNumberWithYou(n, P.number); P.number = n; apply(); } };
      const range = (label: string, key: 'height' | 'build', min: number, max: number, ends: [string, string]) => {
        const inp = h('input', { type: 'range', min: String(min * 100), max: String(max * 100), value: String(P.look[key] * 100) }) as HTMLInputElement;
        inp.oninput = () => { P.look[key] = +inp.value / 100; apply(); };
        return section(label, h('div', { class: 'slider-row' }, h('span', { class: 'muted' }, ends[0]), inp, h('span', { class: 'muted' }, ends[1])));
      };
      content.append(
        h('div', { class: 'row', style: { alignItems: 'flex-start' } }, h('div', { style: { flex: 1 } }, section('Name', name)), section('Shirt number', num)),
        section('Skin tone', swatches(SKIN_TONES, P.look.skin, (c) => { P.look.skin = c; apply(); }, false)),
        range('Height', 'height', 0.92, 1.08, ['1.65 m', '1.93 m']), range('Build', 'build', 0.88, 1.12, ['Slim', 'Powerful']),
        ...(CharacterAsset.active ? [section('Legwear', chips([{ v: 'leggings', label: 'Leggings + low socks' }, { v: 'socks', label: 'High socks' }], variationOf(P.look, false).leggings ? 'leggings' : 'socks', (v) => { P.look.legs = v as 'leggings' | 'socks'; apply(); }))] : []),
        section('Boots', chips([...ITEMS.filter((i) => i.kind === 'boots').map((i) => ({ v: i.value, label: i.name, locked: !owned(i.id), title: owned(i.id) ? '' : 'Unlock in the Career shop' })), ...ownedSeasonItems('boots').map((i) => ({ v: i.value, label: `★ ${i.name}`, title: 'Season Pass reward' }))], P.look.boots, (v) => { P.look.boots = v; apply(); })),
        section('Goalkeeper gloves', chips([...ITEMS.filter((i) => i.kind === 'gloves').map((i) => ({ v: i.value, label: i.name, locked: !owned(i.id), title: owned(i.id) ? '' : 'Unlock in the Career shop' })), ...ownedSeasonItems('gloves').map((i) => ({ v: i.value, label: `★ ${i.name}`, title: 'Season Pass reward' }))], P.look.gloves, (v) => { P.look.gloves = v; apply(true); })),
        h('button', { class: 'btn small', onclick: () => { apply(); nav.profile(); } }, 'View your player card ›'),
      );
    } else if (tab === 'face') {
      const L = P.look;
      const facial = L.facial ?? (L.beard ? 'beard' : 'stubble');
      const setFacial = (v: 'none' | 'stubble' | 'beard') => { L.facial = v; L.beard = v === 'beard'; apply(); };
      const sliders = h('div', { class: 'sculpt' });
      if (CharacterAsset.active) {
        const cur = L.sculpt ?? morphsToSculpt(variationOf(L, false).morphs), wasCustom = !!L.sculpt;
        for (const [key, label, lo, hi] of SCULPT) {
          const paired = !!PAIRED[key];
          const inp = h('input', { type: 'range', min: paired ? '-100' : '0', max: '100', value: String(Math.round((cur[key] ?? 0) * 100)), 'aria-label': label }) as HTMLInputElement;
          inp.oninput = () => { L.sculpt = { ...(L.sculpt ?? cur), [key]: +inp.value / 100 }; apply(); };
          // once the finger lifts, the first sculpt shows as Custom (redrawn then, not mid-drag)
          inp.onchange = () => { if (!wasCustom && L.sculpt) render(); };
          sliders.append(h('div', { class: 'sculpt-row' }, h('div', { class: 'label' }, label), h('div', { class: 'slider-row' }, h('span', { class: 'muted' }, lo), inp, h('span', { class: 'muted' }, hi))));
        }
      }
      const randomise = () => {
        const s: Record<string, number> = {};
        for (const [key] of SCULPT) { const r = Math.random(); s[key] = PAIRED[key] ? (r * 2 - 1) * 0.85 : Math.max(0, r * 1.3 - 0.35) * 0.9; }
        L.sculpt = s; Audio.ui('select'); apply(); render();
      };
      content.append(
        ...(CharacterAsset.active ? [
          section('Face', chips([...[0, 1, 2, 3, 4].map((f) => ({ v: String(f), label: f === 0 ? 'Original' : `Face ${f + 1}` })), ...(L.sculpt ? [{ v: 'custom', label: 'Custom' }] : [])], L.sculpt ? 'custom' : String(L.face ?? 0), (v) => { if (v === 'custom') return; L.face = +v; delete L.sculpt; apply(); render(); })),
          h('div', { class: 'row', style: { gap: '8px', margin: '-4px 0 14px' } },
            h('button', { class: 'btn small', onclick: randomise }, '🎲 Randomise face'),
            L.sculpt ? h('button', { class: 'btn small', onclick: () => { delete L.sculpt; apply(); render(); } }, 'Back to preset') : null),
          section('Face shape: move any slider to sculpt your own', sliders),
          section('Hair style', chips(DETAILED_HAIR.map(([v, label]) => ({ v, label })), detailedHair(L.hair), (v) => { L.hair = v as HairStyle; apply(); })),
        ] : [section('Hair style', chips(HAIR_STYLES.map((st) => ({ v: st, label: st })), L.hair, (v) => { L.hair = v as HairStyle; apply(); }))]),
        section('Hair colour', swatches(HAIR_COLORS, L.hairColor, (c) => { L.hairColor = c; apply(); })),
        section('Facial hair', chips([{ v: 'none', label: 'Clean shaven' }, { v: 'stubble', label: 'Stubble' }, { v: 'beard', label: 'Short beard' }], facial, (v) => setFacial(v as 'none' | 'stubble' | 'beard'))),
        CharacterAsset.active ? h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Every player in the game gets their own mix of these features, so no two faces are the same.') : h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Face shapes need the detailed players: Settings › Graphics › Player models.'),
      );
    } else if (tab === 'kit') {
      const tn = h('input', { type: 'text', value: P.team.name, maxlength: '22' }) as HTMLInputElement;
      tn.oninput = () => { P.team.name = tn.value || 'My FC'; Store.save(); };
      const ts = h('input', { type: 'text', value: P.team.short, maxlength: '3', style: { width: '90px', textTransform: 'uppercase' } }) as HTMLInputElement;
      ts.oninput = () => { P.team.short = (ts.value || 'MYF').toUpperCase(); Store.save(); };
      const patterns: { v: KitPattern; id?: string }[] = [{ v: 'plain' }, { v: 'stripes' }, { v: 'pinstripe' }, { v: 'hoops', id: 'kit_hoops' }, { v: 'sash', id: 'kit_sash' }, { v: 'chevron', id: 'kit_chevron' }, { v: 'halves', id: 'kit_halves' }];
      const k = P.team.kit, g = P.team.gkKit;
      content.append(
        section('You play for', h('div', { class: 'row' },
          h('img', { src: P.nation ? flagDataURL(P.nation, 40) : badgeDataURL(P.team.badge, 64), style: { width: P.nation ? '54px' : '40px', height: P.nation ? '36px' : '40px', borderRadius: '2px' } }),
          h('div', { class: 'display', style: { fontSize: '24px', fontWeight: '800', flex: '1' } }, P.team.name),
          h('button', { class: 'btn small', onclick: () => nav.nation(() => nav.customise()) }, P.nation ? 'Change nation' : 'Choose a nation'))),
        P.nation ? h('div', { class: 'muted', style: { fontSize: '12px', margin: '-6px 0 14px' } }, 'National kit loaded. You can still change the colours and design below.')
          : h('div', { class: 'row', style: { alignItems: 'flex-start' } }, h('div', { style: { flex: 1 } }, section('Club name', tn)), section('Short', ts)),
        section('Shirt design', chips(patterns.map((p) => ({ v: p.v, label: p.v, locked: !!p.id && !owned(p.id), title: p.id && !owned(p.id) ? 'Unlock in the Career shop' : '' })), k.pattern, (v) => { k.pattern = v; apply(); })),
        section('Primary colour', swatches(KIT_COLORS, k.primary, (c) => { k.primary = c; apply(); })),
        section('Secondary colour', swatches(KIT_COLORS, k.secondary, (c) => { k.secondary = c; apply(); })),
        section('Shorts', swatches(KIT_COLORS, k.shorts, (c) => { k.shorts = c; apply(); })),
        section('Socks', swatches(KIT_COLORS, k.socks, (c) => { k.socks = c; apply(); })),
        h('div', { class: 'label', style: { marginTop: '20px', color: 'var(--gold)' } }, 'Goalkeeper kit'),
        section('GK primary', swatches(['#ff3d7f', '#28d17c', '#ffd400', '#ff6a00', '#00d4ff', '#7b2ff7', '#111111', '#d5ff3f'], g.primary, (c) => { g.primary = c; g.socks = c; apply(true); })),
        section('GK secondary / shorts', swatches(['#1b0b14', '#111111', '#ffffff', '#0b3d24', '#222222', '#002a40'], g.secondary, (c) => { g.secondary = c; g.shorts = c; apply(true); })),
      );
    } else if (tab === 'badge') {
      const b = P.team.badge;
      if (P.nation) {
        content.append(
          h('div', { class: 'row', style: { gap: '24px', marginBottom: '16px' } }, badgeImg, h('div', { class: 'muted', style: { fontSize: '13px', lineHeight: '1.6' } }, `Playing for ${P.team.name}: your badge is the national flag. Pick the shape it sits in, or switch back to your own club in Team & Kits to design a crest.`)),
          section('Shape', chips((['shield', 'circle', 'crest', 'hex', 'diamond'] as BadgeShape[]).map((v) => ({ v, label: v })), b.shape, (v) => { b.shape = v; refreshBadge(); })),
          section('Border', swatches(['#ffffff', '#111111', '#f5c518', '#c0c7d0'], b.c3, (c) => { b.c3 = c; refreshBadge(); }, false)),
        );
        return;
      }
      content.append(
        h('div', { class: 'row', style: { gap: '24px', marginBottom: '16px' } }, badgeImg, h('div', { class: 'muted', style: { fontSize: '13px', lineHeight: '1.6' } }, 'Original crest designs. Your badge appears on the shirt, scoreboard and menus.')),
        section('Shape', chips((['shield', 'circle', 'crest', 'hex', 'diamond'] as BadgeShape[]).map((v) => ({ v, label: v })), b.shape, (v) => { b.shape = v; refreshBadge(); })),
        section('Pattern', chips((['plain', 'stripes', 'halves', 'sash', 'chevron', 'quarters'] as BadgePattern[]).map((v) => ({ v, label: v })), b.pattern, (v) => { b.pattern = v; refreshBadge(); })),
        section('Emblem', chips((['crown', 'star', 'bolt', 'ball', 'tower', 'wave', 'lion', 'eagle', 'anchor', 'flame'] as BadgeEmblem[]).map((v) => ({ v, label: v })), b.emblem, (v) => { b.emblem = v; refreshBadge(); })),
        section('Main colour', swatches(KIT_COLORS, b.c1, (c) => { b.c1 = c; refreshBadge(); })),
        section('Pattern colour', swatches(KIT_COLORS, b.c2, (c) => { b.c2 = c; refreshBadge(); })),
        section('Trim & emblem', swatches(KIT_COLORS, b.c3, (c) => { b.c3 = c; refreshBadge(); })),
      );
    } else if (tab === 'squad') {
      content.append(...squadTab());
    } else if (tab === 'season') {
      const kits = ownedSeasonItems('kit'), balls = ownedSeasonItems('ball'), titles = ownedSeasonItems('title'), frames = ownedSeasonItems('frame');
      const none = (what: string) => h('div', { class: 'muted', style: { fontSize: '13px' } }, `No ${what} yet. Earn them on the Season Pass.`);
      content.append(
        h('div', { class: 'muted', style: { fontSize: '13px', marginBottom: '16px', lineHeight: '1.5' } }, 'Rewards from the Season Pass. Season boots and gloves are in the Player tab. These stay yours after the season ends.'),
        section('Season kits', kits.length ? chips(kits.map((i) => ({ v: i.id, label: i.name })), '', (id) => { const it = kits.find((x) => x.id === id)!; Object.assign(P.team.kit, it.value); apply(); app.toast(`${it.name} on. Fine-tune the colours in Team & Kits.`); }) : none('season kits')),
        section('Match ball', chips([{ v: '', label: 'PW Pro (standard)' }, ...balls.map((i) => ({ v: i.id, label: i.name }))], P.ball, (v) => { P.ball = v; Store.save(); w.ball?.setDesign(ballDesign()); })),
        section('Title (shown under your name)', chips([{ v: '', label: 'None' }, ...titles.map((i) => ({ v: i.id, label: i.name }))], P.title, (v) => { P.title = v; Store.save(); })),
        section('Badge frame', chips([{ v: '', label: 'None' }, ...frames.map((i) => ({ v: i.id, label: i.name }))], P.frame, (v) => { P.frame = v; Store.save(); })),
        h('button', { class: 'btn small', style: { marginTop: '6px' }, onclick: () => nav.season() }, 'Open Season Pass'),
      );
    } else {
      content.append(
        section('Penalty run-up', chips(ITEMS.filter((i) => i.kind === 'runup').map((i) => ({ v: i.value, label: i.name, locked: !owned(i.id), title: i.desc })), P.runup, (v) => { P.runup = v; Store.save(); })),
        h('div', { class: 'muted', style: { fontSize: '12px', marginBottom: '18px' } }, ITEMS.filter((i) => i.kind === 'runup').map((i) => `${i.name}: ${i.desc}`).join(' · ')),
        section('Goal celebration', chips([...ITEMS.filter((i) => i.kind === 'celebration').map((i) => ({ v: i.value, label: i.name, locked: !owned(i.id), title: i.desc })),
          ...SEASON_CELEBRATIONS.filter(([v]) => ownedSeasonItems('celebration').some((i) => i.value === v)).map(([v, label]) => ({ v, label: `★ ${label}`, title: 'Season Pass reward' }))], P.celebration, (v) => {
          P.celebration = v; Store.save();
          w.taker.anim.play(C.CELEBRATIONS[v] === C.kneeSlide ? C.kneeSlide : C.CELEBRATIONS[v] ?? C.fistPump, { fade: 0.3, restart: true });
          setTimeout(() => w.taker.anim.play(C.idle, { fade: 0.5 }), 2600);
        })),
        h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Locked items can be bought in the Career shop.'),
      );
    }
  };
  /** Squad: the order your five take penalties in, and (for your own club) your teammates' and keeper's names, numbers and looks */
  function squadTab(): HTMLElement[] {
    const sq = squad(), nat = P.nation ? nationById(P.nation) : undefined, team = app.userTeam;
    /** each row's name and number labels, updated as you type (no re-render while an input has focus) */
    const labels = new Map<SquadMate, { name: HTMLElement; num: HTMLElement }>();
    const relabel = (m: SquadMate) => { const l = labels.get(m); if (l) { l.name.textContent = m.name; l.num.textContent = String(m.number); } };
    const editor = (m: SquadMate, keeper: boolean) => {
      const name = h('input', { type: 'text', value: m.name, maxlength: '18', 'aria-label': 'Name' }) as HTMLInputElement;
      name.oninput = () => { m.name = name.value.trim() || (keeper ? KEEPER_NAME : 'Player'); relabel(m); showMate(m, keeper); };
      const num = h('input', { type: 'text', inputmode: 'numeric', value: String(m.number), maxlength: '2', style: { width: '74px' }, 'aria-label': 'Shirt number' }) as HTMLInputElement;
      const clash = h('div', { class: 'sq-clash' });
      num.oninput = () => {
        const n = parseInt(num.value), who = n >= 1 && n <= 99 ? numberTakenBy(n, m) : null;
        clash.textContent = who ? `#${n} is ${who}'s number` : '';
        num.classList.toggle('bad', !!who || !(n >= 1 && n <= 99));
        if (n >= 1 && n <= 99 && !who) { m.number = n; relabel(m); showMate(m, keeper); }
      };
      const L = m.look, facial = L.facial ?? (L.beard ? 'beard' : 'stubble');
      const range = (label: string, key: 'height' | 'build', min: number, max: number) => {
        const inp = h('input', { type: 'range', min: String(min * 100), max: String(max * 100), value: String(Math.round(L[key] * 100)), 'aria-label': label }) as HTMLInputElement;
        inp.oninput = () => { L[key] = +inp.value / 100; showMate(m, keeper); };
        return section(label, inp);
      };
      return h('div', { class: 'sq-editor' },
        h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '10px' } }, h('div', { style: { flex: 1 } }, section('Name', name)), section('Number', num)),
        clash,
        section('Skin', swatches(SKIN_TONES, L.skin, (c) => { L.skin = c; showMate(m, keeper); }, false)),
        section('Hair', chips(SQUAD_HAIR.map((v) => ({ v, label: DETAILED_HAIR.find(([k]) => k === v)?.[1] ?? v })), detailedHair(L.hair), (v) => { L.hair = v as HairStyle; showMate(m, keeper); })),
        section('Hair colour', swatches(HAIR_COLORS, L.hairColor, (c) => { L.hairColor = c; showMate(m, keeper); }, false)),
        section('Facial hair', chips([{ v: 'none', label: 'Clean-shaven' }, { v: 'stubble', label: 'Stubble' }, { v: 'beard', label: 'Beard' }], facial, (v) => { L.facial = v as 'none' | 'stubble' | 'beard'; L.beard = v === 'beard'; showMate(m, keeper); })),
        range('Height', 'height', 0.9, 1.1), range('Build', 'build', 0.85, 1.15),
        h('div', { class: 'row', style: { gap: '8px' } },
          h('button', { class: 'btn small', onclick: () => { m.look = randomLook(m.look); Audio.ui('select'); showMate(m, keeper); render(); } }, 'Random look'),
          h('button', { class: 'btn small primary', onclick: () => { editing = null; apply(); render(); } }, 'Done')),
        keeper ? h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, 'Your keeper wears the gloves you picked in Player & Body, and the goalkeeper kit from Team & Kits.') : null);
    };
    const open = (who: number | 'gk', m: SquadMate, keeper: boolean) => { editing = editing === who ? null : who; if (editing === null) apply(); else showMate(m, keeper); Audio.ui('move'); render(); };
    const rows = h('div', { class: 'sq-list', role: 'list' });
    sq.order.forEach((who, pos) => {
      const t = team.takers[pos], mate = who > 0 && !nat ? sq.mates[who - 1] : null, isOpen = editing === who && !!mate;
      const nameEl = h('b', {}, t.name), numEl = h('span', { class: 'sq-num' }, String(t.number));
      if (mate) labels.set(mate, { name: nameEl, num: numEl });
      rows.append(h('div', { class: `sq-row ${who === 0 ? 'you' : ''} ${isOpen ? 'open' : ''}`, role: 'listitem' },
        h('span', { class: 'sq-pos' }, String(pos + 1)),
        numEl,
        h('span', { class: 'sq-name' }, nameEl, who === 0 ? h('small', {}, 'You') : h('small', {}, t.style)),
        h('span', { class: 'sq-moves' },
          h('button', { class: 'sq-mv', 'aria-label': `Move ${t.name} earlier`, disabled: pos === 0, onclick: () => { moveInOrder(pos, -1); Audio.ui('move'); render(); } }, '▲'),
          h('button', { class: 'sq-mv', 'aria-label': `Move ${t.name} later`, disabled: pos === 4, onclick: () => { moveInOrder(pos, 1); Audio.ui('move'); render(); } }, '▼')),
        mate ? h('button', { class: 'btn small sq-ed', onclick: () => open(who, mate, false) }, isOpen ? 'Close' : 'Edit') : null));
      if (isOpen && mate) rows.append(editor(mate, false));
    });
    const gk = team.keeper, gkOpen = editing === 'gk' && !nat;
    const gkName = h('b', {}, gk.name), gkNum = h('span', { class: 'sq-num' }, String(gk.number));
    if (!nat) labels.set(sq.keeper, { name: gkName, num: gkNum });
    const keeperRow = h('div', { class: `sq-row gk ${gkOpen ? 'open' : ''}` },
      h('span', { class: 'sq-pos' }, 'GK'),
      gkNum,
      h('span', { class: 'sq-name' }, gkName, h('small', {}, 'Goalkeeper')),
      !nat ? h('button', { class: 'btn small sq-ed', onclick: () => open('gk', sq.keeper, true) }, gkOpen ? 'Close' : 'Edit') : null);
    return [
      h('div', { class: 'muted', style: { fontSize: '13px', lineHeight: '1.5', marginBottom: '12px' } }, nat
        ? `Playing for ${nat.name}: the national squad takes the field. Set the order you take penalties in, or switch to your own club to name and style your teammates.`
        : 'Your club, your squad. Set who takes penalties first, and give your teammates and keeper their names, numbers and looks. Ratings stay as they are: your club’s rating rises with your level.'),
      section('Penalty order', rows),
      section('Goalkeeper', h('div', { class: 'sq-list' }, keeperRow, gkOpen ? editor(sq.keeper, true) : null)),
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn small', onclick: () => nav.nation(() => nav.customise()) }, nat ? 'Play for my own club' : 'Play for a nation'),
        !nat ? h('button', { class: 'btn small', onclick: async () => {
          if (!(await ask('Reset your squad? Your teammates and keeper go back to their original names, numbers and looks, and you take the first penalty again.', 'Reset', 'Cancel', true))) return;
          P.squad = defaultSquad(); editing = null; apply(); render();
        } }, 'Reset squad') : null),
    ];
  }

  renderTabs(); render();
  const body = h('div', { style: { maxWidth: '560px' } }, tabs, h('div', { class: 'card' }, content));
  const pg = page(inTabs ? 'Customise' : start === 'squad' ? 'My team' : 'My Player', 'Locker Room', body, h('div', { class: 'row' }, backBtn(() => { apply(); if (back) back(); else { app.enterMenuScene(); nav.menu(); } })), true, true);
  app.show(inTabs ? withTabs(pg, 'customise', apply) : pg);
}
