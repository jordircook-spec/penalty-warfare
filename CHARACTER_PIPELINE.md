# Player characters: the 3D model, how the game uses it, and how to replace it

This covers the rigged footballer built from your four-view turnaround sheet: what it is, what it is not, how it
is imported and animated, and the best routes to a model that looks exactly like the sheet.

## 1. What exists now

A real 3D model file, **`src/assets/footballer.glb`** (3.9 MB), built by a script (`tools/character/`) from
public-domain (CC0) MakeHuman data. It is not a picture on a flat card: it is a skinned humanoid mesh with
separate clothing, hair and beard geometry, driven by a skeleton.

| | |
|---|---|
| Skeleton | 52 bones with **Mixamo names and hierarchy** (`mixamorig:Hips` … fingers, toes), from MakeHuman's own Mixamo rig and skin weights |
| Body | MakeHuman base mesh shaped towards the sheet: athletic footballer build, 1.79 m |
| Face | eyes (separate eyeball meshes), lashes, brows, teeth and tongue; 12 face-shape controls and 4 expressions (below) |
| Hair | hair-card meshes for 8 haircuts: swept back (`Hair`), short crop (`HairShort`), short sides with a long top (`HairTop`), curls (`HairCurly`, whose `afro` shape key grows it into an afro), long hair to the shoulders that moves with the upper back (`HairLong`), plus a painted, soft-edged scalp (`HairCap`) for the buzz cut and under every style, and bald |
| Beard | short full beard as hair cards (`Beard`) over a stubble layer (`Stubble`) |
| Clothing | each a separate mesh: long-sleeve training/keeper top (`Top`), short-sleeve match shirt (`TopShort`), shorts, compression leggings, low and high socks, boots, keeper gloves |
| Reference outfit | black long-sleeve top with grey side panels and a chest wordmark, black shorts with a grey graphic and **41**, black leggings, white socks, cream boots |
| Detail levels | a near version (about 55,000–69,000 triangles as worn, depending on haircut and beard) and a far version (about 13,000) of every large part |
| Textures | 10 images, 1.4 MB: skin, eyes, hair, beard, stubble, lashes, scalp, shirt, shorts, boots |
| Also | `tools/character/output/footballer.fbx` (5.6 MB): the reference outfit only, textures embedded, for Mixamo or any 3D package |

**What it is not.** It is not a photographic likeness of the person on the sheet, and it is not hand-sculpted.
The face is MakeHuman's face, shaped towards the sheet: strong jaw, straight nose, defined cheekbones, dark
eyes. Hair and beard are cards, not individual strands, and look best from a few metres away. Section 4 lists
the routes to a true likeness.

**Branding.** The sheet's top says CATAPULT, which is a real company's trademark. The boots carry a swoosh, which is
Nike's. Neither is copied. The top carries an original wordmark, **WARFARE**, with a chevron mark, and the boots are
plain. If CATAPULT is yours or licensed to you, the wordmark is one line in `tools/character/kit.py`.

**Likeness.** I have not tried to identify the person on the sheet. If it shows a real person, get their written
permission before you release a character that is meant to look like them (App Store guideline 5.2 covers
other people's rights).

## 2. How the game uses it

```
main.ts ── CharacterAsset.load(footballer.glb)       once at start-up (about 0.2 s on a desktop), 20 s timeout
              │  prepare(): shared geometry and textures, rest pose matched to the game's rig
              ▼
Humanoid ── CharacterAsset.instance()                one per player: own materials and bones, shared geometry
              │  the game's 17 animation joints each drive one Mixamo bone; the other 35
              │  (spine middle, collar bones, fingers, toes) follow their parents
              ▼
Animator ── the game's own clips, unchanged          run-ups, walks, runs, every kick style, dives, saves,
                                                      celebrations and reactions
```

- **Every animation in the game plays on the new model.** The game drives the model's skeleton with its
  existing animation system. That covers standing, walking, running, turning, every kick style, the keeper's
  set, shuffle, dives and saves, and all celebrations and reactions. These were checked in real matches, in a pose
  gallery and in the browser tests.
- **Hairstyles the game builds itself (Stage B2).** Five styles are made at load from the model's own scalp cap, so
  they need nothing new in the model file. At load, `prepareHead` (src/player/hairStyles.ts) reads the cap at rest in
  the head bone's space. It gives every vertex of the cap and the haircuts a `pwHead` attribute (row, along, elevation,
  front, with the brows marked) for the shaders, and grows dreadlocks, box braids and the bun's knot as shared meshes
  on the head bone. A replacement model needs a `HairCap` mesh and a `mixamorigHead` bone for these. Without them the
  styles fall back to the plain cap.
