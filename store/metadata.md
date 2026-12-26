# App Store listing: draft text

Copy these into App Store Connect, changing whatever you like. Character limits are Apple's. Every feature listed here is in the game today. Don't add online features to the listing until they exist.

## Name (30 characters)

Penalty Warfare

## Subtitle (30 characters)

Penalty shootouts for nations

Alternative: "Score, save, win the shootout"

## Promotional text (170 characters; can be changed without a new review)

A new season every month: 30 tiers of free rewards, an optional premium track, and your nation's shootout glory on the line. Step up. Pick your spot. Score.

## Description (4,000 characters)

Step up to the spot for your nation. Penalty Warfare is a 3D penalty shootout game where every kick and every save is yours.

TAKE THE KICK
• Aim, charge and release in the green zone. Then time your strike as the boot meets the ball
• Five shot types: Driven, Power, Finesse, Chip and the cheeky Panenka
• Bend it with curl, glance to bluff the keeper, and handle the pressure as the crowd hushes

KEEP GOAL
• Read the taker and dive: low, high, left or right, or stand tall and react
• Keepers remember your habits across matches. Mix it up or they'll be waiting

37 NATIONS
• Choose your country and take on the world in Quick Play, a 16-team knockout Tournament or a 12-event Career from unknown to legend
• Free Kicks: bend it over the wall in a 10-kick challenge
• 2 Players: pass-and-play shootouts on one iPhone
• Eight training drills, a step-by-step tutorial and 20 missions

CREATE YOUR PLAYER
• A fully 3D footballer that's yours: face shape, 13 haircuts (from fades and cornrows to box braids and dreadlocks), hair colour, facial hair, skin tone, height and build
• Kits, shorts, socks, boots, gloves, your shirt number and your own badge

LEVEL UP
• Every level brings skill points for six skills: Finishing, Placement, Power, Timing, Composure and Goalkeeping. Each one changes how you shoot or save
• Training drills build your skills too, and nine traits unlock as you rise, from Metronome to Mind Games
• Your card glows up from Bronze to Silver, Gold and Elite as your rating climbs, and your rank runs from Unknown to Penalty Warlord
• Skill points are earned by playing. They are never sold

A NEW SEASON EVERY MONTH
• Earn Season XP from every kick, save, match and challenge
• 30 tiers of free rewards every season: kits, boots, gloves, match balls, titles and coins
• Optional Premium track for this season's best items. Every reward is shown before you buy, with no loot boxes

PLAY YOUR WAY
• Portrait or landscape
• Left-handed layout, adjustable button size, colour-blind friendly markers, reduced motion and text size options

Penalty Warfare is free to play with ads between matches, never during a penalty. Optional in-app purchases: Remove Ads (one-time) and the Premium Season Pass (bought per season; it never renews automatically).

All players are fictional. Nations are shown with their flags only: no official crests, clubs or real players.

## Keywords (100 characters, comma-separated)

penalty,shootout,football,soccer,goalkeeper,keeper,free kick,striker,goal,nations,cup,spot kick,save

Don't use other games' names, competition brands (e.g. tournament trademarks) or real players' names. Apple rejects those, and it's a trademark risk.

## What's New (first release)

The first release of Penalty Warfare. Pick your nation, create your player and win the shootout.

## URLs

- **Support URL**: a page on your website with a contact address.
- **Marketing URL**: your website's home page. AdMob looks for `app-ads.txt` here.
- **Privacy Policy URL**: where you host `store/privacy-policy.md`.

## Category

Games → Sports. Optional secondary: Casual.

## Copyright

2027 [your name or studio name]

## In-app purchases: display text

| Product ID | Display name | Description (55 characters) |
|---|---|---|
| `pw_remove_ads` | Remove Ads | Removes the full-screen ads for good |
| `pw_premium_pass` | Premium Season Pass | Premium reward track for the current season |

## App Review notes (paste into "Notes" under App Review Information)

No account or login is needed. Everything is available offline except purchases and ads.

In-app purchases:

1. Remove Ads (pw_remove_ads, non-consumable, £1.99).
   - To buy: main menu → Settings → Data & Help tab → Remove Ads card → "Remove Ads".
   - "Restore Purchases" is on the same card.
   - It removes the interstitial ads. Optional rewarded ads remain available because the player chooses them.
2. Premium Season Pass (pw_premium_pass, non-renewing subscription, £2.99).
   - To buy: main menu → Season Pass → "Get Premium". "Restore" is on the same screen.
   - A season is one calendar month in the device's time zone. The pass unlocks the premium reward track for the season in which it is bought.
   - If bought in the last 3 days of a season, it also covers the next season.
   - It does not renew. The player can choose to buy it again in a later season.
   - All rewards are shown before purchase. There are no random rewards.

Ads (Google AdMob):

- Interstitial ads appear only after a match, when the player taps on from the match report.
- They never appear during play, and not in the first two matches of a session.
- Rewarded ads are optional, offered on the match report and the Season Pass screen.
- In the UK and EEA, Google's consent form is shown first, then Apple's App Tracking Transparency prompt.

Content: real nation names and flags with fictional players. No official crests, club branding or real player likenesses.

## Screenshots

`store/screenshots/iphone-6.9/` has eight portrait images, 1290 × 2796. Each is a real screen of the game under a caption band. `store/screenshots/app-store-screenshots-iphone-6.9.zip` holds the same eight. The six version 1.2 images are kept in `store/screenshots/previous-v1.2/`.

1. **Score**: a top-corner penalty and GOAL! ("Pick your spot. Score.").
2. **Save it**: the replay of a diving save ("Then save theirs.").
3. **Free kicks**: the ball curling over the wall ("Curl it over the wall.").
4. **Player creator**: the Locker Room ("Build your player.").
5. **Level up**: the gold card after spending skill points ("Train. Level up. Glow up.").
6. **Main menu**: your player in the stadium ("Your player. Centre stage.").
7. **Nations**: Quick Play's team picker ("Play for 37 nations.").
8. **Season Pass**: the free and premium tracks ("A new season every month.").

How they were made:

- They were captured from the game's web build in an iPhone-sized window, at the **Ultra** graphics setting.
- The Season Pass screen shows the premium card the way the iPhone app draws it. The capture ran the game's own code for the app, with the price set to £2.99 to match the product in the StoreKit configuration; no purchase was made. In a web browser the same card shows a note instead ("Available in the iPhone app"). On TestFlight the price comes from App Store Connect, so check that it matches.
- Check every image against the app on a real iPhone (TestFlight) before uploading, and retake any that differ.
