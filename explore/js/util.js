/* Shared helpers for the v2 website. Everything goes on window.V2 so the plain <script> files can share it.
   Rule D-42: a value without a source is shown as "No source", never as a number or a blank. */
(function () {
  'use strict';
  var V2 = (window.V2 = window.V2 || {});

  var NO_SOURCE = 'No source';
  var MISSING = 'Not recorded in source';
  V2.NO_SOURCE = NO_SOURCE;
  V2.MISSING = MISSING;

  function esc(v) {
    return String(v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  V2.esc = esc;

  function isMissing(v) {
    return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'number' && isNaN(v));
  }
  V2.isMissing = isMissing;

  V2.noSource = function () { return '<span class="nosource">' + NO_SOURCE + '</span>'; };
  V2.missing = function (text) { return '<span class="missing">' + esc(text || MISSING) + '</span>'; };
  // A text field from a record: the value, or "Not recorded in source".
  V2.show = function (v) { return isMissing(v) ? V2.missing() : esc(v); };

  V2.safeUrl = function (u) {
    if (typeof u !== 'string') return null;
    var t = u.trim();
    return /^https?:\/\//i.test(t) ? t : null;
  };
  V2.extLink = function (url, text) {
    var u = V2.safeUrl(url);
    if (!u) return esc(text);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + '<span class="visually-hidden"> (opens in a new tab)</span></a>';
  };

  /* ---------- Numbers ---------- */
  V2.fmt = function (n, digits) {
    if (isMissing(n)) return '';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: digits === undefined ? 0 : digits });
  };
  V2.fmtValue = function (value, unit) {
    if (isMissing(value)) return null;
    switch (unit) {
      case 'm':
        return V2.fmt(value) + ' m (' + (value >= 1609 ? V2.fmt(value / 1609.344, 1) + ' mi' : V2.fmt(Math.round(value * 3.28084 / 10) * 10) + ' ft') + ')';
      case 'm2':
        return V2.fmt(value) + ' m² (' + V2.fmt(value / 4046.856, value < 40000 ? 1 : 0) + ' acres)';
      case '%': return V2.fmt(value, 1) + '%';
      case 'people': return V2.fmt(value) + ' people';
      case 'sites': return V2.fmt(value);
      case 'buildings': return V2.plural(value, 'building');
      default: return V2.fmt(value, 2) + (unit && unit !== 'decisions' && unit !== 'rules' ? ' ' + unit : '');
    }
  };

  /* ---------- Sources and "how sure" ---------- */
  V2.isoDate = function (iso) { return isMissing(iso) ? null : String(iso).slice(0, 10); };

  // "Source: <link>, retrieved 2026-12-07", or a plain label, or "No source".
  V2.sourceLine = function (r, opts) {
    opts = opts || {};
    var url = V2.safeUrl(r && r.source_url);
    var label = r && r.source_label;
    var html;
    if (!url && isMissing(label)) return '<span class="source-line">Source: ' + V2.noSource() + '</span>';
    html = url ? V2.extLink(url, isMissing(label) ? 'source record' : label) : esc(label);
    var when = V2.isoDate(r.retrieved_at);
    return '<span class="source-line">Source: ' + html + (when ? ', retrieved ' + esc(when) : '') + '</span>';
  };

  /* A number with its source and how-sure note. Row shape: site_context / key_numbers (docs/12). */
  V2.measure = function (r) {
    var v = V2.fmtValue(r.value, r.unit);
    if (v === null && !isMissing(r.value_text)) v = esc(r.value_text);
    else if (v !== null) v = esc(v);
    var hasSource = V2.safeUrl(r.source_url) || !isMissing(r.source_label);
    var body;
    if (v === null || !hasSource) {
      body = '<p class="m-value">' + V2.noSource() + '</p><p class="m-note small">' +
        (v === null ? (isMissing(r.uncertainty_note) ? 'Not measured yet, or no source supports a value here.' : 'Why: ' + esc(r.uncertainty_note)) :
          'A value exists but its source is not recorded, so it is not shown.') + '</p>';
    } else {
      var moe = isMissing(r.moe) ? (r.moe_note ? ' <span class="small muted">(' + esc(r.moe_note) + ')</span>' : '') :
        ' <span class="small">± ' + esc(V2.fmtValue(r.moe, r.unit)) + ' <span class="muted">(90% margin of error)</span></span>';
      body = '<p class="m-value">' + v + moe + (r.target_name ? ' <span class="muted small">to ' + esc(r.target_name) + '</span>' : '') + '</p>' +
        '<p class="m-note small"><span class="how-sure">How sure:</span> ' + (isMissing(r.uncertainty_note) ? V2.noSource() : esc(r.uncertainty_note)) + '</p>' +
        '<p class="small">' + V2.sourceLine(r) + (r.crs ? ' · measured in ' + esc(r.crs) : '') + '</p>' +
        (r.method ? '<details class="small"><summary>Method</summary><p>' + esc(r.method) + '</p></details>' : '');
    }
    return '<div class="measure"><h4 class="m-label">' + esc(r.label) + '</h4>' + body + '</div>';
  };

  /* ---------- Coverage badges (plan §2 "Showing coverage honestly") ---------- */
  var BADGES = {
    decisions_coded: ['●', 'Decisions coded'],
    records_found: ['◐', 'Records found, not yet coded'],
    sites_only: ['○', 'Sites mapped only']
  };
  V2.badge = function (b) {
    var x = BADGES[b] || ['○', 'Coverage not recorded'];
    return '<span class="cov-badge"><span aria-hidden="true" class="cov-sym">' + x[0] + '</span> ' + esc(x[1]) + '</span>';
  };
  V2.badgeText = function (b) { return (BADGES[b] || ['', 'Coverage not recorded'])[1]; };
  V2.COVERAGE_SENTENCE = '“No decisions shown” means “not collected yet”, not “no decisions were made”.';
  V2.coverageLegend = function () {
    return '<ul class="cov-legend">' + Object.keys(BADGES).map(function (k) {
      var expl = { decisions_coded: 'We collected and coded local decisions here.',
        records_found: 'We know where the records are, but have not coded them yet.',
        sites_only: 'We have not looked at local records yet.' }[k];
      return '<li>' + V2.badge(k) + ': ' + esc(expl) + '</li>';
    }).join('') + '</ul><p class="small"><strong>' + esc(V2.COVERAGE_SENTENCE) + '</strong></p>';
  };

  /* ---------- Labels ---------- */
  var LABELS = {
    approved_not_built: 'Approved, not built', under_construction: 'Under construction',
    approved_with_conditions: 'Approved with conditions', recommended_approval: 'Recommended approval',
    recommended_denial: 'Recommended denial', no_action: 'No action', final_decision: 'Final decision',
    public_hearing_only: 'Public hearing only', governing_body: 'Governing body', planning_commission: 'Planning commission',
    special_exception: 'Special exception', zoning_text_amendment: 'Zoning text amendment',
    comprehensive_plan_amendment: 'Comprehensive plan amendment', comprehensive_plan: 'Comprehensive plan',
    setback_buffer: 'Setbacks and buffers', screening_landscaping: 'Screening and landscaping',
    building_design: 'Building design', water_use: 'Water use', power_infrastructure: 'Power infrastructure',
    generators_emissions: 'Generators and emissions', traffic_roads: 'Traffic and roads',
    monetary_contribution: 'Monetary contribution', community_benefit: 'Community benefit',
    in_person_hearing: 'In-person hearing', written_comment: 'Written comment', online_portal: 'Online portal',
    speaker_list: 'Speaker list', summary_only: 'Summary only', count_only: 'Count only', none_recorded: 'None recorded',
    power_lines: 'Power lines', energy_supply: 'Energy supply', property_values: 'Property values', tax_revenue: 'Tax revenue',
    historic_rural_character: 'Historic / rural character', process_transparency: 'Process transparency',
    auto_checked: 'Automatically checked', borough: 'Borough', other: 'Other', human_verified: 'Verified by a person', independent_city: 'Independent city',
    osm: 'OpenStreetMap', epa_echo: 'EPA ECHO', overture_buildings: 'Overture Maps buildings', overture_places: 'Overture Maps places',
    osm_data_center_building: 'OpenStreetMap data center building'
  };
  V2.label = function (v) {
    if (isMissing(v)) return MISSING;
    var s = String(v);
    if (LABELS[s]) return LABELS[s];
    s = s.replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  // Lens of each condition category and comment theme. Copy of config/lenses.json (D-36, an interpretation to review).
  V2.LENS = {
    commitment_category: { noise: 'community', setback_buffer: 'land', screening_landscaping: 'land', building_design: 'land', height: 'land',
      water_use: 'water', power_infrastructure: 'energy', generators_emissions: 'energy', traffic_roads: 'community', stormwater: 'water',
      lighting: 'community', monetary_contribution: 'community', community_benefit: 'community', phasing: 'land' },
    voice_theme: { noise: 'community', water: 'water', power_lines: 'energy', energy_supply: 'energy', traffic: 'community', viewshed: 'land',
      property_values: 'community', tax_revenue: 'community', jobs: 'community', environment: 'water', historic_rural_character: 'land',
      process_transparency: 'community' }
  };
  V2.LENSES = [
    ['land', 'Land', 'How the site uses and changes the land around it: zoning, size, buffers, land cover.'],
    ['water', 'Water nearby', 'Streams, rivers and the watershed near the site, plus any water conditions in the decisions. These are nearby water features, NOT the site’s water source: no public source says where a data center gets its water or how much it uses.'],
    ['energy', 'Energy', 'Power lines and substations near the site, and power-related conditions.'],
    ['community', 'Community', 'People living nearby, schools, noise, traffic, and community conditions.']
  ];

  /* ---------- Outcomes: neutral grey shapes + text (no green/red) ---------- */
  var SHAPES = {
    approved: '<circle cx="6" cy="6" r="5"/>',
    approved_with_conditions: '<circle cx="6" cy="6" r="4.2" fill="none" stroke-width="1.6"/><circle cx="6" cy="6" r="1.8"/>',
    denied: '<rect x="1.2" y="1.2" width="9.6" height="9.6"/>',
    withdrawn: '<path d="M6 0.8 L11.2 6 L6 11.2 L0.8 6 Z"/>',
    deferred: '<path d="M6 1 L11.2 10.5 L0.8 10.5 Z"/>',
    recommended_approval: '<path d="M6 1 L11 4.2 L11 9.8 L6 11 L1 9.8 L1 4.2 Z"/>',
    recommended_denial: '<path d="M1 1 L11 1 L6 11 Z"/>',
    no_action: '<rect x="1" y="4.5" width="10" height="3"/>',
    unknown: '<circle cx="6" cy="6" r="4.5" fill="none" stroke-width="1.4" stroke-dasharray="2 1.6"/>'
  };
  var OUTCOME_PLAIN = { recommended_approval: 'Recommended approval', recommended_denial: 'Recommended denial', approved: 'Approved',
    approved_with_conditions: 'Approved with conditions', denied: 'Denied', deferred: 'Postponed (deferred)', withdrawn: 'Withdrawn',
    no_action: 'No action taken' };
  V2.outcome = function (v) {
    if (isMissing(v)) return V2.missing();
    return '<span class="outcome"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" fill="#555" stroke="#555">' +
      (SHAPES[v] || SHAPES.unknown) + '</svg>' + esc(OUTCOME_PLAIN[v] || V2.label(v)) + '</span>';
  };
  V2.plainAction = function (d) {
    var b = d.decision_body || (d.body_type ? V2.label(d.body_type) : 'The public body (name not recorded)');
    switch (d.outcome) {
      case 'recommended_approval': return b + ' recommended approval';
      case 'recommended_denial': return b + ' recommended denial';
      case 'approved': return b + ' approved the application';
      case 'approved_with_conditions': return b + ' approved with conditions';
      case 'denied': return b + ' denied the application';
      case 'deferred': return b + ' postponed (deferred) the item';
      case 'withdrawn': return 'Application withdrawn (' + b + ')';
      case 'no_action': return d.action_type === 'public_hearing_only' ? b + ' held a public hearing; no vote taken' : b + ' took no action';
    }
    return b + ': outcome not recorded in source';
  };
  V2.votes = function (d) {
    if (isMissing(d.vote_yes) && isMissing(d.vote_no)) return null;
    return (isMissing(d.vote_yes) ? '?' : d.vote_yes) + ' yes, ' + (isMissing(d.vote_no) ? '?' : d.vote_no) + ' no';
  };
  V2.verification = function (status, codedBy) {
    var by = isMissing(codedBy) ? '' : (/^agent:/i.test(codedBy) ? 'coded by AI agent' : (/^human:/i.test(codedBy) ? 'coded by a person' : 'coded by ' + codedBy));
    var base = { unverified: 'Unverified', auto_checked: 'Automatically checked, not yet verified by a person',
      human_verified: 'Verified by a person', disputed: 'Disputed, under review' }[status] || 'Verification status not recorded';
    return '<span class="badge">' + esc(by ? base + ' – ' + by : base) + '</span>';
  };
  V2.confidence = function (c) {
    if (isMissing(c)) return V2.missing();
    return '<span class="conf conf-' + esc(c) + '">' + esc(V2.label(c)) + ' confidence</span>';
  };

  /* ---------- Routes ---------- */
  V2.parseHash = function () {
    var h = location.hash.replace(/^#\/?/, '');
    var q = h.indexOf('?');
    var path = q >= 0 ? h.slice(0, q) : h;
    var params = new URLSearchParams(q >= 0 ? h.slice(q + 1) : '');
    var segs = path.split('/').filter(Boolean).map(decodeURIComponent);
    return { segs: segs, params: params };
  };
  V2.href = function (path, params) {
    var qs = params ? new URLSearchParams(params).toString() : '';
    return '#/' + path.split('/').map(encodeURIComponent).join('/') + (qs ? '?' + qs : '');
  };
  V2.breadcrumb = function (items) {
    return '<nav class="breadcrumb" aria-label="Breadcrumb"><ol>' + items.map(function (it, i) {
      var last = i === items.length - 1;
      return '<li>' + (last ? '<span aria-current="page">' + esc(it[0]) + '</span>' : '<a href="' + esc(it[1]) + '">' + esc(it[0]) + '</a>') + '</li>';
    }).join('') + '</ol></nav>';
  };
  V2.setTitle = function (t) { document.title = t ? t + ' · Where the Cloud Lands' : 'Where the Cloud Lands'; };

  V2.reducedMotion = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  V2.plural = function (n, one, many) { return V2.fmt(n) + ' ' + (n === 1 ? one : (many || one + 's')); };
})();
