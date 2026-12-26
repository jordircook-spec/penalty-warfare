# Release audit: monetisation and App Store readiness

*21 December 2026. Covers the monetisation and release brief: the audit, ads, Remove Ads, the Battle Pass and App Store preparation.*

## The short answer

**Built and tested here:**

- the purchase rules;
- the ad rules;
- the in-game purchase screens;
- the privacy files;
- the store assets.

The tests are unit tests plus the game running in an emulated iPhone.

**Not App Store ready yet.** Two things stand in the way:

1. **The app has never been built or run as an iPhone app.** That needs a Mac with Xcode, and none was available to me. Real purchases, real ads, Google's consent form, Apple's tracking prompt and speed on a real iPhone are all untested.
2. **It needs your accounts and keys:** Apple Developer, App Store Connect products, RevenueCat and AdMob. Until the RevenueCat key is in, purchases stay switched off in the app.

Section 4 lists what's left in order. [APP_STORE_GUIDE.md](APP_STORE_GUIDE.md) has each step.

Status key: ✅ done and checked here · 🟡 done in code, but needs an iPhone build or your account to finish or test · ❌ missing

**Version 1.4 (December 2026).** The app is now version 1.4.0, the same number the game shows in Settings. Version 1.4 adds a new dark-and-gold menu with a tab bar, a daily supply crate, camera angles, your own squad and a stadium upgrade. Version 1.3 added skill points, traits, drills, card glow-ups and new looks. The purchases are unchanged:

