/* Integrations: which services sites connect, and how much each one is used. A port of the list in
   console/pages/integrations.js. integrations.html holds the default screen; the parts that come from data
   are [data-region] elements, baked by bin/bake-screens.mjs. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;
  const HIDDEN = fmt.HIDDEN;
  const DEFAULT_SORT = { key: 'used', dir: 'desc' };

  /** Share and count as a cell. 0 is "None", null is "fewer than 10". */
  function shareCell(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined || count === null || count === undefined) return esc(HIDDEN);
    return h('span', {}, esc(`${share}%`), h('span', { class: 'cell-sub' }, esc(`about ${fmt.count(count)} sites`)));
  }
  function shareText(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined) return HIDDEN;
    return `${share}%`;
  }
  function countText(count) {
    if (count === 0) return 'None';
    if (count === null || count === undefined) return HIDDEN;
    return count;
  }
  /** Sort value for a count: none is lowest, "fewer than 10" sits between none and the smallest shown count. */
  const countSort = (count) => (count === 0 ? 0 : count === null || count === undefined ? 5 : count);

  function reliedText(v) {
    if (typeof v === 'number') return `About ${fmt.count(v)} sites`;
    if (v === 'none') return 'None';
    return v || HIDDEN;
  }
  function reliedExport(v) {
    if (typeof v === 'number') return v;
    return v === 'none' ? 'None' : (v || HIDDEN);
  }
  const reliedSort = (r) => (r.relied_alone_sites === 0 ? 0 : r.relied_alone_sites === null || r.relied_alone_sites === undefined ? 5 : r.relied_alone_sites);

  /** Share of volume: None, fewer than 10 sending sites, Hidden (protects a small group), or the share. */
  function volumeText(r) {
    if (r.volume_state === 'none') return 'None';
    if (r.volume_state === 'few') return HIDDEN;
    if (r.volume_state === 'hidden') return 'Hidden';
    return r.volume_share === null || r.volume_share === undefined ? HIDDEN : `${r.volume_share}%`;
  }
  function volumeCell(r) {
    return r.volume_state === 'hidden' ? h('span', {}, 'Hidden', ' ', S.define('volume_hidden')) : esc(volumeText(r));
  }
  /** Hidden and "fewer than 10" sort below every shown share. */
  const volumeSort = (r) => (r.volume_state === 'shown' ? r.volume_share : r.volume_state === 'none' ? -1 : -2);

  function failingText(v) {
    if (typeof v === 'number') return `About ${fmt.count(v)} sites`;
    if (v === 'none') return 'None';
    return v || HIDDEN;
  }
  const failingSort = (r) => (typeof r.failing === 'number' ? r.failing : r.failing === 'none' ? 0 : 5);
  function ofConnectedText(r) {
    if (r.connected === 0) return null;
    return r.used_of_connected === null || r.used_of_connected === undefined ? HIDDEN : `${r.used_of_connected}%`;
  }

  /** Sort from the link: the key, and "asc" or else "desc". */
  const sortOf = (p) => (p.sort ? { key: p.sort, dir: p.dir === 'asc' ? 'asc' : 'desc' } : { ...DEFAULT_SORT });

  /** A link to a service that keeps the Period, product, segment and sort. */
  const rowHref = (p, key) => S.href('integration.html', { key, period: p.period, product: p.product, segment: p.segment, sort: sortOf(p).key, dir: sortOf(p).dir });

  /** The inside of an element's HTML: the summary's own wrapper is the region. */
  const inner = (html) => html.replace(/^<[^>]+>/, '').replace(/<\/[a-z0-9]+>$/i, '');

  function summaryHtml(s) {
    if (!s) return '';
    const parts = [];
    if (s.covers_80 === null || s.covers_80 === undefined) parts.push('Too few sites use a service on a live form to say which cover 80% of live use.');
    else parts.push(`${s.covers_80} ${s.covers_80 === 1 ? 'service covers' : 'services cover'} 80% of live use.`);
    if (s.volume_leader) parts.push(`${s.volume_leader.name} has the largest share of volume we can show (${s.volume_leader.share}%).`);
    if (s.candidates === 0) parts.push('None are candidates to retire.');
    else parts.push(`${s.candidates} ${s.candidates === 1 ? 'is a candidate' : 'are candidates'} to retire.`);
    const names = [];
    if (s.covers_80_names && s.covers_80_names.length) names.push(`Cover 80%: ${s.covers_80_names.join(', ')}.`);
    if (s.candidate_names && s.candidate_names.length) names.push(`Candidates: ${s.candidate_names.join(', ')}.`);
    return inner(h('div', {},
      h('p', { class: 'int-summary-line' }, h('strong', {}, esc(parts.join(' '))), ' ', S.define('retirement_check')),
      names.length ? h('p', { class: 'muted int-summary-names' }, esc(names.join(' '))) : ''));
  }

  const ctrl = S.page({
    defaults: { product: 'tl', segment: '', period: '', sort: '', dir: '' },
    product: { allowAll: false },
    reset: { product: ['segment'] },
    errorRegion: 'body',

    load: (p, opts) => S.view('integrations', { period: p.period, product: p.product, segment: p.segment }, opts),

    regions(b, p, ctx) {
      const vol = b.volume || {};
      const rows = b.rows || [];
      const usedLabel = b.used_label || 'Used on a live form';
      const when = S.periodShort(b.period.weeks);
      const sort = sortOf(p);
      const info = ctx.product;

      const columns = [
        { key: 'name', label: 'Service', sort: true, render: (r) => esc(r.name) },
        { key: 'connected', label: 'Connected now', numeric: true, sort: (r) => countSort(r.connected), define: 'connected', render: (r) => shareCell(r.connected_share, r.connected) },
        { key: 'used', label: `${usedLabel} now`, numeric: true, sort: (r) => countSort(r.used), define: 'used_live_form', render: (r) => shareCell(r.used_share, r.used) },
        { key: 'used_period', label: `${usedLabel}, ${when}`, numeric: true, sort: (r) => countSort(r.used_period), define: 'used_period', render: (r) => shareCell(r.used_period_share, r.used_period) },
        vol.shown ? { key: 'volume', label: `Share of volume, ${when}`, numeric: true, sort: volumeSort, define: 'share_of_volume', render: volumeCell } : null,
        vol.shown ? { key: 'failing', label: "Sites where it's failing, last week", numeric: true, sort: failingSort, define: 'failing_sites', render: (r) => esc(failingText(r.failing)) } : null,
        { key: 'alone', label: 'Relied on alone now', numeric: true, sort: reliedSort, define: 'relied_alone', render: (r) => esc(reliedText(r.relied_alone)) },
        { key: 'check', label: 'Retirement check, 12 months', sort: (r) => (r.retirement && r.retirement.candidate ? 1 : 0), define: 'retirement_check', render: (r) => (r.retirement && r.retirement.candidate ? S.badge('Candidate to retire') : h('span', { class: 'muted' }, 'Not a candidate')) },
      ].filter(Boolean);

      const tableHtml = S.table({
        columns, rows, sort, caption: b.label || 'Integrations', rowHref: (r) => rowHref(p, r.key),
        rowAttrs: (r) => ({ 'data-i': rows.indexOf(r) }),
        empty: 'No services in this catalog.',
      }).replace(/^<div class="([^"]*)"/, '<div class="$1 int-table"');

      const noneNote = b.none_share === 0 ? 'Every site has a service connected.'
        : b.none_share === null || b.none_share === undefined ? `${HIDDEN} of sites have no service connected.`
          : `${b.none_share}% of sites have no service connected.`;

      return {
        purpose: esc(`${b.label || 'Services'} that ${info.name} sites connect, and how much each one is used.`),
        bar: S.filterBar({
          product: { value: p.product, allowAll: false, fallback: ctx.fallback },
          segment: { value: p.segment, label: 'Segment', allLabel: 'All active sites', options: b.segments || [] },
          extra: [S.period({ period: b.period })],
          actions: { copyLink: true, exportTable: true },
        }),
        coverage: S.coverage(b.coverage, { note: p.segment && b.segment_note ? b.segment_note : '' }),
        summary: summaryHtml(b.summary),
        title: esc(`Which ${(b.label || 'services').toLowerCase()} do sites use?`),
        sub: esc(`${noneNote} Sorted by ${usedLabel.toLowerCase()}, highest first, until you pick another column. Select a row to open it.`
          + ` Each column names its time: "now," the ${when}, last week (the week of ${vol.last_week || 'the last complete week'}), or the retirement check's 12 months.`),
        body: vol.note || (vol.shown && vol.counted_note)
          ? h('div', { class: 'stack' }, h('p', { class: 'muted int-volume-note' }, esc([vol.note, vol.shown ? vol.counted_note : null].filter(Boolean).join(' '))), tableHtml)
          : tableHtml,
      };
    },

    exportTable(b, p) {
      const vol = b.volume || {};
      const usedLabel = b.used_label || 'Used on a live form';
      const when = S.periodShort(b.period.weeks);
      return {
        filename: `integrations-${p.product}-${b.period.weeks}-weeks.csv`,
        columns: [
          { key: 'name', label: 'Service' },
          { key: 'connected_share', label: 'Connected now (share of sites)' }, { key: 'connected', label: 'Connected now (sites)' },
          { key: 'used_share', label: `${usedLabel} now (share of sites)` }, { key: 'used', label: `${usedLabel} now (sites)` },
          { key: 'used_period_share', label: `${usedLabel}, ${when} (share of sites)` }, { key: 'used_period', label: `${usedLabel}, ${when} (sites)` },
          ...(vol.shown ? [{ key: 'volume', label: `Share of volume, ${when}` }, { key: 'failing', label: `Sites where it's failing (week of ${vol.last_week})` }] : []),
          { key: 'ofconn', label: 'Used of those connected' },
          { key: 'alone', label: 'Relied on alone' },
          { key: 'check', label: 'Retirement check' },
        ],
        rows: (b.rows || []).map((r) => ({
          name: r.name,
          connected_share: shareText(r.connected_share, r.connected), connected: countText(r.connected),
          used_share: shareText(r.used_share, r.used), used: countText(r.used),
          used_period_share: shareText(r.used_period_share, r.used_period), used_period: countText(r.used_period),
          volume: volumeText(r), failing: failingText(r.failing), ofconn: ofConnectedText(r) || 'n/a', alone: reliedExport(r.relied_alone),
          check: r.retirement && r.retirement.candidate ? 'Candidate to retire' : 'Not a candidate',
        })),
      };
    },
  });

  // Sorting happens in the page (Screens sorts the table). Keep the link, and every link to a service, in step with it.
  document.addEventListener('screens:sort', (e) => {
    const table = e.target;
    if (!table || !table.closest || !table.closest('.int-table')) return;
    const th = table.querySelectorAll('thead th')[e.detail.index];
    const btn = th && th.querySelector('button.sort');
    if (!btn) return;
    const key = (btn.getAttribute('data-fk') || '').replace(/^sort-/, '');
    ctrl.params = { ...ctrl.params, sort: key, dir: e.detail.dir };
    const clean = {};
    Object.entries(ctrl.params).forEach(([k, v]) => { if (v !== '' && v !== null && v !== undefined) clean[k] = v; });
    S.writeLink(clean, { replace: true });
    table.querySelectorAll('a.row-link').forEach((a) => {
      const u = new URL(a.getAttribute('href'), location.href);
      u.searchParams.set('sort', key);
      u.searchParams.set('dir', e.detail.dir);
      a.setAttribute('href', `integration.html${u.search}`);
    });
  });
})();
