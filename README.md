# Penalty Warfare

**Step up to the spot for your nation.** A 3D penalty shootout game where every kick and every save is yours.

<p align="center">
  <a href="https://jordircook-spec.github.io/penalty-warfare/"><img src="docs/readme/play-now.png" width="300" alt="Play now"></a>
</p>
<p align="center"><b>Free in your browser, nothing to download.</b><br>On an iPhone, open it in Safari, then tap Share → Add to Home Screen for an app icon.</p>

*Coming soon to iPhone.*

<p>
  <img src="docs/readme/1-score.jpg" width="31%" alt="Scoring a penalty">
  <img src="docs/readme/2-save-it.jpg" width="31%" alt="Saving a penalty in goal">
  <img src="docs/readme/3-main-menu.jpg" width="31%" alt="The main menu">
</p>
<p>
  <img src="docs/readme/4-camera-angles.jpg" width="31%" alt="Camera angles">
  <img src="docs/readme/7-player-creator.jpg" width="31%" alt="The player creator">
  <img src="docs/readme/10-season-pass.jpg" width="31%" alt="The Season Pass">
</p>

## The game

- **Take the kick.** Aim, charge, release in the green zone, then time your strike as the boot meets the ball. Five shot types, from Driven to the Panenka, with curl, glances to bluff the keeper, and a crowd that hushes as you step up.
- **Keep goal.** Read the taker and dive low, high, left or right, or stand tall and react. Keepers remember your habits from match to match.
- **37 nations, or your own club.** Quick Play, a 16-team Tournament, a 12-event Career from unknown to legend, Free Kicks, two-player pass-and-play on one phone, eight training drills, a tutorial and 20 missions.
- **Create your player.** Face shape, 13 haircuts, facial hair, skin tone, height and build, plus kits, boots, gloves, your shirt number and your own badge. Name your teammates and set the penalty order.
- **Level up.** Skill points for six skills, nine traits to unlock, and a player card that glows up from Bronze to Elite. Skill points are earned by playing, never sold.
- **A new season every month.** 30 tiers of free rewards, plus an optional Premium track that shows every reward before you buy. A free supply crate every day, with the odds shown; crates are never sold.
- **Play your way.** Portrait or landscape, four cameras for taking penalties and three in goal, a left-handed layout, colour-blind friendly markers and reduced motion.

Free to play, with ads between matches and never during a penalty. Optional purchases: Remove Ads (one-time) and the Premium Season Pass (bought per season, never renews by itself).

All players, clubs, sponsors, stadiums and badges are fictional and original. Nations appear with their flags only: no official crests, clubs or real players.

**Not open source.** You're welcome to look around, but the game, its code and its art may not be copied, re-uploaded or sold. See [LICENSE](LICENSE).

Trailers: [vertical](promo/trailer/penalty-warfare-trailer-vertical-1080x1920.mp4) and [horizontal](promo/trailer/penalty-warfare-trailer-horizontal-1920x1080.mp4) (video files). Store text and screenshots are in [`store/`](store/), adverts in [`promo/`](promo/).

---

## How it's built

