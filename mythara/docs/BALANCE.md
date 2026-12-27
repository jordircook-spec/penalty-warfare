# Balance

The numbers behind each fight and each hour of training are in `BALANCE.csv`, written by `npm run balance -- --csv`. That tool plays the real engine: it makes a character of the right level with gear they could own, fights, and reports what happened.

**Levels.** `30 + 3.28 × level × 1.085^level` experience from each level to the next. The first ten levels are quick, and level 92 is halfway to 99, which is 10.7 million.

**Past 99.** Everything a skill unlocks is open by 99. From there each level costs about what the last one before 99 did (955 thousand experience, rising to 1.17 million), so level 200 stands at 117.5 million. Each level adds 1.5% experience in its skill, for good, and 0.15% speed (combat skills add damage, accuracy, defence or health instead, 0.2 to 0.3% a level; prayer adds faith and farming adds harvest). The climb therefore gets quicker. With good equipment and full mastery, 99 to 200 takes 470 to 600 hours of idle time in a gathering skill, 215 to 340 when making things, and about 200 in Cartography.

**Level 200 weapons.** Against a level 95 foe the best weapons at 99 win 280 to 360 fights an hour. The 25 weapons at 200 win 350 to 540, with the ones from Ranged, Magic, Attack and Strength at the top and Oathwall trading damage for safety.

**Training speed.** With the best activity open at every level and no bonuses, level 5 takes a minute or two, level 10 two to five minutes, level 20 about a quarter of an hour for gathering, level 50 one to three hours, and 99 between 88 and 130 hours for gathering skills and 53 to 74 for making things, which also need their materials gathered. Cartography is the quickest, at 45. Gear, mastery, pets, potions, talents and the house all shorten that. There is never a gap of more than sixteen levels between new things to do.

**The first hour.** `npx tsx tools/pacing.ts` plays a new character for an hour the way a curious player might. It should list about a hundred rewards, with never more than about three minutes between them.

**Mastery.** Every activity has its own mastery to 99, on a steadier curve than the skills, and each skill has a pool filled by a quarter of what you earn. Bonuses unlock at 10, 25, 50 and 95% of the pool. Spending from it is a real choice, because it can drop you back under a mark.

**Fights.** With the right style, an ordinary fight at your own level usually takes 14 to 30 seconds and less than one piece of food. A boss at your level takes one and a half to three and a half minutes and about six pieces, and up to seven and a half minutes with the wrong style. Health is `26 + 5.4 × level + 0.074 × level²`.

**Rare drops.** Uniques from bosses are 1 in 40 to 1 in 160. The rarest monster drop is 1 in 2,600 and the rarest find while skilling is 1 in 9,000 actions. Odds are always shown, and rare find bonuses change the number you see.

**Offline.** Twelve hours from the start. Upgrades, a bedroom, a talent and a hidden place raise it to 32. Offline time earns exactly what watching would.

**Gold.** Buyers pay half of value. The large sinks are bank space, the house and the later plots.

**Seasons, daily tasks.** Free. No streaks, nothing is lost by missing a day, nothing on sale, and season rewards are looks and small supplies.
