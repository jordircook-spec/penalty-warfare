# Where things stand

Release 1. Counts come from `npm run validate`.

| | In the game | The full plan |
| --- | --- | --- |
| Skills | 25 | 42 |
| Activities | 444 | |
| Items | 599 | |
| Monsters | 73 | 150 |
| Bosses | 15 | 20 |
| Quests | 35 | 100 |
| Spells | 38 | 60 |
| Prayers | 15 | |
| Regions | 15 | 15 |
| Dungeons | 9, and the Endless Stair | |
| Expeditions | 10 | |
| Shops | 18 | |
| Achievements | 178 | several hundred |
| Pets | 26 | |
| House rooms | 10 | |
| Constellations | 12, with 110 stars | |
| Letters | 8 | |

## Working

- **Skills.** Timers, queue, goals, mastery and mastery pools, milestones, capes at 99. Levels go on to 200: each one past 99 adds a permanent bonus, and 200 gives that skill's own weapon.
- **Time away.** The same rules as watching, a limit that can be raised, a report on return, and a clock that cannot be wound forward for profit.
- **Bank and gear.** Tabs, search, sort, locks, bulk selling, loadouts, 14 tiers of equipment, dismantling, sources and uses for every item.
- **Fighting.** Three styles with stances, special attacks, status effects, bracing against wind-ups, automatic food, potions, spells, prayers, Slayer contracts, loot, boss times.
- **Making.** Smithing, cooking, crafting, fletching, herblore, runecrafting, firemaking, construction.
- **World.** Regions with surveys and hidden places, 35 quests with dialogue, choices and puzzles, shops with history, dungeons, expeditions, farming in real time, treasure maps.
- **Long term.** Collection log, rare drop log, boss log, relics, bestiary, achievements and titles, pets that grow, house, talents, daily and weekly tasks, seasons that reset nothing else.
- **The Sky.** A star falls for every half hour of work, watched or not. Stars finish constellations, and each constellation is a lasting bonus. Some fall across the screen and can be caught.
- **Letters.** One hidden in each of eight regions, found by surveying. They tell the story of the eight who came before.
- **Plans.** Any item that can be made has *Plan it*: the steps from raw materials, what must be bought, how long it takes, and one button that does them all.
- **Everyday help.** Find anything (`/`), sell on sight, "do this first" and "to the next level" in the queue, keys for fighting (E, S, B), rare drops that grow likelier when overdue (up to three times), boss entrances, and a picture of your hero to share.
- **No signal needed.** After the first visit the browser version is kept on the device and opens without a connection. A new version is picked up the next time there is one.
- **Saves.** Automatic, versioned, checksummed, three rolling backups, repair of damaged saves, export and import. On claude.ai the save also follows the player's account, and two devices never overwrite each other without asking.
- **Sound.** Synthesised effects, and quiet music composed as it plays in six moods, each with its own volume. Animation can be switched off.
- **Trailers.** Two 90 second films in `promo/`, one upright for iPhone and Android and one wide for PC, made from the game's own places, creatures and play with a score written for them. `tools/trailer/make.sh` makes both again from nothing. `tools/publish-pages.sh` puts them on a page beside the game.

## How it is checked

- `npm test`: 42 tests of the rules. They run every activity, make every item that can be planned, clear every dungeon and finish every quest in order.
- `npm run test:buttons`: presses the buttons on all 58 pages and fails if one does nothing, breaks, or a page scrolls sideways. Long lists of the same thing are sampled.
- `npm run test:devices`: 13 checks of one account on two devices.
- `npm run test:offline`: the game opens again, hero and pictures included, with the connection gone.
- `npm run validate`: every reference, every item obtainable and useful, every picture present.

## Not built yet

- **The iOS, Android and Steam apps.** Mythara is coming to all three, but today it runs in the browser. The game is one folder of files with no server, so the phone apps can wrap it with Capacitor and the Steam one with a small desktop shell. Each needs a developer account with its store, icons and store pictures, saves kept in the device's own storage, and testing on real devices.
- The other 17 skills: Rune Extraction, Treasure Hunting, Monster Tracking, Tailoring, Leatherworking, Jewellery, Enchanting, Alchemy, Brewing, Engineering, Summoning, Tactics, Sailing, Dungeoneering, Necromancy, Divination, Beastmastery. They are not shown in the game. Some of their work lives in other skills for now: tailoring and jewellery in Crafting, treasure maps in Cartography.
- The rest of the monsters, bosses, quests and spells in the table.
- Accounts, a server, guilds, trading, a market and leaderboards. The engine runs outside a browser and is ready for a server to use, but none of that exists.
- Prestige.
- Pictures are rendered from models made in code. They are original and consistent, but they are not hand painted.

## Next

1. The iOS and Android apps, then the Steam build.
2. Treasure Hunting, Enchanting and Alchemy as skills of their own, with their activities.
3. Forty more monsters and the last five bosses, so each region has a full ladder.
4. The next twenty quests, continuing the main story past the Rift.
5. Then accounts and a server, which trading and leaderboards need first.
