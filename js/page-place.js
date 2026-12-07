/* Place page: clustered site map, key numbers, coverage box, cases and rules (where coded), news box, list of sites. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;

  V2.newsItem = function (n) {
    var conf = { high: 'High: names the case, project or site', medium: 'Medium: same place, mentions data centers, close in time to a decision',
      low: 'Low: same place and mentions data centers only' }[n.confidence] || 'Not recorded';
    return '<li class="news-item"><p class="news-head">' + V2.extLink(n.url, n.headline || 'Untitled') + '</p>' +
      '<p class="small muted">' + V2.show(n.outlet) + ' · ' + V2.show(n.published_date) + '</p>' +
      (n.summary_ours ? '<p class="small">Our summary: ' + esc(n.summary_ours) + '</p>' : '') +
      '<p class="small">Match confidence: ' + esc(conf) + '. Why it matched: ' + V2.show(n.match_reason) + '</p></li>';
  };
  V2.newsBox = function (items, emptyText, heading) {
    return '<section class="news-box" aria-labelledby="h-news-' + (heading ? 'o' : 'm') + '"><h3 id="h-news-' + (heading ? 'o' : 'm') + '">' + esc(heading || 'News coverage, not an official record') + '</h3>' +
      '<p class="small muted">News coverage, not an official record. We store only the headline, outlet, date, link and a one-sentence summary we wrote ourselves.</p>' +
      (items.length ? '<ul class="plain news-list">' + items.map(V2.newsItem).join('') + '</ul>' : '<p class="missing">' + esc(emptyText) + '</p>') + '</section>';
  };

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
          (c.site_id ? '' : ' · <span class="missing">not linked to a mapped site</span>') + '</p></li>';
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
        .sort(function (a, b) { return String(b.published_date).localeCompare(String(a.published_date)); });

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
        '<div class="two-col wide-left"><div><h2 id="h-map">Map of sites</h2>' +
        '<p class="small muted">Numbered circles are groups of nearby sites; click one to zoom in. Click a single point to open its site page. Every site is also in the list below the map.</p>' +
        '<div id="place-map" class="map map-tall"></div></div>' +
        '<div><section class="coverage-box" aria-labelledby="h-cov"><h2 id="h-cov">What we have collected here</h2><p>' + V2.badge(cov.badge) + '</p>' +
        '<dl class="facts"><dt>We have</dt><dd>' + V2.show(cov.what_we_have) + '</dd><dt>We don’t have</dt><dd>' + V2.show(cov.what_we_dont) + '</dd>' +
        '<dt>Last checked</dt><dd>' + V2.show(cov.checked_at) + '</dd></dl><p class="small"><strong>' + esc(V2.COVERAGE_SENTENCE) + '</strong></p></section></div></div>' +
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

      if (window.maplibregl) {
        var b = pl.bbox || V2.bboxOf(feats.map(function (f) { return f.geometry; }));
        V2.makeMap(main.querySelector('#place-map'), { bounds: b, cooperative: false,
          label: 'Map of mapped data center sites in ' + pl.place_name + '. The list of sites below has the same sites.',
          attribution: ['Sites: OpenStreetMap contributors, Overture Maps Foundation, EPA ECHO'],
          onReady: function (m) {
            if (pl.boundary) {
              m.addSource('boundary', { type: 'geojson', data: { type: 'Feature', geometry: pl.boundary, properties: {} } });
              m.addLayer({ id: 'boundary-line', type: 'line', source: 'boundary', paint: { 'line-color': '#555', 'line-width': 1.5, 'line-dasharray': [3, 2] } });
            }
            V2.addSiteLayers(m, sitesFc, function (p) { location.hash = V2.href('site/' + p.site_id); });
          } });
      }
    });
  };
})();
