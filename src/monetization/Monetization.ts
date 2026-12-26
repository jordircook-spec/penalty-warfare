import { Capacitor } from '@capacitor/core';
import { MONETIZATION as CFG } from './config';
import { unlocksFrom, type CustomerView } from './entitlements';
import { Audio } from '../audio/AudioEngine';

/**
 * Ads (AdMob) and in-app purchases (Apple's StoreKit, through RevenueCat) for the iPhone app.
 *
 * - Remove Ads (£1.99, non-consumable) and the Premium Season Pass (non-renewing, one per season) are read only
 *   from the store's answer: RevenueCat checks every purchase with Apple on its servers, and its answers are
 *   signed (Trusted Entitlements). Nothing in web storage or the save file can unlock either.
 * - Interstitials appear only when the player taps on from a match report, never during play. Rewarded ads are
 *   always the player's choice.
 * - Google's consent form (UK / EEA) comes first, then Apple's tracking prompt; ads load only once Google says
 *   they may.
 *
 * In the browser everything here is off: `available` is false and the UI says purchases are in the iPhone app.
 * The native plugins are imported lazily, so the web build never loads them.
 */
type AdMobMod = typeof import('@capacitor-community/admob');
type RCMod = typeof import('@revenuecat/purchases-capacitor');
type Listener = { remove: () => Promise<void> };

const OLD_KEYS = ['penalty-kings-noads', 'penalty-kings-pass'];
const DAY_KEY = 'penalty-kings-rewarded';
const day = () => new Date().toDateString();
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sandboxed */ } };

export type PurchaseResult = { ok: boolean; message: string };

class MonetizationImpl {
  /** True only inside the iPhone (or Android) app. */
  readonly available = Capacitor.isNativePlatform();
  readonly platform = Capacitor.getPlatform() as 'ios' | 'android' | 'web';
  /** the store has answered at least once (or there is nothing to ask: the browser, or purchases not set up) */
  storeKnown = !this.available;
  /** purchases are set up and the store can be asked */
  purchasesReady = false;
  /** Remove Ads is owned (from the store's verified answer only) */
  adsRemoved = false;
  /** seasons ('2027-01') the player bought the Premium Pass for (from the store's verified answer only) */
  private seasons = new Set<string>();
  /** the last store answer failed its signature check (altered on the way): it was ignored */
  tampered = false;
  price = CFG.removeAds.fallbackPrice;
  passPrice = CFG.pass.fallbackPrice;
  /** Google's consent allows ads to be requested */
  canRequestAds = false;
  /** UK / EEA: the player must be able to reopen the ad privacy choices (Settings shows a button) */
  privacyOptionsRequired = false;
  private admob?: AdMobMod;
  private rc?: RCMod;
  private adReady = false;
  private rewardReady = false;
  private matches = 0;
  private lastAd = 0;
  private reportAt = 0;
  private listeners = new Set<() => void>();
  private ready?: Promise<void>;

  constructor() { for (const k of OLD_KEYS) try { localStorage.removeItem(k); } catch { /* ignore */ } }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { this.listeners.forEach((f) => f()); }

  /** Premium Pass bought for this season ('2027-01'). */
  passFor(season: string) { return this.seasons.has(season); }
  /** Season ids with a Premium Pass, newest first (for the Settings purchases list). */
  get passSeasons() { return [...this.seasons].sort().reverse(); }

  private apply(info: CustomerView) {
    const u = unlocksFrom(info, { noAdsEntitlement: CFG.removeAds.entitlement, noAdsProduct: CFG.removeAds.productId, passProduct: CFG.pass.productId });
    if (u.tampered) console.warn('[monetization] store answer failed its signature check: ignored');
    const changed = u.adsRemoved !== this.adsRemoved || u.tampered !== this.tampered || !this.storeKnown
      || u.seasons.size !== this.seasons.size || [...u.seasons].some((s) => !this.seasons.has(s));
    this.adsRemoved = u.adsRemoved; this.seasons = u.seasons; this.tampered = u.tampered; this.storeKnown = true;
    if (this.adsRemoved) this.adReady = false;
    if (changed) this.emit();
  }

  /** Call once at start-up. Safe to call in the browser (does nothing). */
  init() {
    if (!this.available || this.ready) return this.ready;
    this.ready = (async () => { await Promise.all([this.initPurchases(), this.initAds()]); })()
      .catch((e) => console.warn('[monetization] init failed', e));
    return this.ready;
  }

