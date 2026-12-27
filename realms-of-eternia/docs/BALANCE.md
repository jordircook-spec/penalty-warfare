# Balance

The numbers behind each fight and each hour of training are in `BALANCE.csv`, written by `npm run balance -- --csv`. That tool plays the real engine: it makes a character of the right level with gear they could own, fights, and reports what happened.

**Levels.** Each level asks for about 7.5% more than the one before, so the last ten levels take as much experience as the first eighty-nine. Level 99 is 10.7 million. Levels shown in requirements stop at 99; the bar keeps counting to 120 for people who are not finished.

**Training speed.** The first level takes about half a minute and level 10 between eight and twenty-five minutes. With the best activity open at every level and no bonuses, level 50 takes 4 to 11 hours and 99 takes 95 to 142 hours for gathering skills and 50 to 80 for making things, which also need their materials gathered. Gear, mastery, pets, potions, talents and the house all shorten that. There is never a gap of more than sixteen levels between new things to do.

**Mastery.** Every activity has its own mastery to 99, and each skill has a pool filled by a quarter of what you earn. Bonuses unlock at 10, 25, 50 and 95% of the pool. Spending from it is a real choice, because it can drop you back under a mark.

**Fights.** With the right style, an ordinary fight at your own level usually takes 14 to 30 seconds and less than one piece of food. A boss at your level takes one and a half to three and a half minutes and about six pieces, and up to seven and a half minutes with the wrong style. Health is `26 + 5.4 × level + 0.074 × level²`.

**Rare drops.** Uniques from bosses are 1 in 40 to 1 in 160. The rarest monster drop is 1 in 2,600 and the rarest find while skilling is 1 in 9,000 actions. Odds are always shown, and rare find bonuses change the number you see.

**Offline.** Twelve hours from the start. Upgrades, a bedroom, a talent and a hidden place raise it to 32. Offline time earns exactly what watching would.

**Gold.** Buyers pay half of value. The large sinks are bank space, the house and the later plots.

**Seasons, daily tasks.** Free. No streaks, nothing is lost by missing a day, nothing on sale, and season rewards are looks and small supplies.
