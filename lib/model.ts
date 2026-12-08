// Token Launch Radar — the valuation model, launch odds, farm-plan costing
// and integrity checks (radar-5).
//
// V2 priced each protocol off its own category's median market-cap/TVL.
// Radar-3 tested that idea before shipping it: the snapshot's 128 priced
// peers (market cap and TVL both recorded) are split in two by a hash of
// the slug, each half's terms are fitted on one half and measured on the
// other, and the swap is repeated. The category term lost that test in
// both directions — it priced held-out peers worse than one market-wide
// median — so radar-3 dropped it as a value driver and says so on the
// dashboard. What ships is the form that beat the baseline in both
// directions:
//
//   implied = TVL x global multiple x growth x maturity x breadth
//
// - global multiple: the median market-cap/TVL of all 128 priced peers.
// - growth: the 7-day TVL change, clamped to [-50, +100] per cent; its
//   weight is fitted on the priced peers by grid search (it lands on
//   0.35), not asserted.
// - maturity: up to +30% for four years of running with no token.
// - breadth: +3% per extra chain, five at most. Capped at 3x TVL.
//
// Radar-5 tested one more value form under the same two-direction
// protocol — a Huber-robust size curve, log market cap regressed on
// log TVL instead of one flat multiple — and it failed the bar the
// shipped form had to clear: it won one direction (0.566 against
// 0.703) and lost the other (0.550 against 0.542). A form that only
// travels one way does not price the board, so the size curve was
// dropped and its numbers are published beside the shipped form's,
// exactly as radar-2's category multiples were.
//
// Beside the value, every row carries three more derived claims, each
// computed from the same ten snapshot fields and nothing else:
//
// - launch odds: a peer record. Three two-way views of the snapshot —
//   category x TVL band, category x age band, TVL band x age band —
//   each read leave-one-out (a protocol never counts toward its own
//   odds), each cell's launch rate shrunk toward its one-way parent
//   rate, and the three combined in proportion to the evidence behind
//   them. Radar-4's odds instead walked a category -> TVL -> age
//   hierarchy; radar-5 holds both forms to the same split-sample AUC
//   and the peer record won both directions (0.724 / 0.751 against
//   0.658 / 0.647), so it is the form that ships.
// - a costed farm verdict: the plan's gas spend and hours totalled, an
//   expected value (implied x odds x a stated farmer-pool assumption),
//   and a FARM / MARGINAL / SKIP call with a net $/hour figure.
// - integrity flags: what the record itself leaves doubtful about the
//   row (a TVL spike, a missing age, a thin peer set, a value at the
//   cap), so a reader can discount the row before acting on it.
//
// Radar-4 added two honesty instruments on top of the same claims, both
// computed from the snapshot itself and printed on the dashboard:
//
// - a rank range for every row: the board is re-priced 200 times, each
//   protocol's value re-drawn from the value model's own held-out
//   residuals (a residual bootstrap, fixed seed, so the ranges are the
//   same on every run), and the middle 80% of each row's re-priced
//   ranks — its p10 to p90 — is published beside its rank. A rank the
//   model's own error bars can move is shown as movable.
// - a split-sample AUC for the launch odds: the odds' rates are
//   fitted on one half of the 758-protocol universe and scored on
//   the other, then swapped and averaged — the same two-direction
//   discipline the value model was held to. The number says how well
//   the odds separate protocols that already record a token from those
//   that do not, out of sample; a coin flip scores 0.5.
//
// And the radar accounts for all 758 protocols: every one is ranked,
// set aside as a live token, or set aside with the reason named. No
// protocol name is ever special-cased; one function scores every row,
// and the dashboard shows each row's own inputs beside its value.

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export const MODEL_VERSION = 'radar-7 (radar-5 model unchanged — validated global multiple, peer-record launch odds, costed verdicts, bootstrap rank ranges, odds AUC — plus radar-6 receipts and weekly plan, and radar-7 packaging: stat wall and triage funnel, a published-weight radar score, recomputed verdict-flip sensitivity, an odds calibration check, a portfolio builder and a compare view, presentation only)';

export const MODEL = {
  shrink_k: 3,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1460,
  breadth_per_chain: 0.03,
  breadth_max_extra: 5,
  value_cap_x_tvl: 3,
  min_value: 1000,
  // launch-odds shrinkage (radar-5 peer record): one-way parent rates
  // blend toward the base rate at k=20; each two-way peer cell blends
  // toward its parent at k=10, and the three cells are combined with
  // weights n + k, in proportion to the evidence behind them
  odds_k_parent: 20,
  odds_k_cell: 10,
  odds_floor: 0.03,
  odds_cap: 0.95,
  // farm-verdict economics, stated on the dashboard: a launch gives 5% of
  // its value to the farmer pool, and one prepared wallet's expected
  // share is one five-thousandth of that pool
  pool_share: 0.05,
  pool_wallets: 5000,
  farm_ev_multiple: 3,
  farm_net_per_hour: 5,
  // rank-range bootstrap, stated on the dashboard: the board is re-priced
  // this many times off the value model's held-out residuals, drawn with
  // a fixed-seed PRNG so two builds agree byte for byte
  bootstrap_b: 200,
  bootstrap_seed: 2654435769,
};

export interface CategoryMultiple {
  category: string;
  multiple: number;
  peers: number;
  raw_median: number;
}

export interface ModelParts {
  global_multiple: number;
  category_peers: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  age_days: number | null;
}

export interface Verdict {
  label: 'FARM' | 'MARGINAL' | 'SKIP';
  spend_usd: number;
  hours: number;
  capital_usd: number;
  farmer_ev_usd: number;
  net_per_hour_usd: number;
}

export interface BoardRow {
  rank: number;
  rank_low: number;
  rank_high: number;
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
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  launch_odds: number;
  expected_value_usd: number;
  flags: string[];
  verdict: Verdict;
  model: ModelParts;
  farm_steps: string[];
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  spend_usd: number;
  hours: number;
  capital_usd: number;
}

export interface RadarRow extends Omit<BoardRow, 'farm_steps'> {
  steps: FarmStep[];
  odds_cell: number;
  receipt: Receipt;
  radar_score: RadarScore;
  sensitivity: SensitivityFlip[];
}

/* ---------------- radar-7 packaging: score, sensitivity, calibration ----------------
 *
 * Everything in this section is presentation computed from the shipped
 * model's own outputs — the board, its values, odds and verdicts are
 * built first and are byte-identical to radar-6; these are new ways of
 * reading the same rows, each one recomputed from the row's real
 * fields, with its formula printed on the dashboard beside it. */

/** A composite 0-100 score per row: the percentile of the row's
 *  implied-value upside (implied value over TVL) across the board, its
 *  launch odds, and an integrity component that starts at 100 and
 *  loses 20 per flag its own record raises — blended at the weights
 *  RadarData.score_weights publishes. Deterministic: percentiles are
 *  midranks over the board itself. */
export interface RadarScore {
  score: number;
  upside: number;
  odds: number;
  integrity: number;
}

/** One verdict-flip threshold, found by re-running the verdict rule
 *  at perturbed inputs until the label actually changes — never
 *  estimated. `threshold` is in the metric's own unit: launch odds as
 *  a probability, plan spend in dollars, implied value as a multiple
 *  of the row's current figure. `kind` says how to read it:
 *  - 'reach': improving the metric to the threshold reaches to_label;
 *  - 'drop': worsening the metric past the threshold falls to to_label;
 *  - 'hold': the row keeps its current label until the threshold. */
export interface SensitivityFlip {
  metric: 'odds' | 'spend' | 'value';
  kind: 'reach' | 'drop' | 'hold';
  to_label: Verdict['label'];
  threshold: number;
}

/** One decile of the odds, checked against what the record shows:
 *  every protocol in the universe scored by the shipped odds function
 *  (whose cells are already read leave-one-out), bucketed by its
 *  predicted odds, with the share that actually records a token. */
export interface CalibrationBin {
  lo: number;
  hi: number;
  n: number;
  predicted: number;
  launched: number;
  rate: number;
}

export interface Calibration {
  bins: CalibrationBin[];
  protocols: number;
  launched: number;
  mean_abs_gap: number;
}

/* ---------------- receipts and the weekly plan (radar-6, presentation) ----------------
 *
 * A receipt is the model's own arithmetic for one row, written out in
 * full: every intermediate product behind the implied value, every
 * peer-record rate behind the launch odds, and the whole farm-economics
 * chain behind the verdict. It is computed from the same numbers the
 * model itself used — full precision, money rounded to cents only at
 * the line that prints it — and its final lines are the row's own
 * headline figures, so a reader can re-add the receipt and land on
 * exactly the numbers the board shows. It changes nothing: the board
 * is built first, the receipt merely transcribes how each row got
 * there. */

export interface ReceiptValue {
  tvl_usd: number;
  global_multiple: number;
  base_usd: number;
  growth_pct: number;
  growth_weight: number;
  growth_multiplier: number;
  after_growth_usd: number;
  age_days: number | null;
  maturity_multiplier: number;
  after_maturity_usd: number;
  chains_counted: number;
  breadth_multiplier: number;
  raw_usd: number;
  cap_usd: number;
  capped: boolean;
  floored: boolean;
  implied_value_usd: number;
}

export interface ReceiptOddsParent {
  n: number;
  launched: number;
  rate: number;
  shrunk: number;
}

export interface ReceiptOddsCell {
  view: string;
  n: number;
  launched: number;
  rate: number;
  parent: string;
  parent_shrunk: number;
  shrunk: number;
  weight: number;
}

