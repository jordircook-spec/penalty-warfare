# Penalty Warfare online: architecture assessment and plan

Status: **plan only. Nothing online is built or paid for yet.** Prices were checked in December 2026 from the providers' pages and third-party summaries; confirm them on the official pricing pages before you sign up.

**Update after Stage 1 (version 1.2, December 2026).** Still nothing online is built. One thing changed that the online design must follow: the keeper's side of a kick is now richer than "a zone plus early or late". A keeper decides where to stand (up to 1.2 m off-centre), then either dives (a direction and a height, at a time measured from the strike) or stands tall and reacts. Every kick already records this as `KeeperInput` (`src/game/PenaltySession.ts`), and that is the shape the online keeper's secret choice will take. Reacting after the strike stays possible online through the same rule the game uses when you stand tall (a fixed human reaction time and reach), run on the server, so a faster connection never helps. Taking the run-up live, where the keeper watches the taker and dives at the right moment, would make latency decide saves; that is why the plan below keeps both choices secret and simultaneous.

## 1. What the game needs

| Feature | Needs |
|---|---|
| Real-time 1v1 shootouts | A server both phones connect to, which decides every result |
| Global leaderboards | Scores the server has checked, not scores the phone claims |
| Accounts and profiles | Sign-in, cloud save, cosmetics/inventory, stats |
| Friends, private challenges | Friend list or invites; challenge codes |
| Ranked divisions | A skill rating (Elo/Glicko) per player, seasons |
| Online tournaments, daily world challenges | Scheduled events, the same conditions for everyone |
| Match history | A table of matches and kicks |
| Anti-cheat | The server simulates the outcome; the phone only sends choices |
| Scale | Start almost free; grow without a rewrite |

## 2. Why penalties are easy to put online (the key insight)

A penalty is **not** a twitchy real-time game. Each kick is two secret decisions made at the same time:

- the **shooter** chooses target, power, style, curl and hits the timing;
- the **keeper** chooses a dive (zone + early/late).

Neither player needs to see the other's input while choosing. So the server can:

