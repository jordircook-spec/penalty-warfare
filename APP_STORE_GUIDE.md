# Penalty Warfare: releasing the iPhone app

This guide takes the game from this project to the App Store. It covers:

- the two in-app purchases: **Remove Ads**, £1.99 once, and the **Premium Season Pass**, £2.99 per season;
- ads;
- privacy;
- testing, TestFlight and review.

**What is ready in the project**

- **`ios/`**: the native Xcode project (Capacitor 9).
  - It is iPhone only and supports portrait and landscape.
  - It already includes:
    - the AdMob settings;
    - Apple's tracking prompt text;
    - a privacy manifest (`PrivacyInfo.xcprivacy`);
    - a StoreKit test file (`PenaltyWarfare.storekit`) with both products.
- **`src/monetization/`**: ads and purchases.
  - The purchase code is in `Monetization.ts`.
  - The unlock rules are in `entitlements.ts`, with tests.
  - Every ID and key to fill in is in `config.ts`.
- **In the game:**
  - **Settings → Data & Help → Remove Ads** card, with the live price, Restore Purchases, "Ad privacy choices" where the law needs it, and Privacy Policy and Terms links.
  - **Season Pass → Get Premium**, with Restore.
  - The match report offers an optional rewarded ad.
- **`store/`**: App Store screenshots, a draft listing (`store/metadata.md`) and a privacy policy template (`store/privacy-policy.md`).

**What has not been tested yet: the iOS build itself.** The work so far was done on Linux, with no Mac, so these have not been run:

- the native app;
- real App Store purchases;
- real ads, Google's consent form and Apple's tracking prompt;
- speed on a real iPhone.

The steps below include that testing (sections 7–9). Don't submit until it has passed.

---

## The money model (what is built)

| What | Type in App Store Connect | Price | Product ID | Unlocks | You receive per sale (UK, 15% rate)* |
|---|---|---|---|---|---|
| **Remove Ads** | Non-Consumable | £1.99 | `pw_remove_ads` | No full-screen ads, for good, on every iPhone with the same Apple Account | about **£1.41** |
| **Premium Season Pass** | Non-Renewing Subscription | £2.99 | `pw_premium_pass` | The premium reward track for the current season | about **£2.12** |
| Free Season Pass track | – | free | – | The free reward track, every season | – |
| Ads | – | free | – | Paid by AdMob | see "Realistic earnings" |

\*UK prices include 20% VAT. For example, £1.99 ÷ 1.2 = £1.66, and 85% of that is £1.41. That assumes Apple's 15% Small Business Program rate. At the standard 30% rate the figures are £1.16 and £1.74.

**How the rules work:**

- **Remove Ads is bought once and kept for good.**
  - It turns off the full-screen interstitials only.
  - The optional rewarded ads stay available, because the player chooses them.
  - Every mode and feature is free with or without it.
- **The Premium Pass is bought separately for each season.** A season is a calendar month.
  - It covers the season it is bought in.
  - If it is bought in a season's last 3 days, it also covers the next season, so nobody pays for 2 days.
  - It never renews or charges again. Each season the player decides whether to buy it.
  - Rewards already reached unlock straight away.
  - Unclaimed premium rewards are collected automatically when the season ends.
- **There are no random rewards.** Every free and premium reward is shown before buying: no loot boxes and no gambling mechanics.
- **Saves can't be edited to unlock purchases.**
  - Remove Ads and the Pass are read only from the store's answer.
  - RevenueCat checks each purchase with Apple on its servers and signs its answer (Trusted Entitlements).
  - Neither purchase is read from the save file, web storage or a backup code. An answer that fails the signature check unlocks nothing.
  - After the first launch, the SDK keeps the last verified answer, so purchases still work offline.
