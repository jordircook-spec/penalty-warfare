/**
 * The More tab: everything that isn't a mode. Your profile, settings, the tutorial, your nation, What's new,
 * restoring purchases (iPhone app), the privacy policy once it is online, and the version.
 */
import { h } from './dom';
import { nav, page, backBtn } from './common';
import type { App } from '../game/App';
import { Audio } from '../audio/AudioEngine';
import { Monetization } from '../monetization/Monetization';
import { MONETIZATION } from '../monetization/config';
import { showWhatsNew, VERSION } from './whatsNew';
import { withTabs } from './tabs';
import { chevron, gearIcon } from './hubArt';

const ic = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICONS = {
  profile: ic('<circle cx="12" cy="8" r="4.2" fill="currentColor"/><path d="M4 21c.7-4.6 3.9-7.4 8-7.4s7.3 2.8 8 7.4z" fill="currentColor"/>'),
  learn: ic('<path d="M12 3L1.5 8.5 12 14l8.5-4.4V16h2V8.5z" fill="currentColor"/><path d="M6 12.6V17c1.6 1.6 3.8 2.4 6 2.4s4.4-.8 6-2.4v-4.4L12 15.8z" fill="currentColor"/>'),
  flag: ic('<path d="M5 21V3.5M5 4h12l-2.5 4L17 12H5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>'),
  news: ic('<path d="M12 2.5l2.2 5.6 6 .4-4.6 3.9 1.5 5.9L12 15l-5.1 3.3 1.5-5.9-4.6-3.9 6-.4z" fill="currentColor"/>'),
  restore: ic('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M3.5 3.5v5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
  team: ic('<path d="M12 2.5l7.5 2.8v6.2c0 4.9-3.2 8.6-7.5 10-4.3-1.4-7.5-5.1-7.5-10V5.3z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#0b0f18"/><path d="M7.8 16.4c.8-2 2.4-3 4.2-3s3.4 1 4.2 3" fill="none" stroke="#0b0f18" stroke-width="2" stroke-linecap="round"/>'),
  privacy: ic('<path d="M12 2.5l8 3v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10v-6z" fill="currentColor"/><path d="M8.5 12l2.4 2.4 4.6-4.8" fill="none" stroke="#0b0f18" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
};

function row(icon: string, title: string, sub: string, go: () => void) {
  return h('button', { class: 'menu-item more-row', onclick: () => { Audio.init(); Audio.ui('select'); go(); } },
    h('span', { class: 'mr-ic', html: icon }), h('span', { class: 'mr-t' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'mr-go', html: chevron }));
}

export function moreScreen(app: App) {
  app.enterMenuScene();
  const policy = MONETIZATION.privacyPolicyUrl;
  const policyLive = /^https:\/\//.test(policy) && !policy.includes('REPLACE_ME');
  const list = h('div', { class: 'more-list' },
    row(ICONS.profile, 'My Player', 'Your card, skills, traits, stats and rank', () => nav.profile()),
    row(gearIcon, 'Settings', 'Graphics, sound, controls, cameras and accessibility', () => nav.settings()),
    row(ICONS.learn, 'How to play', 'The 2-minute tutorial', () => nav.tutorial()),
    row(ICONS.team, 'My team', 'Your club’s name, kit, badge, squad and penalty order', () => nav.customise(() => nav.more(), false, 'squad')),
    row(ICONS.flag, 'Your nation', 'The country you play for', () => nav.nation(() => nav.more())),
    row(ICONS.news, 'What’s new', `Version ${VERSION}`, () => showWhatsNew(true)),
    Monetization.available ? row(ICONS.restore, 'Restore purchases', 'Remove Ads and Season Passes bought with your Apple Account', async () => { const r = await Monetization.restore(); app.toast(r.message); }) : null,
    policyLive ? row(ICONS.privacy, 'Privacy policy', 'Opens in your browser', () => { window.open(policy, '_blank'); }) : null);
  const body = h('div', { class: 'more' }, list,
    h('p', { class: 'muted more-foot' }, `Penalty Warfare ${VERSION} · All players, clubs and brands are fictional.`));
  app.show(withTabs(page('Penalty Warfare', 'More', body, h('div', { class: 'row' }, backBtn(() => nav.menu()))), 'more'));
}