export interface ReceiptOdds {
  base_rate: number;
  category_parent: ReceiptOddsParent;
  tvl_parent: ReceiptOddsParent;
  cells: ReceiptOddsCell[];
  combined: number;
  clamped: boolean;
  launch_odds: number;
  expected_value_usd: number;
}

export interface ReceiptFarm {
  pool_share: number;
  pool_wallets: number;
  pool_usd: number;
  per_wallet_usd: number;
  ev_exact_usd: number;
  farmer_ev_usd: number;
  spend_usd: number;
  hours: number;
  capital_usd: number;
  net_usd: number;
  net_per_hour_usd: number;
  ev_multiple: number | null;
  ev_multiple_needed: number;
  net_per_hour_needed: number;
  label: Verdict['label'];
}

export interface Receipt {
  value: ReceiptValue;
  odds: ReceiptOdds;
  farm: ReceiptFarm;
}

export interface WeeklyPlanEntry {
  slug: string;
  name: string;
  rank: number;
  net_per_hour_usd: number;
  hours: number;
  spend_usd: number;
  capital_usd: number;
}

export interface WeeklyPlanDay {
  day: number;
  entries: WeeklyPlanEntry[];
  hours: number;
  spend_usd: number;
  capital_usd: number;
}

export interface WeeklyPlan {
  basis: string;
  farm_count: number;
  start_step_count: number;
  days: WeeklyPlanDay[];
  week_hours: number;
  week_spend_usd: number;
  week_capital_usd: number;
  ongoing_hours: number;
  ongoing_spend_usd: number;
  ongoing_steps: { time: string; hours: number; spend_usd: number }[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  change_7d: number | null;
}

export type Disposition = 'ranked' | 'live-token' | 'set-aside';

export interface UniverseRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  disposition: Disposition;
  reason: string;
}

export interface ValidationHalf {
  fitted_on: string;
  tested_on: string;
  peers_tested: number;
  global_multiple: number;
  fitted_growth_weight: number;
  baseline_error: number;
  category_error: number;
  sizecurve_error: number;
  shipped_error: number;
}

export interface Validation {
  peers: number;
  halves: ValidationHalf[];
  shipped_growth_weight: number;
  shipped_global_multiple: number;
  insample_baseline_error: number;
  insample_shipped_error: number;
}

export interface OddsAucHalf {
  fitted_on: string;
  tested_on: string;
  protocols_tested: number;
  launched_tested: number;
  auc: number;
}

export interface OddsValidation {
  halves: OddsAucHalf[];
  auc: number;
  base_rate_auc: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: typeof MODEL & { growth_weight: number };
  global_multiple: number;
  base_launch_rate: number;
  categories: CategoryMultiple[];
  scanned: number;
  board_size: number;
  watchlist_size: number;
  live_size: number;
  validation: Validation;
  odds_validation: OddsValidation;
  flag_notes: Record<string, string>;
  rows: RadarRow[];
  score_weights: { upside: number; odds: number; integrity: number };
  calibration: Calibration;
  weekly_plan: WeeklyPlan;
  live: LiveRow[];
  universe: UniverseRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot is not valid JSON');
  }
  const s = raw as Partial<Snapshot>;
  if (typeof s.as_of !== 'string' || !Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) {
    throw new SnapshotError('snapshot lacks as_of, protocols or watchlist');
  }
  return s as Snapshot;
}

const DAY_MS = 86_400_000;

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Deterministic slug hash (FNV-1a): the validation splits and nothing else. */
export function hashSlug(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The market's own multiples, kept as context: median mcap/TVL per category
 *  among priced peers. Radar-3's held-out tests rejected these as the
 *  board's price driver (see fitValidation); the dashboard still shows
 *  them, labelled as context, because they are the record's own figures. */
export function categoryMultiples(snapshot: Snapshot): { table: CategoryMultiple[]; global: number } {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) {
      const r = p.mcap_usd / p.tvl_usd;
      all.push(r);
      const key = p.category ?? '(uncategorised)';
      const arr = byCat.get(key) ?? [];
      arr.push(r);
      byCat.set(key, arr);
    }
  }
  const global = all.length > 0 ? median(all) : 0.2;
  const table: CategoryMultiple[] = [];
  for (const [category, ratios] of byCat) {
    const raw = median(ratios);
    const shrunk = (ratios.length * raw + MODEL.shrink_k * global) / (ratios.length + MODEL.shrink_k);
    table.push({ category, multiple: round4(shrunk), peers: ratios.length, raw_median: round4(raw) });
  }
  table.sort((a, b) => b.multiple - a.multiple);
  return { table, global: round4(global) };
}

/** A protocol records a token when the snapshot names a CoinGecko id or a
 *  symbol for it — the snapshot's own test, the one the watchlist uses. */
export function recordsToken(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}

/** A protocol records no token: no CoinGecko id and no symbol. (No protocol
 *  in this snapshot carries a market cap without one of those, so this is
 *  also the set the multiples and the validation read as pre-token.) */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories whose product is itself a tokenised representation of another asset:
 *  a bridge's wrapped coin, a restaked or liquid-staked derivative, an exchange's
 *  house product. Their value already trades in substance, so the radar sets them
 *  aside with the live tokens instead of pretending they are still to come. */
const PRODUCT_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)(\s|$)/i;

/** Why a pre-token protocol is set aside rather than ranked, or null when it
 *  is rankable. The test is the field guide's own watchlist definition,
 *  applied at every size: radar-2 also turned away names that are only a
 *  ticker (BEND, USDD); the house's rule has no such test — its own
 *  watchlist carries two of them — so radar-3 drops it and ranks them. */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) {
    return `a ${p.category} product: a tokenised representation of another asset, whose value already trades in substance`;
  }
  if (WRAPPED_WORD.test(p.name)) return 'its name carries wrapped, staked or staking: a product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'an exchange house product: its name begins with an exchange\u2019s name';
  if (VERSIONED.test(p.name)) return 'a versioned pool of another protocol, not a protocol still waiting on a launch of its own';
  return null;
}

/** Rankable: pre-token, and not in substance already a token. The watchlist
 *  bypasses this on purpose: it is the floor, and the house has already
 *  applied its own rule there. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && setAsideReason(p) === null;
}

/* ---------------- the fitted core: value terms ---------------- */

interface Terms {
  global: number;
  growthWeight: number;
  fallbackAge: number;
}

function growthOf(p: SnapshotProtocol): { pct: number; mult: number } {
  const raw = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const pct = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, raw));
  return { pct, mult: 1 }; // multiplier applied by caller, which owns the weight
}

function predictValue(p: SnapshotProtocol, asOf: string, t: Terms, withAdjustments: boolean): number {
  let v = p.tvl_usd * t.global;
  if (withAdjustments) {
    const g = growthOf(p);
    v *= 1 + (g.pct / 100) * t.growthWeight;
    const age = ageDays(asOf, p.listed_at) ?? t.fallbackAge;
    v *=
      MODEL.maturity_floor +
      (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
    v *= 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
  }
  const cap = Math.max(MODEL.min_value, MODEL.value_cap_x_tvl * p.tvl_usd);
  return Math.min(cap, Math.max(MODEL.min_value, v));
}

function score(
  p: SnapshotProtocol,
  asOf: string,
  t: Terms,
  categoryPeers: number,
): { implied: number; parts: ModelParts; capped: boolean; receipt: ReceiptValue } {
  const g = growthOf(p);
  const growthMult = 1 + (g.pct / 100) * t.growthWeight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? t.fallbackAge;
  const maturityMult =
    MODEL.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
  const breadthMult = 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
  const raw = p.tvl_usd * t.global * growthMult * maturityMult * breadthMult;
  const cap = Math.max(MODEL.min_value, MODEL.value_cap_x_tvl * p.tvl_usd);
  const implied = Math.round(Math.min(cap, Math.max(MODEL.min_value, raw)));
  const base = p.tvl_usd * t.global;
  const afterGrowth = base * growthMult;
  const afterMaturity = afterGrowth * maturityMult;
  return {
    implied,
    capped: raw >= cap,
    receipt: {
      tvl_usd: p.tvl_usd,
      global_multiple: t.global,
      base_usd: round2(base),
      growth_pct: g.pct,
      growth_weight: t.growthWeight,
      growth_multiplier: growthMult,
      after_growth_usd: round2(afterGrowth),
      age_days: age,
      maturity_multiplier: maturityMult,
      after_maturity_usd: round2(afterMaturity),
      chains_counted: Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra),
      breadth_multiplier: breadthMult,
      raw_usd: round2(raw),
      cap_usd: cap,
      capped: raw >= cap,
      floored: raw < MODEL.min_value,
      implied_value_usd: implied,
    },
    parts: {
      global_multiple: t.global,
      category_peers: categoryPeers,
      growth_pct: g.pct,
      growth_multiplier: round4(growthMult),
      maturity_multiplier: round4(maturityMult),
      breadth_multiplier: round4(breadthMult),
      age_days: age,
    },
  };
}

/* ---------------- held-out validation ---------------- */

/** The priced peers: the only protocols whose token value is known, so the
 *  only ground truth a value model can be tested against. */
function pricedPeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

const GW_GRID = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.45];

function medLogError(set: SnapshotProtocol[], asOf: string, predict: (p: SnapshotProtocol) => number): number {
  return median(set.map((p) => Math.abs(Math.log10(predict(p) / (p.mcap_usd as number)))));
}

