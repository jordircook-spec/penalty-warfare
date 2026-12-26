# Player creator and character system: technical plan

*21 December 2026. Answers the "Realistic player creator and character system" brief:*

- what the engine and characters are today;
- what has been built;
- how far this is from EA Sports FC quality and what closes the gap;
- what must come from outside versus what I can build here;
- the budgets for iPhone and PC.

The details of the model file and how to swap it are in [CHARACTER_PIPELINE.md](CHARACTER_PIPELINE.md).

## 1. What the game runs on (inspected, not assumed)

| Layer | What it is |
|---|---|
| Engine | **three.js r170 on WebGL2**, TypeScript, built with Vite. It is not Unity or Unreal. The iPhone app is the same game inside Apple's WebKit view, through Capacitor 9 |
| Rendering | Physically based materials, ACES filmic tone mapping, environment lighting and PCF soft shadows. Then a multisampled HDR scene pass, bloom, a colour grade and output. Presets run from Low to Ultra, with dynamic resolution. On Retina phones the floor is now 1.5 pixels per point, which fixes the pixelation in 1.2 |
| Character model | One file, `src/assets/footballer.glb` (3.9 MB). A **skinned humanoid with a 52-bone, Mixamo-named skeleton**, built by scripts in `tools/character/` from CC0 MakeHuman data. Clothing, hair, beard, eyes, brows and lashes are separate meshes. Every large part has a far version (LOD1) |
| Faces | 12 face-shape morphs (jaw, chin, cheeks, cheekbones, nose ×3, lips, brow, eyes, ears) and 4 expressions (blink, smile, mouth open, brows down), copied onto the beard, stubble, brows and hair so they move together |
| Players in a match | Geometry and textures are shared, and every player has their own materials and bones. Kits are painted onto the shirt, shorts and socks textures at run time from team colours, numbers and names |
| Animation | The game's own clips (run-ups, every kick, dives, saves, celebrations) drive the skeleton. Mixamo clips can be converted with `retargetClip()`, but gameplay doesn't use them yet |
| Fallback | *Classic* lightweight players if the model can't load or the player chooses them |

## 2. What is built now: the creator, the profile and the variety

**My Player** (main menu) → **player card** → **Edit player** opens the **Locker Room**:

| Customisation asked for | Status | What there is |
|---|---|---|
| Face | ✅ | Five base faces, **10 sliders** (jaw, chin, cheeks, nose size, nose width, nose bridge, lips, brow, eyes and ears), 🎲 Randomise face, and Back to preset |
| Hair | ✅ | **8 haircuts:** swept back, short crop, short sides with a long top, curls, afro, long, buzz cut and bald. Plus 8 colours. Long hair moves with the upper back. The afro is the curls grown by a shape key, so both share one mesh |
| Facial hair | ✅ | Clean shaven, stubble or short beard. It follows the face sliders and expressions |
| Skin | ✅ | 7 tones |
| Body build and height | ✅ | Height and build sliders. The player on screen resizes as you drag |
| Kits, shorts, socks | ✅ | Your team's shirt design, primary and secondary colours, shorts and socks colours, goalkeeper kit colours, high socks or leggings, and season-pass kits |
| Boots, gloves, number | ✅ | Boot colours (shop and season items), keeper gloves, shirt number and team name |
| Badge, run-up, celebration | ✅ | Badge editor, run-up styles and celebrations |
| **Profile with stats and rank** | ✅ | A **player card** with an overall rating (OVR) and six attributes, all earned from your real record: Finishing, Placement, Power, Timing, Composure and Goalkeeping. A new player starts around 50. Ratings change slowly, so a few lucky kicks don't jump them. The card has a bronze, silver, gold or elite frame, a **rank** (Unknown → Prospect → Specialist → Rising Star → Star → Legend → Penalty Warlord) with progress to the next, level and XP, and six headline stats |
| **Every character looks different** | ✅ | Every other player gets a stable mix of face shapes (up to 85% each), head size (±2.5%), legwear, stubble and haircut, plus skin, hair colour, beard, boots, height and build from their team data. The same player always looks the same, and no two are alike |

These were checked by:

- `tests/character.test.ts`: the model's parts and shape keys, every haircut at both distances, 7 distinct hair outlines, and variation;
- `tests/profile.test.ts`: ratings and ranks;
- the browser test, which drives the whole creator and checks that every choice is saved;
- portrait and landscape screenshots in an emulated iPhone.

## 3. How far this is from EA Sports FC, honestly

EA's players come from photogrammetry scans, hand-finished by large art teams, with motion capture for thousands of animations, on console-class GPUs. A phone game made by one person won't match that frame for frame. These are the gaps that matter most, and what closes each one:

