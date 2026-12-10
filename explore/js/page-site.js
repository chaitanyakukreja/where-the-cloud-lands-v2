/* Site page: ONE long page with a sticky jump menu (plan §1, option A).
   Sections: Summary, Size, Type, Decisions & conditions, What people said, Land, Water, Energy, Community, News, How we know. */
(function () {
  'use strict';
  var V2 = window.V2, esc = V2.esc;

  var SECTIONS = [['summary', 'Summary'], ['size', 'Size'], ['type', 'Type'], ['decisions', 'Decisions & conditions'], ['voice', 'What people said'],
    ['land', 'Land'], ['water', 'Water nearby'], ['energy', 'Energy'], ['community', 'Community'], ['news', 'News'], ['how', 'How we know']];

  function archLabel(core, id) { var a = core.archById[id]; return a ? a.label : (V2.isMissing(id) ? 'Unknown' : V2.label(id)); }

  function summarySentence(core, d) {
    var s = d.site, size = d.size || {};
    var k = (d.decisions || []).length;
    var area = !V2.isMissing(size.footprint_area_m2) && (size.source_url || size.source_label) ? 'with about ' + V2.fmt(Math.round(size.footprint_area_m2 / 100) * 100) + ' m² of mapped buildings, ' : '';
    var type = s.dc_archetype && s.dc_archetype !== 'unknown' ? 'classed as ' + archLabel(core, s.dc_archetype) : 'of unknown type';
    var dec = k ? 'with ' + V2.plural(k, 'local decision') + ' coded' :
      ((d.coverage && d.coverage.badge) === 'decisions_coded' ? 'with no local decisions in the cases coded so far' : 'with local decisions not collected yet');
    return (s.site_name || s.site_id) + ' is a candidate data center site in ' + s.place_name + ', ' + s.state_name + ', ' + area + type + ', ' + dec + '.';
  }

  function conditionsList(list) {
    return '<ul class="cond-list">' + list.map(function (c) {
      return '<li><strong>' + esc(V2.label(c.category)) + '</strong> (' + esc(V2.label(c.kind)) + '): ' + V2.show(c.text_summary) +
        '<br><span class="small">' + V2.sourceLine({ source_url: c.source_url, source_label: 'Source document' + (c.source_page ? ', p. ' + c.source_page : '') }) + '</span>' +
        (c.text_verbatim ? '<details class="small"><summary>Show the full text</summary><blockquote class="source-quote">' + esc(c.text_verbatim) + '</blockquote></details>' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function voiceTable(v) {
    if (!v || v.record_type === 'none_recorded') return '<p class="missing">Public comment not recorded in this document.</p>';
    var cells = [['In support', v.n_support], ['Opposed', v.n_oppose], ['Neutral or mixed', v.n_neutral_or_mixed], ['Position unclear', v.n_unclear]];
    return '<table class="voice-table"><caption class="small">' + esc(V2.label(v.channel)) + ' · ' + esc(V2.label(v.record_type)) + ' · total ' + (V2.isMissing(v.n_total) ? 'not recorded' : esc(v.n_total)) + '</caption><tr>' +
      cells.map(function (c) { return '<th scope="col">' + c[0] + '</th>'; }).join('') + '</tr><tr>' +
      cells.map(function (c) { return '<td>' + (V2.isMissing(c[1]) ? '<span class="missing">Not recorded</span>' : esc(c[1])) + '</td>'; }).join('') + '</tr></table>';
  }

  /* Land cover year by year (Annual NLCD): a small table; years without a value say why. */
  function landCoverHtml(lc) {
    if (!lc || !(lc.rows || []).length) return '<h4>Land cover over time</h4><p>' + V2.noSource() + '</p>';
    var any = lc.rows.some(function (r) { return !V2.isMissing(r.developed_pct) || !V2.isMissing(r.impervious_pct); });
    var hasSrc = V2.safeUrl(lc.source_url) || !V2.isMissing(lc.source_label);
    if (!any || !hasSrc) {
      var why = (lc.rows.filter(function (r) { return r.note; })[0] || {}).note;
      return '<h4>' + esc(lc.label) + '</h4><p>' + V2.noSource() + (why ? ' <span class="small muted">Why: ' + esc(why) + '</span>' : '') + '</p>';
    }
    var cell = function (v) { return V2.isMissing(v) ? V2.noSource() : esc(V2.fmt(v, 1)) + '%'; };
    return '<h4>' + esc(lc.label) + '</h4><div class="table-wrap"><table class="data"><caption class="visually-hidden">' + esc(lc.label) + '</caption>' +
      '<thead><tr><th scope="col">Year</th><th scope="col" class="num">Developed land</th><th scope="col" class="num">Mean impervious surface</th></tr></thead><tbody>' +
      lc.rows.map(function (r) {
        return '<tr><th scope="row">' + esc(r.year) + '</th><td class="num">' + cell(r.developed_pct) + '</td><td class="num">' + cell(r.impervious_pct) +
          (r.note && (V2.isMissing(r.developed_pct) || V2.isMissing(r.impervious_pct)) ? '<br><span class="small muted">' + esc(r.note) + '</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="m-note small"><span class="how-sure">How sure:</span> ' + (V2.isMissing(lc.uncertainty_note) ? V2.noSource() : esc(lc.uncertainty_note)) + '</p>' +
      '<p class="small">' + V2.sourceLine(lc) + (lc.crs ? ' · measured in ' + esc(lc.crs) : '') + '</p>' +
      (lc.method ? '<details class="small"><summary>Method</summary><p>' + esc(lc.method) + '</p></details>' : '');
  }

  V2.renderSite = function (main, core, id, params) {
    main.innerHTML = '<p class="muted">Loading…</p>';
    return Promise.all([V2.loadSite(id)]).then(function (r) {
      var d = r[0], s = d.site, size = d.size || {};
      V2.setTitle((s.site_name || s.site_id) + ', ' + s.place_name);
      var decisions = (d.decisions || []).slice().sort(function (a, b) { return String(a.decision_date).localeCompare(String(b.decision_date)); });
      var ctx = d.context || [];
      var commitments = [], voices = [];
      decisions.forEach(function (dec) {
        (dec.commitments || []).forEach(function (c) { commitments.push(c); });
        (dec.public_voice || []).forEach(function (v) { voices.push({ v: v, d: dec }); });
      });
      var hrefS = function (sec) { return V2.href('site/' + s.site_id, { s: sec }); };

      /* ---- Summary ---- */
      var facts = '<dl class="facts">' +
        '<dt>Operator (as recorded)</dt><dd>' + V2.show(s.operator_name) + '</dd>' +
        '<dt>Address</dt><dd>' + V2.show(s.address) + '</dd>' +
        '<dt>Status</dt><dd>' + esc(V2.label(s.status)) + (s.status_as_of ? ' <span class="small muted">(as of ' + esc(s.status_as_of) + ')</span>' : '') + '</dd>' +
        '<dt>Site confidence</dt><dd>' + V2.confidence(s.site_confidence) + ' <span class="small muted">(' + (V2.isMissing(s.n_sources) ? 'number of sources not recorded' : 'found by ' + V2.plural(s.n_sources, 'source')) + ')</span></dd>' +
        '<dt>Local records</dt><dd>' + V2.badge(d.coverage && d.coverage.badge) + '</dd>' +
        '<dt>Site ID</dt><dd><code>' + esc(s.site_id) + '</code></dd></dl>';

      /* ---- Size ---- */
      var sizeRow = Object.assign({ label: 'Building footprint (area of matched building outlines)', value: size.footprint_area_m2, unit: 'm2' }, size);
      sizeRow.value = size.footprint_area_m2; sizeRow.unit = 'm2';
      var caseFacts = [['acreage', 'Land area in the application', 'acres'], ['proposed_building_sqft', 'Proposed building floor area', 'sq ft'], ['proposed_power_mw', 'Proposed electric power', 'MW']]
        .map(function (f) {
          var dec = decisions.filter(function (x) { return !V2.isMissing(x[f[0]]); })[0];
          if (!dec) return '<li>' + V2.measure({ label: f[1] + ' (from the case documents)', value: null }) + '</li>';
          return '<li>' + V2.measure({ label: f[1] + ' (from the case documents)', value: dec[f[0]], unit: f[2],
            uncertainty_note: 'As stated in the ' + (dec.decision_body || 'decision') + ' record of ' + dec.decision_date + '; proposals can change before construction.',
            source_url: dec.source_url, source_label: 'Source document' + (dec.source_page ? ', p. ' + dec.source_page : ''), retrieved_at: dec.retrieved_at }) + '</li>';
        }).join('');
      var sizeHtml = '<ul class="measures">' + '<li>' + V2.measure(sizeRow) + '</li>' +
        '<li>' + V2.measure({ label: 'Number of buildings matched', value: size.n_buildings, unit: 'buildings', uncertainty_note: size.uncertainty_note,
          source_url: size.source_url, source_label: size.source_label, retrieved_at: size.retrieved_at }) + '</li>' + caseFacts + '</ul>' +
        (size.measured_from && size.measured_from !== 'footprint' ? '<p class="small muted">Measured from the ' + esc(size.measured_from) + ', because no building outline was matched.</p>' : '');

      /* ---- Type ---- */
      var arch = core.archById[s.dc_archetype] || core.archById.unknown || { label: 'Unknown' };
      var isUnknown = !s.dc_archetype || s.dc_archetype === 'unknown';
      var tags = (s.other_tags || []).map(function (t) {
        var tg = core.tagById[t] || { label: V2.label(t), note: '' };
        return '<p class="notice">Also tagged: <strong>' + esc(tg.label) + '</strong>. ' + esc(tg.note || '') + (t === 'crypto_mining' ? ' It is shown on the map but is not one of the six archetypes.' : '') + '</p>';
      }).join('');
      var ev = (s.dc_archetype_evidence || []);
      var typeHtml = '<p class="type-main"><span class="type-label">' + esc(arch.label) + '</span>' +
        (isUnknown ? '' : ' · ' + esc(V2.label(s.dc_archetype_confidence || 'not recorded')) + ' confidence') + '</p>' +
        (isUnknown ? '<p>' + esc((core.archById.unknown && core.archById.unknown.note) || 'No evidence about the type has been collected yet.') + ' Most sites start as “Unknown”: the type is only set when an operator, permit or county document describes the use. Size alone is never enough.</p>'
          : '<p>Definition used in this project: ' + V2.show(arch.purpose) + '.</p>') +
        (s.dc_archetype_secondary ? '<p>Secondary type: <strong>' + esc(archLabel(core, s.dc_archetype_secondary)) + '</strong> (types can overlap, for example a colocation building leased to an AI tenant).</p>' : '') +
        tags +
        '<h4>Evidence for the type</h4>' + (ev.length ? '<ul>' + ev.map(function (e) {
          return '<li>' + V2.show(e.text) + '<br>' + V2.sourceLine(e) + '</li>';
        }).join('') + '</ul>' : '<p>' + V2.noSource() + ': no evidence collected yet.</p>') +
        '<p class="small muted">' + esc(core.archetypes.framing || '') + ' <a href="' + V2.href('methods', { s: 'types' }) + '">The six types</a></p>';

      /* ---- Decisions ---- */
      var decHtml = decisions.length ? (d.case ? '<p>Case: <strong>' + esc(d.case.application_name || d.case.application_key) + '</strong>' +
          (d.case.site_link_confidence ? ' <span class="small muted">(link between the case and this site: ' + esc(d.case.site_link_confidence) + ' confidence' + (d.case.site_link_notes ? '. ' + esc(d.case.site_link_notes) : '') + ')</span>' : '') + '</p>' : '') +
        '<ol class="timeline">' + decisions.map(function (x) {
          var v = V2.votes(x);
          return '<li><p class="tl-date">' + V2.show(x.decision_date) + '</p><p class="tl-title">' + esc(V2.plainAction(x)) + '</p>' +
            '<p class="tl-meta">' + V2.outcome(x.outcome) + (v ? ' · Vote: ' + esc(v) : '') + (x.case_number ? ' · Case ' + esc(x.case_number) : '') + '</p>' +
            (x.summary_neutral ? '<p>' + esc(x.summary_neutral) + '</p>' : '') +
            '<p class="small">' + V2.sourceLine({ source_url: x.source_url, source_label: V2.label(x.source_doc_type || 'source document') + (x.source_page ? ', p. ' + x.source_page : ''), retrieved_at: x.retrieved_at }) + ' ' + V2.verification(x.verification_status, x.coded_by) + '</p>' +
            (x.source_quote ? '<details class="small"><summary>Show the quote from the source</summary><blockquote class="source-quote">' + esc(x.source_quote) + '</blockquote></details>' : '') +
            ((x.commitments || []).length ? '<details><summary>' + V2.plural(x.commitments.length, 'condition or commitment', 'conditions or commitments') + '</summary><div class="inner">' + conditionsList(x.commitments) + '</div></details>' : '') +
            '</li>';
        }).join('') + '</ol>'
        : '<p class="missing">No local decisions shown for this site.</p><p>' + esc(V2.COVERAGE_SENTENCE) + ' ' +
          ((d.coverage && d.coverage.badge) === 'decisions_coded' ? 'In ' + esc(s.place_name) + ' we coded only some cases; this site is not linked to any of them.' : 'Local records for ' + esc(s.place_name) + ' have not been coded yet.') + '</p>';

      /* ---- What people said ---- */
      var voiceHtml = voices.length ? '<p class="small muted">Counts of people who spoke or wrote, as recorded in the document. We do not store names of private individuals. Support and opposition are always shown in the same order.</p>' +
        voices.map(function (o) {
          var v = o.v;
          return '<div class="voice"><h4>' + V2.show(o.d.decision_date) + ' · ' + esc(o.d.decision_body || '') + '</h4>' + voiceTable(v) +
            ((v.themes || []).length ? '<p class="small">Topics raised: ' + esc(v.themes.map(V2.label).join(', ')) + '</p>' : '') +
            ((v.organizations || []).length ? '<p class="small">Organizations: ' + esc(v.organizations.join(', ')) + '</p>' : '') +
            '<p class="small">' + V2.sourceLine({ source_url: v.source_url, source_label: 'Source document' + (v.source_page ? ', p. ' + v.source_page : ''), retrieved_at: v.retrieved_at }) + '</p>' +
            (v.source_quote ? '<details class="small"><summary>Show the quote from the source</summary><blockquote class="source-quote">' + esc(v.source_quote) + '</blockquote></details>' : '') + '</div>';
        }).join('')
        : '<p class="missing">No public comment records for this site.</p><p>' + esc(V2.COVERAGE_SENTENCE) + '</p>';

      /* ---- Lenses ---- */
      function lensHtml(lens) {
        var rows = ctx.filter(function (c) { return c.lens === lens; });
        var conds = commitments.filter(function (c) { return V2.LENS.commitment_category[c.category] === lens; });
        var themes = {};
        voices.forEach(function (o) { (o.v.themes || []).forEach(function (t) { if (V2.LENS.voice_theme[t] === lens) themes[t] = (themes[t] || 0) + 1; }); });
        var html = '<p class="muted">' + esc(V2.LENSES.filter(function (l) { return l[0] === lens; })[0][2]) + '</p>' +
          ('land water energy community'.indexOf(lens) >= 0 ? '<p><button type="button" class="show-on-map" data-lens="' + lens + '">Show ' + esc(lens) + ' layers on the map</button></p>' : '') +
          (rows.length ? '<ul class="measures">' + rows.map(function (c) { return '<li>' + V2.measure(c) + '</li>'; }).join('') + '</ul>' : '<p>' + V2.noSource() + '</p>');
        if (lens === 'land') html += landCoverHtml(d.land_cover);
        if (lens === 'water') {
          var tn = '<h4>What this type of facility typically involves</h4>';
          if (isUnknown) tn += '<p>The type of this site is unknown, so no typical note applies. ' + ((s.other_tags || []).indexOf('crypto_mining') >= 0 ? 'Cryptocurrency mining is not one of the six archetypes.' : '') + '</p>';
          else {
            var notes = (arch.typically_involves || []).filter(function (t) { return !t.lens || t.lens === 'water'; });
            tn += notes.length ? '<ul>' + notes.map(function (t) {
              var has = V2.safeUrl(t.source_url) || !V2.isMissing(t.source_label);
              return '<li>' + (has ? esc(t.text) + '<br>' + V2.sourceLine(t) : V2.noSource() + ' <span class="small muted">(a note for this type is planned but no source has been opened yet)</span>') + '</li>';
            }).join('') + '</ul>' : '<p>' + V2.noSource() + '</p>';
            tn += '<p class="small muted">This describes ' + esc(arch.label) + ' facilities in general. It is not a measurement of this site.</p>';
          }
          html += '<div class="typical">' + tn + '</div>';
        }
        html += '<h4>Conditions and commitments about ' + esc(lens) + '</h4>' + (conds.length ? conditionsList(conds) :
          '<p class="missing">' + (decisions.length ? 'None in the coded decisions for this site.' : 'No decisions collected for this site.') + '</p>');
        var tk = Object.keys(themes);
        html += '<h4>Public comment topics about ' + esc(lens) + '</h4>' + (tk.length ? '<p>' + tk.map(function (t) { return esc(V2.label(t)) + ' (raised in ' + V2.plural(themes[t], 'record') + ')'; }).join(', ') + '. <a href="' + hrefS('voice') + '">See what people said</a></p>' :
          '<p class="missing">' + (voices.length ? 'Not among the topics recorded.' : 'No public comment records for this site.') + '</p>');
        return html;
      }

      /* ---- News ---- */
      var newsHtml = V2.newsBox(d.news || [], 'No news collected for this site yet.') +
        '<p class="small"><a href="' + V2.href('place/' + s.place_fips) + '">Other news about ' + esc(s.place_name) + '</a></p>';

      /* ---- How we know ---- */
      var missing = ctx.filter(function (c) { return V2.isMissing(c.value) && V2.isMissing(c.value_text); }).map(function (c) { return c.label; });
      if (V2.isMissing(size.footprint_area_m2)) missing.unshift('Building footprint');
      if (isUnknown) missing.push('Type (archetype)');
      var howHtml = '<p>' + V2.verification(s.verification_status, s.coded_by) + '</p>' +
        '<dl class="facts"><dt>Site record</dt><dd>' + V2.sourceLine(s) + '</dd>' +
        '<dt>Site confidence</dt><dd>' + V2.confidence(s.site_confidence) + '. High means several independent open sources found the site in the same place; low means only one did, and it may not be a data center.</dd>' +
        '<dt>What we collected in ' + esc(s.place_name) + '</dt><dd>' + V2.show(d.coverage && d.coverage.what_we_have) + '</dd>' +
        '<dt>What we don’t have</dt><dd>' + V2.show(d.coverage && d.coverage.what_we_dont) + '</dd>' +
        '<dt>Measured in</dt><dd>' + V2.show(s.measure_crs) + ' (a flat grid in metres; see <a href="' + V2.href('methods', { s: 'measuring' }) + '">Methods</a>)</dd>' +
        '<dt>Notes</dt><dd>' + V2.show(s.notes) + '</dd></dl>' +
        '<h4>Sources that found this site</h4>' + ((d.evidence || []).length ? '<ul>' + d.evidence.map(function (e) {
          return '<li>' + esc(V2.label(e.source)) + ' <code>' + esc(e.id || '') + '</code>: ' + V2.show(e.label) +
            (V2.isMissing(e.distance_m) ? '' : ' <span class="small muted">(' + V2.fmt(e.distance_m, 1) + ' m from the site)</span>') + '<br>' + V2.sourceLine(e) + '</li>';
        }).join('') + '</ul>' : '<p>' + V2.noSource() + '</p>') +
        (s.source_quote ? '<details class="small"><summary>Show the matched source tags</summary><blockquote class="source-quote">' + esc(s.source_quote) + '</blockquote></details>' : '') +
        '<h4>What is missing</h4>' + (missing.length ? '<ul>' + missing.map(function (m) { return '<li>' + esc(m) + ': ' + V2.noSource() + '</li>'; }).join('') + '</ul>' : '<p>Nothing listed.</p>') +
        '<p class="small"><a href="' + V2.dataUrl('sites/' + s.site_id + '.json') + '">Download this site’s data (JSON)</a></p>';

      var body = {
        summary: '<p class="summary-sentence">' + esc(summarySentence(core, d)) + '</p>' + facts +
          '<div id="site-map"></div><p class="small muted">Context layers come from the area within about ' + V2.fmt(d.nearby_radius_m || 1500) + ' m of this site where available, otherwise from the place’s layer files. Dashed lines join the site to the nearest feature measured in the Land, Water, Energy and Community sections.</p>',
        size: sizeHtml, type: typeHtml, decisions: decHtml, voice: voiceHtml,
        land: lensHtml('land'), water: lensHtml('water'), energy: lensHtml('energy'), community: lensHtml('community'),
        news: newsHtml, how: howHtml
      };

      main.innerHTML = V2.breadcrumb([['Start', V2.href('')], [s.state_name, V2.href('state/' + s.state_abbr)], [s.place_name, V2.href('place/' + s.place_fips)], [s.site_name || s.site_id]]) +
        '<h1>' + esc(s.site_name || s.site_id) + '</h1>' +
        '<div class="site-layout"><nav class="jump" aria-label="On this page"><p class="jump-title">On this page</p><ul>' +
        SECTIONS.map(function (x) { return '<li><a href="' + hrefS(x[0]) + '" data-sec="' + x[0] + '">' + esc(x[1]) + '</a></li>'; }).join('') + '</ul></nav>' +
        '<div class="site-body">' + SECTIONS.map(function (x) {
          return '<section id="sec-' + x[0] + '" class="site-sec" aria-labelledby="h-' + x[0] + '" tabindex="-1"><h2 id="h-' + x[0] + '">' + esc(x[1]) + '</h2>' + body[x[0]] + '</section>';
        }).join('') + '</div></div>';

      // Highlight the section in view in the jump menu.
      if ('IntersectionObserver' in window) {
        var links = {};
        Array.prototype.forEach.call(main.querySelectorAll('.jump a'), function (a) { links[a.getAttribute('data-sec')] = a; });
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var k = en.target.id.replace('sec-', '');
            Object.keys(links).forEach(function (x) { if (x === k) links[x].setAttribute('aria-current', 'location'); else links[x].removeAttribute('aria-current'); });
            // Phones: the menu is a sideways-scrolling bar; keep the current item visible.
            var nav = main.querySelector('.jump');
            if (nav && links[k] && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, links[k].offsetLeft - 16);
          });
        }, { rootMargin: '-20% 0px -70% 0px' });
        Array.prototype.forEach.call(main.querySelectorAll('.site-sec'), function (sec) { io.observe(sec); });
      }

      /* ---- Map: the same lens map as the place page (js/lensmap.js), zoomed to this site ---- */
      var r0 = (d.nearby_radius_m || 1500) * 0.6;
      var dlat = r0 / 110540, dlon = typeof s.lat === 'number' ? r0 / (111320 * Math.cos(s.lat * Math.PI / 180)) : 0;
      var lm = null;
      var mapHost = main.querySelector('#site-map');
      V2.getJson('places/' + s.place_fips + '.geojson', true).then(function (placeSites) {
        if (!document.body.contains(mapHost)) return;
        lm = V2.lensMap(mapHost, {
          mode: 'site', core: core, placeFips: s.place_fips, placeName: s.place_name, pageSite: d, siteId: s.site_id,
          sites: placeSites || V2.fc(typeof s.lon === 'number' ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: { site_id: s.site_id, site_name: s.site_name, site_confidence: s.site_confidence } }] : []),
          bounds: typeof s.lon === 'number' ? [s.lon - dlon, s.lat - dlat, s.lon + dlon, s.lat + dlat] : null,
          label: 'Map of ' + (s.site_name || s.site_id) + ' and nearby context. The numbers are listed in the Land, Water, Energy and Community sections.',
          fullHref: function (st) {
            var q = { site: s.site_id };
            if (st.lenses.length) q.lens = st.lenses.join(',');
            return V2.href('place/' + s.place_fips + '/map', q);
          }
        });
      });
      Array.prototype.forEach.call(main.querySelectorAll('.show-on-map'), function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-lens');
          if (lm) lm.setOnly(k);
          main.querySelector('#sec-summary').scrollIntoView({ block: 'start' });
          var chip = main.querySelector('.lm-chip[data-lens="' + k + '"]');
          if (chip) chip.focus({ preventScroll: true });
        });
      });

      // Jump to a section if the link asked for one.
      var want = params.get('s');
      if (want) V2.scrollToSection(main, want);
    });
  };

  V2.scrollToSection = function (main, key) {
    var el = main.querySelector('#sec-' + key);
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
    return true;
  };
})();
