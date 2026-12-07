/* Hash router. Routes:
   #/                      Start here
   #/state/<ST>            State page            (e.g. #/state/VA)
   #/place/<fips>          Place page            (e.g. #/place/51107)
   #/place/<fips>/map      Full-screen map; ?lens=land,water&site=<site_id>&base=plain
   #/site/<site_id>        Site page; ?s=<section> jumps to a section (e.g. ?s=water)
   #/compare?places=a,b,c  Compare
   #/methods, #/download */
(function () {
  'use strict';
  var V2 = window.V2;
  var main = document.getElementById('main');
  var lastKey = null;

  if (V2.SAMPLE) document.getElementById('sample-banner').hidden = false;

  function setNav(page) {
    Array.prototype.forEach.call(document.querySelectorAll('.main-nav a'), function (a) {
      if (a.getAttribute('data-route') === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function fail(e) {
    console.error(e);
    var notFound = /HTTP 404/.test(e && e.message);
    main.innerHTML = '<h1>' + (notFound ? 'Not found' : 'Something went wrong') + '</h1><div class="notice error" role="alert"><p>' +
      (notFound ? 'This page’s data file does not exist (' + V2.esc(e.message) + '). The link may be old, or the item is not in this release.' :
        'This page could not be shown: ' + V2.esc(e && e.message)) + '</p><p><a href="' + V2.href('') + '">Go to the start page</a></p></div>';
  }

  function route(core) {
    var r = V2.parseHash();
    var page = r.segs[0] || 'start';
    var key = page + '/' + (r.segs[1] || '') + (r.segs[2] ? '/' + r.segs[2] : '') + (page === 'compare' ? '?' + r.params.get('places') : '');
    setNav({ state: 'start', place: 'start', site: 'start' }[page] || page);

    // Same page, new section (site page jump menu): scroll only, keep the map.
    if (key === lastKey && (page === 'site' || page === 'methods')) {
      if (r.params.get('s')) V2.scrollToSection(main, r.params.get('s'));
      return;
    }
    V2.cleanupMaps();
    main.classList.remove('main-full');
    var p;
    try {
      if (page === 'start') p = V2.renderStart(main, core);
      else if (page === 'state') p = V2.renderState(main, core, (r.segs[1] || '').toUpperCase());
      else if (page === 'place' && r.segs[2] === 'map') p = V2.renderPlaceMap(main, core, r.segs[1] || '', r.params);
      else if (page === 'place') p = V2.renderPlace(main, core, r.segs[1] || '', r.params);
      else if (page === 'site') p = V2.renderSite(main, core, r.segs[1] || '', r.params);
      else if (page === 'compare') p = V2.renderCompare(main, core, r.params);
      else if (page === 'methods' || page === 'about') p = V2.renderMethods(main, core, r.params);
      else if (page === 'download') p = V2.renderDownload(main, core);
      else {
        V2.setTitle('Page not found');
        main.innerHTML = '<h1>Page not found</h1><p><a href="' + V2.href('') + '">Go to the start page</a>.</p>';
      }
    } catch (e) { fail(e); }
    Promise.resolve(p).then(function () {
      if (V2.keepFocus) {
        var el = main.querySelector(V2.keepFocus); V2.keepFocus = null;
        if (el) { el.focus(); return; }
      }
      // Move focus to the new page's content (keyboard and screen-reader users), unless a section was requested.
      if (lastKey !== null && !r.params.get('s')) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
    }, fail).then(function () { lastKey = key; });
    lastKey = key;
  }

  V2.loadCore().then(function (core) {
    document.getElementById('footer-meta').textContent = (V2.SAMPLE ? 'Showing SAMPLE data. ' : '') + 'Data last updated: ' + (core.meta.generated_at || V2.MISSING) + '.';
    window.addEventListener('hashchange', function () { route(core); });
    route(core);
  }, function (err) {
    console.warn('Data could not be loaded:', err);
    main.innerHTML = '<h1>Data not available yet</h1><div class="notice error" role="alert"><p>The website could not load its data files (' + V2.esc(err.message) + ').</p>' +
      '<p>Serve the folder over HTTP (for example <code>python3 -m http.server 8000</code> from the repo root, then open <code>http://localhost:8000/dashboard_v2/</code>), and run <code>python3 src/build/export_dashboard_v2.py</code> first. See <code>dashboard_v2/README.md</code>.</p></div>';
  });
})();