- **Ad rules** (all adjustable in `config.ts`):
  - Interstitials appear only when the player taps on from a match report, never during a penalty or a match.
  - There are no interstitials in a player's first 2 matches of a session.
  - After that, at most one every 2 matches, and never two within 3 minutes.
  - A tap in the first 1.5 seconds after the report appears gets no ad, because it was probably meant for the game.
  - Rewarded ads are always optional, with at most 6 a day. They give +100 coins on the match report, or 2× Season XP for 20 minutes on the Season Pass screen.
  - There is no interstitial straight after a rewarded ad.
- **Privacy order:**
  1. Google's consent form, shown only where the law needs it (UK and EEA).
  2. Apple's "Allow tracking?" prompt.
  3. Ads load only if Google's consent allows them.

### Why these product types

- **Remove Ads as a Non-Consumable** is what Apple expects for a permanent unlock. It is restorable on any device, and nothing renews or needs cancelling.
- **The Pass as a Non-Renewing Subscription** is Apple's type for content that lasts a set time.
  - A non-consumable couldn't be bought again next season.
  - An auto-renewing subscription would charge every month whether or not the player wants that season.
  - Apple expects a non-renewing subscription to be usable on all the player's devices. **Restore Purchases** on another iPhone with the same Apple Account does that.

---

## 0. What you need

| Item | Cost | Notes |
|---|---|---|
| Apple Developer Program | US$99 a year, charged in local currency where available | developer.apple.com/programs. Enrolling as an individual shows your own name as the seller. To show a company name you need an organisation account, which requires a D-U-N-S number. |
| A Mac with Xcode, or a cloud build service | see section 8 | Apple only builds iOS apps on macOS. Section 8 lists the no-Mac options and their costs. |
| Node.js 24 | free | The Capacitor 9 tools need Node 24 or later. |
| Google AdMob account | free | admob.google.com. Ad earnings are paid from here. |
| RevenueCat account | free until US$2,500 of tracked revenue a month, then 1% | app.revenuecat.com. It checks purchases with Apple and handles restores. You don't need your own server. |
| A simple website | free (GitHub Pages, Carrd, Notion…) | Hosts the **privacy policy**, a support page and **`app-ads.txt`**. |

**I won't sign up for, buy or start any paid service for you without first explaining the cost and getting your yes.**

## 1. Apple: sign the agreements first

1. Enrol in the Apple Developer Program and wait for approval, usually 1–2 days.
2. In **App Store Connect → Business**:
   - sign the **Paid Apps Agreement**;
   - fill in the **tax** forms;
   - add your **bank account**.

   You can't sell in-app purchases until all three are done.
3. Apply for the **App Store Small Business Program**. It cuts Apple's commission from 30% to **15%** while you earn under US$1 million a year.

## 2. Create the app record

1. **Certificates, Identifiers & Profiles → Identifiers → +**: register an App ID.
   - The project uses **`com.penaltykings.game`**. Keep it if Apple lets you register it.
   - Otherwise pick your own, e.g. `com.yourstudio.penaltywarfare`, and change it in:
     - `capacitor.config.ts` (`appId`);
     - Xcode → App target → **Signing & Capabilities → Bundle Identifier**.
2. **App Store Connect → Apps → + → New App**:
   - platform iOS;
   - pick the bundle ID;
   - name: "Penalty Warfare". Names must be unique on the store; if it's taken, try e.g. "Penalty Warfare: Shootout";
   - primary language English (UK);
   - SKU: anything, e.g. `penaltywarfare1`.

## 3. Create the two in-app purchases

### 3a. Remove Ads: Non-Consumable, £1.99

1. On the app's page: **Monetization → In-App Purchases → +** and choose **Non-Consumable**.
2. Fill in:
   - **Reference name**: Remove Ads;
   - **Product ID**: `pw_remove_ads`. It must match exactly.
3. **Price**: choose **United Kingdom** as the base country and pick **£1.99**. Apple sets the other countries.
4. **App Store localisation**:
   - display name "Remove Ads";
   - description "Removes the full-screen ads for good".
5. **Review information**:
   - a screenshot of the Remove Ads card (Settings → Data & Help);
   - the review note from `store/metadata.md`.
6. Leave **Family Sharing** off unless you want it. Once it's switched on, it can't be switched off.

