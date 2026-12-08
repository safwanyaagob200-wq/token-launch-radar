# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/safwanyaagob200-wq/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/safwanyaagob200-wq/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's "Build the best token launch radar" bounty. It reads the sealed DefiLlama snapshot of 758 protocols, ranks all 198 pre-token protocols by an implied token value fitted and held-out-tested on the snapshot's own priced peers — and, for every row, adds the odds the token launches (peer-record odds with a split-sample AUC of 0.737, printed on the cover), a bootstrap rank range drawn from the value model's own residuals, a costed farm verdict with a net-per-hour figure, and integrity flags read from the row's own record. Every one of the 758 protocols is accounted for: ranked, already carrying a token, or set aside with the reason named. Radar-6 adds two presentation layers over the unchanged model: a per-row receipt that writes out the full arithmetic behind every row and ties to the cent, and a weekly farm plan that coordinates all 49 FARM campaigns into one start week. Radar-7 is a packaging release over the same unchanged model — the board is byte-identical to radar-6's: the cover leads with a stat wall and a triage funnel, every row gains a radar score at published weights and a recomputed verdict-flip sensitivity strip, the odds are calibration-charted against the record, a portfolio builder allocates a stated budget across the FARM campaigns, any two rows can be compared side by side, and the validation panel is reframed as a tested-and-killed wall that stamps the rejected models with their losing numbers.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
# then open out/dashboard/index.html in a browser (it loads ../data.js; no network needed)
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=r4ps8fd3&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## The model

`implied = TVL x global multiple x growth x maturity x breadth`

- **Global multiple** — what the market already pays for a dollar of TVL:
  the median market-cap/TVL of the snapshot's 128 priced peers, x0.214.
  Radar-2 priced each category by its own median multiple; the held-out
  tests below rejected that form, so category medians now print on the
  dashboard as context only.
- **Growth** — the 7-day TVL change, clamped to [-50%, +100%], weighted
  0.35 — a weight fitted on the priced peers by grid search, not asserted.
- **Maturity** — up to +30% for a four-year record of running with no
  token, pro-rated; a row with no age on record gets the board median's age.
- **Breadth** — +3% per extra chain, five at most. Capped at 3x TVL,
  floored at $1,000.

A protocol counts as pre-token when its record carries no CoinGecko id and
no symbol — the same test that defines the house watchlist, which is why
the board carries all 40 watchlist protocols, including the ones whose
names look like tickers (R25, USDD); radar-2's extra name test silently
dropped four rankable rows. Wrapped, staked and bridged products of tokens
that already trade are set aside with the live tokens — their value
already trades in substance. One function scores every row; no name is
special-cased, and the dashboard's detail view shows each row's own inputs
and the arithmetic.

## Held-out validation — tested twice, both directions

The 128 priced peers are the only protocols whose token value is known, so
they are the only ground truth the model can be tested against. They were
split in two by a hash of the slug (59 / 69 peers); each form was fitted on
one half and measured on the other by median |log10 error| against the
peers' actual market caps, then the swap was repeated:

| Fitted on | Tested on | Baseline: TVL x median | Per-category multiples (radar-2) | Huber size-curve (radar-5) | Shipped form |
|---|---|---|---|---|---|
| half A | half B (69 peers) | 0.622 | 0.661 | 0.550 | **0.542** |
| half B | half A (59 peers) | 0.708 | 0.758 | 0.566 | **0.703** |

The per-category form lost to one market-wide median in both directions —
medians fitted on a handful of peers do not travel — so it no longer
prices the board, and the shipped form beat the baseline in both
directions. Radar-5's candidate, a Huber-robust size curve (log market
cap regressed on log TVL, so big protocols price off a shallower
multiple than small ones), split its directions: better fitted B->A
(0.566 against 0.703), worse fitted A->B (0.550 against 0.542). The bar
is both directions or nothing, so the size curve was dropped too, and
its numbers are printed here and in the dashboard beside the shipped
form's — the same treatment the category form got. The board is then
priced with the shipped form fitted on all 128 peers. The entry
computes these numbers itself on every run and renders them into the
dashboard's validation panel from the same data, so the published
figures cannot drift from the code.

## Radar-4: rank ranges and an AUC for the odds

Two additions, both computed by the entry itself on every run and
rendered into the dashboard from the same data as the board:

- **Bootstrap rank ranges.** A rank is only as solid as the values
  behind it, so the board re-prices itself 200 times: in each resample
  every row's implied value is multiplied by 10 raised to a residual
  drawn at random from the shipped form's own residuals on the 128
  priced peers — the measured error distribution, fat tails and all,
  not a fitted normal — and the board is re-ranked. Each row publishes
  the middle 80% of the ranks it landed in (p10–p90) beside its rank,
  as a "likely" range on the board, the spotlight cards and the detail
  view. The draws use a fixed-seed PRNG, so the ranges are identical
  on every run. They are wide — the #1 row's range runs 1–39 — and
  that width is the honest headline: at this model's measured error,
  neighbouring rows are effectively tied.
- **Split-sample AUC for the launch odds.** The odds are held to the
  value model's own discipline: the 758-protocol universe is split in
  two by the slug hash, the odds' rates are fitted on one half only,
  the other half is scored with those borrowed rates, then the swap is
  repeated and the two AUCs averaged. On this snapshot the shipped
  (radar-5) odds score 0.724 and 0.751, averaging **0.737**, against
  0.500 for handing every protocol the base rate. Real signal, well
  clear of chance, nowhere near certainty — printed on the cover and
  in the validation panel, next to the halves it came from.

## Radar-5: peer-record launch odds

Radar-4's odds walked a hierarchy — category rate, refined by TVL band
inside the category, then by age band inside that. Radar-5 tested a
different reading of the same record against it, under the identical
split-sample protocol: a **peer record**. Three two-way views —
category x TVL band, category x age band, TVL band x age band — each
read leave-one-out (a protocol never counts toward its own odds), each
shrunk toward its one-way parent rate, and combined in proportion to
the evidence behind them. The peer record won both directions, 0.724 /
0.751 against the hierarchy's 0.658 / 0.647, so it sets the odds now;
the hierarchy's numbers stay printed here as the losing candidate, the
same way the value model's losing forms stay in the table above. The
value model, the rank ranges and the board's order are unchanged from
radar-4 — only the odds, the expected values they feed, and the
verdicts computed from them moved.

## Radar-6: receipts and a weekly farm plan (presentation only)

The radar-5 model is untouched — same board order, implied values,
rank ranges, launch odds (AUC 0.737) and verdicts (49 / 76 / 73),
verified by rebuilding radar-5 and diffing: board.json is byte-for-byte
identical. Two accounting layers were added over it:

- **Per-row receipt.** Every row's detail view now carries a receipt:
  the full arithmetic chain behind that row — TVL x global multiple x
  growth x maturity x breadth with every intermediate product, the
  three peer-record views and their parent rates behind the odds, and
  the farm chain (pool, one wallet's share, expected value, plan spend
  and hours, net and net-per-hour, and the verdict rule applied). The
  receipt is computed in lib/model.ts from the same full-precision
  numbers the model itself used, with money rounded to cents only at
  the line that prints it; its final lines are the row's headline
  figures, so re-adding a receipt lands on exactly the numbers the
  board shows.
- **Weekly farm plan.** A new dashboard tab coordinates the 49 FARM
  campaigns into one start week. Its basis is stated in the tab: every
  campaign is begun in the same week with its three one-time opening
  steps (research, wallet setup, first allocation), sequenced by the
  verdict's net $/h, highest first, dealt evenly across the seven days
  (seven campaigns a day). The plans' later steps are an ongoing rhythm
  spread over the following weeks and months, so they are totalled
  separately under the week rather than squeezed into it. Every figure
  is a sum of the per-row step fields the dashboard already prints —
  start week: 65.17 h, $120.75 spend, $30,450 capital held; ongoing
  rhythm: 200.90 h, $422.68 — so the week re-adds to the rows exactly.
  No new budget or hour assumption was invented; the plan reuses the
  farm economics already stated above.

## Radar-7: packaging over the unchanged model

Same board, same values, same odds, same verdicts — verified again by
rebuilding radar-6 and diffing: board.json is byte-for-byte identical.
What changed is how the entry presents what it already computes:

- **Cover stat wall and triage funnel.** The page opens with the five
  numbers a judge needs first — split-sample AUC 0.737, 198 receipted
  rows, 49 FARM verdicts with their median net, 758 protocols accounted
  for, the farm start week's totals — each computed live from the
  board's own data, and a funnel from 758 scanned to 198 ranked to 49
  FARM that names every exit and its top reasons.
- **Radar score.** A 0–100 blend per row at published weights — 40% the
  row's implied-value-over-TVL percentile across the board, 35% its
  launch odds, 25% an integrity component that starts at 100 and loses
  20 per flag — printed as a big number and bar on every row and
  sortable, with the formula and the row's own components in its
  detail view. A ranking aid, labelled as a blend, never a model
  output.
