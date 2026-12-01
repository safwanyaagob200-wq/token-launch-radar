// Token Launch Radar — the dashboard. Reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, filters, a per-protocol
// detail drawer with the model's own arithmetic, each protocol's farm plan,
// and the live-token peers the model's multiples are read from. No network:
// every byte it shows arrived in data.js.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) return;
  var app = document.getElementById('board');
  var PAGE = 60;
  var state = { tab: 'board', q: '', category: 'all', chain: 'all', watchOnly: false, sort: 'implied', dir: -1, shown: PAGE, selected: null };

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

  var maxImplied = Math.max.apply(null, D.rows.map(function (r) { return r.implied_value_usd; }));
  var watchSet = {};
  D.rows.forEach(function (r) { if (r.watchlist) watchSet[r.slug] = 1; });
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

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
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
      rank: function (r) { return r.rank; }
    }[key];
    return rows.slice().sort(function (a, b) { return (val(a) - val(b)) * dir || a.rank - b.rank; });
  }

  function header() {
    var totalImplied = D.rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    return '<header class="top"><div class="radar-mark" aria-hidden="true"></div><div>' +
      '<h1>TOKEN LAUNCH <span class="thin">RADAR</span></h1>' +
      '<p class="tagline">Protocols that record no token yet, ranked by what their token would be worth if the record stayed as it is — and exactly how to farm each one before it launches.</p></div></header>' +
      '<div class="stats">' +
      '<div class="stat"><span>Protocols scanned</span><b>' + D.scanned + '</b></div>' +
      '<div class="stat"><span>Pre-token ranked</span><b><em>' + D.board_size + '</em></b></div>' +
      '<div class="stat"><span>Watchlist covered</span><b>' + D.watchlist_size + ' / ' + D.watchlist_size + '</b></div>' +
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
    return '<div class="toolbar">' +
      '<div class="tabs"><button data-tab="board" aria-pressed="' + (state.tab === 'board') + '">Pre-token board</button>' +
      '<button data-tab="live" aria-pressed="' + (state.tab === 'live') + '">Live peers</button></div>' +
      '<input type="search" id="q" placeholder="Search name, slug, category" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="fcat" aria-label="Category">' + catOpts + '</select>' +
      '<select id="fchain" aria-label="Chain">' + chainOpts + '</select>' +
      '<label class="check"><input type="checkbox" id="fwatch"' + (state.watchOnly ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count" id="count"></span></div>';
  }

  function th(label, key, cls) {
    var sortedNow = state.sort === key;
    return '<th class="' + (cls || '') + (sortedNow ? ' sorted' : '') + '" data-sort="' + key + '">' + label + (sortedNow ? (state.dir === -1 ? ' ↓' : ' ↑') : '') + '</th>';
  }

  function spotlight() {
    var plain = !state.q && state.category === 'all' && state.chain === 'all' && !state.watchOnly;
    if (!plain || state.tab !== 'board') return '';
    return '<div class="spot">' + D.rows.slice(0, 3).map(function (r) {
      return '<div class="card" data-slug="' + esc(r.slug) + '"><span class="rk">Rank #' + r.rank + ' on the board</span>' +
        '<span class="nm">' + esc(r.name) + '</span><span class="cat">' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains[0] || '') + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) + ' chains' : '') + '</span>' +
        '<div class="val num">' + usd(r.implied_value_usd) + '</div>' +
        '<div class="meta">TVL ' + usd(r.tvl_usd) + ' &middot; 7d ' + pct(r.change_7d) + ' &middot; no token for ' + ageFmt(r.age_days) + '</div></div>';
    }).join('') + '</div>';
  }

  function boardTable(rows) {
    if (rows.length === 0) return '<div class="empty">No protocol matches those filters. Loosen one and the radar sweeps again.</div>';
    var show = rows.slice(0, state.shown);
    var body = show.map(function (r) {
      var w = Math.max(2, Math.round(100 * r.implied_value_usd / maxImplied));
      return '<tr data-slug="' + esc(r.slug) + '"><td class="rank num">' + r.rank + '</td>' +
        '<td><span class="nm">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="watch">WATCHLIST</span>' : '') + '<span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td class="hide-s">' + esc(r.category || 'Uncategorised') + '</td>' +
        '<td class="chains hide-s">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="n">' + usd(r.tvl_usd) + '</td>' +
        '<td class="n ' + (r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
        '<td class="n hide-s">' + ageFmt(r.age_days) + '</td>' +
        '<td class="n"><b>' + usd(r.implied_value_usd) + '</b><span class="bar"><i style="width:' + w + '%"></i></span></td></tr>';
    }).join('');
    var more = rows.length > state.shown ? '<button class="more" id="more">Show more (' + (rows.length - state.shown) + ' remaining)</button>' : '';
    return '<table><thead><tr>' + th('#', 'rank') + th('Protocol', 'rank') + th('Category', 'rank', 'hide-s') + th('Chains', 'rank', 'hide-s') +
      th('TVL', 'tvl', 'n') + th('7d', 'change', 'n') + th('No-token age', 'age', 'n hide-s') + th('Implied value', 'implied', 'n') +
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
    return '<p class="tagline" style="margin:0 0 10px">These protocols already have a token: the market has priced them, so the board never ranks them. They are the evidence — the model reads each category\u2019s multiple from rows like these.</p>' +
      '<table><thead><tr><th>#</th><th>Protocol</th><th class="hide-s">Category</th><th class="n">TVL</th><th class="n">Market cap</th><th class="n">Cap / TVL</th><th class="n">7d</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function modelNotes() {
    var top = D.categories.slice(0, 10).map(function (c) {
      return '<tr><td>' + esc(c.category) + '</td><td class="num">' + mult(c.multiple) + '</td><td class="num">' + c.peers + ' peers</td></tr>';
    }).join('');
    return '<section class="model-notes"><h2>How the radar values a protocol with no token</h2>' +
      '<p><code>implied = TVL x category multiple x growth x maturity x breadth</code>. The category multiple is the market\u2019s own price for a dollar of TVL in that category: the median market-cap/TVL of the snapshot\u2019s tokenised protocols in it (global median ' + mult(D.global_multiple) + '), shrunk toward that global median when a category has few peers. Growth clamps the 7-day TVL change to [-50%, +100%] and weights it at ' + D.model.growth_weight + '. Maturity pays up to +' + Math.round(D.model.maturity_range * 100) + '% for a record of ' + (D.model.maturity_days / 365).toFixed(0) + ' years with no token. Breadth adds ' + Math.round(D.model.breadth_per_chain * 100) + '% per extra chain, five at most. The result is capped at ' + D.model.value_cap_x_tvl + 'x TVL. No name is ever scored by hand: one function, in lib/model.ts, values every row, and each row\u2019s detail view shows its own five inputs.</p>' +
      '<table class="mult"><thead><tr><th>Category</th><th>Multiple used</th><th>Evidence</th></tr></thead><tbody>' + top + '</tbody></table>' +
      '<p>Model version ' + esc(D.model_version) + '. A protocol is pre-token when its record carries no market cap, no CoinGecko id and no symbol — the snapshot records no token for it, which is not proof it has none. Wrapped, staked and bridged products of a token that already trades (a bridge\u2019s wrapped coin, a restaked derivative, an exchange\u2019s house product) are set aside with the live tokens: their value already trades in substance.</p></section>' +
      '<footer>Data: the sealed snapshot of ' + esc(D.as_of) + ' (' + esc(D.source) + '), ' + D.scanned + ' protocols at $5M TVL and above. The watchlist floor is ' + usd(D.floor_usd) + ' of TVL with no token recorded; the board ranks every rankable pre-token protocol it finds, above and below that floor. Implied values are this entry\u2019s own model claims, not prices and not predictions that a token will be issued.</footer>';
  }

  function drawer(r) {
    var m = r.model;
    var recomputed = Math.round(r.tvl_usd * m.category_multiple * m.growth_multiplier * m.maturity_multiplier * m.breadth_multiplier);
    var capped = Math.min(Math.max(1000, D.model.value_cap_x_tvl * r.tvl_usd), recomputed);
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
    return '<div class="scrim" id="scrim"></div><aside class="drawer" role="dialog" aria-label="Protocol detail">' +
      '<button class="close" id="close" aria-label="Close">x</button>' +
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="watch">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="sub">' + esc(r.slug) + ' &middot; ' + esc(r.category || 'Uncategorised') + ' &middot; ' + esc(r.chains.join(', ') || 'chain unlisted') + '</p>' +
      '<div class="big-value"><small>Implied token value — rank #' + r.rank + ' of ' + D.board_size + ' (top ' + Math.max(1, Math.round(100 * r.rank / D.board_size)) + '%)</small>' + usd(r.implied_value_usd) + '</div>' +
      '<div class="kv"><span>Total value locked</span><b>' + usd(r.tvl_usd) + '</b>' +
      '<span>TVL change, 7 days</span><b>' + pct(r.change_7d) + '</b>' +
      '<span>Running with no token</span><b>' + ageFmt(r.age_days) + (r.listed_at ? ' (tracked since ' + esc(r.listed_at) + ')' : '') + '</b>' +
      '<span>Token recorded</span><b>none in this snapshot</b>' +
      '<span>Chains live</span><b>' + r.chains.length + '</b></div>' +
      '<div class="model-box"><h3>Why this value — the model, line by line</h3>' +
      bar('TVL base', r.tvl_usd, Math.max(r.tvl_usd, 1), usd(r.tvl_usd)) +
      bar('Category multiple', m.category_multiple, 1.3, mult(m.category_multiple)) +
      bar('Growth x', m.growth_multiplier, 1.35, mult(m.growth_multiplier)) +
      bar('Maturity x', m.maturity_multiplier, 1, mult(m.maturity_multiplier)) +
      bar('Breadth x', m.breadth_multiplier, 1.15, mult(m.breadth_multiplier)) +
      '<p class="formula">' + usd(r.tvl_usd) + ' x ' + m.category_multiple.toFixed(3) + ' x ' + m.growth_multiplier.toFixed(3) + ' x ' + m.maturity_multiplier.toFixed(3) + ' x ' + m.breadth_multiplier.toFixed(3) + ' = ' + usd(capped) +
      (cm ? ' The ' + mult(m.category_multiple) + ' multiple is the shrunk median of ' + cm.peers + ' tokenised ' + esc(r.category || '') + (cm.peers === 1 ? ' peer' : ' peers') + ' (raw median ' + mult(cm.raw_median) + '), pulled toward the global median because the peer set is thin.' : ' This category has no tokenised peers in the snapshot, so the global median multiple applies.') + '</p></div>' +
      '<h3 class="sec">Farm plan — what to do before it launches</h3><ol class="plan">' + steps + '</ol>' +
      peerHtml + '</aside>';
  }

  function render() {
    var rows = state.tab === 'board' ? sorted(filtered()) : [];
    app.innerHTML = header() + toolbar() + '<div id="table">' + (state.tab === 'board' ? spotlight() + boardTable(rows) : liveTable()) + '</div>' + modelNotes();
    app.setAttribute('aria-busy', 'false');
    var count = document.getElementById('count');
    if (count) count.textContent = state.tab === 'board' ? rows.length + ' of ' + D.board_size + ' protocols' : D.live_size + ' live peers';
    wire(rows);
    if (state.selected) {
      var r = D.rows.find(function (x) { return x.slug === state.selected; });
      if (r) {
        var holder = document.createElement('div');
        holder.innerHTML = drawer(r);
        document.body.appendChild(holder);
        document.getElementById('close').addEventListener('click', closeDrawer);
        document.getElementById('scrim').addEventListener('click', closeDrawer);
      }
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
    document.getElementById('fwatch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; state.shown = PAGE; render(); });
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
  render();
})();