### 3b. Premium Season Pass: Non-Renewing Subscription, £2.99

1. **Monetization → In-App Purchases → +** and choose **Non-Renewing Subscription**. This is under In-App Purchases, not Subscriptions.
2. Fill in:
   - **Reference name**: Premium Season Pass;
   - **Product ID**: `pw_premium_pass`.
3. **Price**: United Kingdom, **£2.99**.
4. **Localisation**:
   - display name "Premium Season Pass";
   - description "Premium reward track for the current season".
5. **Review information**:
   - a screenshot of the Season Pass screen;
   - the review note from `store/metadata.md`, which explains how long the pass lasts.

New in-app purchases go to review with an app version. Attach both when you submit (section 10).

## 4. RevenueCat

1. Create a project and add an **App Store** app with your bundle ID.
2. **In-App Purchase key**:
   - In App Store Connect, go to **Users and Access → Integrations → In-App Purchase** and generate a key. Download the `.p8` file; it can only be downloaded once.
   - Upload it to the RevenueCat app's settings, with its Key ID and your Issuer ID.
3. **Products**: add `pw_remove_ads` and `pw_premium_pass`, or import them from App Store Connect.
4. **Entitlements**: create one called exactly **`no_ads`** and attach **only** `pw_remove_ads`.
5. **Offerings**:
   - **`default`**, set as current: add a **Lifetime** package containing `pw_remove_ads`.
   - **`season_pass`**: create a second offering with exactly this identifier. Add one package, e.g. a Custom package called `season`, containing `pw_premium_pass`.
6. **Don't attach `pw_premium_pass` to any entitlement.**
   - RevenueCat treats a non-renewing product on an entitlement as owned for ever.
   - The game works out the seasons itself, from Apple's signed purchase date (`entitlements.ts`, tested in `tests/monetization.test.ts`).
7. **API keys**: copy the **public Apple key** (it starts `appl_`) into `src/monetization/config.ts → revenueCat.ios`.
   - Until it's set, purchases are switched off in the app and the buy buttons stay greyed out.
8. **Trusted Entitlements** is already switched on in the code (informational mode). There's nothing to set up for it.

There are no accounts or logins. RevenueCat gives each install an anonymous ID. **Restore Purchases** brings purchases back on a new iPhone or after reinstalling. The game has that button in Settings → Data & Help and on the Season Pass screen, and Apple requires it.

## 5. AdMob

1. In AdMob, go to **Apps → Add app → iOS** and say the app isn't published yet. You can link the store listing after release.
2. Copy the **App ID** (`ca-app-pub-…~…`) into `ios/App/App/Info.plist` under `GADApplicationIdentifier`. That key holds Google's test App ID for now.
3. **Ad units**: create one **Interstitial** and one **Rewarded** unit.
   - Copy their IDs (`ca-app-pub-…/…`) into `config.ts → interstitial.ios` and `rewarded.ios`.
   - The rewarded unit's reward amount in AdMob isn't used. The game gives its own reward once Google reports the ad was watched.
4. **SKAdNetwork**: already done.
   - Info.plist holds **Google's full list of 50 IDs** (Google plus its third-party buyers), as published on 30 January 2026 at developers.google.com/admob/ios/3p-skadnetworks.
   - Check that page before each release and add any new IDs.
   - If you later add other ad networks through mediation, add their IDs too.
5. **Privacy & messaging**:
   - Create and publish a **European regulations (GDPR)** message. The app shows it to UK and EEA players when needed, and the "Ad privacy choices" button in Settings reopens it.
   - Optionally add an **IDFA explainer** message, shown before Apple's tracking prompt.
6. **`app-ads.txt`**:
   - Put the file AdMob gives you at the **root** of your website, e.g. `https://yoursite.example/app-ads.txt`.
   - Enter that website as the **Marketing URL** in App Store Connect. For iOS, AdMob looks for the developer website there.
   - Verification takes from 24 hours to a week after release.
