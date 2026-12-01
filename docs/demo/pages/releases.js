/* Releases: which release sites are on, how fast new ones are adopted, and whether one hurt anyone. */
(() => {
  'use strict';
  const { el, ui, fmt } = window.PSP;

  const TABS = [
    { id: 'versions', label: 'Versions' },
    { id: 'adoption', label: 'Adoption' },
    { id: 'check', label: 'Release check' },
  ];
  const NOT_ENOUGH = 'Not enough data yet';

  const weeks = (n) => (n === null || n === undefined ? 'Not yet' : `${Number(n).toFixed(1)} weeks`);
  const rate = (r) => (r ? fmt.range(r) : NOT_ENOUGH);
  const behindLabel = (r) => (r.latest ? 'Latest' : r.behind >= 1 ? `${r.behind} behind` : null);

  function versionsPanel(b) {
    const v = b.versions;
    const latest = v.rows.find((r) => r.latest);
    const rows = v.rows;
    const scale = ui.barScale([...rows.map((r) => r.share), v.other ? v.other.share : null]);
    return [
      ui.tiles([
        { label: 'On the latest release', value: latest ? fmt.share(latest.share) : null, note: latest ? `Release ${latest.label}` : undefined, define: 'latest_release' },
        { label: b.segment ? 'Sites in this segment' : 'Active sites', value: v.total === null ? null : fmt.count(v.total), note: 'Rounded to the nearest 5', define: 'active_site' },
        { label: 'Auto-updates on', value: v.auto_updates_share === null ? null : fmt.share(v.auto_updates_share), note: 'Of sites that report it', define: 'auto_updates' },
      ]),
      ui.card({
        title: `Which ${b.scope.name} release are sites on?`,
        sub: b.segment ? `Share of sites in the segment "${b.segment.label}". 11.4.1 counts as 11.4.` : 'Share of active sites. 11.4.1 counts as 11.4.',
        define: 'releases_behind',
        body: rows.length
          ? ui.barList(rows, { other: v.other, scale, badge: behindLabel, sub: (r) => (r.released_at ? `Released ${window.PSP.shortDate(r.released_at)}` : null) })
          : ui.empty('No releases to show yet.'),
      }),
    ];
  }

  function adoptionPanel(b) {
    const curves = b.curves || [];
    const ms = b.milestones || [];
    return [
      ui.card({
        title: 'How fast are new releases adopted?',
        sub: `Share of ${b.scope.name} sites on each release or newer, by weeks since it shipped. Always all active sites.`,
        body: curves.length ? ui.withTable(ui.adoptionChart(curves, { maxWeeks: 8 }), ui.adoptionTable(curves)) : ui.empty('No release has an adoption curve yet.'),
      }),
      ui.card({
        title: 'How long does a release take to reach a quarter, half and three quarters of sites?',
        sub: '"Not yet" means the release has not got there.',
        define: 'adoption_milestones',
        body: ms.length ? ui.table({
          caption: 'Weeks to reach each share of active sites',
          columns: [
            { key: 'release', label: 'Release' },
            { key: 'released_at', label: 'Released', render: (r) => window.PSP.shortDate(r.released_at) },
            { key: 'age_weeks', label: 'Age', numeric: true, render: (r) => weeks(r.age_weeks) },
            { key: 'weeks_to_25', label: 'To reach 25%', numeric: true, render: (r) => weeks(r.weeks_to_25) },
            { key: 'weeks_to_50', label: 'To reach 50%', numeric: true, render: (r) => weeks(r.weeks_to_50) },
            { key: 'weeks_to_75', label: 'To reach 75%', numeric: true, render: (r) => weeks(r.weeks_to_75) },
          ],
          rows: ms,
        }) : ui.empty('No milestones yet.'),
      }),
    ];
  }

  function checkPanel(b) {
    const s = b.check;
    const has = s && s.rows && s.rows.length;
    return [
      ui.card({
        title: 'Did a release hurt anyone?',
        sub: has ? `A smoke alarm, not proof. Sites that updated in the first ${s.window_days} days after each release, followed for 14 days. Releases newer than ${s.window_days + 14} days aren't compared yet.` : null,
        define: 'release_check',
        body: has ? [
          ui.table({
            caption: 'Release check',
            columns: [
              { key: 'release', label: 'Release' },
              { key: 'updated', label: `Updated in the first ${s.window_days} days`, numeric: true, render: (r) => fmt.count(r.updated) },
              { key: 'deactivated', label: 'Deactivated within 14 days', numeric: true, render: (r) => rate(r.deactivated) },
              { key: 'quiet', label: 'Went quiet within 14 days', numeric: true, render: (r) => rate(r.quiet) },
              { key: 'downgraded', label: 'Moved back to an older release', numeric: true, render: (r) => rate(r.downgraded) },
            ],
            rows: s.rows,
          }),
          el('p', { class: 'muted rel-note', text: 'Rates need 100 updated sites and show a 95% range. Reactivations within 48 hours are not counted as deactivations.' }),
        ] : ui.empty('No release is old enough to compare yet.'),
      }),
    ];
  }

  function exportFor(tab, b) {
    if (!b) return null;
    if (tab === 'adoption') {
      return { filename: `releases-milestones-${b.scope.product}.csv`, columns: [
        { key: 'release', label: 'Release' }, { key: 'released_at', label: 'Released' }, { key: 'age_weeks', label: 'Age in weeks' },
        { key: 'weeks_to_25', label: 'Weeks to 25%', value: (r) => weeks(r.weeks_to_25) },
        { key: 'weeks_to_50', label: 'Weeks to 50%', value: (r) => weeks(r.weeks_to_50) },
        { key: 'weeks_to_75', label: 'Weeks to 75%', value: (r) => weeks(r.weeks_to_75) },
      ], rows: b.milestones || [] };
    }
    if (tab === 'check') {
      const rows = b.check ? b.check.rows : [];
      return { filename: `release-check-${b.scope.product}.csv`, columns: [
        { key: 'release', label: 'Release' }, { key: 'updated', label: 'Updated', value: (r) => fmt.count(r.updated) },
        { key: 'deactivated', label: 'Deactivated within 14 days', value: (r) => rate(r.deactivated) },
        { key: 'quiet', label: 'Went quiet within 14 days', value: (r) => rate(r.quiet) },
        { key: 'downgraded', label: 'Moved back to an older release', value: (r) => rate(r.downgraded) },
      ], rows };
    }
    const rows = b.versions.rows.concat(b.versions.other ? [{ label: b.versions.other.label, sites: b.versions.other.sites, share: b.versions.other.share }] : []);
    return { filename: `releases-${b.scope.product}.csv`, columns: [
      { key: 'label', label: 'Release' }, { key: 'released_at', label: 'Released', value: (r) => (r.released_at ? r.released_at.slice(0, 10) : '') },
      { key: 'share', label: 'Share of sites', value: (r) => fmt.share(r.share) }, { key: 'sites', label: 'Sites', value: (r) => fmt.count(r.sites) },
      { key: 'behind', label: 'Releases behind', value: (r) => (r.latest ? 'Latest' : r.behind === null || r.behind === undefined ? '' : r.behind) },
    ], rows };
  }

  window.PSP.page('insights/releases', {
    title: 'Releases',
    group: 'Product insights',
    async render(ctx) {
      const p = ctx.product({ allowAll: false });
      const tab = TABS.some((t) => t.id === ctx.params.tab) ? ctx.params.tab : 'versions';
      const segment = ctx.params.segment || '';

      const promise = ctx.view('releases', { product: p.code, segment });
      let b;
      try {
        b = ctx.reason === 'params' && ctx.el.children.length ? await ui.loading(ctx.el, promise) : await promise;
      } catch (e) {
        // A segment left over from another product: drop it and ask again.
        if (segment && /segment/i.test(e.message)) { ctx.set({ segment: '' }, { replace: true }); return; }
        throw e;
      }
      if (!ctx.alive()) return;

      const segmentApplies = tab === 'versions';
      let bar;
      ui.mount(ctx.el, () => {
        bar = ui.filterBar({
          product: { value: p.code, allowAll: false, fallback: p.fallback, onChange: (code) => ctx.set({ product: code, segment: '' }) },
          segment: {
            value: segment, label: 'Segment', allLabel: 'All active sites', options: b.segments || [],
            disabled: !segmentApplies, reason: segmentApplies ? '' : b.segment_note,
            onChange: (key) => ctx.set({ segment: key }),
          },
          actions: { copyLink: true, exportTable: () => exportFor(tab, b) },
        });
        const panel = tab === 'adoption' ? adoptionPanel(b) : tab === 'check' ? checkPanel(b) : versionsPanel(b);
        return [
          ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Releases' }], title: 'Releases', purpose: 'Which release sites are on, how fast new ones are adopted, and whether one hurt anyone.' }),
          bar,
          ui.coverage(b.coverage),
          segmentApplies && b.segment ? el('p', { class: 'muted rel-note', text: b.segment_note }) : null,
          ui.tabs({ tabs: TABS, value: tab, label: 'Releases views', onChange: (id) => ctx.set({ tab: id }) }),
          ui.tabPanel(tab, el('div', { class: 'stack rel-panel' }, panel)),
        ];
      });
      if (bar && bar.refreshExport) bar.refreshExport();
    },
  });
})();
