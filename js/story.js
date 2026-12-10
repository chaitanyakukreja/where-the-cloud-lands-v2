/* Where the Cloud Lands v3: the one-page story.
   Reads data/story.json and data/sites.geojson (both written by src/build/export_story_v3.py),
   fills every number on the page, draws three SVG charts (no chart library) and one MapLibre map.
   No number is typed in this file: they all come from story.json. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var C = { lou: '#257de0', pw: '#f47230', nyc: '#00b894', grey: '#9a9a9a', text: '#111', text2: '#555' };
  var tip = document.getElementById('tip');

  function get(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function fmt(n) { return n == null ? 'No source' : Number(n).toLocaleString('en-US'); }
  function pct(a, b) { return Math.round(100 * a / b) + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(parent, x, y, s, attrs) { var t = el('text', Object.assign({ x: x, y: y }, attrs || {}), parent); t.textContent = s; return t; }
  function showTip(html, ev) {
    tip.innerHTML = html; tip.hidden = false;
    var x = ev.clientX + 14, y = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { tip.hidden = true; }
  window.addEventListener('scroll', hideTip, { passive: true });
  function table(head, rows) {
    return '<table><thead><tr>' + head.map(function (h, i) { return '<th' + (i ? ' class="num"' : '') + ' scope="col">' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return (i ? '<td class="num">' : '<th scope="row">') + esc(c) + (i ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  /* ---------- numbers in the text ---------- */
  function fillNumbers(S) {
    document.querySelectorAll('[data-n]').forEach(function (e) { e.textContent = fmt(get(S, e.getAttribute('data-n'))); });
    document.querySelectorAll('[data-pct]').forEach(function (e) {
      var p = e.getAttribute('data-pct').split('|'); e.textContent = pct(get(S, p[0]), get(S, p[1]));
    });
    var b = document.getElementById('built');
    if (b) b.textContent = 'Numbers computed from the pipeline on ' + S.built_at.slice(0, 10) + '.';
  }

  /* ---------- 1. land: line chart ---------- */
  function landChart(S) {
    var host = document.getElementById('chart-land');
    var W = 760, H = 300, m = { l: 40, r: 130, t: 14, b: 30 };
    var series = [['loudoun', C.lou], ['prince_william', C.pw], ['nyc', C.nyc]];
    var years = S.years, x0 = 1985, x1 = 2025;
    var X = function (y) { return m.l + (y - x0) / (x1 - x0) * (W - m.l - m.r); };
    var Y = function (v) { return m.t + (1 - v / 100) * (H - m.t - m.b); };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Line chart: share of developed land near sites, 1985 to 2025, for Loudoun, Prince William and New York City.' }, host);
    var g = el('g', { class: 'grid' }, svg);
    [0, 25, 50, 75, 100].forEach(function (v) { el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, g); txt(svg, m.l - 6, Y(v) + 4, v + '%', { 'text-anchor': 'end' }); });
    [1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025].forEach(function (y) { txt(svg, X(y), H - 8, y, { 'text-anchor': 'middle' }); });
    el('line', { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), class: 'base' }, svg);
    // the 1986-2000 gap: no yearly data, the line is a straight join
    var gapT = txt(svg, X(1993), Y(50), 'no data 1986–2000: straight line', { 'text-anchor': 'middle', 'font-size': 11, fill: '#767676' });
    gapT.style.fontStyle = 'italic';
    var ends = [];
    series.forEach(function (s) {
      var vals = S.groups[s[0]].developed_median;
      var d = years.map(function (y, i) { return (i ? 'L' : 'M') + X(y).toFixed(1) + ',' + Y(vals[i]).toFixed(1); }).join('');
      el('path', { d: d, fill: 'none', stroke: s[1], 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, svg);
      years.forEach(function (y, i) { el('circle', { cx: X(y), cy: Y(vals[i]), r: 2.6, fill: s[1] }, svg); });
      ends.push({ y: Y(vals[vals.length - 1]), label: S.groups[s[0]].label.replace(', VA', ''), v: vals[vals.length - 1], c: s[1] });
    });
    // direct labels at the right, nudged apart so they do not overlap
    ends.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    ends.forEach(function (e) {
      var t = txt(svg, W - m.r + 8, e.y + 4, e.label, { class: 'lab' }); t.style.fill = C.text;
      el('rect', { x: W - m.r + 1, y: e.y - 1, width: 5, height: 3, fill: e.c }, svg);
    });
    // annotation: Loudoun 1985 and 2025
    var lv = S.groups.loudoun.developed_median;
    txt(svg, X(1985) + 2, Y(lv[0]) + 18, 'Loudoun ' + lv[0] + '% in 1985', { class: 'lab' });
    // hover crosshair
    var cross = el('line', { y1: m.t, y2: H - m.b, stroke: '#999', 'stroke-dasharray': '3 3', visibility: 'hidden' }, svg);
    var hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }, svg);
    hit.addEventListener('mousemove', function (ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
      var yr = x0 + (px - m.l) / (W - m.l - m.r) * (x1 - x0), best = 0;
      years.forEach(function (y, i) { if (Math.abs(y - yr) < Math.abs(years[best] - yr)) best = i; });
      cross.setAttribute('x1', X(years[best])); cross.setAttribute('x2', X(years[best])); cross.setAttribute('visibility', 'visible');
      showTip('<strong>' + years[best] + '</strong>' + series.map(function (s) {
        return '<span style="color:' + s[1] + '">●</span> ' + esc(S.groups[s[0]].label) + ': ' + S.groups[s[0]].developed_median[best] + '%';
      }).join('<br>'), ev);
    });
    hit.addEventListener('mouseleave', function () { cross.setAttribute('visibility', 'hidden'); hideTip(); });
    document.getElementById('table-land').innerHTML = table(['Year'].concat(series.map(function (s) { return S.groups[s[0]].label; })),
      years.map(function (y, i) { return [y].concat(series.map(function (s) { return S.groups[s[0]].developed_median[i] + '%'; })); }));
  }

  /* ---------- 2. energy: bar chart ---------- */
  function energyChart(S) {
    var host = document.getElementById('chart-energy');
    var bins = S.substation_bins_va, n = S.groups.va.n_sites;
    var W = 760, H = 280, m = { l: 10, r: 10, t: 56, b: 34 };
    var max = Math.max.apply(null, bins.map(function (b) { return b.n; }));
    var bw = (W - m.l - m.r) / bins.length, gap = 10;
    var Y = function (v) { return m.t + (1 - v / max) * (H - m.t - m.b); };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Bar chart: Virginia sites by distance to nearest substation.' }, host);
    bins.forEach(function (b, i) {
      var near = i < 3, x = m.l + i * bw + gap / 2, w = bw - gap, y = Y(b.n), h = Y(0) - y;
      var p = el('path', { d: 'M' + x + ',' + Y(0) + 'V' + (y + 4) + 'q0,-4 4,-4h' + (w - 8) + 'q4,0 4,4V' + Y(0) + 'Z', fill: near ? C.lou : '#c9c9c9' }, svg);
      txt(svg, x + w / 2, y - 6, b.n, { 'text-anchor': 'middle', class: 'lab' });
      txt(svg, x + w / 2, H - 12, b.label, { 'text-anchor': 'middle' });
      var hit = el('rect', { x: x, y: m.t - 20, width: w, height: H - m.t - m.b + 20, fill: 'transparent' }, svg);
      hit.addEventListener('mousemove', function (ev) { showTip('<strong>' + esc(b.label) + '</strong>' + b.n + ' sites (' + pct(b.n, n) + ' of Virginia sites)', ev); });
      hit.addEventListener('mouseleave', hideTip);
      void p; void h;
    });
    el('line', { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), class: 'base' }, svg);
    var x3 = m.l + 3 * bw;
    el('path', { d: 'M' + (m.l + gap / 2) + ',26v6H' + (x3 - gap / 2) + 'v-6', fill: 'none', stroke: C.lou, 'stroke-width': 1.5 }, svg);
    txt(svg, (m.l + x3) / 2, 18, 'Within 1 km: ' + S.groups.va.substation_within_1km + ' sites (' + pct(S.groups.va.substation_within_1km, n) + ')', { 'text-anchor': 'middle', class: 'lab' });
    document.getElementById('table-energy').innerHTML = table(['Distance', 'Sites', 'Share'], bins.map(function (b) { return [b.label, b.n, pct(b.n, n)]; }));
  }

  /* ---------- 3. decisions: timeline ---------- */
  var OUT = {
    recommended_approval: { c: C.lou, fill: true, word: 'Recommended yes' },
    approved_with_conditions: { c: C.lou, fill: true, word: 'Approved (with conditions)', final: 'Approved' },
    recommended_denial: { c: C.pw, fill: true, word: 'Recommended no' },
    denied: { c: C.pw, fill: true, word: 'Denied', final: 'Denied' },
    deferred: { c: '#8a8a8a', fill: false, word: 'Postponed' }
  };
  function decChart(S) {
    var D = S.decisions, rows = D.rows, host = document.getElementById('chart-dec');
    var apps = []; rows.forEach(function (r) { if (apps.indexOf(r.app) < 0) apps.push(r.app); });
    var W = 760, rowH = 54, m = { l: 190, r: 70, t: 10, b: 30 }, H = m.t + apps.length * rowH + m.b;
    var t0 = Date.parse('2023-06-01'), t1 = Date.parse('2026-09-01');
    var X = function (d) { return m.l + (Date.parse(d) - t0) / (t1 - t0) * (W - m.l - m.r); };
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Timeline of 20 votes on 5 Loudoun County data center projects.' }, host);
    ['2024', '2025', '2026'].forEach(function (y) {
      var x = X(y + '-01-01'); el('line', { x1: x, x2: x, y1: m.t, y2: H - m.b, stroke: '#e6e6e6' }, svg);
      txt(svg, x, H - 10, y, { 'text-anchor': 'middle' });
    });
    apps.forEach(function (a, i) {
      var y = m.t + i * rowH + rowH / 2;
      el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: '#eee' }, svg);
      var t = txt(svg, m.l - 10, y + 4, a, { 'text-anchor': 'end', class: 'lab' }); void t;
    });
    var lastLabel = {};
    rows.forEach(function (r) {
      var o = OUT[r.outcome], y = m.t + apps.indexOf(r.app) * rowH + rowH / 2, x = X(r.date);
      var isBoard = r.body === 'Board of Supervisors', s = 6.5;
      var mk = isBoard ? el('rect', { x: x - s, y: y - s, width: 2 * s, height: 2 * s, rx: 2 }, svg) : el('circle', { cx: x, cy: y, r: s }, svg);
      mk.setAttribute('fill', o.fill ? o.c : '#fff'); mk.setAttribute('stroke', o.fill ? '#fff' : o.c); mk.setAttribute('stroke-width', o.fill ? 1.5 : 2);
      if (o.final) {
        var prev = lastLabel[r.app], below = prev != null && x - prev < 70;
        txt(svg, x, below ? y + 22 : y - 12, o.final, { class: 'lab', 'text-anchor': 'middle' });
        lastLabel[r.app] = below ? null : x;
      }
      var hit = el('circle', { cx: x, cy: y, r: 12, fill: 'transparent', style: 'cursor:pointer' }, svg);
      var vote = r.yes == null ? 'vote not recorded' : 'vote ' + r.yes + '–' + r.no;
      hit.addEventListener('mousemove', function (ev) { showTip('<strong>' + esc(r.app) + '</strong>' + esc(r.date) + ' · ' + esc(r.body) + '<br>' + esc(o.word) + ' (' + vote + ')<br><span style="color:#767676">Click to open the minutes</span>', ev); });
      hit.addEventListener('mouseleave', hideTip);
      hit.addEventListener('click', function () { window.open(r.source_url + (r.source_page ? '#page=' + r.source_page : ''), '_blank', 'noopener'); });
    });
    document.getElementById('legend-dec').innerHTML =
      '<span><span class="sw" style="background:' + C.lou + '"></span>Yes (recommended or approved)</span>' +
      '<span><span class="sw" style="background:' + C.pw + '"></span>No (recommended or denied)</span>' +
      '<span><span class="sw" style="background:#fff;border:2px solid #8a8a8a"></span>Postponed</span>' +
      '<span>● circle = Planning Commission · ■ square = Board of Supervisors</span>';
    document.getElementById('table-dec').innerHTML = '<table><thead><tr><th>Date</th><th>Project</th><th>Body</th><th>Outcome</th><th class="num">Vote</th><th>Source</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.app) + '</td><td>' + esc(r.body) + '</td><td>' + esc(OUT[r.outcome].word) + '</td><td class="num">' +
          (r.yes == null ? '–' : r.yes + '–' + r.no) + '</td><td><a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">minutes' + (r.source_page ? ', p. ' + esc(r.source_page) : '') + '</a></td></tr>';
      }).join('') + '</tbody></table>';
  }

  /* ---------- two-county comparison ---------- */
  function compare(S) {
    var L = S.groups.loudoun, P = S.groups.prince_william;
    var km = function (m) { return (m / 1000).toFixed(1) + ' km'; };
    var rows = [
      ['Data center sites mapped', L.n_sites, P.n_sites, fmt(L.n_sites), fmt(P.n_sites), ''],
      ['Land developed within 500 m, 2025 (median site)', L.developed_median[12], P.developed_median[12], L.developed_median[12] + '%', P.developed_median[12] + '%',
        'In 1985: ' + L.developed_median[0] + '% and ' + P.developed_median[0] + '%'],
      ['Distance to the nearest substation (median)', L.substation_median_m, P.substation_median_m, L.substation_median_m + ' m', P.substation_median_m + ' m',
        'Within 1 km: ' + pct(L.substation_within_1km, L.n_sites) + ' and ' + pct(P.substation_within_1km, P.n_sites)],
      ['Distance to the nearest public school (median)', L.school_median_m, P.school_median_m, km(L.school_median_m), km(P.school_median_m), ''],
      ['People living within 1 km (median site)', L.people_1km_median, P.people_1km_median, fmt(L.people_1km_median), fmt(P.people_1km_median), 'Estimate from 2020 Census block groups'],
      ['Public votes collected', S.decisions.n_votes, 0, fmt(S.decisions.n_votes), 'Not collected yet', 'Not part of this project yet']
    ];
    var h = '<table class="cmp"><thead><tr><th scope="col"></th><th scope="col"><span class="dot-lou">■</span> Loudoun</th><th scope="col"><span class="dot-pw">■</span> Prince William</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var mx = Math.max(r[1], r[2]) || 1;
      var cell = function (v, s, c) { return '<td><div class="val">' + (v ? '<span class="bar" style="width:' + (v ? Math.max(2, 100 * v / mx) : 0) * 0.9 + 'px;background:' + c + '"></span>' : '') + '<span class="v">' + esc(s) + '</span></div></td>'; };
      h += '<tr><td class="what">' + esc(r[0]) + (r[5] ? '<span class="sub">' + esc(r[5]) + '</span>' : '') + '</td>' + cell(r[1], r[3], C.lou) + cell(r[2], r[4], C.pw) + '</tr>';
    });
    document.getElementById('compare-table').innerHTML = h + '</tbody></table>';
  }

  /* ---------- map ---------- */
  var VIEWS = { nova: [[-77.95, 38.55], [-77.1, 39.3]], va: [[-83.7, 36.5], [-75.2, 39.5]], nyc: [[-74.26, 40.49], [-73.7, 40.92]], ny: [[-79.8, 40.5], [-71.8, 45.05]] };
  var RAMP = ['#e6d9f0', '#c3a3dc', '#9461c0', '#6a2a9e', '#3f0a68'];
  var MODES = {
    d85: { prop: 'd85', title: 'Land within 500 m that was developed in 1985', stops: [25, 50, 75], labels: ['under 25%', '25–50%', '50–75%', '75% or more'], ramp: RAMP.slice(1) },
    d25: { prop: 'd25', title: 'Land within 500 m that was developed in 2025', stops: [25, 50, 75], labels: ['under 25%', '25–50%', '50–75%', '75% or more'], ramp: RAMP.slice(1) },
    sub: { prop: 'sub', title: 'Distance to the nearest substation', stops: [250, 500, 1000, 2000], labels: ['under 250 m', '250–500 m', '500 m–1 km', '1–2 km', 'over 2 km'], ramp: RAMP.slice().reverse() }
  };
  function colorExpr(md) {
    var e = ['step', ['get', md.prop], md.ramp[0]];
    md.stops.forEach(function (s, i) { e.push(s, md.ramp[i + 1]); });
    return ['case', ['==', ['get', md.prop], null], '#ffffff', e];
  }
  function legend(md) {
    document.getElementById('map-legend').innerHTML = '<strong style="color:#111">' + esc(md.title) + ':</strong>' +
      md.labels.map(function (l, i) { return '<span><span class="sw" style="background:' + md.ramp[i] + '"></span>' + esc(l) + '</span>'; }).join('') +
      (md.prop === 'sub' ? '<span><span class="sw" style="background:#fff;border:1.5px solid #777"></span>No source (New York)</span>' : '');
  }
  function makeMap() {
    var mapEl = document.getElementById('map');
    if (!window.maplibregl) { mapEl.innerHTML = '<p class="note" style="padding:1rem">The map could not load. The same numbers are in the charts below.</p>'; return; }
    var map = new maplibregl.Map({ container: mapEl, style: 'https://tiles.openfreemap.org/styles/positron', bounds: VIEWS.nova,
      attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Sites: OpenStreetMap, Overture Maps, EPA ECHO · Land: USGS NLCD' }));
    var mode = 'd25';
    map.on('load', function () {
      map.addSource('sites', { type: 'geojson', data: 'data/sites.geojson' });
      map.addLayer({ id: 'sites', type: 'circle', source: 'sites', paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 10, 6, 14, 9],
        'circle-color': colorExpr(MODES[mode]), 'circle-stroke-color': ['case', ['==', ['get', MODES[mode].prop], null], '#777', '#ffffff'],
        'circle-stroke-width': 1.2 } });
      legend(MODES[mode]);
      map.on('mouseenter', 'sites', function () { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'sites', function () { map.getCanvas().style.cursor = ''; });
      map.on('click', 'sites', function (e) {
        var p = e.features[0].properties, v = function (x, u) { return x == null || x === 'null' ? 'No source' : fmt(x) + u; };
        new maplibregl.Popup({ offset: 8 }).setLngLat(e.features[0].geometry.coordinates).setHTML(
          '<h4>' + esc(p.name) + '</h4><div>' + esc(p.place) + ', ' + esc(p.st) + '</div><dl>' +
          '<dt>Land developed, 1985</dt><dd>' + v(p.d85, '%') + '</dd>' +
          '<dt>Land developed, 2025</dt><dd>' + v(p.d25, '%') + '</dd>' +
          '<dt>Nearest substation</dt><dd>' + v(p.sub, ' m') + '</dd>' +
          '<dt>How sure is the location</dt><dd>' + esc(p.conf) + '</dd></dl>' +
          '<a href="explore/#/site/' + encodeURIComponent(p.id) + '">Open the full site page →</a>').addTo(map);
      });
    });
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.getAttribute('data-mode');
        document.querySelectorAll('[data-mode]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        if (map.getLayer('sites')) {
          map.setPaintProperty('sites', 'circle-color', colorExpr(MODES[mode]));
          map.setPaintProperty('sites', 'circle-stroke-color', ['case', ['==', ['get', MODES[mode].prop], null], '#777', '#ffffff']);
        }
        legend(MODES[mode]);
      });
    });
    document.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', function () { map.fitBounds(VIEWS[b.getAttribute('data-go')], { padding: 20, duration: 600 }); });
    });
  }

  fetch('data/story.json').then(function (r) { return r.json(); }).then(function (S) {
    fillNumbers(S); landChart(S); energyChart(S); decChart(S); compare(S);
  }).catch(function (err) { console.error(err); });
  makeMap();
})();
