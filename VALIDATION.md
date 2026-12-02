# Validation — Token Radar radar-3 (token-radar-01)

Validated 2026-12-02 (WIB) by running the entry and `node check.mjs`
(`entry/check.mjs`, 38 checks). All 38 checks pass, up from radar-2's 27:
the 11 new checks cover board completeness, coverage accounting, TVL-rank
deltas, category ranks, peer-tier bands, per-row specificity (5 reasons,
2–4 risks, driver tag), sensitivity monotonicity, named-peer accuracy and
break-even arithmetic.

## How to reproduce

```sh
cd entry
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit-unpacked/token-radar-01-kit/input/snapshot.json
node check.mjs out ../kit-unpacked/token-radar-01-kit/input/snapshot.json
```

Node v24.22.1, stdlib only, no network. Screenshots were taken with the
local Chromium (Playwright chromium-1200, headless) from
`out/dashboard/index.html` over `file://` at 1440×900, and each was
inspected visually: board (8 rows with rank deltas and driver tags),
detail (Steakhouse Financial: waterfall, band, reasons, risks), filtered
(Risk Curators, 34 of 198 rows with the filter summary strip), live peers
(Lending group with fitted multiples). Offline proof: the board also
rendered inside a network namespace with no network at all
(`unshare -rn` + headless Chromium, screenshot written), and the dashboard
source names no http(s) address and calls no fetch/XHR/WebSocket API.

## Gate results (the sealed gate's seven rows)

| Gate row | Result |
|---|---|
| dashboard_files | PASS — index.html + app.css + app.js, 51,545 bytes total (< 64 KiB, so the judge reads the source whole), no `http://`/`https://` anywhere in dashboard source |
| board_file | PASS — 198 rows, 838,871 bytes (< 8 MiB), every slug in the snapshot, no duplicates |
| sorted_by_value | PASS — ranks exactly 1..198, implied value non-increasing ($1,886,714,127 → $749,907), 198 distinct values |
| coverage | PASS — watchlist 40/40; board = watchlist ∪ every rankable pre-token protocol (198), verified against the snapshot |
| farm_steps | PASS — 198 rows × 5 steps, every step 20–600 chars |
| screenshots | PASS — 4 PNGs, 1440×900 each, 224,735 / 248,642 / 218,793 / 195,571 bytes (each < 512 KiB); visually verified: board, detail, filtered, live peers |
| dossier_matches | PASS — `out/dossier.json` (1,236,973 bytes, < 1.5 MiB) is byte-identical to `buildDossier(out, {text_max_bytes: 65536})` rebuilt from `out/` |

## Model consistency gates (the entry's own bar)

| Check | Result |
|---|---|
| Spearman TVL rank vs value_score rank < 0.9 | PASS — 0.8720 (flat 0.25x starter: 0.981, i.e. a TVL sort) |
| Spearman launch_odds vs value_score ≥ 0.3 | PASS — 0.9955 |
| Spearman expected_value vs value_score ≥ 0.3 | PASS — 0.9996 |
| launch_odds mean in (0.05, 0.95) | PASS — 0.2507 |
| value_score / odds / EV distinct | PASS — 198 / 193 / 198 distinct |
| median predicted high/low ≥ 1.5 | PASS — 7.33 (peer-tier bands 0.50x–1.60x up to 0.25x–2.50x) |
| expected_value = round(odds × implied) | PASS — all 198 rows |
| farm economics consistent | PASS — all 198 rows, incl. break-even = total cost |
| data.js rows match board | PASS — 198 board rows + 119 live peers |
| coverage accounting | PASS — 198 ranked + 144 set aside (43 bridges, 42 CEX, 38 liquid staking, 11 versioned pools, 5 restaking, 5 wrapped/staked) = 342 pre-token |
| tvl_rank / rank_delta / category rank | PASS — recomputed independently, all 198 rows |
| specificity | PASS — every row: 5 evidence lines (198 distinct chains), 2–4 risks ≥40 chars, driver tag ≤40 chars |
| sensitivity | PASS — growth ±20pp ranks in 1..198 and monotone for every row |
| named peers | PASS — every named peer's mcap/TVL matches the snapshot and the Live view exactly |

