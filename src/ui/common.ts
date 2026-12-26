import { h, clear } from './dom';
import { badgeDataURL } from './badge';
import type { Difficulty, StadiumId, TeamDef } from '../data/types';
import { DIFFICULTIES } from '../data/difficulty';
import { STADIUMS } from '../data/stadiums';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

export const nav: {
  menu: () => void; quick: () => void; tournament: () => void; career: () => void; training: () => void; customise: (back?: () => void, tab?: boolean, start?: 'player' | 'face' | 'kit' | 'badge' | 'squad' | 'style' | 'season') => void; settings: () => void;
  freeKicks: () => void; missions: () => void; tutorial: () => void; season: () => void; nation: (back?: () => void, first?: boolean) => void; local: () => void;
  stats: (back?: () => void, tab?: boolean) => void; profile: () => void; store: (focus?: 'coins') => void; more: () => void;
} = {} as any;

/** `stage`: a page about your player; in portrait the top of the screen stays clear so the 3D player shows above it. */
export function page(crumb: string, title: string, body: HTMLElement, foot: HTMLElement | null, clearBg = false, stage = false) {
  return h('div', { class: `page ${clearBg ? 'clear' : ''} ${stage ? 'stage' : ''}` },
    h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'crumb' }, crumb), h('h1', {}, title))),
    h('div', { class: 'page-body' }, body),
    foot ? h('div', { class: 'page-foot' }, foot) : null);
}
/** In-game yes/no dialog (window.confirm is blocked in some embeds and looks out of place on phones). */
/** Yes/no dialog. With `danger`, Cancel is the highlighted default (Enter, controller A) and the red button must be chosen on purpose. */
export function ask(question: string, yes = 'Yes', no = 'Cancel', danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (v: boolean) => { Audio.ui(v ? 'select' : 'back'); m.remove(); resolve(v); };
    const m = h('div', { class: 'modal dialog' }, h('div', { class: 'box' },
      h('h2', { style: { fontSize: '30px' } }, question),
      h('button', { class: danger ? 'btn danger' : 'btn primary', onclick: () => done(true) }, yes),
      h('button', { class: danger ? 'btn primary' : 'btn', 'data-back': '', onclick: () => done(false) }, no)));
    document.getElementById('ui')!.append(m);
  });
}

export function backBtn(fn = () => nav.menu()) { return h('button', { class: 'btn', 'data-back': '', onclick: () => { Audio.ui('back'); fn(); } }, '‹ Back'); }

export function stadiumUnlocked(id: StadiumId) {
  const s = STADIUMS.find((x) => x.id === id)!;
  const item = { street: 'st_street', international: 'st_intl' }[id as 'street' | 'international'];
  return Store.career.level >= s.unlockLevel || (item ? Store.career.owned.includes(item) : true);
}

const STADIUM_BG: Record<StadiumId, string> = {
  grand: 'linear-gradient(160deg, #e07a4a 0%, #4a2a5a 50%, #141a3c 100%)',
  night: 'linear-gradient(160deg, #0b1530 0%, #1a3a8a 50%, #02040b 100%)',
  street: 'linear-gradient(160deg, #ff3cac 0%, #2b1840 50%, #0a0a12 100%)',
  international: 'linear-gradient(160deg, #a9d1f5 0%, #2d6fd1 50%, #1d3a12 100%)',
};

export function stadiumPicker(value: StadiumId, onChange: (s: StadiumId) => void) {
  const wrap = h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(2, 1fr)' } });
  const render = () => {
    clear(wrap);
    for (const s of STADIUMS) {
      const ok = stadiumUnlocked(s.id);
      wrap.append(h('div', {
        class: `stadium-tile ${s.id === value ? 'on' : ''} ${ok ? '' : 'locked'}`, style: { background: STADIUM_BG[s.id] },
        title: ok ? s.subtitle : `Unlock at career level ${s.unlockLevel} or buy it in the Career shop`,
        onclick: () => { if (!ok) return; value = s.id; Audio.ui('move'); onChange(s.id); render(); },
      }, h('div', { class: 'nm' }, s.name), h('div', { class: 'sb' }, ok ? `${s.capacity} · ${s.subtitle}` : `🔒 Career level ${s.unlockLevel}`)));
    }
  };
  render();
  return wrap;
}