TypeScript, HTML and CSS, with **Three.js** for the 3D and **Vite** to build it. The iPhone app wraps the same game with **Capacitor** (the `ios/` folder), and **Codemagic** builds it in the cloud from this repository (`codemagic.yaml`). Releasing it from a phone, step by step: [`APP_STORE_GUIDE.md`](APP_STORE_GUIDE.md).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/ (type-checks first)
npm run build:single  # penalty-warfare.html: the whole game in one file that opens straight from disk
npm run preview    # serve the production build
npm test           # headless tests: shot solver, error model, shootout rules, missions, season, mind games, saves, keepers
```

Browser tests (they play the real build in Chromium) are in `tests/e2e/`; see **Browser tests** below.

A desktop browser with WebGL2 and a real GPU is assumed. Use Settings → Quality preset
(Low / Medium / High / Ultra) to trade visuals for frame rate.

## Playing on a phone or tablet

The game detects touch screens and switches to on-screen controls. It plays in **portrait or landscape**: Settings → Screen orientation offers Auto-rotate, Portrait or Landscape, and the layout adapts to either.

- **Same Wi-Fi as your computer:** run `npm run dev`. It already listens on your network, so open `http://<your-computer's-IP>:5173` on the phone.
- **Anywhere:** run `npm run build` and upload the `dist/` folder to any static host (Netlify Drop, GitHub Pages, Vercel, Cloudflare Pages). Open the link, then use *Add to Home Screen* to get an app icon that launches fullscreen.
- **Netlify (free plan):** either upload a zip of `dist/` (with `index.html` at the top level) to Netlify Drop, or link the site to this GitHub repository: `netlify.toml` tells Netlify to run `npm run build` and publish `dist/` on every push. The free plan has 300 credits a month (each production deploy uses 15, each GB downloaded 20) and pauses the site, with no charge, if they run out.
- **GitHub Pages (free while the repository is public):** the `gh-pages` branch holds the built game: the contents of `dist/`, plus `.nojekyll` so Pages serves the files as they are. In **Settings → Pages** the source is *Deploy from a branch*, `gh-pages`, `/ (root)`. It doesn't update by itself: after a change, run `npm run build && tools/publish-pages.sh && git push origin gh-pages`.
- **The one-file game (`penalty-warfare.html`):** open it from the Claude app or a browser. The iPhone Files app's preview doesn't run scripts, so the game can't start there; the file then says so.

Touch controls: **drag** on the pitch to aim, **hold SHOOT** to charge and release in the green zone, tap a shot-type button, use ◀ ▶ for curve, and tap **STRIKE** as the boot meets the ball for a timed finish. In goal, **drag** to move along your line, **flick** to dive (the angle of the flick sets the height; straight up jumps, straight down gets down low), or **tap** to stand tall and react. Tap to skip, and use the ⏸ button to pause. Phones default to the Low quality preset.

## iPhone app (ads, Remove Ads and the Premium Pass)

`ios/` is a Capacitor project that wraps the same game. The app is **iPhone only** (no iPad) and supports portrait and landscape. In the browser builds, ads and purchases are switched off.

Inside the app:

- **Ads (AdMob)**:
  - Full-screen ads appear only when the player taps on from a match report, never during a penalty.
  - Rewarded ads are optional.
  - Google's consent form (UK/EEA) comes first, then Apple's tracking prompt.
- **Remove Ads** is a £1.99 one-time purchase (a non-consumable). It is in Settings → Data & Help, with Restore Purchases.
- **The Premium Season Pass** is £2.99 per season (a non-renewing subscription). It is on the Season Pass screen.
- **Purchases come only from the store.** Both are read from RevenueCat's verified answer, never from the save file, so editing a save can't unlock them.

To build:

- `npm run app:ios` builds the game, copies it in and opens Xcode. This needs Node 24+ and a Mac.
- **Without a Mac:** `codemagic.yaml` builds, signs and uploads the app to TestFlight on Codemagic's cloud Macs. Connect this repository in Codemagic and run the workflow "iPhone app to TestFlight". APP_STORE_GUIDE.md §8 lists what Codemagic needs first. The workflow hasn't run yet.
- The IDs and keys to fill in are in `src/monetization/config.ts` and `ios/App/App/Info.plist`.

Guides:

- **[APP_STORE_GUIDE.md](APP_STORE_GUIDE.md)**: the full step-by-step. It covers accounts, the two products, RevenueCat, AdMob, privacy, testing purchases, building without a Mac (with costs), TestFlight, review and expected earnings.
- **[RELEASE_AUDIT.md](RELEASE_AUDIT.md)**: what is finished, what is missing and what comes next.
- **`store/`**: App Store screenshots, a draft listing and a privacy policy template.
- **`promo/`**: a 30-second trailer (vertical and horizontal) and ten images for social media, made from real footage of the game. `tools/promo/` has the scripts that made them and the App Store screenshots.

## Season Pass

