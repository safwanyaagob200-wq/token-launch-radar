// Token Launch Radar — the valuation model and farm-plan generator.
//
// The board ranks every pre-token protocol the snapshot carries (the house
// watchlist first among equals, never a ceiling), by an implied value built
// only from the snapshot's own figures:
//
//   implied = TVL x category multiple x growth x maturity x breadth
//
// - category multiple: what the market already pays for a dollar of TVL in
//   this protocol's category, read off the snapshot's own tokenised
//   protocols (the median market-cap/TVL of each category, shrunk toward
//   the global median by the peer count, so a thin category borrows the
//   market's average instead of inventing one).
// - growth: the protocol's 7-day TVL change, clamped to [-50, +100] per
//   cent so one wild week cannot dominate, weighted at GROWTH_WEIGHT.
// - maturity: how long the protocol has run with no token, from its
//   listed_at day to the snapshot's as_of day; a longer record earns up to
//   MATURITY_RANGE over the floor. Unknown ages take the pre-token median.
// - breadth: each chain past the first adds BREADTH_PER_CHAIN, capped: a
//   protocol already live on several chains launches to a wider base.
//
// No protocol name is ever special-cased; one function scores every row,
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

export const MODEL_VERSION = 'radar-2 (peer multiples)';

export const MODEL = {
  shrink_k: 3,
  growth_weight: 0.35,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1460,
  breadth_per_chain: 0.03,
  breadth_max_extra: 5,
  value_cap_x_tvl: 3,
  min_value: 1000,
};

export interface CategoryMultiple {
  category: string;
  multiple: number;
  peers: number;
  raw_median: number;
}

export interface ModelParts {
  category_multiple: number;
  peer_count: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  age_days: number | null;
}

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
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: ModelParts;
  farm_steps: string[];
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface RadarRow extends Omit<BoardRow, 'farm_steps'> {
  steps: FarmStep[];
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

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model: typeof MODEL;
  global_multiple: number;
  categories: CategoryMultiple[];
  scanned: number;
  board_size: number;
  watchlist_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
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

/** The market's own multiples: median mcap/TVL per category among tokenised protocols. */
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

/** A protocol records no token: no market cap, no CoinGecko id, no symbol. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories whose product is itself a tokenised representation of another asset:
 *  a bridge's wrapped coin, a restaked or liquid-staked derivative, an exchange's
 *  house product. Their value already trades in substance, so the radar sets them
 *  aside with the live tokens instead of pretending they are still to come. */
const PRODUCT_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)(\s|$)/i;
/** A name that is only a ticker (WBTC, USDD) names a coin, not a protocol. */
const TICKER_LIKE = /^[A-Z0-9]{3,8}$/;

/** Rankable: pre-token, and not in substance already a token — no wrapped, staked or
 *  bridged product of one that trades, no exchange house product, no versioned pool
 *  of another protocol, no bare ticker for a name. The watchlist bypasses this on
 *  purpose: it is the floor, and the house has already applied its own rule there. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !(p.category !== null && PRODUCT_CATEGORIES.has(p.category)) &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name) &&
    !TICKER_LIKE.test(p.name.trim())
  );
}

function score(
  p: SnapshotProtocol,
  asOf: string,
  multiples: Map<string, CategoryMultiple>,
  global: number,
  fallbackAge: number,
): { implied: number; parts: ModelParts } {
  const cat = multiples.get(p.category ?? '(uncategorised)');
  const multiple = cat ? cat.multiple : global;
  const peers = cat ? cat.peers : 0;
  const rawGrowth = typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : 0;
  const growthPct = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * MODEL.growth_weight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? fallbackAge;
  const maturityMult =
    MODEL.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
  const breadthMult = 1 + MODEL.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), MODEL.breadth_max_extra);
  const cap = Math.max(MODEL.min_value, MODEL.value_cap_x_tvl * p.tvl_usd);
  const implied = Math.min(cap, Math.max(MODEL.min_value, Math.round(p.tvl_usd * multiple * growthMult * maturityMult * breadthMult)));
  return {
    implied,
    parts: {
      category_multiple: multiple,
      peer_count: peers,
      growth_pct: growthPct,
      growth_multiplier: round4(growthMult),
      maturity_multiplier: round4(maturityMult),
      breadth_multiplier: round4(breadthMult),
      age_days: age,
    },
  };
}

/* ---------------- farm plans ---------------- */