function fitTerms(train: SnapshotProtocol[], asOf: string): Terms {
  const ratios = train.map((p) => (p.mcap_usd as number) / p.tvl_usd);
  const global = median(ratios);
  const ages = train.map((p) => ageDays(asOf, p.listed_at)).filter((a): a is number => a !== null);
  const fallbackAge = ages.length > 0 ? Math.round(median(ages)) : 365;
  let best = { gw: 0.35, err: Number.POSITIVE_INFINITY };
  for (const gw of GW_GRID) {
    const t: Terms = { global, growthWeight: gw, fallbackAge };
    const err = medLogError(train, asOf, (p) => predictValue(p, asOf, t, true));
    if (err < best.err) best = { gw, err };
  }
  return { global, growthWeight: best.gw, fallbackAge };
}

/* ---------------- the radar-5 candidate: a Huber size curve ---------------- */

interface SizeTerms {
  a: number;
  b: number;
  growthWeight: number;
  fallbackAge: number;
}

/** Weighted least squares for y = a + b x, the inner step of the fit. */
function wlsLine(xs: number[], ys: number[], w: number[]): { a: number; b: number } {
  let sw = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < xs.length; i++) {
    sw += w[i]!;
    sx += w[i]! * xs[i]!;
    sy += w[i]! * ys[i]!;
  }
  const mx = sx / sw;
  const my = sy / sw;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += w[i]! * (xs[i]! - mx) * (ys[i]! - my);
    sxx += w[i]! * (xs[i]! - mx) ** 2;
  }
  const b = sxx > 0 ? sxy / sxx : 1;
  return { a: my - b * mx, b };
}

/** Huber-robust regression of log10 market cap on log10 TVL: ordinary
 *  least squares first, then iteratively reweighted, each peer's weight
 *  capped at delta / |residual| with delta = 1.345 robust sigmas, so
 *  the snapshot's wildest multiples bend the line without owning it. */
function huberFit(train: SnapshotProtocol[]): { a: number; b: number } {
  const xs = train.map((p) => Math.log10(p.tvl_usd));
  const ys = train.map((p) => Math.log10(p.mcap_usd as number));
  let w = xs.map(() => 1);
  let fit = wlsLine(xs, ys, w);
  for (let iter = 0; iter < 50; iter++) {
    const res = xs.map((x, i) => ys[i]! - (fit.a + fit.b * x));
    const centre = median(res);
    const sigma = 1.4826 * median(res.map((r) => Math.abs(r - centre)));
    if (!(sigma > 0)) break;
    const delta = 1.345 * sigma;
    const nw = res.map((r) => Math.min(1, delta / Math.max(Math.abs(r), 1e-12)));
    const nf = wlsLine(xs, ys, nw);
    const done = Math.abs(nf.a - fit.a) < 1e-10 && Math.abs(nf.b - fit.b) < 1e-10;
    w = nw;
    fit = nf;
    if (done) break;
  }
  return fit;
}

/** The size curve held to the shipped form's own fitting discipline:
 *  the line is fitted on the training peers alone, and the growth
 *  weight is grid-searched on those same peers, exactly as fitTerms
 *  does for the shipped form. */
function fitSizeCurve(train: SnapshotProtocol[], asOf: string): SizeTerms {
  const { a, b } = huberFit(train);
  const ages = train.map((p) => ageDays(asOf, p.listed_at)).filter((x): x is number => x !== null);
  const fallbackAge = ages.length > 0 ? Math.round(median(ages)) : 365;
  let best = { gw: 0.35, err: Number.POSITIVE_INFINITY };
  for (const gw of GW_GRID) {
    const t: SizeTerms = { a, b, growthWeight: gw, fallbackAge };
    const err = medLogError(train, asOf, (p) => predictSizeCurve(p, asOf, t));
    if (err < best.err) best = { gw, err };
  }
  return { a, b, growthWeight: best.gw, fallbackAge };
}

function predictSizeCurve(p: SnapshotProtocol, asOf: string, t: SizeTerms): number {
  const g = growthOf(p);
  let m = 1 + (g.pct / 100) * t.growthWeight;
  const age = ageDays(asOf, p.listed_at) ?? t.fallbackAge;
  m *= MODEL.maturity_floor + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
  m *= 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
  const v = Math.pow(10, t.a + t.b * Math.log10(p.tvl_usd)) * m;
  const cap = Math.max(MODEL.min_value, MODEL.value_cap_x_tvl * p.tvl_usd);
  return Math.min(cap, Math.max(MODEL.min_value, v));
}

/** Fit on one half of the priced peers, measure on the other, swap, repeat.
 *  Four candidates are measured every time: the baseline (TVL x the
 *  training half's global median alone), radar-2's form (per-category
 *  multiples shrunk at k=3, growth 0.35, maturity, breadth), radar-5's
 *  candidate (a Huber-robust size curve in place of the flat multiple),
 *  and the shipped form (one global multiple, fitted growth, maturity,
 *  breadth). The dashboard publishes all eight numbers; the shipped
 *  form is the one that beat the baseline in both directions. The
 *  category form lost in both directions, and the size curve won one
 *  and lost one — which is why neither of them prices the board. The
 *  run also returns the shipped form's residuals on every priced
 *  peer (log10 of predicted over actual, full-data terms): radar-4's
 *  rank ranges are bootstrapped from exactly this error distribution,
 *  so the ranges inherit the validation's honesty instead of assuming
 *  a tidy parametric spread the record never promised. */
export function fitValidation(snapshot: Snapshot): { validation: Validation; terms: Terms; residuals: number[] } {
  const peers = pricedPeers(snapshot);
  const halfA = peers.filter((p) => hashSlug(p.slug) % 2 === 0);
  const halfB = peers.filter((p) => hashSlug(p.slug) % 2 === 1);
  const halves: ValidationHalf[] = [];
  for (const [train, test, fa, tb] of [
    [halfA, halfB, 'A', 'B'],
    [halfB, halfA, 'B', 'A'],
  ] as const) {
    const t = fitTerms(train, snapshot.as_of);
    const { table } = (() => {
      const byCat = new Map<string, number[]>();
      const all: number[] = [];
      for (const p of train) {
        const r = (p.mcap_usd as number) / p.tvl_usd;
        all.push(r);
        const key = p.category ?? '(uncategorised)';
        const arr = byCat.get(key) ?? [];
        arr.push(r);
        byCat.set(key, arr);
      }
      const g = median(all);
      const m = new Map<string, number>();
      for (const [key, rs] of byCat) m.set(key, (rs.length * median(rs) + MODEL.shrink_k * g) / (rs.length + MODEL.shrink_k));
      return { table: m };
    })();
    const baseline = medLogError(test, snapshot.as_of, (p) => predictValue(p, snapshot.as_of, { ...t, growthWeight: 0 }, false));
    const category = medLogError(test, snapshot.as_of, (p) => {
      const mult = table.get(p.category ?? '(uncategorised)') ?? t.global;
      const g = growthOf(p);
      const age = ageDays(snapshot.as_of, p.listed_at) ?? t.fallbackAge;
      let v = p.tvl_usd * mult * (1 + (g.pct / 100) * 0.35);
      v *= MODEL.maturity_floor + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
      v *= 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
      const cap = Math.max(MODEL.min_value, MODEL.value_cap_x_tvl * p.tvl_usd);
      return Math.min(cap, Math.max(MODEL.min_value, v));
    });
    const st = fitSizeCurve(train, snapshot.as_of);
    const sizecurve = medLogError(test, snapshot.as_of, (p) => predictSizeCurve(p, snapshot.as_of, st));
    const shipped = medLogError(test, snapshot.as_of, (p) => predictValue(p, snapshot.as_of, t, true));
    halves.push({
      fitted_on: fa,
      tested_on: tb,
      peers_tested: test.length,
      global_multiple: round4(t.global),
      fitted_growth_weight: t.growthWeight,
      baseline_error: round4(baseline),
      category_error: round4(category),
      sizecurve_error: round4(sizecurve),
      shipped_error: round4(shipped),
    });
  }
  const terms = fitTerms(peers, snapshot.as_of);
  const validation: Validation = {
    peers: peers.length,
    halves,
    shipped_growth_weight: terms.growthWeight,
    shipped_global_multiple: round4(terms.global),
    insample_baseline_error: round4(medLogError(peers, snapshot.as_of, (p) => predictValue(p, snapshot.as_of, { ...terms, growthWeight: 0 }, false))),
    insample_shipped_error: round4(medLogError(peers, snapshot.as_of, (p) => predictValue(p, snapshot.as_of, terms, true))),
  };
  const residuals = peers
    .map((p) => Math.log10(predictValue(p, snapshot.as_of, terms, true) / (p.mcap_usd as number)))
    .sort((a, b) => a - b);
  return { validation, terms, residuals };
}

/* ---------------- launch odds ---------------- */

export function tvlBand(tvl: number): string {
  if (tvl >= 1_000_000_000) return '>=1B';
  if (tvl >= 250_000_000) return '250M-1B';
  if (tvl >= 50_000_000) return '50-250M';
  if (tvl >= 10_000_000) return '10-50M';
  return '<10M';
}

export function ageBand(asOf: string, p: SnapshotProtocol): string {
  const a = ageDays(asOf, p.listed_at);
  if (a === null) return 'unknown';
  if (a >= MODEL.maturity_days) return '>=4y';
  if (a >= 730) return '2-4y';
  if (a >= 365) return '1-2y';
  return '<1y';
}