- A new **season every calendar month**, each with its own theme (Neon Nights, Frostbite, Golden Boot, ...; 12 themes that repeat yearly). The season follows the device's date; there is no server.
- **Season XP** comes from every shot and save, every shootout, tournament wins, missions, and **3 daily + 3 weekly challenges** (picked automatically, new each day / week). 30 tiers of 2,500 Season XP.
- Each tier has a **free reward** and a **premium reward**: coins, XP, 2× Season XP boosts and season-exclusive items (kits, boots, gloves, match balls, titles and badge frames). Items are generated from the season's theme, so every month is different with no extra work.
- **Premium** costs £2.99 for one season (a non-renewing purchase in the RevenueCat offering `season_pass`) and can only be bought in the iPhone app.
  - It never renews: each season the player decides whether to buy it.
  - If it's bought in a season's last 3 days, it also covers the next season.
  - Rewards already reached unlock as soon as it's bought, and anything earned but not collected is collected automatically when a season ends.
  - Every reward is shown before buying: there are no random rewards.
- Season items stay yours forever: equip them in **Customise → Season Items** (boots and gloves in the Player tab). Titles and frames show on the main-menu profile card; the match ball is used in every mode.
- Code: `src/modes/Season.ts` (logic), `src/ui/season.ts` (screen), tests in `tests/season.test.ts`.

## Free kicks, missions and the tutorial

- **Free Kicks** (main menu): a 10-kick **Challenge** from spots around the pitch, or **Practice a Spot**. A wall of 3–5 defenders lines up 9.15 m from the ball, covering the near post, and jumps as you strike. A softer strike rises higher over the wall but is slower. Full power stays low. Finesse with curve bends the ball round the end of the wall. The keeper watches the flight and dives late.
- **Missions** (main menu): 20 goals across shooting, free kicks, goalkeeping and matches, tracked in every mode. Collect coins and XP when one is complete. The menu shows how many are waiting.
- **Tutorial** (offered on first launch, and in Training): seven short steps covering aiming and power, accuracy, timed finish, curl, beating the keeper, saving and free kicks.

## Controls