/** Rough per-action network cost by chain, in plain words a reader can budget with. */
function chainCost(chain: string): { gas: string; kind: string } {
  const c = chain.toLowerCase();
  if (c.includes('ethereum')) return { gas: '$6-25 per transaction in gas', kind: 'Ethereum mainnet' };
  if (c.includes('solana')) return { gas: 'under $0.05 per transaction in fees', kind: 'Solana' };
  if (c.includes('bitcoin')) return { gas: '$1-6 per transaction in fees', kind: 'Bitcoin' };
  if (c.includes('bnb') || c.includes('bsc')) return { gas: '$0.10-0.60 per transaction in gas', kind: 'BNB Chain' };
  if (c.includes('base') || c.includes('arbitrum') || c.includes('optimism') || c.includes('zksync') || c.includes('linea') || c.includes('scroll') || c.includes('mantle') || c.includes('blast') || c.includes('mode')) {
    return { gas: '$0.05-0.50 per transaction in gas', kind: `${chain} (an Ethereum layer-2)` };
  }
  return { gas: '$0.10-1.00 per transaction in typical fees', kind: chain };
}

/** Position size for one wallet, scaled to the protocol's own TVL so the plan stays realistic. */
function capitalFor(p: SnapshotProtocol): string {
  if (p.tvl_usd >= 1_000_000_000) return '$1,000-2,500';
  if (p.tvl_usd >= 250_000_000) return '$500-1,500';
  if (p.tvl_usd >= 50_000_000) return '$250-750';
  if (p.tvl_usd >= 10_000_000) return '$150-400';
  return '$75-250';
}

interface Playbook {
  open: string;
  core1: (p: SnapshotProtocol, chain: string) => string;
  core2: (p: SnapshotProtocol, chain: string) => string;
}