interface OddsContext {
  base: number;
  protocols: SnapshotProtocol[];
  byCat: Map<string, SnapshotProtocol[]>;
  byTvl: Map<string, SnapshotProtocol[]>;
  asOf: string;
}

/** The odds' whole world, built from any protocol set: the split-sample
 *  AUC below fits this context on one half of the universe and scores
 *  the other, so the builder takes the set it is given rather than
 *  reaching for the whole snapshot. */
function buildOddsContextFrom(protocols: SnapshotProtocol[], asOf: string): OddsContext {
  const byCat = new Map<string, SnapshotProtocol[]>();
  const byTvl = new Map<string, SnapshotProtocol[]>();
  for (const p of protocols) {
    const key = p.category ?? '(uncategorised)';
    const arr = byCat.get(key) ?? [];
    arr.push(p);
    byCat.set(key, arr);
    const band = tvlBand(p.tvl_usd);
    const arr2 = byTvl.get(band) ?? [];
    arr2.push(p);
    byTvl.set(band, arr2);
  }
  const launched = protocols.filter(recordsToken).length;
  return { base: protocols.length > 0 ? launched / protocols.length : 0, protocols, byCat, byTvl, asOf };
}

function buildOddsContext(snapshot: Snapshot): OddsContext {
  return buildOddsContextFrom(snapshot.protocols, snapshot.as_of);
}

function launchRate(rows: SnapshotProtocol[]): number {
  return rows.length > 0 ? rows.filter(recordsToken).length / rows.length : 0;
}

function shrinkRate(n: number, rate: number, prior: number, k: number): number {
  return (n * rate + k * prior) / (n + k);
}

/** The odds as a peer record (radar-5). Three two-way views of the
 *  context each answer the same question — of the protocols sharing
 *  two of this row's three coordinates, how many already record a
 *  token?
 *
 *  - category x TVL band, parented on the category's one-way rate;
 *  - category x age band, parented on the category's one-way rate;
 *  - TVL band x age band, parented on the TVL band's one-way rate.
 *
 *  Every cell is read leave-one-out — the protocol never counts
 *  toward its own odds — and shrunk toward its parent by the cell's
 *  size, so a thin cell borrows its parent's rate instead of
 *  inventing one. The three shrunk rates are combined with weights
 *  n + k, in proportion to the evidence behind each. Returns the
 *  odds and the total peer observations the estimate rests on.
 *  Radar-4's hierarchical odds (category, then TVL inside category,
 *  then age inside that) lost to this form in both split-sample
 *  directions — 0.658 / 0.647 against 0.724 / 0.751 — so the
 *  hierarchy no longer sets the odds; the validation panel prints
 *  the winning form's halves. */
export function launchOdds(p: SnapshotProtocol, ctx: OddsContext): { odds: number; cell: number; receipt: ReceiptOdds } {
  const ck = p.category ?? '(uncategorised)';
  const cat = ctx.byCat.get(ck) ?? [];
  const rCat = shrinkRate(cat.length, launchRate(cat), ctx.base, MODEL.odds_k_parent);
  const band = tvlBand(p.tvl_usd);
  const tvlRows = ctx.byTvl.get(band) ?? [];
  const rTvl = shrinkRate(tvlRows.length, launchRate(tvlRows), ctx.base, MODEL.odds_k_parent);
  const ab = ageBand(ctx.asOf, p);
  const cellDefs: { view: string; rows: SnapshotProtocol[]; parent: string; parentRate: number }[] = [
    { view: `category \u00d7 TVL band (${ck} \u00d7 ${band})`, rows: ctx.protocols.filter((q) => q !== p && (q.category ?? '(uncategorised)') === ck && tvlBand(q.tvl_usd) === band), parent: 'category rate', parentRate: rCat },
    { view: `category \u00d7 age band (${ck} \u00d7 ${ab})`, rows: ctx.protocols.filter((q) => q !== p && (q.category ?? '(uncategorised)') === ck && ageBand(ctx.asOf, q) === ab), parent: 'category rate', parentRate: rCat },
    { view: `TVL band \u00d7 age band (${band} \u00d7 ${ab})`, rows: ctx.protocols.filter((q) => q !== p && tvlBand(q.tvl_usd) === band && ageBand(ctx.asOf, q) === ab), parent: 'TVL-band rate', parentRate: rTvl },
  ];
  let num = 0;
  let den = 0;
  let cell = 0;
  const cellReceipts: ReceiptOddsCell[] = [];
  for (const c of cellDefs) {
    const launched = c.rows.filter(recordsToken).length;
    const r = shrinkRate(c.rows.length, launchRate(c.rows), c.parentRate, MODEL.odds_k_cell);
    const w = c.rows.length + MODEL.odds_k_cell;
    num += w * r;
    den += w;
    cell += c.rows.length;
    cellReceipts.push({
      view: c.view,
      n: c.rows.length,
      launched,
      rate: c.rows.length > 0 ? launched / c.rows.length : 0,
      parent: c.parent,
      parent_shrunk: c.parentRate,
      shrunk: r,
      weight: w,
    });
  }
  const combined = den > 0 ? num / den : ctx.base;
  const odds = clampOdds(combined);
  return {
    odds,
    cell,
    receipt: {
      base_rate: ctx.base,
      category_parent: { n: cat.length, launched: cat.filter(recordsToken).length, rate: launchRate(cat), shrunk: rCat },
      tvl_parent: { n: tvlRows.length, launched: tvlRows.filter(recordsToken).length, rate: launchRate(tvlRows), shrunk: rTvl },
      cells: cellReceipts,
      combined,
      clamped: combined < MODEL.odds_floor || combined > MODEL.odds_cap,
      launch_odds: odds,
      expected_value_usd: 0,
    },
  };
}

function clampOdds(x: number): number {
  return Math.round(Math.min(MODEL.odds_cap, Math.max(MODEL.odds_floor, x)) * 1000) / 1000;
}

/* ---------------- launch-odds AUC, split-sample ---------------- */

/** Area under the ROC curve by the rank-sum identity, ties sharing the
 *  average of the ranks they span: the probability that a randomly
 *  drawn launched protocol out-scores a randomly drawn unlaunched one,
 *  with half credit for a tie. A score that knows nothing — the base
 *  rate handed to every row alike — sits at exactly 0.5. */
function aucOf(scores: number[], launched: boolean[]): number {
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]! || a - b);
  const ranks = new Array<number>(scores.length);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && scores[order[j + 1]!] === scores[order[i]!]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[order[k]!] = avg;
    i = j + 1;
  }
  let pos = 0;
  let neg = 0;
  let rankSum = 0;
  for (let k = 0; k < scores.length; k++) {
    if (launched[k]) {
      pos++;
      rankSum += ranks[k]!;
    } else {
      neg++;
    }
  }
  if (pos === 0 || neg === 0) return 0.5;
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

/** The odds held to the value model's own standard: split the whole
 *  universe in two by the same slug hash, fit the odds' peer-record
 *  rates on one half only, score the other half's protocols with
 *  those borrowed rates, and measure how well the scores separate the
 *  half's launched protocols from its unlaunched ones. Swap, repeat,
 *  average. The scores measured are the shipped odds themselves —
 *  clamped to [0.03, 0.95] and rounded to three decimals before they
 *  are ranked, ties and all — not an unclamped idealisation of them.
 *  The shipped odds themselves are still fitted on all 758 — this is
 *  the out-of-sample estimate of how much signal they carry, printed
 *  on the cover next to the board they price. */
export function computeOddsAuc(snapshot: Snapshot): OddsValidation {
  const halfA = snapshot.protocols.filter((p) => hashSlug(p.slug) % 2 === 0);
  const halfB = snapshot.protocols.filter((p) => hashSlug(p.slug) % 2 === 1);
  const halves: OddsAucHalf[] = [];
  for (const [train, test, fa, tb] of [
    [halfA, halfB, 'A', 'B'],
    [halfB, halfA, 'B', 'A'],
  ] as const) {
    const ctx = buildOddsContextFrom(train, snapshot.as_of);
    const scores = test.map((p) => launchOdds(p, ctx).odds);
    const labels = test.map(recordsToken);
    halves.push({
      fitted_on: fa,
      tested_on: tb,
      protocols_tested: test.length,
      launched_tested: labels.filter(Boolean).length,
      auc: round4(aucOf(scores, labels)),
    });
  }
  return { halves, auc: round4((halves[0]!.auc + halves[1]!.auc) / 2), base_rate_auc: 0.5 };
}

/* ---------------- integrity flags ---------------- */

export const FLAG_NOTES: Record<string, string> = {
  'tvl-spike': 'TVL moved 40% or more in 7 days: the size this value rests on is a week old and moving',
  'no-age': 'no listed_at in the record: its no-token age is the board median, not its own',
  'no-7d': 'no 7-day change in the record: growth reads as 0 for this row',
  'single-chain': 'live on one chain only: a launch reaches the narrowest base',
  uncategorised: 'DefiLlama names no category for it: its peer evidence is the whole market\u2019s',
  'thin-peers': 'fewer than 4 priced peers in its category: the category evidence is thin',
  'at-cap': 'the model\u2019s raw value hit the 3x TVL cap: the row is priced at the ceiling, not at its figure',
};

/** What the record itself leaves doubtful about a row, from its own fields. */
export function integrityFlags(
  p: SnapshotProtocol,
  parts: ModelParts,
  capped: boolean,
): string[] {
  const flags: string[] = [];
  if (p.change_7d !== null && Math.abs(p.change_7d) >= 40) flags.push('tvl-spike');
  if (p.listed_at === null) flags.push('no-age');
  if (p.change_7d === null) flags.push('no-7d');
  if (p.chains.length <= 1) flags.push('single-chain');
  if (p.category === null) flags.push('uncategorised');
  if (parts.category_peers < 4) flags.push('thin-peers');
  if (capped) flags.push('at-cap');
  return flags;
}