  private async initPurchases() {
    try {
      const rc = await import('@revenuecat/purchases-capacitor');
      const apiKey = this.platform === 'ios' ? CFG.revenueCat.ios : CFG.revenueCat.android;
      if (apiKey.includes('REPLACE_ME')) {
        console.warn('[monetization] RevenueCat key not set: purchases are off in this build');
        this.storeKnown = true; this.emit();
        return;
      }
      // INFORMATIONAL: RevenueCat signs its answers and the SDK reports any that were altered (apply() ignores them)
      await rc.Purchases.configure({ apiKey, entitlementVerificationMode: rc.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL });
      this.rc = rc; this.purchasesReady = true;
      await rc.Purchases.addCustomerInfoUpdateListener((info) => this.apply(info));
      // answers straight away, offline too: the SDK keeps the last verified answer in the app's own storage
      const { customerInfo } = await rc.Purchases.getCustomerInfo();
      this.apply(customerInfo);
      const noAds = await this.pkg();
      if (noAds) this.price = noAds.product.priceString;
      const pass = await this.pkg(CFG.pass.offering);
      if (pass) this.passPrice = pass.product.priceString;
      this.emit();
    } catch (e) { console.warn('[monetization] purchases unavailable', e); this.storeKnown = true; this.emit(); }
  }

