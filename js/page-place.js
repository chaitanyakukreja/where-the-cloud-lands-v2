/* Place page: clustered site map, key numbers, coverage box, cases and rules (where coded), news box, list of sites. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;

  V2.newsItem = function (n) {
    var conf = { high: 'High: names the case, project or site', medium: 'Medium: same place, mentions data centers, close in time to a decision',
      low: 'Low: same place and mentions data centers only' }[n.confidence] || 'Not recorded';
    return '<li class="news-item"><p class="news-head">' + V2.extLink(n.url, n.headline || 'Untitled') + '</p>' +
      '<p class="small muted">' + V2.show(n.outlet) + ' · ' + (V2.isMissing(n.published_date) ? 'date unknown' : esc(n.published_date)) + '</p>' +
      (n.summary_ours ? '<p class="small">Our summary: ' + esc(n.summary_ours) + '</p>' : '') +
      '<p class="small">Match confidence: ' + esc(conf) + '. Why it matched: ' + V2.show(n.match_reason) + '</p></li>';
  };
  // Newest first; items without a date ("date unknown") last.
  V2.sortNews = function (a, b) {
    if (V2.isMissing(a.published_date) !== V2.isMissing(b.published_date)) return V2.isMissing(a.published_date) ? 1 : -1;
    return String(b.published_date || '').localeCompare(String(a.published_date || ''));
  };
  // News matched to a case (target_type "application"), one entry per item.
  V2.newsForCase = function (news, key) {
    var byId = {};
    (news.items || []).forEach(function (n) { byId[n.news_id] = n; });
    var seen = {};
    return (news.matches || []).filter(function (m) {
      if (m.target_type !== 'application' || m.target_id !== key || seen[m.news_id] || !byId[m.news_id]) return false;
      seen[m.news_id] = true; return true;
    }).map(function (m) { return Object.assign({}, byId[m.news_id], m); }).sort(V2.sortNews);
  };
  V2.newsBox = function (items, emptyText, heading) {
    return '<section class="news-box" aria-labelledby="h-news-' + (heading ? 'o' : 'm') + '"><h3 id="h-news-' + (heading ? 'o' : 'm') + '">' + esc(heading || 'News coverage, not an official record') + '</h3>' +
      '<p class="small muted">News coverage, not an official record. We store only the headline, outlet, date, link and a one-sentence summary we wrote ourselves.</p>' +
      (items.length ? '<ul class="plain news-list">' + items.map(V2.newsItem).join('') + '</ul>' : '<p class="missing">' + esc(emptyText) + '</p>') + '</section>';
  };

  function lensParams(st) {
    var q = {};
    if (st.lenses.length) q.lens = st.lenses.join(',');
    if (st.site) q.site = st.site;
    if (st.base === 'plain') q.base = 'plain';
    return q;
  }
  function placeMapOpts(core, pl, sitesFc, params, mode) {
    return {
      mode: mode, core: core, placeFips: pl.place_fips, placeName: pl.place_name, sites: sitesFc, boundary: pl.boundary || null,
      bounds: pl.bbox || V2.bboxOf(sitesFc.features.map(function (f) { return f.geometry; })),
      lenses: (params.get('lens') || '').split(',').filter(Boolean), base: params.get('base'), siteId: params.get('site') || '',
      label: 'Map of data center sites in ' + pl.place_name + '. The site picker above the map and the list of sites on the place page have the same sites.',
      fullHref: function (st) {
        return mode === 'full' ? V2.href('place/' + pl.place_fips) : V2.href('place/' + pl.place_fips + '/map', lensParams(st));
      },
      onState: mode === 'full' ? function (st) {
        // Keep the link shareable without reloading the page (replaceState does not fire "hashchange").
        history.replaceState(null, '', location.pathname + location.search + V2.href('place/' + pl.place_fips + '/map', lensParams(st)));
      } : null
    };
  }

  /* Full-screen map: #/place/<fips>/map?lens=water,energy&site=<site_id>&base=plain */
  V2.renderPlaceMap = function (main, core, fips, params) {
    main.innerHTML = '<p class="muted">Loading…</p>';
    return V2.loadPlace(fips).then(function (r) {
      var pl = r.place, sitesFc = r.sites || V2.fc([]);
      V2.setTitle('Map · ' + pl.place_name + ', ' + pl.state_name);
      main.classList.add('main-full');
      main.innerHTML = V2.breadcrumb([['Start', V2.href('')], [pl.state_name, V2.href('state/' + pl.state_abbr)], [pl.place_name, V2.href('place/' + fips)], ['Map']]) +
        '<h1 class="h-map-full">Map of ' + esc(pl.place_name) + '</h1><div id="full-map"></div>';
      var host = main.querySelector('#full-map');
      V2.lensMap(host, placeMapOpts(core, pl, sitesFc, params, 'full'));
      // The map fills the rest of the window.
      function fit() {
        var el = host.querySelector('.lm-map');
        if (!el || !document.body.contains(el)) { window.removeEventListener('resize', fit); return; }
        var top = el.getBoundingClientRect().top + window.scrollY;
        el.style.height = Math.max(420, window.innerHeight - top - 16) + 'px';
      }
      fit();
      window.addEventListener('resize', fit);
    });
  };

  /* Extra blocks: "part of New York City" on a borough; boroughs, explainer, NYU note and candidate records on the NYC page. */
  function placeExtras(pl) {
    var h = '';
    if (pl.part_of) h += '<p class="notice">' + esc(pl.place_name) + ' is one of the five boroughs of New York City. <a href="' + V2.href('place/' + pl.part_of.place_id) + '">See New York City as one place</a>, with how land-use decisions work there.</p>';
    if ((pl.members || []).length) h += '<h2>The five boroughs</h2><ul class="plain">' + pl.members.map(function (m) {
      return '<li>' + (m.place_file ? '<a href="' + V2.href('place/' + m.place_fips) + '">' + esc(m.place_name) + '</a>' : esc(m.place_name)) + ': ' + V2.plural(m.n_sites, 'mapped site') + '</li>';
    }).join('') + '</ul>';
    (pl.notes || []).forEach(function (n) { h += '<p class="notice">' + esc(n) + '</p>'; });
    var ex = pl.explainer;
    if (ex) h += '<section class="explainer" aria-labelledby="h-explainer"><h2 id="h-explainer">' + esc(ex.title) + '</h2>' +
      ex.paragraphs.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      '<p class="small">Summarised from our explainer <a href="../' + esc(ex.doc_path) + '">' + esc(ex.doc_path) + '</a>. ' + esc(ex.caveat || '') + '</p>' +
      '<h3>Sources of the explainer</h3><ul class="small">' + ex.sources.map(function (s) { return '<li>' + V2.extLink(s.url, s.label) + '</li>'; }).join('') + '</ul></section>';
    var cr = pl.candidate_records;
    if (cr) h += '<section aria-labelledby="h-cand"><h2 id="h-cand">' + esc(cr.heading) + '</h2>' +
      '<p class="small muted">Found by a keyword search of the city’s application lists. None is counted as a data center, none is linked to a mapped site, and none has been checked by a person.</p>' +
      (cr.items.length ? '<div class="table-wrap"><table class="data"><caption class="visually-hidden">' + esc(cr.heading) + '</caption><thead><tr><th scope="col">Record</th><th scope="col">Matched words</th><th scope="col">Status and date</th><th scope="col">Source</th></tr></thead><tbody>' +
        cr.items.map(function (r) {
          return '<tr><th scope="row">' + esc(r.record_name || r.record_id) + '<br><span class="small muted">' + esc(r.record_source) + ' ' + esc(r.record_id || '') + (r.borough ? ' · ' + esc(r.borough) : '') + '</span>' +
            (r.record_text ? '<details class="small"><summary>Description in the record</summary><p>' + esc(r.record_text) + '</p></details>' : '') + '</th>' +
            '<td>' + V2.show(r.match_terms) + '</td><td>' + V2.show(r.record_status) + ' · ' + (V2.isMissing(r.date) ? 'date unknown' : esc(r.date)) + '</td>' +
            '<td class="small">' + V2.sourceLine(r) + (r.record_url ? '<br>' + V2.extLink(r.record_url, 'Decision document (not opened by us)') : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="missing">None found.</p>') + '</section>';
    return h;
  }

  V2.renderPlace = function (main, core, fips, params) {
    main.innerHTML = '<p class="muted">Loading…</p>';
    return Promise.all([V2.loadPlace(fips), V2.loadNews()]).then(function (r) {
      var pl = r[0].place, sitesFc = r[0].sites || V2.fc([]), news = r[1];
      V2.setTitle(pl.place_name + ', ' + pl.state_name);
      var cov = pl.coverage || {};
      var feats = sitesFc.features.slice().sort(function (a, b) {
        return (b.properties.n_decisions || 0) - (a.properties.n_decisions || 0) || String(a.properties.site_name || a.properties.site_id).localeCompare(String(b.properties.site_name || b.properties.site_id));
      });

      var keyNums = (pl.key_numbers || []).map(function (k) { return '<li>' + V2.measure(k) + '</li>'; }).join('');

      var cases = (pl.cases || []).length ? '<ul class="plain case-list">' + pl.cases.map(function (c) {
        return '<li><p class="case-name">' + (c.site_id ? '<a href="' + V2.href('site/' + c.site_id, { s: 'decisions' }) + '">' + esc(c.application_name || c.application_key) + '</a>' : esc(c.application_name || c.application_key)) + '</p>' +
          '<p class="small">Latest step: ' + V2.outcome(c.latest_outcome) + ' · ' + V2.show(c.latest_body) + ' · ' + V2.show(c.latest_date) + ' · ' + V2.plural(c.n_decisions || 0, 'decision') + ' coded' +
          (c.site_id ? '' : ' · <span class="missing">not linked to a mapped site</span>') + '</p>' +
          (function () {
            var cn = V2.newsForCase(news, c.application_key);
            return cn.length ? '<details class="small"><summary>' + V2.plural(cn.length, 'news item') + ' about this case (news coverage, not an official record)</summary>' +
              '<ul class="plain news-list">' + cn.map(V2.newsItem).join('') + '</ul></details>' : '';
          })() + '</li>';
      }).join('') + '</ul>' : (cov.badge === 'decisions_coded' ? '<p class="missing">No cases coded.</p>' : '<p class="missing">Not collected yet. ' + esc(V2.COVERAGE_SENTENCE) + '</p>');

      var rules = (pl.policies || []).length ? '<ul class="plain rule-list">' + pl.policies.slice().sort(function (a, b) {
        return String(b.date_adopted || '').localeCompare(String(a.date_adopted || ''));
      }).map(function (p) {
        return '<li><p class="case-name">' + esc(p.title || p.policy_id) + '</p><p class="small muted">' + esc(V2.label(p.policy_type)) + ' · ' + esc(V2.label(p.status)) + ' · adopted ' + V2.show(p.date_adopted) + '</p>' +
          (p.summary_neutral ? '<p class="small">' + esc(p.summary_neutral) + '</p>' : '') +
          '<p class="small">' + V2.sourceLine({ source_url: p.source_url, source_label: 'Source document' + (p.source_page ? ', p. ' + p.source_page : '') }) + ' ' + V2.verification(p.verification_status, p.coded_by) + '</p>' +
          (p.source_quote ? '<details class="small"><summary>Show the quote from the source</summary><blockquote class="source-quote">' + esc(p.source_quote) + '</blockquote></details>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="missing">' + (cov.badge === 'decisions_coded' ? 'No county-wide rules coded.' : 'Not collected yet.') + '</p>';

      var placeNewsIds = {};
      (news.matches || []).forEach(function (m) { if (m.place_fips === fips) placeNewsIds[m.news_id] = m; });
      var itemsById = {};
      (news.items || []).forEach(function (n) { itemsById[n.news_id] = n; });
      var placeNews = Object.keys(placeNewsIds).map(function (id) { return Object.assign({}, itemsById[id] || {}, placeNewsIds[id]); })
        .filter(function (n) { return n.headline; })
        .sort(V2.sortNews);

      var rows = feats.map(function (f) {
        var p = f.properties;
        var arch = core.archById[p.dc_archetype] || core.archById.unknown || { label: 'Unknown' };
        return '<tr><th scope="row"><a href="' + V2.href('site/' + p.site_id) + '">' + esc(p.site_name || p.site_id) + '</a><br><span class="small muted">' + esc(p.site_id) + '</span></th>' +
          '<td>' + V2.show(p.operator_name) + '</td><td>' + esc(V2.label(p.site_confidence)) + '</td><td>' + esc(arch.label) + '</td>' +
          '<td class="num">' + (V2.isMissing(p.footprint_area_m2) ? V2.noSource() : V2.fmt(p.footprint_area_m2) + ' m²') + '</td>' +
          '<td class="num">' + V2.fmt(p.n_decisions || 0) + '</td></tr>';
      }).join('');

      main.innerHTML = V2.breadcrumb([['Start', V2.href('')], [pl.state_name, V2.href('state/' + pl.state_abbr)], [pl.place_name]]) +
        '<h1>' + esc(pl.place_name) + '</h1><p class="lead">' + V2.badge(cov.badge) + ' · ' + V2.plural(feats.length, 'mapped site') + ' · ' + esc(pl.state_name) + '</p>' +
        '<h2 id="h-map">Map</h2>' +
        '<p class="small muted lm-intro">Violet points are data center sites; numbered circles are groups of nearby sites (click to zoom in). Turn on a lens to add context layers. Click a site, or pick one from the list, to see the distance to the nearest substation, power line, water and school.</p>' +
        '<div id="place-map"></div>' +
        '<section class="coverage-box" aria-labelledby="h-cov"><h2 id="h-cov">What we have collected here</h2><p>' + V2.badge(cov.badge) + '</p>' +
        '<dl class="facts"><dt>We have</dt><dd>' + V2.show(cov.what_we_have) + '</dd><dt>We don’t have</dt><dd>' + V2.show(cov.what_we_dont) + '</dd>' +
        '<dt>Last checked</dt><dd>' + V2.show(cov.checked_at) + '</dd>' +
        ((cov.record_sources || []).length ? '<dt>Records we opened</dt><dd><ul class="plain">' + cov.record_sources.map(function (r) { return '<li>' + V2.extLink(r.url, r.label) + '</li>'; }).join('') + '</ul></dd>' : '') +
        '</dl><p class="small"><strong>' + esc(V2.COVERAGE_SENTENCE) + '</strong></p></section>' +
        placeExtras(pl) +
        '<h2>Key numbers</h2><ul class="measures">' + keyNums + '</ul>' +
        '<div class="two-col"><section aria-labelledby="h-cases"><h2 id="h-cases">Cases (land-use applications)</h2>' + cases + '</section>' +
        '<section aria-labelledby="h-rules"><h2 id="h-rules">Rules for the whole ' + esc(pl.place_kind === 'county' ? 'county' : 'place') + '</h2>' + rules + '</section></div>' +
        '<h2>News about this place</h2>' + V2.newsBox(placeNews, 'No news collected for this place yet.', 'All news matched to ' + pl.place_name) +
        '<h2 id="h-list">List of sites</h2><div class="filters"><label for="site-filter">Filter by name, operator or ID</label><input id="site-filter" type="search" autocomplete="off"></div>' +
        '<p id="site-count" class="small muted" role="status" aria-live="polite"></p>' +
        '<div class="table-wrap"><table class="data" id="site-table"><caption class="visually-hidden">Sites in ' + esc(pl.place_name) + '</caption><thead><tr><th scope="col">Site</th><th scope="col">Operator (as recorded)</th><th scope="col">Site confidence</th><th scope="col">Type</th><th scope="col" class="num">Footprint</th><th scope="col" class="num">Decisions coded</th></tr></thead><tbody>' + rows + '</tbody></table></div>';

      var filter = main.querySelector('#site-filter'), count = main.querySelector('#site-count');
      var trs = Array.prototype.slice.call(main.querySelectorAll('#site-table tbody tr'));
      function applyFilter() {
        var q = filter.value.trim().toLowerCase(), n = 0;
        trs.forEach(function (tr) { var ok = !q || tr.textContent.toLowerCase().indexOf(q) >= 0; tr.hidden = !ok; if (ok) n++; });
        count.textContent = 'Showing ' + n + ' of ' + trs.length + ' sites.';
      }
      filter.addEventListener('input', applyFilter);
      applyFilter();

      V2.lensMap(main.querySelector('#place-map'), placeMapOpts(core, pl, sitesFc, params, 'place'));
    });
  };
})();