/* ---------------- farm plans, costed ---------------- */

/** Per-transaction network cost by chain: a display range, and the
 *  midpoint the verdict arithmetic spends. */
function chainCost(chain: string): { gas: string; kind: string; mid: number } {
  const c = chain.toLowerCase();
  if (c.includes('ethereum')) return { gas: '$6-25 per transaction in gas', kind: 'Ethereum mainnet', mid: 15 };
  if (c.includes('solana')) return { gas: 'under $0.05 per transaction in fees', kind: 'Solana', mid: 0.05 };
  if (c.includes('bitcoin')) return { gas: '$1-6 per transaction in fees', kind: 'Bitcoin', mid: 3 };
  if (c.includes('bnb') || c.includes('bsc')) return { gas: '$0.10-0.60 per transaction in gas', kind: 'BNB Chain', mid: 0.35 };
  if (c.includes('base') || c.includes('arbitrum') || c.includes('optimism') || c.includes('zksync') || c.includes('linea') || c.includes('scroll') || c.includes('mantle') || c.includes('blast') || c.includes('mode')) {
    return { gas: '$0.05-0.50 per transaction in gas', kind: `${chain} (an Ethereum layer-2)`, mid: 0.25 };
  }
  return { gas: '$0.10-1.00 per transaction in typical fees', kind: chain, mid: 0.5 };
}

/** Position size for one wallet, scaled to the protocol's own TVL so the plan stays realistic. */
function capitalFor(p: SnapshotProtocol): { text: string; mid: number } {
  if (p.tvl_usd >= 1_000_000_000) return { text: '$1,000-2,500', mid: 1750 };
  if (p.tvl_usd >= 250_000_000) return { text: '$500-1,500', mid: 1000 };
  if (p.tvl_usd >= 50_000_000) return { text: '$250-750', mid: 500 };
  if (p.tvl_usd >= 10_000_000) return { text: '$150-400', mid: 275 };
  return { text: '$75-250', mid: 160 };
}

interface Playbook {
  open: string;
  core1: (p: SnapshotProtocol, chain: string) => string;
  core2: (p: SnapshotProtocol, chain: string) => string;
}

const PLAYBOOKS: Record<string, Playbook> = {
  Lending: {
    open: 'lending market',
    core1: (p, ch) => `Supply ${capitalFor(p).text} of a major asset (ETH, a stablecoin or the chain's gas token) as collateral in ${p.name} on ${ch}; a plain supply position is the activity most points programmes count first`,
    core2: (p) => `Borrow 30-40% against that collateral and repay within the week, twice a month: completed borrow-repay cycles show real usage of ${p.name} without carrying liquidation risk for long`,
  },
  Dexs: {
    open: 'exchange',
    core1: (p, ch) => `Swap both directions weekly in ${p.name} on ${ch} - $100-300 per swap across two or three pairs - so your wallet shows genuine volume rather than one rehearsed trade`,
    core2: (p) => `Add ${capitalFor(p).text} of liquidity to a core pair for at least a month and claim fees weekly; LP positions that survive a full month are the ones snapshots usually reward`,
  },
  'Liquid Staking': {
    open: 'liquid staking protocol',
    core1: (p, ch) => `Stake ${capitalFor(p).text} of the native asset through ${p.name} on ${ch} and hold the liquid staking token you receive; unstaked round trips inside a day rarely count`,
    core2: (p) => `Put the staking token to work once - as collateral in a lending market or in a paired liquidity pool - and leave it there; a second layer of real usage separates farmers from passers-by`,
  },
  Bridge: {
    open: 'bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p).text} into ${ch} through ${p.name} and bridge a smaller amount back a week later; completed round trips on distinct days are the pattern bridge programmes record`,
    core2: (p) => `Use a second route or a second destination chain the following week, keeping each transfer large enough to matter and never splitting one move into dust`,
  },
  'Cross Chain Bridge': {
    open: 'cross-chain bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p).text} into ${ch} through ${p.name} and bridge a smaller amount back a week later; completed round trips on distinct days are the pattern bridge programmes record`,
    core2: (p) => `Use a second route or a second destination chain the following week, keeping each transfer large enough to matter and never splitting one move into dust`,
  },
  'Canonical Bridge': {
    open: 'canonical bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p).text} into ${ch} through ${p.name} and leave it working on the far side for at least two weeks; canonical bridges reward capital that stays`,
    core2: (p) => `Bridge a second, smaller amount on a different day and use one native application after crossing, so the wallet reads as a resident of the chain, not a tourist`,
  },
  CDP: {
    open: 'collateralised debt protocol',
    core1: (p, ch) => `Open a vault in ${p.name} on ${ch} with ${capitalFor(p).text} of collateral at a conservative ratio (keep the health factor above 2) and mint a small amount of its stablecoin`,
    core2: (p) => `Use the minted stablecoin once inside the ecosystem - a swap or a deposit - then repay part of the debt monthly; an ageing, well-kept vault is the strongest signal a CDP can record`,
  },
  Derivatives: {
    open: 'derivatives venue',
    core1: (p, ch) => `Deposit ${capitalFor(p).text} of margin in ${p.name} on ${ch} and open small positions (never more than 2x) on both the long and short side across a month, closing each within days`,
    core2: (p) => `Trade a second market the venue lists and keep total volume steady week to week; consistent modest volume outranks one large spike in most fee-and-points programmes`,
  },
  Yield: {
    open: 'yield protocol',
    core1: (p, ch) => `Deposit ${capitalFor(p).text} into a flagship vault of ${p.name} on ${ch} and leave it for a full quarter; vault age is the first thing yield programmes measure`,
    core2: (p) => `Compound or top up monthly and try a second vault with a different strategy, so the wallet shows allocation decisions rather than a single park-and-forget deposit`,
  },
  'Yield Aggregator': {
    open: 'yield aggregator',
    core1: (p, ch) => `Deposit ${capitalFor(p).text} into a flagship vault of ${p.name} on ${ch} and leave it for a full quarter; vault age is the first thing yield programmes measure`,
    core2: (p) => `Rotate once between two vaults after the first month and keep the rest parked; one deliberate rotation shows intent without churning fees away`,
  },
  RWA: {
    open: 'real-world asset protocol',
    core1: (p, ch) => `Complete onboarding and any KYC ${p.name} asks for, then subscribe ${capitalFor(p).text} to its shortest-duration asset on ${ch}; verified holders are the scarcest wallets an RWA protocol has`,
    core2: (p) => `Hold through at least one full interest or redemption cycle and, if a secondary market exists, make one small trade there; completed cycles are what RWA teams report to their boards`,
  },
  'Risk Curators': {
    open: 'risk-curated vault protocol',
    core1: (p, ch) => `Allocate ${capitalFor(p).text} across two vaults curated through ${p.name} on ${ch}, favouring curators with published risk reports; a split allocation shows you read them`,
    core2: (p) => `Review the position monthly against the curator's own updates and rebalance once if a vault's risk changes; documented, deliberate moves are what curator programmes remember`,
  },
  'Onchain Capital Allocator': {
    open: 'onchain capital allocator',
    core1: (p, ch) => `Allocate ${capitalFor(p).text} across two vaults or strategies in ${p.name} on ${ch}, favouring the longest-running ones; a split allocation shows you read the track record`,
    core2: (p) => `Review the position monthly and rebalance once if performance or risk shifts; documented, deliberate moves are what allocator programmes remember`,
  },
  'Leveraged Farming': {
    open: 'leveraged farming protocol',
    core1: (p, ch) => `Open one small leveraged position (2-3x at most) in ${p.name} on ${ch} with ${capitalFor(p).text} of equity and monitor it daily for the first week`,
    core2: (p) => `Close, take stock, and reopen at a similar size the next month rather than raising leverage; surviving a full cycle at modest leverage is the record that matters`,
  },
};

const DEFAULT_PLAYBOOK: Playbook = {
  open: 'protocol',
  core1: (p, ch) => `Make ${p.name}'s core action on ${ch} with ${capitalFor(p).text} - the deposit, stake or trade its front page leads with - and complete it fully rather than testing with dust`,
  core2: (p) => `Repeat the core action on a second week and try one adjacent feature (a second pool, market or chain), so the wallet shows breadth as well as a first touch`,
};

/** The plan, with each step's spend and hours as numbers the verdict can
 *  total: spend is gas at the chain's midpoint (capital is carried
 *  separately — it is held in the position, not spent), hours are the
 *  campaign's whole time, setup to weekly rhythm. */
