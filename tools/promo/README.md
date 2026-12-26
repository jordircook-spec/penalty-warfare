# Promo tools

These are the scripts that made the version 1.4 trailer and social images (`promo/`) and the App Store screenshots (`store/screenshots/iphone-6.9/`).

They film the real game in Playwright's Chromium one frame at a time, then add captions, the logo and an original score. They change nothing in the game. The only exception is the Season Pass still for the App Store: inside the capture browser, it switches the game's monetisation object to its iPhone-app state with a £2.99 price, so the card is drawn as the app draws it. No purchase is made.

## What you need

- Node and the project's dependencies (`npm install`). Fonts are read from `node_modules`.
- Playwright with Chromium.
- ffmpeg, for the trailer.
- The game's dev server running on port 5173: `npx vite --port 5173 --strictPort`. Filming and the trailer's sound both use it.

In the commands below, `<cap>` is a folder for the captures (about 6 GB) and `<work>` is a scratch folder. Keep both outside the project.

## 1. Film the game

```bash
PEN_SEED=114 SAVE_SEED=300 node tools/promo/shots.cjs portrait  <cap>/portrait  pen,save,fk,creator,crate,cams,squad,season,hub
PEN_SEED=114 SAVE_SEED=300 node tools/promo/shots.cjs landscape <cap>/landscape pen,save,fk,creator,glow,crate,cams,squad,season,hub
PEN_SEED=114 SAVE_SEED=300 node tools/promo/shots.cjs store     <cap>/store     pen,save,fk,creator,glow,crate,cams,squad,season,hub stills
```

- The first two film video clips: PNG frames plus `meta.json`, with the sounds the game played and marked moments.
- The third takes single 1290 × 2328 stills for the App Store screenshots.
- `pen` films your penalty from the Player camera (over your shoulder) and its slow-motion replay. If the keeper saves it, the match is played again on the next seed.
- `save` films a diving save in goal and its replay. It plays on through whole matches until a shot out wide at mid height is kept out by a full-stretch dive, the dive a swipe gives on iPhone. It films only the last 1.4 seconds of each run-up, because the edit uses about one second.
- `PEN_SEED` and `SAVE_SEED` set the first match's seed for each. With the version 1.4 game, penalty seed 114 scores at the first try, and save seed 300 gets a save in its first match. Runs on the same seed are not always identical (loading times can shift the game's random numbers), and a change to the game can change what a seed does, so check the log (`pen kick goal`, `save attempt saved (filmed)`).
- The dev server must stay up for the whole run. If it restarts, the game page reloads and the scene being filmed fails. Film that scene again on its own.
- `crate` opens the day-7 gold supply crate, `cams` switches through the four shooting cameras with the in-match camera button, and `squad` opens a teammate in the Squad tab and gives them three random looks. `glow` is only needed in landscape (for the square social image) and in the stills.
- The `hub` capture measures where the 2 Players tile is, and the trailer's highlight box uses that.
- Filming is slow, because every frame is rendered on its own.

## 2. The trailer (for each orientation)

```bash
PEN_RC=62 SAVE_RC=70 node tools/promo/comp/edl.cjs portrait <cap>/portrait <work>/edl_portrait.json
node tools/promo/comp/compose.cjs <work>/edl_portrait.json <work>/portrait/frames
node tools/promo/comp/audio.cjs   <work>/edl_portrait.json <work>/portrait/audio.wav
bash tools/promo/comp/master.sh   <work>/portrait/audio.wav <work>/portrait/audio_master.wav
cd <work>/portrait && ffmpeg -framerate 30 -i frames/%05d.jpg -i audio_master.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 18 \
  -maxrate 10M -bufsize 20M -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -color_range tv -movflags +faststart -c:a aac -b:a 256k -shortest trailer.mp4
```

For landscape, swap `portrait` for `landscape`, with that orientation's `PEN_RC` and `SAVE_RC` (the version 1.4 landscape captures used `PEN_RC=62 SAVE_RC=80`).

- `PEN_RC` and `SAVE_RC` are the replay frames where the ball hits the net and where the glove meets the ball. The edit cuts on them. Pick them by eye from each new capture (`pen_replay/` and `save_replay/`).
- `edl.cjs` lines the goal, the save and the free-kick goal up with the music's bar lines, and places every sound the capture logged.
- `master.sh` brings the mix to about −14 LUFS, with peaks under −1 dBFS.

## 3. App Store screenshots and social images

```bash
node tools/promo/comp/store.cjs  <cap>/store <work>/store     # 10 × 1290 × 2796
SAVE_D=24 node tools/promo/comp/social.cjs <cap> <work>/social   # 10 images from the video captures
```

- The captions and sublines are in `SHOTS` in `store.cjs` and in `JOBS` in `social.cjs`. Keep every claim true to the game.
- `social.cjs` takes crop settings as environment variables: `SQ_FK_X`, `SQ_SAVE_TOP`, `CARD_CROP` and `HAIR_CROP`. `SAVE_D` picks the save frame: frames after the save replay's mark, where the glove meets the ball (`SAVE_RC` − 46). Set `ONLY=name,name` to render only some images.
- New captures put things in slightly different places, so look at every image before you use it.

## When the app is live

Every piece ends on "COMING SOON TO IPHONE". Set the new line in `PROMO_CTA` when you run `compose.cjs` and `social.cjs`:

```bash
PROMO_CTA="OUT NOW ON IPHONE" node tools/promo/comp/social.cjs <cap> <work>/social
```

For the trailer, run `compose.cjs` the same way, then encode it again (the sound doesn't change).