- **Every player is a little different.** Your player starts as the sheet's footballer (face "Original").
  Everyone else gets a stable mix, generated from their appearance:
  - face shapes (jaw, chin, cheeks, nose, lips, brow, eyes, ears), up to 85% each;
  - head size within ±2.5%;
  - leggings or high socks;
  - stubble;
  - skin tone, hair style and colour, beard, boots, height and build from their existing look.

  The same player always looks the same.
- **Locker Room** (My Player → Edit player).
  - Hair: 8 haircuts (Swept back, Short crop, Short sides long top, Curls, Afro, Long, Buzz cut, Bald).
  - Face: Original or Faces 2–5, plus 10 face-shape sliders and Randomise.
  - Facial hair: clean shaven, stubble or short beard.
  - Height and build sliders, and high socks or leggings.
  - Skin, hair colour and boots work as before.
  - A free boot, **Sandstorm** (cream), is the default for new profiles, to match the sheet.
- **Team kits** are painted onto the shirt, sleeves, shorts and socks as before. Outfield players wear the
  short-sleeve match shirt; goalkeepers wear the long-sleeve top and gloves.
- **Training kit.** In Training and the Tutorial, your player wears the sheet's own outfit: the black training
  top, shorts, leggings and socks. Matches always use team kits.
- **Faces move.** Players blink every few seconds. Their faces follow the action:
  - celebrations: smiles and shouts;
  - despair: frowns;
  - dives and kicks: effort and concentration.

  The beard, stubble and brows move with the face.
- **Near and far detail.** Players switch between versions by how much of the screen they fill, so close-ups
  and zoomed replays get full detail. On the Low preset the switch happens nearer the camera.
- **Surface detail** (Stage B1; the model file has colour textures only):
  - skin: light wraps softly past the shadow line and comes out reddened, as it does through real skin; a faint
    pore pattern, a soft sheen in the player's own skin tone, and a slight gloss;
  - a full beard shades the skin between its hairs, so it reads as dense instead of speckled;
  - hair: a soft sheen in the player's hair colour;
  - kit: a woven texture and a fabric sheen on shirts, shorts, socks and leggings; glossy boots; wet-looking eyes;
  - hands: relaxed, curled fingers and a resting thumb in every animation (the model's rest pose has them flat).

  The Low preset, and Auto when it steps down to Low, draws players without the sheen, gloss and woven or pore
  detail, which cost the most per pixel. The beard shade and soft skin lighting stay, because they cost very little.
- **Fallback.** *Settings › Graphics › Player models* switches between **Detailed** and **Classic** (the
  original lightweight players), with a restart button. If the model cannot load for any reason (an old
  device, a broken download, a timeout), the game starts with Classic players and Settings says why.
- **Performance** was measured in a software-rendered browser, so these are relative numbers, not frame rates.
  Calls are draw calls per frame; triangles are per frame.

  | Preset | Detailed: calls | Detailed: triangles | Classic: calls | Classic: triangles |
  |---|---|---|---|---|
  | High | 386 | 1.99 M | 515 | 1.83 M |
  | Low | 141 | 642 k | 220 | 782 k |

  Detailed players use fewer draw calls than Classic players. I could not measure an iPhone here: check the frame
  rate on a real phone with the FPS overlay (Settings › Graphics) before release.

Code: `src/player/CharacterAsset.ts` (loading, variation, levels of detail, surface detail, hand pose),
`src/player/Humanoid.ts` (look, kits, training kit, blinking, expressions), `src/player/retarget.ts` (Mixamo clips).
Tests:
- `tests/character.test.ts`: the model file's contract, player variation, the surface-detail shader changes and the hand pose;
- `tests/retarget.test.ts`: Mixamo retargeting;
- `tests/e2e/character.e2e.cjs`: in a real browser, the skin following the rig, levels of detail, surface detail and the Low preset, the Locker Room, the training kit, Classic mode and the fallback.

## 3. Mixamo animations

The skeleton has Mixamo's bone names and hierarchy, so Mixamo's tools recognise it. However, a Mixamo clip
**cannot be played on it unchanged**. Mixamo stores each bone's rotation in Mixamo's own bone axes, from a
T-pose. This model keeps MakeHuman's axes and stands in an A-pose, so playing a clip unchanged twists the body
out of shape. I tested that.

`retargetClip()` in `src/player/retarget.ts` converts a clip:
1. It plays the clip on its own skeleton.
2. It copies every bone's movement onto the footballer in world space, after matching the two rest poses.

It was tested with two of three.js's Mixamo samples: an FBX straight from Mixamo (Samba Dancing, 18 s, retargeted
in about 80 ms) and the glTF clips run, walk, idle and agree. The footballer matched the source pose for pose.

