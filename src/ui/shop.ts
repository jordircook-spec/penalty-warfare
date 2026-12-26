/**
 * The Store tab: only real things. Remove Ads (£1.99, once) and the Premium Season Pass (bought on the Season Pass
 * screen) through Apple in the iPhone app; free ways to get coins (the daily supply crate, an optional reward ad in
 * the iPhone app, missions); and the coin shop. Coins themselves are never sold.
 */
import { h, clear } from './dom';
import { nav, page, backBtn } from './common';
import type { App } from '../game/App';
import { Store } from '../core/Store';
import { Audio } from '../audio/AudioEngine';
import { Monetization } from '../monetization/Monetization';
import { MONETIZATION } from '../monetization/config';
import { award } from '../modes/progression';
import { Season, timeLeft } from '../modes/Season';
import { Crate, STREAK_DAYS } from '../modes/Crate';
import { shopTab } from '../modes/Career';
import { noAdsCard } from './screens';
import { openCrate } from './crate';
import { withTabs } from './tabs';
import { coinIcon, seasonChest, supplyCrate } from './hubArt';

export function storeScreen(app: App, focus?: 'coins') {
  app.enterMenuScene();
  const native = Monetization.available;
  const coinsB = h('b', {}, Store.career.coins.toLocaleString('en-GB'));
  const refresh = () => { coinsB.textContent = Store.career.coins.toLocaleString('en-GB'); };

  // ── buy with real money (iPhone app) ──
  const pass = h('div', { class: 'card st-card st-pass' },
    h('span', { class: 'st-art', html: seasonChest('stc') }),
    h('div', { class: 'st-txt' },
      h('h3', {}, 'Premium Season Pass'),
      h('div', { class: 'muted' }, `Season ${Season.number}: ${Season.theme.name} · ${timeLeft(Season.ends)} left. Unlocks the premium reward track for this season.`),
      h('div', { class: 'st-price' }, Season.premium ? 'Owned this season ✓' : native ? `${Monetization.passPrice} · this season` : 'In the iPhone app'),
      h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); nav.season(); } }, Season.premium ? 'Open the Season Pass' : 'See the rewards')));
  const paid = h('section', { class: 'st-sec' }, h('div', { class: 'label' }, 'Upgrades'),
    native ? noAdsCard(app) : h('div', { class: 'card st-card' }, h('div', { class: 'st-txt' }, h('h3', {}, 'Remove Ads'),
      h('div', { class: 'muted' }, `A one-time purchase (${MONETIZATION.removeAds.fallbackPrice}) in the iPhone app. This version has no ads.`))),
    pass);

  // ── free coins ──
  const crateCard = h('div', { class: 'card st-card st-crate' });
  const drawCrate = () => {
    clear(crateCard);
    const ready = Crate.ready;
    crateCard.append(h('span', { class: 'st-art', html: supplyCrate(Crate.gold, 'stx') }),
      h('div', { class: 'st-txt' },
        h('h3', {}, 'Daily supply crate'),
        h('div', { class: 'muted' }, ready ? `Free · day ${Crate.nextDay} of ${STREAK_DAYS}${Crate.gold ? ' (gold crate)' : ''}` : `Opened today · next in ${timeLeft(Crate.nextAt)}`),
        h('button', { class: `btn small ${ready ? 'primary' : ''}`, onclick: () => openCrate(app, () => { drawCrate(); refresh(); }) }, ready ? 'Open crate' : 'See the crate')));
  };
  drawCrate();
  const adBox = h('div');
  const drawAd = () => {
    clear(adBox);
    if (!native || !Monetization.rewardedReady) return;
    adBox.append(h('div', { class: 'card st-card' }, h('span', { class: 'st-art st-coin', html: coinIcon(44) }),
      h('div', { class: 'st-txt' }, h('h3', {}, `+${MONETIZATION.rewardCoins} coins`),
        h('div', { class: 'muted' }, `Watch a short ad if you like. ${Monetization.rewardedLeft} left today.`),
        h('button', { class: 'btn small', onclick: async (e: Event) => {
          (e.currentTarget as HTMLButtonElement).disabled = true;
          if (await Monetization.watchRewarded()) { award(0, MONETIZATION.rewardCoins, 0); app.toast(`+${MONETIZATION.rewardCoins} coins`); refresh(); }
          else app.toast('No reward this time: the ad was closed early or could not play.');
          drawAd();
        } }, '▶ Watch ad'))));
  };
  drawAd();
  const offAd = Monetization.onChange(drawAd);
  const free = h('section', { class: 'st-sec', id: 'store-coins' }, h('div', { class: 'label' }, 'Free coins'),
    crateCard, adBox,
    h('div', { class: 'card st-card' }, h('div', { class: 'st-txt' }, h('h3', {}, 'Missions and matches'),
      h('div', { class: 'muted' }, 'Every match, career event, mission and Season Pass tier pays coins.'),
      h('button', { class: 'btn small', onclick: () => { Audio.ui('select'); nav.missions(); } }, 'Missions'))));

  // ── spend coins ──
  const shop = h('section', { class: 'st-sec' }, h('div', { class: 'label' }, 'Coin shop'));
  const shopBody = h('div');
  const drawShop = () => { clear(shopBody); shopBody.append(shopTab(app, () => { drawShop(); refresh(); })); };
  drawShop();
  shop.append(shopBody);

  const body = h('div', { class: 'store' }, h('div', { class: 'st-wallet' }, h('span', { html: coinIcon(26) }), coinsB, h('span', { class: 'muted' }, 'coins')), free, paid, shop,
    h('p', { class: 'muted st-note' }, 'Coins can’t be bought: they come from playing, missions, the Season Pass and the daily crate.'));
  const el = withTabs(page('Penalty Warfare', 'Store', body, h('div', { class: 'row' }, backBtn(() => nav.menu()))), 'store');
  app.show(el);
  const mo = new MutationObserver(() => { if (!el.isConnected) { offAd(); mo.disconnect(); } });
  setTimeout(() => el.isConnected && mo.observe(document.getElementById('ui') ?? document.body, { childList: true, subtree: true }), 0);
  if (focus === 'coins') requestAnimationFrame(() => free.scrollIntoView({ block: 'start' }));
}