## Determinism and offline

Two fresh runs into separate output dirs are byte-identical (`diff -r`
clean). The dashboard renders from `file://` with no network namespace
available at all, and an independent recomputation of every row's implied
value from `data.js` fields matches `board.json` on all 198 rows.

## Top 10 board

| # | Protocol | Score | Odds | Implied value | TVL | Δ vs TVL rank | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Steakhouse Financial | 100.0 | 82.1% | $1,886,714,127 | $2,753,981,495 | ▲1 | Top farm |
| 2 | Sentora Curator | 99.0 | 82.1% | $1,745,548,671 | $2,757,585,593 | ▼1 | Top farm |
| 3 | Gauntlet | 93.5 | 80.7% | $1,133,572,048 | $1,577,685,462 | — | Top farm |
| 4 | Polymarket International | 77.3 | 72.3% | $318,461,673 | $320,193,439 | ▲5 | Top farm |
| 5 | Nonce Capital | 73.9 | 69.3% | $245,149,289 | $513,783,671 | ▲1 | Strong farm |
| 6 | Veda | 73.2 | 68.8% | $230,921,637 | $1,563,415,482 | ▼2 | Strong farm |
| 7 | USDD | 70.7 | 66.9% | $190,457,812 | $1,055,793,606 | ▼2 | Strong farm |
| 8 | RockawayX | 69.3 | 65.6% | $171,064,234 | $292,506,628 | ▲3 | Strong farm |
| 9 | Hyperithm | 67.6 | 63.9% | $149,644,486 | $221,638,535 | ▲8 | Strong farm |
| 10 | Hive Protocol | 67.0 | 62.9% | $141,925,406 | $198,776,765 | ▲12 | Strong farm |

Verdicts overall: Top farm 4, Strong farm 10, Farm 24, Watch 47, Low
priority 113. Farm net positive on 152/198 rows at $20/hour; the other 46
show a negative net honestly. Confidence: High 93, Medium 103, Low 2.
Biggest model lifts vs TVL rank: Predict Fun ▲78, TurboFlow Perps ▲75,
Reya Perps ▲68. Biggest drops: Agua ▼55, Avant avETH ▼49.

## What changed from radar-2 and why

radar-2 ranked the watchlist plus rankable protocols *below* the $50M
floor, silently dropping 20 rankable pre-token protocols *above* the floor
(Sentora Curator at $2.76B TVL, Polymarket International, Figure Markets
Prime, Mellow Core, CIAN Yield Layer, Defi Saver, Theo thUSD and 13 more).
radar-3 ranks all 198 rankable pre-token protocols and accounts for the
144 set aside by reason. Reasons moved from a 4-line template to 5
board-measured lines (category rank, lift/drag vs medians, named peers,
gap to the rank above, farm honesty) plus 2–4 figure-fired risks; the
predicted band now widens as peer evidence thins. The board gained rank
deltas, driver tags, confidence dots, log-scaled bars and a movers strip;
the detail gained a factor waterfall, a band strip with peer dots,
what-moves-this-rank sensitivity and a peer-evidence table; the Live view
now lists all 119 peers grouped by category with fitted multiples, and a
fourth screenshot shows it.

## Calibration (honest)

Unchanged from radar-2: a 50/50 held-out split of live-token protocols
gives logMAE 1.91 for the shrunk peer multiple vs 1.83 for the flat 0.25x —
the peer prior does **not** beat flat at predicting market cap out of
sample. It is kept with strong shrinkage (n/(n+4)) and a [0.03, 1.0] cap
because its job is differentiation, not point prediction, and radar-3 now
prices that fragility into the band and confidence grade instead of hiding
it: the Risk Curators multiple (0.7917x) rests on a single live peer
(Api3, 2.97x raw) and drives ranks 1–3, which the detail view states
plainly with the widest band on the board.