| Area | EA Sports FC | Penalty Warfare now | What closes the gap | Buildable here? |
|---|---|---|---|---|
| **Faces** | Scanned real heads, 4K+ textures, detailed facial rigs | One generated face shaped by 12 morphs, one 2K skin texture and a fine tiled pore pattern (Stage B1) | Sculpted or scanned **fictional** heads on the same mesh layout, so the sliders, beard and kits keep working, with baked normal and roughness maps | ❌ The heads need an artist, Character Creator + Headshot, or scans. Importing them is ready (CHARACTER_PIPELINE.md §5) |
| **Skin shading** | Subsurface scattering, pore detail | **Stage B1:** soft skin lighting (light wraps past the shadow line and comes out reddened, a cheap stand-in for subsurface scattering), a faint pore pattern, a soft sheen and a slight gloss. Off on the Low preset | Still to do: roughness variation (an oilier forehead and nose). Real pores and wrinkles come with Stage D heads | ✅ Done, except roughness variation |
| **Hair** | Strand-based grooms | Generated hair cards with soft edges (alpha-to-coverage) and a soft sheen (Stage B1). A full beard now shades the skin between its hairs, so it reads as dense instead of speckled | More styles (braids, cornrows, dreadlocks, fades, man bun) and better cards. *Anisotropic highlights were tried and dropped:* on the tiny curl cards they lit single pixels up as white sparks | ✅ New styles. 🟡 EA-level grooms need an artist |
| **Hands** | Detailed, expressive | MakeHuman hands. **Stage B1:** relaxed, curled fingers and a resting thumb in every animation (they were flat and stiff) | Gesture poses for celebrations and saves (fist, point, open palm) | ✅ Yes |
| **Clothing** | Cloth simulation, fabric detail, sweat and dirt | Skinned garments with painted kits. **Stage B1:** a woven texture and a fabric sheen on shirts, shorts, socks and leggings; glossy boots; wet-looking eyes | Collar and cuff variants, grass stains after dives, and sweat darkening | ✅ Yes. Real cloth simulation is too costly for phones |
| **Animation** | Motion capture, huge library | Hand-made clips | Mocap clips retargeted with the existing tool, plus a converter into the game's clip format | ✅ The converter. 🟡 Clips need Mixamo (your Adobe account) or a paid mocap source |
| **Texture memory** | – | JPEG/WebP, decoded to full size on the GPU | **KTX2/ASTC GPU-compressed textures**, using about 4–8× less memory and loading faster on iPhone | ✅ Yes |

## 4. What must come from outside, and why

| Asset | Why it can't be made here | Options |
|---|---|---|
| Realistic **face sculpts or scans** (a set of fictional heads) | Photoreal faces need sculpting skill or a 3D scan. Generated faces stay "game-like" | A freelance character artist, Reallusion Character Creator + Headshot, a phone photo scan of **consenting** people, or AI image-to-3D for drafts. Costs are in CHARACTER_PIPELINE.md §4 |
| **Skin micro-detail** (pores, wrinkles) at photo quality | Comes from sculpts or scanned skin data, and scanned libraries are licensed | Baked from the artist's sculpt, or a licensed skin-detail pack |
| **Premium hair grooms** | Hand-placed hair cards from grooming tools | An artist, or a licensed hair library |
| **Motion capture** | Needs a capture setup or a library | Mixamo (free with your Adobe account; check its licence for a paid app), Rokoko or Move.ai (paid), or marketplace packs |

Rules for every outside asset: no real players' likenesses, no club or brand marks, a written release from anyone scanned, and a licence that allows use in a paid app. I won't sign up for or buy anything without your go-ahead and the costs first.

## 5. Budgets: iPhone and PC

Targets that keep the game smooth. Today's model sits inside them.

| | iPhone (Low–High) | PC / Ultra |
|---|---|---|
| Triangles per player, near | ≤ 70,000. **Now:** 55,000–69,000 depending on haircut and beard; keepers with gloves add about 9,000 | ≤ 150,000 (an optional HD model) |
| Triangles per player, far (LOD1) | ≤ 15,000. **Now:** about 13,000 | same |
| Skeleton | 52 bones; 17 driven by the game, the rest follow | same |
| Textures per player | 1K–2K, GPU-compressed (KTX2/ASTC) once Stage B2 is done | 2K–4K "HD pack", loaded only on desktop |
| Model download | ≤ 4 MB. **Now:** 3.9 MB with meshopt compression | an HD pack can be separate |
| Characters near the camera | 2 (taker and keeper) | same, with a closer level-of-detail switch |

**The PC path:**

- The game already runs in desktop browsers on the Ultra preset: pixel ratio up to 3, 4K shadows, and full detail at more distances.
- An **HD pack** would be a second, larger model file with 4K textures and more hair cards. It would be fetched only when the device can take it, so the iPhone download stays small.
- A downloadable PC version (e.g. on Steam) can wrap the same build. No engine change is needed.

## 6. Stages

