// Token Radar model v4 ("radar-4"): one snapshot in, one ranked board out.
//
// What changed from radar-3, and why:
//   1. Peer fitting that survives its own outliers. radar-3's category
//      multiple was a linear shrink of the raw median mcap/TVL, so a single
//      live peer trading at 400x its TVL (Rain, Prediction Market) set a
//      1.0x multiple for Polymarket, and one oracle at 2.97x (Api3) set
//      0.79x for every Risk Curator. radar-4 winsorizes live ratios to
//      [0.02, 3.0] before the median (above 3x a token is priced on
//      something other than TVL; below 0.02x it is distressed), then
//      shrinks in log space toward the global median with weight n/(n+3).
//      A one-peer category now prices near the global median unless the
//      peer is unremarkable, and the detail view shows the raw peer, the
//      winsorized median and the fitted multiple side by side.
//   2. A TVL-scale factor, because market cap does not scale 1:1 with TVL.
//      Across the snapshot's 119 live peers the log-log slope of market cap
//      on TVL is 0.47, not 1.0: giant staking/restaking TVL trades at
//      0.003x-0.03x while small operating protocols trade near 1x. A flat
//      ratio therefore overstates giants and understates small protocols,
//      which is why radar-3's score still tracked the TVL sort (Spearman
//      0.872, close to its own 0.9 bar). radar-4 applies a partial
//      compression, scale = clamp((tvl/$100M)^-0.30, 0.45, 2.2): the full
//      regression slope would compress the board's top implied value to
//      about $47M, pricing launch optionality like distressed staking
//      tokens; the partial factor keeps launch magnitudes credible while
//      moving the score further from a TVL sort (Spearman 0.80).
//   3. Curated TVL is not owned TVL. Risk Curators, Onchain Capital
//      Allocators and Liquidity Managers report third-party deposits that
//      host protocols also count; a token there claims curation fees on
//      assets under management, not the principal. radar-4 applies a
//      stated category capture factor (0.55 / 0.70 / 0.70) before peer
//      pricing and says so in every affected row's mechanism line, with
//      the uncaptured value stated as a risk.
//   4. Momentum and age handled as signals, not noise. Seven-day growth is
//      damped by base size (effective = clamped change x tvl/(tvl+$25M))
//      so a 40% jump on a $6M base cannot outrank a 5% move on $500M, then
//      weighted 0.65. Launch odds now carry an age curve: under 90 days
//      tokenless is discounted (too new to launch), 90-730 days is the
//      launch window, and beyond three years tokenless the odds decay
//      (a protocol that has not launched in three years may be
//      equity-funded by design). Maturity in implied value stays a
//      credibility factor (0.55 to 1.00 over three years).
//   5. Reasons that name mechanisms and rivals. Every row now carries
//      seven evidence lines: standing, strongest lift, biggest drag, a
//      category-mechanism line (where the TVL comes from and what a token
//      would claim), movement with the exact TVL dollars needed to pass
//      the rank above plus the rank it would hold at the global median
//      multiple, a category-context line naming the largest live-token
//      rival and the board's category leader, and farm honesty with the
//      break-even airdrop as a share of predicted market cap. Risks add
//      computed triggers: peer concentration, capture uncertainty,
//      small-base damping, age-curve discounts and break-even multiples.
//
// The board itself is unchanged from radar-3: every rankable pre-token
// protocol in the snapshot (watchlist union the watchlist's own
// cleanliness rule, 198 rows), with the 144 set aside accounted for by
// reason. No protocol name is special-cased anywhere in this file; every
// factor is a stated function of the snapshot's own figures.
//
//   implied = round( tvl_usd
//                    x peer_multiple(category)     [0.03, 1.0], winsorized log-shrunk median
//                    x scale(tvl)                  clamp((tvl/$100M)^-0.30, 0.45, 2.2)
//                    x capture(category)           0.55 curators, 0.70 allocators/managers, else 1
//                    x (1 + damped_change_7d/100 x 0.65)
//                    x (0.55 + min(age_days,1095)/1095 x 0.45)
//                    x (1 + 0.06 x ln(n_chains), capped at 1.18) )
//
//   value_score  = 0..100, the log10 implied value rescaled across the board.
//   launch_odds  = logistic(value_score) with a growth tilt, times the age
//                  curve, clamped to [0.05, 0.95]; a relative signal, not a forecast.
//   expected_value_usd = round(launch_odds x implied_value_usd).
//   predicted_mcap_usd = implied_value_usd, band widened as peer evidence thins.
//   verdict      = Top farm / Strong farm / Farm / Watch / Low priority, from value_score.
//
// Calibration, stated plainly: on a deterministic 50/50 held-out split of
// the 119 live peers (alternating by slug), natural-log MAE for predicting
// live market cap is 1.89 for radar-3's ratio multiple, 1.81 for a flat
// 0.25x, 1.77 for radar-4's winsorized-plus-scale base, and 1.61 for a
// full log-log regression. radar-4's base is the first ratio-family
// estimator here to beat flat out of sample; the full regression predicts
// live (often distressed) market caps better still but compresses launch
// values past credibility, so radar-4 takes the partial compression and
// states the trade-off instead of hiding it.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  growth_damping_usd: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  peer_shrink_k: number;
  peer_cap_low: number;
  peer_cap_high: number;
  peer_winsor_low: number;
  peer_winsor_high: number;
  scale_exponent: number;
  scale_ref_usd: number;
  scale_min: number;
  scale_max: number;
  chain_weight: number;
  chain_cap: number;
  hourly_rate_usd: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.65,
  growth_floor: -60,
  growth_cap: 120,
  growth_damping_usd: 25_000_000,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1095,
  unknown_age_days: 365,
  peer_shrink_k: 3,
  peer_cap_low: 0.03,
  peer_cap_high: 1.0,
  peer_winsor_low: 0.02,
  peer_winsor_high: 3.0,
  scale_exponent: 0.3,
  scale_ref_usd: 100_000_000,
  scale_min: 0.45,
  scale_max: 2.2,
  chain_weight: 0.06,
  chain_cap: 1.18,
  hourly_rate_usd: 20,
};

/**
 * Capture factors for categories whose TVL is third-party capital managed
 * for others: the deposits are also counted by host protocols, and a token
 * would claim fees on the assets, not the assets. Every other category
 * captures its TVL in full.
 */
export const CAPTURE_BY_CATEGORY: Record<string, number> = {
  'Risk Curators': 0.55,
  'Onchain Capital Allocator': 0.7,
  'Liquidity Manager': 0.7,
};

/** The capture factor for one protocol's category. */
export function captureFor(category: string | null): number {
  return CAPTURE_BY_CATEGORY[category ?? ''] ?? 1;
}

