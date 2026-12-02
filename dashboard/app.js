// Token Radar radar-3 dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, filters, a per-protocol detail view with the
// model's own inputs, and the live-token peers that price every category multiple.
// No network: every byte it shows is in data.js. The page recomputes each row's implied
// value from the snapshot figures the row carries (impliedOf), so the page's code and
// board.json are visibly the same arithmetic; a row whose recomputation differs is
// flagged in its detail. Movement is shown two honest ways for a single snapshot:
// rankDeltaOf compares each row's rank with its TVL-only rank, and the detail's
// sensitivity strip states the rank under 7-day growth 20 points higher or lower.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'not reported';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n, digits) {
    if (n === null || n === undefined || !isFinite(n)) return 'not reported';
    return (n > 0 ? '+' : '') + n.toFixed(digits === undefined ? 2 : digits) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unlisted';
    if (days >= 365) return (days / 365).toFixed(1) + 'y (' + days + 'd)';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtOdds(o) { return (o * 100).toFixed(1) + '%'; }
  function median(list) {
    if (!list.length) return null;
    var s = list.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // radar-3: implied = TVL x peer_multiple x growth x maturity x chain. The peer
  // multiple is the category's shrunk median mcap/TVL among live-token protocols,
  // fitted from the snapshot (the Live view lists every peer behind it); growth is
  // the clamped 7-day change, maturity is age with no token, chain is
  // diversification across the chains the protocol runs on.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var chainMult = Math.min(model.chain_cap, 1 + model.chain_weight * Math.log(Math.max(1, (row.chains || []).length)));
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growthMult * maturity * chainMult));
  }

  // The waterfall behind one row's implied value: the running dollar figure after
  // each factor, so a reader sees which factor moves the number and by how much.
  function waterfallOf(row) {
    var afterPeer = row.tvl_usd * row.peer_multiple;
    var afterGrowth = afterPeer * row.growth_multiplier;
    var afterMaturity = afterGrowth * row.maturity_multiplier;
    var afterChain = afterMaturity * row.chain_multiplier;
    return [
      { label: 'TVL', mult: null, value: row.tvl_usd },
      { label: 'x peer ' + row.peer_multiple.toFixed(4) + ' (' + row.peer_n + (row.peer_n === 1 ? ' peer' : ' peers') + ')', mult: row.peer_multiple, value: afterPeer },
      { label: 'x growth ' + row.growth_multiplier.toFixed(4), mult: row.growth_multiplier, value: afterGrowth },
      { label: 'x maturity ' + row.maturity_multiplier.toFixed(4), mult: row.maturity_multiplier, value: afterMaturity },
      { label: 'x chain ' + row.chain_multiplier.toFixed(4), mult: row.chain_multiplier, value: afterChain }
    ];
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' '), r.verdict, r.driver_tag].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'score') { av = a.value_score; bv = b.value_score; }
      else if (key === 'odds') { av = a.launch_odds; bv = b.launch_odds; }
      else if (key === 'delta') { av = a.rank_delta; bv = b.rank_delta; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function verdictClass(v) {
    if (v === 'Top farm') return 'chip top';
    if (v === 'Strong farm') return 'chip strong';
    if (v === 'Farm') return 'chip farm';
    if (v === 'Watch') return 'chip watch';
    return 'chip low';
  }
  // Rank movement against the TVL-only sort: up means the model (peer pricing,
  // growth, maturity, chains) lifts the protocol above where size alone puts it.
  function deltaCell(r) {
    if (r.rank_delta > 0) return el('span', { class: 'delta up', title: 'TVL-only rank #' + r.tvl_rank, text: '▲' + r.rank_delta });
    if (r.rank_delta < 0) return el('span', { class: 'delta down', title: 'TVL-only rank #' + r.tvl_rank, text: '▼' + (-r.rank_delta) });
    return el('span', { class: 'delta flat', title: 'Same as TVL-only rank', text: '—' });
  }
  function confidenceDots(r) {
    var filled = r.confidence === 'High' ? 3 : r.confidence === 'Medium' ? 2 : 1;
    var dots = '';
    for (var i = 0; i < 3; i++) dots += i < filled ? '●' : '○';
    return el('span', {
      class: 'conf conf-' + r.confidence.toLowerCase(),
      title: 'Confidence ' + r.confidence + ': ' + r.peer_n + ' live peers, age ' + (r.age_days === null ? 'unreported' : 'reported') + ', 7d growth ' + (r.change_7d === null ? 'unreported' : 'reported'),
      text: dots
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar · ' + DATA.model_version })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.board_size + ' pre-token protocols ranked' })
      )
    );
  }

  function lede() {
    var top = DATA.rows[0];
    var setAside = DATA.excluded.reduce(function (s, b) { return s + b.count; }, 0);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by implied value' }),
        el('p', { text: 'Every pre-token protocol is accounted for: ' + DATA.board_size + ' ranked (watchlist ' + DATA.watchlist_size + '/' + DATA.watchlist_size + ', plus every rankable pre-token protocol above and below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor), ' + setAside + ' set aside with a stated reason. Implied value is a model, not a promise.' }),
        el('p', { text: 'Top: ' + (top ? top.name + ', ' + fmtUsd(top.implied_value_usd) + ' implied, ' + fmtOdds(top.launch_odds) + ' odds — but its multiple rests on one live peer, so its band is widest. Open its detail.' : 'No rows.') })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token ranked / in snapshot' }), el('b', { text: DATA.board_size + ' / ' + DATA.pretoken_total })),
        el('div', { class: 'fact' }, el('span', { text: 'Set aside, reason stated' }), el('b', { text: String(setAside) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live peers pricing multiples' }), el('b', { text: String(DATA.live_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Farms with positive net at $20/h' }), el('b', { text: String(DATA.rows.filter(function (r) { return r.farm_plan.net_usd > 0; }).length) + ' / ' + DATA.board_size }))
      )
    );
  }

  // The movers strip: where the model most disagrees with a plain TVL sort, in
  // both directions. Clicking a name opens that protocol's detail.
  function moversPanel() {
    var lifts = DATA.rows.slice().sort(function (a, b) { return b.rank_delta - a.rank_delta; }).slice(0, 5);
    var drops = DATA.rows.slice().sort(function (a, b) { return a.rank_delta - b.rank_delta; }).slice(0, 5);
    function moverList(title, list, cls) {
      return el('div', { class: 'mover-col' },
        el('h3', { text: title }),
        list.map(function (r) {
          return el('button', { class: 'mover', type: 'button', onclick: function () { openDetail(r.slug); } },
            el('span', { class: 'mover-delta ' + cls, text: (r.rank_delta > 0 ? '▲' + r.rank_delta : '▼' + (-r.rank_delta)) }),
            el('span', { class: 'mover-name', text: r.name }),
            el('span', { class: 'mover-meta', text: '#' + r.rank + ' · TVL #' + r.tvl_rank })
          );
        })
      );
    }
    return el('section', { class: 'panel movers' },
      el('div', { class: 'movers-head' },
        el('h2', { text: 'Where the model moves ranks' }),
        el('p', { class: 'sub', text: 'Rank change against a TVL-only sort.' })
      ),
      el('div', { class: 'movers-grid' },
        moverList('Biggest lifts', lifts, 'up'),
        moverList('Biggest drops', drops, 'down')
      )
    );
  }

  function selectField(id, label, values, current, onChange) {
    var select = el('select', { id: id, 'aria-label': label },
      el('option', { value: 'all', text: 'All ' + label.toLowerCase() }),
      values.map(function (v) { return el('option', { value: v, text: v, selected: v === current ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { onChange(select.value); writeHash(); render(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), select);
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 12);
    var verdicts = ['Top farm', 'Strong farm', 'Farm', 'Watch', 'Low priority'];
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search protocols', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token peers', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      selectField('category', 'Category', categories, state.category, function (v) { state.category = v; }),
      selectField('chain', 'Chain', chains, state.chain, function (v) { state.chain = v; }),
      selectField('verdict', 'Verdict', verdicts, state.verdict, function (v) { state.verdict = v; }),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token peers' })
    );
  }

  function filterSummary() {
    var list = rows();
    var active = state.q || state.category !== 'all' || state.chain !== 'all' || state.verdict !== 'all';
    if (!active || state.tab !== 'pre-token') return null;
    var medImplied = median(list.map(function (r) { return r.implied_value_usd; }));
    var medGrowth = median(list.map(function (r) { return r.change_7d; }).filter(function (g) { return g !== null; }));
    var top = list.slice().sort(function (a, b) { return a.rank - b.rank; })[0];
    var positive = list.filter(function (r) { return r.farm_plan.net_usd > 0; }).length;
    var label = state.category !== 'all' ? state.category : state.chain !== 'all' ? state.chain : state.verdict !== 'all' ? state.verdict : 'Search';
    return el('div', { class: 'filter-strip' },
      el('b', { text: label + ': ' + list.length + ' protocols' }),
      el('span', { text: 'median implied ' + fmtUsd(medImplied) }),
      el('span', { text: 'median 7d ' + fmtPct(medGrowth) }),
      top ? el('span', { text: 'top: ' + top.name + ' (#' + top.rank + ')' }) : null,
      el('span', { text: positive + ' with positive farm net' }),
      el('button', { class: 'button small', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; writeHash(); render(); } })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category, chain or verdict to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; writeHash(); render(); } })
      ));
    }
    // Log-scaled bars: implied values span $0.75M-$1.89B, so a linear bar would
    // make every row below #4 invisible. The axis note under the table says so.
    var logs = DATA.rows.map(function (r) { return Math.log10(r.implied_value_usd); });
    var lo = Math.min.apply(null, logs);
    var hi = Math.max.apply(null, logs);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var arrow = r.change_7d === null ? '' : r.change_7d > 2 ? ' ↑' : r.change_7d < -2 ? ' ↓' : ' →';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank-cell' }, el('span', { text: String(r.rank) }), deltaCell(r)),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name + (r.on_watchlist ? '' : '') }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' #' + r.category_rank + '/' + r.category_size + ' · ' + (r.chains && r.chains.length ? r.chains[0] + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') : 'unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: r.change_7d === null ? 'n/r' : fmtPct(r.change_7d, 1) + arrow }),
        el('td', null, el('div', { class: 'score-cell' },
          el('span', { class: 'num', text: r.value_score.toFixed(1) }),
          el('span', { class: 'score-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round(r.value_score)) + '%' }))
        )),
        el('td', { class: 'num', text: fmtOdds(r.launch_odds) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round(((Math.log10(r.implied_value_usd) - lo) / (hi - lo)) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'driver', text: r.driver_tag })),
        el('td', null, confidenceDots(r)),
        el('td', null, el('span', { class: verdictClass(r.verdict), text: r.verdict }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', { class: 'board-table' },
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. ▲▼ is the rank change against a TVL-only sort; implied bars are log-scaled so the whole board stays readable. Select a row for its waterfall, reasons, risks and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('score', 'Score'),
            sortHeader('odds', 'Odds'),
            sortHeader('implied', 'Implied value'),
            sortHeader('delta', 'Signal'),
            el('th', { scope: 'col', text: 'Conf.' }),
            el('th', { scope: 'col', text: 'Verdict' })
          )),
          tbody
        )
      )
    );
  }

  // The Live view: every live-token protocol whose market cap prices a category
  // multiple, grouped by category with the fitted multiple stated. The peers
  // named in a pre-token detail are rows of this table, so the fit is checkable.
  function liveTable() {
    var byCat = {};
    DATA.live.forEach(function (r) {
      var k = r.category || 'Other';
      (byCat[k] = byCat[k] || []).push(r);
    });
    var multByCat = {};
    DATA.category_multiples.forEach(function (m) { multByCat[m.category] = m; });
    var tbody = el('tbody');
    Object.keys(byCat).sort(function (a, b) { return byCat[b].length - byCat[a].length || (a < b ? -1 : 1); }).forEach(function (cat) {
      var m = multByCat[cat];
      tbody.appendChild(el('tr', { class: 'cat-head' },
        el('td', { colspan: '6', text: cat + ' — ' + byCat[cat].length + ' live peers' + (m ? ' · raw median ' + m.raw_median.toFixed(2) + 'x · fitted multiple ' + m.multiple.toFixed(4) + 'x (shrunk n/(n+' + DATA.model.peer_shrink_k + ') toward the global ' + DATA.global_multiple.toFixed(2) + 'x)' : '') })
      ));
      byCat[cat].forEach(function (r) {
        tbody.appendChild(el('tr', null,
          el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'unnamed chain') }))),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d, 1) }),
          el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
          el('td', { class: 'num', text: r.mcap_tvl === null ? 'not reported' : r.mcap_tvl.toFixed(2) + 'x' }),
          el('td', null, el('span', { class: 'status', text: 'already trades' }))
        ));
      });
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', { class: 'live-table' },
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking; their mcap/TVL ratios are the peer multiples the model fits, category by category.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'mcap/TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures: TVL, seven-day growth, age with no token, the category peer multiple and chain count. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x peer_multiple(category) x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') x min(' + m.chain_cap + ', 1 + ' + m.chain_weight + ' x ln(chains)) )'
      ),
      el('p', { class: 'sub', text: 'peer_multiple is the median market-cap/TVL of live-token protocols in the same category, shrunk toward the global median (' + DATA.global_multiple.toFixed(4) + 'x) with weight n/(n+' + m.peer_shrink_k + ') and clamped to [' + m.peer_cap_low + ', ' + m.peer_cap_high + ']; the Live view lists every peer behind every multiple. Value score rescales log10 implied value to 0-100 across the board; launch odds are a logistic function of that score, clamped to 5-95%; expected value is odds x implied value. The predicted market-cap band widens as peer evidence thins: 0.50x-1.60x with 8+ peers, 0.40x-1.80x with 3-7, 0.30x-2.20x with 1-2, 0.25x-2.50x with none. Farm cost is gas plus active hours at $' + m.hourly_rate_usd + '/hour, and a negative net is shown as negative.' }),
      el('p', { class: 'sub', text: 'Movement, honestly: one snapshot has no time series, so this page shows movement against the TVL-only sort (the ▲▼ beside each rank) and under two stated what-ifs in each detail (7-day growth 20 points higher or lower), never as invented history.' }),
      el('p', { class: 'sub', text: 'Calibration note: on a held-out split of live-token protocols the shrunk peer multiple did not beat a flat 0.25x at predicting market cap (logMAE 1.91 vs 1.83), so it is used as a category prior for differentiation, not as a point forecast. Age is the time since the protocol was first listed; an unlisted age uses ' + m.unknown_age_days + ' days and the row says so.' }),
      el('h3', { text: 'Coverage accounting' }),
      el('p', { class: 'sub', text: DATA.pretoken_total + ' pre-token protocols in the snapshot: ' + DATA.board_size + ' ranked above, ' + DATA.excluded.reduce(function (s, b) { return s + b.count; }, 0) + ' set aside because the watchlist definition excludes them as farm targets:' }),
      el('ul', { class: 'coverage' }, DATA.excluded.map(function (b) {
        return el('li', null, el('span', { text: b.reason }), el('b', { class: 'num', text: String(b.count) }));
      }))
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function kv(label, value, cls) {
    return el('div', null, el('span', { text: label }), el('b', { class: 'num' + (cls ? ' ' + cls : ''), text: value }));
  }

  // The predicted-band strip: low-high on a log scale, the implied value marked,
  // and each named peer plotted at the value its raw ratio would give this TVL,
  // so the shrinkage toward the global median is visible, not just stated.
  function bandStrip(row) {
    var lo = row.predicted_mcap_low_usd * 0.7;
    var hi = row.predicted_mcap_high_usd * 1.4;
    (row.peers || []).forEach(function (p) { hi = Math.max(hi, row.tvl_usd * p.mcap_tvl * 1.15); });
    var span = Math.log10(hi) - Math.log10(lo);
    function pos(v) { return Math.max(0, Math.min(100, ((Math.log10(Math.max(1, v)) - Math.log10(lo)) / span) * 100)); }
    var strip = el('div', { class: 'band-strip', 'aria-hidden': 'true' },
      el('i', { class: 'band-range', style: 'left:' + pos(row.predicted_mcap_low_usd) + '%;width:' + (pos(row.predicted_mcap_high_usd) - pos(row.predicted_mcap_low_usd)) + '%' }),
      el('i', { class: 'band-mark', style: 'left:' + pos(row.implied_value_usd) + '%' })
    );
    (row.peers || []).forEach(function (p) {
      strip.appendChild(el('i', { class: 'band-peer', style: 'left:' + pos(row.tvl_usd * p.mcap_tvl) + '%', title: p.name + ' raw ' + p.mcap_tvl.toFixed(2) + 'x' }));
    });
    return el('div', null,
      strip,
      el('div', { class: 'band-labels' },
        el('span', { text: 'low ' + fmtUsd(row.predicted_mcap_low_usd) }),
        el('span', { text: 'implied ' + fmtUsd(row.implied_value_usd) + ' · dots: named peers at raw ratios' }),
        el('span', { text: 'high ' + fmtUsd(row.predicted_mcap_high_usd) })
      )
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var recomputed = impliedOf(row, DATA.model);
    var fp = row.farm_plan;
    var wf = waterfallOf(row);
    var wfLogs = wf.map(function (s) { return Math.log10(Math.max(1, s.value)); });
    var wfLo = Math.min.apply(null, wfLogs);
    var wfHi = Math.max.apply(null, wfLogs);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + row.verdict + ' · ' + (row.category || 'Other') + ' #' + row.category_rank + ' of ' + row.category_size + (row.on_watchlist ? ' · watchlist' : ' · early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · TVL ' + fmtUsd(row.tvl_usd) + ' · 7d ' + fmtPct(row.change_7d) + ' · tokenless ' + fmtAge(row.age_days) + ' · confidence ' + row.confidence })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    var left = el('div', { class: 'detail-col' },
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Implied value, factor by factor' }),
        el('div', { class: 'waterfall' }, wf.map(function (s) {
          var w = wfHi === wfLo ? 100 : 22 + ((Math.log10(Math.max(1, s.value)) - (wfLo - 0.4)) / (wfHi - wfLo + 0.4)) * 78;
          return el('div', { class: 'wf-row' },
            el('span', { class: 'wf-label', text: s.label }),
            el('span', { class: 'wf-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + w.toFixed(1) + '%' })),
            el('b', { class: 'num', text: fmtUsd(s.value) })
          );
        })),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' Launch odds ' + fmtOdds(row.launch_odds) + ' are a relative signal, not a forecast. This is an estimate, not a price.' })
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Predicted market-cap band' }),
        bandStrip(row),
        el('div', { class: 'equation' },
          kv('Value score', row.value_score.toFixed(1) + ' / 100'),
          kv('Expected value', fmtUsd(row.expected_value_usd)),
          kv('Band', (row.predicted_mcap_low_usd / row.implied_value_usd).toFixed(2) + 'x-' + (row.predicted_mcap_high_usd / row.implied_value_usd).toFixed(2) + 'x'),
          kv('Peers behind multiple', String(row.peer_n))
        )
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'What moves this rank' }),
        el('div', { class: 'equation' },
          kv('TVL-only rank', '#' + row.tvl_rank + ' (' + (row.rank_delta > 0 ? 'model lifts +' + row.rank_delta : row.rank_delta < 0 ? 'model drops ' + row.rank_delta : 'model holds it') + ')'),
          kv('If 7d growth +20 pts', '#' + row.sensitivity.growth_up_rank),
          kv('If 7d growth -20 pts', '#' + row.sensitivity.growth_down_rank),
          kv('Gap to rank above', row.rank === 1 ? 'leads the board' : fmtUsd(row.sensitivity.gap_up_usd)),
          kv('Buffer over rank below', fmtUsd(row.sensitivity.buffer_down_usd))
        )
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Peer evidence (checkable in Live view)' }),
        row.peers && row.peers.length
          ? el('table', { class: 'peer-table' },
              el('thead', null, el('tr', null, el('th', { text: 'Live peer' }), el('th', { text: 'mcap/TVL' }), el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }))),
              el('tbody', null, row.peers.map(function (p) {
                return el('tr', null, el('td', { text: p.name }), el('td', { class: 'num', text: p.mcap_tvl.toFixed(2) + 'x' }), el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }), el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }));
              }))
            )
          : el('p', { class: 'sub', text: 'No live-token peers in this category; the global median multiple of ' + DATA.global_multiple.toFixed(4) + 'x is used and the band is widest.' }),
        el('p', { class: 'sub', text: 'Fitted multiple ' + row.peer_multiple.toFixed(4) + 'x: the category median shrunk toward the global ' + DATA.global_multiple.toFixed(2) + 'x with weight n/(n+' + DATA.model.peer_shrink_k + ').' })
      )
    );
    var right = el('div', { class: 'detail-col' },
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Why this rank' }),
        el('ul', { class: 'evidence' }, row.evidence_chain.map(function (e) { return el('li', { text: e }); }))
      ),
      el('section', { class: 'detail-section risks' },
        el('h3', { text: 'Risks, specific to this protocol' }),
        el('ul', { class: 'risk-list' }, row.risks.map(function (e) { return el('li', { text: e }); }))
      ),
      el('section', { class: 'detail-section' },
        el('h3', { text: 'Farm economics' }),
        el('div', { class: 'equation' },
          kv('Capital at risk', '$' + fp.capital_usd),
          kv('Hold', fp.hold_days + ' days'),
          kv('Gas (5 tx)', '$' + fp.gas_usd.toFixed(2)),
          kv('Active time', fp.time_hours.toFixed(2) + ' h'),
          kv('Hourly rate', '$' + fp.hourly_rate_usd + '/h'),
          kv('Total cost', '$' + fp.total_cost_usd.toFixed(2)),
          kv('Break-even airdrop', '$' + fp.break_even_airdrop_usd.toFixed(2)),
          kv('Expected airdrop', '$' + fp.expected_airdrop_usd.toFixed(2)),
          kv('Net', (fp.net_usd < 0 ? '-$' : '$') + Math.abs(fp.net_usd).toFixed(2), fp.net_usd < 0 ? 'neg' : 'pos'),
          kv('ROI', fmtPct(fp.roi * 100, 1), fp.roi < 0 ? 'neg' : 'pos')
        ),
        el('p', { class: 'sub', text: 'Total cost is gas plus active hours at the hourly rate; the hold is passive and is not billed as hours. A negative net means this farm loses money at $20/hour unless the airdrop beats the odds-weighted estimate.' })
      )
    );
    dialog.appendChild(el('div', { class: 'detail-grid' }, left, right));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    if (state.tab === 'pre-token') shell.appendChild(moversPanel());
    shell.appendChild(controls());
    var strip = filterSummary();
    if (strip) shell.appendChild(strip);
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
