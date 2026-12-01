/* WordPress page. Same pattern as the PHP page; the shared parts live in php.js (PSP.versionTopic). */
(() => {
  'use strict';
  const PSP = window.PSP;
  const { ui, fmt } = PSP;

  const cfg = {
    view: 'wordpress',
    crumb: 'WordPress',
    purpose: 'Which WordPress versions sites run, and what happens if we raise the minimum.',
    versionHeader: 'WordPress version',
    exportColumns: [
      { key: 'released_at', label: 'Released', value: (r) => r.released_at || '' },
      { key: 'latest', label: 'Latest', value: (r) => (r.latest ? 'Yes' : '') },
    ],
    rowSub: (r) => {
      if (r.released_at === undefined) return null;
      if (r.released_at === null) return 'Release date unknown';
      return `Released ${PSP.shortDate(r.released_at)}${r.older_than_year ? ', over a year ago' : ''}`;
    },
    rowBadge: (r) => (r.latest ? 'Latest' : null),
    byProductQuestion: (name) => `Which WordPress versions do ${name} sites run?`,
    versionsPanel(bundle, st) {
      const v = bundle.versions;
      const latest = v.rows.find((r) => r.latest);
      return [
        ui.tiles([
          { label: 'On a release older than a year', value: bundle.older_than_year_share === null ? null : `${bundle.older_than_year_share}%`, note: 'Share of sites in this view' },
          { label: 'Latest version in use', value: latest ? latest.label : null, note: 'The highest any site in this view runs' },
          { label: 'Sites in this view', value: v.total === null ? null : `About ${fmt.count(v.total)}`, note: 'Rounded, opted-in sites', define: 'active_site' },
        ]),
        ui.card({
          title: 'Which WordPress versions are sites on?',
          sub: st.segment ? 'Share of the sites in the segment, newest version first.' : 'Share of active sites, newest version first.',
          body: ui.barList(v.rows, { other: v.other, sub: cfg.rowSub, badge: cfg.rowBadge }),
        }),
      ];
    },
  };

  PSP.page('insights/wordpress', {
    title: 'WordPress',
    group: 'Product insights',
    render: (ctx) => PSP.versionTopic.render(ctx, cfg),
  });
})();