7. **Payments**: add your bank details. AdMob pays monthly once you pass its payment threshold.

**Test ads:**

- `config.ts → useTestAds: true` uses Google's demo ad units, which are always safe to tap. Keep it on while developing and in TestFlight builds.
- Also add your iPhone as a **test device** in AdMob (Settings → Test devices).
- Set `useTestAds: false` only for the build you submit to the App Store.
- **Never tap your own live ads.** Google closes accounts for invalid clicks.

## 6. Privacy

**Privacy policy (required).** Start from `store/privacy-policy.md`:

1. Fill in your contact details.
2. Host it on your website.
3. Put its address in:
   - `config.ts → privacyPolicyUrl` (the game links to it from the purchase cards);
   - App Store Connect → App Privacy.

**Privacy manifest.**

- `ios/App/App/PrivacyInfo.xcprivacy` is in the app target. It says the game's own code does no tracking and collects nothing. It also declares the one "required reason" API used (UserDefaults, reason CA92.1).
- The Google Mobile Ads and RevenueCat SDKs ship their own manifests, and Xcode merges them.
- After archiving, **Organizer → right-click the archive → Generate Privacy Report** shows the combined result. Check it before you fill in the label below.

**App Privacy label** (App Store Connect → App Privacy). The game itself:

- collects nothing;
- has no accounts and no analytics;
- keeps saves on the phone only.

The data comes from the two SDKs. Check both pages below when you submit, because SDKs change:

- **Google Mobile Ads**: see developers.google.com/admob/ios/privacy/data-disclosure. It lists, roughly:
  - Location → Coarse Location (from the IP address);
  - Identifiers → Device ID;
  - Usage Data → Product Interaction and Advertising Data;
  - Diagnostics → Crash Data, Performance Data and Other Diagnostic Data.

  Purposes are Third-Party Advertising and Analytics. Answer **"used to track you" = Yes** for the data used for personalised ads when the player allows tracking.
- **RevenueCat**: see revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy.
  - Purchases → Purchase History, for App Functionality.
  - The game uses RevenueCat's anonymous IDs, so you don't declare "User ID".

## 7. Test purchases before going live (on a Mac)

### 7a. Xcode's StoreKit test file: no Apple account needed

- `ios/App/PenaltyWarfare.storekit` contains both products at the UK prices. It's already in the Xcode project but not inside the app.
- In Xcode: **Product → Scheme → Edit Scheme… → Run → Options → StoreKit Configuration** → choose `PenaltyWarfare.storekit`.
- RevenueCat can only check these test purchases once it has the file's certificate:
  1. With the `.storekit` file open in Xcode, choose **Editor → Save Public Certificate**.
  2. Upload it in the RevenueCat app's settings.
  3. Upload it again after any change to the file.
- This only works when the app is launched from Xcode.
- **Debug → StoreKit → Manage Transactions** lets you refund or delete test purchases.

Check these:

1. **Remove Ads**:
   - buy it: the card shows "Ads removed" and no interstitial appears after matches;
   - delete the transaction: ads come back;
   - buy again, delete the app, reinstall, tap Restore Purchases: Remove Ads comes back.
2. **Premium Pass**:
   - buy it on the Season Pass screen: premium rewards unlock;
   - Restore after reinstalling: it comes back for the same season.
3. **Cancel**: cancel a purchase sheet. The game shows no error and stays as it was.

### 7b. Sandbox: the real App Store test environment, after the products exist in App Store Connect

1. **App Store Connect → Users and Access → Sandbox**: create a Sandbox Apple Account.
2. On the iPhone, sign in at **Settings → Developer → Sandbox Apple Account**. On older iOS it is Settings → App Store → Sandbox Account.
3. Run the app with **no** StoreKit file selected in the scheme, then repeat the tests above.
4. Also test Restore on a **second iPhone** with the same sandbox account.

## 8. No Mac? Ways to build, with costs

Every route needs:

- the project in a **Git repository**. It isn't in one yet; I can set one up if you want;
- your Apple Developer account.

