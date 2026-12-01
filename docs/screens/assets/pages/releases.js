/* Releases: which release sites are on, how fast new ones are adopted, and whether one hurt anyone.
   A port of console/pages/releases.js. The three tab panels are all in the markup; the inactive ones are hidden. */
(() => {
  'use strict';
  const S = window.Screens;
  const { esc, fmt, h } = S;

  const TABS = ['versions', 'adoption', 'check'];
  const NOT_ENOUGH = 'Not enough data yet';

  const weeks = (n) => (n === null || n === undefined ? 'Not yet' : `${Number(n).toFixed(1)} weeks`);
  const rate = (r) => (r ? fmt.range(r) : NOT_ENOUGH);
  const behindLabel = (r) => (r.latest ? 'Latest' : r.behind >= 1 ? `${r.behind} behind` : null);
  const tabOf = (p) => (TABS.includes(p.tab) ? p.tab : 'versions');

  /** The options of the Segment select (the same words as the console's filter bar). */
  function segmentOptions(list) {
    const fmtOpt = (o) => ({ value: o.key, label: o.reason ? `${o.label} (${o.reason})` : o.sites !== undefined ? `${o.label} (${fmt.count(o.sites)})` : o.label, disabled: !!o.disabled });
    const grouped = list.length && list[0].options;
    return [{ value: '', label: 'All active sites' }, ...(grouped ? list.map((g) => ({ group: g.group, options: g.options.map(fmtOpt) })) : list.map(fmtOpt))];
  }

  function versionsPanel(b) {
    const v = b.versions;
    const latest = v.rows.find((r) => r.latest);
    const rows = v.rows;
    const scale = S.barScale([...rows.map((r) => r.share), v.other ? v.other.share : null]);
    return [
      S.tiles([
        { label: 'On the latest release', value: latest ? fmt.share(latest.share) : null, note: latest ? `Release ${latest.label}` : undefined, define: 'latest_release' },
        { label: b.segment ? 'Sites in this segment' : 'Active sites', value: v.total === null ? null : fmt.count(v.total), note: 'Rounded to the nearest 5', define: 'active_site' },
        { label: 'Auto-updates on', value: v.auto_updates_share === null ? null : fmt.share(v.auto_updates_share), note: 'Of sites that report it', define: 'auto_updates' },
      ]),
      S.card({
        title: `Which ${b.scope.name} release are sites on?`,
        sub: b.segment ? `Share of sites in the segment "${b.segment.label}". 11.4.1 counts as 11.4.` : 'Share of active sites. 11.4.1 counts as 11.4.',
        define: 'releases_behind',
        body: rows.length
          ? S.barList(rows, { other: v.other, scale, badge: behindLabel, sub: (r) => (r.released_at ? `Released ${S.shortDate(r.released_at)}` : null) })
          : S.empty('No releases to show yet.'),
      }),
    ].join('');
  }

  function adoptionPanel(b) {
    const curves = b.curves || [];
    const ms = b.milestones || [];
    return [
      S.card({
        title: 'How fast are new releases adopted?',
        sub: `Share of ${b.scope.name} sites on each release or newer, by weeks since it shipped. Always all active sites.`,
        body: curves.length ? S.withTable(S.adoptionChart(curves, { maxWeeks: 8 }), S.adoptionTable(curves)) : S.empty('No release has an adoption curve yet.'),
      }),
      S.card({
        title: 'How long does a release take to reach a quarter, half and three quarters of sites?',
        sub: '"Not yet" means the release has not got there.',
        define: 'adoption_milestones',
        body: ms.length ? S.table({
          caption: 'Weeks to reach each share of active sites',
          columns: [
            { key: 'release', label: 'Release' },
            { key: 'released_at', label: 'Released', render: (r) => esc(S.shortDate(r.released_at)) },
            { key: 'age_weeks', label: 'Age', numeric: true, render: (r) => esc(weeks(r.age_weeks)) },
            { key: 'weeks_to_25', label: 'To reach 25%', numeric: true, render: (r) => esc(weeks(r.weeks_to_25)) },
            { key: 'weeks_to_50', label: 'To reach 50%', numeric: true, render: (r) => esc(weeks(r.weeks_to_50)) },
            { key: 'weeks_to_75', label: 'To reach 75%', numeric: true, render: (r) => esc(weeks(r.weeks_to_75)) },
          ],
          rows: ms,
        }) : S.empty('No milestones yet.'),
      }),
    ].join('');
  }

  function checkPanel(b) {
    const s = b.check;
    const has = s && s.rows && s.rows.length;
    return S.card({
      title: 'Did a release hurt anyone?',
      sub: has ? `A smoke alarm, not proof. Sites that updated in the first ${s.window_days} days after each release, followed for 14 days. Releases newer than ${s.window_days + 14} days aren't compared yet.` : null,
      define: 'release_check',
      body: has ? [
        S.table({
          caption: 'Release check',
          columns: [
            { key: 'release', label: 'Release' },
            { key: 'updated', label: `Updated in the first ${s.window_days} days`, numeric: true, render: (r) => esc(fmt.count(r.updated)) },
            { key: 'deactivated', label: 'Deactivated within 14 days', numeric: true, render: (r) => esc(rate(r.deactivated)) },
            { key: 'quiet', label: 'Went quiet within 14 days', numeric: true, render: (r) => esc(rate(r.quiet)) },
            { key: 'downgraded', label: 'Moved back to an older release', numeric: true, render: (r) => esc(rate(r.downgraded)) },
          ],
          rows: s.rows,
        }),
        h('p', { class: 'muted rel-note' }, 'Rates need 100 updated sites and show a 95% range. Reactivations within 48 hours are not counted as deactivations.'),
      ].join('') : S.empty('No release is old enough to compare yet.'),
    });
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

  S.page({
    defaults: { product: 'tl', tab: 'versions', segment: '' },
    product: { allowAll: false },
    reset: { product: ['segment'] },

    async load(p, opts) {
      try {
        return await S.view('releases', { product: p.product, segment: p.segment }, opts);
      } catch (e) {
        // A segment left over from another product: drop it and ask again.
        if (p.segment && /segment/i.test(e.message)) {
          const next = { ...S.params() };
          delete next.segment;
          S.writeLink(next, { replace: true });
          return S.view('releases', { product: p.product, segment: '' }, opts);
        }
        throw e;
      }
    },

    regions(b, p, ctx) {
      const tab = tabOf(p);
      const segmentApplies = tab === 'versions';
      return {
        segment: S.select({
          label: 'Segment', value: b.segment ? b.segment.key : '', options: segmentOptions(b.segments || []), fk: 'filter-segment', param: 'segment', inner: true,
          disabled: !segmentApplies, reason: segmentApplies ? '' : b.segment_note,
        }),
        note: ctx.fallback ? esc(`Showing ${S.productName(p.product)}. This page is per product.`) : '',
        coverage: S.coverage(b.coverage),
        segnote: segmentApplies && b.segment ? esc(b.segment_note) : '',
        versions: versionsPanel(b),
        adoption: adoptionPanel(b),
        check: checkPanel(b),
      };
    },

    exportTable: (b, p) => exportFor(tabOf(p), b),
  });
})();