| Situation | Mouse / keyboard | Gamepad |
|---|---|---|
| Aim the shot | Move the mouse (or WASD / arrow keys) | Left stick |
| Charge and shoot | Hold left click or **Space**, then release (or switch to *Tap – tap* in Settings → Controls). Releasing in the green zone gives the most accurate strike | A |
| Shot type | **1** Driven · **2** Power · **3** Finesse · **4** Chip · **5** Panenka | X / Y |
| Curve | **Q** / **E** | LB / RB |
| Glance / bluff before the run-up | **Z** / **C** | LT / RT |
| In goal: move | **A** / **D** (up to 1.2 m either side of the centre) | Left stick |
| In goal: dive | **←** / **→** (hold **W** for high, **S** for low), **↑** jump, **↓** get down, numpad 1–9, or **click**: the screen stands for your goal, so a click low on the right dives low to your right | Right stick (up jumps) |
| In goal: stand tall and react | **Space** (or numpad 5): stay big and go for anything you can reach once the ball is struck | A |
| Change camera (while you aim, or wait in goal) | **V**, or the camera button at the top right | Left stick press |
| Skip a cut-scene or replay | **R**, Enter or click | Back |
| Pause | **Esc** | Start |
| Menus | Arrow keys to move, **Enter** to select (with nothing selected, Enter presses the screen's main button), **Esc** / Backspace to go back | D-pad or stick, A, B |

Timing the strike to the plant-foot contact (shown as Perfect / Good / Okay / Poor) shrinks the error ellipse.

## Modes

- **Main menu**: your player stands in the stadium beside a big **Play** card and a tile for every mode. Every figure on a tile comes from your save: your last Quick Play setup (teams and difficulty), the season's theme, time left and your tier, missions done and rewards to collect, a cup in progress, and your next career event and rank. A ticker under your player cycles through your stats. **Tap your player** to see your equipped celebration, and **drag** across him to turn the camera. Tiles give a light haptic tap on iPhone and tilt towards a mouse pointer. Reduce Motion turns the menu's animations off. The layout works in portrait and landscape, from an iPhone SE to a desktop. In portrait, Settings is an icon button so your name and rank have room, and a label that is too long for its space switches to a shorter form (for example "Penalty Warlord" in place of "Rank 7 · Penalty Warlord") rather than being cut off.
- **Quick Play**: pick both teams, the stadium, the difficulty, the kits, and who shoots first. You take your team's kicks and keep goal for theirs.
- **Tournament**: 16 clubs over four knockout rounds (Round of 16 to the Final). The other ties are simulated, and you lift the trophy if you win the final. A cup in progress is saved after every round (career cups too), so you can close the game and carry on later.
- **Career**: 12 events (shootouts, keeper duels, goalkeeper challenges and cups). You earn XP, levels, coins and reputation, and coins buy items in the shop. Your career statistics are recorded as you play.
- **Training**: eight drills: Target Practice, Goalkeeper Challenge, Power, Accuracy, Curled Shots, Panenka, Timed Shooting and Keeper Practice.
- **My Player**:
  - a player card with an overall rating, six attributes earned from your real record, and a rank;
  - the **Locker Room** creator: face presets plus 10 face-shape sliders, 13 haircuts, facial hair, skin, height and build, number, boots and gloves, team name, kits, shorts, socks and GK kit, a badge editor, run-up style and celebration.
- **Settings**: six tabs. Gameplay (match pace, replays, control hints, aim assist, shot path preview), Controls (sensitivity, hold or tap–tap power, vibration, left-handed layout, button size, full control reference), Accessibility (colour-blind friendly markers, reduce motion, camera shake, text and menu size), Graphics (Auto/Low/Medium/High/Ultra, 60 or 30 fps, FPS counter, orientation), Audio, and Data & Help (replay tutorial, what's new, backup codes, resets).
- **Stats & Records**: tap your profile in the top corner of the main menu. Career totals, a shot map of your last 80 penalties, what the keepers' file says about you, records, and your last 30 shootouts.

Progress is saved in `localStorage`.

## Quality of life (version 1.1)

- **Match pace**: *Cinematic* (every walk-up and celebration), *Standard* (walk-ups for each team's first kick and decisive kicks; shorter celebrations) or *Quick* (straight to the next kick). It can be changed mid-match from the pause menu.
- **Pause menu**: Resume, Restart (same setup, from the first kick), quick settings, the controls, and Quit with a confirmation. Quitting returns you to the screen you started from (setup, bracket or career hub). The match pauses itself when you leave the app, take a call or switch tabs, and the sound stops while you're away.
- **Notifications** stack (three at most, tap to dismiss) and never cover the HUD mid-kick: ones that arrive during play wait for the final whistle.
- **Controller and keyboard menus**: every screen can be driven with arrow keys or a gamepad, with a visible focus ring. The browser back button and iOS swipe-back never leave the game: they go back a screen, or pause during a match.
- **Graphics**: *Auto* picks a level for the device and then lowers or raises the resolution to keep the frame rate steady; *30 fps* battery saver; optional FPS counter. If the phone reclaims the GPU, the game pauses and recovers (or offers a reload).
- **Saves**: a second, slightly older copy is kept and loaded automatically if the main save is ever unreadable. In the iPhone app the save is also kept in the app's own storage, which iOS does not clear when the phone is short of space. *Data & Help → Copy backup code* gives a code you can keep in Notes and restore on any device.
- **Results**: a shot map of where your penalties went, and in Quick Play a suggestion to step the difficulty up after three straight wins (or down after three straight defeats).
- **Smaller things**: the Settings tab you used last is remembered; the Warfare Cup remembers your last team, venue and difficulty; Missions has *Collect all* and lists ready rewards first; a double tap on Kick Off can't start two matches; confirmations that lose progress (erase, reset career, restore a backup, abandon a cup) make Cancel the default, so a stray Enter or A press never wipes anything; the pause menu shows controller buttons when a gamepad is connected; drill timers stop while paused; the screen stays awake during matches where the browser allows; the home-screen web app opens from its cache after 3 seconds on a weak signal instead of waiting.

## Goalkeeping (version 1.2)

- **Every keeper is a person you can study.** Each of the 37 national keepers has an age and seven attributes: Reaction, Reflexes, Anticipation, Diving, Positioning, Composure and Experience. Young keepers are quick but jumpy; veterans read you better, keep calm and learn faster, but are a touch slower. The overall rating is the average of the seven.
- **Four keeper types**: the *Gambler* (aggressive: guesses early and dives big), the *Technician* (stays set and remembers your habits), the *Shot-stopper* (waits, then reacts at speed) and the *Wildcard* (baits you with their position). Each card says how they play and how to beat them.
- **Where you see them**: the opponent card in Quick Play, the goalkeeper's introduction on the walk-up, the player card at the bottom of the screen and the Keeper's File while you aim.
- **What the attributes do**: they drive the real keeper AI. Reaction and Reflexes set how soon and how accurately he reacts after the strike; Anticipation how often he commits early; Diving his reach and speed; Positioning whether he starts off-centre; Composure how much pressure and your glances get to him; Experience how much he learns from your past penalties.
- **Fair keepers.** No keeper ever sees where you aimed. Before the strike they can only guess from public cues (your run-up, your history, your glance); after it, they react to the ball they can see, after their reaction time.
- **You in goal** (the other team's kicks in every shootout, Career keeper duels and Keeper Practice): move along your line, then dive, jump or get down, or stand tall and react. A dive in the last instant before the strike is a *Timed dive* and is a little more explosive. Go much earlier and it is an *Early guess*; go so early that the taker sees you, and the ball goes the other way (*Too early: the taker saw you go*). Standing tall keeps you big and lets your keeper go, after a human reaction time, for anything he can still reach. AI takers notice when you stand off-centre and aim for the bigger side.

## Version 1.3: main menu, player progression and new looks

- **A new main menu.** Your own player stands in the middle of a lit stage. Tap your player to celebrate, or drag to turn them. Around them are live tiles for the season, missions, the cup, career and the other modes, each showing real numbers from your save. Every tile opens a real screen.
- **Skill points.**
  - Every level brings 4 points to spend in **My Player → Skills** on six skills: Finishing, Placement, Power, Timing, Composure and Goalkeeping.
  - Each skill changes the match itself (for example, Timing widens the Perfect window to as much as 0.08 s).
  - Higher skills cost more points (1 point below 70, 2 below 85, 3 from 85).
  - Points are earned only by playing. They are never sold.
  - Levels reached before 1.3 were turned into points.
- **Practice.** Goals, saves and Perfect timings build the skill you used. Every Training drill builds its own skill, up to 300 practice a day.
- **Traits.**
  - Nine traits unlock as you level up and climb the ranks, from *Metronome* (level 3) to *Mind Games* (rank 6).
  - You can equip two at a time.
  - Each one has a stated, real effect, for example *Ice Veins*: your aim sways 60% less under pressure.
- **Card glow-ups.**
  - Your card rating weights Finishing most. The card is Bronze below 65, Silver from 65, Gold from 75 and Elite from 85.
  - Each tier has its own finish.
  - When the rating rises, the card glows up, and My Player charts your rating over time.
- **New looks** (Stage B2 of `CHARACTER_SYSTEM_PLAN.md`):
  - five new hairstyles: Fade, Cornrows, Box braids, Dreadlocks and a Man bun;
  - hands that make fists and point, and spread in goal;
  - three collar styles and three cuff styles;
  - grass stains on keepers who dive;
  - per-player skin shine, and sweat as a match goes on.
- **Fair 2-player.** Local pass-and-play matches leave skills and traits out, so both players are equal.

## Version 1.4: new menu look, daily crate, cameras, your own squad and a stadium upgrade

- **New menu look.** The menus are dark and gold, with a tab bar along the bottom: **Home**, **Records** (your personal bests; the game has no online leaderboards, so it never pretends to), **Customise**, **Store** and **More**. On tab pages the tab bar replaces the Back button (Escape and a controller's B still go back).
- **Daily supply crate.**
  - One free crate a day from the hub: no purchase and no ad needed.
  - Every crate pays coins plus one bonus (XP, Season XP, a 30-minute double Season XP boost, or a coin jackpot). Open one 7 days in a row for a gold crate that pays all three.
  - The odds are on the crate before you open it. Rewards are never skill points.
  - Crates are **never sold**. Paid random boxes need odds disclosure and are banned in some countries, so the game keeps them free.
- **Camera angles.**
  - Taking a penalty: **Broadcast** (the TV angle from far behind the spot), **Player** (over your shoulder), **Low** (down by the ball) and **High** (from the stand).
  - In goal: **Behind** (over your head), **Eye level** (what a keeper sees) and **Behind the net**.
  - Pick defaults in **Settings → Gameplay → Cameras**, or switch mid-match with the camera button at the top right, **V**, or the left stick press. The button shows only while you aim or wait in goal, and hides the moment the ball is struck.
- **Your own squad** (**More → My team**, or **Locker Room → Squad**).
  - Playing for your own club, you can name your four teammates and your keeper, give them shirt numbers (no two alike) and looks, and set the order your five take penalties in.
  - Ratings don't change: teammates keep the club rating, which grows with your level.
  - Playing for a nation, its own squad takes the field, and only the order can be changed.
- **Stadium upgrade** (inspired by reference photos, not copied from any real ground):
  - glass-fronted hospitality boxes between the tiers, lit from inside;
  - aisle stairs through every tier, splitting the seats into blocks;
  - white canopy roofs with steel ribs and a catwalk under the floodlight ring;
  - orange seats at the Grand Arena.
- **Smaller touches.** Teammates never wear your shirt number, the chosen Locker Room tab scrolls into view, the keeper's file and tips no longer assume anyone's gender, and the practice modes tell touch players to tap pause to finish (they used to say Esc on every device).

### Start-up safety net (1.4)

- A start-up screen (logo, spinner, progress bar and the current step) is part of the page itself, so something shows before any script runs. The spinner keeps turning while the phone builds the 3D.
- If a start never reaches the menu (on phones, usually because the page ran out of memory and was closed), the next start notices and uses lighter settings, one step per failed start: **Quality: Low** first, then **Player models: Classic** as well. A message says what changed and that **Settings → Graphics** changes it back.
- After 25 seconds the screen names the step it is on and offers **Start with lighter graphics**, which restarts the game with those settings.
- Start-up errors are shown with their message (for example when a viewer has no WebGL 2), with **Try again**.
- With scripts switched off (the iPhone Files preview), or if the game's code never starts (a file cut short), the screen explains what to do instead of spinning.
- The one-file game reads its built-in player model directly instead of fetching it, which some in-app viewers block.

## Browser tests

`tests/e2e/` holds tests that play the real game in Chromium: goalkeeping with keyboard, mouse, controller and touch (portrait and landscape), the keeper cards, the main menu hub (tiles against the save, framing on iPhone and desktop, tap and drag on your player, Reduce Motion), skills, traits, drills and card glow-ups (`skills.e2e.cjs`), the detailed players and hairstyles (`character.e2e.cjs`), every penalty camera in portrait and landscape (`camera.e2e.cjs`), your own squad from the Locker Room to the penalty spot (`squad.e2e.cjs`), and a regression run over first launch, Quick Play, free kicks, keeper challenges, 2 players and portrait shooting. Playwright is not a dependency of the game, so install it once:

```bash
npm i --no-save playwright && npx playwright install chromium
npm run build && npx vite preview --port 4173     # leave running
node tests/e2e/keeper.e2e.cjs
node tests/e2e/regression.e2e.cjs
node tests/e2e/menu.e2e.cjs
node tests/e2e/skills.e2e.cjs
node tests/e2e/character.e2e.cjs
node tests/e2e/camera.e2e.cjs
node tests/e2e/squad.e2e.cjs
```

They use software WebGL by default, so they run anywhere (slowly: 1–2 frames a second on a machine without a graphics card). Set `E2E_GPU=1` to use the real GPU, `E2E_HEADED=1` to watch, `E2E_URL` for another address and `E2E_ONLY=desktop,touch` to run part of a file.

## Architecture (src/)

| Folder | What it does |
|---|---|
| `core/` | Engine (renderer, post-processing: bloom, grade/vignette/grain, SMAA; quality presets), Input (keyboard, mouse and gamepad mapped onto one action API), Store (save data) |
| `physics/`, `ball/` | Custom deterministic ball physics: gravity, quadratic drag, Magnus lift from spin, spin decay, ground bounce and rolling friction. Capsule collisions with the posts, crossbar and the keeper's limbs. A spring-damper net response. A goal counts only when the whole ball crosses the line |
| `shooting/` | Shot model: per-style speed ranges and sweet zones, an inverse launch solver (shooting method, plus a time-of-flight solver for chips and Panenkas), and an error model driven by power, timing, skill and pressure |
| `player/`, `animation/` | Procedural rigged humanoid with kit textures and a keyframe animator (crossfades, mirroring, events such as `plant` and `contact`). Clips cover run-ups, five kick styles, celebrations and goalkeeper actions |
| `goalkeeper/`, `ai/`, `data/keepers.ts` | Keeper body and dive kinematics, with colliders built from the skeleton every frame. Keeper attributes and ages (`data/keepers.ts`) and the keeper AI by personality (Aggressive, Technical, Reflex, Unpredictable), which reacts only to public cues such as run-up angle, history and ball flight, never to the chosen target. Taker AI by personality, which also punishes a keeper who stands off-centre |
| `stadium/` | Four venues built in code: bowl, tiers, roof, floodlights, LED boards, an instanced crowd animated in a shader, and a Verlet cloth net |
| `camera/` | Broadcast-style camera director (fixed, dolly, orbit and follow shots, handheld sway, impact shake) |
| `audio/` | Web Audio synthesis for the crowd bed, roars, groans, chants, whistles, kicks, the net, posts, gloves and music stings |
| `game/` | World, PenaltySession (one kick: intro, aim, run, flight, reaction, replay), Match (shootout flow), Replay recorder, App shell |
| `modes/`, `ui/` | Tournament, Career, Training and the trophy ceremony. DOM UI screens (the main menu hub is `ui/hub.ts`; `App.menuCamera` frames your player inside its stage) and the match HUD |

## Honest limitations

- **Characters are game-like, not photoreal.**
  - Every player uses one rigged 3D footballer (`src/assets/footballer.glb`). It is built by `tools/character/` from CC0 MakeHuman data, with a Mixamo-named skeleton, face shapes, eight modelled haircuts and painted kits. The game builds five more hairstyles on top (fade, cornrows, box braids, dreadlocks and a man bun).
  - The game adds softer skin lighting, fabric detail, a shaded beard and relaxed hands on top.
  - The original procedural players remain as the *Classic* option and the fallback.
  - Faces and hair close to EA Sports FC need scanned or artist-made heads. See `CHARACTER_SYSTEM_PLAN.md` for the options and costs.
- **All audio is synthesised** with Web Audio: no recorded crowd or commentary samples. It is functional and reactive, but less rich than recorded audio.
- **Physics is custom**, not a general-purpose engine. It covers everything a penalty needs, including chips, curl, posts, rebounds and the net, but it is not a full rigid-body simulation.
- **Vibration** works in the iPhone app (Taptic Engine) and on Android browsers. Safari on iPhone does not let websites vibrate, so the web version has no haptics there. Keeping the screen awake uses the browser's Wake Lock API where it exists; elsewhere the screen follows the phone's normal auto-lock (touching the screen during play resets it anyway).
- **Performance** was tested in a software-rendered (CPU) browser only. GPU performance is expected to be far better, but it has not been measured on real hardware. Version 1.2 cut the triangles drawn per frame by about 78% (0.63 million on Low, 1.45 million on Medium, 1.84 million on High) and fixed two memory leaks; the numbers are in `ROADMAP.md`. If a machine struggles, use the Low or Medium preset.
- Development/testing helper: append `?turbo=N` (1–8) to the URL to run N simulation steps per rendered frame.

## Psychological warfare and pressure

- **The keeper's file.** Every AI goalkeeper reads a shared, persistent file on you: where your last penalties went (left / centre / right, older kicks fading out) and whether your pre-kick glances tell the truth. Better keepers lean on it more when they guess early. The panel while aiming shows exactly what they know.
- **Mind games.** Before the run-up you can **glance** at a side (Z / C, or the LOOK buttons). Keepers may act on it. Glance honestly and they learn to trust your eyes; bluff and they learn to go the other way. Keepers who have spotted a habit may **point** at your favourite side before you shoot.
- **Pressure.** Each kick gets a pressure index from the situation (kick number, score-to-win, miss-and-out, sudden death, and the size of the occasion: tournament rounds and career events). It drives the meter, heartbeat audio, a pulsing vignette, a hushed crowd, a slow camera creep, and the composure error on the shot, for AI takers too.
- Logic lives in `src/ai/Scouting.ts` and `src/game/pressure.ts`, tested in `tests/mind.test.ts`.

See `ROADMAP.md` for what comes next and `ONLINE_ARCHITECTURE.md` for the server plan.
