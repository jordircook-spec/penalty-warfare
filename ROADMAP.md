# Penalty Warfare: audit, priorities and roadmap

Version 2, written December 2026 in answer to your two briefs ("AAA game quality, realism & innovation overhaul" and "Master development directive") and your three signature ideas. It replaces the first roadmap. Every item from the first roadmap that was not finished has been folded into the stages below, so nothing is lost.

**Name.** Your briefs say *Penalty Kings*. The game has been branded *Penalty Warfare* since you asked for that name, so I have kept it. Switching back is a small job (title, logo, app name, icons). Tell me if you want it.

**Direction (from the directive).** A hybrid: shooting and goalkeeping with real depth (simulation), quick and readable on a phone (arcade), and fair online competition. The first release needs both a complete single-player game and genuine online 1v1.

**Your signature features.** (1) First-person penalties from behind the ball. (2) Goalkeeper personality battles: keepers you learn and beat. (3) The World Championship as the game's ultimate goal.

**Progress.** Stage 1 (goalkeeping overhaul) is done and shipped as version 1.2, with the performance and layout fixes from the audit. Stage 2 (first-person penalties) is next. Nothing online has been built yet: that waits for your decision on hosting (section 4).

---

## 1. Audit: what the game is today

### 1.1 Technology

| Part | What it is |
|---|---|
| Code | ~9,900 lines of TypeScript. 3D with three.js 0.170 (WebGL 2). Vite build. No game engine, no framework: plain DOM menus. |
| Builds | Web build (`dist/`, installable on a phone's home screen), one-file HTML (`penalty-warfare.html`), iPhone app through Capacitor 9 (Xcode project in `ios/`). |
| Size | 937 KB of JavaScript (285 KB gzipped), 1.3 MB as a single file. No downloads after launch: every model, texture and sound is generated in code. |
| Saves | On the device: local storage plus an automatic backup copy, a native copy inside the iPhone app, and backup codes to move a career between devices. |
| Tests | 5 unit-test suites (`npm test`: shot physics, shootout rules, missions, season pass, mind games, quality-of-life logic). Browser tests run with Playwright on desktop and iPhone sizes, but the scripts are not yet stored in the project. |
| Dependencies | three, Capacitor (core, haptics, preferences, screen orientation), AdMob, RevenueCat, the Inter font. Nothing online. |

### 1.2 Systems

✅ solid · 🟡 partial · ❌ missing

| Area | State | What exists | What is missing |
|---|---|---|---|
| Shooting | ✅ | 5 shot types (driven, power, finesse, chip, Panenka), curl, power bar with a sweet spot per shot type, timed finish (Perfect / Good / Okay / Poor), aim error that grows with pressure and shrinks with composure, shot-path preview, aim assist | Choosing technique (laces, inside, outside) and run-up per kick; weak foot |
| Ball physics | ✅ | Drag, Magnus curl, knuckle, posts, crossbar and net; outcomes decided by the simulation, never scripted | – |
| Keeper AI | ✅ | 37 national keepers, each with an age and 7 attributes (reaction, reflexes, anticipation, diving, positioning, composure, experience) that drive the AI; 4 types (Gambler, Technician, Shot-stopper, Wildcard) and 5 difficulty levels; reacts only after a reaction delay with reading noise; never sees the shot target (proved by a test); remembers your habits across matches; reads your glances | Distinct named characters with signature behaviours (Stage 3) |
| **You in goal** | ✅ | Move along the line (up to 1.2 m), dive by direction and height, jump, get down, or stand tall and react with a human reaction time; Timed / Early / Read feedback at the strike; AI takers punish a keeper who stands off-centre or goes too early; keyboard, mouse, controller and touch | Online: the server must time your dive against the strike (Stage 6) |
| Taker skills | ❌ | Your taker's skill is a single number from your level | Attributes and specialities |
| Modes | 🟡 | Quick Play, 2 Players (one phone), Free Kicks, Tournament (37 nations), Career (12 events), 8 training drills, tutorial, 20 missions, monthly Season Pass | World Championship, Legend Challenge, Gauntlet / Endless, Pressure Test, World Tour, Daily Cup, online Friends Rivalry |
| Presentation | 🟡 | Walk-up, keeper close-up, broadcast angle, ball-tracking flight camera, reactions, slow-motion replays from 3 angles, scorebug, pressure meter with heartbeat and vignette, trophy lift | First-person view, ceremonies for big occasions, more varied directing |
| Stadiums and crowd | 🟡 | 4 stadiums, instanced crowd that cheers, groans and hushes under pressure, flags | Chants, banners, crowd mood that follows the occasion |
| Graphics | 🟡 | Physically based materials, filmic tone mapping, environment lighting, soft shadows (1K–4K), bloom, anti-aliasing, colour grading; Auto / Low / Medium / High / Ultra with dynamic resolution | Characters and animations are procedural: the biggest visual gap |
| Audio | 🟡 | Everything synthesised in code with a dynamic mix (crowd swell, hush, roar, heartbeat, music stings) | Recorded crowd, ball and stadium sound: the second biggest gap |
| Progression | 🟡 | XP and levels, coins, reputation, 24 cosmetic shop items, Season Pass (30 tiers), missions, Stats & Records, last 30 matches | Achievements, trophy cabinet, visual career history |
| Online | ❌ | A costed plan in `ONLINE_ARCHITECTURE.md` | Everything: accounts, matchmaking, server, ranked, leaderboards |
| Monetisation | 🟡 | AdMob (consent first, interstitials only between matches, optional rewarded ads), Remove Ads £1.99 one-time, Premium Pass £2.99 per season, read only from RevenueCat's verified answer; privacy manifest, StoreKit test file, screenshots and listing draft | Your accounts and keys, products in App Store Connect, privacy label, **a tested iOS build** (see `RELEASE_AUDIT.md`) |
| Comfort and access | ✅ | Version 1.1: six-tab settings, left-handed layout, button size, tap–tap power, colour-blind markers, reduce motion, text size, controller and keyboard menus, pause menu, auto-pause | – |

### 1.3 Measurements (this audit)

Measured in a desktop browser with software rendering (this machine has no graphics card, so frame rates here say nothing about an iPhone). Draw calls and triangles count every render pass of one frame.

| Graphics setting | Draw calls per frame, before → after Stage 1 | Triangles per frame, before → after Stage 1 |
|---|---|---|
| Low | 211 → 218 | 2.89 million → **0.63 million** (−78%) |
| Medium | 516 → 442 | 5.71 million → **1.45 million** (−75%) |
| High | 568 → 547 | 8.82 million → **1.84 million** (−79%) |
| Ultra | 535 → not yet re-measured | 12.7 million → not yet re-measured |

Memory over three matches played back to back (Low):

| | Before Stage 1 | After Stage 1 |
|---|---|---|
| GPU geometries | grew by about 17 every match (416 → 468) | steady (425 → 422 → 422 → 422) |
| GPU textures | grew by 5 every match (57 → 72) | steady (61 after every match) |
| JavaScript memory | 20 → 29 MB, then flat | 20 → 30 MB, then flat |

Other numbers: the game's main code file is 949 KB (292 KB compressed), shader programs 38 on Low and 54 on High, no console errors in any test.

What is still heavy: on Medium and above, 450 to 550 draw calls a frame is a lot for a phone. The likely cause is that each body is built from many separate parts and is drawn again for shadows; this needs measuring before anything is changed (Stage 11). Frame rates on a real iPhone have not been measured yet: that needs a device (Stage 12).

### 1.4 Problems found

| # | Problem | Impact | Fixed in |
|---|---|---|---|
| 1 | Goalkeeping for the player is one aim point and one button, and it can be used after the ball is struck | Half of every shootout is shallow; cannot go online as it is | Stage 1 (fixed) |
| 2 | Every keeper of a difficulty level plays alike apart from 4 personalities | Keepers do not feel like people you can study | Stage 1 (attributes, fixed), Stage 3 (characters) |
| 3 | Your taker's skill comes only from your level | No identity or build choices | Stage 8 |
| 4 | The crowd was 93% of everything drawn: 9,228 fans at 301 triangles each, all drawn every frame even when behind the camera | Older iPhones would struggle on any setting | Stage 1: fans in the far and upper stands now use a 100-triangle body, and stand sections out of view are skipped (fixed) |
| 5 | In landscape the Keeper's File panel covered the goal next to the left post: 15% of the goal's width at 1280 × 720 and 25% on a 667 × 375 phone (first spotted at 750 × 340) | Hides a target | Stage 1: it now sits under the goal line and fades if you aim behind it (fixed) |
| 6 | The settings tab row is cut off in portrait with no sign it scrolls | Hidden tabs | Stage 1: the tabs wrap onto two rows (fixed) |
| 7 | Browser tests live outside the project | Others cannot rerun them | Stage 1: `tests/e2e/` (fixed) |
| 8 | No crash reporting or analytics | You will not see problems after release | Stage 12 (needs your approval) |
| 9 | Memory grew every match: the aiming rings made for each kick and the bone texture of every body in the stadium were never freed | Long sessions slowly use more memory, which can close the app on older phones | Stage 1 (fixed) |

---

## 2. The five most valuable improvements

Ranked with your rule: gameplay first, then visuals, performance, retention, competition, reliability. Online is fifth in that order, but it is a first-release requirement, so it starts as soon as its hosting is approved (it can be built and tested locally before that, at no cost).

| # | Improvement | Why it matters most | Cost / approval |
|---|---|---|---|
| 1 | **Goalkeeping overhaul**: keeper attributes (reaction, reflexes, anticipation, diving, positioning, composure, experience; young and veteran keepers) and real controls for you in goal (move along the line, dive by direction and height, jump, stand tall and react, dive timing) | Half of every shootout. It is also the base of online 1v1 (a keeper's choice must be committed fairly) and of keeper personality battles | None |
| 2 | **First-person penalty mode** (your signature 1) | A fresh way to take a penalty; makes the game look different from every other penalty game | None |
| 3 | **Keeper personality battles + Legend Challenge** (your signature 2) | Named keepers with behaviours you learn: intimidators, mind-game experts, ice-calm veterans, young gamblers. Rivalries and head-to-head records | None |
| 4 | **The World Championship** (your signature 3) | The goal of the whole game: qualify, group stage, knockouts, final with a ceremony | None for the offline version; the online season final needs stage 6 |
| 5 | **Live online 1v1 with accounts** | Required for the first release; real players only, results decided by the server | Hosting (about $30/month at launch) and an Apple Developer account |

---

## 3. Roadmap

Each stage ends with tests on desktop and iPhone sizes (portrait and landscape), a regression check of the existing modes, a new build and a short report. Nothing that works is rebuilt.

| Stage | Contents | Done when |
|---|---|---|
| **1. Goalkeeping overhaul** ✅ done, version 1.2 | Keeper attributes and age on all 37 national keepers, wired into the AI; keeper card. Your controls: move along the line, swipe to dive (direction and height), swipe up to jump, tap to stand tall and react, dive timing with feedback; AI takers read where you stand and punish early dives. Tutorial, drills, hints, pause and settings control lists updated. Plus the quick wins from 1.4 | Unit tests: attributes are fixed per keeper, change behaviour in the right direction, and the AI never sees the shot target before contact. Browser tests: touch swipes, keyboard, controller. **Result:** 110 unit checks pass; browser tests pass 72 of 72 (keeper controls 41: cards and desktop 24, controller 6, phone touch 11; regression 31: first launch, Quick Play, free kicks, keeper challenge, 2 players, portrait) |
| 2. First-person penalty mode | Optional view from the taker's eyes: walk-up, run-up with head movement, the keeper filling the goal, crowd behind; HUD adapted | Playable in every shooting mode; option in Settings and pause menu |
| 3. Keeper personality battles | Named keeper characters (intimidating, mind-games expert, calm, young gambler, veteran reader), each with visible behaviours and tells; head-to-head records and rivalries; Legend Challenge ladder | Each character beatable by learning its behaviour; records saved |
| 4. The World Championship | Offline campaign with the 37 nations: qualifying group, group stage, knockouts, final; walkout and trophy ceremony; saved between sessions | A full campaign can be played, saved, resumed and won |
| 5. Online foundation | Match server (runs the game's own physics), Sign in with Apple, profiles, cloud save | **Needs your approval** (hosting, Apple account). Two phones complete a match against a local server before anything goes public |
| 6. Live online 1v1 | Matchmaking, private match codes, friends, kick timers, reconnection, results decided by the server. No bots presented as people | Two real players finish matches on real devices; disconnects handled |
| 7. Ranked and leaderboards | Divisions Bronze → Silver → Gold → Platinum → Diamond → Elite → World Champion; seasons; global and friends leaderboards; verified Worldwide Daily Cup | Scores only from server-checked runs |
| 8. Taker attributes and specialities | Power, accuracy, curve, composure, technique, penalty experience, weak foot; specialities Sniper, Powerhouse, Artist, Ice Cold, Showman. Earned by playing, never bought | Balanced by tests; no paid advantage |
| 9. More modes | Gauntlet / Endless Shootout, Pressure Test, World Tour, Career rebuilt into tiers (Street → Legend) | Each mode with its own records |
| 10. Legacy | Achievements, trophy cabinet, career history, iconic-moment detector, Hall of Fame, replay share cards | Visible in the profile |
| 11. Visual and audio upgrade | Licensed or commissioned character models, motion-captured animation, recorded stadium audio | **Needs your approval** (cost and licences) |
| 12. Release preparation | Privacy policy and App Store privacy labels, crash reporting and analytics, store screenshots and preview video, Android decision | **Needs your approval** (services, Android) |

---

## 4. Decisions that need you

Nothing below has been bought, created or switched on.

| Decision | Options and costs | My advice |
|---|---|---|
| Online hosting (stages 5–7) | Supabase (accounts and data: free tier, Pro $25/month) + Cloudflare Workers (live matches: $5/month) ≈ $30/month at launch; PlayFab (free only to 1,000 players, then $99+/month); Nakama (self-hosted VPS ~$20–60/month plus upkeep, managed ~$600/month). Details and sources in `ONLINE_ARCHITECTURE.md` | Supabase + Cloudflare. Approve when you want online to go public; I can build and test it locally first |
| Apple Developer Program | $99/year; needed for the App Store, Sign in with Apple and Game Center | Needed anyway for release |
| Character models, animation and audio (stage 11) | Licensed marketplace packs (typically £0–£300 each, licence must allow use in a paid game) or commissioned work (much more) | Decide after stages 1–4; I will list exact packs and licences for you to approve first |
| Crash reporting and analytics (stage 12) | Free tiers exist (for example Sentry or Firebase Crashlytics); both mean a privacy policy update and App Store privacy labels | Yes, before release, with a clear privacy notice |
| Android | Removed when you chose iPhone only; the directive mentions Android. Re-adding it: Capacitor Android project + Google Play ($25 one-off) | Your call |
| Name | Penalty Warfare (current) or Penalty Kings (your briefs) | Your call |

---

## 5. Feature register (every item in your briefs)

✅ works now · 🟡 partly · ⏳ planned (stage) · 🔒 needs your approval or outside resources

| Brief item | Status |
|---|---|
| Realistic shooting: run-ups | 🟡 4 run-up styles chosen in Customise; per-kick choice ⏳ 8 |
| Plant foot, follow-through, technique | 🟡 animated, not a player choice; realism limited by procedural animation ⏳ 8, 🔒 11 |
| Ball physics | ✅ |
| Precision / timing mechanic | ✅ power sweet spot, timed finish, aim error ring |
| Touch-friendly shooting | ✅ |
| Keeper attributes (7), young vs experienced | ✅ all 37 national keepers, shown on keeper cards |
| Keeper adaptive learning | ✅ scouting file across matches, in-match history, glance trust |
| Keeper never uses hidden shot direction | ✅ by design, and an automated test proves it |
| Your keeper controls: move, position, dive, jump, stay central, react, saves and parries | ✅ move, dive by direction and height, jump, get down, stand tall and react; saves and parries come from the physics |
| Keeper personalities you learn and beat | 🟡 4 keeper types with how-to-beat notes ✅; named characters ⏳ 3 |
| Taker attributes and specialities, not pay-to-win | ⏳ 8 |
| Living stadiums, crowd reactions | 🟡 ⏳ 4, 🔒 11 |
| Broadcast camera director | 🟡 ⏳ 2 (first person), 4 (ceremonies) |
| Atmosphere and dynamic audio mix | 🟡 synthesised; recorded audio 🔒 11 |
| Quick Play, Tournament, Training, Free Kicks | ✅ |
| Career | 🟡 12 events; tiers ⏳ 9 |
| World Championship | ⏳ 4 |
| Legend Challenge | ⏳ 3 |
| Gauntlet / Endless Shootout, Pressure Test, World Tour | ⏳ 9 |
| Friends Rivalry | 🟡 2 players on one phone ✅; online ⏳ 6 |
| Worldwide Daily Cup | ⏳ 7 (must be server-checked to be honest) |
| Live online 1v1, matchmaking, private matches, friends, reconnection | ⏳ 5–6 🔒 |
| Ranked divisions Bronze → World Champion, weekly tournaments | ⏳ 7 🔒 |
| Global leaderboards | ⏳ 7 🔒 (no local scores presented as global) |
| Accounts, profiles, cross-device saves | 🟡 backup codes ✅; accounts ⏳ 5 🔒 |
| Server-authoritative results, anti-cheat | ⏳ 5–7 (design ready in `ONLINE_ARCHITECTURE.md`) |
| XP, reputation, unlockables, all rewards earnable by playing | ✅ (Premium Pass rewards are paid cosmetics only) |
| Achievements, trophy cabinet, visual career history | ⏳ 10 |
| Graphics: PBR, quality levels with auto-selection | ✅; character quality 🔒 11 |
| Mobile-first, configurable controls | ✅ shooting and goalkeeping (touch, keyboard, mouse, controller); left-handed layout, button sizes |
| Professional player profile | 🟡 Stats & Records ✅; online profile ⏳ 5 |
| QA: memory leaks, draw calls | ✅ measured (1.3), two leaks fixed, triangles cut by about 78%; browser tests in `tests/e2e/` |
| Backend evaluation: Supabase, PlayFab, Nakama | ✅ `ONLINE_ARCHITECTURE.md` |
| Commercial release: iOS, privacy, analytics, crash reporting, store screenshots | 🟡 iOS project, ads, purchases ✅; the rest ⏳ 12 🔒 |
| Android | 🔒 your decision |
| No copyrighted branding, no real players, no unlicensed assets | ✅ fictional players, national colours and flags only, no crests, everything generated in code |
| No fake online players, opponents or leaderboards | ✅ nothing online is simulated; AI matches are labelled as AI |

---

## 6. Rules I follow

- Nothing that works is rebuilt; new systems plug into `PenaltySession`, `KeeperAI`, `Match` and `Store`.
- No fake online players, opponents or leaderboards. Anything stored only on the phone is labelled as such.
- No paid service is set up without your approval and a cost estimate.
- No pay-to-win: purchases stay cosmetic or remove ads.
- A feature is only called finished when it works in the game and has been tested; mock-ups are called mock-ups.
- Every stage is tested on desktop and iPhone sizes before the next starts.
