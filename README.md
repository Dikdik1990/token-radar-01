# Token Radar — make.fun bounty `token-radar-01` (radar-4)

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

## What radar-4 adds over radar-3

- **Peer fitting that survives its outliers.** radar-3's linear shrink let
  one live peer at 400x TVL (Rain) set a 1.0x multiple for Prediction
  Market and one oracle at 2.97x (Api3) set 0.79x for every Risk Curator.
  radar-4 winsorizes live ratios to [0.02, 3.0] before the category median
  and shrinks in log space (n/(n+3)), so a one-peer category prices near
  the global median unless the peer is unremarkable. The Live view shows
  raw median, winsorized median, fitted multiple and largest-peer share
  for every category.
- **A TVL-scale factor.** Across the 119 live peers, market cap grows
  slower than TVL (log-log slope 0.47): giant staking TVL trades at
  0.003x–0.03x while small operating protocols trade near 1x. A flat ratio
  overstates giants, which is why radar-3's score still tracked the TVL
  sort (Spearman 0.872, near its own 0.9 bar). radar-4 applies a partial
  compression, `clamp((tvl/$100M)^-0.30, 0.45, 2.2)`, moving the score to
  Spearman 0.797 against the TVL sort while keeping launch magnitudes
  credible (top implied $272.6M, not the $47M a full regression gives).
- **Curated TVL is not owned TVL.** Risk Curators (0.55), Onchain Capital
  Allocators (0.70) and Liquidity Managers (0.70) report third-party
  deposits that host protocols also count; a token there claims fees on
  assets under management, not the principal. The capture factor is stated
  in every affected row, with the uncaptured value shown as a risk.
- **Momentum and age as signals.** Seven-day growth is damped by base size
  (`tvl/(tvl+$25M)`) so a spike on a $6M base cannot outrank a move on
  $500M, then weighted 0.65. Launch odds carry an age curve: under 90 days
  tokenless discounted, 90–730 days the launch window, beyond three years
  decaying (a protocol tokenless for three years may be equity-funded by
  design).
- **Seven evidence lines per row.** Standing, strongest lift, biggest
  drag, a category-mechanism line (where the TVL comes from and what a
  token would claim), movement with the exact TVL dollars needed to pass
  the rank above plus the rank at the global median multiple, a
  category-context line naming the largest live-token rival, and farm
  honesty with the break-even airdrop sized against predicted market cap.
  Risks add computed triggers: peer concentration, capture uncertainty,
  small-base damping, age-curve discounts, break-even multiples.
- **A dashboard that shows its work.** Top-picks hero with peer-evidence
  and capture badges, a TVL-rank→value-rank slope chart for the top 20,
  peer tiers in every board row, a seven-factor waterfall, and a stated
  TVL-sort correlation (Spearman 0.797) in the facts rail. The page still
  recomputes every row's implied value in its own code and flags any
  mismatch.

## Model (radar-4, `lib/model.ts`)

```
implied = round( tvl_usd
                 x peer_multiple(category)
                 x clamp((tvl_usd / $100M)^-0.30, 0.45, 2.2)
                 x capture(category)
                 x (1 + damped_change_7d / 100 x 0.65)
                 x (0.55 + min(age_days, 1095) / 1095 x 0.45)
                 x min(1.18, 1 + 0.06 x ln(chains)) )
```

`peer_multiple` is the category median market-cap/TVL of live-token
protocols after winsorizing live ratios to [0.02, 3.0], shrunk toward the
global median (0.246x) in log space with weight `n/(n+3)` and clamped to
[0.03, 1.0], fitted from the snapshot itself; the dashboard's Live view
lists all 119 peers behind every multiple. `damped_change_7d` is the raw
7-day change clamped to [-60, 120] and multiplied by `tvl/(tvl+$25M)`.
`capture` is 0.55 for Risk Curators, 0.70 for Onchain Capital Allocators
and Liquidity Managers, 1.0 otherwise. No protocol name is special-cased.

- `value_score` 0–100: log10 implied value rescaled across the board.
- `launch_odds`: logistic in value_score with a growth tilt, times the
  age curve, clamped to 5–95% (a relative signal, not a launch forecast).
- `expected_value_usd = round(odds × implied)`.
- `predicted_mcap_usd = implied`, with a band that widens as the category's
  live-peer count falls (0.50x–1.60x at 8+ peers to 0.25x–2.50x at none).
- Farm economics: `total_cost = gas + active_hours × $20/h` exactly;
  `expected_airdrop = odds × min($2,500, 0.01% of predicted mcap)`;
  `break_even_airdrop = total_cost`; `net` and `roi` follow. Negative nets
  are shown as negative (30 of 198 farms lose money at $20/h).

Calibration note (honest): on a deterministic 50/50 held-out split of the
119 live peers, natural-log MAE for predicting live market cap is 1.89
for radar-3's ratio multiple, 1.81 for a flat 0.25x, 1.77 for radar-4's
winsorized-plus-scale base, and 1.60 for a full log-log regression.
radar-4's base is the first ratio-family estimator here to beat flat out
of sample; the full regression predicts live (often distressed) market
caps better still but compresses launch values past credibility, so
radar-4 takes the partial compression and states the trade-off. See
`VALIDATION.md`.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
node check.mjs out ../input/snapshot.json   # gate + model + recomputation checks (51)
```

Requires Node.js 22.18+. No install, no network, stdlib only, deterministic
(two runs write byte-identical output).

## Layout

- `main.ts` — reads `/input/snapshot.json`, writes `board.json`, `data.js`,
  copies `dashboard/` + `screenshots/`, writes `dossier.json`.
- `lib/model.ts` — the radar-4 model, mechanism reasons/risks, farm plans,
  board builder.
- `vendor/makefun-board.ts` — make.fun's dossier library, unmodified from the kit.
- `dashboard/` — static page (index.html, app.css, app.js; 62,288 bytes
  total, no network): top-picks hero, slope chart, movers strip,
  sortable/filterable board with rank deltas, peer tiers and driver tags,
  per-protocol detail (seven-factor waterfall, band, reasons, risks, peer
  evidence, farm plan), live-peer view grouped by category.
- `screenshots/` — 4 real captures of the dashboard (board, detail,
  filtered, live peers).
- `check.mjs` — the validation script; `VALIDATION.md` — its results.

## Status

Entry for make.fun's [token-radar-01 bounty](https://make.fun/bounty/token-radar-01). See `VALIDATION.md` for the local check results.