**Try any Mixamo animation:**
1. Run `npm run dev` and open `http://localhost:5173/tools/character/mixamo-preview.html`.
2. Choose a Mixamo FBX (either "With Skin" or "Without Skin").
3. The file's own character and the footballer play the clip side by side.
4. *Save clip* writes the converted clip as three.js JSON.

**Not done yet:** gameplay does not play Mixamo clips. The game's animation system uses its own clip format (joint
rotations, `src/animation/clips.ts`). Using a Mixamo celebration in matches needs a small converter from a
retargeted clip to that format. The maths is the same as `retargetClip()`.

**Rigging something else in Mixamo.** Upload `tools/character/output/footballer.fbx` (or a new model) to
mixamo.com. Mixamo re-rigs it with its own skeleton and returns it with any animation from its library.
Mixamo is free with an Adobe account; check Adobe's terms for using its animations in a paid app.

## 4. Getting a model that looks exactly like the sheet

The sheet is a good brief for every route below. Whatever comes back, import it the same way (section 5).

| Route | What you get | Typical cost | Notes |
|---|---|---|---|
| **AI image-to-3D**: Meshy, Tripo, Hyper3D Rodin | A textured mesh from the four views, often with an automatic humanoid rig | Free tiers with a few credits; paid plans from about $16–$30 a month | Fast (minutes). The face is usually soft and the hands and hair are weak. Clothing is fused to the body, so kits can't be swapped. Good for a first look; needs clean-up for close-ups |
| **Character Creator 5 + Headshot 3** (Reallusion) | A head built from a photo of the face on a fully rigged, game-ready body. Clothing, hair and LODs come from the CC library. Exports FBX with a Mixamo-compatible skeleton | About $300–$500 one-off for the CC5 and Headshot bundle (often discounted); subscriptions exist | The best likeness per pound if you have a clear front photo of the face. Windows only. Check the export licence for games |
| **A freelance 3D character artist** (ArtStation, Upwork, Fiverr) | A hand-made, game-ready model built to section 5's spec: likeness, clean topology, real hair cards, LODs, Mixamo rig | About £300–£1,500 for a game-ready footballer, more for a scan-quality hero face | Best result, 1–4 weeks. Send them this file, the sheet and front and side photos of the face |
| **Photo scan** (Polycam or RealityScan on an iPhone) + Mixamo or AccuRIG | A scan of the real person in kit, rigged automatically | Free to a few pounds; Mixamo and AccuRIG are free | Needs the person in front of you, still, in good light. Scans need clean-up (the hair especially) |

Prices change often and come from the providers' pages and reviews in December 2026. Check the provider's own page
before paying. None of these are set up or paid for. Choosing one is your decision.