export function farmPlan(p: SnapshotProtocol): FarmStep[] {
  const book = PLAYBOOKS[p.category ?? ''] ?? DEFAULT_PLAYBOOK;
  const mainChain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const cost = chainCost(mainChain);
  const cap = capitalFor(p);
  const multi = p.chains.length > 1 ? ` It also runs on ${p.chains.slice(1, 4).join(', ')}.` : '';
  const steps: FarmStep[] = [
    {
      text: `Research ${p.name} before spending anything: read its docs and points or rewards page end to end, join its official Discord or Telegram, and note exactly which actions it says it tracks.${multi}`,
      cost: 'free',
      time: '30-45 minutes, once',
      spend_usd: 0,
      hours: 0.6,
      capital_usd: 0,
    },
    {
      text: `Set up a fresh wallet for ${cost.kind} and fund it with ${cap.text} plus a little extra for fees; a dedicated wallet keeps the whole campaign in one place if a snapshot is ever announced`,
      cost: cost.gas,
      time: '20 minutes, once',
      spend_usd: cost.mid,
      hours: 0.33,
      capital_usd: cap.mid,
    },
    { text: book.core1(p, mainChain), cost: cost.gas, time: '15-30 minutes', spend_usd: 2 * cost.mid, hours: 0.4, capital_usd: 0 },
    { text: book.core2(p, mainChain), cost: cost.gas, time: '20-40 minutes, spread over a month', spend_usd: 3 * cost.mid, hours: 0.75, capital_usd: 0 },
    {
      text: `Keep a weekly rhythm for 6-8 weeks: one or two genuine uses of ${p.name} each week, amounts and days varied, and never more than you can leave untouched for a quarter`,
      cost: `${cost.gas}, weekly`,
      time: '15 minutes a week for 6-8 weeks',
      spend_usd: 7 * cost.mid,
      hours: 1.75,
      capital_usd: 0,
    },
    {
      text: `Take part in governance and community life where it exists - a forum account, a snapshot vote, one piece of specific feedback on the product; these cost nothing and are hard to fake at scale`,
      cost: 'free',
      time: 'about an hour a month',
      spend_usd: round2(0.5 * cost.mid),
      hours: 1,
      capital_usd: 0,
    },
    {
      text: `Log every transaction (date, action, amount, hash) in a simple sheet from day one, and stop adding the moment ${p.name} announces a snapshot or token terms: activity after an announcement is the activity programmes discount`,
      cost: 'free',
      time: '5 minutes per session',
      spend_usd: 0,
      hours: 0.6,
      capital_usd: 0,
    },
  ];
  return steps;
}

/** The plan totalled and judged: expected value is the row's implied
 *  value times its launch odds times the stated pool assumption; the
 *  verdict compares that with what the plan actually spends. */
export function verdictFor(implied: number, odds: number, plan: FarmStep[]): Verdict {
  const spend = round2(plan.reduce((s, x) => s + x.spend_usd, 0));
  const hours = round2(plan.reduce((s, x) => s + x.hours, 0));
  const capital = plan.reduce((s, x) => s + x.capital_usd, 0);
  const ev = Math.round(implied * odds * (MODEL.pool_share / MODEL.pool_wallets));
  const netPerHour = hours > 0 ? round2((ev - spend) / hours) : 0;
  const label: Verdict['label'] = ev < spend ? 'SKIP' : ev >= MODEL.farm_ev_multiple * spend && netPerHour >= MODEL.farm_net_per_hour ? 'FARM' : 'MARGINAL';
  return { label, spend_usd: spend, hours, capital_usd: capital, farmer_ev_usd: ev, net_per_hour_usd: netPerHour };
}

/** One farm step as a single board string: action, then cost, then time (the gate wants 20-600 chars). */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and re-check the protocol's own page weekly.`;
  return s;
}

/* ---------------- rank ranges: a residual bootstrap ---------------- */

/** mulberry32: a small deterministic PRNG. The seed is a model constant,
 *  so the bootstrap below draws the same resamples on every run and two
 *  builds of the same snapshot agree byte for byte. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quantileOf(sortedXs: number[], q: number): number {
  if (sortedXs.length === 0) return 0;
  const idx = Math.min(sortedXs.length - 1, Math.max(0, Math.ceil(q * sortedXs.length) - 1));
  return sortedXs[idx]!;
}

/** How far a row's rank could honestly move, given how wrong the value
 *  model provably is. Each resample re-prices the whole board: every
 *  row's implied value is multiplied by 10 raised to a residual drawn
 *  at random (with replacement) from the shipped form's residuals on
 *  the priced peers — the model's own measured error distribution,
 *  fat tails and all, not a fitted normal. The board is re-ranked
 *  (ties broken by the published order, so every resample is a strict
 *  ranking), and after MODEL.bootstrap_b resamples each row keeps the
 *  p10 and p90 of the ranks it landed in: the middle 80% of where its
 *  own error bars put it. Values arrive in published board order and
 *  ranges come back in the same order. */
export function computeRankRanges(values: number[], residuals: number[]): { low: number; high: number }[] {
  const n = values.length;
  const point = values.map((_, i) => ({ low: i + 1, high: i + 1 }));
  if (n === 0 || residuals.length === 0) return point;
  const rand = mulberry32(MODEL.bootstrap_seed);
  const seen: number[][] = values.map(() => []);
  const baseOrder = values.map((_, i) => i);
  for (let b = 0; b < MODEL.bootstrap_b; b++) {
    const perturbed = values.map((v) => v * Math.pow(10, residuals[Math.floor(rand() * residuals.length)]!));
    const order = [...baseOrder].sort((x, y) => perturbed[y]! - perturbed[x]! || x - y);
    for (let pos = 0; pos < n; pos++) seen[order[pos]!]!.push(pos + 1);
  }
  return values.map((_, i) => {
    const s = [...seen[i]!].sort((a, b) => a - b);
    return { low: quantileOf(s, 0.1), high: quantileOf(s, 0.9) };
  });
}

/* ---------------- board + dashboard data ---------------- */

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { table, global } = categoryMultiples(snapshot);
  const catPeers = new Map(table.map((t) => [t.category, t.peers]));
  const { validation, terms, residuals } = fitValidation(snapshot);
  const oddsValidation = computeOddsAuc(snapshot);
  const oddsCtx = buildOddsContext(snapshot);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = snapshot.protocols.find((q) => q.slug === slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const ages = [...chosen.values()].map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const fallbackAge = ages.length > 0 ? Math.round(median(ages)) : 365;
  const scoreTerms: Terms = { global: terms.global, growthWeight: terms.growthWeight, fallbackAge };
  const plans = new Map<string, FarmStep[]>();
  const cells = new Map<string, number>();
  const scored = [...chosen.values()].map((p) => {
    const peers = catPeers.get(p.category ?? '(uncategorised)') ?? 0;
    const { implied, parts, capped, receipt: valueReceipt } = score(p, snapshot.as_of, scoreTerms, peers);
    const { odds, cell, receipt: oddsReceipt } = launchOdds(p, oddsCtx);
    cells.set(p.slug, cell);
    const plan = farmPlan(p);
    plans.set(p.slug, plan);
    const verdict = verdictFor(implied, odds, plan);
    const expected = Math.round(implied * odds);
    oddsReceipt.expected_value_usd = expected;
    const farmReceipt: ReceiptFarm = {
      pool_share: MODEL.pool_share,
      pool_wallets: MODEL.pool_wallets,
      pool_usd: round2(implied * MODEL.pool_share),
      per_wallet_usd: round2((implied * MODEL.pool_share) / MODEL.pool_wallets),
      ev_exact_usd: round2(implied * odds * (MODEL.pool_share / MODEL.pool_wallets)),
      farmer_ev_usd: verdict.farmer_ev_usd,
      spend_usd: verdict.spend_usd,
      hours: verdict.hours,
      capital_usd: verdict.capital_usd,
      net_usd: round2(verdict.farmer_ev_usd - verdict.spend_usd),
      net_per_hour_usd: verdict.net_per_hour_usd,
      ev_multiple: verdict.spend_usd > 0 ? round2(verdict.farmer_ev_usd / verdict.spend_usd) : null,
      ev_multiple_needed: MODEL.farm_ev_multiple,
      net_per_hour_needed: MODEL.farm_net_per_hour,
      label: verdict.label,
    };
    return {
      p,
      implied,
      parts,
      flags: integrityFlags(p, parts, capped),
      odds,
      expected,
      verdict,
      receipt: { value: valueReceipt, odds: oddsReceipt, farm: farmReceipt },
    };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const ranges = computeRankRanges(scored.map((s) => s.implied), residuals);
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    rank_low: ranges[i]!.low,
    rank_high: ranges[i]!.high,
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
    watchlist: watch.has(s.p.slug),
    age_days: s.parts.age_days,
    implied_value_usd: s.implied,
    launch_odds: s.odds,
    expected_value_usd: s.expected,
    flags: s.flags,
    verdict: s.verdict,
    model: s.parts,
    farm_steps: plans.get(s.p.slug)!.map(stepText),
  }));
  const boardSlugs = new Set(board.map((r) => r.slug));
  const live: LiveRow[] = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, 36)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd ?? 0,
      ratio: p.tvl_usd > 0 ? round4((p.mcap_usd ?? 0) / p.tvl_usd) : 0,
      change_7d: p.change_7d,
    }));
  const universe: UniverseRow[] = snapshot.protocols.map((p) => {
    if (boardSlugs.has(p.slug)) {
      return { slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, disposition: 'ranked' as const, reason: watch.has(p.slug) ? 'on the board, and on the house watchlist' : 'on the board' };
    }
    if (recordsToken(p)) {
      return {
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        disposition: 'live-token' as const,
        reason: `records a token${p.symbol ? ` (${p.symbol})` : ''}: already launched, so it is evidence, not a candidate`,
      };
    }
    return {
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      disposition: 'set-aside' as const,
      reason: setAsideReason(p) ?? 'outside the board\u2019s rules',
    };
  });
  const receiptBySlug = new Map(scored.map((s) => [s.p.slug, s.receipt] as const));
  const radarBase = board.map((r) => {
    const { farm_steps, ...rest } = r;
    return { ...rest, steps: plans.get(r.slug)!, odds_cell: cells.get(r.slug)!, receipt: receiptBySlug.get(r.slug)! };
  });
  const scores = computeRadarScores(radarBase);
  const radarRows: RadarRow[] = radarBase.map((r, i) => ({
    ...r,
    radar_score: scores[i]!,
    sensitivity: computeSensitivity({
      implied: r.implied_value_usd,
      odds: r.launch_odds,
      spend: r.verdict.spend_usd,
      hours: r.verdict.hours,
      label: r.verdict.label,
    }),
  }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model: { ...MODEL, growth_weight: terms.growthWeight },
    global_multiple: round4(terms.global),
    base_launch_rate: round4(oddsCtx.base),
    categories: table,
    scanned: snapshot.protocols.length,
    board_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    live_size: live.length,
    validation,
    odds_validation: oddsValidation,
    flag_notes: FLAG_NOTES,
    rows: radarRows,
    score_weights: SCORE_WEIGHTS,
    calibration: computeCalibration(snapshot.protocols, oddsCtx),
    weekly_plan: buildWeeklyPlan(radarRows),
    live,
    universe,
  };
  return { board, radar };
}

