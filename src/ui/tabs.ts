/**
 * The tab bar along the bottom of the main sections: Home, Records (your personal bests: the game has no online
 * leaderboards, so it never pretends to), Customise, Store and More. Each tab opens a real screen.
 */
import { h } from './dom';
import { nav } from './common';
import { Audio } from '../audio/AudioEngine';
import { haptic } from '../core/native';
import { TAB_ICONS } from './hubArt';

export type TabId = 'home' | 'records' | 'customise' | 'store' | 'more';
const TABS: [TabId, string][] = [['home', 'Home'], ['records', 'Records'], ['customise', 'Customise'], ['store', 'Store'], ['more', 'More']];

export function goTab(id: TabId) {
  if (id === 'home') nav.menu();
  else if (id === 'records') nav.stats(() => nav.menu(), true);
  else if (id === 'customise') nav.customise(() => nav.menu(), true);
  else if (id === 'store') nav.store();
  else nav.more();
}

/** `leave` runs before another tab opens (the Locker Room applies your changes there). */
export function tabBar(active: TabId, leave?: () => void) {
  return h('nav', { class: 'tabbar', 'aria-label': 'Main sections' }, ...TABS.map(([id, text]) => {
    const on = id === active;
    const b = h('button', {
      class: `menu-item tab tab-${id} ${on ? 'on' : ''}`, 'aria-current': on ? 'page' : null,
      onclick: () => { if (on) return; Audio.init(); Audio.ui('select'); leave?.(); goTab(id); },
    }, h('span', { class: 'tab-ic', html: TAB_ICONS[id] }), h('span', { class: 'tab-l' }, text));
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') haptic('light'); });
    return b;
  }));
}

/**
 * Adds the tab bar to a page (its content keeps clear of it). A footer holding only a Back button is hidden: Home is
 * right below it in the tab bar. It stays in the page, so Escape and a controller's B still go back.
 */
export function withTabs(pageEl: HTMLElement, active: TabId, leave?: () => void) {
  pageEl.classList.add('with-tabs');
  const foot = pageEl.querySelector<HTMLElement>(':scope > .page-foot');
  if (foot && ![...foot.querySelectorAll('button, a, [role=button]')].some((b) => !b.hasAttribute('data-back'))) foot.classList.add('foot-hidden');
  pageEl.append(tabBar(active, leave));
  return pageEl;
}
