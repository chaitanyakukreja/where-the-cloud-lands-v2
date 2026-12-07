/* Map helpers (MapLibre GL JS, vendor/). Basemap: OpenFreeMap "positron" (terms checked for v1, see
   dashboard/README.md), falling back to OSM raster tiles, then a plain background.
   Violet #57068C is reserved for data centers; context layers use muted conventional colours (never red/green). */
(function () {
  'use strict';
  var V2 = window.V2;
  var ACCENT = '#57068C', ACCENT_DARK = '#2e0349';
  var STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
  var GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
  var FONT_B = ['Noto Sans Bold'], FONT_R = ['Noto Sans Regular'];
  var STYLE_OSM = {
    version: 8, glyphs: GLYPHS,
    sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' } },
    layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f2f0' } },
      { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -1, 'raster-opacity': 0.85 } }]
  };
  var STYLE_NONE = { version: 8, glyphs: GLYPHS, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f2f0' } }] };
  V2.MAP = { ACCENT: ACCENT, ACCENT_DARK: ACCENT_DARK, FONT_B: FONT_B, FONT_R: FONT_R };

  var live = [];
  V2.cleanupMaps = function () {
    live.forEach(function (m) { try { m.remove(); } catch (e) { /* already gone */ } });
    live = [];
  };

  /* Make a map in `el`. opts: bounds [w,s,e,n], attribution [strings], onReady(map) (called after every style load). */
  V2.makeMap = function (el, opts) {
    var note = document.createElement('p');
    note.className = 'map-note small';
    note.setAttribute('role', 'status');
    el.parentNode.insertBefore(note, el.nextSibling);
    var map;
    try {
      map = new maplibregl.Map({
        container: el, style: STYLE_LIGHT, attributionControl: false, maxPitch: 0, dragRotate: false, pitchWithRotate: false,
        bounds: opts.bounds ? [[opts.bounds[0], opts.bounds[1]], [opts.bounds[2], opts.bounds[3]]] : undefined,
        fitBoundsOptions: { padding: 24 }, center: opts.bounds ? undefined : [-77.5, 39], zoom: opts.bounds ? undefined : 6,
        fadeDuration: V2.reducedMotion() ? 0 : 300, cooperativeGestures: !!opts.cooperative
      });
    } catch (e) {
      note.textContent = 'The map could not start in this browser (WebGL may be turned off). The same information is in the lists on this page.';
      el.hidden = true;
      return null;
    }
    live.push(map);
    map.touchZoomRotate.disableRotation();
    if (opts.lensLayout) {
      // Lens maps (js/lensmap.js): legend top-left and site card top-right sit over the map, so the
      // zoom buttons go bottom-right and the scale bars (metric and imperial) bottom-left.
      map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: opts.attribution || [] }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left');
      map.addControl(new maplibregl.ScaleControl({ unit: 'imperial', maxWidth: 110 }), 'bottom-left');
    } else {
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 100 }), 'top-left');
      map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: opts.attribution || [] }), 'bottom-right');
    }
    // The canvas gets a name for screen readers; the page always has a text list of the same content.
    map.getCanvas().setAttribute('aria-label', opts.label || 'Map');

    var stage = 0, ready = false, timer = null;
    function fallback(reason) {
      stage++;
      if (stage === 1) { note.textContent = 'The OpenFreeMap basemap could not be loaded (' + reason + '); showing OpenStreetMap tiles instead.'; map.setStyle(STYLE_OSM, { diff: false }); }
      else if (stage === 2) { note.textContent = 'No basemap could be loaded. Data layers are still shown on a plain background.'; map.setStyle(STYLE_NONE, { diff: false }); }
      arm();
    }
    function arm() { clearTimeout(timer); if (stage < 2) timer = setTimeout(function () { if (!ready) fallback('timed out'); }, 9000); }
    arm();
    var origSetStyle = map.setStyle.bind(map);
    map.setStyle = function (s, o) { ready = false; return origSetStyle(s, o); };
    map.on('error', function (e) {
      var msg = (e && e.error && e.error.message) || 'error';
      if (!ready) fallback(msg);
    });
    map.on('style.load', function () {
      ready = true; clearTimeout(timer);
      if (opts.onReady) opts.onReady(map);
    });
    return map;
  };

  V2.fc = function (features) { return { type: 'FeatureCollection', features: features || [] }; };

  /* Clustered violet site points. onPick(props) when a single site is clicked. */
  V2.addSiteLayers = function (map, data, onPick) {
    map.addSource('sites', { type: 'geojson', data: data, cluster: true, clusterMaxZoom: 12, clusterRadius: 40 });
    map.addLayer({ id: 'site-cluster', type: 'circle', source: 'sites', filter: ['has', 'point_count'], paint: {
      'circle-color': ACCENT, 'circle-opacity': 0.9, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5,
      'circle-radius': ['step', ['get', 'point_count'], 13, 10, 16, 30, 20, 100, 25] } });
    map.addLayer({ id: 'site-cluster-count', type: 'symbol', source: 'sites', filter: ['has', 'point_count'], layout: {
      'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT_B, 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'site-pt', type: 'circle', source: 'sites', filter: ['!', ['has', 'point_count']], paint: {
      'circle-color': ACCENT, 'circle-radius': ['match', ['get', 'site_confidence'], 'high', 7, 'medium', 6, 5],
      'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    map.on('click', 'site-cluster', function (e) {
      var f = e.features[0];
      map.getSource('sites').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) {
        map.easeTo({ center: f.geometry.coordinates, zoom: z, animate: !V2.reducedMotion() });
      });
    });
    var popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
    map.on('mousemove', 'site-pt', function (e) {
      map.getCanvas().style.cursor = 'pointer';
      var p = e.features[0].properties;
      popup.setLngLat(e.features[0].geometry.coordinates).setHTML('<strong>' + V2.esc(p.site_name || p.site_id) + '</strong><br><span class="small">Click to open the site page</span>').addTo(map);
    });
    map.on('mouseleave', 'site-pt', function () { map.getCanvas().style.cursor = ''; popup.remove(); });
    map.on('mouseenter', 'site-cluster', function () { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'site-cluster', function () { map.getCanvas().style.cursor = ''; });
    map.on('click', 'site-pt', function (e) { popup.remove(); onPick(e.features[0].properties); });
  };

  V2.bboxOf = function (geoms) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    function walk(c) {
      if (typeof c[0] === 'number') { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); }
      else c.forEach(walk);
    }
    geoms.forEach(function (g) { if (g && g.coordinates) walk(g.coordinates); });
    return isFinite(b[0]) ? b : null;
  };
})();