const PLAYBOOKS: Record<string, Playbook> = {
  Lending: {
    open: 'lending market',
    core1: (p, ch) => `Supply ${capitalFor(p)} of a major asset (ETH, a stablecoin or the chain's gas token) as collateral in ${p.name} on ${ch}; a plain supply position is the activity most points programmes count first`,
    core2: (p) => `Borrow 30-40% against that collateral and repay within the week, twice a month: completed borrow-repay cycles show real usage of ${p.name} without carrying liquidation risk for long`,
  },
  Dexs: {
    open: 'exchange',
    core1: (p, ch) => `Swap both directions weekly in ${p.name} on ${ch} - $100-300 per swap across two or three pairs - so your wallet shows genuine volume rather than one rehearsed trade`,
    core2: (p) => `Add ${capitalFor(p)} of liquidity to a core pair for at least a month and claim fees weekly; LP positions that survive a full month are the ones snapshots usually reward`,
  },
  'Liquid Staking': {
    open: 'liquid staking protocol',
    core1: (p, ch) => `Stake ${capitalFor(p)} of the native asset through ${p.name} on ${ch} and hold the liquid staking token you receive; unstaked round trips inside a day rarely count`,
    core2: (p) => `Put the staking token to work once - as collateral in a lending market or in a paired liquidity pool - and leave it there; a second layer of real usage separates farmers from passers-by`,
  },
  Bridge: {
    open: 'bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p)} into ${ch} through ${p.name} and bridge a smaller amount back a week later; completed round trips on distinct days are the pattern bridge programmes record`,
    core2: (p) => `Use a second route or a second destination chain the following week, keeping each transfer large enough to matter and never splitting one move into dust`,
  },
  'Cross Chain Bridge': {
    open: 'cross-chain bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p)} into ${ch} through ${p.name} and bridge a smaller amount back a week later; completed round trips on distinct days are the pattern bridge programmes record`,
    core2: (p) => `Use a second route or a second destination chain the following week, keeping each transfer large enough to matter and never splitting one move into dust`,
  },
  'Canonical Bridge': {
    open: 'canonical bridge',
    core1: (p, ch) => `Bridge ${capitalFor(p)} into ${ch} through ${p.name} and leave it working on the far side for at least two weeks; canonical bridges reward capital that stays`,
    core2: (p) => `Bridge a second, smaller amount on a different day and use one native application after crossing, so the wallet reads as a resident of the chain, not a tourist`,
  },
  CDP: {
    open: 'collateralised debt protocol',
    core1: (p, ch) => `Open a vault in ${p.name} on ${ch} with ${capitalFor(p)} of collateral at a conservative ratio (keep the health factor above 2) and mint a small amount of its stablecoin`,
    core2: (p) => `Use the minted stablecoin once inside the ecosystem - a swap or a deposit - then repay part of the debt monthly; an ageing, well-kept vault is the strongest signal a CDP can record`,
  },
  Derivatives: {
    open: 'derivatives venue',
    core1: (p, ch) => `Deposit ${capitalFor(p)} of margin in ${p.name} on ${ch} and open small positions (never more than 2x) on both the long and short side across a month, closing each within days`,
    core2: (p) => `Trade a second market the venue lists and keep total volume steady week to week; consistent modest volume outranks one large spike in most fee-and-points programmes`,
  },
  Yield: {
    open: 'yield protocol',
    core1: (p, ch) => `Deposit ${capitalFor(p)} into a flagship vault of ${p.name} on ${ch} and leave it for a full quarter; vault age is the first thing yield programmes measure`,
    core2: (p) => `Compound or top up monthly and try a second vault with a different strategy, so the wallet shows allocation decisions rather than a single park-and-forget deposit`,
  },
  'Yield Aggregator': {
    open: 'yield aggregator',
    core1: (p, ch) => `Deposit ${capitalFor(p)} into a flagship vault of ${p.name} on ${ch} and leave it for a full quarter; vault age is the first thing yield programmes measure`,
    core2: (p) => `Rotate once between two vaults after the first month and keep the rest parked; one deliberate rotation shows intent without churning fees away`,
  },
  RWA: {
    open: 'real-world asset protocol',
    core1: (p, ch) => `Complete onboarding and any KYC ${p.name} asks for, then subscribe ${capitalFor(p)} to its shortest-duration asset on ${ch}; verified holders are the scarcest wallets an RWA protocol has`,
    core2: (p) => `Hold through at least one full interest or redemption cycle and, if a secondary market exists, make one small trade there; completed cycles are what RWA teams report to their boards`,
  },
  'Risk Curators': {
    open: 'risk-curated vault protocol',
    core1: (p, ch) => `Allocate ${capitalFor(p)} across two vaults curated through ${p.name} on ${ch}, favouring curators with published risk reports; a split allocation shows you read them`,
    core2: (p) => `Review the position monthly against the curator's own updates and rebalance once if a vault's risk changes; documented, deliberate moves are what curator programmes remember`,
  },
  'Onchain Capital Allocator': {
    open: 'onchain capital allocator',
    core1: (p, ch) => `Allocate ${capitalFor(p)} across two vaults or strategies in ${p.name} on ${ch}, favouring the longest-running ones; a split allocation shows you read the track record`,
    core2: (p) => `Review the position monthly and rebalance once if performance or risk shifts; documented, deliberate moves are what allocator programmes remember`,
  },
  'Leveraged Farming': {
    open: 'leveraged farming protocol',
    core1: (p, ch) => `Open one small leveraged position (2-3x at most) in ${p.name} on ${ch} with ${capitalFor(p)} of equity and monitor it daily for the first week`,
    core2: (p) => `Close, take stock, and reopen at a similar size the next month rather than raising leverage; surviving a full cycle at modest leverage is the record that matters`,
  },
};