/** The weekly farm plan (radar-6, presentation): the FARM rows'
 *  campaigns, coordinated into one start week. Every farm plan opens
 *  with the same three one-time steps — research, wallet setup, first
 *  allocation — so the start week schedules exactly those, for every
 *  FARM protocol, sequenced by the verdict's own net $/h (highest
 *  first, board rank breaking ties) and dealt evenly across the seven
 *  days. The remaining steps are each campaign's ongoing rhythm —
 *  spread over a month, a quarter, the following weeks — so they are
 *  totalled separately below the week, not squeezed into it. Every
 *  figure is a sum of the per-row step fields the dashboard already
 *  prints, rounded to cents at each total, so the week re-adds to the
 *  rows exactly. */
export function buildWeeklyPlan(rows: RadarRow[]): WeeklyPlan {
  const START_STEPS = 3;
  const farm = rows
    .filter((r) => r.verdict.label === 'FARM')
    .sort((a, b) => b.verdict.net_per_hour_usd - a.verdict.net_per_hour_usd || a.rank - b.rank);
  const perDay = Math.max(1, Math.ceil(farm.length / 7));
  const days: WeeklyPlanDay[] = [];
  for (let d = 0; d < 7; d++) {
    const entries: WeeklyPlanEntry[] = farm.slice(d * perDay, (d + 1) * perDay).map((r) => {
      const start = r.steps.slice(0, START_STEPS);
      return {
        slug: r.slug,
        name: r.name,
        rank: r.rank,
        net_per_hour_usd: r.verdict.net_per_hour_usd,
        hours: round2(start.reduce((s, x) => s + x.hours, 0)),
        spend_usd: round2(start.reduce((s, x) => s + x.spend_usd, 0)),
        capital_usd: start.reduce((s, x) => s + x.capital_usd, 0),
      };
    });
    days.push({
      day: d + 1,
      entries,
      hours: round2(entries.reduce((s, e) => s + e.hours, 0)),
      spend_usd: round2(entries.reduce((s, e) => s + e.spend_usd, 0)),
      capital_usd: entries.reduce((s, e) => s + e.capital_usd, 0),
    });
  }
  const ongoingSteps: WeeklyPlan['ongoing_steps'] = [];
  if (farm.length > 0) {
    for (let i = START_STEPS; i < farm[0]!.steps.length; i++) {
      ongoingSteps.push({
        time: farm[0]!.steps[i]!.time,
        hours: round2(farm.reduce((s, r) => s + (r.steps[i]?.hours ?? 0), 0)),
        spend_usd: round2(farm.reduce((s, r) => s + (r.steps[i]?.spend_usd ?? 0), 0)),
      });
    }
  }
  return {
    basis:
      'The start week: every FARM campaign is begun this week, with its three one-time opening steps (research, wallet setup, first allocation), sequenced by net $/h, highest first, and dealt evenly across the seven days. The plans\u2019 later steps are an ongoing rhythm spread over the following weeks and months; they are totalled separately under the week, not scheduled into it.',
    farm_count: farm.length,
    start_step_count: START_STEPS,
    days,
    week_hours: round2(days.reduce((s, d) => s + d.hours, 0)),
    week_spend_usd: round2(days.reduce((s, d) => s + d.spend_usd, 0)),
    week_capital_usd: days.reduce((s, d) => s + d.capital_usd, 0),
    ongoing_hours: round2(ongoingSteps.reduce((s, x) => s + x.hours, 0)),
    ongoing_spend_usd: round2(ongoingSteps.reduce((s, x) => s + x.spend_usd, 0)),
    ongoing_steps: ongoingSteps,
  };
}

/* ---------------- radar-7: score, sensitivity, calibration ---------------- */

export const SCORE_WEIGHTS = { upside: 0.4, odds: 0.35, integrity: 0.25 };

/** The radar score, per row: upside is the midrank percentile of the
 *  row's implied-value-over-TVL ratio across the whole board (a ratio
 *  and its logarithm rank identically, so the raw ratio is ranked),
 *  odds is the row's launch odds on a 0-100 scale, integrity starts
 *  at 100 and loses 20 per flag. Blended at SCORE_WEIGHTS and rounded
 *  to a whole number; the components ship beside it so the blend can
 *  be re-added by hand. */
export function computeRadarScores(
  rows: { implied_value_usd: number; tvl_usd: number; launch_odds: number; flags: string[] }[],
): RadarScore[] {
  const n = rows.length;
  const ratios = rows.map((r) => (r.tvl_usd > 0 ? r.implied_value_usd / r.tvl_usd : 0));
  return rows.map((r, i) => {
    let less = 0;
    let equal = 0;
    for (let j = 0; j < n; j++) {
      if (ratios[j]! < ratios[i]!) less++;
      else if (ratios[j] === ratios[i]) equal++;
    }
    const upside = Math.round(((less + 0.5 * equal) / n) * 1000) / 10;
    const odds = Math.round(r.launch_odds * 1000) / 10;
    const integrity = Math.max(0, 100 - 20 * r.flags.length);
    const score = Math.round(SCORE_WEIGHTS.upside * upside + SCORE_WEIGHTS.odds * odds + SCORE_WEIGHTS.integrity * integrity);
    return { score, upside, odds, integrity };
  });
}

const LABEL_RANK: Record<Verdict['label'], number> = { SKIP: 0, MARGINAL: 1, FARM: 2 };

/** The shipped verdict rule re-run at stated totals: verdictFor reads
 *  only the plan's summed spend and hours plus the given value and
 *  odds, so a one-line synthetic plan re-runs the rule exactly — the
 *  sensitivity thresholds below are the rule's own answers, not an
 *  approximation of them. */
function labelAt(implied: number, odds: number, spend: number, hours: number): Verdict['label'] {
  const plan: FarmStep[] = [{ text: '', cost: '', time: '', spend_usd: spend, hours, capital_usd: 0 }];
  return verdictFor(implied, odds, plan).label;
}

/** Smallest x in [lo, hi] whose label rank reaches target, where the
 *  rank never falls as x rises; null when even hi falls short, and lo
 *  itself when lo already reaches. Fifty bisection steps put the
 *  answer far inside the precision the dashboard prints. */
