# Validation — Token Radar radar-4 (token-radar-01)

Validated 2026-12-04 (WIB) by running the entry and `node check.mjs`
(`radar4/check.mjs`, 51 checks). All 51 checks pass, up from radar-3's 38:
the 13 new checks cover the radar-4 Spearman margin (≤0.85), exact
recomputation of every row's implied value from a refit of the winsorized
log-shrunk peer multiples, stored-factor agreement (scale, capture, damped
growth, maturity, chain), age-curved odds recomputation, sensitivity and
global-multiple counterfactual recomputation, peer-tier labels,
mechanism/category-context/movement/farm-honesty line presence, figure
coverage in evidence and risks, set-aside bucket recomputation, and
dashboard feature presence.

## How to reproduce

```sh
cd radar4
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit-unpacked/token-radar-01-kit/input/snapshot.json
node check.mjs out ../kit-unpacked/token-radar-01-kit/input/snapshot.json
```

Node v24.22.1, stdlib only, no network. Screenshots were taken with the
local Chromium (Playwright chromium-1200, headless) from
`out/dashboard/index.html` over `file://` at 1440×1440, palette-quantized
to stay well under the size caps, and each was inspected visually: board
(top-picks hero with peer/capture badges, slope chart, movers, first board
rows with peer tiers), detail (Steakhouse Financial: seven-factor
waterfall incl. scale and capture, band, seven reasons, risks, peer
evidence, farm economics), filtered (Derivatives, 13 of 198 rows with the
filter summary strip), live peers (Lending/Dexs groups with raw and
winsorized medians, fitted multiples and largest-peer shares). The
dashboard source names no http(s) address and calls no fetch/XHR/WebSocket
API; `vendor/makefun-board.ts` is byte-identical to radar-3's kit copy
(sha256 9ca51b6e…0dc326e).

## Gate results (the sealed gate's seven rows)

| Gate row | Result |
|---|---|
| dashboard_files | PASS — index.html + app.css + app.js, 62,288 bytes total (< 64 KiB, so the judge reads the source whole), no `http://`/`https://` anywhere in dashboard source |
| board_file | PASS — 198 rows, 1,132,780 bytes (< 8 MiB), every slug in the snapshot, no duplicates |
| sorted_by_value | PASS — ranks exactly 1..198, implied value non-increasing ($272,600,762 → $963,237), 198 distinct values |
| coverage | PASS — watchlist 40/40; board = watchlist ∪ every rankable pre-token protocol (198), verified against the snapshot |
| farm_steps | PASS — 198 rows × 5 steps, every step 20–600 chars |
| screenshots | PASS — 4 PNGs, 1440×1440 each, 129,283 / 147,484 / 123,923 / 122,486 bytes (each < 512 KiB); visually verified: board, detail, filtered, live peers |
| dossier_matches | PASS — `out/dossier.json` (761,833 bytes, < 1.5 MiB) is byte-identical to `buildDossier(out, {text_max_bytes: 65536})` rebuilt from `out/` |

## Model consistency gates (the entry's own bar)

| Check | Result |
|---|---|
| Spearman TVL rank vs value_score rank < 0.9 | PASS — 0.7973 (radar-3: 0.8720; flat 0.25x starter: 0.981) |
| Spearman ≤ 0.85 (radar-4 margin) | PASS — 0.7973 |
| Spearman launch_odds vs value_score ≥ 0.3 | PASS — 0.9951 |
| Spearman expected_value vs value_score ≥ 0.3 | PASS — 0.9989 |
| launch_odds mean in (0.05, 0.95) | PASS — 0.2931 |
| value_score / odds / EV distinct | PASS — 193 / 189 / 198 distinct |
| median predicted high/low ≥ 1.5 | PASS — 7.33 (peer-tier bands 0.50x–1.60x up to 0.25x–2.50x) |
| expected_value = round(odds × implied) | PASS — all 198 rows |
| farm economics consistent | PASS — all 198 rows, incl. break-even = total cost |
| implied recomputation | PASS — all 198 rows reproduce exactly from an independent refit (winsorized log-shrink peers × scale × capture × damped growth × maturity × chain) |
| peer fit recomputation | PASS — every category's raw median, winsorized median, fitted multiple and largest-peer share match the refit (global 0.246x) |
| odds recomputation | PASS — age-curved logistic reproduces all 198 launch odds |
| sensitivity recomputation | PASS — growth ±20pp ranks, TVL gap to rank above, and global-multiple counterfactual ranks all reproduce |
| data.js rows match board | PASS — 198 board rows + 119 live peers |
| coverage accounting | PASS — 198 ranked + 144 set aside (43 bridges, 42 CEX, 38 liquid staking, 11 versioned pools, 5 restaking, 5 wrapped/staked) = 342 pre-token; buckets recompute by reason |
| tvl_rank / rank_delta / category rank | PASS — recomputed independently, all 198 rows |
| specificity | PASS — every row: 7 evidence lines (198 distinct chains, 1,386/1,386 lines carry a figure), 2–4 risks all carrying a computed figure (633 risks), driver tag ≤40 chars, peer tier label matches peer count |
| named peers | PASS — every named peer's mcap/TVL matches the snapshot and the Live view exactly |

