// Purchases → unlocks: only the store's verified records count (src/monetization/entitlements.ts)
import { seasonsCovered, premiumSeasons, unlocksFrom, seasonOf, PASS_GRACE_DAYS } from '../src/monetization/entitlements';
import { MONETIZATION as CFG } from '../src/monetization/config';

let fail = 0;
const ok = (cond: boolean, msg: string) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fail++; };
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const ids = { noAdsEntitlement: CFG.removeAds.entitlement, noAdsProduct: CFG.removeAds.productId, passProduct: CFG.pass.productId };

// config: the products the brief asks for
ok(CFG.removeAds.fallbackPrice === '£1.99', 'Remove Ads shows £1.99 until the store gives the local price');
ok(CFG.useTestAds === true, 'development builds use Google test ads');
ok([CFG.testInterstitial.ios, CFG.testRewarded.ios].every((id) => id.startsWith('ca-app-pub-3940256099942544/')), 'test ad units are Google’s public demo units');

// season coverage of one Premium Pass purchase
ok(JSON.stringify(seasonsCovered(at(2027, 1, 10))) === '["2027-01"]', 'mid-season purchase covers that season');
ok(JSON.stringify(seasonsCovered(at(2027, 1, 30))) === '["2027-01","2027-02"]', `bought in the last ${PASS_GRACE_DAYS} days: covers the next season too`);
ok(JSON.stringify(seasonsCovered(at(2027, 12, 31))) === '["2027-12","2028-01"]', 'year boundary');
ok(seasonsCovered('not a date').length === 0, 'a broken date covers nothing');
ok(seasonOf(new Date(2027, 0, 1, 0, 5)) === '2027-01', 'seasons follow the local calendar');

const txs = [
  { productIdentifier: CFG.pass.productId, purchaseDate: at(2027, 1, 10) },
  { productIdentifier: CFG.pass.productId, purchaseDate: at(2027, 3, 2) },
  { productIdentifier: 'some_other_product', purchaseDate: at(2027, 5, 5) },
];
const ps = premiumSeasons(txs, CFG.pass.productId);
ok(ps.has('2027-01') && ps.has('2027-03') && !ps.has('2027-02') && !ps.has('2027-05'), `premium seasons ${[...ps].join(', ')}`);
ok(premiumSeasons(undefined, CFG.pass.productId).size === 0, 'no purchases, no premium');

// Remove Ads: entitlement or the product's own purchase record; a tampered answer unlocks nothing
const u1 = unlocksFrom({ entitlements: { active: { no_ads: {} }, verification: 'VERIFIED' }, nonSubscriptionTransactions: [] }, ids);
ok(u1.adsRemoved && !u1.tampered, 'Remove Ads from the verified entitlement');
const u2 = unlocksFrom({ entitlements: { active: {}, verification: 'NOT_REQUESTED' }, nonSubscriptionTransactions: [{ productIdentifier: CFG.removeAds.productId, purchaseDate: at(2027, 1, 1) }] }, ids);
ok(u2.adsRemoved, 'Remove Ads from its purchase record when no entitlement is attached');
const u3 = unlocksFrom({ entitlements: { active: { no_ads: {} }, verification: 'FAILED' }, nonSubscriptionTransactions: txs }, ids);
ok(!u3.adsRemoved && u3.seasons.size === 0 && u3.tampered, 'an answer that fails the signature check unlocks nothing');
const u4 = unlocksFrom({ entitlements: { active: {} } }, ids);
ok(!u4.adsRemoved && u4.seasons.size === 0, 'nothing bought, nothing unlocked');

if (fail) { console.log(`${fail} FAILED`); process.exit(1); } else console.log('monetisation tests passed');