The cloud services sign and upload with an App Store Connect API key.

| Option | Cost | Good for | Catches |
|---|---|---|---|
| **Your own or a borrowed Mac** | Price of the Mac | Testing on your iPhone with a cable, StoreKit testing, Instruments | – |
| **Codemagic** (cloud Mac) | **250 free macOS (M2) build minutes a month** on a personal account (not on a team), then **US$0.095 a minute** | Building and uploading to TestFlight with no Mac. Supports Capacitor | You test through TestFlight, not with Xcode attached, so section 7a's StoreKit file isn't available. Use the sandbox (7b) |
| **Xcode Cloud** (Apple) | **25 compute hours a month included** with the Developer Program. Paid tiers start at US$49.99 a month for 100 hours | Automatic builds to TestFlight | Setup starts in Xcode, so you need a Mac at least once |
| **GitHub Actions** macOS runners | Billed per minute for private repositories, roughly **US$0.06–0.08 a minute**. Check GitHub's current price | If the code lives on GitHub anyway | You write and maintain the build script and signing setup |
| **Rented cloud Mac** (e.g. MacinCloud) | Hourly or monthly plans. Check their current prices | Full Xcode by remote desktop, including 7a | Slow over remote desktop. A cable to your iPhone isn't possible, so use TestFlight |

All figures are as published by each provider in late 2026. They change, so check before signing up.

**My suggestion:** start with **Codemagic's free minutes** to get TestFlight builds onto your iPhone. Use a Mac once, borrowed or rented by the hour, if you want Xcode's StoreKit testing and profiling.

**Codemagic is set up in the project:** `codemagic.yaml` (workflow "iPhone app to TestFlight") follows Codemagic's Capacitor guide. It builds the game, signs it with the certificate and App Store profile added under Codemagic's Code signing identities, numbers the build one above the latest TestFlight build and uploads it. Before the first build:

- name the App Store Connect API key **Penalty Warfare** in Codemagic, because the workflow uses that name;
- put the app's Apple ID (App Store Connect → App Information) in `APP_STORE_APPLE_ID`.

It hasn't run yet, so the first build is its first test.

## 9. Build, test on an iPhone, TestFlight

On the Mac, or in the cloud build's script:

```bash
npm install
npm run app:ios      # builds the game, copies it into ios/ and opens Xcode (npm run app:sync skips opening Xcode)
```

In Xcode:

1. Select the **App** target → **Signing & Capabilities**:
   - choose your Team;
   - check the Bundle Identifier;
   - click **+ Capability → In-App Purchase**.
2. **General**:
   - **Version** is already set to 1.4.0, the version the game shows in Settings and in What's new (Apple accepts any number for a first release). Set **Build** to 1, 2, 3… one higher for every upload;
   - deployment target iOS 16 (already set). Devices: iPhone only (already set).
3. Plug in your iPhone, choose it as the run target and press ▶.
4. **Check on the real phone.** This is the part that hasn't been possible so far:
   - **Look:** text and players are sharp, not pixelated, in portrait and landscape. **Settings → Graphics** shows the live frame rate and sharpness (pixels per point). Nothing sits under the notch, the Dynamic Island or the home bar.
   - **Speed:** smooth in a match on High. The game lowers the resolution on its own if the phone can't keep up. Try an older iPhone if you can.
   - **Flow:** first launch shows Google's consent form (UK/EEA) and then Apple's tracking prompt, once each. Test ads appear only after tapping on from a match report, never during a penalty.
   - **Purchases:** everything in section 7.
   - **No connection:** the game starts and plays in flight mode, and owned purchases stay owned.
5. **Product → Archive**, then **Distribute App → App Store Connect**.
6. After processing (about 15–30 minutes), the build appears under **TestFlight**:
   - **Internal testers** (up to 100 people on your team) can install it straight away.
   - **External testers** need a short Beta App Review first.
7. Export compliance is answered already: `ITSAppUsesNonExemptEncryption` is `false` in Info.plist.