const DEFAULT_PLAYBOOK: Playbook = {
  open: 'protocol',
  core1: (p, ch) => `Make ${p.name}'s core action on ${ch} with ${capitalFor(p)} - the deposit, stake or trade its front page leads with - and complete it fully rather than testing with dust`,
  core2: (p) => `Repeat the core action on a second week and try one adjacent feature (a second pool, market or chain), so the wallet shows breadth as well as a first touch`,
};

export function farmPlan(p: SnapshotProtocol): FarmStep[] {
  const book = PLAYBOOKS[p.category ?? ''] ?? DEFAULT_PLAYBOOK;
  const mainChain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const cost = chainCost(mainChain);
  const multi = p.chains.length > 1 ? ` It also runs on ${p.chains.slice(1, 4).join(', ')}.` : '';
  const steps: FarmStep[] = [
    {
      text: `Research ${p.name} before spending anything: read its docs and points or rewards page end to end, join its official Discord or Telegram, and note exactly which actions it says it tracks.${multi}`,
      cost: 'free',
      time: '30-45 minutes, once',
    },
    {
      text: `Set up a fresh wallet for ${cost.kind} and fund it with ${capitalFor(p)} plus a little extra for fees; a dedicated wallet keeps the whole campaign in one place if a snapshot is ever announced`,
      cost: cost.gas,
      time: '20 minutes, once',
    },
    { text: book.core1(p, mainChain), cost: cost.gas, time: '15-30 minutes' },
    { text: book.core2(p, mainChain), cost: cost.gas, time: '20-40 minutes, spread over a month' },
    {
      text: `Keep a weekly rhythm for 6-8 weeks: one or two genuine uses of ${p.name} each week, amounts and days varied, and never more than you can leave untouched for a quarter`,
      cost: `${cost.gas}, weekly`,
      time: '15 minutes a week for 6-8 weeks',
    },
    {
      text: `Take part in governance and community life where it exists - a forum account, a snapshot vote, one piece of specific feedback on the product; these cost nothing and are hard to fake at scale`,
      cost: 'free',
      time: 'about an hour a month',
    },
    {
      text: `Log every transaction (date, action, amount, hash) in a simple sheet from day one, and stop adding the moment ${p.name} announces a snapshot or token terms: activity after an announcement is the activity programmes discount`,
      cost: 'free',
      time: '5 minutes per session',
    },
  ];
  return steps;
}

/** One farm step as a single board string: action, then cost, then time (the gate wants 20-600 chars). */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and re-check the protocol's own page weekly.`;
  return s;
}

/* ---------------- board + dashboard data ---------------- */

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { table, global } = categoryMultiples(snapshot);
  const multiples = new Map(table.map((t) => [t.category, t]));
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
  const scored = [...chosen.values()].map((p) => {
    const { implied, parts } = score(p, snapshot.as_of, multiples, global, fallbackAge);
    return { p, implied, parts };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const plans = new Map<string, FarmStep[]>();
  const board: BoardRow[] = scored.map((s, i) => {
    const plan = farmPlan(s.p);
    plans.set(s.p.slug, plan);
    return {
      rank: i + 1,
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
      model: s.parts,
      farm_steps: plan.map(stepText),
    };
  });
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
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model: MODEL,
    global_multiple: global,
    categories: table,
    scanned: snapshot.protocols.length,
    board_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    live_size: live.length,
    rows: board.map((r) => {
      const { farm_steps, ...rest } = r;
      return { ...rest, steps: plans.get(r.slug)! };
    }),
    live,
  };
  return { board, radar };
}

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
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) throw new Error(`row ${r.slug}: ${r.farm_steps.length} farm steps`);
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) throw new Error(`row ${r.slug}: a farm step is ${t.length} chars`);
    }
  });
  for (let i = 0; i < board.length; i++) if (board[i]!.rank !== i + 1) return 'ranks are not 1..N in order';
  if (board.length > 1 && values.size === 1) return 'every implied value is the same';
  return null;
}

/** data.js: the dashboard's whole world, as one script the page loads before its own. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
