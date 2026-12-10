/* State page: map of county-equivalents shaded by mapped sites per 1,000 km² (area-normalised, so big and small places compare),
   coverage badges, table of sites by place (raw counts too). */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;
  // Light-to-dark violet steps of sites per 1,000 km² (violet = data centers). 0 sites = no fill, outline only.
  var STEPS = [[0.001, '#e9dff1', 'under 1'], [1, '#c7aedc', '1–10'], [10, '#9a6dbf', '10–50'], [50, '#57068C', '50 or more']];

  V2.renderState = function (main, core, abbr) {
    main.innerHTML = '<p class="muted">Loading…</p>';
    return V2.loadState(core, abbr).then(function (res) {
      var reg = res.region, st = res.state;
      V2.setTitle(reg.state_name);
      var head = V2.breadcrumb([['Start', V2.href('')], [reg.state_name]]) + '<h1>' + esc(reg.state_name) + '</h1>';
      if (!st) {
        main.innerHTML = head + '<div class="notice"><p><strong>No sites mapped yet.</strong> ' + esc(reg.phase_a_note || 'The statewide site search has not run yet.') + '</p>' +
          '<p>This does not mean there are no data centers in ' + esc(reg.state_name) + '. It means we have not collected them yet.</p></div>' +
          '<p>Grid operator: ' + V2.show(reg.grid_operator) + '.</p>';
        return;
      }
      var allPlaces = st.places.slice().sort(function (a, b) { return b.n_sites - a.n_sites || a.place_name.localeCompare(b.place_name); });
      var places = allPlaces.filter(function (p) { return p.n_sites > 0 || p.part_of; });
      var empty = allPlaces.filter(function (p) { return !(p.n_sites > 0 || p.part_of); });
      var placeLink = function (p) { return p.place_file ? '<a href="' + V2.href('place/' + p.place_fips) + '">' + esc(p.place_name) + '</a>' : esc(p.place_name); };
      var dens = function (p) { return V2.isMissing(p.density_per_1000km2) ? V2.noSource() : V2.fmt(p.density_per_1000km2, 1); };
      var maxN = Math.max.apply(null, places.map(function (p) { return p.n_sites; }).concat([1]));
      var withShape = {};
      ((res.places && res.places.features) || []).forEach(function (f) { withShape[f.properties.place_fips] = true; });
      var noShape = places.filter(function (p) { return !withShape[p.place_fips]; });

      var chart = '<table class="bar-table"><caption class="visually-hidden">Mapped sites by place</caption>' +
        '<thead><tr><th scope="col">Place</th><th scope="col">Coverage</th><th scope="col" class="num">Mapped sites</th><th scope="col" class="num">Sites per 1,000 km²</th><th scope="col">By site confidence (high · medium · low)</th><th scope="col" class="num">Building footprint</th></tr></thead><tbody>' +
        places.map(function (p) {
          var c = p.n_sites_by_confidence || {};
          var w = function (n) { return (100 * (n || 0) / maxN).toFixed(2) + '%'; };
          return '<tr><th scope="row">' + placeLink(p) + (p.part_of ? ' <span class="small muted">(part of <a href="' + V2.href('place/' + p.part_of.place_id) + '">' + esc(p.part_of.place_name) + '</a>)</span>' : '') +
            (p.place_kind && p.place_kind !== 'county' ? ' <span class="small muted">(' + esc(V2.label(p.place_kind)) + ')</span>' : '') + '</th>' +
            '<td>' + V2.badge(p.coverage && p.coverage.badge) + '</td>' +
            '<td class="num">' + V2.fmt(p.n_sites) + '</td><td class="num">' + dens(p) + '</td>' +
            '<td><span class="bar" aria-hidden="true"><span class="b-high" style="width:' + w(c.high) + '"></span><span class="b-medium" style="width:' + w(c.medium) + '"></span><span class="b-low" style="width:' + w(c.low) + '"></span></span>' +
            '<span class="small">' + V2.fmt(c.high || 0) + ' · ' + V2.fmt(c.medium || 0) + ' · ' + V2.fmt(c.low || 0) + '</span></td>' +
            '<td class="num">' + (V2.isMissing(p.footprint_area_m2_total) ? V2.noSource() : esc(V2.fmtValue(p.footprint_area_m2_total, 'm2'))) + '</td></tr>';
        }).join('') + '</tbody></table>';

      main.innerHTML = head +
        '<p class="lead">' + V2.plural(reg.n_sites, 'mapped data center site') + ' in ' + V2.plural(reg.n_places_with_sites, 'place') +
        (V2.isMissing(st.n_places_total) ? '' : ' (of ' + V2.fmt(st.n_places_total) + ' places in the state)') + '. Grid operator: ' + V2.show(reg.grid_operator) + '.</p>' +
        (st.notes || []).map(function (n) { return '<p class="notice">' + esc(n) + '</p>'; }).join('') +
        '<div class="two-col"><div><h2>Map of places</h2><div id="state-map" class="map map-tall"></div>' +
        '<div class="legend small" aria-hidden="true"><span>Mapped sites per 1,000 km² of land and water:</span>' + STEPS.map(function (s) {
          return '<span><i style="background:' + s[1] + '"></i>' + s[2] + '</span>';
        }).join('') + '<span><i class="none"></i>no site found</span></div>' +
        '<p class="small muted">Shaded by density, not raw counts, so a small city and a large county can be compared. Areas: ' +
        V2.sourceLine(st.area_source || {}) + ', measured in EPSG:5070 (equal-area). The table below gives the raw counts too.</p>' +
        (noShape.length ? '<p class="small muted">No outline yet for: ' + esc(noShape.map(function (p) { return p.place_name; }).join(', ')) + '. They are listed in the table.</p>' : '') +
        '</div><div><h2>How much we have collected</h2>' + V2.coverageLegend() + '</div></div>' +
        ((st.groups || []).length ? '<h2>Cities made of several places</h2><ul class="plain">' + st.groups.map(function (g) {
          return '<li><a href="' + V2.href('place/' + g.place_fips) + '"><strong>' + esc(g.place_name) + '</strong></a> (' + esc(g.member_fips.length) + ' boroughs together) · ' +
            V2.badge(g.coverage && g.coverage.badge) + ' · ' + V2.plural(g.n_sites, 'mapped site') + ' · ' + dens(g) + ' per 1,000 km²</li>';
        }).join('') + '</ul>' : '') +
        '<h2>Sites by place</h2><p class="small muted">Site confidence says how many open sources found the site (high = several agree). Footprint is the area of matched building outlines; sites without outlines are not counted. Sites per 1,000 km² = mapped sites divided by the place’s area (TIGER/Line 2020 outline, including water).</p>' +
        '<div class="table-wrap">' + chart + '</div>' +
        (empty.length ? '<details class="small"><summary>' + V2.plural(empty.length, 'place') + ' where the statewide search found no site</summary><p>' +
          esc(empty.map(function (p) { return p.place_name; }).sort().join(', ')) + '.</p><p>' + esc('This does not mean there is no data center there; open data can miss sites.') + '</p></details>' : '');

      if (res.places && res.places.features && res.places.features.length && window.maplibregl) {
        var byFips = {};
        st.places.forEach(function (p) { byFips[p.place_fips] = p; });
        var data = V2.fc(res.places.features.map(function (f) {
          var p = byFips[f.properties.place_fips] || {};
          return { type: 'Feature', geometry: f.geometry, properties: { place_fips: f.properties.place_fips, place_name: f.properties.place_name,
            n_sites: p.n_sites || 0, density: p.density_per_1000km2 || 0, has_page: p.place_file ? 1 : 0, badge: V2.badgeText(p.coverage && p.coverage.badge) } };
        }));
        var b = V2.bboxOf(data.features.map(function (f) { return f.geometry; }));
        var map = V2.makeMap(main.querySelector('#state-map'), { bounds: b, label: 'Map of ' + reg.state_name + ' places shaded by mapped sites per 1,000 square kilometres. The table below has the same numbers and the raw counts.',
          attribution: ['Sites: OpenStreetMap contributors, Overture Maps Foundation, EPA ECHO'],
          onReady: function (m) {
            m.addSource('places', { type: 'geojson', data: data });
            var fill = ['step', ['get', 'density'], 'rgba(0,0,0,0)'];
            STEPS.forEach(function (s) { fill.push(s[0], s[1]); });
            m.addLayer({ id: 'place-fill', type: 'fill', source: 'places', paint: { 'fill-color': fill, 'fill-opacity': 0.75 } });
            m.addLayer({ id: 'place-line', type: 'line', source: 'places', paint: { 'line-color': '#555', 'line-width': 1 } });
            m.addLayer({ id: 'place-label', type: 'symbol', source: 'places', filter: ['>', ['get', 'n_sites'], 0], layout: { 'text-field': ['concat', ['get', 'place_name'], '\n', ['to-string', ['get', 'n_sites']], ' sites'],
              'text-font': V2.MAP.FONT_B, 'text-size': 12 }, paint: { 'text-color': '#111', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
            var pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
            m.on('mousemove', 'place-fill', function (e) {
              var p = e.features[0].properties;
              m.getCanvas().style.cursor = 'pointer';
              pop.setLngLat(e.lngLat).setHTML('<strong>' + esc(p.place_name) + '</strong><br>' + esc(p.n_sites) + ' mapped sites' +
                (p.n_sites ? '<br>' + esc(V2.fmt(p.density, 1)) + ' per 1,000 km²<br>' + esc(p.badge) : '')).addTo(m);
            });
            m.on('mouseleave', 'place-fill', function () { m.getCanvas().style.cursor = ''; pop.remove(); });
            m.on('click', 'place-fill', function (e) { var p = e.features[0].properties; if (p.has_page) location.hash = V2.href('place/' + p.place_fips); });
          } });
        if (!map) return;
      } else {
        main.querySelector('#state-map').outerHTML = '<p class="notice">No place outlines are available for this state yet. The table below lists every place.</p>';
      }
    });
  };
})();