After any change to the game, run `npm run app:sync` again before archiving.

## 10. The App Store listing and review

`store/metadata.md` has draft text for everything below.

- **Screenshots**: `store/screenshots/iphone-6.9/` (or the zip next to it).
  - Ten portrait images, 1290 × 2796, a size Apple accepts for the 6.9" iPhone slot (it takes up to ten). Apple scales them down for smaller iPhones. Upload them in their numbered order: the first three show in search results.
  - Each is a real screen of the game under a caption. They were captured from the game's web build in a phone-sized window at the Ultra graphics setting, not from an iPhone. Compare them with the app on your phone and retake any that differ.
  - Earlier sets are kept in `store/screenshots/previous-v1.3/` and `store/screenshots/previous-v1.2/`.
- **Name, subtitle, description, keywords, promotional text, support URL, Marketing URL (for app-ads.txt) and privacy policy URL.**
- **Category**: Games → Sports, with Casual as an optional secondary.
- **Age rating**:
  - Answer the questionnaire honestly. There is no violence beyond football, no gambling or random paid rewards, and no chat or user content. The daily supply crate gives random rewards, but it is free and never sold, and it shows its odds.
  - The game asks AdMob for ads rated up to **PG**. That suits a **9+** rating, though Apple sets the final rating from your answers.
  - If you aim for 4+, change `maxAdContentRating` in `config.ts` to `'General'`.
  - Don't enter the Kids category: it bans most ads.
- **In-App Purchases**: on the version page, add **Remove Ads** and **Premium Season Pass**. Their first review happens with the app.
- **Review notes**: paste the note from `store/metadata.md`. It explains:
  - where the purchases are;
  - how long the pass lasts;
  - when ads appear;
  - that no login is needed.

Then **Add for Review → Submit**. Review usually takes 1–3 days.

---

## Realistic earnings

These are rough guides, not promises.

- **Interstitial ads**: UK rates often fall somewhere around **£3–£10 per 1,000 ads shown** and vary a lot by season and country.
  - With the default pacing, a player who plays 6 matches a day sees about 2.
  - So 1,000 daily players is about 2,000 ads, or roughly **£6–£20 a day**.
  - Rewarded ads usually pay more per view, but players choose them, so there are fewer.
- **Remove Ads**: about **£1.41 per buyer, once**.
- **Premium Pass**: about **£2.12 per buyer, each season they buy**.
- Typically only a few per cent of active players buy anything. A pass with something new every month tends to sell better than ad removal.
- Pacing is tuned in `config.ts` with `matchesBetweenAds`, `minSecondsBetweenAds` and `freeMatchesBeforeFirstAd`. More ads earn more per player but lose players faster.
- Downloads are the hard part: App Store search, short clips of goals and saves on TikTok, YouTube Shorts and Reels, and football communities.

## Sources (checked December 2026)

- Apple Developer Program fee: https://developer.apple.com/support/enrollment/ and https://developer.apple.com/news?id=ik9z4ll6
- Xcode Cloud hours and pricing: https://developer.apple.com/xcode-cloud/get-started/
- Codemagic pricing: https://docs.codemagic.io/billing/pricing/ (250 free minutes: Codemagic's docs as of 22 December 2026)
- GitHub Actions runner pricing: https://docs.github.com/en/billing/reference/actions-runner-pricing
- RevenueCat pricing: https://www.revenuecat.com/pricing/
- RevenueCat and non-renewing purchases: https://www.revenuecat.com/docs/platform-resources/non-subscriptions
- RevenueCat StoreKit testing: https://www.revenuecat.com/docs/test-and-launch/sandbox/apple-app-store
- RevenueCat App Privacy answers: https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/apple-app-privacy
- Google Mobile Ads data disclosure: https://developers.google.com/admob/ios/privacy/data-disclosure
- AdMob app-ads.txt (Marketing URL for iOS): https://support.google.com/admob/answer/9363762
- Google SKAdNetwork list: https://developers.google.com/admob/ios/3p-skadnetworks