1. open a kick with a random seed;
2. collect both players' inputs (each within a time limit, e.g. 8 s);
3. run the **same physics code the game already uses** (`ShotModel`, `simulateToPlane`, the keeper dive geometry: it's all TypeScript) to work out the result;
4. send both phones the result **and** the exact ball launch (position, velocity, spin, keeper dive).

Both phones then replay that identical flight locally, at full 60 fps. Latency only affects the short wait before the kick plays, never the smoothness of the animation. Both players see the same outcome because the server decided it.

This is also how the 2-player pass-and-play mode already works (the keeper commits first, then the shot is taken), so the gameplay is proven.

## 3. Options compared

| Option | What it is | Cost to start | Fit |
|---|---|---|---|
| **Supabase** | Postgres database + Auth (incl. Sign in with Apple) + Edge Functions + Realtime | Free tier (2 projects, 50k MAU; free projects pause when idle). **Pro: $25/month** incl. 100k MAU, then ~$0.00325 per extra MAU, $10 compute credit | ✅ Accounts, saves, stats, leaderboards, history. Not ideal as an authoritative game-loop server |
| **Cloudflare Workers + Durable Objects** | Tiny stateful servers at the edge, one per match/lobby, with WebSockets (they "hibernate" when idle, so cost little) | **$5/month** Workers Paid minimum, then usage (1M requests included, then $0.15/M; WebSocket messages count as requests) | ✅ Perfect for authoritative 1v1 matches and matchmaking queues; runs our TypeScript physics directly |
| **Apple Game Center** (GameKit) | Apple's leaderboards, achievements, friends, invites, matchmaking | Included with the Apple Developer Program ($99/year) | ✅ Free friends/invites/leaderboard UI on iPhone. Its real-time play is peer-to-peer, so it can't be the referee; use it for identity/friends and as a mirror of leaderboards |
| PlayFab (Microsoft) | Full game backend | Free development mode now capped at **1,000 lifetime players** (cut from 100k in 2026); then pay-as-you-go meters, Standard $99/month, Premium $1,999/month | ⚠️ Capable but the free tier is now tiny and costs are hard to predict |
| Nakama (Heroic Labs) | Open-source game server: matchmaking, leaderboards, tournaments, real-time | Self-host: free software, ~$20–60/month VPS + **your time running it**. Heroic Cloud (managed): reported **from ~$600/month** | ⚠️ Feature-rich. Too expensive managed at launch, or ops work if self-hosted. A good migration target if you ever outgrow the recommended stack |
| Custom Node/Colyseus server on a VPS/Fly.io | Write everything yourself | ~$5–50/month | ⚠️ Flexible but you maintain servers, scaling and uptime |

## 4. Recommendation

**Supabase (data + accounts) + Cloudflare Durable Objects (live matches) + Game Center (friends/invites on iPhone).**

Why this combination:

- **Lowest cost while small:** about **$30/month** (plus the $99/year Apple fee you already need).
- **Same language:** everything is TypeScript, and the server can import the game's own physics files, so there is one source of truth for "was it a goal?".
- **No servers to babysit:** both are managed and scale automatically.
- **No lock-in:** Supabase is plain Postgres; the match server is a small, separate piece.

## 5. How each part would work

### Accounts and progression
- Sign in with Apple (required by Apple if you offer other social logins) → Supabase Auth. Game Center identity linked for friends.
- Tables: `profiles`, `inventory`, `career`, `season_progress`, `stats`, `matches`, `kicks`, `ratings`, `leaderboard_entries`, `friendships`, `challenges`, `events`.
- Row-level security: players can read public profiles but only change their own cosmetic choices. **Coins, XP, ratings and scores are only ever written by server functions**, never directly by the phone.
- **Migration:** today's save (`localStorage` → `Store`) stays the offline copy. On first sign-in the save is uploaded once, the server checks it for sane values, and the cloud becomes the master. The game keeps working offline; offline single-player progress syncs later.
- RevenueCat sends purchase webhooks to a Supabase function, so No Ads / Premium Pass follow the account across devices.

### Matchmaking
- One Durable Object per region queue (e.g. EU, NA, Asia), per mode (casual/ranked).
- Players join with their rating. The queue pairs players whose ratings are close and widens the window every few seconds (±50 → ±150 → ±300), so the wait stays under ~20 s.
- **Friends / private challenges:** create a match with a 6-letter code or a Game Center invite; the friend joins the same Durable Object.
- **No bots pretending to be people.** If no one is found, the game offers an AI match, clearly labelled.

### Real-time 1v1
- The match Durable Object holds the shootout state (the existing `ShootoutState` logic), kick timer, seeds and both players' sockets.
- Each kick: the server sends `kick_start(seed, roles, deadline)` → both phones show their screen (aim or dive) → both send their inputs → the server simulates → it broadcasts `kick_result(launch, keeperDive, outcome)` → both phones play it.
- Disconnects: 20 s to reconnect; after that the kick is forfeited, then the match.
- Results are written to Supabase (match, kicks, rating change) by the server, not the phones.

### Leaderboards, daily worldwide challenges, tournaments
- **Daily challenge:** the server publishes today's seed and conditions. Everyone plays the same five kicks; the phone sends its inputs for each kick; a server function **re-simulates** the run and records the verified score. This is exactly your "asynchronous challenge" idea and needs no live servers.
- Boards: global top 100, friends, weekly, streaks, Gauntlet record, career reputation, daily champion. They are Postgres views/materialised tables, mirrored to Game Center leaderboards for Apple's UI.
- **Tournaments:** scheduled rows in `events`; brackets advance by server functions; each tie is a normal online match or an async best-of-5.

### Anti-cheat
1. **The server decides outcomes.** The phone sends choices (aim point, power, timing offset), never "I scored".
2. **Server-side checks:** values within legal ranges; timing within the kick window; input sent in a believable time.
3. **Seeds come from the server** and are used once, so runs can't be replayed or pre-computed.
4. **Re-simulation** of every async/daily run before it reaches a leaderboard.
5. **Apple App Attest** to reject modified apps and scripts.
6. Rate limits, anomaly flags (e.g. 100% perfect timing over 500 kicks), and a ban/shadow-ban column.

### Scaling
- Durable Objects scale per match automatically. Each match is its own tiny object, so 10 or 100,000 concurrent matches are the same code.
- Supabase scales by moving to a larger compute size, adding read replicas for leaderboards, and caching boards (they change once a minute, not per kick).
- If you ever need tournaments with thousands of live viewers or a much bigger LiveOps team, Nakama is the natural next step. The data model above maps onto it.

## 6. Estimated monthly cost (USD, excluding Apple's $99/year)

These are estimates. Actual bills depend on how much people play. Assumes ~20 online matches per active player per month.

| Monthly active players | Supabase | Cloudflare | Total (approx.) |
|---|---|---|---|
| Testing (< 1,000) | $0 (Free) or $25 (Pro, recommended: free projects pause) | $5 | **$5–30** |
| 10,000 | $25–40 | $5–15 | **~$30–55** |
| 100,000 | $60–150 (bigger compute) | $20–80 | **~$100–230** |
| 1,000,000 | ~$3,000–4,000 (MAU overage ~$2,900 + compute) | $150–500 | **~$3,000–4,500** |

For scale: at 1M monthly players, ads plus subscriptions would typically bring in far more than the hosting cost. At every level, the hosting is a small fraction of revenue.

## 7. Migration plan (nothing breaks)

1. **Step 0 (done in the game already):** the gameplay is cleanly separated. `ShotModel`, `KeeperAI` and `ShootoutState` have no screen code in them, so they can run on a server.
2. **Step 1: accounts + cloud save** (game unchanged when offline). Add an "Account" screen; Sign in with Apple; upload/merge the save.
3. **Step 2: verified daily challenge + leaderboards** (the async mode). Low risk, high value, no real-time networking yet.
4. **Step 3: real-time 1v1 (casual)**: match Durable Object, matchmaking queue, friend codes.
5. **Step 4: ranked divisions + seasons**, match history screens, anti-cheat hardening (App Attest).
6. **Step 5: online tournaments**, weekly events, Game Center mirroring.

Each step ships on its own and the offline game keeps working throughout.

## 8. What I need from you to start Step 1

- An Apple Developer account (you need it anyway) and permission to add **Sign in with Apple** + **Game Center** to the app.
- A Supabase account (free to create; I recommend Pro at $25/month at launch) and a Cloudflare account (Workers Paid, $5/month) **when you're ready to spend that**.
- I can't create these accounts or pay for anything myself; once they exist, I can write all the server code, database tables and the in-game screens.

## Sources
- Supabase pricing summaries: https://makerkit.dev/blog/saas/supabase-pricing, https://www.morningstacks.com/developer-tools/supabase-pricing/ (official: https://supabase.com/pricing)
- Cloudflare Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing
- PlayFab free-tier change: https://accelbyte.io/blog/playfab-just-cut-its-free-tier-by-99.-heres-what-that-means-for-your-game, https://gamestats.ai/blog/playfab-pricing-and-alternatives
- Nakama / Heroic Cloud pricing: https://crux.supercraft.host/blog/nakama-open-source-vs-managed-backend/, https://toolradar.com/tools/nakama/pricing
- Apple Game Center: https://developer.apple.com/game-center
