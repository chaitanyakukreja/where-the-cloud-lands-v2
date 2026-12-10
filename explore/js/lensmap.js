/* Lens map: the large map used on the place page, the full-screen map (#/place/<fips>/map) and the site page.
   - A top bar with four lens chips (Land, Water, Energy, Community), a "Plain basemap" switch and a site picker.
   - Each lens turns on its context layers; ONE legend lists only what is visible, in plain words.
   - Data centers: violet #57068C, always on top, clustered when zoomed out, confidence shown by the outline
     (solid = high, dashed = medium, dotted = low), as in v1.
   - Clicking a site highlights it, draws dashed lines to the nearest substation, power line, water, residential
     zone and school (for the lenses that are on) with distances in m and ft, and opens a small card.
   Context layer files per place: data/context/<fips>/index.json (docs/12_v2_site_contract.md, "Context layers per place").
   Colours: muted and conventional, never red/green, violet only for data centers. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;
  var ACCENT = '#57068C', ACCENT_DARK = '#2e0349';
  var FONT_B = ['Noto Sans Bold'], FONT_R = ['Noto Sans Regular'];

  var LENSES = [
    { id: 'land', label: 'Land', swatch: '#dccb8a', layers: ['zoning'], hint: 'zoning districts' },
    { id: 'water', label: 'Water nearby', swatch: '#6f9cc2', layers: ['water_bodies', 'waterways'], hint: 'streams, rivers, lakes and ponds nearby (not the site’s water source)' },
    { id: 'energy', label: 'Energy', swatch: '#3d3d3d', layers: ['power_lines', 'substations'], hint: 'power lines and substations' },
    { id: 'community', label: 'Community', swatch: '#8fa3b8', layers: ['block_groups', 'schools'], hint: 'people per km² and schools' }
  ];
  var LENS_BY_ID = {};
  LENSES.forEach(function (l) { LENS_BY_ID[l.id] = l; });
  V2.MAP_LENSES = LENSES;

  var ZONES = [['residential', '#efdf96', 'residential'], ['commercial', '#efc9a4', 'commercial'], ['industrial', '#c3c8d2', 'industrial'],
    ['mixed', '#e5d2bc', 'mixed use'], ['agricultural-rural', '#dedbbf', 'agricultural / rural'], ['other', '#e2e2e2', 'other (incl. towns)']];
  // People per km² (2020 Census block groups), light grey-blue steps.
  var DENSITY = [[0, '#f1f4f7', 'under 100'], [100, '#dce4eb', '100 – 500'], [500, '#c2cfdb', '500 – 1,500'], [1500, '#a2b4c5', '1,500 – 4,000'], [4000, '#7f95ab', '4,000 or more']];
  var WATER_LINE = '#5f8fb8', WATER_FILL = '#b4cde2', POWER = '#3d3d3d', SUB = '#555555', SCHOOL = '#4d4d4d';

  // Which measured distances (site file "context" rows) get a connector line, by lens.
  var CONNECT = {
    nearest_residential_zone_m: { lens: 'land', label: 'Residential zone' },
    nearest_waterway_m: { lens: 'water', label: 'Water' },
    nearest_substation_m: { lens: 'energy', label: 'Substation' },
    nearest_power_line_m: { lens: 'energy', label: 'Power line' },
    nearest_school_m: { lens: 'community', label: 'School' },
    community_nearest_public_school_m: { lens: 'community', label: 'Public school' },
    energy_nearest_plant_m: { lens: 'energy', label: 'Power plant' }
  };

  function isNarrow() { return window.matchMedia && window.matchMedia('(max-width: 640px)').matches; }
  function anim() { return !V2.reducedMotion(); }
  V2.distMF = function (m) { return V2.fmt(m) + ' m (' + V2.fmt(Math.round(m * 3.28084 / 10) * 10) + ' ft)'; };
  function distShort(m) { return V2.fmt(m) + ' m · ' + V2.fmt(Math.round(m * 3.28084 / 10) * 10) + ' ft'; }

  /* ---------- Marker pictures (canvas), shared by the map and the legend ---------- */
  var DASH = { high: [], medium: [3, 2], low: [1, 1.8] };
  function canvas(size) {
    var pr = 2, cv = document.createElement('canvas');
    cv.width = cv.height = size * pr;
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(pr, pr);
    return { cv: cv, g: g };
  }
  function drawSite(conf) {
    var c = canvas(20), g = c.g;
    g.beginPath(); g.arc(10, 10, 9, 0, 2 * Math.PI); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
    g.beginPath(); g.arc(10, 10, 5, 0, 2 * Math.PI); g.fillStyle = ACCENT; g.fill();
    g.beginPath(); g.arc(10, 10, 7.4, 0, 2 * Math.PI); g.setLineDash(DASH[conf] || DASH.low); g.lineWidth = 1.7; g.strokeStyle = ACCENT_DARK; g.stroke();
    return c.cv;
  }
  function drawSubstation() {
    var c = canvas(12), g = c.g;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 12, 12); g.fillStyle = SUB; g.fillRect(1.5, 1.5, 9, 9);
    return c.cv;
  }
  var ICONS = null;
  function icons() {
    if (ICONS) return ICONS;
    ICONS = { 'lm-sub': drawSubstation() };
    ['high', 'medium', 'low'].forEach(function (k) { ICONS['lm-site-' + k] = drawSite(k); });
    return ICONS;
  }
  function iconImg(id) {
    var cv = icons()[id];
    return '<img src="' + cv.toDataURL() + '" width="' + cv.width / 2 + '" height="' + cv.height / 2 + '" alt="">';
  }

  /* ---------- Context layer index per place ---------- */
  function placeIndex(fips) {
    if (!fips) return Promise.resolve(null);
    return V2.getJson('context/index.json', true).then(function (top) {
      var e = top && top.places && top.places[fips];
      return e ? V2.getJson(e.index, true) : null;
    });
  }
  function shortSource(label) {
    if (!label) return null;
    if (/OpenStreetMap/i.test(label)) return '&copy; OpenStreetMap contributors';
    return esc(String(label).split(/,| via /)[0]);
  }

  /* opts: mode 'place' | 'full' | 'site'; placeFips; placeName; sites (FeatureCollection of site points);
     bounds [w,s,e,n]; boundary (geometry, optional); lenses [ids]; base 'light'|'plain'; siteId (selected at start);
     pageSite (site page: the site file, whose "nearby" layers are used first); fullHref(state) → link; onState(state). */
  V2.lensMap = function (host, opts) {
    var mode = opts.mode || 'place';
    var st = { lenses: (opts.lenses || []).filter(function (k) { return LENS_BY_ID[k]; }), base: opts.base === 'plain' ? 'plain' : 'light', site: opts.siteId || '' };
    var feats = (opts.sites && opts.sites.features) || [];
    var uid = 'lm' + Math.random().toString(36).slice(2, 7);
    var sorted = feats.slice().sort(function (a, b) { return String(a.properties.site_name || a.properties.site_id).localeCompare(String(b.properties.site_name || b.properties.site_id)); });

    host.innerHTML = '<div class="lm lm-' + mode + '">' +
      '<div class="lm-bar">' +
      '<div class="lm-group" role="group" aria-labelledby="' + uid + '-gl"><span class="lm-group-label" id="' + uid + '-gl">Lenses</span>' +
      LENSES.map(function (l) {
        return '<button type="button" class="lm-chip" data-lens="' + l.id + '" aria-pressed="false" title="Show ' + esc(l.hint) + '">' +
          '<span class="lm-sw" style="background:' + l.swatch + '" aria-hidden="true"></span>' + esc(l.label) + '</button>';
      }).join('') + '</div>' +
      '<div class="lm-group lm-tools">' +
      '<button type="button" class="lm-chip lm-base" aria-pressed="false" title="Hide streets and place names">Plain basemap</button>' +
      (mode !== 'site' && sorted.length ? '<label class="lm-pick"><span class="visually-hidden">Select a site on the map</span><select class="lm-select">' +
        '<option value="">Select a site…</option>' + sorted.map(function (f) {
          return '<option value="' + esc(f.properties.site_id) + '">' + esc(f.properties.site_name || f.properties.site_id) + '</option>';
        }).join('') + '</select></label>' : '') +
      (opts.fullHref ? '<a class="lm-link" href="#">' + (mode === 'full' ? 'Back to the place page' : 'Full map') + '</a>' : '') +
      '</div></div>' +
      '<p class="visually-hidden" role="status" aria-live="polite"></p>' +
      '<div class="lm-stage">' +
      '<div class="lm-map map" role="region" aria-label="' + esc(opts.label || 'Map') + '"></div>' +
      '<details class="lm-legend"' + (isNarrow() ? '' : ' open') + '><summary>Legend</summary><div class="lm-legend-body"></div></details>' +
      '<section class="lm-card" hidden tabindex="-1" aria-labelledby="' + uid + '-ct"></section>' +
      '</div></div>';

    var root = host.querySelector('.lm'), stage = root.querySelector('.lm-stage');
    var mapEl = root.querySelector('.lm-map'), legendBody = root.querySelector('.lm-legend-body'), card = root.querySelector('.lm-card');
    var statusEl = root.querySelector('[role="status"]'), select = root.querySelector('.lm-select'), link = root.querySelector('.lm-link');
    var index = null, layerData = {}, selData = null, returnFocus = null, map = null, ready = false, baseIds = [], firstSymbol = null;

    function say(msg) { statusEl.textContent = ''; setTimeout(function () { statusEl.textContent = msg; }, 30); }
    function lensOn(k) { return st.lenses.indexOf(k) >= 0; }
    function emit() {
      if (link) link.setAttribute('href', opts.fullHref(st));
      if (opts.onState) opts.onState(st);
    }

    /* ----- Layer data: the site's "nearby" clip first (site page), then the place's layer files ----- */
    function indexEntry(id) { return index && (index.layers || []).filter(function (l) { return l.id === id; })[0]; }
    function hasLayer(id) { return !!((opts.pageSite && opts.pageSite.nearby && opts.pageSite.nearby[id]) || indexEntry(id)); }
    function loadLayer(id) {
      if (id in layerData) return Promise.resolve(layerData[id]);
      var nb = opts.pageSite && opts.pageSite.nearby && opts.pageSite.nearby[id];
      if (nb) { layerData[id] = nb; return Promise.resolve(nb); }
      var e = indexEntry(id);
      if (!e) { layerData[id] = null; return Promise.resolve(null); }
      return V2.getJson(e.file, true).then(function (fc) { layerData[id] = fc; return fc; });
    }

    /* ----- Chips ----- */
    function syncChips() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-lens]'), function (b) { b.setAttribute('aria-pressed', String(lensOn(b.getAttribute('data-lens')))); });
      root.querySelector('.lm-base').setAttribute('aria-pressed', String(st.base === 'plain'));
    }
    function setLens(k, on) {
      var i = st.lenses.indexOf(k);
      if (on === undefined) on = i < 0;
      if (on && i < 0) st.lenses.push(k);
      if (!on && i >= 0) st.lenses.splice(i, 1);
      st.lenses.sort(function (a, b) { return LENSES.indexOf(LENS_BY_ID[a]) - LENSES.indexOf(LENS_BY_ID[b]); });
      syncChips(); emit();
      return refresh().then(function () {
        var L = LENS_BY_ID[k], have = L.layers.some(hasLayer);
        say(L.label + ' lens ' + (on ? 'on' : 'off') + '.' + (on && !have ? ' No source for this place yet.' : ''));
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-lens]'), function (b) {
      b.addEventListener('click', function () { setLens(b.getAttribute('data-lens')); });
    });
    root.querySelector('.lm-base').addEventListener('click', function () {
      st.base = st.base === 'plain' ? 'light' : 'plain';
      syncChips(); applyBase(); emit();
      say(st.base === 'plain' ? 'Plain basemap: streets and place names hidden.' : 'Light basemap with streets and place names.');
    });
    if (select) select.addEventListener('change', function () {
      if (select.value) { returnFocus = select; pick(select.value, { keepFocus: false }); }
    });

    /* ----- Legend: only what is visible ----- */
    function li(sym, text) { return '<li><span class="lm-lg-sym" aria-hidden="true">' + sym + '</span><span>' + text + '</span></li>'; }
    function box(fill, line) { return '<span class="lm-lg-box" style="background:' + fill + (line ? ';border-color:' + line : '') + '"></span>'; }
    function lineSym(color, w, dash) { return '<span class="lm-lg-line" style="border-top:' + w + 'px ' + (dash ? 'dashed' : 'solid') + ' ' + color + '"></span>'; }
    function renderLegend() {
      var h = '<p class="lm-lg-h">Data centers</p><ul class="lm-lg">' +
        li(iconImg('lm-site-high'), 'Data center site, high confidence (solid outline)') +
        li(iconImg('lm-site-medium'), 'Medium confidence (dashed outline)') +
        li(iconImg('lm-site-low'), 'Low confidence (dotted outline)') +
        li('<span class="lm-lg-cluster">12</span>', 'Group of nearby sites (click to zoom in)');
      if (st.site) h += li('<span class="lm-lg-sel"></span>', 'Selected site');
      if (opts.boundary) h += li(lineSym('#4d4d4d', 1.5, true), (opts.placeName ? esc(opts.placeName) + ' boundary' : 'Place boundary'));
      h += '</ul>';
      st.lenses.forEach(function (k) {
        var L = LENS_BY_ID[k], items = '';
        if (!L.layers.some(hasLayer)) {
          h += '<p class="lm-lg-h">' + esc(L.label) + '</p><p class="lm-lg-none">No source for this place yet.</p>';
          return;
        }
        L.layers.forEach(function (id) {
          if (!layerData[id]) return;
          if (id === 'zoning') ZONES.forEach(function (z) { items += li(box(z[1], '#9a9a9a'), 'Zoning: ' + z[2]); });
          if (id === 'water_bodies') items += li(box(WATER_FILL, WATER_LINE), 'Lake, pond or reservoir');
          if (id === 'waterways') items += li(lineSym(WATER_LINE, 2), 'Stream / river (thicker = river)');
          if (id === 'power_lines') items += li(lineSym(POWER, 2.5), 'Power line (thicker = higher voltage)');
          if (id === 'substations') items += li(iconImg('lm-sub'), 'Substation');
          if (id === 'block_groups') items += '<li class="lm-lg-ramp-row"><span>People per km² (2020 Census block groups)</span><span class="lm-lg-ramp">' +
            DENSITY.map(function (d) { return '<span><i style="background:' + d[1] + '"></i>' + esc(d[2]) + '</span>'; }).join('') + '</span></li>';
          if (id === 'schools') items += li('<span class="lm-lg-school"></span>', 'School');
        });
        h += '<p class="lm-lg-h">' + esc(L.label) + '</p><ul class="lm-lg">' + (items || '<li class="lm-lg-none">Loading…</li>') + '</ul>';
      });
      if (st.site && connectorRows().length) h += '<ul class="lm-lg lm-lg-sep">' + li(lineSym('#111', 2, true), 'Straight-line distance to the nearest feature') + '</ul>';
      if (!st.lenses.length) h += '<p class="lm-lg-tip">Turn on a lens above to add land, water, energy or community layers.</p>';
      legendBody.innerHTML = h;
    }

    /* ----- Selection card ----- */
    function connectorRows() {
      if (!selData) return [];
      return (selData.context || []).filter(function (c) {
        var k = CONNECT[c.measure];
        return k && lensOn(k.lens) && Array.isArray(c.target_lonlat) && typeof c.value === 'number' && (c.source_url || c.source_label);
      });
    }
    function siteLonLat() {
      var s = selData && selData.site;
      if (s && typeof s.lon === 'number') return [s.lon, s.lat];
      var f = feats.filter(function (x) { return x.properties.site_id === st.site; })[0];
      return f ? f.geometry.coordinates : null;
    }
    function renderCard() {
      var isPage = mode === 'site' && opts.pageSite && st.site === opts.pageSite.site.site_id;
      if (!st.site || !selData || isPage) { card.hidden = true; card.innerHTML = ''; return; }
      var s = selData.site, size = selData.size || {};
      var arch = s.dc_archetype && s.dc_archetype !== 'unknown' && opts.core && opts.core.archById[s.dc_archetype];
      var sizeTxt = !V2.isMissing(size.footprint_area_m2) && (size.source_url || size.source_label) ?
        'about ' + V2.fmt(Math.round(size.footprint_area_m2 / 100) * 100) + ' m² (' + V2.fmt(Math.round(size.footprint_area_m2 * 10.7639 / 1000) * 1000) + ' sq ft) of buildings' : null;
      var rows = connectorRows();
      card.innerHTML = '<div class="lm-card-head"><p class="lm-kicker">Data center site</p>' +
        '<button type="button" class="lm-close" aria-label="Close site card">Close <span aria-hidden="true">×</span></button></div>' +
        '<h3 id="' + uid + '-ct" tabindex="-1">' + esc(s.site_name || s.site_id) + '</h3>' +
        '<dl class="lm-facts"><dt>Type</dt><dd>' + esc(arch ? arch.label : 'Unknown') + '</dd>' +
        '<dt>Size</dt><dd>' + (sizeTxt ? esc(sizeTxt) : V2.noSource()) + '</dd>' +
        '<dt>Confidence</dt><dd>' + V2.confidence(s.site_confidence) + '</dd>' +
        '<dt>Records</dt><dd>' + V2.badge(selData.coverage && selData.coverage.badge) + '</dd></dl>' +
        (rows.length ? '<p class="lm-card-sub">Straight-line distance to the nearest</p><ul class="lm-dist">' + rows.map(function (c) {
          return '<li><span>' + esc(CONNECT[c.measure].label.toLowerCase()) + (c.target_name ? ' <span class="muted">(' + esc(c.target_name) + ')</span>' : '') + '</span><strong>' + esc(V2.distMF(c.value)) + '</strong></li>';
        }).join('') + '</ul>' : '<p class="lm-card-sub">' + (st.lenses.length ? 'No measured distance for the lenses that are on.' : 'Turn on a lens to draw the distance to the nearest substation, power line, water or school.') + '</p>') +
        '<p class="lm-card-link"><a href="' + V2.href('site/' + s.site_id) + '">Open full site page</a></p>';
      card.hidden = false;
      card.querySelector('.lm-close').addEventListener('click', closeCard);
    }
    function closeCard() {
      if (!st.site) return;
      st.site = ''; selData = null;
      if (select) select.value = '';
      renderCard(); drawSelection(); renderLegend(); emit();
      say('Site card closed.');
      var back = returnFocus && document.body.contains(returnFocus) ? returnFocus : (select || root.querySelector('.lm-chip'));
      returnFocus = null;
      if (back) back.focus({ preventScroll: true });
    }
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && st.site && !(mode === 'site' && opts.pageSite && st.site === opts.pageSite.site.site_id)) { e.preventDefault(); closeCard(); }
    });

    function pick(id, o) {
      o = o || {};
      st.site = id;
      if (select) select.value = id;
      emit();
      return V2.loadSite(id).then(function (d) {
        if (st.site !== id) return;
        selData = d;
        drawSelection(); renderCard(); renderLegend(); fitSelection();
        if (!card.hidden && o.focusCard !== false) {
          var h = card.querySelector('h3');
          if (h) h.focus({ preventScroll: true });
        }
        say('Selected ' + (d.site.site_name || d.site.site_id) + '.');
      }, function (err) { say('This site’s details could not be loaded (' + err.message + ').'); });
    }

    /* ---------- The map ---------- */
    if (!window.maplibregl) {
      syncChips(); renderLegend(); emit();
      return { setLens: setLens, setOnly: function () {}, root: root };
    }

    function src(id, data, extra) {
      if (map.getSource(id)) map.getSource(id).setData(data);
      else map.addSource(id, Object.assign({ type: 'geojson', data: data }, extra || {}));
    }
    function add(layer, before) { if (!map.getLayer(layer.id)) map.addLayer(layer, before && map.getLayer(before) ? before : undefined); }

    function addTop() {
      var I = icons();
      Object.keys(I).forEach(function (id) {
        if (!map.hasImage(id)) { var cv = I[id]; map.addImage(id, { width: cv.width, height: cv.height, data: cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data }, { pixelRatio: 2 }); }
      });
      if (opts.boundary) {
        src('lm-boundary', { type: 'Feature', geometry: opts.boundary, properties: {} });
        add({ id: 'lm-boundary-halo', type: 'line', source: 'lm-boundary', paint: { 'line-color': '#fff', 'line-width': 4, 'line-opacity': 0.8 } });
        add({ id: 'lm-boundary', type: 'line', source: 'lm-boundary', paint: { 'line-color': '#4d4d4d', 'line-width': 1.5, 'line-dasharray': [4, 2] } });
      }
      src('lm-sel', V2.fc([]));
      add({ id: 'lm-sel-fp', type: 'fill', source: 'lm-sel', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': ACCENT, 'fill-opacity': 0.4 } });
      add({ id: 'lm-sel-fp-line', type: 'line', source: 'lm-sel', filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'line-color': '#111', 'line-width': 2 } });
      src('lm-conn', V2.fc([]));
      add({ id: 'lm-conn-halo', type: 'line', source: 'lm-conn', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#fff', 'line-width': 4, 'line-opacity': 0.85 } });
      add({ id: 'lm-conn-line', type: 'line', source: 'lm-conn', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#111', 'line-width': 1.8, 'line-dasharray': [2.5, 1.5] } });
      add({ id: 'lm-conn-target', type: 'circle', source: 'lm-conn', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'role'], 'target']], paint: {
        'circle-radius': 8, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#111', 'circle-stroke-width': 2 } });
      src('lm-sites', opts.sites || V2.fc([]), { cluster: true, clusterMaxZoom: 12, clusterRadius: 40 });
      add({ id: 'lm-cluster', type: 'circle', source: 'lm-sites', filter: ['has', 'point_count'], paint: {
        'circle-color': ACCENT, 'circle-opacity': 0.92, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
        'circle-radius': ['step', ['get', 'point_count'], 13, 10, 16, 30, 20, 100, 25] } });
      add({ id: 'lm-cluster-count', type: 'symbol', source: 'lm-sites', filter: ['has', 'point_count'], layout: {
        'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT_B, 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
      add({ id: 'lm-sel-ring', type: 'circle', source: 'lm-sel', filter: ['==', ['geometry-type'], 'Point'], paint: {
        'circle-radius': 14, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#111', 'circle-stroke-width': 2.5 } });
      add({ id: 'lm-site', type: 'symbol', source: 'lm-sites', filter: ['!', ['has', 'point_count']], layout: {
        'icon-image': ['concat', 'lm-site-', ['coalesce', ['get', 'site_confidence'], 'low']], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 15, 1.2] } });
      add({ id: 'lm-conn-label', type: 'symbol', source: 'lm-conn', filter: ['all', ['==', ['geometry-type'], 'Point'], ['==', ['get', 'role'], 'label']], layout: {
        'text-field': ['get', 'text'], 'text-font': FONT_B, 'text-size': 11.5, 'text-max-width': 14, 'symbol-sort-key': ['get', 'rank'],
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.1, 'text-justify': 'auto' },
        paint: { 'text-color': '#111', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
    }

    // Context layers, added the first time their lens is turned on. Fills go under the basemap labels; lines and points under the sites.
    function addContext(id, fc) {
      var under = map.getLayer('lm-boundary-halo') ? 'lm-boundary-halo' : 'lm-sel-fp', fillUnder = firstSymbol || under;
      src('lm-ctx-' + id, fc);
      var s = 'lm-ctx-' + id;
      if (id === 'block_groups') {
        var steps = ['step', ['to-number', ['get', 'density_per_km2'], 0], DENSITY[0][1]];
        DENSITY.slice(1).forEach(function (d) { steps.push(d[0], d[1]); });
        add({ id: s + '-fill', type: 'fill', source: s, paint: { 'fill-color': steps, 'fill-opacity': 0.7 } }, fillUnder);
        add({ id: s + '-line', type: 'line', source: s, minzoom: 10, paint: { 'line-color': '#fff', 'line-width': 0.6 } }, fillUnder);
      } else if (id === 'zoning') {
        var zc = ['match', ['get', 'group']];
        ZONES.forEach(function (z) { zc.push(z[0], z[1]); });
        zc.push('#e2e2e2');
        add({ id: s + '-fill', type: 'fill', source: s, paint: { 'fill-color': zc, 'fill-opacity': 0.6 } }, fillUnder);
        add({ id: s + '-line', type: 'line', source: s, minzoom: 12, paint: { 'line-color': '#9a9a9a', 'line-width': 0.5 } }, fillUnder);
        add({ id: s + '-label', type: 'symbol', source: s, minzoom: 14, layout: { 'text-field': ['coalesce', ['get', 'district'], ''], 'text-font': FONT_R, 'text-size': 11 },
          paint: { 'text-color': '#444', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } }, under);
      } else if (id === 'water_bodies') {
        add({ id: s + '-fill', type: 'fill', source: s, filter: ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false], paint: { 'fill-color': WATER_FILL, 'fill-outline-color': WATER_LINE } }, fillUnder);
      } else if (id === 'waterways') {
        add({ id: s + '-line', type: 'line', source: s, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': WATER_LINE,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'kind'], 'river', 1.6, 0.6], 15, ['match', ['get', 'kind'], 'river', 4, 2]] } }, under);
      } else if (id === 'power_lines') {
        add({ id: s + '-line', type: 'line', source: s, paint: { 'line-color': POWER, 'line-opacity': 0.9,
          'line-width': ['interpolate', ['linear'], ['to-number', ['get', 'voltage_kv'], 0], 0, 0.8, 69, 1, 115, 1.5, 230, 2.3, 500, 3.4] } }, under);
      } else if (id === 'substations') {
        add({ id: s + '-pt', type: 'symbol', source: s, filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'lm-sub', 'icon-allow-overlap': true,
          'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.75, 14, 1.1] } }, under);
      } else if (id === 'schools') {
        add({ id: s + '-pt', type: 'circle', source: s, filter: ['==', ['geometry-type'], 'Point'], paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.5, 14, 6], 'circle-color': '#fff', 'circle-stroke-color': SCHOOL, 'circle-stroke-width': 2 } }, under);
        add({ id: s + '-label', type: 'symbol', source: s, minzoom: 13, layout: { 'text-field': ['coalesce', ['get', 'name'], 'School'], 'text-font': FONT_R, 'text-size': 11,
          'text-offset': [0, 1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#333', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } }, under);
      }
    }
    function ctxLayerIds(id) {
      return ((map && map.getStyle() && map.getStyle().layers) || []).filter(function (l) { return l.id.indexOf('lm-ctx-' + id + '-') === 0; }).map(function (l) { return l.id; });
    }

    function refresh() {
      var want = [];
      st.lenses.forEach(function (k) { want = want.concat(LENS_BY_ID[k].layers); });
      renderLegend();
      return Promise.all(want.map(loadLayer)).then(function () {
        if (map && ready) {
          LENSES.forEach(function (L) {
            L.layers.forEach(function (id) {
              var on = lensOn(L.id) && layerData[id];
              if (on && !map.getSource('lm-ctx-' + id)) addContext(id, layerData[id]);
              ctxLayerIds(id).forEach(function (lid) { map.setLayoutProperty(lid, 'visibility', on ? 'visible' : 'none'); });
            });
          });
          drawSelection();
        }
        renderLegend(); renderCard();
      });
    }

    function drawSelection() {
      if (!map || !ready || !map.getSource('lm-sel')) return;
      var sel = [], conn = [];
      var from = st.site ? siteLonLat() : null;
      if (from) {
        ((selData && selData.footprints && selData.footprints.features) || []).forEach(function (f) { sel.push({ type: 'Feature', geometry: f.geometry, properties: {} }); });
        sel.push({ type: 'Feature', geometry: { type: 'Point', coordinates: from }, properties: {} });
        connectorRows().forEach(function (c) {
          var to = c.target_lonlat;
          conn.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [from, to] }, properties: {} });
          conn.push({ type: 'Feature', geometry: { type: 'Point', coordinates: to }, properties: { role: 'target' } });
          // Label next to the target ring; labels that would overlap are hidden (the card lists every distance).
          conn.push({ type: 'Feature', geometry: { type: 'Point', coordinates: to },
            properties: { role: 'label', text: CONNECT[c.measure].label + '\n' + distShort(c.value), rank: c.value } });
        });
      }
      map.getSource('lm-sel').setData(V2.fc(sel));
      map.getSource('lm-conn').setData(V2.fc(conn));
    }

    function padding() {
      var p = { top: 50, bottom: 70, left: 50, right: 50 };
      if (!isNarrow()) {
        var lg = root.querySelector('.lm-legend');
        if (lg && lg.open && mapEl.clientWidth > 700) p.left = Math.min(lg.offsetWidth + 30, mapEl.clientWidth * 0.4);
        if (!card.hidden && mapEl.clientWidth > 700) p.right = Math.min(card.offsetWidth + 30, mapEl.clientWidth * 0.4);
      }
      return p;
    }
    function fitSelection() {
      if (!map || !ready) return;
      var from = siteLonLat();
      if (!from) return;
      var pts = [{ type: 'Point', coordinates: from }];
      connectorRows().forEach(function (c) { if (c.value <= 5000) pts.push({ type: 'Point', coordinates: c.target_lonlat }); });
      ((selData && selData.footprints && selData.footprints.features) || []).forEach(function (f) { pts.push(f.geometry); });
      var b = V2.bboxOf(pts);
      if (b[2] - b[0] < 0.002 && b[3] - b[1] < 0.002) map.easeTo({ center: from, zoom: Math.max(map.getZoom(), 15), padding: padding(), animate: anim() });
      else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: padding(), maxZoom: 16, animate: anim() });
    }

    function applyBase() {
      if (!map || !ready) return;
      var keep = { background: 1, water: 1, osm: 1, boundary_2: 1, boundary_3: 1 };
      baseIds.forEach(function (id) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', st.base === 'plain' && !keep[id] ? 'none' : 'visible');
      });
    }

    syncChips(); renderLegend(); emit();

    placeIndex(opts.placeFips).then(function (ix) {
      index = ix;
      if (!document.body.contains(root)) return;
      var attr = ['Sites: &copy; OpenStreetMap contributors, Overture Maps Foundation, EPA ECHO'];
      var seen = {};
      ((ix && ix.layers) || []).forEach(function (l) {
        var a = shortSource(l.source_label);
        if (a && !seen[a] && a.indexOf('OpenStreetMap') < 0) { seen[a] = 1; attr.push(a); }
      });
      if (opts.pageSite && opts.pageSite.nearby && !ix) attr.push('Context: OpenStreetMap contributors, county GIS');
      map = V2.makeMap(mapEl, { bounds: opts.bounds, cooperative: mode === 'site', lensLayout: true, label: opts.label, attribution: attr,
        onReady: function (m) {
          ready = true;
          var layers = m.getStyle().layers;
          baseIds = layers.map(function (l) { return l.id; });
          firstSymbol = (layers.filter(function (l) { return l.type === 'symbol'; })[0] || {}).id || null;
          addTop();
          refresh().then(function () { applyBase(); if (st.site) pick(st.site, { focusCard: false }); });
        } });
      if (!map) return;

      var tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, maxWidth: '260px', className: 'lm-tip' });
      var HOVER = ['lm-site', 'lm-cluster', 'lm-ctx-substations-pt', 'lm-ctx-schools-pt', 'lm-ctx-power_lines-line', 'lm-ctx-waterways-line', 'lm-ctx-water_bodies-fill', 'lm-ctx-zoning-fill', 'lm-ctx-block_groups-fill'];
      function tipHtml(f) {
        var p = f.properties, L = f.layer.id;
        if (L === 'lm-site') return '<strong>' + esc(p.site_name || p.site_id) + '</strong><br>' + esc(V2.label(p.site_confidence || 'not recorded')) + ' confidence · click for details';
        if (L === 'lm-cluster') return '<strong>' + esc(p.point_count) + ' sites</strong><br>Click to zoom in';
        if (L === 'lm-ctx-substations-pt') return '<strong>Substation</strong><br>' + esc(p.name || 'Name not recorded') + (p.voltage_kv ? '<br>' + esc(p.voltage_kv) + ' kV' : '');
        if (L === 'lm-ctx-schools-pt') return '<strong>School</strong><br>' + esc(p.name || 'Name not recorded');
        if (L === 'lm-ctx-power_lines-line') return '<strong>Power line</strong><br>' + (p.voltage_kv ? esc(p.voltage_kv) + ' kV' : 'Voltage not recorded');
        if (L === 'lm-ctx-waterways-line' || L === 'lm-ctx-water_bodies-fill') return '<strong>' + esc(p.name || 'Unnamed') + '</strong><br>' + esc(V2.label(p.kind || 'water'));
        if (L === 'lm-ctx-zoning-fill') return '<strong>Zoning: ' + esc(p.district || '?') + '</strong><br>' + esc(p.description || '');
        if (L === 'lm-ctx-block_groups-fill') return '<strong>' + V2.fmt(Math.round(p.density_per_km2 || 0)) + ' people per km²</strong><br>2020 Census block group';
        return '';
      }
      var lastKey = null;
      map.on('mousemove', function (e) {
        var hl = HOVER.filter(function (id) { return map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'; });
        var fs = hl.length ? map.queryRenderedFeatures(e.point, { layers: hl }) : [];
        fs.sort(function (a, b) { return HOVER.indexOf(a.layer.id) - HOVER.indexOf(b.layer.id); });
        var f = fs[0];
        map.getCanvas().style.cursor = f && (f.layer.id === 'lm-site' || f.layer.id === 'lm-cluster') ? 'pointer' : '';
        if (!f) { tip.remove(); lastKey = null; return; }
        var key = f.layer.id + ':' + (f.properties.site_id || f.properties.osm_id || f.properties.geoid || f.properties.district || f.id || '');
        if (key !== lastKey) { tip.setHTML(tipHtml(f)); lastKey = key; }
        tip.setLngLat(e.lngLat);
        if (!tip.isOpen()) tip.addTo(map);
      });
      map.getCanvas().addEventListener('mouseleave', function () { tip.remove(); lastKey = null; });
      map.on('click', function (e) {
        var layers = ['lm-site', 'lm-cluster'].filter(function (id) { return map.getLayer(id); });
        var fs = map.queryRenderedFeatures([[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]], { layers: layers });
        fs.sort(function (a, b) { return layers.indexOf(a.layer.id) - layers.indexOf(b.layer.id); });
        var f = fs[0];
        if (!f) return;
        tip.remove(); lastKey = null;
        if (f.layer.id === 'lm-cluster') {
          map.getSource('lm-sites').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) {
            map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2, animate: anim() });
          });
          return;
        }
        returnFocus = map.getCanvas();
        pick(f.properties.site_id);
      });
    });

    return {
      root: root,
      setLens: setLens,
      // Site page "Show … on the map" buttons: only this lens on.
      setOnly: function (k) {
        st.lenses = [k]; syncChips(); emit();
        return refresh().then(fitSelection);
      }
    };
  };
})();
