# How it is built

```
src/data/      the game's databases: plain, typed tables
src/engine/    the rules: no screen, no browser, no clock of its own
src/ui/        what you see: Preact components that read the engine
src/audio/     sounds, synthesised when they are needed
art/           the forge that renders every picture (Blender + numpy)
tools/         validation, balance simulation, sample characters
tests/         rules (vitest) and every button (Playwright)
```

## The engine

`Game` wraps one `Save`, which is plain JSON. Everything that changes the game is a method that checks its own requirements and returns `{ ok: true }` or `{ ok: false, why }`. The interface shows `why`; it never decides whether something is allowed.

`advance(ms)` is the only way time passes. Watching for an hour and being away for an hour run the same code over the same steps, and a test holds them equal. `away(ms)` calls it with a tally switched on and applies the offline limit.

Randomness comes from one seeded generator stored in the save, so a result can be replayed and reloading does not reroll it.

### Time that can be trusted

Growing crops, expeditions and offline work are measured against `save.clock`, which only counts credited time. `credit()` compares the device clock with the web server's `Date` header when it can be reached. Moving the device clock forward earns nothing beyond what really passed; moving it back never removes progress. This stops casual clock changes. A determined player can still edit their own save, which is fine for a single-player game and is the first thing a server has to take over before there is any ranking or trading.

### Saves

`Saver` writes a packed save with a checksum, keeps three rolling backups, repairs missing or impossible fields, and falls back to the newest readable backup. `SaveStore` is an interface with one implementation today, `LocalStore`. An account server is another implementation of the same four methods.

When the game is hosted as a Claude artifact, `store.ts` also copies the save to the signed-in player's private storage about once a minute and takes the newer of the two when it starts.

## Adding content

Add a row; no other code changes.

| To add | Edit |
| --- | --- |
| an item | `src/data/items.ts` |
| something to do in a skill | `src/data/activities.ts` |
| a monster or boss and its drops | `src/data/monsters.ts` |
| a quest | `src/data/quests.ts` |
| a region, shop, dungeon, expedition | `src/data/world.ts` |
| an achievement, pet, room, talent | `src/data/meta.ts` |

`npm run validate` then checks every reference, that every item can be obtained and has a use, that nothing is locked behind itself, and that every picture exists. The "where to find it" lists in the game are derived from the same tables (`registry.ts`), so they cannot go out of date.

## Pictures

`art/forge` models every item, creature and place in code and renders it with Blender; `emblems.py` and `map.py` paint the rest. `pack.py` puts small pictures on shared sheets and writes `src/ui/art.json`, the manifest the interface looks pictures up in. To replace one with a painting, drop a PNG of the same name in the cache and pack again.

## Towards multiplayer

The engine runs unchanged in Node, which the tests and the balance tool already do. A server can hold the save, call the same methods and be the only one to advance time. What is missing is accounts, a database and an API; none of that is built.