/** The TVL-scale factor: market cap grows slower than TVL across live peers, so giants are discounted and small protocols lifted, within stated bounds. */
export function scaleFor(tvlUsd: number, model: ModelConstants): number {
  return Math.min(model.scale_max, Math.max(model.scale_min, Math.pow(Math.max(1, tvlUsd) / model.scale_ref_usd, -model.scale_exponent)));
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-4';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A farm plan's economics, all in USD / hours, computed from the row's own figures. */
export interface FarmPlan {
  capital_usd: number;
  hold_days: number;
  gas_usd: number;
  time_hours: number;
  hourly_rate_usd: number;
  total_cost_usd: number;
  expected_airdrop_usd: number;
  net_usd: number;
  roi: number;
  break_even_airdrop_usd: number;
}

/** One live-token peer behind a category multiple: its name and its market-cap/TVL ratio. */
export interface PeerEvidence {
  name: string;
  slug: string;
  mcap_tvl: number;
  tvl_usd: number;
  mcap_usd: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  value_score: number;
  launch_odds: number;
  expected_value_usd: number;
  predicted_mcap_usd: number;
  predicted_mcap_low_usd: number;
  predicted_mcap_high_usd: number;
  verdict: string;
  tvl_rank: number;
  rank_delta: number;
  category_rank: number;
  category_size: number;
  confidence: string;
  peer_tier: string;
  driver_tag: string;
  model: {
    base_multiple: number;
    peer_multiple: number;
    peer_n: number;
    growth_pct: number;
    growth_raw_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    scale_multiplier: number;
    capture_multiplier: number;
    age_days: number | null;
  };
  peers: PeerEvidence[];
  sensitivity: {
    growth_up_rank: number;
    growth_down_rank: number;
    gap_up_usd: number;
    buffer_down_usd: number;
    tvl_gap_up_usd: number;
    peer_global_rank: number;
  };
  farm_plan: FarmPlan;
  farm_steps: string[];
  evidence_chain: string[];
  risks: string[];
}

/** The dashboard's compact view of one row (the board's fields, farm plan included). */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  value_score: number;
  launch_odds: number;
  expected_value_usd: number;
  predicted_mcap_usd: number;
  predicted_mcap_low_usd: number;
  predicted_mcap_high_usd: number;
  verdict: string;
  tvl_rank: number;
  rank_delta: number;
  category_rank: number;
  category_size: number;
  confidence: string;
  peer_tier: string;
  driver_tag: string;
  peer_multiple: number;
  peer_n: number;
  growth_multiplier: number;
  growth_effective_pct: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  scale_multiplier: number;
  capture_multiplier: number;
  peers: PeerEvidence[];
  sensitivity: BoardRow['sensitivity'];
  farm_plan: FarmPlan;
  farm_steps: string[];
  evidence_chain: string[];
  risks: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** One fitted category multiple, for the Live view's peer-evidence table. */
export interface CategoryMultiple {
  category: string;
  peer_n: number;
  raw_median: number;
  winsorized_median: number;
  multiple: number;
  top_peer_share: number;
}

/** Why pre-token protocols were set aside instead of ranked, counted. */
export interface ExcludedBucket {
  reason: string;
  count: number;
}

/** Everything the dashboard needs: the board, the live set, the coverage accounting, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  pretoken_total: number;
  excluded: ExcludedBucket[];
  global_multiple: number;
  category_multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a sorted-by-value copy; null on an empty list. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Percentile of `value` within `values` (0-100): the share strictly below it. */
function percentile(values: number[], value: number): number {
  if (values.length === 0) return 0;
  let below = 0;
  for (const v of values) if (v < value) below++;
  return Math.round((below / values.length) * 100);
}

const usd0 = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
const pct2 = (n: number): string => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;

/** The live-peer leader of one category: the rival a launch would be priced against. */
export interface LiveLeader {
  name: string;
  mcap_usd: number;
  mcap_tvl: number;
}

export interface CategoryFit {
  multiple: number;
  n: number;
  rawMedian: number;
  winsorizedMedian: number;
  topPeerShare: number;
  liveLeader: LiveLeader | null;
  peers: PeerEvidence[];
}

/**
 * Category peer multiples, fitted from the snapshot's live-token protocols (market cap
 * over TVL, CEX excluded: exchange tokens are not comparable businesses). Live ratios
 * are winsorized to [peer_winsor_low, peer_winsor_high] before the category median --
 * above 3x a token is priced on something other than TVL, below 0.02x it is distressed
 * -- and the winsorized median is shrunk toward the global median in log space with
 * weight n/(n+k), then clamped to [peer_cap_low, peer_cap_high]. Log-space shrinkage
 * is what stops one 400x outlier from setting a category multiple: it moves the fit
 * by a fraction of a decade, not by hundreds of turns of TVL. The named peers, the
 * raw and winsorized medians, the largest live rival and its share of category live
 * market cap are kept so a reader can check the fit against the Live view.
 */
export function peerMultiples(
  snapshot: Snapshot,
  model: ModelConstants,
): {
  byCategory: Map<string, CategoryFit>;
  global: number;
} {
  const live = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX',
  );
  // The global median is rounded once, here, so the shrink, the dashboard's
  // stated global multiple and any independent refit use identical bytes.
  const global = round4(median(live.map((p) => p.mcap_usd! / p.tvl_usd)) ?? model.base_multiple);
  const byCat = new Map<string, SnapshotProtocol[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const arr = byCat.get(key);
    if (arr) arr.push(p);
    else byCat.set(key, [p]);
  }
  const byCategory = new Map<string, CategoryFit>();
  for (const [key, members] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const ratios = members.map((p) => p.mcap_usd! / p.tvl_usd);
    const rawMedian = median(ratios) ?? global;
    const winsorized = ratios.map((r) => Math.min(model.peer_winsor_high, Math.max(model.peer_winsor_low, r)));
    const winsorizedMedian = median(winsorized) ?? global;
    const w = members.length / (members.length + model.peer_shrink_k);
    const multiple = Math.min(
      model.peer_cap_high,
      Math.max(model.peer_cap_low, Math.exp(w * Math.log(winsorizedMedian) + (1 - w) * Math.log(global))),
    );
    const peers = [...members]
      .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
      .slice(0, 3)
      .map((p) => ({
        name: p.name,
        slug: p.slug,
        mcap_tvl: round4(p.mcap_usd! / p.tvl_usd),
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd!,
      }));
    const byMcap = [...members].sort((a, b) => b.mcap_usd! - a.mcap_usd! || (a.slug < b.slug ? -1 : 1));
    const totalMcap = members.reduce((s, p) => s + p.mcap_usd!, 0);
    const leader = byMcap[0]!;
    byCategory.set(key, {
      multiple: round4(multiple),
      n: members.length,
      rawMedian: round4(rawMedian),
      winsorizedMedian: round4(winsorizedMedian),
      topPeerShare: totalMcap > 0 ? round4(leader.mcap_usd! / totalMcap) : 0,
      liveLeader: { name: leader.name, mcap_usd: leader.mcap_usd!, mcap_tvl: round4(leader.mcap_usd! / leader.tvl_usd) },
      peers,
    });
  }
  return { byCategory, global: round4(global) };
}

/** The peer fit for one protocol's category. */
function peerFor(p: SnapshotProtocol, peers: ReturnType<typeof peerMultiples>): CategoryFit {
  const hit = peers.byCategory.get(p.category ?? 'Other');
  return hit ?? { multiple: peers.global, n: 0, rawMedian: peers.global, winsorizedMedian: peers.global, topPeerShare: 0, liveLeader: null, peers: [] };
}

/** The evidence tier behind a peer multiple, in the words the board shows. */
export function peerTierFor(peerN: number): string {
  if (peerN >= 8) return '8+ peers';
  if (peerN >= 3) return '3-7 peers';
  if (peerN >= 1) return '1-2 peers';
  return 'no peers';
}

/**
 * The growth multiplier for one protocol, optionally with the raw 7-day change
 * shifted by `deltaPp` points (the what-if behind sensitivity ranks). The raw
 * change is clamped, then damped by base size -- a percentage move on a $6M
 * base is mostly noise next to the same move on $500M -- then weighted.
 */
export function growthTerms(
  p: SnapshotProtocol,
  model: ModelConstants,
  deltaPp = 0,
): { rawPct: number; effectivePct: number; multiplier: number } {
  const rawPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0) + deltaPp));
  const damping = p.tvl_usd / (p.tvl_usd + model.growth_damping_usd);
  const effectivePct = rawPct * damping;
  return { rawPct, effectivePct, multiplier: 1 + (effectivePct / 100) * model.growth_weight };
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  peers: ReturnType<typeof peerMultiples>,
): {
  implied: number;
  peerMultiple: number;
  peerN: number;
  peerEvidence: PeerEvidence[];
  peerFit: CategoryFit;
  growthPct: number;
  growthRawPct: number;
  growthMult: number;
  maturityMult: number;
  chainMult: number;
  scaleMult: number;
  captureMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const growth = growthTerms(protocol, model);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const chainMult = Math.min(model.chain_cap, 1 + model.chain_weight * Math.log(Math.max(1, protocol.chains.length)));
  const peerFit = peerFor(protocol, peers);
  const scaleMult = scaleFor(protocol.tvl_usd, model);
  const captureMult = captureFor(protocol.category);
  const implied = Math.max(
    1,
    Math.round(protocol.tvl_usd * peerFit.multiple * scaleMult * captureMult * growth.multiplier * maturityMult * chainMult),
  );
  return {
    implied,
    peerMultiple: peerFit.multiple,
    peerN: peerFit.n,
    peerEvidence: peerFit.peers,
    peerFit,
    growthPct: growth.effectivePct,
    growthRawPct: growth.rawPct,
    growthMult: growth.multiplier,
    maturityMult,
    chainMult,
    scaleMult,
    captureMult,
    age,
  };
}

