/* Loads data files lazily (docs/12_v2_site_contract.md) and caches them.
   Real data:   dashboard_v2/data/
   Sample data: ?sample=1 loads ../tests/fixtures/dashboard_v2_sample/ (fictional; start the server from the repo root). */
(function () {
  'use strict';
  var V2 = window.V2;
  var SAMPLE = new URLSearchParams(location.search).get('sample') === '1';
  V2.SAMPLE = SAMPLE;
  V2.DATA_BASE = SAMPLE ? '../tests/fixtures/dashboard_v2_sample/' : 'data/';

  var cache = {};
  function getJson(path, optional) {
    if (cache[path]) return cache[path];
    var p = fetch(V2.DATA_BASE + path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) {
        if (optional) return null;
        throw new Error(path + ' (HTTP ' + r.status + ')');
      }
      return r.json();
    }, function (err) {
      if (optional) return null;
      throw new Error(path + ' (' + err.message + ')');
    });
    cache[path] = p;
    p.catch(function () { delete cache[path]; });
    return p;
  }
  V2.getJson = getJson;
  V2.dataUrl = function (path) { return V2.DATA_BASE + path; };

  // Start: small files every page needs.
  V2.loadCore = function () {
    return Promise.all([getJson('meta.json', true), getJson('regions.json'), getJson('archetypes.json', true)]).then(function (r) {
      var core = { meta: r[0] || {}, regions: (r[1] && r[1].states) || [], archetypes: r[2] || { archetypes: [] } };
      core.stateByAbbr = {};
      core.regions.forEach(function (s) { core.stateByAbbr[s.state_abbr] = s; });
      core.archById = {};
      (core.archetypes.archetypes || []).forEach(function (a) { core.archById[a.id] = a; });
      if (core.archetypes.unknown) core.archById.unknown = core.archetypes.unknown;
      core.tagById = {};
      (core.archetypes.other_tags || []).forEach(function (t) { core.tagById[t.id] = t; });
      return core;
    });
  };

  // A state: summary file, plus (optional) place outlines and site points.
  V2.loadState = function (core, abbr) {
    var reg = core.stateByAbbr[abbr];
    if (!reg) return Promise.reject(new Error('Unknown state "' + abbr + '"'));
    if (!reg.file) return Promise.resolve({ region: reg, state: null, places: null, sites: null });
    return getJson(reg.file).then(function (st) {
      return Promise.all([
        st.places_geojson ? getJson(st.places_geojson, true) : null,
        st.sites_geojson ? getJson(st.sites_geojson, true) : null
      ]).then(function (r) { return { region: reg, state: st, places: r[0], sites: r[1] }; });
    });
  };

  // Every state that has a file (for search and compare).
  V2.loadAllStates = function (core) {
    return Promise.all(core.regions.map(function (r) { return V2.loadState(core, r.state_abbr); }));
  };

  V2.loadPlace = function (fips) {
    return Promise.all([getJson('places/' + fips + '.json'), getJson('places/' + fips + '.geojson', true)])
      .then(function (r) { return { place: r[0], sites: r[1] }; });
  };
  V2.loadSite = function (id) { return getJson('sites/' + id + '.json'); };
  V2.loadNews = function () { return getJson('news.json', true).then(function (n) { return n || { items: [], matches: [] }; }); };
})();
