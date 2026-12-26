import type { App } from '../game/App';
import { setNation } from '../game/App';
import { h } from './dom';
import { page } from './common';
import { BASE_TEAMS } from '../data/teams';
import { flagDataURL } from './flags';
import { badgeDataURL } from './badge';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

const REGIONS = ['Europe', 'South America', 'North America', 'Africa', 'Asia', 'Oceania'];

/** Pick the nation you play for (or keep your own club). */
export function nationScreen(app: App, onDone: () => void, firstTime = false) {
  app.enterMenuScene();
  const cur = Store.profile.nation;
  const pick = (id: string) => {
    Audio.ui('select');
    setNation(id);
    app.enterMenuScene();
    app.toast(id ? `You now play for ${Store.profile.team.name}` : `Back to ${Store.profile.team.name}`);
    onDone();
  };
  const tile = (id: string, name: string, img: string, sub: string, cls = '') =>
    h('button', { class: `nation-tile ${cur === id ? 'on' : ''} ${cls}`, onclick: () => pick(id) },
      h('img', { src: img, alt: '' }), h('div', {}, h('div', { class: 'nt-n' }, name), h('div', { class: 'nt-s' }, sub)));
  const club = Store.profile.club ?? (!cur ? Store.profile.team : undefined);
  const body = h('div', {},
    h('div', { class: 'muted', style: { fontSize: '14px', marginBottom: '14px' } },
      firstTime ? 'Choose the country you play for. Your kit, flag and teammates come with it. You can change it any time in Customise.' : 'Your kit, flag and teammates change with your nation. Season kits and your own colours still work.'),
    ...REGIONS.map((r) => {
      const list = BASE_TEAMS.filter((t) => t.city === r);
      return list.length ? h('div', { class: 'nation-region' }, h('div', { class: 'label' }, r),
        h('div', { class: 'nation-grid' }, ...list.map((t) => tile(t.id, t.name, flagDataURL(t.id, 48), `Rating ${t.rating}`)))) : null;
    }),
    h('div', { class: 'nation-region' }, h('div', { class: 'label' }, 'Or'),
      h('div', { class: 'nation-grid' }, tile('', club ? club.name : 'My own club', badgeDataURL(club ? club.badge : Store.profile.team.badge, 64), 'Your custom club and badge', 'club'))),
  );
  const foot = h('div', { class: 'row' }, firstTime ? h('button', { class: 'btn', onclick: () => { Store.profile.nationAsked = true; Store.save(); onDone(); } }, 'Decide later') : h('button', { class: 'btn', 'data-back': '', onclick: () => { Audio.ui('back'); onDone(); } }, '‹ Back'));
  app.show(page(firstTime ? 'Welcome' : 'Customise', 'Choose your nation', body, foot));
}