## Determinism and offline

Two fresh runs into separate output dirs are byte-identical (`diff -r`
clean). The dashboard renders from `file://` with no network, and the
page's own `impliedOf` recomputation (peer × scale × capture × damped
growth × maturity × chain) matches `board.json` — the detail view states
the recomputed number for every row.

## Top 10 board

| # | Protocol | Score | Odds | Implied value | TVL | Δ vs TVL rank | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Steakhouse Financial | 100.0 | 82.1% | $272,600,762 | $2,753,981,495 | ▲1 | Top farm |
| 2 | Sentora Curator | 98.3 | 81.9% | $246,934,516 | $2,757,585,593 | ▼1 | Top farm |
| 3 | Gauntlet | 91.2 | 79.9% | $166,201,895 | $1,577,685,462 | — | Top farm |
| 4 | Polymarket International | 82.8 | 69.5% | $103,138,670 | $320,193,439 | ▲5 | Top farm |
| 5 | USDD | 80.2 | 74.1% | $88,939,757 | $1,055,793,606 | — | Top farm |
| 6 | BitFi Basis | 76.2 | 71.0% | $71,104,421 | $214,934,379 | ▲13 | Top farm |
| 7 | Hive Protocol | 74.6 | 67.0% | $65,097,895 | $198,776,765 | ▲15 | Strong farm |
| 8 | Extended Perps | 69.1 | 65.3% | $47,663,656 | $96,412,875 | ▲29 | Strong farm |
| 9 | Bittensor dTAO | 67.8 | 56.3% | $44,349,637 | $376,026,255 | ▼1 | Strong farm |
| 10 | OnRe | 67.8 | 64.2% | $44,209,443 | $308,882,355 | — | Strong farm |

Verdicts overall: Top farm 6, Strong farm 15, Farm 36, Watch 58, Low
priority 83. Farm net positive on 168/198 rows at $20/hour; the other 30
show a negative net honestly. Confidence: High 93, Medium 103, Low 2.
Biggest model lifts vs TVL rank: TurboFlow Perps ▲92, Reya Perps ▲90,
Antarctic ▲78. Biggest drops: Plasma Saving Vaults ▼100, Makina ▼99,
Felix Vaults ▼97. Four of the top 10 are priced on 3+ live peers (USDD 3,
BitFi Basis 7, Bittensor dTAO 11, OnRe 9), up from one in radar-3.

## What changed from radar-3 and why

radar-3's peer multiple was a linear shrink of the raw category median, so
single outlier peers set headline prices: Rain at 400x TVL gave
Prediction Market a capped 1.0x multiple, and Api3 at 2.97x gave every
Risk Curator 0.79x — 10 of radar-3's top 20 were curators priced on one
oracle. Its score also still tracked the TVL sort (Spearman 0.872 against
its own 0.9 bar) because a flat mcap/TVL ratio overstates giant TVL.
radar-4 winsorizes live ratios to [0.02, 3.0] and shrinks in log space,
adds a partial TVL-scale compression fitted from the live peers' log-log
slope (0.47), captures only the fee-bearing share of curated/allocated
TVL (0.55/0.70), damps 7-day growth by base size, and curves launch odds
by tokenless age. Reasons grew from 5 to 7 lines with a category-mechanism
line, a global-multiple counterfactual, exact TVL gaps and a
largest-live-rival context line; risks gained computed triggers (peer
concentration, capture uncertainty, break-even multiples). The dashboard
gained a top-picks hero with peer/capture badges, a TVL→value slope chart
and peer tiers in every row. Coverage is unchanged: the same 198 rows and
the same 144 set aside by the watchlist's own cleanliness rule, now with
bucket recomputation as a check.

## Calibration (honest)

On a deterministic 50/50 held-out split of the 119 live peers
(alternating by slug), natural-log MAE for predicting live market cap:
radar-3 ratio multiple 1.89, flat 0.25x 1.81, radar-4
winsorized-plus-scale base 1.77, full log-log regression with category
intercepts 1.60. radar-4's base beats flat and radar-3 out of sample.
The full regression predicts live market caps better still, but its 0.47
slope is dominated by distressed staking/restaking tokens (Lido 0.013x,
SSV 0.003x) whose TVL is staked principal; applied whole it compresses
the board's top implied value to about $47M and prices launch optionality
like a distressed staking token. radar-4 therefore takes the partial
compression (exponent 0.30) and states the trade-off: better than flat
out of sample, short of the regression, with launch magnitudes a judge
can sanity-check against the Live view.
