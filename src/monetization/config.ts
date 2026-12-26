/**
 * Monetisation settings for the iPhone app build.
 *
 * Nothing here is used in the browser build: ads and purchases only switch on inside the native app (Capacitor).
 * Replace every REPLACE_ME before submitting to the App Store. See APP_STORE_GUIDE.md for where each value comes
 * from, and RELEASE_AUDIT.md for what is tested and what still needs a real iPhone build.
 */
export const MONETIZATION = {
  /**
   * true = Google's official test ads (always safe to tap). Set to false ONLY for the release build, after your
   * real AdMob ad unit IDs are filled in below. Tapping your own real ads can get your AdMob account banned.
   */
  useTestAds: true,

  /** AdMob ad unit IDs, from admob.google.com → Apps → Ad units. */
  interstitial: { ios: 'ca-app-pub-REPLACE_ME/REPLACE_ME', android: 'ca-app-pub-REPLACE_ME/REPLACE_ME' },
  rewarded: { ios: 'ca-app-pub-REPLACE_ME/REPLACE_ME', android: 'ca-app-pub-REPLACE_ME/REPLACE_ME' },
  /** Google's public demo ad units (used while useTestAds is true). */
  testInterstitial: { ios: 'ca-app-pub-3940256099942544/4411468910', android: 'ca-app-pub-3940256099942544/1033173712' },
  testRewarded: { ios: 'ca-app-pub-3940256099942544/1712485313', android: 'ca-app-pub-3940256099942544/5224354917' },
  /**
   * Highest ad content rating allowed. Apple requires ads to suit the app's age rating:
   * 'ParentalGuidance' suits a 9+ rating. Use 'General' if you choose 4+.
   */
  maxAdContentRating: 'ParentalGuidance' as 'General' | 'ParentalGuidance' | 'Teen' | 'MatureAudience',

  /** Interstitials (full-screen ads) only ever appear when the player taps on from a match report. */
  /** ...after every Nth finished match... */
  matchesBetweenAds: 2,
  /** ...never more often than this (seconds), counting rewarded ads the player chose to watch... */
  minSecondsBetweenAds: 180,
  /** ...and not in a player's first N matches of a session, so the game comes first. */
  freeMatchesBeforeFirstAd: 2,
  /** A tap on the report sooner than this after it appears gets no ad (it was probably meant for the match). */
  reportSettleMs: 1500,
  /** Optional rewarded ads the player chooses to watch, per day. */
  rewardedPerDay: 6,
  /** What a rewarded ad gives. */
  rewardCoins: 100,
  rewardBoostMinutes: 20,

  /** RevenueCat public SDK keys (app.revenuecat.com → Project → API keys). */
  revenueCat: { ios: 'appl_REPLACE_ME', android: 'goog_REPLACE_ME' },

  /**
   * Remove Ads: a NON-CONSUMABLE in-app purchase (£1.99), bought once and kept for ever, restorable on any device
   * with the same Apple Account. In RevenueCat: attach the product to the entitlement `no_ads` and put it in the
   * current (default) offering as a Lifetime package.
   */
  removeAds: { productId: 'pw_remove_ads', entitlement: 'no_ads', fallbackPrice: '£1.99' },

  /**
   * Premium Season Pass: a NON-RENEWING SUBSCRIPTION in App Store Connect, bought once per season. It covers the
   * season it is bought in (and the next one too if bought in the season's last 3 days). The game reads the
   * App Store's signed purchase date through RevenueCat, so the save file can't unlock it.
   * In RevenueCat: put the product in an offering with the identifier `season_pass`. Do NOT attach it to an
   * entitlement: RevenueCat treats a non-renewing product on an entitlement as unlocked for ever.
   */
  pass: { productId: 'pw_premium_pass', offering: 'season_pass', fallbackPrice: '£2.99' },

  /** Linked from the purchase cards and the App Store page. */
  privacyPolicyUrl: 'https://REPLACE_ME/privacy',
  termsUrl: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
};