| Stage | What | Needs | Status |
|---|---|---|---|
| **A** | Creator (face sliders, facial hair, body, legwear), player card and rank, 8 haircuts, variety, sharper iPhone rendering | – | ✅ Done (this round) |
| **B1** | Visual upgrade, first part: soft skin lighting with pore detail and sheen; a shaded full beard; hair sheen; a woven fabric texture and sheen on the kit; glossy boots and wet eyes; relaxed fingers and thumb. The Low preset leaves out the costlier extras | Nothing external | ✅ Done (this round). Tested with before/after screenshots, a frame-time comparison and new unit and browser checks (see below) |
| **B2** | Visual upgrade, the rest: skin roughness variation; braids, cornrows, dreadlocks, fades and man bun; collar variants and grass stains; gesture finger poses (fist, point, open palm); KTX2 textures | Nothing external. The hairstyles are built in the game from the model's scalp, so the model file didn't change | ✅ Done in version 1.3, except KTX2 (measured and deferred, see below) |
| **C** | Animation: mocap celebrations and reactions in matches, via the converter | Mixamo clips you download with your Adobe account, or a paid mocap source | Converter buildable now. Clips from you |
| **D** | Photoreal fictional heads and premium hair | An artist, Character Creator, or scans: your decision and budget | Spec and import pipeline ready |
| **E** | PC HD pack | Stage D assets, or higher-resolution bakes of the current ones | Later |

**Stage B2, what was done (version 1.3).**

- **Hairstyles, without a bigger download.** The model file is still 3.9 MB, because the new styles are made in the game from the scalp cap the model already has (`src/player/hairStyles.ts`):
  - **Fade:** the short crop is trimmed to the top and the cap fades down to skin on the sides and back, in the cap's shader.
  - **Cornrows:** braided rows with bare partings and real surface relief, drawn by the cap's shader. They run straight back and curve round the ear.
  - **Dreadlocks and box braids:** locks grown once at load from about 5,500 points on the haired scalp, swept back off the face and kept outside the skull. They are shared by every player. Near: about 7,000 triangles. Far: a lighter copy of the same locks, under a quarter of that.
  - **Man bun:** the swept-back cut with a knot high on the back of the head. The old "bun" style showed no bun on the detailed model; it now does.
  - Every squad player can get any of the 13 styles.
- **Hands with gestures.** Fists in a fist pump, a pointed finger to the sky or for a shush, open hands for the keeper's set and dives, and hands cupped round the ball. They blend in and out with the animation.
- **Kits.** Each kit gets one of three necks (plain crew, V insert, buttoned placket) and one of three cuffs, fixed by its colours. A strip of the shirt at the back of the neck was mapped to the front of the texture; the game now remaps it at load, so the trims stay at the front.
- **Grass stains.** A keeper who lands from a dive gets green-brown smears on the side he landed on (shorts and shirt). A knee slide stains the knees. They build up over a match, and a new kit starts clean.
- **Skin.** The skin's shine differs from player to player, and sweat makes it glossier as a player runs, kicks and dives.
- **Not done: KTX2 textures.**
  - The model's textures take about 54 MB of GPU memory, once, shared by every player. KTX2 could bring that to about 14 MB.
  - It would need the Basis decoder (about 0.5 MB) in the app, the KTX tools in the build, and a check on a real iPhone's GPU formats, which can't be done here. Shipping it untested isn't worth the risk, so it's left for when there is a device to test on.
  - A bigger saving is available without KTX2: each player's kit is drawn on four 512 × 512 textures of his own, about 5 MB of GPU memory each. Teammates could share three of the four.
- **Tests.**
  - Unit tests (`tests/hairStyles.test.ts`, 23 checks) cover the head frame, the rows' coordinates, the scalp roots, locks that never enter the skull or hang over the face, the triangle budgets, the bun's place and the hand shapes.
  - The browser tests check each new style in the player creator: the right meshes are shown and hidden, the cap's pattern is set, and the near and far triangle counts are within budget.

**Stage B1 in numbers.**

- **Cost.** In software rendering, which gives relative numbers only, the extras made no measurable difference in the normal menu and match views. In a full-screen close-up they added about 17% to the frame time. The draw calls are the same. The Low preset, and Auto when it steps down to Low, draws players without the extras. A real iPhone still has to confirm the speed.
- **Tests.**
  - The unit tests check that the shader changes still fit this three.js version. They also check that a test hand curls towards the palm, that the thumb swings in, and that only rotation is used.
  - The browser tests check, in the real game, that the skin and kit get the extras and that a full beard is shaded. They also check that the fingers are bent, and that Low turns the extras off and higher presets turn them back on.

## 7. Your decisions

1. **The route for photoreal faces** (Stage D): artist, Character Creator + Headshot, scans, or staying with generated faces for now. CHARACTER_PIPELINE.md §4 compares them with prices.
2. **Mixamo:** whether to use it for Stage C. It needs your own Adobe account, and you should read its terms for a paid app.
3. **Order of work.** My recommendation:
   1. finish the App Store release steps (RELEASE_AUDIT.md §5), because only a real iPhone build can confirm the speed and looks;
   2. then Stage D if you want faces closer to EA's (Stage B2 is done).
