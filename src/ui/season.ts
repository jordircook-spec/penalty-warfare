import type { App } from '../game/App';
import { h, clear } from './dom';
import { page, backBtn } from './common';
import { Season, TIERS, SP_PER_TIER, DAILY_SP, WEEKLY_SP, timeLeft, rewardLabel, type Reward, type BallDesign } from '../modes/Season';
import { Monetization } from '../monetization/Monetization';
import { MONETIZATION } from '../monetization/config';
import { PASS_GRACE_DAYS } from '../monetization/entitlements';
import { Audio } from '../audio/AudioEngine';

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Small picture for a reward. */
export function rewardIcon(r: Reward, size = 54): string {
  const s = size;
  if (r.kind === 'coins') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><circle cx="20" cy="22" r="12" fill="#a8820f"/><circle cx="20" cy="19" r="12" fill="#f5c518"/><circle cx="20" cy="19" r="8.5" fill="none" stroke="#a8820f" stroke-width="1.6"/><text x="20" y="23.5" font-size="11" font-weight="800" text-anchor="middle" fill="#7a5d00" font-family="Barlow Condensed, Arial">¢</text></svg>`;
  if (r.kind === 'xp') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><path d="M20 4l13 7.5v17L20 36 7 28.5v-17z" fill="#2a6df4"/><path d="M20 8l9.5 5.5v13L20 32l-9.5-5.5v-13z" fill="#5d93ff"/><text x="20" y="24" font-size="11" font-weight="800" text-anchor="middle" fill="#fff" font-family="Barlow Condensed, Arial">XP</text></svg>`;
  if (r.kind === 'boost') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><circle cx="20" cy="20" r="15" fill="#28d17c"/><path d="M22 6L11 22h8l-2 12 12-17h-8z" fill="#0b2a18" opacity=".35"/><text x="20" y="25" font-size="14" font-weight="900" text-anchor="middle" fill="#fff" font-family="Barlow Condensed, Arial">2×</text></svg>`;
  const it = r.item, v = it.value;
  if (it.kind === 'boots') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><path d="M6 24c4 0 7-1 9-6l4 1c2 3 6 5 12 6 3 .5 4 2 4 4v2H6z" fill="${v}" stroke="rgba(0,0,0,.45)" stroke-width="1"/><path d="M6 31h29" stroke="#222" stroke-width="2.5"/><circle cx="12" cy="33" r="1.2" fill="#222"/><circle cx="20" cy="33" r="1.2" fill="#222"/><circle cx="28" cy="33" r="1.2" fill="#222"/></svg>`;
  if (it.kind === 'gloves') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><path d="M12 34V18l-3-6c-1-2 1-3 2-2l3 5V7c0-2 3-2 3 0v8-10c0-2 3-2 3 0v10-9c0-2 3-2 3 0v9-7c0-2 3-2 3 0v14c0 4-2 8-4 9v4z" fill="${v}" stroke="rgba(0,0,0,.45)" stroke-width="1"/><rect x="12" y="30" width="13" height="5" rx="1" fill="#222"/></svg>`;
  if (it.kind === 'kit') {
    const id = 'k' + Math.random().toString(36).slice(2, 7);
    const pat = v.pattern === 'stripes' || v.pattern === 'pinstripe' ? `<pattern id="${id}" width="${v.pattern === 'stripes' ? 6 : 4}" height="40" patternUnits="userSpaceOnUse"><rect width="${v.pattern === 'stripes' ? 3 : 1}" height="40" fill="${v.secondary}"/></pattern>`
      : v.pattern === 'hoops' ? `<pattern id="${id}" width="40" height="7" patternUnits="userSpaceOnUse"><rect width="40" height="3.5" fill="${v.secondary}"/></pattern>` : '';
    const over = v.pattern === 'sash' ? `<path d="M10 8l6 0 14 28h-6z" fill="${v.secondary}"/>` : v.pattern === 'chevron' ? `<path d="M9 14l11 8 11-8v5l-11 8-11-8z" fill="${v.secondary}"/>` : v.pattern === 'halves' ? `<path d="M20 5h9l9 7-5 6-3-2v20H20z" fill="${v.secondary}"/>` : pat ? `<path d="M11 5l-9 7 5 6 3-2v20h20V16l3 2 5-6-9-7c-1 3-4 5-9 5s-8-2-9-5z" fill="url(#${id})"/>` : '';
    return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><defs>${pat}</defs><path d="M11 5l-9 7 5 6 3-2v20h20V16l3 2 5-6-9-7c-1 3-4 5-9 5s-8-2-9-5z" fill="${v.primary}" stroke="rgba(0,0,0,.4)" stroke-width="1"/>${over}<path d="M15 5c1 2 3 3 5 3s4-1 5-3" fill="none" stroke="${v.secondary}" stroke-width="1.5"/></svg>`;
  }
  if (it.kind === 'ball') {
    const b = v as BallDesign;
    return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><circle cx="20" cy="20" r="15" fill="${b.base}" stroke="rgba(0,0,0,.4)"/><path d="M9 15q11-9 22 0q-11-5-22 0z" fill="${b.cols[0]}"/><path d="M10 25q10 9 20 0q-10 5-20 0z" fill="${b.cols[1]}"/><path d="M17 12q6 8 0 16q3-8 0-16z" fill="${b.cols[2]}"/><circle cx="15" cy="14" r="4" fill="#fff" opacity=".25"/></svg>`;
  }
  if (it.kind === 'frame') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><defs><linearGradient id="fg${it.id.replace(/\W/g, '')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${v.c1}"/><stop offset="1" stop-color="${v.c2}"/></linearGradient></defs><rect x="5" y="5" width="30" height="30" rx="8" fill="none" stroke="url(#fg${it.id.replace(/\W/g, '')})" stroke-width="5"/><path d="M14 13h12l-1 9c0 4-3 6-5 7-2-1-5-3-5-7z" fill="#ffffff" opacity=".8"/></svg>`;
  if (it.kind === 'celebration') return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><circle cx="20" cy="20" r="16" fill="#1b2236" stroke="#f5c518" stroke-width="1.5"/><circle cx="20" cy="11" r="3.2" fill="#f5c518"/><path d="M20 15v10M20 25l-5 8M20 25l5 8M20 18l-7-5M20 18l7-5" stroke="#f5c518" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>`;
  return `<svg viewBox="0 0 40 40" width="${s}" height="${s}"><rect x="3" y="12" width="34" height="16" rx="3" fill="#1b2236" stroke="#f5c518" stroke-width="1.5"/><text x="20" y="24" font-size="10" font-weight="800" text-anchor="middle" fill="#f5c518" font-family="Barlow Condensed, Arial">TITLE</text></svg>`;
}

export function seasonScreen(app: App) {
  app.enterMenuScene();
  const body = h('div', { class: 'season' });
  const render = () => {
    clear(body);
    const T = Season.theme, tier = Season.tier, prem = Season.premium;
    body.style.setProperty('--s1', T.accent);
    body.style.setProperty('--s2', T.accent2);
    body.style.setProperty('--s3', T.dark);

    // ── header: season, tier, premium
    const pct = tier >= TIERS ? 100 : (Season.tierProgress / SP_PER_TIER) * 100;
    const boost = Season.boostLeft;
    const head = h('div', { class: 'season-head' },
      h('div', { class: 'sh-main card' },
        h('div', { class: 'sh-kicker' }, `Season ${Season.number} · ends in ${timeLeft(Season.ends)}`),
        h('div', { class: 'sh-name display' }, Season.theme.name),
        h('div', { class: 'sh-tier' },
          h('div', { class: 'sh-num display' }, String(tier), h('small', {}, `/ ${TIERS}`)),
          h('div', { style: { flex: '1' } },
            h('div', { class: 'mi-bar sh-bar' }, h('span', { style: { width: `${pct}%` } })),
            h('div', { class: 'mi-p' }, tier >= TIERS ? 'Max tier reached! Every reward this season is unlocked.' : `${Season.tierProgress} / ${SP_PER_TIER} Season XP to tier ${tier + 1}`))),
        boost > 0 ? h('div', { class: 'sh-boost' }, `2× Season XP active · ${Math.ceil(boost / 60000)} min left`) : null),
      premiumCard(prem));

    // ── challenges
    const chal = (title: string, list: ReturnType<typeof Season.daily>, ends: Date, sp: number) =>
      h('div', { class: 'card' },
        h('h3', {}, title, h('span', { class: 'muted', style: { fontSize: '12px', fontWeight: '500', marginLeft: '8px', textTransform: 'none', letterSpacing: '0' } }, `new in ${timeLeft(ends)} · +${sp} Season XP each`)),
        ...list.map((c) => h('div', { class: `mission ${c.done ? 'claimed done' : ''}` },
          h('div', { class: 'mi-main' }, h('div', { class: 'mi-t' }, c.text),
            h('div', { class: 'mi-bar' }, h('span', { style: { width: `${(c.progress / c.target) * 100}%` } })),
            h('div', { class: 'mi-p' }, `${c.progress} / ${c.target}`)),
          c.done ? h('div', { class: 'mi-ok' }, '✓') : null)));
    const challenges = h('div', { class: 'grid season-chal' }, chal('Daily', Season.daily(), Season.dailyEnds, DAILY_SP), chal('Weekly', Season.weekly(), Season.weeklyEnds, WEEKLY_SP));

    // ── reward track
    const R = Season.rewards;
    const track = h('div', { class: 'season-track' });
    const tile = (tr: 'free' | 'prem', t: number, r: Reward) => {
      const claimed = Season.isClaimed(tr, t), can = Season.canClaim(tr, t);
      const locked = t > tier || (tr === 'prem' && !prem);
      return h('button', {
        class: `s-tile ${tr} ${claimed ? 'claimed' : ''} ${can ? 'can' : ''} ${locked ? 'locked' : ''} ${r.kind === 'item' ? 'item' : ''}`,
        title: rewardLabel(r),
        onclick: () => {
          if (!can) { Audio.ui('back'); app.toast(claimed ? `Collected: ${rewardLabel(r)}` : tr === 'prem' && !prem ? `Premium reward: ${rewardLabel(r)}` : `Reach tier ${t} to unlock: ${rewardLabel(r)}`); return; }
          const got = Season.claim(tr, t);
          Audio.ui('select');
          if (got) app.toast(`Collected: ${rewardLabel(got)}${got.kind === 'item' ? ' · equip it in Customise' : ''}`);
          render();
        },
      }, h('div', { class: 's-ic', html: rewardIcon(r) }), h('div', { class: 's-lb' }, esc(rewardLabel(r))), claimed ? h('div', { class: 's-ok' }, '✓') : locked ? h('div', { class: 's-lock' }, '🔒') : null);
    };
    track.append(h('div', { class: 's-col s-legend' }, h('div', { class: 's-t' }, 'Tier'), h('div', { class: 's-leg free' }, 'Free'), h('div', { class: 's-leg prem' }, 'Premium')));
    for (let t = 1; t <= TIERS; t++) {
      track.append(h('div', { class: `s-col ${t <= tier ? 'reached' : ''} ${t === tier + 1 ? 'next' : ''}` },
        h('div', { class: 's-t' }, String(t)), tile('free', t, R.free[t - 1]), tile('prem', t, R.prem[t - 1])));
    }
    const n = Season.claimable;
    const trackCard = h('div', { class: 'card', style: { marginBottom: '14px' } },
      h('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '10px' } },
        h('h3', { style: { margin: 0 } }, 'Rewards'),
        n ? h('button', { class: 'btn primary small', onclick: () => { const got = Season.claimAll(); Audio.ui('select'); app.toast(`Collected ${got.length} reward${got.length === 1 ? '' : 's'}`); render(); } }, `Collect all (${n})`) : null),
      track,
      h('div', { class: 'muted', style: { fontSize: '12px', marginTop: '8px' } }, 'Earn Season XP from every goal, save, match, mission and challenge. A new season with new rewards starts on the 1st of every month. Anything you earned but didn\'t collect is collected for you when the season ends.'));
    body.append(head, trackCard, challenges);
    // scroll the track to the current tier
    requestAnimationFrame(() => { const c = track.children[Math.max(1, tier - 1)] as HTMLElement | undefined; if (c) track.scrollLeft = c.offsetLeft - 60; });
  };

  const premiumCard = (prem: boolean) => {
    const card = h('div', { class: `card sh-prem ${prem ? 'on' : ''}` }, h('div', { class: 'sh-kicker' }, 'Premium Pass'));
    const ends = Season.ends, left = timeLeft(ends);
    const lastDays = ends.getTime() - Date.now() <= PASS_GRACE_DAYS * 86_400_000;
    if (prem) {
      card.append(h('div', { class: 'display', style: { fontSize: '24px' } }, 'Premium active ✓'), h('div', { class: 'muted', style: { fontSize: '13px', margin: '6px 0 10px' } }, `Every premium reward on this season's track is yours as you reach it. Season ends in ${left}; anything you have earned but not collected is collected for you.`));
    } else if (Monetization.available) {
      const known = Monetization.storeKnown;
      card.append(
        h('div', { class: 'display', style: { fontSize: '24px' } }, `${Monetization.passPrice} · this season`),
        h('div', { class: 'muted', style: { fontSize: '13px', margin: '6px 0 10px' } }, `Unlocks the premium track for ${Season.name}: exclusive kits, boots, gloves, celebrations, balls, titles, frames, XP boosts and extra coins. Rewards already earned unlock straight away. ${lastDays ? 'Bought in the last 3 days of a season, it covers the next season too.' : `Ends in ${left}.`}`),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary small', disabled: !known || !Monetization.purchasesReady, onclick: async (e: Event) => { const b = e.currentTarget as HTMLButtonElement; b.disabled = true; const r = await Monetization.buyPass(Season.id); b.disabled = false; if (r.message) app.toast(r.message); Season.sync(); render(); } }, known ? 'Get Premium' : 'Checking…'),
          h('button', { class: 'btn small', onclick: async () => { const r = await Monetization.restore(); app.toast(r.message); Season.sync(); render(); } }, 'Restore')),
        h('div', { class: 'muted', style: { fontSize: '10.5px', marginTop: '8px', lineHeight: '1.45' } },
          'One-time purchase for this season, charged to your Apple Account. It does not renew: each new season you choose whether to buy it again. No random rewards: you can see every reward before you buy. ',
          h('a', { href: MONETIZATION.privacyPolicyUrl, target: '_blank' }, 'Privacy'), ' · ', h('a', { href: MONETIZATION.termsUrl, target: '_blank' }, 'Terms')));
    } else {
      card.append(
        h('div', { class: 'display', style: { fontSize: '24px' } }, `${MONETIZATION.pass.fallbackPrice} · per season`),
        h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '6px' } }, 'Unlocks the premium track. Available in the iPhone app. The free track is fully playable here.'));
    }
    // optional reward ad: double Season XP for a while (player's choice, iPhone app only)
    if (Monetization.rewardedReady) card.append(h('div', { class: 'row', style: { gap: '10px', marginTop: '10px', alignItems: 'center' } },
      h('div', { class: 'muted', style: { fontSize: '12px', flex: 1 } }, `Optional: watch a short ad for 2× Season XP for ${MONETIZATION.rewardBoostMinutes} minutes (${Monetization.rewardedLeft} left today).`),
      h('button', { class: 'btn small', onclick: async (e: Event) => {
        (e.currentTarget as HTMLButtonElement).disabled = true;
        if (await Monetization.watchRewarded()) { Season.addBoost(MONETIZATION.rewardBoostMinutes); app.toast(`2× Season XP for ${MONETIZATION.rewardBoostMinutes} minutes`); }
        else app.toast('No reward this time: the ad was closed early or could not play.');
        render();
      } }, '▶ Watch ad')));
    return card;
  };

  render();
  const off = Monetization.onChange(() => { Season.sync(); render(); });
  const offN = Season.onNotice(() => render());
  const el = page('Rewards', 'Season Pass', body, h('div', { class: 'row' }, backBtn()));
  app.show(el);
  // stop listening once this page is replaced
  const mo = new MutationObserver(() => { if (!el.isConnected) { off(); offN(); mo.disconnect(); } });
  mo.observe(document.getElementById('ui') ?? document.body, { childList: true });
}