function minForRank(rankAt: (x: number) => number, target: number, lo: number, hi: number): number | null {
  if (rankAt(hi) < target) return null;
  if (rankAt(lo) >= target) return lo;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (rankAt(mid) >= target) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Largest x in [lo, hi] whose label rank still reaches target, where
 *  the rank never rises as x rises (plan spend); null when even lo
 *  falls short. */
function maxForRank(rankAt: (x: number) => number, target: number, lo: number, hi: number): number | null {
  if (rankAt(lo) < target) return null;
  if (rankAt(hi) >= target) return hi;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (rankAt(mid) >= target) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** What flips this verdict: up to three thresholds, each found by
 *  re-running verdictFor at perturbed inputs until the label changes.
 *  Only thresholds that genuinely flip the label inside the stated
 *  ranges are reported; a row that cannot reach FARM even at the 95%
 *  odds cap simply has no such line. */
export function computeSensitivity(row: {
  implied: number;
  odds: number;
  spend: number;
  hours: number;
  label: Verdict['label'];
}): SensitivityFlip[] {
  const { implied, odds, spend, hours, label } = row;
  const byOdds = (o: number) => LABEL_RANK[labelAt(implied, o, spend, hours)];
  const bySpend = (s: number) => LABEL_RANK[labelAt(implied, odds, s, hours)];
  const byValue = (m: number) => LABEL_RANK[labelAt(implied * m, odds, spend, hours)];
  // Thresholds are snapped to the precision the dashboard prints, in
  // the direction that keeps the printed claim exactly true: a
  // 'reach' or 'hold' threshold is rounded UP to the next printed
  // step, so the printed figure itself achieves (or holds) the label;
  // a 'drop' or spend threshold is rounded DOWN, so crossing under
  // (or over) the printed figure genuinely flips the label. A flip
  // whose snapped threshold escapes the row's own position is omitted
  // rather than printed loosely.
  const snap = (x: number, step: number, dir: 1 | -1, digits: number) => {
    const raw = dir === 1 ? Math.ceil((x - 1e-9) / step) * step : Math.floor((x + 1e-9) / step) * step;
    const f = Math.pow(10, digits);
    return Math.round(raw * f) / f;
  };
  const up = (x: number, step: number) => snap(x, step, 1, 3);
  const dn = (x: number, step: number) => snap(x, step, -1, 3);
  const upC = (x: number, step: number) => snap(x, step, 1, 2);
  const flips: (SensitivityFlip | null)[] = [];
  if (label === 'FARM') {
    const ev = implied * odds * (MODEL.pool_share / MODEL.pool_wallets);
    const tOdds = minForRank(byOdds, LABEL_RANK.FARM, MODEL.odds_floor, odds);
    const sOdds = tOdds !== null && tOdds > MODEL.odds_floor ? up(tOdds, 0.001) : null;
    flips.push(
      sOdds !== null && sOdds <= odds
        ? { metric: 'odds', kind: 'hold', to_label: labelAt(implied, Math.max(MODEL.odds_floor, tOdds - 0.002), spend, hours), threshold: sOdds }
        : null,
    );
    const tVal = minForRank(byValue, LABEL_RANK.FARM, 0.001, 1);
    const sVal = tVal !== null && tVal > 0.001 ? upC(tVal, 0.01) : null;
    flips.push(
      sVal !== null && sVal <= 1
        ? { metric: 'value', kind: 'hold', to_label: labelAt(implied * Math.max(0.001, tVal - 0.01), odds, spend, hours), threshold: sVal }
        : null,
    );
    const tSpend = maxForRank(bySpend, LABEL_RANK.FARM, spend, Math.max(spend + 1, ev));
    const sSpend = tSpend !== null ? dn(tSpend, 0.01) : null;
    flips.push(
      sSpend !== null && sSpend > spend
        ? { metric: 'spend', kind: 'hold', to_label: labelAt(implied, odds, tSpend + 1, hours), threshold: sSpend }
        : null,
    );
  } else if (label === 'MARGINAL') {
    const tOdds = minForRank(byOdds, LABEL_RANK.FARM, odds, MODEL.odds_cap);
    const sOdds = tOdds !== null ? up(tOdds, 0.001) : null;
    flips.push(sOdds !== null && sOdds > odds && sOdds <= MODEL.odds_cap ? { metric: 'odds', kind: 'reach', to_label: 'FARM', threshold: sOdds } : null);
    const tSpend = maxForRank(bySpend, LABEL_RANK.FARM, 0, spend);
    const sSpend = tSpend !== null ? dn(tSpend, 0.01) : null;
    flips.push(sSpend !== null && sSpend < spend && sSpend >= 0 ? { metric: 'spend', kind: 'reach', to_label: 'FARM', threshold: sSpend } : null);
    const tDrop = minForRank(byOdds, LABEL_RANK.MARGINAL, MODEL.odds_floor, odds);
    const sDrop = tDrop !== null && tDrop > MODEL.odds_floor ? dn(tDrop, 0.001) : null;
    flips.push(sDrop !== null && sDrop <= odds && sDrop >= MODEL.odds_floor ? { metric: 'odds', kind: 'drop', to_label: 'SKIP', threshold: sDrop } : null);
    const tVal = minForRank(byValue, LABEL_RANK.FARM, 1, 20);
    const sVal = tVal !== null ? upC(tVal, 0.01) : null;
    flips.push(sVal !== null && sVal > 1 ? { metric: 'value', kind: 'reach', to_label: 'FARM', threshold: sVal } : null);
  } else {
    const tOdds = minForRank(byOdds, LABEL_RANK.MARGINAL, odds, MODEL.odds_cap);
    const sOdds = tOdds !== null ? up(tOdds, 0.001) : null;
    flips.push(sOdds !== null && sOdds > odds && sOdds <= MODEL.odds_cap ? { metric: 'odds', kind: 'reach', to_label: 'MARGINAL', threshold: sOdds } : null);
    const tVal = minForRank(byValue, LABEL_RANK.MARGINAL, 1, 20);
    const sVal = tVal !== null ? upC(tVal, 0.01) : null;
    flips.push(sVal !== null && sVal > 1 ? { metric: 'value', kind: 'reach', to_label: 'MARGINAL', threshold: sVal } : null);
    const tFarm = minForRank(byOdds, LABEL_RANK.FARM, odds, MODEL.odds_cap);
    const sFarm = tFarm !== null ? up(tFarm, 0.001) : null;
    flips.push(sFarm !== null && sFarm > odds && sFarm <= MODEL.odds_cap ? { metric: 'odds', kind: 'reach', to_label: 'FARM', threshold: sFarm } : null);
  }
  return flips.filter((f): f is SensitivityFlip => f !== null).slice(0, 3);
}

/** The calibration check: score every protocol in the universe with
 *  the shipped odds function and compare, decile by decile, what the
 *  odds said with the share that actually records a token. The odds
 *  cells are read leave-one-out by construction, so no protocol's own
 *  outcome inflates its cell; the parents are market-wide rates. */
export function computeCalibration(protocols: SnapshotProtocol[], ctx: OddsContext): Calibration {
  const bins: CalibrationBin[] = [];
  const sums: number[] = [];
  for (let b = 0; b < 10; b++) {
    bins.push({ lo: b / 10, hi: (b + 1) / 10, n: 0, predicted: 0, launched: 0, rate: 0 });
    sums.push(0);
  }
  let launchedTotal = 0;
  for (const p of protocols) {
    const { odds } = launchOdds(p, ctx);
    const idx = Math.min(9, Math.floor(odds * 10));
    bins[idx]!.n++;
    sums[idx]! += odds;
    if (recordsToken(p)) {
      bins[idx]!.launched++;
      launchedTotal++;
    }
  }
  let gap = 0;
  for (let b = 0; b < 10; b++) {
    const bin = bins[b]!;
    if (bin.n > 0) {
      bin.predicted = round4(sums[b]! / bin.n);
      bin.rate = round4(bin.launched / bin.n);
      gap += bin.n * Math.abs(bin.predicted - bin.rate);
    }
  }
  return { bins, protocols: protocols.length, launched: launchedTotal, mean_abs_gap: round4(protocols.length > 0 ? gap / protocols.length : 0) };
}

const KNOWN_FLAGS = new Set(Object.keys(FLAG_NOTES));
const VERDICT_LABELS = new Set(['FARM', 'MARGINAL', 'SKIP']);

/** The gate's shape, checked before anything is written: null when the board is valid. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'a slug appears twice';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const r of board) if (!known.has(r.slug)) return `invented slug ${r.slug}`;
  for (const slug of snapshot.watchlist) if (!slugs.has(slug)) return `watchlist slug ${slug} missing`;
  let prev = Number.POSITIVE_INFINITY;
  const values = new Set<number>();
  board.forEach((r, i) => {
    if (r.rank !== i + 1) return;
    if (!(r.implied_value_usd > 0) || r.implied_value_usd > 100_000_000_000_000) throw new Error(`row ${r.slug}: implied value out of range`);
    if (r.implied_value_usd > prev) throw new Error(`row ${r.slug}: implied value rises with rank`);
    prev = r.implied_value_usd;
    values.add(r.implied_value_usd);
    if (!(r.rank_low >= 1 && r.rank_low <= r.rank_high && r.rank_high <= board.length)) throw new Error(`row ${r.slug}: rank range ${r.rank_low}-${r.rank_high} out of shape`);
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) throw new Error(`row ${r.slug}: ${r.farm_steps.length} farm steps`);
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) throw new Error(`row ${r.slug}: a farm step is ${t.length} chars`);
    }
    if (!(r.launch_odds >= MODEL.odds_floor && r.launch_odds <= MODEL.odds_cap)) throw new Error(`row ${r.slug}: launch odds ${r.launch_odds} outside the clamp`);
    if (Math.abs(r.expected_value_usd - Math.round(r.implied_value_usd * r.launch_odds)) > 1) throw new Error(`row ${r.slug}: expected value is not implied x odds`);
    if (!VERDICT_LABELS.has(r.verdict.label)) throw new Error(`row ${r.slug}: verdict label ${r.verdict.label}`);
    if (!(r.verdict.spend_usd >= 0) || !(r.verdict.hours > 0) || !(r.verdict.capital_usd >= 0)) throw new Error(`row ${r.slug}: verdict costing out of shape`);
    if (Math.abs(r.verdict.farmer_ev_usd - Math.round(r.implied_value_usd * r.launch_odds * (MODEL.pool_share / MODEL.pool_wallets))) > 1) {
      throw new Error(`row ${r.slug}: farmer EV does not follow the stated pool assumption`);
    }
    for (const f of r.flags) if (!KNOWN_FLAGS.has(f)) throw new Error(`row ${r.slug}: unknown integrity flag ${f}`);
  });
  for (let i = 0; i < board.length; i++) if (board[i]!.rank !== i + 1) return 'ranks are not 1..N in order';
  if (board.length > 1 && values.size === 1) return 'every implied value is the same';
  return null;
}

/** The universe's shape: every snapshot protocol accounted for exactly once. */
export function universeIssue(universe: UniverseRow[], snapshot: Snapshot): string | null {
  if (universe.length !== snapshot.protocols.length) return `universe holds ${universe.length} of ${snapshot.protocols.length} protocols`;
  const seen = new Set<string>();
  for (const u of universe) {
    if (seen.has(u.slug)) return `universe names ${u.slug} twice`;
    seen.add(u.slug);
    if (u.reason.trim().length === 0) return `universe row ${u.slug} names no reason`;
  }
  for (const p of snapshot.protocols) if (!seen.has(p.slug)) return `universe never accounts for ${p.slug}`;
  return null;
}

/** data.js: the dashboard's whole world, as one script the page loads before its own. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
