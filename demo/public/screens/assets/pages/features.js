/* Features: which features sites have set up, and how many of those were in use. A port of the list in
   console/pages/features.js. The Period sets "in use"; set up is always now.
   Search narrows every group and writes ?q= to the link; sorting is shared by all the groups and written to ?sort= and ?dir=. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;
  const HIDDEN = fmt.HIDDEN;

  // ---- cells: what each cell says, in one place so the table, the sort and the export agree

  /** Share and count as a table cell. 0 is "None", null is "fewer than 10". */
  function shareCell(share, count) {
    if (count === 0) return esc('None');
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
  const setUpCell = (r) => shareCell(r.set_up_share, r.set_up);
  const inUseCell = (r) => {
    if (r.set_up_only) return h('span', { class: 'muted' }, 'Set up only');
    if (r.usage === 'none') return esc('None');
    return shareCell(r.in_use_share, r.in_use);
  };
  const ofSetUpValue = (r) => (r.set_up_only || r.usage === 'none' ? null : r.in_use_of_set_up);
  const ofSetUpCell = (r) => {
    if (r.set_up_only || r.usage === 'none') return null;
    if (r.in_use_of_set_up === null || r.in_use_of_set_up === undefined) return esc(HIDDEN);
    return esc(`${r.in_use_of_set_up}%`);
  };
  const setUpSort = (r) => (r.set_up === 0 ? 0 : r.set_up_share === null ? 0.5 : r.set_up_share);
  const inUseSort = (r) => (r.set_up_only ? null : r.usage === 'none' || r.in_use === 0 ? 0 : r.in_use_share === null ? 0.5 : r.in_use_share);

  /** The set up and in use bar for a row: light is set up, dark is in use. Decorative; the numbers are in the cells. */
  function miniBar(r, scale) {
    if (r.set_up_share === null || r.set_up_share === undefined) return h('span', { class: 'feat-bar is-empty', 'aria-hidden': 'true' });
    const w = (v) => `width: ${Math.max(v > 0 ? 1 : 0, (v / scale) * 100)}%`;
    return h('span', { class: 'feat-bar', 'aria-hidden': 'true' },
      h('i', { class: 'feat-bar-set', style: w(r.set_up_share) }),
      !r.set_up_only && r.in_use_share !== null && r.in_use_share !== undefined ? h('i', { class: 'feat-bar-use', style: w(r.in_use_share) }) : '');
  }

  // ---- filter bar parts that depend on the data (shared in shape with feature.js)

  /** The Segment options: "All active sites", then the segments, grouped when the bundle groups them. */
  function segmentOptions(segments) {
    const fmtOpt = (o) => ({ value: o.key, label: o.reason ? `${o.label} (${o.reason})` : o.sites !== undefined ? `${o.label} (${fmt.count(o.sites)})` : o.label, disabled: !!o.disabled });
    const grouped = segments.length && segments[0].options;
    return [{ value: '', label: 'All active sites' }, ...(grouped ? segments.map((g) => ({ group: g.group, options: g.options.map(fmtOpt) })) : segments.map(fmtOpt))];
  }

  /** The Period control with the complete weeks it covers underneath: what goes inside its label. */
  const periodInner = (period) => S.select({
    label: 'Period', value: String(period.weeks), fk: 'filter-period', param: 'period', inner: true,
    options: (period.options || []).map((o) => ({ value: String(o.weeks), label: o.disabled && o.reason ? `${o.label || S.periodLabel(o.weeks)} (${o.reason})` : (o.label || S.periodLabel(o.weeks)), disabled: !!o.disabled })),
    note: period.from && period.to ? S.spanLabel(period.from, period.to) : '',
  });

  const RULE_FALLBACK = 'Set up on a form that real visitors saw in the last 28 days';
  const ruleInner = (rule) => `${h('strong', {}, 'In use means: ')}${esc(`${rule || RULE_FALLBACK}. `)}${S.define('in_use')}${h('span', { class: 'muted' }, ' Set up is always now. In the bars, light is set up and dark is in use.')}`;

  // ---- what the link asks for

  const sortOf = (p) => (p.sort ? { key: p.sort, dir: p.dir === 'asc' ? 'asc' : 'desc' } : null);

  /** The groups with only the features whose name has the search text. */
  const visible = (b, p) => {
    const needle = (p.q || '').trim().toLowerCase();
    return (b.groups || []).map((g) => ({ group: g.group, rows: g.rows.filter((r) => !needle || r.name.toLowerCase().includes(needle)) })).filter((g) => g.rows.length);
  };

  const COLUMN_KEYS = ['name', 'set_up', 'in_use', 'of', 'bar'];
  let pendingFocus = null; // the sort button to focus after the groups are drawn again

  S.page({
    defaults: { product: 'tl', segment: '', period: '', q: '', sort: '', dir: '' },
    product: { allowAll: false },
    reset: { product: ['segment'] },

    load: (p, opts) => S.view('features', { period: p.period, product: p.product, segment: p.segment }, opts),

    regions(b, p, ctx) {
      const when = S.periodShort(b.period.weeks);
      const allRows = (b.groups || []).flatMap((g) => g.rows);
      const scale = S.barScale(allRows.map((r) => r.set_up_share));
      const sort = sortOf(p);
      const vis = visible(b, p);
      const columns = [
        { key: 'name', label: 'Feature', sort: true, render: (r) => esc(r.name) },
        { key: 'set_up', label: 'Set up now', numeric: true, sort: setUpSort, define: 'set_up', render: setUpCell },
        { key: 'in_use', label: `In use, ${when}`, numeric: true, sort: inUseSort, define: 'in_use', render: inUseCell },
        { key: 'of', label: 'In use of those set up', numeric: true, sort: ofSetUpValue, define: 'in_use_of_set_up', render: ofSetUpCell },
        { key: 'bar', label: 'Set up and in use', render: (r) => miniBar(r, scale) },
      ];
      const rowHref = (r) => S.href('feature.html', { key: r.key, period: p.period, product: p.product, segment: p.segment, q: p.q, sort: sort ? sort.key : '', dir: sort ? sort.dir : '' });
      const groups = vis.length
        ? vis.map((g) => S.card({
          title: `${g.group}: which ones are set up, and in use?`,
          sub: 'Share of active sites. Select a feature to open its page.',
          body: S.table({ columns, rows: g.rows, sort, caption: g.group, rowHref }),
        })).join('')
        : S.card({ title: 'Which features match?', body: S.empty(p.q.trim() ? `No feature is called "${p.q.trim()}". Try a shorter name.` : 'No features to show.') });
      return {
        purpose: esc(`Which ${S.productName(p.product)} features sites have set up, and how many of those were in use in the ${when}.`),
        segment: S.select({ label: 'Segment', value: p.segment, options: segmentOptions(b.segments || []), fk: 'filter-segment', param: 'segment', inner: true }),
        period: periodInner(b.period),
        note: ctx.fallback ? esc(`Showing ${S.productName(p.product)}. This page is per product.`) : '',
        coverage: S.coverage(b.coverage, { note: p.segment && b.segment_note ? b.segment_note : '' }),
        rule: ruleInner(b.in_use_rule),
        groups,
      };
    },

    exportTable(b, p) {
      const when = S.periodShort(b.period.weeks);
      return {
        filename: `features-${p.product}-${b.period.weeks}-weeks.csv`,
        columns: [
          { key: 'group', label: 'Group' }, { key: 'feature', label: 'Feature' },
          { key: 'set_up_share', label: 'Set up now (share of sites)' }, { key: 'set_up_sites', label: 'Set up now (sites)' },
          { key: 'in_use_share', label: `In use, ${when} (share of sites)` }, { key: 'in_use_sites', label: `In use, ${when} (sites)` },
          { key: 'in_use_of_set_up', label: 'In use of those set up' },
        ],
        rows: visible(b, p).flatMap((g) => g.rows.map((r) => ({
          group: g.group, feature: r.name,
          set_up_share: shareText(r.set_up_share, r.set_up), set_up_sites: countText(r.set_up),
          in_use_share: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'None' : shareText(r.in_use_share, r.in_use),
          in_use_sites: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'None' : countText(r.in_use),
          in_use_of_set_up: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'n/a' : (r.in_use_of_set_up === null || r.in_use_of_set_up === undefined ? HIDDEN : `${r.in_use_of_set_up}%`),
        }))),
      };
    },

    after(b, p) {
      // The count line is a live region, so it keeps its place and only its text changes.
      const total = visible(b, p).reduce((n, g) => n + g.rows.length, 0);
      const count = S.$('.feat-count');
      const text = p.q.trim() ? `Showing ${total} of ${(b.groups || []).reduce((n, g) => n + g.rows.length, 0)} features.` : '';
      if (count.textContent !== text) count.textContent = text;
      // The search box shows what the link says (a link with ?q=, or Back).
      const box = S.$('[data-fk="feature-search"]');
      if (box.value !== p.q) box.value = p.q;
      if (pendingFocus) {
        const card = S.$$('[data-region="groups"] > .card')[pendingFocus.gi];
        const btn = card && card.querySelector(`[data-fk="sort-${pendingFocus.key}"]`);
        if (btn) btn.focus({ preventScroll: true });
        pendingFocus = null;
      }
    },
  });

  // Typing in the search box narrows every group.
  document.addEventListener('input', (e) => {
    if (e.target.matches && e.target.matches('[data-fk="feature-search"]')) S.setParams({ q: e.target.value }, { replace: true });
  });

  // A click on a column head sorts that table in place (shared behaviour). The sort is shared by every group,
  // so write it to the link and draw all the groups again.
  document.addEventListener('screens:sort', (e) => {
    const key = COLUMN_KEYS[e.detail.index];
    if (!key) return;
    const gi = S.$$('[data-region="groups"] > .card').indexOf(e.target.closest('.card'));
    pendingFocus = { gi: Math.max(0, gi), key };
    S.setParams({ sort: key, dir: e.detail.dir }, { replace: true });
  });
})();
