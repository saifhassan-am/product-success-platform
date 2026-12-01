/* Features and feature detail pages. Data: PSP.view('features', { period, product, segment }).
   The period sets "in use" (and in use of those set up); set up is always now. */
(() => {
  'use strict';
  const { el, ui, fmt, periodShort } = window.PSP;
  const HIDDEN = fmt.HIDDEN;

  /** Query string for a link, leaving out empty values. */
  function qs(obj) {
    const p = new URLSearchParams();
    Object.keys(obj).forEach((k) => { if (obj[k] !== '' && obj[k] !== null && obj[k] !== undefined) p.set(k, obj[k]); });
    const s = p.toString();
    return s ? `?${s}` : '';
  }

  /** Share and count as a table cell. 0 is "None", null is "fewer than 10". */
  function shareCell(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined || count === null || count === undefined) return HIDDEN;
    return el('span', {}, `${share}%`, el('span', { class: 'cell-sub', text: `about ${fmt.count(count)} sites` }));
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

  // What each cell says, in one place so the table, the sort and the export agree.
  const setUpCell = (r) => shareCell(r.set_up_share, r.set_up);
  const inUseCell = (r) => {
    if (r.set_up_only) return el('span', { class: 'muted', text: 'Set up only' });
    if (r.usage === 'none') return 'None';
    return shareCell(r.in_use_share, r.in_use);
  };
  const ofSetUpValue = (r) => (r.set_up_only || r.usage === 'none' ? null : r.in_use_of_set_up);
  const ofSetUpCell = (r) => {
    if (r.set_up_only || r.usage === 'none') return null;
    if (r.in_use_of_set_up === null || r.in_use_of_set_up === undefined) return HIDDEN;
    return `${r.in_use_of_set_up}%`;
  };
  const setUpSort = (r) => (r.set_up === 0 ? 0 : r.set_up_share === null ? 0.5 : r.set_up_share);
  const inUseSort = (r) => (r.set_up_only ? null : r.usage === 'none' || r.in_use === 0 ? 0 : r.in_use_share === null ? 0.5 : r.in_use_share);

  /** The set up and in use bar for a row: light is set up, dark is in use. Decorative; the numbers are in the cells. */
  function miniBar(r, scale) {
    if (r.set_up_share === null || r.set_up_share === undefined) return el('span', { class: 'feat-bar is-empty', 'aria-hidden': 'true' });
    const w = (v) => `${Math.max(v > 0 ? 1 : 0, (v / scale) * 100)}%`;
    return el('span', { class: 'feat-bar', 'aria-hidden': 'true' },
      el('i', { class: 'feat-bar-set', style: { width: w(r.set_up_share) } }),
      !r.set_up_only && r.in_use_share !== null && r.in_use_share !== undefined ? el('i', { class: 'feat-bar-use', style: { width: w(r.in_use_share) } }) : null);
  }

  const RULE_FALLBACK = 'Set up on a form that real visitors saw in the last 28 days';
  function ruleLine(rule, bars = true) {
    return el('p', { class: 'feat-rule' },
      el('strong', { text: 'In use means: ' }), `${rule || RULE_FALLBACK}. `,
      ui.define('in_use'),
      el('span', { class: 'muted', text: ` Set up is always now.${bars ? ' In the bars, light is set up and dark is in use.' : ''}` }));
  }

  // ---- Features list

  window.PSP.page('insights/features', {
    title: 'Features',
    group: 'Product insights',
    async render(ctx) {
      const info = ctx.product({ allowAll: false });
      const product = info.code;
      const segment = ctx.params.segment || '';
      let q = ctx.params.q || '';
      let sort = ctx.params.sort ? { key: ctx.params.sort, dir: ctx.params.dir === 'asc' ? 'asc' : 'desc' } : null;
      const bundle = await window.PSP.view('features', { period: ctx.params.period || '', product, segment });
      if (!ctx.alive()) return;
      const period = bundle.period;
      const when = periodShort(period.weeks);

      const groups = bundle.groups || [];
      const allRows = groups.flatMap((g) => g.rows);
      const scale = ui.barScale(allRows.map((r) => r.set_up_share));
      const base = () => ({ period: ctx.params.period || '', product, segment, q, sort: sort ? sort.key : '', dir: sort ? sort.dir : '' });
      const rowHref = (r) => `#/insights/features/${encodeURIComponent(r.key)}${qs(base())}`;

      const visible = () => {
        const needle = q.trim().toLowerCase();
        return groups.map((g) => ({ group: g.group, rows: g.rows.filter((r) => !needle || r.name.toLowerCase().includes(needle)) })).filter((g) => g.rows.length);
      };

      const columns = [
        { key: 'name', label: 'Feature', sort: true },
        { key: 'set_up', label: 'Set up now', numeric: true, sort: setUpSort, define: 'set_up', render: setUpCell },
        { key: 'in_use', label: `In use, ${when}`, numeric: true, sort: inUseSort, define: 'in_use', render: inUseCell },
        { key: 'of', label: 'In use of those set up', numeric: true, sort: ofSetUpValue, define: 'in_use_of_set_up', render: ofSetUpCell },
        { key: 'bar', label: 'Set up and in use', render: (r) => miniBar(r, scale) },
      ];

      const groupsEl = el('div', { class: 'stack feat-groups' });
      const countEl = el('p', { class: 'feat-count muted', role: 'status', 'aria-live': 'polite' });

      const drawGroups = (focus) => {
        const vis = visible();
        const total = vis.reduce((n, g) => n + g.rows.length, 0);
        countEl.textContent = q.trim() ? `Showing ${total} of ${allRows.length} features.` : '';
        if (!vis.length) {
          groupsEl.replaceChildren(ui.card({ title: 'Which features match?', body: ui.empty(q.trim() ? `No feature is called "${q.trim()}". Try a shorter name.` : 'No features to show.') }));
          return;
        }
        groupsEl.replaceChildren(...vis.map((g, gi) => ui.card({
          title: `${g.group}: which ones are set up, and in use?`,
          sub: 'Share of active sites. Select a feature to open its page.',
          body: ui.table({
            columns, rows: g.rows, sort, caption: g.group,
            rowHref,
            onSort: (s) => {
              sort = s;
              ctx.set({ sort: s.key, dir: s.dir }, { replace: true, silent: true });
              drawGroups({ gi, key: s.key });
            },
          }),
        })));
        if (focus) {
          const card = groupsEl.children[focus.gi];
          const btn = card && card.querySelector(`[data-fk="sort-${focus.key}"]`);
          if (btn) btn.focus({ preventScroll: true });
        }
      };

      const search = el('input', {
        type: 'search', 'data-fk': 'feature-search', value: q, placeholder: 'Feature name', autocomplete: 'off',
        oninput: (e) => {
          q = e.target.value;
          ctx.set({ q }, { replace: true, silent: true });
          drawGroups();
        },
      });
      const searchField = el('label', { class: 'field feat-search' }, el('span', { text: 'Search features' }), search);

      const exportTable = () => ({
        filename: `features-${product}-${period.weeks}-weeks.csv`,
        columns: [
          { key: 'group', label: 'Group' }, { key: 'feature', label: 'Feature' },
          { key: 'set_up_share', label: 'Set up now (share of sites)' }, { key: 'set_up_sites', label: 'Set up now (sites)' },
          { key: 'in_use_share', label: `In use, ${when} (share of sites)` }, { key: 'in_use_sites', label: `In use, ${when} (sites)` },
          { key: 'in_use_of_set_up', label: 'In use of those set up' },
        ],
        rows: visible().flatMap((g) => g.rows.map((r) => ({
          group: g.group, feature: r.name,
          set_up_share: shareText(r.set_up_share, r.set_up), set_up_sites: countText(r.set_up),
          in_use_share: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'None' : shareText(r.in_use_share, r.in_use),
          in_use_sites: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'None' : countText(r.in_use),
          in_use_of_set_up: r.set_up_only ? 'Set up only' : r.usage === 'none' ? 'n/a' : (r.in_use_of_set_up === null || r.in_use_of_set_up === undefined ? HIDDEN : `${r.in_use_of_set_up}%`),
        }))),
      });

      const bar = ui.filterBar({
        product: { value: product, allowAll: false, fallback: info.fallback, onChange: (code) => ctx.set({ product: code, segment: '' }) },
        segment: { value: segment, label: 'Segment', allLabel: 'All active sites', options: bundle.segments || [], onChange: (key) => ctx.set({ segment: key }) },
        extra: [ui.period({ period, onChange: (v) => ctx.set({ period: v }) }), searchField],
        actions: { copyLink: true, exportTable },
      });

      drawGroups();
      ui.mount(ctx.el, () => [
        ui.pageHeader({
          crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Features' }],
          title: 'Features',
          purpose: `Which ${info.name} features sites have set up, and how many of those were in use in the ${when}.`,
        }),
        bar,
        ui.coverage(bundle.coverage, { note: segment && bundle.segment_note ? bundle.segment_note : '' }),
        ruleLine(bundle.in_use_rule),
        countEl,
        groupsEl,
      ]);
      bar.refreshExport();
    },
  });

  // ---- Feature detail

  window.PSP.page('insights/features/:key', {
    title: 'Feature',
    group: 'Product insights',
    async render(ctx) {
      const info = ctx.product({ allowAll: false });
      const product = info.code;
      const key = ctx.params.key;
      // Detail pages cover all active sites, so the segment is not part of the request. The period is.
      const periodParam = ctx.params.period || '';
      const bundle = await window.PSP.view('features', { period: periodParam, product });
      if (!ctx.alive()) return;
      const period = bundle.period;
      const when = periodShort(period.weeks);

      const back = `#/insights/features${qs({ period: periodParam, product, segment: ctx.params.segment, q: ctx.params.q, sort: ctx.params.sort, dir: ctx.params.dir })}`;
      const backLink = el('a', { class: 'btn-link feat-back', href: back, text: '← Back to Features' });
      const d = bundle.details && bundle.details[key];
      const bar = ui.filterBar({
        product: { value: product, allowAll: false, onChange: (code) => window.PSP.go(`#/insights/features${qs({ period: periodParam, product: code })}`) },
        segment: { value: '', label: 'Segment', allLabel: 'All active sites', options: bundle.segments || [], disabled: true, reason: bundle.segment_note || 'Feature pages always cover all active sites.' },
        extra: [ui.period({ period, onChange: (v) => ctx.set({ period: v }) })],
        actions: { copyLink: true },
      });

      if (!d) {
        ctx.title('Feature not found');
        ui.mount(ctx.el, () => [
          ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Features', href: back }, { label: 'Not found' }], title: 'Feature not found', purpose: `${info.name} has no feature with that name.` }),
          backLink, bar, ui.coverage(bundle.coverage),
        ]);
        return;
      }

      const r = d.row;
      ctx.title(`${d.name} (${info.name})`);

      const noteSites = (count) => (count === 0 || count === null || count === undefined ? undefined : `About ${fmt.count(count)} sites`);
      const tiles = ui.tiles([
        { label: 'Set up now', value: r.set_up === 0 ? 'None' : r.set_up_share === null ? null : `${r.set_up_share}%`, note: noteSites(r.set_up) || 'Share of active sites', define: 'set_up' },
        {
          label: `In use, ${when}`,
          value: r.set_up_only ? 'Set up only' : r.usage === 'none' || r.in_use === 0 ? 'None' : r.in_use_share === null ? null : `${r.in_use_share}%`,
          note: r.set_up_only ? 'We cannot tell use from set-up for this feature.' : noteSites(r.in_use) || 'Share of active sites',
          define: 'in_use',
        },
        {
          label: `In use of those set up, ${when}`,
          value: r.set_up_only || r.usage === 'none' ? 'n/a' : r.in_use_of_set_up === null || r.in_use_of_set_up === undefined ? null : `${r.in_use_of_set_up}%`,
          note: 'Of the sites that set it up',
          define: 'in_use_of_set_up',
        },
      ]);

      // Items per site
      let bandsBody;
      if (r.usage === 'none') bandsBody = el('p', { class: 'muted', text: 'None. No site has set this up.' });
      else if (r.usage === 'few') bandsBody = el('p', { class: 'muted', text: 'Fewer than 10 sites set this up, so the split is hidden.' });
      else {
        bandsBody = ui.table({
          columns: [
            { key: 'label', label: 'Items per site' },
            { key: 'share', label: 'Share of sites that set it up', numeric: true, render: (b) => (b.sites === 0 ? 'None' : b.share === null ? HIDDEN : `${b.share}%`) },
            { key: 'sites', label: 'Sites', numeric: true, render: (b) => (b.sites === 0 ? 'None' : b.sites === null ? HIDDEN : `About ${fmt.count(b.sites)}`) },
          ],
          rows: d.bands || [], caption: 'Items per site',
        });
      }

      // Newer vs older
      let nvoBody;
      const nvo = d.newer_vs_older;
      if (!nvo) nvoBody = ui.notEnough('Each group needs 100 sites, and we show both groups or neither.');
      else {
        nvoBody = el('div', { class: 'stack' },
          ui.table({
            columns: [
              { key: 'label', label: 'Sites' },
              { key: 'sites', label: 'Sites in group', numeric: true, render: (g) => `About ${fmt.count(g.sites)}` },
              { key: 'set_up_share', label: 'Set up', numeric: true, render: (g) => (g.set_up_share === null ? HIDDEN : `${g.set_up_share}%`) },
              { key: 'in_use_share', label: 'In use', numeric: true, render: (g) => (r.set_up_only ? 'Set up only' : g.in_use_share === null ? HIDDEN : `${g.in_use_share}%`) },
            ],
            rows: [nvo.newer, nvo.older], caption: 'Newer and older sites',
          }),
          el('p', { class: 'muted feat-caveat', text: nvo.caveat }));
      }

      // Used alongside
      const alongside = d.alongside || [];
      const alongBody = alongside.length
        ? ui.barList(alongside, { unit: 'sites', label: (a) => a.name, href: (a) => `#/insights/features/${encodeURIComponent(a.key)}${qs({ period: periodParam, product })}` })
        : el('p', { class: 'muted', text: 'No other feature qualifies. A pair needs 10 sites with both and 10 with only this one.' });

      ui.mount(ctx.el, () => [
        ui.pageHeader({
          crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Features', href: back }, { label: d.name }],
          title: d.name,
          purpose: `${d.group} in ${info.name}. How many sites set it up, and how many use it.`,
        }),
        backLink,
        bar,
        ui.coverage(bundle.coverage),
        tiles,
        ruleLine(bundle.in_use_rule, false),
        el('p', { class: 'muted feat-now-note', text: 'The cards below are always now, whatever the period: set up now, and in use in the last 28 days.' }),
        el('div', { class: 'card-grid' },
          ui.card({ title: 'How many does each site set up?', sub: 'Among sites that set it up now.', body: bandsBody }),
          ui.card({ title: 'What is it used alongside?', sub: 'Share of the sites that set this up now that also set up the other.', define: 'used_alongside', body: alongBody })),
        ui.card({ title: 'How do newer and older sites compare?', sub: 'Context only. It never decides anything. In use here is the last 28 days.', define: 'newer_vs_older', body: nvoBody }),
      ]);
    },
  });
})();
