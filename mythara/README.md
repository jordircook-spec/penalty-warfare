# Mythara: The Forgotten Kingdoms

**An idle fantasy RPG that keeps going when you put it down.** Train skills, forge gear, fight bosses and hunt rare drops across a world that broke four hundred years ago.

<p align="center">
  <a href="https://jordircook-spec.github.io/mythara/"><img src="docs/readme/play-now.png" width="300" alt="Play now"></a>
</p>
<p align="center"><b>Coming to iOS, Android and Steam. Play it free in your browser now.</b><br>The browser version runs on iPhone, Android and computers. For an app icon on an iPhone today, open it in Safari and tap Share → Add to Home Screen; on Android, open it in Chrome and tap ⋮ → Add to Home screen. Once opened, it also works with no signal.</p>

### Watch the trailer

<p>
  <a href="https://jordircook-spec.github.io/mythara/trailer/?pc"><img src="docs/readme/trailer-pc.jpg" width="66%" alt="Play the PC trailer"></a>
  <a href="https://jordircook-spec.github.io/mythara/trailer/?phone"><img src="docs/readme/trailer-phone.jpg" width="21%" alt="Play the iPhone and Android trailer"></a>
</p>

The video files: [PC](promo/mythara-trailer-pc.mp4) and [iPhone and Android](promo/mythara-trailer-phone.mp4).

<p>
  <img src="docs/readme/1-skills.jpg" width="24%" alt="Mining, with every vein showing its own mastery">
  <img src="docs/readme/2-combat.jpg" width="24%" alt="Fighting a boss">
  <img src="docs/readme/3-world.jpg" width="24%" alt="The map of Mythara">
  <img src="docs/readme/7-sky.jpg" width="24%" alt="A constellation being put back, star by star">
</p>
<p>
  <img src="docs/readme/8-plan.jpg" width="24%" alt="A plan: every step to a Celestial Longsword, worked out">
  <img src="docs/readme/4-bank.jpg" width="24%" alt="A full bank">
  <img src="docs/readme/5-quest.jpg" width="24%" alt="A quest from Elder Maren">
  <img src="docs/readme/6-away.jpg" width="24%" alt="What your hero did while you were away">
</p>

## The game

- **Pick something and let it run.** Every activity repeats by itself, up to 12 hours with the game closed and 32 with everything unlocked. Being away earns exactly what watching would.
- **25 skills to 99, then on to 200.** Gathering, making and fighting feed each other: ore becomes bars, bars become blades, blades open the next valley. Reach 99 and the skill's cape is yours. Every level past it is a permanent bonus.
- **25 weapons at level 200.** One for each skill, with its own look, power and special attack. An axe that grew. A scythe with the moon for a blade.

  <img src="docs/readme/legends.jpg" width="100%" alt="The 25 weapons, one for each skill at level 200">

- **Mastery beyond the skill.** All 444 activities have their own mastery to 99, and each skill has a pool of it to spend or to keep for its bonuses.
- **Rare drops, logged.** 599 things to find: 548 in the item log, 26 capes and the 25 weapons above. There is also a boss log, relic sets, a bestiary and 26 pets. The odds are always shown.
- **Real fights.** 73 creatures and 15 bosses with moves to learn, melee, ranged and magic, 38 spells, 15 prayers, and food you cooked yourself.
- **A world to open.** 15 regions, 45 hidden places, 35 quests, 9 dungeons and an endless stair.
- **Mend the sky.** Stars fall while your hero works. Put them back, one at a time, and finish twelve constellations. Each one is a lasting bonus.
- **Eight before you.** Eight letters are hidden in the world, from the eight who tried this first. The handwriting is familiar.
- **Want it? Plan it.** Choose anything you can make and the game works out every step, from the ore in the ground, then does them all.
- **Luck that remembers.** The longer a rare drop is overdue, the likelier it gets.
- **A home.** Ten rooms to build, each making something else a little better, and a talent tree in three paths.
- **Nothing to buy.** No adverts, no purchases, no streaks to lose. Daily tasks and the season track are free, and missing a day costs nothing.

All names, places, creatures and pictures are original.

**Not open source.** You are welcome to look around, but the game, its code and its art may not be copied, re-uploaded or sold. See [LICENSE](LICENSE).

---

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # type-checks, then builds into dist/
npm run preview        # serves the build
npm test               # the rules: experience, offline time, fights, quests, saves
npm run test:buttons   # presses every button on every page in a real browser
npm run test:devices   # one account played from two devices, checking nothing is overwritten
npm run test:offline   # opens the game, takes the connection away, and opens it again
npm run validate       # checks every table for broken references and missing pictures
npm run balance        # plays fights with the real engine and prints the results
```

Needs Node 22 or newer. The browser tests need Playwright and its Chromium.

## Put it online

`dist/` is a plain folder of files: any static host works, in any sub-folder. For GitHub Pages, run `npm run build && tools/publish-pages.sh && git push origin gh-pages`, then in **Settings → Pages** choose *Deploy from a branch*, `gh-pages`, `/ (root)`.

## More

[Where things stand](DEVELOPMENT_STATUS.md) · [How it is built](docs/ARCHITECTURE.md) · [Balance](docs/BALANCE.md) with [every fight measured](docs/BALANCE.csv)
