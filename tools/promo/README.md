# Promo tools

These are the scripts that made the version 1.3 trailer and social images (`promo/`) and the App Store screenshots (`store/screenshots/iphone-6.9/`).

They film the real game in Playwright's Chromium one frame at a time, then add captions, the logo and an original score. They change nothing in the game. The only exception is the Season Pass still for the App Store: inside the capture browser, it switches the game's monetisation object to its iPhone-app state with a £2.99 price, so the card is drawn as the app draws it. No purchase is made.

## What you need

- Node and the project's dependencies (`npm install`). Fonts are read from `node_modules`.
- Playwright with Chromium.
- ffmpeg, for the trailer.
- The game's dev server running on port 5173: `npx vite --port 5173 --strictPort`. Filming and the trailer's sound both use it.

In the commands below, `<cap>` is a folder for the captures (about 6 GB) and `<work>` is a scratch folder. Keep both outside the project.

## 1. Film the game

```bash
node tools/promo/shots.cjs portrait  <cap>/portrait  pen,fk,creator,glow,hub,season,nations
node tools/promo/shots.cjs landscape <cap>/landscape pen,fk,creator,glow,hub,season,nations
node tools/promo/shots.cjs store     <cap>/store     pen,fk,creator,glow,hub,season,nations stills
```

- The first two film video clips: PNG frames plus `meta.json`, with the sounds the game played and marked moments.
- The third takes single 1290 × 2328 stills for the App Store screenshots.
- `pen` plays matches until the keeper makes a save, up to six tries. It also films both slow-motion replays.
- Filming is slow, because every frame is rendered on its own.

## 2. The trailer (for each orientation)

```bash
PEN_RC=60 SAVE_RC=66 node tools/promo/comp/edl.cjs portrait <cap>/portrait <work>/edl_portrait.json
node tools/promo/comp/compose.cjs <work>/edl_portrait.json <work>/portrait/frames
node tools/promo/comp/audio.cjs   <work>/edl_portrait.json <work>/portrait/audio.wav
bash tools/promo/comp/master.sh   <work>/portrait/audio.wav <work>/portrait/audio_master.wav
cd <work>/portrait && ffmpeg -framerate 30 -i frames/%05d.jpg -i audio_master.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" -c:v libx264 -preset slow -crf 18 \
  -maxrate 10M -bufsize 20M -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -color_range tv -movflags +faststart -c:a aac -b:a 256k -shortest trailer.mp4
```

For landscape, swap `portrait` for `landscape` and use `PEN_RC=60 SAVE_RC=65`.

- `PEN_RC` and `SAVE_RC` are the replay frames that the edit cuts in on. They were picked by eye for the version 1.3 captures, so check them against new ones.
- `edl.cjs` lines the goal, the save and the free-kick goal up with the music's bar lines, and places every sound the capture logged.
- `master.sh` brings the mix to about −14 LUFS, with peaks under −1 dBFS.

## 3. App Store screenshots and social images

```bash
node tools/promo/comp/store.cjs  <cap>/store <work>/store     # 8 × 1290 × 2796
node tools/promo/comp/social.cjs <cap> <work>/social          # 8 images from the video captures
```

- The captions and sublines are in `SHOTS` in `store.cjs` and in `JOBS` in `social.cjs`. Keep every claim true to the game.
- `social.cjs` takes crop settings as environment variables: `SQ_FK_X`, `SQ_SAVE_TOP`, `CARD_CROP` and `HAIR_CROP`. Set `ONLY=name,name` to render only some images.
- New captures put things in slightly different places, so look at every image before you use it.

## When the app is live

Every piece ends on "COMING SOON TO IPHONE". Set the new line in `PROMO_CTA` when you run `compose.cjs` and `social.cjs`:

```bash
PROMO_CTA="OUT NOW ON IPHONE" node tools/promo/comp/social.cjs <cap> <work>/social
```

For the trailer, run `compose.cjs` the same way, then encode it again (the sound doesn't change).
