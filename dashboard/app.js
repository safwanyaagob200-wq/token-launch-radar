// Token Launch Radar — the dashboard. Reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board with peer-record
// launch odds,
// costed farm verdicts and integrity flags, a per-protocol detail drawer
// with the model's own arithmetic plus a full receipt that ties out to
// the row's headline figures to the cent, a weekly farm plan that
// coordinates every FARM campaign into one start week, the live-token
// peers the model is
// fitted on, the held-out validation panel — now with the launch odds'
// split-sample AUC and a bootstrap rank range beside every rank — and a
// ledger accounting for every protocol in the snapshot. No network:
// every byte it shows arrived in data.js.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('board');
  var PAGE = 60;
  var state = { tab: 'board', q: '', category: 'all', chain: 'all', watchOnly: false, verdict: 'all', cleanOnly: false, disp: 'all', sort: 'implied', dir: -1, shown: PAGE, selected: null };

  var fmt = new Intl.NumberFormat('en-US');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function usd(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + fmt.format(Math.round(n));
  }
  function pct(n) { return n == null || !isFinite(n) ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function ageFmt(days) {
    if (days == null) return 'unknown';
    if (days >= 730) return (days / 365).toFixed(1) + ' yrs';
    if (days >= 365) return '1.0 yrs';
    if (days >= 30) return Math.round(days / 30.4) + ' mo';
    return days + ' d';
  }
  function mult(n) { return 'x' + Number(n).toFixed(3); }
  function usdC(n) {
    if (n == null || !isFinite(n)) return 'n/a';
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function ratePct(n) { return (n * 100).toFixed(1) + '%'; }
  function oddsPct(r) { return Math.round(r.launch_odds * 100) + '%'; }
  function rangeTxt(r) { return 'likely ' + r.rank_low + '\u2013' + r.rank_high; }
  function badge(v) { return '<span class="badge b-' + v.toLowerCase() + '">' + v + '</span>'; }
  function flagChip(r) {
    if (!r.flags.length) return '';
    return '<span class="flagchip" title="' + esc(r.flags.map(function (f) { return D.flag_notes[f] || f; }).join(' ')) + '">&#9873;' + r.flags.length + '</span>';
  }

  var maxImplied = Math.max.apply(null, D.rows.map(function (r) { return r.implied_value_usd; }));
  var categories = [];
  var catSeen = {};
  var chains = [];
  var chainSeen = {};
  D.rows.forEach(function (r) {
    var c = r.category || 'Uncategorised';
    if (!catSeen[c]) { catSeen[c] = 1; categories.push(c); }
    r.chains.forEach(function (ch) { if (!chainSeen[ch]) { chainSeen[ch] = 1; chains.push(ch); } });
  });
  categories.sort(); chains.sort();
  var catMult = {};
  D.categories.forEach(function (c) { catMult[c.category] = c; });
  var rowBySlug = {};
  D.rows.forEach(function (r) { rowBySlug[r.slug] = r; });

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && r.verdict.label !== state.verdict) return false;
      if (state.cleanOnly && r.flags.length) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sorted(rows) {
    var key = state.sort, dir = state.dir;
    var val = {
      implied: function (r) { return r.implied_value_usd; },
      tvl: function (r) { return r.tvl_usd; },
      change: function (r) { return r.change_7d == null ? -Infinity : r.change_7d; },
      age: function (r) { return r.age_days == null ? -1 : r.age_days; },
      odds: function (r) { return r.launch_odds; },
      net: function (r) { return r.verdict.net_per_hour_usd; },
      rank: function (r) { return r.rank; }
    }[key];
    return rows.slice().sort(function (a, b) { return (val(a) - val(b)) * dir || a.rank - b.rank; });
  }

  function header() {
    var totalImplied = D.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    return '<header class="top"><div class="radar-mark" aria-hidden="true"></div><div>' +
      '<h1>TOKEN LAUNCH <span class="thin">RADAR</span></h1>' +
      '<p class="tagline">Protocols that record no token yet, ranked by what their token would be worth if the record stayed as it is — with the odds it launches, a costed verdict on farming it, the doubts its own record raises, and a range for every rank, drawn from the model\u2019s own measured error.</p></div></header>' +
      '<div class="stats">' +
      '<div class="stat"><span>Protocols scanned</span><b>' + D.scanned + '</b></div>' +
      '<div class="stat"><span>Pre-token ranked</span><b><em>' + D.board_size + '</em></b></div>' +
      '<div class="stat"><span>Watchlist covered</span><b>' + D.watchlist_size + ' / ' + D.watchlist_size + '</b></div>' +
      '<div class="stat"><span>Already record a token</span><b>' + Math.round(D.base_launch_rate * 100) + '%</b></div>' +
      '<div class="stat"><span>Launch-odds AUC, split-sample</span><b>' + D.odds_validation.auc.toFixed(3) + '</b></div>' +
      '<div class="stat"><span>Combined implied value</span><b>' + usd(totalImplied) + '</b></div>' +
      '<div class="stat"><span>Snapshot date</span><b>' + esc(D.as_of) + '</b></div>' +
      '</div>';
  }

  function toolbar() {
    var catOpts = '<option value="all">All categories</option>' + categories.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var chainOpts = '<option value="all">All chains</option>' + chains.map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var vOpts = ['all', 'FARM', 'MARGINAL', 'SKIP'].map(function (v) {
      return '<option value="' + v + '"' + (state.verdict === v ? ' selected' : '') + '>' + (v === 'all' ? 'All verdicts' : v) + '</option>';
    }).join('');
    return '<div class="toolbar">' +
      '<div class="tabs"><button data-tab="board" aria-pressed="' + (state.tab === 'board') + '">Pre-token board</button>' +
      '<button data-tab="live" aria-pressed="' + (state.tab === 'live') + '">Live peers</button>' +
      '<button data-tab="week" aria-pressed="' + (state.tab === 'week') + '">Weekly farm plan</button>' +
      '<button data-tab="all" aria-pressed="' + (state.tab === 'all') + '">All ' + D.scanned + '</button></div>' +
      '<input type="search" id="q" placeholder="Search name, slug, category" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="fcat" aria-label="Category">' + catOpts + '</select>' +
      '<select id="fchain" aria-label="Chain">' + chainOpts + '</select>' +
      '<select id="fverdict" aria-label="Verdict">' + vOpts + '</select>' +
      '<label class="check"><input type="checkbox" id="fwatch"' + (state.watchOnly ? ' checked' : '') + '> Watchlist only</label>' +
      '<label class="check"><input type="checkbox" id="fclean"' + (state.cleanOnly ? ' checked' : '') + '> Clean data only</label>' +
      '<span class="count" id="count"></span></div>';
  }

  function th(label, key, cls) {
    var sortedNow = state.sort === key;
    return '<th class="' + (cls || '') + (sortedNow ? ' sorted' : '') + '" data-sort="' + key + '">' + label + (sortedNow ? (state.dir === -1 ? ' \u2193' : ' \u2191') : '') + '</th>';
  }

  function spotlight() {
    var plain = !state.q && state.category === 'all' && state.chain === 'all' && !state.watchOnly && state.verdict === 'all' && !state.cleanOnly;
    if (!plain || state.tab !== 'board') return '';
    return '<div class="spot">' + D.rows.slice(0, 3).map(function (r) {
      return '<div class="card" data-slug="' + esc(r.slug) + '"><span class="rk">Rank #' + r.rank + ' on the board &middot; ' + rangeTxt(r) + '</span>' +
        '<span class="nm">' + esc(r.name) + '</span><span class="cat">' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains[0] || '') + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) + ' chains' : '') + '</span>' +
        '<div class="val num">' + usd(r.implied_value_usd) + '</div>' +
        '<div class="meta">TVL ' + usd(r.tvl_usd) + ' &middot; 7d ' + pct(r.change_7d) + ' &middot; no token for ' + ageFmt(r.age_days) + '</div>' +
        '<div class="meta">Launch odds <b class="odds">' + oddsPct(r) + '</b> &middot; ' + badge(r.verdict.label) + ' <span class="net">net ' + usd(r.verdict.net_per_hour_usd) + '/h</span></div></div>';
    }).join('') + '</div>';
  }

  function boardTable(rows) {
    if (rows.length === 0) return '<div class="empty">No protocol matches those filters. Loosen one and the radar sweeps again.</div>';
    var show = rows.slice(0, state.shown);
    var body = show.map(function (r) {
      var w = Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied));
      var ow = Math.max(2, Math.round(100 * r.launch_odds));
      return '<tr data-slug="' + esc(r.slug) + '"><td class="rank num">' + r.rank + '<span class="rng" title="Bootstrap likely range (p10\u2013p90) across ' + D.model.bootstrap_b + ' residual resamples">' + r.rank_low + '\u2013' + r.rank_high + '</span></td>' +
        '<td><span class="nm">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="watch">WATCHLIST</span>' : '') + flagChip(r) + '<span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td class="hide-s">' + esc(r.category || 'Uncategorised') + '</td>' +
        '<td class="n">' + usd(r.tvl_usd) + '</td>' +
        '<td class="n ' + (r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="n hide-s">' + ageFmt(r.age_days) + '</td>' +
        '<td class="n"><b class="odds">' + oddsPct(r) + '</b><span class="bar obar"><i style="width:' + ow + '%"></i></span></td>' +
        '<td>' + badge(r.verdict.label) + '<span class="net block">' + usd(r.verdict.net_per_hour_usd) + '/h</span></td>' +
        '<td class="n"><b>' + usd(r.implied_value_usd) + '</b><span class="bar"><i style="width:' + w + '%"></i></span></td></tr>';
    }).join('');
    var more = rows.length > state.shown ? '<button class="more" id="more">Show more (' + (rows.length - state.shown) + ' remaining)</button>' : '';
    return '<table><thead><tr>' + th('#', 'rank') + th('Protocol', 'rank') + th('Category', 'rank', 'hide-s') +
      th('TVL', 'tvl', 'n') + th('7d', 'change', 'n') + th('No-token age', 'age', 'n hide-s') + th('Launch odds', 'odds', 'n') + th('Verdict', 'net') + th('Implied value', 'implied', 'n') +
      '</tr></thead><tbody>' + body + '</tbody></table>' + more;
  }

  function liveTable() {
    var body = D.live.map(function (r, i) {
      return '<tr><td class="rank num">' + (i + 1) + '</td><td><span class="nm">' + esc(r.name) + '</span><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td class="hide-s">' + esc(r.category || 'Uncategorised') + '</td>' +
        '<td class="n">' + usd(r.tvl_usd) + '</td><td class="n"><b>' + usd(r.mcap_usd) + '</b></td>' +
        '<td class="n">' + (r.tvl_usd > 0 ? mult(r.ratio) : 'n/a') + '</td>' +
        '<td class="n ' + (r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td></tr>';
    }).join('');
    return '<p class="tagline" style="margin:0 0 10px">These protocols already have a token: the market has priced them, so the board never ranks them. They are the evidence — the model is fitted and tested on rows like these, the priced peers among them.</p>' +
      '<table><thead><tr><th>#</th><th>Protocol</th><th class="hide-s">Category</th><th class="n">TVL</th><th class="n">Market cap</th><th class="n">Cap / TVL</th><th class="n">7d</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function universeTable() {
    var q = state.q.trim().toLowerCase();
    var rows = D.universe.filter(function (u) {
      if (state.disp !== 'all' && u.disposition !== state.disp) return false;
      if (q && (u.name + ' ' + u.slug + ' ' + (u.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var counts = { ranked: 0, 'live-token': 0, 'set-aside': 0 };
    D.universe.forEach(function (u) { counts[u.disposition]++; });
    var opts = [['all', 'Every disposition (' + D.scanned + ')'], ['ranked', 'Ranked on the board (' + counts.ranked + ')'], ['live-token', 'Already record a token (' + counts['live-token'] + ')'], ['set-aside', 'Set aside (' + counts['set-aside'] + ')']]
      .map(function (o) { return '<option value="' + o[0] + '"' + (state.disp === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
    var body = rows.map(function (u, i) {
      var ranked = u.disposition === 'ranked';
      return '<tr' + (ranked ? ' data-slug="' + esc(u.slug) + '"' : '') + '><td class="rank num">' + (i + 1) + '</td><td><span class="nm">' + esc(u.name) + '</span><span class="slug">' + esc(u.slug) + '</span></td>' +
        '<td class="hide-s">' + esc(u.category || 'Uncategorised') + '</td>' +
        '<td class="n">' + usd(u.tvl_usd) + '</td>' +
        '<td><span class="badge d-' + u.disposition + '">' + u.disposition.replace('-', ' ') + '</span></td>' +
        '<td class="reason">' + esc(u.reason) + '</td></tr>';
    }).join('');
    return '<p class="tagline" style="margin:0 0 10px">Every one of the ' + D.scanned + ' protocols in the snapshot, accounted for: ranked on the board, already carrying a token, or set aside with the reason named. Nothing is silently dropped.</p>' +
      '<div class="toolbar sub"><select id="fdisp" aria-label="Disposition">' + opts + '</select><span class="count">' + rows.length + ' shown</span></div>' +
      '<table><thead><tr><th>#</th><th>Protocol</th><th class="hide-s">Category</th><th class="n">TVL</th><th>Disposition</th><th>Reason</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function receiptHtml(r) {
    var v = r.receipt.value, o = r.receipt.odds, f = r.receipt.farm;
    function line(label, detail, amount, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td class="reason">' + detail + '</td><td class="n">' + amount + '</td></tr>';
    }
    var valueRows =
      line('TVL base', 'the protocol\u2019s own locked value in the snapshot', usdC(v.tvl_usd)) +
      line('x global multiple', 'x' + v.global_multiple.toFixed(4) + ' — the market-wide median cap/TVL of the priced peers', usdC(v.base_usd)) +
      line('x growth', 'x' + v.growth_multiplier.toFixed(4) + ' — 7d change ' + pct(v.growth_pct) + ', clamped, weighted at ' + v.growth_weight, usdC(v.after_growth_usd)) +
      line('x maturity', 'x' + v.maturity_multiplier.toFixed(4) + ' — ' + (v.age_days == null ? 'age unknown, board median used' : v.age_days + ' days with no token, of ' + D.model.maturity_days + ' for the full bonus'), usdC(v.after_maturity_usd)) +
      line('x breadth', 'x' + v.breadth_multiplier.toFixed(4) + ' — +' + Math.round(D.model.breadth_per_chain * 100) + '% for each of ' + v.chains_counted + ' extra chains', usdC(v.raw_usd)) +
      (v.capped ? line('value cap', 'raw value above the cap of ' + D.model.value_cap_x_tvl + 'x TVL', usdC(v.cap_usd)) : '') +
      (v.floored ? line('value floor', 'raw value below the stated minimum', usdC(D.model.min_value)) : '') +
      line('<b>Implied value</b>', 'rounded to the dollar — the figure on the board, to the cent', '<b>' + usdC(v.implied_value_usd) + '</b>', 'total');
    var cellRows = o.cells.map(function (c) {
      return line(esc(c.view), c.n + ' peers, ' + c.launched + ' launched (' + ratePct(c.rate) + '), shrunk toward the ' + esc(c.parent) + ' at k=' + D.model.odds_k_cell + ', weight ' + c.weight, ratePct(c.shrunk));
    }).join('');
    var oddsRows =
      line('Base rate', Math.round(o.base_rate * 100) + '% of all ' + D.scanned + ' protocols already record a token', ratePct(o.base_rate)) +
      line('Category parent rate', o.category_parent.n + ' protocols in this category, ' + o.category_parent.launched + ' launched, shrunk toward the base rate at k=' + D.model.odds_k_parent, ratePct(o.category_parent.shrunk)) +
      line('TVL-band parent rate', o.tvl_parent.n + ' protocols in this TVL band, ' + o.tvl_parent.launched + ' launched, shrunk the same way', ratePct(o.tvl_parent.shrunk)) +
      cellRows +
      line('Combined', 'the three views weighted by the evidence behind each' + (o.clamped ? '; clamped to [' + D.model.odds_floor + ', ' + D.model.odds_cap + ']' : '') + ', rounded to three decimals', ratePct(o.combined)) +
      line('<b>Launch odds</b>', 'the figure on the board', '<b>' + ratePct(o.launch_odds) + '</b>', 'total') +
      line('Expected value', 'implied ' + usdC(v.implied_value_usd) + ' x odds ' + ratePct(o.launch_odds) + ', rounded to the dollar', usdC(o.expected_value_usd));
    var rule = f.label === 'FARM'
      ? 'EV is ' + (f.ev_multiple == null ? 'unbounded (no spend)' : f.ev_multiple.toFixed(1) + 'x the spend, at or above the ' + f.ev_multiple_needed + 'x bar') + ', and the net clears the ' + usd(f.net_per_hour_needed) + '/h bar — FARM'
      : f.label === 'SKIP'
        ? 'the expected value does not cover the plan\u2019s spend — SKIP'
        : 'between the two bars — MARGINAL';
    var farmRows =
      line('Farmer pool', 'a launch is assumed to give ' + Math.round(f.pool_share * 100) + '% of the implied value to farmers', usdC(f.pool_usd)) +
      line('One wallet\u2019s share', 'the pool divided by ' + fmt.format(f.pool_wallets) + ' prepared wallets', usdC(f.per_wallet_usd)) +
      line('x launch odds', 'the share, weighted by the odds it ever pays out', usdC(f.ev_exact_usd)) +
      line('<b>Expected value to one wallet</b>', 'rounded to the dollar — the figure in the verdict, to the cent', '<b>' + usdC(f.farmer_ev_usd) + '</b>', 'total') +
      line('Plan spend', 'gas totalled over the plan\u2019s ' + r.steps.length + ' steps below', usdC(f.spend_usd)) +
      line('Plan time', 'the plan\u2019s steps totalled', f.hours.toFixed(2) + ' h') +
      line('Capital held', 'held in the position, not spent', usdC(f.capital_usd)) +
      line('Net of spend', 'expected value minus spend', usdC(f.net_usd)) +
      line('Net per hour', 'net divided by the plan\u2019s hours; the rule: ' + rule, usdC(f.net_per_hour_usd) + '/h');
    return '<div class="model-box receipt"><h3>Receipt — every number on this row, tied out</h3>' +
      '<p class="formula">The board\u2019s arithmetic for this one protocol, written out in full from the same numbers the model computed with. Re-add any column and you land on the row\u2019s headline figures exactly; money is rounded to cents only at the line that prints it.</p>' +
      '<h4>Value</h4><table class="receipt-t"><tbody>' + valueRows + '</tbody></table>' +
      '<h4>Launch odds</h4><table class="receipt-t"><tbody>' + oddsRows + '</tbody></table>' +
      '<h4>Farm economics</h4><table class="receipt-t"><tbody>' + farmRows + '</tbody></table></div>';
  }

  function weeklyPlan() {
    var w = D.weekly_plan;
    var dayBlocks = w.days.map(function (d) {
      var body = d.entries.map(function (e) {
        return '<tr data-slug="' + esc(e.slug) + '"><td class="rank num">' + e.rank + '</td><td><span class="nm">' + esc(e.name) + '</span></td>' +
          '<td class="n">' + usd(e.net_per_hour_usd) + '/h</td><td class="n">' + e.hours.toFixed(2) + ' h</td><td class="n">' + usdC(e.spend_usd) + '</td><td class="n">' + usdC(e.capital_usd) + '</td></tr>';
      }).join('');
      return '<h3 class="day-h">Day ' + d.day + ' — ' + d.entries.length + ' campaigns</h3>' +
        '<table><thead><tr><th>#</th><th>Protocol</th><th class="n">Net /h</th><th class="n">Start time</th><th class="n">Start spend</th><th class="n">Capital held</th></tr></thead><tbody>' + body +
        '<tr class="total"><td></td><td><b>Day ' + d.day + ' total</b></td><td></td><td class="n"><b>' + d.hours.toFixed(2) + ' h</b></td><td class="n"><b>' + usdC(d.spend_usd) + '</b></td><td class="n"><b>' + usdC(d.capital_usd) + '</b></td></tr></tbody></table>';
    }).join('');
    var ongoing = w.ongoing_steps.map(function (s) {
      return '<tr><td>' + esc(s.time) + '</td><td class="n">' + s.hours.toFixed(2) + ' h</td><td class="n">' + usdC(s.spend_usd) + '</td></tr>';
    }).join('');
    return '<p class="tagline" style="margin:0 0 10px">' + esc(w.basis) + '</p>' +
      '<div class="stats">' +
      '<div class="stat"><span>FARM campaigns</span><b>' + w.farm_count + '</b></div>' +
      '<div class="stat"><span>Start-week time</span><b>' + w.week_hours.toFixed(1) + ' h</b></div>' +
      '<div class="stat"><span>Start-week spend</span><b>' + usdC(w.week_spend_usd) + '</b></div>' +
      '<div class="stat"><span>Capital held</span><b>' + usd(w.week_capital_usd) + '</b></div>' +
      '<div class="stat"><span>Ongoing rhythm, all campaigns</span><b>' + w.ongoing_hours.toFixed(1) + ' h</b></div>' +
      '</div>' + dayBlocks +
      '<h3 class="day-h">The week, totalled</h3>' +
      '<table><tbody><tr class="total"><td><b>All ' + w.farm_count + ' campaigns started</b></td><td class="n"><b>' + w.week_hours.toFixed(2) + ' h</b></td><td class="n"><b>' + usdC(w.week_spend_usd) + '</b></td><td class="n"><b>' + usdC(w.week_capital_usd) + ' held</b></td></tr></tbody></table>' +
      '<h3 class="day-h">After the start week — the ongoing rhythm</h3>' +
      '<p class="tagline" style="margin:0 0 10px">Each campaign\u2019s remaining steps run on their own stated cadence over the following weeks and months. Totalled across all ' + w.farm_count + ' campaigns, from the same per-step fields:</p>' +
      '<table><thead><tr><th>Cadence (as stated in each plan)</th><th class="n">Total time</th><th class="n">Total spend</th></tr></thead><tbody>' + ongoing +
      '<tr class="total"><td><b>Ongoing total</b></td><td class="n"><b>' + w.ongoing_hours.toFixed(2) + ' h</b></td><td class="n"><b>' + usdC(w.ongoing_spend_usd) + '</b></td></tr></tbody></table>';
  }

  function modelNotes() {
    var V = D.validation;
    var halfRows = V.halves.map(function (h) {
      return '<tr><td>fitted on half ' + h.fitted_on + ', tested on half ' + h.tested_on + ' (' + h.peers_tested + ' peers)</td>' +
        '<td class="num">' + h.baseline_error.toFixed(3) + '</td><td class="num bad">' + h.category_error.toFixed(3) + '</td><td class="num bad">' + h.sizecurve_error.toFixed(3) + '</td><td class="num good">' + h.shipped_error.toFixed(3) + '</td></tr>';
    }).join('');
    var O = D.odds_validation;
    var aucRows = O.halves.map(function (h) {
      return '<tr><td>odds fitted on half ' + h.fitted_on + ', scored on half ' + h.tested_on + ' (' + h.protocols_tested + ' protocols, ' + h.launched_tested + ' launched)</td>' +
        '<td class="num">' + O.base_rate_auc.toFixed(3) + '</td><td class="num good">' + h.auc.toFixed(3) + '</td></tr>';
    }).join('');
    var top = D.categories.slice(0, 10).map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + mult(c.multiple) + '</td><td class="num">' + c.peers + ' peers</td></tr>';
    }).join('');
    var flagLegend = Object.keys(D.flag_notes).map(function (f) {
      return '<tr><td><span class="flagchip static">&#9873; ' + esc(f) + '</span></td><td class="reason">' + esc(D.flag_notes[f]) + '</td></tr>';
    }).join('');
    return '<section class="model-notes" id="validation"><h2>How the radar values a protocol with no token</h2>' +
      '<p><code>implied = TVL x global multiple x growth x maturity x breadth</code>. The global multiple is the market\u2019s own price for a dollar of TVL: the median market-cap/TVL of the snapshot\u2019s ' + V.peers + ' priced peers, ' + mult(D.global_multiple) + '. Growth clamps the 7-day TVL change to [-50%, +100%] and weights it at ' + D.model.growth_weight + ' — a weight fitted on those peers by grid search, not asserted. Maturity pays up to +' + Math.round(D.model.maturity_range * 100) + '% for a record of ' + (D.model.maturity_days / 365).toFixed(0) + ' years with no token. Breadth adds ' + Math.round(D.model.breadth_per_chain * 100) + '% per extra chain, five at most. The result is capped at ' + D.model.value_cap_x_tvl + 'x TVL. No name is ever scored by hand: one function, in lib/model.ts, values every row, and each row\u2019s detail view shows its own inputs.</p>' +
      '<h2>Tested before it shipped — held-out validation</h2>' +
      '<p>The ' + V.peers + ' priced peers are the only protocols whose token value is known, so they are the only ground truth a value model can be tested against. They were split in two by a hash of the slug; each form below was fitted on one half and measured on the other (median |log<sub>10</sub> error| against the peers\u2019 actual market caps), then the swap was repeated. Radar-2\u2019s form — a separate multiple per category — lost to one market-wide median in both directions, so it no longer prices this board; the category medians are printed below as context only. Radar-5\u2019s candidate — a Huber-robust size curve, log value regressed on log TVL — won one direction and lost the other, and a form that only travels one way does not ship either. The shipped form beat the baseline in both directions.</p>' +
      '<table class="mult val"><thead><tr><th>Held-out run</th><th>Baseline: TVL x median</th><th>Per-category multiples (radar-2, dropped)</th><th>Huber size-curve (radar-5, dropped)</th><th>Shipped form</th></tr></thead><tbody>' + halfRows + '</tbody></table>' +
      '<h2>How far can a rank move? — bootstrap rank ranges</h2>' +
      '<p>A rank is only as solid as the values behind it, and the table above prices that solidity: the shipped form\u2019s median held-out error is a factor of about 10<sup>0.54</sup> to 10<sup>0.70</sup>. So the board does not print a bare rank. It re-prices itself ' + D.model.bootstrap_b + ' times: in each resample every row\u2019s implied value is multiplied by 10 raised to a residual drawn at random from the shipped form\u2019s own residuals on the ' + V.peers + ' priced peers — the measured error distribution, fat tails and all — the board is re-ranked, and each row keeps the middle 80% of the ranks it landed in, its p10 to p90. That range is the small figure under every rank, and the <i>likely</i> range on the spotlight cards. The draws use a fixed seed, so the ranges are identical on every run. Read them plainly: neighbouring rows whose ranges overlap heavily are, on the model\u2019s own evidence, effectively tied.</p>' +
      '<h2>Launch odds, farm verdicts, integrity flags</h2>' +
      '<p><b>Launch odds</b> are the record\u2019s own base rates, read as a peer record: ' + Math.round(D.base_launch_rate * 100) + '% of the ' + D.scanned + ' protocols in this snapshot already record a token. Each row\u2019s odds combine three two-way views of that record — the launch rate among protocols sharing its category and TVL band, among those sharing its category and age band, and among those sharing its TVL and age bands — every view read leave-one-out (a protocol never counts toward its own odds), shrunk toward its one-way parent rate by the cell\u2019s size, and weighted by the evidence behind it. Expected value is implied value x odds.</p>' +
      '<p><b>How good are the odds?</b> They were held to the same split-sample discipline as the value model: the universe was split in two by the slug hash, the odds\u2019 peer-record rates fitted on one half only, and the other half scored with those borrowed rates. The AUC below is the probability that a launched protocol in the held-out half out-scored an unlaunched one — ' + O.auc.toFixed(3) + ' averaged over both directions, against ' + O.base_rate_auc.toFixed(3) + ' for handing every protocol the base rate. Radar-4\u2019s odds — a category, then TVL, then age hierarchy — scored 0.658 and 0.647 under this same test; the peer record replaced it because it won both directions. Real signal, well clear of chance, and still nowhere near certainty.</p>' +
      '<table class="mult val"><thead><tr><th>Split-sample run</th><th>Base rate for everyone</th><th>Launch odds AUC</th></tr></thead><tbody>' + aucRows + '</tbody></table>' +
      '<p><b>Verdicts</b> total each farm plan first: gas at the chain\u2019s midpoint rate over the plan\u2019s transactions, the campaign\u2019s hours, and the capital the plan holds (held, not spent). A launch is assumed to give ' + Math.round(D.model.pool_share * 100) + '% of its value to the farmer pool and one prepared wallet an expected 1/' + fmt.format(D.model.pool_wallets) + ' of that pool — an assumption, stated so a reader can redo the sum with their own. FARM when the expected value is at least ' + D.model.farm_ev_multiple + 'x the spend and the net clears ' + usd(D.model.farm_net_per_hour) + ' an hour; SKIP when the expected value does not cover the spend; MARGINAL between.</p>' +
      '<p><b>Receipts and the weekly plan (radar-6)</b> change none of this. They are presentation, added over the unchanged radar-5 model: every row\u2019s detail view now carries a receipt — the full arithmetic chain behind its value, its odds and its verdict, computed from the same numbers the model used, so each column re-adds to the headline figure beside it — and the Weekly farm plan tab coordinates the ' + D.weekly_plan.farm_count + ' FARM campaigns into one start week on the basis stated there, its totals summed from the same per-step fields the plans already print. Same board, same values, same odds, same verdicts; only the accounting is new.</p>' +
      '<table class="mult"><tbody>' + flagLegend + '</tbody></table>' +
      '<p>The board also separates protocols whose token already trades from those still to come: ' + D.live_size + ' of the largest are on the Live peers tab, and the All ' + D.scanned + ' tab accounts for every protocol in the snapshot — ranked, live, or set aside with its reason. A protocol is pre-token when its record carries no CoinGecko id and no symbol — the snapshot records no token for it, which is not proof it has none. Wrapped, staked and bridged products of a token that already trades are set aside with the live tokens: their value already trades in substance. Model version ' + esc(D.model_version) + '.</p>' +
      '<table class="mult"><thead><tr><th>Category (context only)</th><th>Median multiple</th><th>Evidence</th></tr></thead><tbody>' + top + '</tbody></table></section>' +
      '<footer>Data: the sealed snapshot of ' + esc(D.as_of) + ' (' + esc(D.source) + '), ' + D.scanned + ' protocols at $5M TVL and above. The watchlist floor is ' + usd(D.floor_usd) + ' of TVL with no token recorded; the board ranks every rankable pre-token protocol it finds, above and below that floor. Implied values, odds and verdicts are this entry\u2019s own model claims, not prices and not predictions that a token will be issued. Rank ranges are the model\u2019s own error bars, not guarantees.</footer>';
  }

  function drawer(r) {
    var m = r.model;
    var raw = r.tvl_usd * m.global_multiple * m.growth_multiplier * m.maturity_multiplier * m.breadth_multiplier;
    var capped = Math.round(Math.min(Math.max(1000, D.model.value_cap_x_tvl * r.tvl_usd), Math.max(1000, raw)));
    var bar = function (label, v, max, text) {
      return '<div class="mrow"><span>' + label + '</span><span class="bar"><i style="width:' + Math.max(3, Math.round(100 * v / max)) + '%"></i></span><b>' + text + '</b></div>';
    };
    var steps = r.steps.map(function (s) {
      return '<li>' + esc(s.text) + '<span class="meta">Cost: <b>' + esc(s.cost) + '</b> &middot; Time: ' + esc(s.time) + '</span></li>';
    }).join('');
    var peers = D.live.filter(function (l) { return l.category === r.category; }).slice(0, 5);
    var peerHtml = peers.length ? '<h3 class="sec">Live peers in ' + esc(r.category || 'this category') + '</h3><table class="peers"><tbody>' +
      peers.map(function (l) { return '<tr><td>' + esc(l.name) + '</td><td class="n">cap ' + usd(l.mcap_usd) + '</td><td class="n">' + mult(l.ratio) + ' of TVL</td></tr>'; }).join('') + '</tbody></table>' : '';
    var cm = catMult[r.category || '(uncategorised)'];
    var v = r.verdict;
    var costing = '<div class="verdict-box"><h3>The verdict — ' + badge(v.label) + '</h3>' +
      '<div class="kv"><span>Plan gas spend (totalled)</span><b>' + usd(v.spend_usd) + '</b>' +
      '<span>Campaign time (totalled)</span><b>' + v.hours.toFixed(1) + ' hours</b>' +
      '<span>Capital held in the position</span><b>' + usd(v.capital_usd) + ' (held, not spent)</b>' +
      '<span>Expected value to one wallet</span><b>' + usd(v.farmer_ev_usd) + '</b>' +
      '<span>Net of spend, per hour</span><b>' + usd(v.net_per_hour_usd) + '/h</b></div>' +
      '<p class="formula">Expected value = implied ' + usd(r.implied_value_usd) + ' x odds ' + oddsPct(r) + ' x a ' + Math.round(D.model.pool_share * 100) + '% farmer pool shared by ' + fmt.format(D.model.pool_wallets) + ' prepared wallets. Change the assumption and the verdict moves with it — the spend and the hours do not.</p></div>';
    var flags = r.flags.length
      ? '<div class="strip">' + r.flags.map(function (f) { return '<span class="flagchip static" title="' + esc(D.flag_notes[f] || f) + '">&#9873; ' + esc(f) + '</span>'; }).join('') +
        '<p class="formula">' + r.flags.map(function (f) { return esc(D.flag_notes[f] || f); }).join('. ') + '.</p></div>'
      : '<div class="strip"><span class="flagchip ok">clean record</span><p class="formula">Nothing in this row\u2019s own record raises a flag: no spike, no gaps, more than one chain, a priced peer set behind it.</p></div>';
    return '<div class="scrim" id="scrim"></div><aside class="drawer" role="dialog" aria-label="Protocol detail">' +
      '<button class="close" id="close" aria-label="Close">x</button>' +
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="watch">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="sub">' + esc(r.slug) + ' &middot; ' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains.join(', ') || 'chain unlisted') + '</p>' +
      '<div class="big-value"><small>Implied token value — rank #' + r.rank + ' of ' + D.board_size + ' (top ' + Math.max(1, Math.round(100 * r.rank / D.board_size)) + '%); bootstrap likely range ' + r.rank_low + '\u2013' + r.rank_high + '</small>' + usd(r.implied_value_usd) + '</div>' +
      '<div class="kv"><span>Total value locked</span><b>' + usd(r.tvl_usd) + '</b>' +
      '<span>TVL change, 7 days</span><b>' + pct(r.change_7d) + '</b>' +
      '<span>Running with no token</span><b>' + ageFmt(r.age_days) + (r.listed_at ? ' (tracked since ' + esc(r.listed_at) + ')' : '') + '</b>' +
      '<span>Token recorded</span><b>none in this snapshot</b>' +
      '<span>Chains live</span><b>' + r.chains.length + '</b></div>' +
      '<div class="model-box"><h3>Launch odds</h3>' +
      bar('Odds it launches', r.launch_odds, 1, oddsPct(r)) +
      '<p class="formula">Read off ' + r.odds_cell + ' peer observations: the launch rates among protocols sharing this one\u2019s category and TVL band, its category and age band, and its TVL and age bands — each left-one-out, shrunk toward its parent rate, and combined by the evidence behind it; the market-wide base rate is ' + Math.round(D.base_launch_rate * 100) + '%. Expected value, implied x odds: <b>' + usd(r.expected_value_usd) + '</b>. Out of sample, these odds separate launched from unlaunched protocols with an AUC of ' + D.odds_validation.auc.toFixed(3) + ' (split-sample, see the validation panel).</p></div>' +
      '<div class="model-box"><h3>Why this value — the model, line by line</h3>' +
      bar('TVL base', r.tvl_usd, Math.max(r.tvl_usd, 1), usd(r.tvl_usd)) +
      bar('Global multiple', m.global_multiple, 1.3, mult(m.global_multiple)) +
      bar('Growth x', m.growth_multiplier, 1.35, mult(m.growth_multiplier)) +
      bar('Maturity x', m.maturity_multiplier, 1, mult(m.maturity_multiplier)) +
      bar('Breadth x', m.breadth_multiplier, 1.15, mult(m.breadth_multiplier)) +
      '<p class="formula">' + usd(r.tvl_usd) + ' x ' + m.global_multiple.toFixed(3) + ' x ' + m.growth_multiplier.toFixed(3) + ' x ' + m.maturity_multiplier.toFixed(3) + ' x ' + m.breadth_multiplier.toFixed(3) + ' = ' + usd(capped) +
      (cm ? ' The multiple is the market-wide median of ' + D.validation.peers + ' priced peers. This category\u2019s own median is ' + mult(cm.raw_median) + ' off ' + cm.peers + ' priced peers — printed as context; held-out tests found per-category multiples price worse than the market-wide one, so the board does not use them.' : ' The multiple is the market-wide median of ' + D.validation.peers + ' priced peers; this category has none of its own.') + '</p></div>' +
      '<h3 class="sec">Integrity — what its own record leaves doubtful</h3>' + flags +
      costing +
      receiptHtml(r) +
      '<h3 class="sec">Farm plan — what to do before it launches</h3><ol class="plan">' + steps + '</ol>' +
      peerHtml + '</aside>';
  }

  function render() {
    var rows = state.tab === 'board' ? sorted(filtered()) : [];
    var view = state.tab === 'board' ? spotlight() + boardTable(rows) : state.tab === 'live' ? liveTable() : state.tab === 'week' ? weeklyPlan() : universeTable();
    app.innerHTML = header() + toolbar() + '<div id="table">' + view + '</div>' + modelNotes();
    app.setAttribute('aria-busy', 'false');
    var count = document.getElementById('count');
    if (count) count.textContent = state.tab === 'board' ? rows.length + ' of ' + D.board_size + ' protocols' : state.tab === 'live' ? D.live_size + ' live peers' : state.tab === 'week' ? D.weekly_plan.farm_count + ' FARM campaigns, one start week' : D.scanned + ' accounted for';
    wire(rows);
    if (state.selected) {
      var r = rowBySlug[state.selected];
      if (r) {
        var holder = document.createElement('div');
        holder.innerHTML = drawer(r);
        document.body.appendChild(holder);
        document.getElementById('close').addEventListener('click', closeDrawer);
        document.getElementById('scrim').addEventListener('click', closeDrawer);
      }
    }
    if (location.hash === '#validation') {
      var panel = document.getElementById('validation');
      if (panel) panel.scrollIntoView();
    }
  }
  function closeDrawer() {
    state.selected = null;
    document.querySelectorAll('.scrim,.drawer').forEach(function (el) { el.remove(); });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }
  function wire(rows) {
    var q = document.getElementById('q');
    q.addEventListener('input', function () { state.q = q.value; state.shown = PAGE; render(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    document.getElementById('fcat').addEventListener('change', function (e) { state.category = e.target.value; state.shown = PAGE; render(); });
    document.getElementById('fchain').addEventListener('change', function (e) { state.chain = e.target.value; state.shown = PAGE; render(); });
    document.getElementById('fverdict').addEventListener('change', function (e) { state.verdict = e.target.value; state.shown = PAGE; render(); });
    document.getElementById('fwatch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; state.shown = PAGE; render(); });
    document.getElementById('fclean').addEventListener('change', function (e) { state.cleanOnly = e.target.checked; state.shown = PAGE; render(); });
    var fd = document.getElementById('fdisp');
    if (fd) fd.addEventListener('change', function (e) { state.disp = e.target.value; render(); });
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); render(); });
    });
    document.querySelectorAll('th[data-sort]').forEach(function (t) {
      t.addEventListener('click', function () {
        var k = t.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = k === 'rank' ? 1 : -1; }
        render();
      });
    });
    var more = document.getElementById('more');
    if (more) more.addEventListener('click', function () { state.shown += PAGE * 2; render(); });
    document.querySelectorAll('[data-slug]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.selected = el.getAttribute('data-slug');
        history.replaceState(null, '', '#p=' + state.selected);
        render();
      });
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  var hash = location.hash || '';
  if (hash.indexOf('#p=') === 0) state.selected = decodeURIComponent(hash.slice(3));
  if (hash === '#watchlist') state.watchOnly = true;
  if (hash === '#live') state.tab = 'live';
  if (hash === '#week') state.tab = 'week';
  if (hash === '#all') state.tab = 'all';
  if (hash === '#farm') { state.verdict = 'FARM'; }
  if (hash === '#cleanfarm') { state.verdict = 'FARM'; state.cleanOnly = true; }
  render();
})();