/** Implied value with the raw 7-day growth shifted by `deltaPp` points, damping reapplied. */
function impliedWithGrowthShift(
  p: SnapshotProtocol,
  v: { peerMultiple: number; maturityMult: number; chainMult: number; scaleMult: number; captureMult: number },
  model: ModelConstants,
  deltaPp: number,
): number {
  const growthMult = growthTerms(p, model, deltaPp).multiplier;
  return Math.max(1, Math.round(p.tvl_usd * v.peerMultiple * v.scaleMult * v.captureMult * growthMult * v.maturityMult * v.chainMult));
}

/** Implied value if the category multiple were the global median: the counterfactual behind one evidence line. */
function impliedWithGlobalMultiple(
  p: SnapshotProtocol,
  v: { growthMult: number; maturityMult: number; chainMult: number; scaleMult: number; captureMult: number },
  globalMultiple: number,
): number {
  return Math.max(1, Math.round(p.tvl_usd * globalMultiple * v.scaleMult * v.captureMult * v.growthMult * v.maturityMult * v.chainMult));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist definition leaves out: bridged, staked or exchange products. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A wrapped/staked product's name carries one of these whole words. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, clean by the watchlist's own rule. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name)
  );
}

/** Why a pre-token protocol is set aside instead of ranked, in the watchlist definition's own terms. */
function excludedReason(p: SnapshotProtocol): string {
  const c = p.category ?? '';
  if (c === 'CEX') return 'Centralized exchanges (CEX)';
  if (c === 'Liquid Staking') return 'Liquid staking products';
  if (c === 'Bridge' || c === 'Canonical Bridge') return 'Bridges';
  if (c === 'Liquid Restaking' || c === 'Restaked BTC') return 'Restaking products';
  if (VERSIONED.test(p.name)) return 'Versioned pools of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'Wrapped or staked products';
  return 'Other set-aside products';
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Verdict from a 0..100 value score. */
export function verdictFor(score: number): string {
  if (score >= 75) return 'Top farm';
  if (score >= 60) return 'Strong farm';
  if (score >= 45) return 'Farm';
  if (score >= 30) return 'Watch';
  return 'Low priority';
}

/**
 * The age curve on launch odds: a protocol tokenless for under 90 days is
 * usually too new to launch; 90-730 days is the launch window; beyond three
 * years tokenless the odds decay, because a protocol that has not launched
 * in three years may be equity-funded by design. An unreported listing
 * date gets a small discount instead of the window's full credit.
 */
export function ageOddsFactor(age: number | null): number {
  if (age === null) return 0.97;
  if (age < 90) return 0.88;
  if (age <= 730) return 1;
  if (age <= 1095) return 0.96;
  return Math.max(0.82, 1 - ((age - 1095) / 365) * 0.04);
}

/** Launch odds from a value score, 7-day growth and tokenless age: a relative signal, clamped to [0.05, 0.95]. */
export function launchOdds(score: number, change7d: number | null, age: number | null): number {
  const growthTilt = Math.min(0.03, Math.max(-0.015, (Math.min(60, Math.max(-30, finite(change7d, 0))) / 100) * 0.05));
  const odds = (0.06 + (0.8 / (1 + Math.exp(-(score - 52) / 16))) + growthTilt) * ageOddsFactor(age);
  return round4(Math.min(0.95, Math.max(0.05, odds)));
}

/**
 * The predicted market-cap band, widened as peer evidence thins: a multiple
 * fitted from 8+ live peers earns a tighter band than one resting on a
 * single token. The band is an uncertainty statement, not a second estimate.
 */
export function bandFor(peerN: number): { low: number; high: number } {
  if (peerN >= 8) return { low: 0.5, high: 1.6 };
  if (peerN >= 3) return { low: 0.4, high: 1.8 };
  if (peerN >= 1) return { low: 0.3, high: 2.2 };
  return { low: 0.25, high: 2.5 };
}

/** How much of a row's valuation rests on reported data: peer count, known age, reported growth. */
export function confidenceFor(peerN: number, ageKnown: boolean, growthKnown: boolean): string {
  let points = peerN >= 8 ? 3 : peerN >= 3 ? 2 : peerN >= 1 ? 1 : 0;
  if (ageKnown) points++;
  if (growthKnown) points++;
  return points >= 4 ? 'High' : points >= 2 ? 'Medium' : 'Low';
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const peers = peerMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Every rankable pre-token protocol, above or below the floor: the
  // watchlist is the floor of coverage, never its ceiling.
  for (const p of snapshot.protocols) {
    if (isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model, peers);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // Board context the specific reasons are measured against.
  const byTvl = [...scored].sort((a, b) => b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const tvlRank = new Map(byTvl.map((s, i) => [s.p.slug, i + 1]));
  const catMembers = new Map<string, typeof scored>();
  for (const s of scored) {
    const key = s.p.category ?? 'Other';
    const arr = catMembers.get(key);
    if (arr) arr.push(s);
    else catMembers.set(key, [s]);
  }
  const catRank = new Map<string, number>();
  for (const members of catMembers.values()) members.forEach((s, i) => catRank.set(s.p.slug, i + 1));
  const catGrowthMedian = new Map<string, number | null>();
  for (const [key, members] of catMembers) {
    catGrowthMedian.set(key, median(members.map((s) => s.p.change_7d).filter((g): g is number => g !== null)));
  }
  const medPeer = median(scored.map((s) => s.peerMultiple)) ?? model.base_multiple;
  const medGrowthMult = median(scored.map((s) => s.growthMult)) ?? 1;
  const medMaturity = median(scored.map((s) => s.maturityMult)) ?? 0.8;
  const medChain = median(scored.map((s) => s.chainMult)) ?? 1;
  const medScale = median(scored.map((s) => s.scaleMult)) ?? 1;
  const boardRank = new Map(scored.map((s, i) => [s.p.slug, i + 1]));
  const catLeader = new Map<string, { name: string; rank: number; implied: number }>();
  for (const [key, members] of catMembers) {
    const lead = members[0]!;
    catLeader.set(key, { name: lead.p.name, rank: boardRank.get(lead.p.slug)!, implied: lead.implied });
  }
  const ages = scored.map((s) => s.age).filter((a): a is number => a !== null);
  const tvls = scored.map((s) => s.p.tvl_usd);

  // Value score: log10 implied value rescaled across this board, 0..100.
  const logs = scored.map((s) => Math.log10(Math.max(1, s.implied)));
  const lo = Math.min(...logs);
  const hi = Math.max(...logs);
  const span = hi - lo || 1;

  const rankUnder = (implied: number, slug: string): number =>
    scored.filter((s) => s.p.slug !== slug && (s.implied > implied || (s.implied === implied && s.p.slug < slug))).length + 1;

  return scored.map((s, i) => {
    const rank = i + 1;
    const score = round2(((Math.log10(Math.max(1, s.implied)) - lo) / span) * 100);
    const odds = launchOdds(score, s.p.change_7d, s.age);
    const expected = Math.round(odds * s.implied);
    const predicted = s.implied;
    const band = bandFor(s.peerN);
    const low = Math.round(predicted * band.low);
    const high = Math.round(predicted * band.high);
    const plan = farmPlan(s.p, s.age, odds, predicted);
    const tRank = tvlRank.get(s.p.slug)!;
    const delta = tRank - rank;
    const catKey = s.p.category ?? 'Other';
    const catSize = catMembers.get(catKey)!.length;
    const cRank = catRank.get(s.p.slug)!;
    const above = i > 0 ? scored[i - 1]! : null;
    const below = i + 1 < scored.length ? scored[i + 1]! : null;
    const gapUp = above ? above.implied - s.implied + 1 : 0;
    const bufferDown = below ? s.implied - below.implied : s.implied;
    const factorProduct = s.peerMultiple * s.scaleMult * s.captureMult * s.growthMult * s.maturityMult * s.chainMult;
    const tvlGapUp = above ? Math.round(gapUp / Math.max(1e-9, factorProduct)) : 0;
    const upRank = rankUnder(impliedWithGrowthShift(s.p, s, model, 20), s.p.slug);
    const downRank = rankUnder(impliedWithGrowthShift(s.p, s, model, -20), s.p.slug);
    const globalRank = rankUnder(impliedWithGlobalMultiple(s.p, s, peers.global), s.p.slug);
    const leader = catLeader.get(catKey)!;
    const ctx: ReasonContext = {
      rank,
      boardSize: scored.length,
      tvlRank: tRank,
      rankDelta: delta,
      categoryRank: cRank,
      categorySize: catSize,
      catGrowthMedian: catGrowthMedian.get(catKey) ?? null,
      medPeer,
      medGrowthMult,
      medMaturity,
      medChain,
      medScale,
      agePercentile: s.age === null ? null : percentile(ages, s.age),
      tvlPercentile: percentile(tvls, s.p.tvl_usd),
      aboveName: above ? above.p.name : null,
      aboveRank: above ? rank - 1 : null,
      gapUp,
      bufferDown,
      belowName: below ? below.p.name : null,
      upRank,
      downRank,
      tvlGapUp,
      globalRank,
      catLeaderName: leader.name,
      catLeaderRank: leader.rank,
      catLeaderImplied: leader.implied,
      band,
      globalMultiple: peers.global,
      plan,
    };
    return {
      rank,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      on_watchlist: watchlist.has(s.p.slug),
      implied_value_usd: s.implied,
      value_score: score,
      launch_odds: odds,
      expected_value_usd: expected,
      predicted_mcap_usd: predicted,
      predicted_mcap_low_usd: low,
      predicted_mcap_high_usd: high,
      verdict: verdictFor(score),
      tvl_rank: tRank,
      rank_delta: delta,
      category_rank: cRank,
      category_size: catSize,
      confidence: confidenceFor(s.peerN, s.age !== null, s.p.change_7d !== null),
      peer_tier: peerTierFor(s.peerN),
      driver_tag: driverTag(s.p, s, ctx),
      model: {
        base_multiple: model.base_multiple,
        peer_multiple: s.peerMultiple,
        peer_n: s.peerN,
        growth_pct: round4(s.growthPct),
        growth_raw_pct: round4(s.growthRawPct),
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        chain_multiplier: round4(s.chainMult),
        scale_multiplier: round4(s.scaleMult),
        capture_multiplier: s.captureMult,
        age_days: s.age,
      },
      peers: s.peerEvidence,
      sensitivity: {
        growth_up_rank: upRank,
        growth_down_rank: downRank,
        gap_up_usd: gapUp,
        buffer_down_usd: bufferDown,
        tvl_gap_up_usd: tvlGapUp,
        peer_global_rank: globalRank,
      },
      farm_plan: plan,
      farm_steps: farmSteps(s.p, s.age, plan).map(stepText),
      evidence_chain: evidenceChain(s.p, s, ctx),
      risks: risksFor(s.p, s, ctx),
    };
  });
}

/** The board context one row's reasons and risks are measured against. */
interface ReasonContext {
  rank: number;
  boardSize: number;
  tvlRank: number;
  rankDelta: number;
  categoryRank: number;
  categorySize: number;
  catGrowthMedian: number | null;
  medPeer: number;
  medGrowthMult: number;
  medMaturity: number;
  medChain: number;
  medScale: number;
  agePercentile: number | null;
  tvlPercentile: number;
  aboveName: string | null;
  aboveRank: number | null;
  gapUp: number;
  bufferDown: number;
  belowName: string | null;
  upRank: number;
  downRank: number;
  tvlGapUp: number;
  globalRank: number;
  catLeaderName: string;
  catLeaderRank: number;
  catLeaderImplied: number;
  band: { low: number; high: number };
  globalMultiple: number;
  plan: FarmPlan;
}

type Scored = ReturnType<typeof impliedValue>;

/** The six factor deviations from the board medians, strongest first: what lifts or drags this row. */
function factorDeviations(
  p: SnapshotProtocol,
  v: Scored,
  ctx: ReasonContext,
): { key: string; lift: string; drag: string; dev: number }[] {
  const peerNames =
    v.peerEvidence.length > 0
      ? v.peerEvidence.map((e) => `${e.name} ${e.mcap_tvl.toFixed(2)}x`).join(', ')
      : 'no live peers';
  const winsorNote =
    v.peerN > 0 && Math.abs(v.peerFit.rawMedian - v.peerFit.winsorizedMedian) > 0.005
      ? `; the raw category median of ${v.peerFit.rawMedian.toFixed(2)}x is winsorized to ${v.peerFit.winsorizedMedian.toFixed(2)}x before shrinkage, so one outlier peer cannot set the price`
      : '';
  const dampNote =
    Math.abs(v.growthRawPct - v.growthPct) > 0.5
      ? ` (raw ${pct2(v.growthRawPct)}, damped for base size at ${usd0(p.tvl_usd)} TVL)`
      : '';
  return [
    {
      key: 'peer',
      dev: Math.log10(Math.max(0.001, v.peerMultiple / ctx.medPeer)),
      lift: `the ${p.category ?? 'Other'} peer multiple of ${v.peerMultiple.toFixed(4)}x TVL is ${(v.peerMultiple / ctx.medPeer).toFixed(1)}x the board median multiple (${ctx.medPeer.toFixed(2)}x), fitted from ${v.peerN} live token${v.peerN === 1 ? '' : 's'} (${peerNames})${winsorNote}`,
      drag: `the ${p.category ?? 'Other'} peer multiple of ${v.peerMultiple.toFixed(4)}x TVL is only ${(v.peerMultiple / ctx.medPeer).toFixed(2)}x the board median multiple (${ctx.medPeer.toFixed(2)}x), fitted from ${v.peerN} live token${v.peerN === 1 ? '' : 's'} (${peerNames})${winsorNote}`,
    },
    {
      key: 'growth',
      dev: Math.log10(Math.max(0.001, v.growthMult / ctx.medGrowthMult)),
      lift: `effective 7-day TVL growth of ${pct2(v.growthPct)}${dampNote} lifts implied value by ${((v.growthMult - 1) * 100).toFixed(1)}% (multiplier ${v.growthMult.toFixed(4)})${ctx.catGrowthMedian !== null ? `, against a ${p.category ?? 'Other'} median of ${pct2(ctx.catGrowthMedian)}` : ''}`,
      drag:
        v.growthMult >= 1
          ? `effective 7-day TVL growth of ${pct2(v.growthPct)}${dampNote} adds only ${((v.growthMult - 1) * 100).toFixed(1)}% (multiplier ${v.growthMult.toFixed(4)}), the smallest help among its factors${ctx.catGrowthMedian !== null ? `; the ${p.category ?? 'Other'} median is ${pct2(ctx.catGrowthMedian)}` : ''}`
          : `effective 7-day TVL growth of ${pct2(v.growthPct)}${dampNote} cuts implied value by ${((1 - v.growthMult) * 100).toFixed(1)}% (multiplier ${v.growthMult.toFixed(4)})${ctx.catGrowthMedian !== null ? `, against a ${p.category ?? 'Other'} median of ${pct2(ctx.catGrowthMedian)}` : ''}`,
    },
    {
      key: 'maturity',
      dev: Math.log10(Math.max(0.001, v.maturityMult / ctx.medMaturity)),
      lift: `${v.age === null ? 'an unreported listing date (365 days assumed)' : `${v.age} days listed with no token`} gives a maturity multiplier of ${v.maturityMult.toFixed(4)}${ctx.agePercentile !== null ? `; it has run tokenless longer than ${ctx.agePercentile}% of the board` : ''}`,
      drag:
        v.maturityMult >= ctx.medMaturity
          ? `${v.age === null ? 'an unreported listing date (365 days assumed)' : `${v.age} days listed with no token`} gives a maturity multiplier of ${v.maturityMult.toFixed(4)}, barely above the board median of ${ctx.medMaturity.toFixed(4)}`
          : `${v.age === null ? 'an unreported listing date (365 days assumed)' : `only ${v.age} days listed with no token`} gives a maturity multiplier of ${v.maturityMult.toFixed(4)}, below the board median of ${ctx.medMaturity.toFixed(4)}`,
    },
    {
      key: 'chain',
      dev: Math.log10(Math.max(0.001, v.chainMult / ctx.medChain)),
      lift: `running on ${p.chains.length} chains (${p.chains.slice(0, 3).join(', ')}) adds a chain multiplier of ${v.chainMult.toFixed(4)}`,
      drag: `running on ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'} (${p.chains.slice(0, 3).join(', ') || 'unnamed'}) gives a chain multiplier of only ${v.chainMult.toFixed(4)}`,
    },
    {
      key: 'scale',
      dev: Math.log10(Math.max(0.001, v.scaleMult / ctx.medScale)),
      lift: `its TVL scale lifts it: at ${usd0(p.tvl_usd)} TVL the scale factor is ${v.scaleMult.toFixed(4)} (board median ${ctx.medScale.toFixed(4)}), because live market caps grow slower than TVL, so a smaller protocol keeps more value per TVL dollar`,
      drag: `its TVL scale discounts it: at ${usd0(p.tvl_usd)} TVL the scale factor is ${v.scaleMult.toFixed(4)} (board median ${ctx.medScale.toFixed(4)}), because live market caps grow slower than TVL, so each giant TVL dollar prices lower than a small protocol's`,
    },
    ...(v.captureMult < 1
      ? [
          {
            key: 'capture',
            dev: Math.log10(Math.max(0.001, v.captureMult)),
            lift: `its category captures TVL in full (capture factor ${v.captureMult.toFixed(2)}), unlike curator and allocator categories whose deposits are third-party capital`,
            drag: `its category captures only part of its TVL (capture factor ${v.captureMult.toFixed(2)}): the deposits are third-party capital also counted by host protocols, and a token would claim fees on them, not the principal`,
          },
        ]
      : []),
  ].sort((a, b) => b.dev - a.dev);
}

/** Where this category's TVL comes from and what a token would claim, in one mechanism sentence. */
function mechanismFor(p: SnapshotProtocol, v: Scored): string {
  const c = (p.category ?? '').toLowerCase();
  const tvl = usd0(p.tvl_usd);
  if (c.includes('curator'))
    return `Mechanism: the ${tvl} TVL is vault deposits this curator allocates across host markets; a token would claim curation and performance fees on those assets, not the deposits, so the model captures ${v.captureMult.toFixed(2)} of TVL before peer pricing (uncaptured, the same factors would imply ${usd0(v.implied / v.captureMult)}).`;
  if (c.includes('allocator'))
    return `Mechanism: the ${tvl} TVL is capital allocated through vaults into host protocols; a token would claim allocation fees and vault governance, not the principal, so the model captures ${v.captureMult.toFixed(2)} of TVL before peer pricing (uncaptured, the same factors would imply ${usd0(v.implied / v.captureMult)}).`;
  if (c.includes('liquidity manager') || c.includes('liquidity'))
    return `Mechanism: the ${tvl} TVL is LP capital managed for others across pools; a token would claim management fees on that capital, not the LP principal, so the model captures ${v.captureMult.toFixed(2)} of TVL before peer pricing (uncaptured, the same factors would imply ${usd0(v.implied / v.captureMult)}).`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Mechanism: the ${tvl} TVL is supplied collateral; a token would claim a share of borrow interest and liquidation spreads on that collateral base, so collateral quality and borrow demand, not TVL alone, set the launch value.`;
  if (c.includes('derivative') || c.includes('perpetual'))
    return `Mechanism: the ${tvl} TVL is margin and insurance capital; a token would claim trading fees on volume and open interest, so the TVL matters as loss-absorbing depth behind the fee stream, not as the fee stream itself.`;
  if (c.includes('prediction'))
    return `Mechanism: the ${tvl} TVL is market liquidity and collateral; a token would claim trading and resolution fees on event volume, so liquidity depth behind live markets is the asset a launch would price.`;
  if (c.includes('rwa'))
    return `Mechanism: the ${tvl} TVL is tokenized real-world assets under issuance; a token would claim issuance, management and redemption fees on those assets, so asset quality and redemption terms bound the launch value.`;
  if (c.includes('basis'))
    return `Mechanism: the ${tvl} TVL is strategy capital earning basis spreads; a token would claim a share of spread capture, so the launch value tracks how durable the spread is at this capital size.`;
  if (c.includes('dex'))
    return `Mechanism: the ${tvl} TVL is pool liquidity; a token would claim swap fees on volume routed through that depth, so TVL matters as slippage capacity behind the fee stream.`;
  if (c.includes('yield'))
    return `Mechanism: the ${tvl} TVL is deposits routed into yield strategies; a token would claim routing and performance fees on the yield, so net yield after host fees bounds the launch value.`;
  if (c.includes('stable'))
    return `Mechanism: the ${tvl} TVL is stablecoin float and reserves; a token would claim reserve yield share and mint/redeem fees, so the float's durability through a depeg scare bounds the launch value.`;
  if (c.includes('chain'))
    return `Mechanism: the ${tvl} TVL is capital bridged into and held by apps on this chain; a token would claim gas and sequencer fees plus ecosystem gravity, so app activity on the chain matters more than bridged balances alone.`;
  if (c.includes('payment'))
    return `Mechanism: the ${tvl} TVL is payment float and channel liquidity; a token would claim flow fees on routed payments, so routed volume, not parked float, bounds the launch value.`;
  if (c.includes('restak') || c.includes('collateral markets'))
    return `Mechanism: the ${tvl} TVL is restaked collateral securing external services; a token would claim validation fees paid by those services, so service demand for the collateral bounds the launch value.`;
  if (c.includes('insurance'))
    return `Mechanism: the ${tvl} TVL is underwriting capital; a token would claim premium income net of claims, so the loss ratio on the covered book bounds the launch value.`;
  return `Mechanism: the ${tvl} TVL is capital committed to this protocol's main product; a token would claim the protocol's fee stream on that activity, so fee durability at this TVL size bounds the launch value.`;
}

/** Why this row ranks where it does: standing, lift, drag, mechanism, movement, category context, farm honesty. */
function evidenceChain(p: SnapshotProtocol, v: Scored, ctx: ReasonContext): string[] {
  const factors = factorDeviations(p, v, ctx);
  const lift = factors[0]!;
  const drag = factors[factors.length - 1]!;
  const moveText =
    ctx.rankDelta > 0
      ? `the model lifts it ${ctx.rankDelta} place${ctx.rankDelta === 1 ? '' : 's'} above its TVL-only rank of #${ctx.tvlRank}`
      : ctx.rankDelta < 0
        ? `the model drops it ${-ctx.rankDelta} place${ctx.rankDelta === -1 ? '' : 's'} below its TVL-only rank of #${ctx.tvlRank}`
        : `the model holds it at its TVL-only rank of #${ctx.tvlRank}`;
  const lines = [
    `Ranks #${ctx.rank} of ${ctx.boardSize} overall and #${ctx.categoryRank} of ${ctx.categorySize} ${p.category ?? 'Other'} protocols; TVL of ${usd0(p.tvl_usd)} is larger than ${ctx.tvlPercentile}% of the board, priced on ${peerTierFor(v.peerN)} of peer evidence, and ${moveText}.`,
    `Biggest lift: ${lift.lift}.`,
    `${drag.dev < 0 ? 'Biggest drag' : 'Least help'}: ${drag.drag}.`,
    mechanismFor(p, v),
  ];
  const globalNote =
    ctx.globalRank === ctx.rank
      ? `priced at the global median multiple of ${ctx.globalMultiple.toFixed(4)}x instead of its category multiple it would hold #${ctx.globalRank}, so category pricing is not what puts it here`
      : `priced at the global median multiple of ${ctx.globalMultiple.toFixed(4)}x instead of its category multiple it would rank #${ctx.globalRank}, so category pricing ${ctx.globalRank > ctx.rank ? 'lifts' : 'holds back'} it by ${Math.abs(ctx.globalRank - ctx.rank)} place${Math.abs(ctx.globalRank - ctx.rank) === 1 ? '' : 's'}`;
  if (ctx.aboveName !== null) {
    const pctNeeded = ((ctx.gapUp / Math.max(1, v.implied)) * 100).toFixed(1);
    lines.push(
      `Movement: passing #${ctx.aboveRank} ${ctx.aboveName} needs ${usd0(ctx.gapUp)} more implied value, equal to about ${usd0(ctx.tvlGapUp)} more TVL at current factors (${pctNeeded}% more implied value); the buffer over ${ctx.belowName !== null ? `#${ctx.rank + 1} ${ctx.belowName}` : 'the board floor'} is ${usd0(ctx.bufferDown)}. If raw 7-day growth were 20 points higher it would rank #${ctx.upRank}; 20 points lower, #${ctx.downRank}; ${globalNote}.`,
    );
  } else {
    lines.push(
      `Movement: it leads the board with a ${usd0(ctx.bufferDown)} buffer over #2 ${ctx.belowName ?? ''}; if raw 7-day growth were 20 points lower it would still rank #${ctx.downRank}; ${globalNote}.`,
    );
  }
  const leader = v.peerFit.liveLeader;
  const leaderGap = ctx.catLeaderImplied - v.implied;
  lines.push(
    leader !== null
      ? `Category context: the largest live-token rival in ${p.category ?? 'Other'} is ${leader.name} at ${usd0(leader.mcap_usd)} market cap (${leader.mcap_tvl.toFixed(2)}x its TVL), holding ${(v.peerFit.topPeerShare * 100).toFixed(0)}% of the category's live market cap; on this board ${ctx.categoryRank === 1 ? `it leads the category at #${ctx.rank} with ${usd0(v.implied)} implied` : `the category leader is ${ctx.catLeaderName} at #${ctx.catLeaderRank} with ${usd0(ctx.catLeaderImplied)} implied, ${usd0(leaderGap)} ahead`}.`
      : `Category context: no live-token rival in ${p.category ?? 'Other'} prices this category, so the global median multiple of ${ctx.globalMultiple.toFixed(4)}x stands in; on this board ${ctx.categoryRank === 1 ? `it leads the category at #${ctx.rank}` : `the category leader is ${ctx.catLeaderName} at #${ctx.catLeaderRank} with ${usd0(ctx.catLeaderImplied)} implied, ${usd0(leaderGap)} ahead`}.`,
  );
  const plan = ctx.plan;
  const breakEvenShare = v.implied > 0 ? (plan.break_even_airdrop_usd / v.implied) * 100 : 0;
  const shareText =
    breakEvenShare >= 0.01
      ? `${breakEvenShare.toFixed(3)}% of the ${usd0(v.implied)} predicted market cap`
      : `about $1 per ${usd0(v.implied / Math.max(1, plan.break_even_airdrop_usd))} of the ${usd0(v.implied)} predicted market cap`;
  lines.push(
    `Farm honesty: expected airdrop ${usd0(plan.expected_airdrop_usd)} against a total cost of ${usd0(plan.total_cost_usd)} at $${plan.hourly_rate_usd}/hour, for a net of ${plan.net_usd < 0 ? `-${usd0(-plan.net_usd)}` : usd0(plan.net_usd)}; the break-even airdrop of ${usd0(plan.break_even_airdrop_usd)} is ${shareText}, and the predicted band is ${usd0(v.implied * ctx.band.low)}-${usd0(v.implied * ctx.band.high)} (${ctx.band.low.toFixed(2)}x-${ctx.band.high.toFixed(2)}x for ${peerTierFor(v.peerN)}).`,
  );
  return lines;
}

/** The short board-column tag: the one signal that best explains this row's place. */
function driverTag(p: SnapshotProtocol, v: Scored, ctx: ReasonContext): string {
  if (ctx.rankDelta >= 12) return `Model lifts +${ctx.rankDelta} vs TVL`;
  if (ctx.rankDelta <= -12) return `Model drops ${ctx.rankDelta} vs TVL`;
  const factors = factorDeviations(p, v, ctx);
  const top = factors[0]!;
  const bottom = factors[factors.length - 1]!;
  if (top.dev >= 0.18) {
    if (top.key === 'peer') return `Peer ${v.peerMultiple.toFixed(2)}x lift`;
    if (top.key === 'growth') return `Momentum ${pct2(v.growthPct)}`;
    if (top.key === 'maturity') return `Tokenless ${v.age ?? '?'}d`;
    if (top.key === 'scale') return `Scale ${v.scaleMult.toFixed(2)}x lift`;
    if (top.key === 'capture') return 'Full TVL capture';
    return `${p.chains.length} chains`;
  }
  if (bottom.dev <= -0.18) {
    if (bottom.key === 'peer') return `Peer ${v.peerMultiple.toFixed(2)}x drag`;
    if (bottom.key === 'growth') return `Drag ${pct2(v.growthPct)} 7d`;
    if (bottom.key === 'maturity') return `Young: ${v.age ?? '?'}d`;
    if (bottom.key === 'scale') return `Scale ${v.scaleMult.toFixed(2)}x drag`;
    if (bottom.key === 'capture') return `Capture ${v.captureMult.toFixed(2)} drag`;
    return 'Single-chain';
  }
  return `TVL #${ctx.tvlRank} · ${p.category ?? 'Other'} #${ctx.categoryRank}`;
}

/** Risks that fire from this row's own figures, most material first, capped at four. */
function risksFor(p: SnapshotProtocol, v: Scored, ctx: ReasonContext): string[] {
  const risks: string[] = [];
  const cat = p.category ?? 'Other';
  if (v.peerN === 0) {
    risks.push(
      `No live-token peers in ${cat}: the valuation uses the global median multiple of ${ctx.globalMultiple.toFixed(4)}x, so category pricing is untested and the band is widest (${ctx.band.low.toFixed(2)}x-${ctx.band.high.toFixed(2)}x, ${usd0(v.implied * ctx.band.low)}-${usd0(v.implied * ctx.band.high)}).`,
    );
  } else if (v.peerN === 1) {
    const peer = v.peerEvidence[0];
    risks.push(
      `The ${cat} peer multiple rests on a single live token${peer ? ` (${peer.name}, ${peer.mcap_tvl.toFixed(2)}x raw, winsorized into a ${v.peerFit.winsorizedMedian.toFixed(2)}x median)` : ''}; log shrinkage holds the fitted multiple to ${v.peerMultiple.toFixed(4)}x, but if that one peer re-prices, this rank moves with it. Band widened to ${ctx.band.low.toFixed(2)}x-${ctx.band.high.toFixed(2)}x.`,
    );
  } else if (v.peerN === 2) {
    risks.push(
      `Only 2 live-token peers price the ${cat} multiple (${v.peerEvidence.map((e) => `${e.name} ${e.mcap_tvl.toFixed(2)}x`).join(', ')}); the fit is thin, the winsorized median is ${v.peerFit.winsorizedMedian.toFixed(2)}x, and the band stays wide at ${ctx.band.low.toFixed(2)}x-${ctx.band.high.toFixed(2)}x.`,
    );
  } else if (v.peerFit.topPeerShare >= 0.6 && v.peerFit.liveLeader !== null) {
    risks.push(
      `Peer fit is concentrated: ${v.peerFit.liveLeader.name} alone is ${(v.peerFit.topPeerShare * 100).toFixed(0)}% of ${cat} live market cap (${usd0(v.peerFit.liveLeader.mcap_usd)} at ${v.peerFit.liveLeader.mcap_tvl.toFixed(2)}x), so the ${v.peerMultiple.toFixed(4)}x multiple leans on one rival's pricing even with ${v.peerN} peers.`,
    );
  }
  if (v.captureMult < 1) {
    risks.push(
      `Capture uncertainty: the model credits only ${v.captureMult.toFixed(2)} of the ${usd0(p.tvl_usd)} TVL because a token would claim fees, not principal. If the token instead governed the full asset base, the same factors imply ${usd0(v.implied / v.captureMult)} (${(1 / v.captureMult).toFixed(2)}x this rank's value); if fees are thinner than assumed, even ${usd0(v.implied)} is generous.`,
    );
  }
  if (p.change_7d === null) {
    risks.push('7-day TVL change is not reported in the snapshot; the model treats growth as 0%, so momentum here is unknown, not flat, and the growth what-ifs in the movement line start from that assumption.');
  } else if (v.growthRawPct <= -15) {
    risks.push(
      `Momentum is against it: TVL fell ${Math.abs(v.growthRawPct).toFixed(2)}% raw in 7 days (${pct2(v.growthPct)} after base-size damping)${ctx.catGrowthMedian !== null ? ` while the ${cat} median moved ${pct2(ctx.catGrowthMedian)}` : ''}; another 20-point raw slide would drop it to #${ctx.downRank}.`,
    );
  }
  if (p.change_7d !== null && (p.change_7d > 120 || p.change_7d < -60)) {
    risks.push(
      `Raw 7-day change of ${pct2(p.change_7d)} is clamped to ${v.growthRawPct}% and damped to ${pct2(v.growthPct)} in the model; the momentum signal is saturated and may reflect a one-off deposit or withdrawal rather than a trend.`,
    );
  }
  if (p.change_7d !== null && Math.abs(v.growthRawPct) >= 20 && Math.abs(v.growthRawPct - v.growthPct) >= 5) {
    risks.push(
      `Small-base momentum: the raw ${pct2(v.growthRawPct)} 7-day move is damped to ${pct2(v.growthPct)} because ${usd0(p.tvl_usd)} TVL makes percentage moves noisy; if the move was one whale deposit, even the damped figure overstates the trend.`,
    );
  }
  if (v.age === null) {
    risks.push(
      `Listing date is unreported: maturity assumes 365 days (multiplier ${v.maturityMult.toFixed(4)}) and launch odds take the 0.97 unknown-age factor. If the protocol is brand new the maturity multiplier falls toward 0.55 (implied value about 18% lower); if it is 3+ years old it rises to 1.00 (about 25% higher) but the age curve then discounts the odds.`,
    );
  } else if (v.age < 90) {
    risks.push(
      `Only ${v.age} days listed: a short track record with a maturity multiplier of ${v.maturityMult.toFixed(4)} near the 0.55 floor, and launch odds discounted by the 0.88 under-90-days age factor; early TVL can leave as fast as it arrived.`,
    );
  } else if (v.age > 1095) {
    risks.push(
      `Tokenless for ${v.age} days (over 3 years): launch odds are discounted by the age curve (factor ${ageOddsFactor(v.age).toFixed(2)}), because a protocol that has not launched in three years may be equity-funded by design; the maturity credit of ${v.maturityMult.toFixed(4)} prices credibility, not intent.`,
    );
  }
  if (p.chains.length === 1) {
    risks.push(
      `Single-chain concentration on ${p.chains[0]}: one chain outage, incentive end or bridge incident touches all ${usd0(p.tvl_usd)} of TVL at once, and the chain multiplier stays at ${v.chainMult.toFixed(4)}.`,
    );
  }
  if (p.tvl_usd < 7_500_000) {
    risks.push(
      `TVL of ${usd0(p.tvl_usd)} sits close to the snapshot's $5M inclusion floor; a small outflow drops it out of future snapshots entirely, and its scale lift of ${v.scaleMult.toFixed(2)}x assumes the TVL survives to launch.`,
    );
  }
  if (ctx.plan.net_usd < 0) {
    const multiple = ctx.plan.expected_airdrop_usd > 0 ? ctx.plan.break_even_airdrop_usd / ctx.plan.expected_airdrop_usd : 0;
    risks.push(
      `At $${ctx.plan.hourly_rate_usd}/hour this farm loses ${usd0(-ctx.plan.net_usd)} in expectation: the break-even airdrop of ${usd0(ctx.plan.break_even_airdrop_usd)} is ${multiple.toFixed(1)}x the odds-weighted expected ${usd0(ctx.plan.expected_airdrop_usd)}, so it pays only on a better-than-odds outcome or cheaper time.`,
    );
  }
  if (ctx.rankDelta <= -15) {
    risks.push(
      `Size without support: TVL rank #${ctx.tvlRank} but model rank #${ctx.rank}; category pricing, scale and momentum do not back the TVL, so the implied value of ${usd0(v.implied)} is thinner than the ${usd0(p.tvl_usd)} headline TVL suggests.`,
    );
  }
  if (p.change_7d !== null && v.growthRawPct < 0 && v.growthRawPct > -15) {
    risks.push(
      `TVL still shrank ${Math.abs(v.growthRawPct).toFixed(2)}% raw over 7 days (${pct2(v.growthPct)} damped${ctx.catGrowthMedian !== null ? `; the ${cat} median moved ${pct2(ctx.catGrowthMedian)}` : ''}); the rank holds on size and category pricing, not on current momentum.`,
    );
  }
  if (v.implied >= 500_000_000) {
    risks.push(
      `Half-billion-dollar implied value: even the low end of the band (${usd0(v.implied * ctx.band.low)}) assumes a top-tier launch valuation; few token launches clear it, so treat the rank as relative, not as a price target.`,
    );
  }
  if (ctx.categorySize >= 15 && ctx.categoryRank > 10) {
    risks.push(
      `Crowded category, late seat: it ranks #${ctx.categoryRank} of ${ctx.categorySize} ${cat} protocols, ${usd0(ctx.catLeaderImplied - v.implied)} of implied value behind category leader ${ctx.catLeaderName}; if earlier ${cat} launches absorb farmer attention first, this farm competes for the remainder.`,
    );
  } else if (ctx.categorySize >= 20 && ctx.categoryRank <= 3) {
    risks.push(
      `Category crowding at the top: ${ctx.categorySize} ${cat} protocols chase the same airdrop thesis and it sits #${ctx.categoryRank} of them; if the category's leaders launch first, later farmers split a smaller pie.`,
    );
  }
  if (risks.length < 2) {
    risks.push(
      `The predicted band spans ${usd0(v.implied * ctx.band.low)}-${usd0(v.implied * ctx.band.high)} (${(ctx.band.high / ctx.band.low).toFixed(1)}x wide) on ${peerTierFor(v.peerN)} of peer evidence; the point estimate of ${usd0(v.implied)} is a ranking signal, not a price.`,
    );
  }
  if (risks.length < 2) {
    risks.push(
      `Nothing in the snapshot confirms a token is planned: with launch odds of ${(ageOddsFactor(v.age) * 100).toFixed(0)}% age-adjusted weight on a ${v.age === null ? 'unreported' : `${v.age}-day`} tokenless history, the protocol may never launch one, in which case the farm returns only its own yield.`,
    );
  }
  return risks.slice(0, 4);
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Gas for one transaction on the primary chain's fee tier (USD, a stated table, not a guess per name). */
function gasPerTx(chain: string): number {
  if (chain === 'Ethereum') return 4.5;
  if (chain === 'Solana') return 0.05;
  if (chain === 'Base' || chain === 'Polygon') return 0.1;
  if (chain === 'Arbitrum' || chain === 'Optimism' || chain === 'BNB Chain') return 0.25;
  if (chain === 'Avalanche') return 0.3;
  return 0.5;
}

/**
 * A protocol's farm economics. Active time only: setup, 10 minutes a week over the
 * hold, claim and logging. The hold itself is passive and is not billed as hours.
 * total_cost = gas + time x hourly_rate exactly; expected_airdrop is the odds-weighted
 * share of the predicted market cap a single active farmer could plausibly receive,
 * capped at $2,500 and at 0.01% of predicted mcap; net and roi follow from those two.
 * break_even_airdrop_usd is the airdrop size at which the farm exactly pays for itself.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null, odds: number, predictedMcap: number): FarmPlan {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = round2(5 * gasPerTx(chain));
  const time = round2(0.25 + (hold / 7) * (10 / 60) + 0.17 + 0.08);
  const hourly = MODEL.hourly_rate_usd;
  const total = round2(gas + time * hourly);
  const expected = round2(odds * Math.min(2500, predictedMcap * 0.0001));
  const net = round2(expected - total);
  return {
    capital_usd: capital,
    hold_days: hold,
    gas_usd: gas,
    time_hours: time,
    hourly_rate_usd: hourly,
    total_cost_usd: total,
    expected_airdrop_usd: expected,
    net_usd: net,
    roi: round4(total > 0 ? net / total : 0),
    break_even_airdrop_usd: total,
  };
}

/** The category's entry action with concrete thresholds, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow about $${Math.round(capital * 0.2)} against it and repay after 7 days, so the wallet shows both sides of the market; points systems for lending count supply-days and borrow-days separately.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity'))
    return `Provide $${capital} of liquidity to ${name}'s largest pool on ${chain} (the pool with the most TVL on its own page), split evenly across the pair, and keep the LP position open; fee-earning LP-days, not one-day deposits, are what DEX points count.`;
  if (c.includes('curator') || c.includes('allocator'))
    return `Deposit $${capital} of USDC into a ${name} vault on ${chain}; open the vault page first, note which markets the curator allocates to and the withdrawal delay, then keep the vault shares through at least one allocation change.`;
  if (c.includes('perpetual') || c.includes('derivative'))
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small position (about $${Math.round(capital * 0.2)} notional), then close it after a day; perp points count traded volume and open-interest days, so record both, not just the deposit.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and place one position of about $${Math.round(capital * 0.2)} in a market that resolves after your hold window starts; prediction points count liquidity provided and volume traded, so prefer a two-sided market over a one-way bet.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the protocol's own savings or vault page; stablecoin points count mint-and-hold days, so avoid minting and redeeming on the same day.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} through its own issuance page and hold it through one full redemption window; note any lockup, minimum hold or KYC gate before you mint.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} for a position you actually hold, and keep the policy active for the full term; cover-days are the qualifying metric.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds in one app action (a swap or deposit) so the wallet is more than a pass-through.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token in the same wallet; restaking points count delegated collateral-days per service.`;
  if (c.includes('chain')) return `Bridge $${capital} of USDC to ${name} on ${chain}, then use two different apps on the chain (a swap and a deposit) so the wallet shows ecosystem activity, not a single bridge hop.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} through its main product page and keep the position open; if it offers points, confirm the wallet shows a points balance before the first weekly check.`;
}

/** The weekly qualifying action for the category, repeated across the hold. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'a small supply top-up, borrow or repay, keeping both supply-days and borrow-days accruing';
  if (c.includes('dex') || c.includes('yield') || c.includes('liquidity')) return 'a small swap through the pool or an LP top-up, keeping LP-days continuous';
  if (c.includes('curator') || c.includes('allocator')) return 'a vault top-up, plus a check that the curator allocation still matches the vault page';
  if (c.includes('perpetual') || c.includes('derivative')) return 'one small trade opened and closed, adding volume and an open-interest day';
  if (c.includes('prediction')) return 'one small market position or a liquidity top-up in a market resolving after the hold';
  if (c.includes('rwa')) return 'a hold check through the redemption window, plus a small top-up mint if terms allow';
  if (c.includes('stable')) return 'a savings top-up, keeping mint-and-hold days continuous';
  return 'a deposit top-up or another use of the main product';
}

/** The category's main way this farm can lose money, stated before the claim step. */
function categoryRiskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('dex') || c.includes('yield') || c.includes('liquidity'))
    return 'LP positions can lose to impermanent loss if the pair moves; the farm is the activity, not a yield promise.';
  if (c.includes('curator') || c.includes('allocator'))
    return 'Vault shares can draw down if the curator\'s markets do, and withdrawals can queue; check the vault page weekly and leave if allocations change.';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return 'Keep the borrow small and over-collateralized; a price drop must never liquidate the position you are farming with.';
  if (c.includes('stable')) return 'Stable assets can depeg; size the position so a depeg is a lesson, not a loss you cannot carry.';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Margin positions can liquidate; keep leverage at zero in practice by closing the trade the same day.';
  if (c.includes('rwa')) return 'Tokenized assets can gate redemptions or reprice on the underlying; never farm past a redemption window you have not read.';
  return 'Smart-contract risk is real on any young protocol; never farm with funds you cannot afford to lose.';
}

/**
 * A protocol's farm plan: five steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, plan: FarmPlan): FarmStep[] {
  const chain = chainOf(p);
  const capital = plan.capital_usd;
  const hold = plan.hold_days;
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const weeklyGas = gasPerTx(chain).toFixed(2);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet on ${chain} holding only the $${capital} you plan to farm plus about $${plan.gas_usd.toFixed(2)} of gas; keep its seed phrase offline and never reuse a wallet that holds other funds.`,
      cost: `about $${plan.gas_usd.toFixed(2)} of gas across the plan's 5 core transactions`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital at risk in the position`,
      time: '15 minutes to set up',
    },
    {
      text: `Once a week for ${weeks} weeks, make one qualifying action on ${p.name}: ${weeklyActionFor(p)}. Log the date and transaction hash each time; steady weekly activity across several snapshots is what points systems count, and one wallet with real activity survives anti-sybil filters that circular volume does not.`,
      cost: `about $${weeklyGas} of gas per weekly action on ${chain}`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity spans more than one snapshot; do not deposit only in the final days before a rumored snapshot. Check ${p.name}'s TVL weekly: if it falls more than 30% below ${usd0(p.tvl_usd)} or its points page closes, withdraw and stop.`,
      cost: `the $${capital} stays in the position; ${categoryRiskFor(p)}`,
      time: `${hold} days, passive`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link it publishes; never pay to claim and never connect to a link from a message. Log the wallet, dates and every transaction hash.`,
      cost: 'no fee to check; the airdrop must beat $' + plan.break_even_airdrop_usd.toFixed(2) + ' for this farm to pay for itself',
      time: '15 minutes',
    },
  ];
}

/** The live-token protocols that price the peer multiples, by category then market cap. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort(
      (a, b) =>
        (a.category ?? 'Other').localeCompare(b.category ?? 'Other') ||
        (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) ||
        (a.slug < b.slug ? -1 : 1),
    )
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    value_score: row.value_score,
    launch_odds: row.launch_odds,
    expected_value_usd: row.expected_value_usd,
    predicted_mcap_usd: row.predicted_mcap_usd,
    predicted_mcap_low_usd: row.predicted_mcap_low_usd,
    predicted_mcap_high_usd: row.predicted_mcap_high_usd,
    verdict: row.verdict,
    tvl_rank: row.tvl_rank,
    rank_delta: row.rank_delta,
    category_rank: row.category_rank,
    category_size: row.category_size,
    confidence: row.confidence,
    peer_tier: row.peer_tier,
    driver_tag: row.driver_tag,
    peer_multiple: row.model.peer_multiple,
    peer_n: row.model.peer_n,
    growth_multiplier: row.model.growth_multiplier,
    growth_effective_pct: row.model.growth_pct,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    scale_multiplier: row.model.scale_multiplier,
    capture_multiplier: row.model.capture_multiplier,
    peers: row.peers,
    sensitivity: row.sensitivity,
    farm_plan: row.farm_plan,
    farm_steps: row.farm_steps,
    evidence_chain: row.evidence_chain,
    risks: row.risks,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const peers = peerMultiples(snapshot, model);
  const early = board.filter((r) => r.tvl_usd < snapshot.floor_usd).length;
  const pretoken = snapshot.protocols.filter(isPreToken);
  const boardSlugs = new Set(board.map((r) => r.slug));
  const bucketCounts = new Map<string, number>();
  for (const p of pretoken) {
    if (boardSlugs.has(p.slug)) continue;
    const reason = excludedReason(p);
    bucketCounts.set(reason, (bucketCounts.get(reason) ?? 0) + 1);
  }
  const excluded = [...bucketCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1));
  const categoryMultiples: CategoryMultiple[] = [...peers.byCategory.entries()]
    .map(([category, v]) => ({
      category,
      peer_n: v.n,
      raw_median: v.rawMedian,
      winsorized_median: v.winsorizedMedian,
      multiple: v.multiple,
      top_peer_share: v.topPeerShare,
    }))
    .sort((a, b) => b.peer_n - a.peer_n || (a.category < b.category ? -1 : 1));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    pretoken_total: pretoken.length,
    excluded,
    global_multiple: peers.global,
    category_multiples: categoryMultiples,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
