import { h } from './dom';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';

export const VERSION = '1.4.0';
const SEEN_KEY = 'penalty-warfare-seen-version';

const NOTES: [string, string][] = [
  ['A fresh look', 'The menus are dark and gold now, with a tab bar for Home, Records, Customise, Store and More. Your player still stands centre stage: tap to celebrate, drag to turn.'],
  ['Daily supply crate', 'Open a free crate every day for coins, XP and Season XP. Come back 7 days in a row for a gold crate. The odds are shown before you open it, and crates are never sold.'],
  ['Camera angles', 'Shoot from Broadcast, Player, Low or High, and keep goal from Behind, Eye level or Behind the net. Switch mid-match with the camera button at the top right (V on a keyboard), or pick a default in Settings.'],
  ['Your own squad', 'Playing for your own club? Name your teammates and keeper, give them numbers and looks, and set your penalty order in More → My team.'],
  ['Stadium upgrade', 'Glass-fronted boxes between the tiers, stairs through every stand, a canopy roof with a ring of floodlights, and orange seats at the Grand Arena.'],
  ['Smaller touches', 'Tab pages lose the extra Back button (Escape and a controller still go back), the camera button gets out of the way the moment you strike, teammates never wear your shirt number, and practice on a phone says to tap pause to finish (it used to say Esc).'],
];

/** Show the "What's new" card once per version to returning players (never on a first launch). */
export function maybeShowWhatsNew() {
  let seen: string | null = null;
  try { seen = localStorage.getItem(SEEN_KEY); } catch { /* ignore */ }
  const mark = () => { try { localStorage.setItem(SEEN_KEY, VERSION); } catch { /* ignore */ } };
  if (seen === VERSION) return;
  if (!seen && (Store.fresh || !Store.profile.nationAsked)) { mark(); return; }
  mark();
  showWhatsNew(false);
}

export function showWhatsNew(fromSettings: boolean) {
  const close = () => { Audio.ui('back'); m.remove(); };
  const m = h('div', { class: 'modal dialog' }, h('div', { class: 'box whats-new' },
    h('div', { class: 'crumb' }, `Version ${VERSION}`),
    h('h2', {}, fromSettings ? 'What’s new' : 'New in Penalty Warfare'),
    h('div', { class: 'wn-list' }, ...NOTES.map(([t, d]) => h('div', { class: 'wn-item' }, h('b', {}, t), h('span', {}, d)))),
    h('button', { class: 'btn primary', 'data-back': '', onclick: close }, 'Let’s play')));
  document.getElementById('ui')!.append(m);
}