- Remove Ads (£1.99, non-consumable) and the Premium Season Pass (£2.99 a season, non-renewing) work exactly as described below.
- The monetisation unit tests still pass.
- 1.4 adds nothing to buy. The daily crate is free, needs no ad, shows its odds before it opens and is **never sold** (paid random boxes need odds disclosure under Apple's guideline 3.1.1 and are restricted in some countries). Its rewards are coins, XP and Season XP, never skill points.
- Skill points come only from levelling up and can't be bought.
- The AdMob App ID is still Google's **test** ID until you send yours.

The two blockers above still apply.

---

## 1. What the audit found at the start

| # | Area | Finding | Why it mattered |
|---|---|---|---|
| 1 | Purchases | RevenueCat keys were placeholders | No purchase could work |
| 2 | No Ads | Sold as a **£1.99 a month auto-renewing subscription** | You asked for a permanent £1.99 purchase. Apple reviewers also often reject subscriptions whose only benefit is removing ads (guideline 3.1.2) |
| 3 | Premium Pass | Sold as a **£2.99 a month auto-renewing subscription** with a `premium_pass` entitlement | It would charge every month automatically. You asked for an optional purchase each season |
| 4 | Security | Ownership was cached in web storage (`penalty-kings-noads`, `penalty-kings-pass`), and the save file had a season "premium" flag | **Editing storage unlocked Remove Ads and the Premium track** |
| 5 | Consent | Apple's tracking prompt came **before** Google's consent form | Google's consent (UMP) must come first. Ads could be requested before consent was known |
| 6 | Ad timing | The interstitial appeared **0.9 s** after the match report | Accidental taps break AdMob policy, and it felt abrupt |
| 7 | Ads | No rewarded ads, and no way to reopen ad privacy choices | Reopening privacy choices is required for UK/EEA players |
| 8 | Info.plist | Google's **test** App ID and only **one** SKAdNetwork ID | Live ads and ad attribution need the real ID and Google's full list |
| 9 | Privacy | No privacy manifest (`PrivacyInfo.xcprivacy`), no privacy policy, no App Privacy answers | Apple requires these |
| 10 | Store assets | No StoreKit test file, no screenshots at App Store sizes, no listing text | Needed for testing and submission |
| 11 | Online | No accounts or server | Server-side validation of rewards isn't possible yet, and none was faked |
| 12 | Graphics | You reported version 1.2 looked **pixelated** on iPhone | Phones rendered at too low a resolution, with weak anti-aliasing |
| 13 | Testing | The iOS build had never been built or run | Nothing native was proven |

## 2. What is done now

### Remove Ads (Task 3)

| Item | Status | How it was checked |
|---|---|---|
| £1.99 **non-consumable** `pw_remove_ads`, entitlement `no_ads`, bought once and kept for good | ✅ code · 🟡 store setup | Unit tests: an unlock from the verified entitlement; an unlock from the purchase record; **an answer that fails its signature check unlocks nothing**; nothing bought unlocks nothing |
| **Editing storage can't unlock it** | ✅ | The old cache keys are deleted at start-up. Ownership is kept only in memory, from RevenueCat's verified answer (Trusted Entitlements). The save file, web storage and backup codes are never read for purchases |
| Works offline after the first launch | 🟡 | RevenueCat's SDK keeps its last verified answer. Needs a device test |
| **Restore Purchases**, required by Apple | ✅ code · 🟡 sandbox test | In Settings → Data & Help, and on the Season Pass screen |
| Live local price from the App Store, with £1.99 shown until it loads | ✅ code · 🟡 device | – |
| Interstitials stop at once after buying | ✅ code · 🟡 device | – |

### Battle Pass (Task 4)

| Item | Status | How it was checked |
|---|---|---|
| Free track: 30 tiers every calendar-month season, Season XP from every kick, save, match, mission and 3 daily + 3 weekly challenges | ✅ (kept from before) | Season unit tests and browser tests |
| Countdown to season end, preview of every tier's free and premium reward, persistence | ✅ | Season tests; App Store screenshot 8 |
| **Premium Pass: £2.99 non-renewing purchase `pw_premium_pass`, one per season**, never auto-renews | ✅ code · 🟡 store setup | Unit tests: a mid-season purchase covers that season; a purchase in the last 3 days also covers the next; the year boundary; a broken date covers nothing; the local calendar is used; owned seasons come from the purchase records |
| Premium can't be unlocked by editing the save | ✅ | The save's premium flag is no longer read. Premium comes only from Apple's signed purchase dates, through RevenueCat |
| Rewards already reached unlock when bought; unclaimed premium rewards are collected at season end once the store confirms the pass | ✅ | Season tests |
| **No random paid rewards**: every tier has a fixed reward that is shown before buying | ✅ | By design. There is no loot box anywhere |
| Optional rewarded ad: 2× Season XP for 20 minutes | ✅ code · 🟡 device | – |
| Server-side reward validation for online accounts | ❌ (no online accounts exist) | See section 3 |

### Ads (Task 2)

| Item | Status | How it was checked |
|---|---|---|
| Order: Google's consent form (UK/EEA, only where needed) → Apple's tracking prompt → ads load only if consent allows | ✅ code · 🟡 device | Code review. The web build has ads switched off |
| **Interstitials only at a natural break**: when the player taps on from a match report. Never during a penalty, match, replay or menu | ✅ code · 🟡 device | – |
| Frequency: none in the first 2 matches of a session, then at most every 2nd match, never two within 3 minutes. A tap in the report's first 1.5 s gets no ad | ✅ code · 🟡 device | Settings in `config.ts` |
| Never for Remove Ads owners, and never before the store has said whether Remove Ads is owned | ✅ code · 🟡 device | – |
| After any ad closes, taps are ignored for 0.7 s so they don't land on the game. Game audio pauses during ads | ✅ code · 🟡 device | – |
| Rewarded ads always optional: 6 a day, +100 coins on the match report or 2× Season XP. The reward is given only when Google reports it was earned | ✅ code · 🟡 device | – |
| "Ad privacy choices" button for UK/EEA players | ✅ code · 🟡 device | – |
| **Test ads in development**: Google's demo ad units while `useTestAds` is true | ✅ | A unit test fails if `useTestAds` is off, or if the test units aren't Google's public demo IDs |
| Ad content capped at PG, to suit a 9+ rating | ✅ | `config.ts` |

### App Store preparation (Task 5)

| Item | Status | Notes |
|---|---|---|
| iOS compatibility | ✅ config · 🟡 build | iPhone only, iOS 16+, portrait and landscape, full screen, no status bar |
| App icon and launch screen | ✅ | 1024 × 1024 icon with no transparency (as Apple requires); splash launch screen |
| Safe areas (notch, Dynamic Island, home bar) | ✅ emulated · 🟡 device | `viewport-fit=cover`, and the whole interface is inset by the safe areas. Checked in iPhone portrait and landscape emulation |
| Sharper graphics on iPhone | ✅ emulated · 🟡 device | At least 1.5 pixels per point on Retina screens (up to 3 on Ultra), real multisampled anti-aliasing on the 3D scene, and dynamic resolution to protect the frame rate |
| Performance | 🟡 | This machine has no graphics card, so real iPhone frame rates are **unmeasured**. Check them in TestFlight, ideally on an older iPhone too |
| Permissions | ✅ | Only the tracking prompt, with a clear text. No camera, microphone, location, photos or contacts |
| Privacy manifest | ✅ | `PrivacyInfo.xcprivacy` is in the app target: no tracking by the game's own code, and UserDefaults declared (CA92.1). The project file was validated. The SDKs ship their own manifests |
| Privacy policy | 🟡 | Template in `store/privacy-policy.md`. Fill in your details and host it |
| App Privacy label and ad disclosures | 🟡 | The answers are in APP_STORE_GUIDE.md §6. You enter them in App Store Connect |
| StoreKit configuration | ✅ | `ios/App/PenaltyWarfare.storekit` has both products at UK prices and is in the Xcode project |
| Screenshots | ✅ · 🟡 | Ten at 1290 × 2796, a 6.9" iPhone size, in `store/screenshots/iphone-6.9/` (version 1.4; earlier sets are kept in `previous-v1.3/` and `previous-v1.2/`). They come from the web build in emulation at the Ultra setting, so compare them with the app on your iPhone |
| Listing and review notes | ✅ | `store/metadata.md`: name, subtitle, description, keywords, IAP text and review notes |
| Export compliance | ✅ | `ITSAppUsesNonExemptEncryption = false` |
| SKAdNetwork IDs (ad attribution) | ✅ | Info.plist has Google's full list of 50 IDs (published 30 January 2026). Check it again before each release |
| TestFlight readiness | 🟡 | Steps in APP_STORE_GUIDE.md §9. Needs a Mac or cloud build first |

## 3. What is missing, and why

| Missing | Why | What it needs |
|---|---|---|
| **An iOS build that has been run** | Needs macOS and Xcode. None was available to me | A Mac, or a cloud build service. Costs are in APP_STORE_GUIDE.md §8, and I'll ask before using any paid service |
| Real purchases tested (StoreKit file and sandbox) | Needs the iOS build, plus the products in App Store Connect | APP_STORE_GUIDE.md §7 |
| Real ads, consent form and tracking prompt tested | Needs the iOS build and your AdMob account | APP_STORE_GUIDE.md §5 and §9 |
| Speed on real iPhones | No device here | TestFlight |
| Your IDs and keys: RevenueCat public `appl_` key, AdMob App ID, interstitial and rewarded unit IDs, privacy policy URL | Only your accounts can create them | APP_STORE_GUIDE.md §4–6. All of these are public values that ship inside the app, so you can send them to me to fill in. **Never send the In-App Purchase `.p8` key**: that goes only into RevenueCat |
| Apple agreements, tax, bank, Small Business Program, app record, the two products, privacy label, age rating | Your Apple account | APP_STORE_GUIDE.md §1–3, §6 and §10 |
| **Server-side reward validation** | There are no online accounts. Pretending to validate on a server that doesn't exist would be fake | Purchases are already checked on a server: RevenueCat checks each one with Apple. Once online accounts exist (ONLINE_ARCHITECTURE.md), the server must own items, coins and Season XP. It would confirm purchases through RevenueCat's server notifications and rewarded ads through AdMob's server-side verification |
| Android | iPhone only, by your choice. Android keys in `config.ts` are placeholders | Nothing for now |

## 4. Known limitations

1. **Seasons follow the phone's clock**, because there is no server.
   - Changing the clock **can't** unlock a season that wasn't bought: purchase dates come from Apple.
   - It **can** let someone keep playing an old season's track that they did buy.
   - Server time fixes this once there are online accounts.
2. **Coins, XP and items already earned live in the save on the phone.**
   - Someone who decodes the save or a backup code could add coins or cosmetic items.
   - They **can't** turn on Remove Ads or the Premium Pass, because those come only from the store.
   - There is nothing online to gain an advantage in yet.
   - With online accounts, the server must own the inventory.
   - Optional stopgap: the iPhone app could hide premium-track items unless the store confirms that season's pass. A player moving to a new phone would then tap Restore to see them again. Say if you want it.
3. **Rewarded-ad rewards are given by the app** when Google's SDK reports the reward. That's fine for local progress. Online, use AdMob's server-side verification.
4. **Ad pacing counts matches per app session.** Reopening the app restarts the 2 free matches. That's generous to players on purpose.
5. **Screenshots come from emulation**, not an iPhone: the ten version 1.4 screenshots and the promo set were captured from the web build in a phone-sized window at the Ultra setting.
6. **App Review can't be predicted.** The setup follows Apple's published product types and guidelines (non-consumable for a permanent unlock, non-renewing subscription for a timed pass, Restore buttons, ads rated to the age rating), but the reviewer decides.

## 5. Next steps, in order

1. **You:** join the Apple Developer Program (US$99 a year), then sign the Paid Apps Agreement and fill in tax and bank details (guide §1).
2. **You:** choose how to build:
   - your own or a borrowed Mac;
   - Codemagic's free 250 minutes a month on a personal account;
   - or another option from guide §8.

   For a cloud build the project needs a Git repository. The Codemagic configuration is written (`codemagic.yaml`, workflow "iPhone app to TestFlight") but hasn't run yet. The project goes into a private GitHub repository, which is free.
3. **You:**
   - create the app record and the two products (guide §2–3);
   - set up RevenueCat (guide §4) and AdMob (guide §5);
   - host the privacy policy (`store/privacy-policy.md`).
4. **Me:** once you send the public IDs, fill in `config.ts` and `Info.plist`, then rebuild and re-test. Google's full SKAdNetwork list is already in.
5. **Build:** build and run on your iPhone. Test purchases (guide §7) and the on-device checklist (guide §9). I'll fix anything that turns up.
6. **TestFlight:** upload, play on your iPhone (and an older one if you can), and retake any screenshot that looks different.
7. **Submit:** set `useTestAds: false` for the release build, then submit with both in-app purchases attached (guide §10).
