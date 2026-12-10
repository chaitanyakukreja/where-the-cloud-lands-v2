/* Compare, Methods & limits, Download. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;

  /* ---------- Compare: places and states side by side ---------- */
  V2.renderCompare = function (main, core, params) {
    V2.setTitle('Compare');
    main.innerHTML = '<p class="muted">Loading…</p>';
    return V2.loadAllStates(core).then(function (all) {
      var places = [];
      all.forEach(function (s) {
        if (!s.state) return;
        (s.state.groups || []).concat(s.state.places).forEach(function (p) {
          if (p.place_file) places.push(Object.assign({ state_name: s.state.state_name, state_abbr: s.state.state_abbr }, p));
        });
      });
      var byFips = {};
      places.forEach(function (p) { byFips[p.place_fips] = p; });
      var picked = (params.get('places') || '').split(',').filter(function (f) { return byFips[f]; });
      if (!picked.length) picked = places.slice().sort(function (a, b) { return b.n_sites - a.n_sites; }).slice(0, 2).map(function (p) { return p.place_fips; });
      while (picked.length < 3) picked.push('');

      function select(i) {
        return '<label>Place ' + (i + 1) + (i === 2 ? ' (optional)' : '') + '<select data-i="' + i + '"><option value="">(none)</option>' +
          places.map(function (p) { return '<option value="' + esc(p.place_fips) + '"' + (picked[i] === p.place_fips ? ' selected' : '') + '>' + esc(p.place_name + ', ' + p.state_name) + '</option>'; }).join('') +
          '</select></label>';
      }
      var cols = picked.filter(Boolean).map(function (f) { return byFips[f]; });
      var numOr = function (v, digits, unit) { return V2.isMissing(v) ? V2.noSource() : esc(unit ? V2.fmtValue(v, unit) : V2.fmt(v, digits)); };
      var rowsDef = [
        ['State', function (p) { return esc(p.state_name); }],
        ['Local records', function (p) { return V2.badge(p.coverage && p.coverage.badge); }],
        ['Mapped sites', function (p) { return V2.fmt(p.n_sites); }],
        ['Sites per 1,000 km²', function (p) { return numOr(p.density_per_1000km2, 1) + (V2.isMissing(p.area_km2) ? '' : '<br><span class="small muted">area ' + esc(V2.fmt(p.area_km2)) + ' km²</span>'); }],
        ['Median building footprint per site', function (p) { return numOr(p.median_footprint_area_m2, 0, 'm2') + (p.n_with_footprint ? '<br><span class="small muted">over ' + V2.plural(p.n_with_footprint, 'site') + ' with outlines</span>' : ''); }],
        ['Median distance to the nearest mapped substation', function (p) { return numOr(p.median_substation_m, 0, 'm') + (p.n_with_substation ? '<br><span class="small muted">over ' + V2.plural(p.n_with_substation, 'site') + '</span>' : ''); }],
        ['High / medium / low confidence', function (p) { var c = p.n_sites_by_confidence || {}; return V2.fmt(c.high || 0) + ' / ' + V2.fmt(c.medium || 0) + ' / ' + V2.fmt(c.low || 0); }],
        ['Building footprint of mapped sites', function (p) { return V2.isMissing(p.footprint_area_m2_total) ? V2.noSource() : esc(V2.fmtValue(p.footprint_area_m2_total, 'm2')) + (p.footprint_area_note ? '<br><span class="small muted">' + esc(p.footprint_area_note) + '</span>' : ''); }],
        ['Local decisions coded', function (p) { return p.coverage && p.coverage.badge === 'decisions_coded' ? V2.fmt(p.n_decisions) : '<span class="missing">Not collected yet</span>'; }],
        ['Rules for the whole place', function (p) { return p.coverage && p.coverage.badge === 'decisions_coded' ? V2.fmt(p.n_policies) : '<span class="missing">Not collected yet</span>'; }],
        ['News items matched', function (p) { return V2.fmt(p.n_news || 0); }],
        ['Measured in', function (p) { return V2.show(p.measure_crs); }]
      ];
      var placeTable = cols.length ? '<div class="table-wrap"><table class="data compare"><caption class="visually-hidden">Selected places side by side</caption><thead><tr><th scope="col">Measure</th>' +
        cols.map(function (p) { return '<th scope="col"><a href="' + V2.href('place/' + p.place_fips) + '">' + esc(p.place_name) + '</a></th>'; }).join('') + '</tr></thead><tbody>' +
        rowsDef.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th>' + cols.map(function (p) { return '<td>' + r[1](p) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table></div>' : '<p class="missing">Choose at least one place.</p>';
      var srcNote = '<p class="small muted">Sources: ' + esc((all[0] && all[0].state && all[0].state.stats_source) || 'not recorded') + ' Medians use only sites that have the number; “No source” means no site in the place has it (for New York, OpenStreetMap power data is missing).</p>';

      var stateTable = '<div class="table-wrap"><table class="data"><caption class="visually-hidden">States side by side</caption><thead><tr><th scope="col">State</th><th scope="col" class="num">Mapped sites</th><th scope="col" class="num">Sites per 1,000 km²</th><th scope="col" class="num">Median footprint</th><th scope="col" class="num">Median distance to substation</th><th scope="col" class="num">Places with sites</th><th scope="col" class="num">Places with coded decisions</th><th scope="col">Statewide site search</th><th scope="col">Grid operator</th></tr></thead><tbody>' +
        core.regions.map(function (r) {
          return '<tr><th scope="row"><a href="' + V2.href('state/' + r.state_abbr) + '">' + esc(r.state_name) + '</a></th><td class="num">' + V2.fmt(r.n_sites) + '</td><td class="num">' + numOr((r.stats || {}).density_per_1000km2, 2) + '</td><td class="num">' + numOr((r.stats || {}).median_footprint_area_m2, 0, 'm2') + '</td><td class="num">' + numOr((r.stats || {}).median_substation_m, 0, 'm') + '</td><td class="num">' + V2.fmt(r.n_places_with_sites) + '</td><td class="num">' + V2.fmt(r.n_places_coded) + '</td>' +
            '<td>' + esc({ done: 'Done', partial: 'Partly done', not_started: 'Not started' }[r.phase_a_status] || V2.MISSING) + (r.phase_a_note ? '<br><span class="small muted">' + esc(r.phase_a_note) + '</span>' : '') + '</td><td>' + V2.show(r.grid_operator) + '</td></tr>';
        }).join('') + '</tbody></table></div>';

      main.innerHTML = V2.breadcrumb([['Start', V2.href('')], ['Compare']]) + '<h1>Compare places and states</h1>' +
        '<p class="lead">Numbers are only comparable where we collected the same things. Check the “Local records” row first: ' + esc(V2.COVERAGE_SENTENCE) + '</p>' +
        '<h2>Places side by side</h2><div class="filters">' + [0, 1, 2].map(select).join('') + '</div>' + placeTable + srcNote +
        '<h2>States side by side</h2><p class="small muted">State totals depend on how far the statewide site search has got.</p>' + stateTable + srcNote;

      Array.prototype.forEach.call(main.querySelectorAll('select[data-i]'), function (sel) {
        sel.addEventListener('change', function () {
          var vals = Array.prototype.map.call(main.querySelectorAll('select[data-i]'), function (x) { return x.value; }).filter(Boolean);
          V2.keepFocus = 'select[data-i="' + sel.getAttribute('data-i') + '"]';
          location.hash = V2.href('compare', vals.length ? { places: vals.join(',') } : null);
        });
      });
    });
  };

  /* ---------- Methods & limits ---------- */
  V2.renderMethods = function (main, core, params) {
    V2.setTitle('Methods & limits');
    var a = core.archetypes || {};
    var types = '<table class="data"><caption class="visually-hidden">The six archetypes</caption><thead><tr><th scope="col">Type</th><th scope="col">Typical purpose (our definition)</th><th scope="col">What this type typically involves for water</th></tr></thead><tbody>' +
      (a.archetypes || []).map(function (x) {
        var notes = (x.typically_involves || []).map(function (t) {
          var has = V2.safeUrl(t.source_url) || !V2.isMissing(t.source_label);
          return has ? esc(t.text) + '<br><span class="small">' + V2.sourceLine(t) + '</span>' : V2.noSource();
        }).join('<br>');
        return '<tr><th scope="row">' + esc(x.label) + '</th><td>' + esc(x.purpose) + '</td><td>' + (notes || V2.noSource()) + '</td></tr>';
      }).join('') + '</tbody></table>';
    var sources = (core.meta.sources || []).map(function (s) {
      return '<li>' + esc(s.name || s.id) + (s.url ? ' · ' + V2.extLink(s.url, 'link') : '') + (s.retrieved_at ? ' · retrieved ' + esc(String(s.retrieved_at).slice(0, 10)) : '') + (s.license ? '<br><span class="small muted">License: ' + esc(s.license) + '</span>' : '') + '</li>';
    }).join('');
    main.innerHTML = V2.breadcrumb([['Start', V2.href('')], ['Methods & limits']]) + '<h1>Methods &amp; limits</h1>' +
      '<section id="sec-status" tabindex="-1"><h2>Status</h2><p>This is a draft student research project (NYU CUSP). Local decisions were coded by an AI agent from county documents and have not yet been checked by a person. Every item links to its source so it can be checked.</p></section>' +
      '<section id="sec-sites" tabindex="-1"><h2>Where the sites come from</h2><p>Candidate sites are found in open data: OpenStreetMap, Overture Maps and EPA ECHO facility records. Records that point to the same place are merged into one site. <strong>Site confidence</strong> is high when several sources agree and low when only one source found it; low-confidence sites may not be data centers.</p></section>' +
      '<section id="sec-types" tabindex="-1"><h2>The six types (archetypes)</h2><p>' + esc(a.framing || '') + ' A site gets a type only from evidence: the operator named in a source, the operator’s own description, or county documents and permits. Size is a weak hint only. Without evidence the type is <strong>Unknown</strong>. Cryptocurrency mining sites are labelled “not one of the six archetypes”.</p>' + types +
      '<p class="small muted">The water column describes each type in general; it is never a measurement of a particular site. Where no source has been opened for a statement, it shows “No source”.</p></section>' +
      '<section id="sec-coverage" tabindex="-1"><h2>What we collected where</h2>' + V2.coverageLegend() + '</section>' +
      '<section id="sec-measuring" tabindex="-1"><h2>Measuring</h2><p>Maps on the web use longitude and latitude, which cannot be measured in metres directly. Each measured number says which flat grid (projection) it was measured in. The Loudoun pilot measured everything in UTM zone 18N (EPSG:32618). The statewide sites (version 2) are measured with areas in an equal-area grid for both states (EPSG:5070) and distances in each site’s own UTM zone (EPSG:32617, 32618 or 32619). County areas for “sites per 1,000 km²” are measured in EPSG:5070 from the Census TIGER/Line 2020 outlines.</p>' +
      '<p>Distances are straight lines from the site’s buildings (or its point, when no buildings were matched) to the nearest mapped feature, rounded to 10 m. A short distance to a power line does not mean the site is connected to it.</p></section>' +
      '<section id="sec-sources-rule" tabindex="-1"><h2>“No source” and “how sure”</h2><p>Every number shows its source and a short note on how sure we are. When we have no source for something, the page says <strong>No source</strong> instead of showing a number or a claim (decision D-42). We never fill gaps with estimates.</p></section>' +
      '<section id="sec-news" tabindex="-1"><h2>News</h2><p>News is shown in its own box, labelled “News coverage, not an official record”. We store only the headline, outlet, date, link and a one-sentence summary we wrote ourselves. Each match has a confidence: high (names the case, project or site), medium (same place, mentions data centers, within 30 days of a decision) or low (same place and data centers only; shown only on the place page).</p></section>' +
      '<section id="sec-limits" tabindex="-1"><h2>Limits</h2><ul class="limits"><li>Open map data misses some data centers and includes some buildings that are not data centers.</li><li>Only some places have coded local decisions; elsewhere, missing decisions mean “not collected yet”.</li><li>Population near a site is an estimate that assumes people are spread evenly within each Census block group.</li><li>There is no free source that measures data center noise or site-level water use; we say so rather than use a stand-in.</li><li>Coded records are unverified until a person checks them.</li></ul></section>' +
      '<section id="sec-privacy" tabindex="-1"><h2>Privacy and neutral language</h2><p>We do not store names of private individuals who spoke at public meetings; only counts, topics, and organizations. Outcomes are shown with text and grey shapes, never green or red, so no outcome looks “good” or “bad”.</p></section>' +
      '<section id="sec-src" tabindex="-1"><h2>Data sources in this release</h2>' + (sources ? '<ul>' + sources + '</ul>' : '<p class="missing">Not listed in this release.</p>') +
      '<p class="small muted">Basemap: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors.</p></section>';
    var want = params.get('s');
    if (want) setTimeout(function () { V2.scrollToSection(main, want); }, 0);
  };

  /* ---------- Download ---------- */
  V2.renderDownload = function (main, core) {
    V2.setTitle('Download');
    var dl = core.meta.downloads || [];
    var files = [['regions.json', 'States and their totals'], ['archetypes.json', 'The six types'], ['news.json', 'News items and how they were matched'], ['meta.json', 'Release date and sources']]
      .concat(core.regions.filter(function (r) { return r.file; }).map(function (r) { return [r.file, r.state_name + ': places and coverage']; }));
    main.innerHTML = V2.breadcrumb([['Start', V2.href('')], ['Download']]) + '<h1>Download</h1>' +
      '<p class="lead">All data shown on this website can be downloaded. Missing values are empty (null) in the files and shown as “No source” on the pages.</p>' +
      '<h2>Tables</h2>' + (dl.length ? '<ul>' + dl.map(function (d) {
        return '<li><a href="' + esc(V2.dataUrl(d.path)) + '" download>' + esc(d.label) + '</a>' + (V2.isMissing(d.rows) ? '' : ' <span class="small muted">(' + V2.plural(d.rows, 'row') + ')</span>') + '</li>';
      }).join('') + '</ul>' : '<p class="missing">No tables exported in this release.</p>') +
      '<h2>Website data files (JSON)</h2><ul>' + files.map(function (f) { return '<li><a href="' + esc(V2.dataUrl(f[0])) + '">' + esc(f[0]) + '</a>: ' + esc(f[1]) + '</li>'; }).join('') + '</ul>' +
      '<p class="small">Each place page and site page also has its own file (<code>places/&lt;code&gt;.json</code>, <code>sites/&lt;site ID&gt;.json</code>).</p>' +
      '<h2>How to cite</h2><p class="cite">Where the Cloud Lands (draft, ' + esc(String(core.meta.generated_at || '').slice(0, 10) || 'date not recorded') + '). Student research project, NYU CUSP.</p>' +
      '<p class="small muted">Data from OpenStreetMap is © OpenStreetMap contributors, available under the Open Database License (ODbL).</p>';
  };
})();
