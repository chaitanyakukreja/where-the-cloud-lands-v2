/* Start here: state picker, search (place or site name), three short cards. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;

  V2.renderStart = function (main, core) {
    V2.setTitle('');
    var states = core.regions.map(function (r) {
      var status = { done: 'Statewide site search done', partial: 'Statewide site search partly done', not_started: 'Statewide site search not started yet' }[r.phase_a_status] || '';
      return '<li class="state-card"><h3><a href="' + V2.href('state/' + r.state_abbr) + '">' + esc(r.state_name) + '</a></h3>' +
        '<p class="state-num"><span class="big">' + V2.fmt(r.n_sites) + '</span> mapped sites in ' + V2.plural(r.n_places_with_sites, 'place') + '</p>' +
        '<p class="small">' + V2.plural(r.n_places_coded, 'place') + ' with coded decisions. ' + esc(status) + '.</p>' +
        (r.phase_a_note ? '<p class="small muted">' + esc(r.phase_a_note) + '</p>' : '') + '</li>';
    }).join('');

    main.innerHTML =
      '<h1>What is this data center doing to the land, water, energy and community around it?</h1>' +
      '<p class="lead">Pick a state, or search for a county, city or site. Each site page brings together its size, its type, local decisions and what people said, and four lenses: Land, Water, Energy and Community. Every number shows its source.</p>' +
      '<section aria-labelledby="h-pick"><h2 id="h-pick">Pick a state</h2><ul class="state-cards">' + states + '</ul></section>' +
      '<section aria-labelledby="h-search"><h2 id="h-search">Search</h2>' +
      '<div class="search"><label for="q">County, city, town or site name</label>' +
      '<input id="q" type="search" autocomplete="off" aria-describedby="q-status" aria-controls="q-results" placeholder="For example: Loudoun">' +
      '<p id="q-status" class="small muted" role="status" aria-live="polite"></p>' +
      '<ul id="q-results" class="search-results"></ul></div></section>' +
      '<section aria-labelledby="h-cards"><h2 id="h-cards" class="visually-hidden">Three things to know</h2><ul class="cards">' +
      '<li><h3>What is a data center?</h3><p>A building full of computers (servers) that store data and run websites, apps and AI. It needs a steady supply of electricity, cooling and fast network links. We group sites into six types to compare them, and say “Unknown” when we have no evidence of the type.</p><p><a href="' + V2.href('methods', { s: 'types' }) + '">The six types</a></p></li>' +
      '<li><h3>Which impacts are hard to see?</h3><p>Some effects do not show from the street: demand for electricity and new power lines, water used for cooling (not public for any site), land that changed from fields or forest, and how close homes and schools are. Site pages show what we could measure, and say “No source” where we could not.</p></li>' +
      '<li><h3>How sure are we?</h3><p>Sites come from open map and permit data, and some may not be data centers. Local decisions were coded by an AI agent and have not yet been checked by a person. Every number has a source link and a short “how sure” note.</p><p><a href="' + V2.href('methods') + '">Methods &amp; limits</a></p></li>' +
      '</ul></section>';

    var input = main.querySelector('#q'), list = main.querySelector('#q-results'), status = main.querySelector('#q-status');
    var index = null, loading = null;
    function buildIndex() {
      if (loading) return loading;
      status.textContent = 'Loading the list of places and sites…';
      loading = V2.loadAllStates(core).then(function (all) {
        index = [];
        all.forEach(function (s) {
          if (!s.state) return;
          (s.state.groups || []).concat(s.state.places).forEach(function (p) {
            if (!p.place_file) return;   // no site found there, so no place page
            index.push({ kind: 'Place', name: p.place_name, sub: s.state.state_name + ' · ' + V2.plural(p.n_sites, 'site'),
              href: V2.href('place/' + p.place_fips) });
          });
          ((s.sites && s.sites.features) || []).forEach(function (f) {
            var p = f.properties;
            index.push({ kind: 'Site', name: p.site_name || p.site_id, sub: (p.place_name || '') + ', ' + s.state.state_name + ' · ' + p.site_id,
              href: V2.href('site/' + p.site_id), id: p.site_id });
          });
        });
        status.textContent = '';
        return index;
      }, function (e) { status.textContent = 'The search list could not be loaded (' + e.message + ').'; });
      return loading;
    }
    function search() {
      var q = input.value.trim().toLowerCase();
      if (q.length < 2) { list.innerHTML = ''; status.textContent = q ? 'Type at least two letters.' : ''; return; }
      buildIndex().then(function () {
        if (!index) return;
        var hits = index.filter(function (it) { return it.name.toLowerCase().indexOf(q) >= 0 || (it.id && it.id.toLowerCase().indexOf(q) >= 0); });
        hits.sort(function (a, b) { return (a.kind === 'Place' ? 0 : 1) - (b.kind === 'Place' ? 0 : 1) || a.name.localeCompare(b.name); });
        var shown = hits.slice(0, 20);
        list.innerHTML = shown.map(function (h) {
          return '<li><a href="' + esc(h.href) + '"><span class="kind">' + esc(h.kind) + '</span> ' + esc(h.name) + '</a> <span class="small muted">' + esc(h.sub) + '</span></li>';
        }).join('');
        status.textContent = hits.length ? (hits.length > 20 ? 'Showing 20 of ' + hits.length + ' matches. Type more to narrow down.' : V2.plural(hits.length, 'match', 'matches') + '. Press the down arrow to move into the list.') : 'No place or site matches “' + input.value.trim() + '”.';
      });
    }
    input.addEventListener('focus', buildIndex);
    input.addEventListener('input', search);
    // Arrow keys move between the input and the result links.
    main.querySelector('.search').addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var links = Array.prototype.slice.call(list.querySelectorAll('a'));
      if (!links.length) return;
      var i = links.indexOf(document.activeElement);
      e.preventDefault();
      if (e.key === 'ArrowDown') (links[i + 1] || links[0]).focus();
      else if (i <= 0) input.focus();
      else links[i - 1].focus();
    });
  };
})();