**My recommendation:** try an AI route first for a quick, free look. For the release version, either use
Character Creator with Headshot (you supply a good face photo) or brief an artist with section 5. Both slot
straight into the game.

## 5. Asset spec: what the game needs from a replacement model

Give this list to an artist or check an AI result against it. `npm test` checks a new file against the
contract automatically (`tests/character.test.ts`).

**Required**
- glTF binary (`.glb`), metres, **Y up, facing +Z**, feet on the ground, about 1.8 m tall.
- A skeleton with **Mixamo bone names** (`mixamorig:Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`,
  `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, `LeftHandMiddle1`, `LeftUpLeg`, `LeftLeg`, `LeftFoot`,
  `LeftToeBase`, and the same on the right). Any rest pose works: the game measures it. One skin for all meshes.
- Each part is a mesh object that is a **direct child of the armature, beside the `Hips` bone** (Blender's
  glTF export does this).
- Materials named `Skin`, `Hair`, `Shirt`, `Sleeve`, `Shorts`, `Socks`, `Boot` (the game recolours these).
  The kit materials need the game's kit texture layout, as in the current model's `Shirt` texture:
  - across (u): 0 is the front centre, 0.25 the player's left side, 0.5 the back centre (where the number goes)
    and 0.75 the right side, wrapping round to the front;
  - down: the top of the image is the neck (the waistband on the shorts) and the bottom is the hem.
  The shorts use the same layout. On the boots, u runs from heel to toe and v from the floor upwards.

**Optional, used when present**
- Parts named `Body`, `Eyes`, `Brows`, `Eyelashes`, `Hair`, `HairShort`, `HairTop`, `HairCurly` (with an `afro` shape
  key), `HairLong`, `HairCap`, `Beard`, `Stubble`, `Top`,
  `TopShort`, `Shorts`, `Leggings`, `SocksLow`, `SocksHigh`, `Boots`, `Gloves`. Missing variants are simply not
  offered.
- Materials `HairCap`, `Beard`, `Stubble`, `Glove`, and `SkinLegs` (the skin under the leggings, hidden while they
  are worn).
- Far versions named `<part>_LOD1`, at about a quarter of the triangles.
- Morph targets on the face (and copied onto the beard, stubble, brows and hair):
  - face shapes: `jawWide`, `jawNarrow`, `chinLong`, `cheeksFull`, `cheekbones`, `noseBig`, `noseWide`, `noseHook`, `lipsFull`, `browHeavy`, `eyesBig`, `earsOut`;
  - expressions: `blink`, `smile`, `mouthOpen`, `browsDown`.

**Budgets:** about 60,000 triangles near and 15,000 far for the whole character. Textures 1024–2048 px, WebP or
JPEG. Under about 4 MB after compression.

**Import steps**
1. Compress: `npx @gltf-transform/cli meshopt in.glb src/assets/footballer.glb --quantization-volume scene`
   (glTF-Transform is free and open source; it is not shipped with the game).
2. Run `npm test`. The character checks list anything missing from the contract.
3. Run `npm run dev` and look at the Locker Room, a match and Training. Then run the browser tests
   (`node tests/e2e/character.e2e.cjs` against `npm run build && npx vite preview --port 4173`).
4. Rebuild the app (`npm run build`, `npm run build:single`, `npx cap sync ios`).

## 6. Rebuilding the current model

See `tools/character/README.md`. In short, it takes about 3–4 minutes on a cloud CPU and needs no GPU.
The build is deterministic: the same inputs give a byte-identical file.

## 7. Credits and licences

- MakeHuman base mesh, targets, Mixamo rig, skin weights and eye model: CC0 (public domain), from the
  makehumancommunity `mpfb2` and `makehuman` repositories. No attribution is required; credit is given here anyway.
- Everything else in the model (clothing, boots, hair, beard, textures, wordmark and crest graphics) is generated
  by the scripts in `tools/character/` for this game.
- Runtime: three.js (MIT), including its glTF loader and meshoptimizer decoder (MIT).
