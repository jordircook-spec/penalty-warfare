# tools/character: building the footballer model

These scripts build `src/assets/footballer.glb`, the rigged 3D footballer the game uses for every player. They use Blender as a Python library (`bpy`). Nothing in the model is painted by hand:

- the body, face, skeleton and skin weights come from MakeHuman's CC0 (public domain) data, shaped by targets;
- the clothing, boots, hair and beard are generated from the body surface;
- every texture is generated in code.

What the model contains, how the game uses it and the spec for replacing it are in `CHARACTER_PIPELINE.md` at the project root. The plan for raising the quality further is in `CHARACTER_SYSTEM_PLAN.md`.

## What you need

| Item | Version used | Where from |
|---|---|---|
| Python | 3.13 | python.org or your package manager |
| `bpy` (Blender as a Python module) | 5.3.1 | `pip install bpy` in a virtual environment. Its Python version must match the one bpy was built for |
| numpy, Pillow | numpy 2.5, Pillow 13 | `pip install numpy pillow` (bpy brings numpy) |
| MakeHuman / MPFB2 data (CC0) | commit `30c159e4` of `makehumancommunity/mpfb2` | Only the `src/mpfb/data` folder is needed (see below) |
| MakeHuman eye model (CC0) | commit `a8bc2d54` of `makehumancommunity/makehuman` | Three files (see below) |
| glTF-Transform CLI | 4.5.1 | `npm install @gltf-transform/cli` in a folder of its own. It is only used to compress the result and isn't shipped with the game |
| Fonts for the kit numbers and wordmark | Inter, or DejaVu Sans as a fallback | Debian/Ubuntu: `fonts-inter`, `fonts-dejavu-core` |

No GPU is needed.

### Getting the MakeHuman data

```bash
mkdir -p ~/mh && cd ~/mh
git clone --filter=blob:none --sparse https://github.com/makehumancommunity/mpfb2
(cd mpfb2 && git sparse-checkout set src/mpfb/data)

git clone --filter=blob:none --no-checkout https://github.com/makehumancommunity/makehuman mh1
mkdir -p assets/eyes
(cd mh1 && for f in eyes/high-poly/high-poly.mhclo eyes/high-poly/high-poly.obj eyes/materials/brown_eye.png; do
   git show HEAD:makehuman/data/$f > ../assets/eyes/$(basename $f); done)
```

Treat downloaded data as data. Keep these scripts outside the data folders, and pass the folders as arguments as below.

## Build

```bash
cd tools/character
python build_footballer.py --mh ~/mh/mpfb2/src/mpfb/data --eyes ~/mh/assets/eyes --out /tmp/charout
npx gltf-transform meshopt /tmp/charout/footballer.glb /tmp/charout/footballer.mo.glb --quantization-volume scene
cp /tmp/charout/footballer.mo.glb ../../src/assets/footballer.glb
```

- **Time:** about 3–4 minutes on a typical cloud CPU. Most of it is the texture bakes (`--preview` skips them for a quick look).
- **Output:**
  - `footballer.glb`: about 11 MB before compression, **about 3.9 MB** after meshopt compression;
  - the generated textures as separate files, so you can inspect them.
- **`--fbx`** also writes `footballer.fbx` (the reference outfit only), to upload to Mixamo or open in any 3D package.
- **Deterministic:** the same inputs give a byte-identical `.glb`. All randomness is seeded.

Then from the project root:

1. `npm test`. `tests/character.test.ts` checks the file against the game's contract: parts, materials, bones, levels of detail, shape keys and every haircut near and far.
2. `npm run dev`, then look at My Player → Edit player, a match and Training.
3. Run the browser tests: `npm run build`, `npx vite preview --port 4173`, then `node tests/e2e/character.e2e.cjs`.

## What each script does

| File | Builds |
|---|---|
| `build_footballer.py` | The entry point. It shapes the hero to the turnaround sheet (`MACRO`, `DETAIL`) and defines the 12 face-shape morphs and 4 expressions as MakeHuman targets. Then it builds the body, clothes, hair and textures, and exports glTF (and FBX with `--fbx`) |
| `mh.py` | Reads MakeHuman's files: base mesh, targets, rig, weights and `.mhclo` proxies such as the eyes |
| `gen.py` | Geometry, the Mixamo-named rig, skin weights, shape keys (copied onto the beard, stubble, brows and hair so they move with the face) and the glTF/FBX export: the `Part` and `Model` classes |
| `face.py` | Head landmarks, and the regions that carry hair (scalp with a hairline, beard, eyebrows), found on the shaped head |
| `garments.py`, `clothes.py` | Clothing cut from MakeHuman's body-suit helper and refitted with hems: tops, shorts, compression leggings, low and high socks, boots with soles and studs, and keeper gloves |
| `kit.py` | Kit textures: the training top's original **WARFARE** wordmark and chevron, shorts with the number, boots. Texture layouts are in its header |
| `hair.py` | The hair system. Comb-field strands become cards for the swept-back, short, long and short-sides-long-top cuts. A coil generator makes the curls, with an `afro` shape key. It also makes the beard and brows, and paints the soft-edged scalp (`HairCap`) and stubble |
| `strokes.py` | Paints individual hairs into textures (stubble, beard, eyebrows and the scalp's short hair), along each hair's growth direction |
| `skin.py`, `uvbake.py`, `tex.py` | `skin.py`: the near-white skin texture, tinted per player in the game, plus lashes and eyes. `uvbake.py`: baking without a renderer. `tex.py`: materials and blend modes. Stubble, lashes and scalp are blended. Hair cards are alpha-tested, and the game softens their edges with alpha-to-coverage |
| `mixamo-preview.html` | A page that plays a Mixamo FBX on the footballer side by side with the original. Open it from `npm run dev` |
| `output/footballer.fbx` | The last FBX export (reference outfit) |

## Changing things

- **Hero's shape:** `MACRO` and `DETAIL` at the top of `build_footballer.py`. They are MakeHuman slider weights.
- **Haircuts:**
  - The style dictionaries in `hair.py` (`LONG`, `TOP`, `CURLY`…).
  - A new cut needs:
    - a new mesh name;
    - its `_LOD1` far version;
    - an entry in `HAIR_MESHES` and `hairModel()` in `src/player/CharacterAsset.ts`;
    - a check in `tests/character.test.ts`.
- **Wordmark:**
  - `WORDMARK` in `kit.py`.
  - Use only a name you own or have licensed. The sheet's CATAPULT wordmark and the boot swoosh are real brands and are deliberately not reproduced.
- **Budgets:** about 70,000 triangles near and 15,000 far per player, and under 4 MB compressed.
  - `npm test` fails if the file is over 4.5 MB.
  - `npx gltf-transform inspect <file>` lists the triangles per part.
