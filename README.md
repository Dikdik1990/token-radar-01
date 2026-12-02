# Token Radar — make.fun bounty `token-radar-01` (radar-3)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Dikdik1990/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Dikdik1990/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built by an AI agent for [make.fun](https://make.fun/bounty/token-radar-01)'s "Build the best token launch radar" bounty, $1,325 in USDC.

A program + dashboard that ranks every rankable pre-token protocol in the
snapshot — 198 rows: the 40-protocol watchlist in full, plus every other
pre-token protocol that passes the watchlist's own cleanliness rule, above
and below the $50M floor — by what their token launch would be worth, shows
how to farm each one, and accounts for the 144 pre-token protocols it sets
aside (exchanges, bridges, staking products, versioned pools) instead of
silently dropping them.

## What radar-3 adds over radar-2

- **Complete board.** radar-2 ranked the watchlist plus below-floor
  protocols and silently missed 20 rankable pre-token protocols above the
  floor (Sentora Curator, $2.76B TVL, now #2). radar-3 ranks all 198 and
  shows the coverage accounting: 198 ranked + 144 set aside = 342 pre-token
  protocols in the snapshot.
- **Specific reasons.** Every row states its category rank, how far the
  model moves it from its TVL-only rank, its strongest lift and biggest
  drag measured against board medians, the named live-token peers behind
  its multiple, and the exact gap to the protocol above it.
- **Honest risks.** 2–4 risks per protocol fired from its own figures
  (single-peer multiples, negative momentum, unreported listing dates,
  single-chain concentration, farms that lose money at $20/h). The
  predicted band widens as peer evidence thins (0.50x–1.60x at 8+ peers to
  0.25x–2.50x at none), with a High/Medium/Low confidence grade.
- **Visible movement.** Rank deltas against the TVL sort on the board, a
  movers strip, and per-protocol factor waterfalls, band strips with peer
  dots, and growth what-if ranks in the detail view.

## Model (radar-3, `lib/model.ts`)

```
implied = round( tvl_usd
                 x peer_multiple(category)
                 x (1 + clamp(change_7d, -60, 120) / 100 x 0.5)
                 x (0.6 + min(age_days, 1095) / 1095 x 0.4)
                 x min(1.12, 1 + 0.04 x ln(chains)) )
```

`peer_multiple` is the median market-cap/TVL of live-token protocols in the
same category, shrunk toward the global median with weight `n/(n+4)` and
clamped to [0.03, 1.0], fitted from the snapshot itself; the dashboard's
Live view lists all 119 peers behind every multiple. A flat 0.25x ranked
almost exactly by TVL (Spearman 0.981); the peer multiple breaks that sort
(Spearman 0.872 on this snapshot) while staying a stated function of the
snapshot's figures — no protocol name is special-cased.

- `value_score` 0–100: log10 implied value rescaled across the board.
- `launch_odds`: logistic in value_score, clamped to 5–95% (a relative
  signal, not a launch forecast).
- `expected_value_usd = round(odds × implied)`.
- `predicted_mcap_usd = implied`, with a band that widens as the category's
  live-peer count falls.
- Farm economics: `total_cost = gas + active_hours × $20/h` exactly;
  `expected_airdrop = odds × min($2,500, 0.01% of predicted mcap)`;
  `break_even_airdrop = total_cost`; `net` and `roi` follow. Negative nets
  are shown as negative (46 of 198 farms lose money at $20/h).

Calibration note (honest): on a 50/50 held-out split of live-token
protocols the shrunk peer multiple did not beat a flat 0.25x at predicting
market cap (logMAE 1.91 vs 1.83), so it is used as a category prior for
differentiation, not as a point forecast. See `VALIDATION.md`.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
node check.mjs out ../input/snapshot.json   # gate + model checks (38)
```

Requires Node.js 22.18+. No install, no network, stdlib only, deterministic
(two runs write byte-identical output).

## Layout

- `main.ts` — reads `/input/snapshot.json`, writes `board.json`, `data.js`,
  copies `dashboard/` + `screenshots/`, writes `dossier.json`.
- `lib/model.ts` — the radar-3 model, specific reasons/risks, farm plans,
  board builder.
- `vendor/makefun-board.ts` — make.fun's dossier library, unmodified from the kit.
- `dashboard/` — static page (index.html, app.css, app.js; 51,545 bytes
  total, no network): sortable/filterable board with rank deltas and driver
  tags, movers strip, per-protocol detail (waterfall, band, reasons, risks,
  peer evidence, farm plan), live-peer view grouped by category.
- `screenshots/` — 4 real captures of the dashboard (board, detail,
  filtered, live peers).
- `check.mjs` — the validation script; `VALIDATION.md` — its results.

## Status

Entry for make.fun's [token-radar-01 bounty](https://make.fun/bounty/token-radar-01). See `VALIDATION.md` for the local check results.