  private async initAds() {
    try {
      const m = (this.admob = await import('@capacitor-community/admob'));
      const { AdMob, AdmobConsentStatus, InterstitialAdPluginEvents, RewardAdPluginEvents } = m;
      await AdMob.initialize({ initializeForTesting: CFG.useTestAds, maxAdContentRating: CFG.maxAdContentRating as any, tagForChildDirectedTreatment: false });
      // 1. UK / EEA privacy law: Google's consent form, shown only where it is required
      let consent = await AdMob.requestConsentInfo();
      if (consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED) consent = await AdMob.showConsentForm();
      this.privacyOptionsRequired = String(consent.privacyOptionsRequirementStatus) === 'REQUIRED';
      // 2. Apple's App Tracking Transparency prompt (needs NSUserTrackingUsageDescription in Info.plist)
      if (this.platform === 'ios') {
        const st = await AdMob.trackingAuthorizationStatus();
        if (st.status === 'notDetermined') await AdMob.requestTrackingAuthorization();
      }
      this.canRequestAds = consent.canRequestAds;
      this.emit();
      if (!this.canRequestAds) return;
      AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => { this.adReady = false; void this.preload(); });
      AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, () => { this.adReady = false; });
      AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => { this.rewardReady = false; this.emit(); });
      await Promise.all([this.preload(), this.preloadRewarded()]);
    } catch (e) { console.warn('[monetization] ads unavailable', e); this.admob = undefined; }
  }

  private unit(kind: 'interstitial' | 'rewarded') {
    const ids = CFG.useTestAds ? (kind === 'interstitial' ? CFG.testInterstitial : CFG.testRewarded) : CFG[kind];
    return this.platform === 'ios' ? ids.ios : ids.android;
  }
  private async preload() {
    if (!this.admob || !this.canRequestAds || this.adsRemoved || this.adReady) return;
    try { await this.admob.AdMob.prepareInterstitial({ adId: this.unit('interstitial'), isTesting: CFG.useTestAds }); this.adReady = true; }
    catch { this.adReady = false; }
  }
  private async preloadRewarded() {
    if (!this.admob || !this.canRequestAds || this.rewardReady) return;
    try { await this.admob.AdMob.prepareRewardVideoAd({ adId: this.unit('rewarded'), isTesting: CFG.useTestAds }); this.rewardReady = true; this.emit(); }
    catch { this.rewardReady = false; }
  }

  /** The match report is on screen (counts finished matches for the ad schedule). */
  matchFinished() { if (!this.available) return; this.matches++; this.reportAt = Date.now(); }

  /**
   * The player tapped on from a match report: a natural break, so an interstitial may show here, and only here.
   * Resolves once any ad has closed. Never shows: to Remove Ads owners, before the store has said whether Remove
   * Ads is owned, without Google's consent, in a player's first matches, or to a tap made just as the report appeared.
   */
  async adBreak(): Promise<void> {
    if (!this.available || !this.admob || !this.canRequestAds || this.adsRemoved || !this.storeKnown) return;
    const now = Date.now();
    if (now - this.reportAt < CFG.reportSettleMs) return;
    if (this.matches <= CFG.freeMatchesBeforeFirstAd) return;
    if ((this.matches - CFG.freeMatchesBeforeFirstAd) % CFG.matchesBetweenAds !== 0) return;
    if (now - this.lastAd < CFG.minSecondsBetweenAds * 1000) return;
    if (!this.adReady) { void this.preload(); return; }
    this.lastAd = now;
    this.adReady = false;
    Audio.suspend();
    try { await this.admob.AdMob.showInterstitial(); } catch { /* failed to show: carry on */ }
    Audio.resume();
    guardTaps(700);
  }

  /** How many optional rewarded ads are left today. */
  get rewardedLeft() {
    const [d, n] = (lsGet(DAY_KEY) ?? '').split('|');
    return Math.max(0, CFG.rewardedPerDay - (d === day() ? +n || 0 : 0));
  }
  /** A rewarded ad is loaded and allowed. */
  get rewardedReady() { return this.available && !!this.admob && this.canRequestAds && this.rewardReady && this.rewardedLeft > 0; }

  /** Plays a rewarded ad the player asked for. Resolves true only if Google reports the reward was earned. */
  async watchRewarded(): Promise<boolean> {
    if (!this.rewardedReady || !this.admob) return false;
    const { AdMob, RewardAdPluginEvents } = this.admob;
    let earned = false;
    const hs: Listener[] = [];
    const closed = new Promise<void>((done) => {
      void AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; }).then((h) => hs.push(h));
      void AdMob.addListener(RewardAdPluginEvents.Dismissed, () => done()).then((h) => hs.push(h));
      void AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => done()).then((h) => hs.push(h));
    });
    this.rewardReady = false;
    Audio.suspend();
    try { await AdMob.showRewardVideoAd(); await Promise.race([closed, new Promise((r) => setTimeout(r, 120_000))]); }
    catch { /* failed to show */ }
    Audio.resume();
    for (const h of hs) void h.remove();
    if (earned) {
      const [d, n] = (lsGet(DAY_KEY) ?? '').split('|');
      lsSet(DAY_KEY, `${day()}|${(d === day() ? +n || 0 : 0) + 1}`);
      this.lastAd = Date.now();   // no interstitial straight after a rewarded ad
    }
    guardTaps(700);
    this.emit();
    void this.preloadRewarded();
    return earned;
  }

  /** UK / EEA: reopen Google's ad privacy choices (Settings). */
  async privacyOptions() {
    if (!this.admob) return;
    try { await this.admob.AdMob.showPrivacyOptionsForm(); } catch { /* not available */ }
  }

  /** No offering id = the current (default) offering: Remove Ads. */
  private async pkg(offering?: string) {
    if (!this.rc) return null;
    const off = await this.rc.Purchases.getOfferings();
    const cur = offering ? off.all[offering] : off.current;
    return cur?.lifetime ?? cur?.availablePackages[0] ?? null;
  }

  private async purchase(offering: string | undefined, what: string, done: () => boolean, thanks: string): Promise<PurchaseResult> {
    if (!this.rc) return { ok: false, message: 'Purchases are not available right now. Please try again later.' };
    try {
      const p = await this.pkg(offering);
      if (!p) return { ok: false, message: `${what} could not be loaded from the App Store.` };
      const { customerInfo } = await this.rc.Purchases.purchasePackage({ aPackage: p });
      this.apply(customerInfo);
      return done() ? { ok: true, message: thanks } : { ok: false, message: 'The purchase did not complete.' };
    } catch (e: any) {
      if (e?.userCancelled || e?.code === '1' || /cancel/i.test(String(e?.message))) return { ok: false, message: '' };
      return { ok: false, message: 'The purchase failed: ' + (e?.message ?? 'unknown error') };
    }
  }
  /** Buys Remove Ads (one-time). */
  buyRemoveAds() { return this.purchase(undefined, 'Remove Ads', () => this.adsRemoved, 'Thank you! Ads are removed for good.'); }
  /** Buys the Premium Pass for the current season. */
  buyPass(season: string) { return this.purchase(CFG.pass.offering, 'The Premium Pass', () => this.passFor(season), 'Premium unlocked for this season! Collect your premium rewards.'); }

  /** Required by Apple: brings back purchases made on another device or before reinstalling. */
  async restore(): Promise<PurchaseResult> {
    if (!this.rc) return { ok: false, message: 'Purchases are not available right now.' };
    try {
      const { customerInfo } = await this.rc.Purchases.restorePurchases();
      this.apply(customerInfo);
      const found = [this.adsRemoved ? 'Remove Ads' : '', this.seasons.size ? `Premium Pass (${this.seasons.size} season${this.seasons.size > 1 ? 's' : ''})` : ''].filter(Boolean).join(' and ');
      return { ok: !!found, message: found ? `Restored: ${found}.` : 'No purchases were found for this Apple Account.' };
    } catch (e: any) { return { ok: false, message: 'Restore failed: ' + (e?.message ?? 'unknown error') }; }
  }
}

/** Swallows taps for a moment after an ad closes, so a tap meant for the ad never lands on the game. */
function guardTaps(ms: number) {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:transparent;touch-action:none';
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  for (const t of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) el.addEventListener(t, stop, true);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export const Monetization = new MonetizationImpl();