export function difficultyPicker(value: Difficulty, onChange: (d: Difficulty) => void) {
  const wrap = h('div', {});
  const desc = h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '8px' } });
  const chips = h('div', { class: 'chips' });
  const render = () => {
    clear(chips);
    for (const d of DIFFICULTIES) chips.append(h('div', { class: `chip ${d.id === value ? 'on' : ''}`, onclick: () => { value = d.id; Audio.ui('move'); onChange(d.id); render(); } }, d.label));
    desc.textContent = DIFFICULTIES.find((d) => d.id === value)!.desc;
  };
  render();
  wrap.append(chips, desc);
  return wrap;
}

export function teamPicker(teams: TeamDef[], value: string, onChange: (id: string) => void, exclude?: () => string) {
  const wrap = h('div', { class: 'grid team-grid', style: { gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' } });
  const render = () => {
    clear(wrap);
    for (const t of teams) {
      const dis = exclude?.() === t.id;
      wrap.append(h('div', { class: `team-tile ${t.id === value ? 'on' : ''}`, style: { opacity: dis ? '0.35' : '1' }, onclick: () => { if (dis) return; value = t.id; Audio.ui('move'); onChange(t.id); render(); } },
        h('img', { src: badgeDataURL(t.badge, 64) }), h('div', {}, h('div', { class: 'nm' }, t.name), h('div', { class: 'muted', style: { fontSize: '11px' } }, t.id === 'user' ? (t.custom ? 'Your club' : `Your nation · ${t.city}`) : t.city)), h('div', { class: 'rt' }, String(t.rating))));
    }
  };
  render();
  return { el: wrap, render };
}

export function chips<T extends string>(options: { v: T; label: string; locked?: boolean; title?: string }[], value: T, onChange: (v: T) => void) {
  const wrap = h('div', { class: 'chips' });
  const render = () => {
    clear(wrap);
    for (const o of options) wrap.append(h('div', { class: `chip ${o.v === value ? 'on' : ''} ${o.locked ? 'locked' : ''}`, title: o.title ?? '', onclick: () => { if (o.locked) return; value = o.v; Audio.ui('move'); onChange(o.v); render(); } }, o.label));
  };
  render();
  return wrap;
}

export function swatches(colors: string[], value: string, onChange: (c: string) => void, allowCustom = true) {
  const wrap = h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '8px' } });
  const render = () => {
    clear(wrap);
    for (const c of colors) wrap.append(h('div', { class: `swatch ${c.toLowerCase() === value.toLowerCase() ? 'on' : ''}`, style: { background: c }, onclick: () => { value = c; onChange(c); render(); } }));
    if (allowCustom) { const inp = h('input', { type: 'color', value }) as HTMLInputElement; inp.oninput = () => { value = inp.value; onChange(inp.value); }; wrap.append(inp); }
  };
  render();
  return wrap;
}

/** Pick a kit for the away team that doesn't clash with the home kit. */
export function resolveKits(home: TeamDef, away: TeamDef, homeKind: 'home' | 'away', awayKind: 'home' | 'away' | 'auto') {
  const hk = homeKind === 'home' ? home.kit : home.away;
  let ak = awayKind === 'away' ? away.away : away.kit;
  if (awayKind === 'auto') {
    const dist = (a: string, b: string) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.abs((x >> 16) - (y >> 16)) + Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)) + Math.abs((x & 255) - (y & 255)); };
    ak = dist(hk.primary, away.kit.primary) < 160 ? away.away : away.kit;
  }
  return { homeKit: { ...hk }, awayKit: { ...ak } };
}
