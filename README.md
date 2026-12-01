# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/safwanyaagob200-wq/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/safwanyaagob200-wq/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's "Build the best token launch radar" bounty. It reads the sealed DefiLlama snapshot of 758 protocols, ranks all 194 pre-token protocols by an implied token value built from the snapshot's own figures — each category's multiple is the median market-cap/TVL of its tokenised peers, shrunk toward the global median — and serves a static dashboard with the ranked board, a detail view per protocol showing the model's arithmetic line by line, a concrete farm plan for every row, and the live-token peers the multiples are read from.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
# then open out/dashboard/index.html in a browser (it loads ../data.js; no network needed)
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=r4ps8fd3&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## The model

`implied = TVL x category multiple x growth x maturity x breadth`

- **Category multiple** — what the market already pays for a dollar of TVL in
  the protocol's category: the median market-cap/TVL of the snapshot's own
  tokenised protocols in that category, shrunk toward the global median by
  the peer count so a thin category borrows the market's average.
- **Growth** — the 7-day TVL change, clamped to [-50%, +100%], weighted 0.35.
- **Maturity** — up to +30% for a four-year record of running with no token.
- **Breadth** — +3% per extra chain, five at most. Capped at 3x TVL.

The board ranks every rankable pre-token protocol in the snapshot (194 rows:
the 40-protocol watchlist in full, plus every early protocol below the
floor). Wrapped, staked and bridged products of tokens that already trade
are set aside with the live tokens — their value already trades in
substance. One function scores every row; no name is special-cased, and the
dashboard's detail view shows each row's own five inputs and the arithmetic.

## The dashboard

A static page with no network calls: the ranked board (sortable, filterable
by category, chain and watchlist, full-text search), a detail drawer per
protocol with the model line by line and a concrete farm plan (actions with
costs and times, by category playbook and chain fee profile), and a
live-peers view showing the tokenised protocols the multiples are read from.

## Layout

- `main.ts` — the entry program: snapshot in, board.json + data.js +
  dashboard + screenshots + dossier.json out.
- `lib/model.ts` — the valuation model, farm plans and gate self-check.
- `dashboard/` — the page (index.html, app.css, app.js).
- `screenshots/` — the board, a detail view and the watchlist filter.
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte.
- `.makefun/owner.json` — wallet claim file (@safwan-yaagob).

MIT licensed.