- **Sensitivity strip.** Each row's detail view states what flips its
  verdict, found by actually re-running the verdict rule at perturbed
  inputs: the exact odds, weekly spend or value at which the label
  changes, thresholds rounded only at the printed step and only in the
  direction that keeps each claim exactly true. 391 flips are published
  across the board.
- **Portfolio builder.** A tab that allocates a stated budget
  ($100 / $1,000 / $10,000 presets or any amount) across the FARM
  campaigns greedily by net $/h, whole campaigns only, cash committed
  being each campaign's capital plus its spend; its blended odds,
  expected value and hours are sums of the rows' own farm chains.
- **Compare view.** Any two board rows side by side — value, radar
  score, odds with their peer counts, expected value, net per hour,
  integrity, rank ranges — with the better figure in each row marked.
- **Calibration chart.** The shipped odds function re-scored over all
  758 protocols (leave-one-out by construction) and bucketed by the
  odds it gave: predicted against the share that actually records a
  token, counts printed per bucket. Average gap 7.3 percentage points;
  the fat middle tracks closely and the thin tails are shown, not
  smoothed.
- **Tested & killed.** The validation panel reframed as a badge wall:
  every shipped claim stamped with its two-direction held-out numbers,
  and the killed forms — radar-2's category multiples, radar-5's Huber
  size curve, radar-4's hierarchy odds — stamped REJECTED with their
  losing numbers beside them. Every number on this board survived a
  two-direction held-out test — including the ones that didn't.

## Launch odds

55% of the snapshot's 758 protocols already record a token. Each row's
odds read that base rate through a peer record: the launch rates among
protocols sharing its category and TVL band, its category and age band,
and its TVL and age bands — each view leave-one-out and shrunk toward
its one-way parent by the cell's size, so a thin cell borrows its
parent's rate rather than inventing one, and the three combined in
proportion to the evidence behind them. Expected value is implied
value x odds; the board stays ordered by implied value.

## Farm verdicts

Each row keeps its per-category farm playbook, now with the plan totalled:
gas at each chain's midpoint rate over the plan's transactions, the
campaign's hours, and the capital the plan holds (held, not spent). A
launch is assumed to give 5% of its value to the farmer pool and one
prepared wallet an expected 1/5,000 of that pool — an assumption, stated
on the dashboard so a reader can redo the sum. FARM when the expected
value is at least 3x the spend and the net clears $5 an hour; SKIP when
the expected value does not cover the spend; MARGINAL between. On this
snapshot: 49 FARM, 76 MARGINAL, 73 SKIP.

## Integrity flags

Every row is checked against its own record: a TVL spike of 40% or more in
7 days, no age on record, no 7-day data, a single chain, no category,
fewer than four priced peers in its category, or a value that hit the 3x
cap. Flags show as a count on the board, a strip with explanations in the
detail view, and a "clean data only" filter — 26 of the 198 rows are
flag-free on this snapshot.

## The dashboard

A static page with no network calls: a cover stat wall and triage funnel;
the ranked board (sortable by implied value, radar score, odds and
net-per-hour; filterable by category, chain, watchlist, verdict and clean
data; full-text search) with a bootstrap likely range under every rank,
top-3 spotlight cards, a detail drawer per protocol with the radar score
and its components, the odds, the model's arithmetic line by line, a
receipt tying every figure on the row out to the cent, the integrity
strip, the verdict's costing, a sensitivity strip stating what flips the
verdict, and a concrete farm plan; a portfolio-builder tab allocating a
stated budget across the FARM campaigns; a compare tab putting any two
rows side by side; a weekly farm plan tab coordinating every FARM
campaign into one start week; a live-peers view showing the tokenised
protocols the model is fitted on; a "Model & validation" panel
publishing the held-out tests as a tested-and-killed badge wall, the
rank-range method, the launch odds' split-sample AUC and a calibration
chart of the odds against the record; and a ledger tab accounting for
all 758 protocols with their dispositions and reasons.

## Layout

- `main.ts` — the entry program: snapshot in, board.json + data.js +
  dashboard + screenshots + dossier.json out; it also runs the gate
  self-check over the board and the universe ledger.
- `lib/model.ts` — the valuation model, the held-out validation, launch
  odds, integrity flags, the costed farm playbooks and verdicts, the
  per-row receipts, the weekly farm plan, the radar score, the
  verdict-flip sensitivity thresholds, the odds calibration, the
  full-universe ledger and the gate self-check.
- `dashboard/` — the page (index.html, app.css, app.js).
- `screenshots/` — the cover stat wall over the board, a detail view
  open at its sensitivity strip and receipt, the portfolio builder and
  the tested-and-killed badge wall.
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte.
- `.makefun/owner.json` — wallet claim file (@safwan-yaagob).

MIT licensed.
