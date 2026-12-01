/* Style guide: every shared component with realistic sample data. Reached at #/_styleguide. */
(() => {
  'use strict';
  const { el, ui, fmt } = window.PSP;

  const coverage = {
    sites: 410, help_me_succeed_share: 62, census: false,
    consent: { asked: 1250, anonymous_share: 31, identified_share: 62, declined_share: 7 },
    skew: 'Opted-in sites run newer PHP and update faster than the rest, so read these as a best case.',
  };
  const releases = [
    { label: '11.5', share: 59, sites: 240, latest: true, released_at: '2026-10-20' },
    { label: '11.4', share: 24, sites: 100, behind: 1, released_at: '2026-09-02' },
    { label: '11.3', share: 9, sites: 35, behind: 2, released_at: '2026-07-21' },
    { label: '11.2', share: null, sites: null, behind: 3, released_at: '2026-06-10' },
  ];
  const features = [
    { label: 'Lightbox', outer: 46, inner: 29, note: '29% in use' },
    { label: 'Slide-in', outer: 32, inner: 20, note: '20% in use' },
    { label: 'Ribbon', outer: 12, inner: null, note: 'set up only' },
    { label: 'Screen filler', outer: null, inner: null },
  ];
  const services = [
    { name: 'Kit (ConvertKit)', connected: 38, live: 27, used12: 31, volume: 41, relied: 'about 25' },
    { name: 'Mailchimp', connected: 29, live: 21, used12: 25, volume: 38, relied: 'about 15' },
    { name: 'AWeber', connected: 6, live: 3, used12: 4, volume: 21, relied: 'fewer than 10' },
    { name: 'Sendy', connected: 1, live: null, used12: 1, volume: 0, relied: 'none' },
  ];
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 8, 7 + i * 7));
    const activated = [150, 165, 140, 180, 175, 160, 190, 205, 185, 170, 195, 210][i];
    const deactivated = [45, 50, 40, 55, 60, 45, 50, 65, 55, 50, 60, 70][i];
    return { week: i + 1, start: d.toISOString().slice(0, 10), activated, first_seen: Math.round(activated * 0.8 / 5) * 5, came_back: Math.round(activated * 0.2 / 5) * 5, deactivated, net: activated - deactivated };
  });
  const curves = [
    { release: '11.5', released_at: '2026-10-20', points: [{ weeks: 0, share: 0 }, { weeks: 1, share: 18 }, { weeks: 2, share: 33 }, { weeks: 3, share: 46 }, { weeks: 4, share: 55 }, { weeks: 5, share: 59, live: true }] },
    { release: '11.4', released_at: '2026-09-02', points: [{ weeks: 0, share: 0 }, { weeks: 1, share: 12 }, { weeks: 2, share: 22 }, { weeks: 4, share: 38 }, { weeks: 6, share: 51 }, { weeks: 8, share: 60 }] },
    { release: '11.3', released_at: '2026-07-21', points: [{ weeks: 0, share: 0 }, { weeks: 1, share: 9 }, { weeks: 2, share: 15 }, { weeks: 4, share: 29 }, { weeks: 6, share: 41 }, { weeks: 8, share: 48 }] },
  ];
  const activations = {
    series: weeks,
    markers: [{ released_at: '2026-09-22T00:00:00Z', version: '11.4.1', week: 3 }, { released_at: '2026-10-20T00:00:00Z', version: '11.5', week: 7 }],
    product: { name: 'Thrive Leads' }, weeks: 12,
  };

  function section(title, note, ...body) {
    return el('section', { class: 'sg-section' }, el('h2', { text: title }), note ? el('p', { class: 'sg-note', text: note }) : null, ...body);
  }

  function swatches(names) {
    return el('div', { class: 'sg-swatches' }, names.map((n) => el('div', { class: 'sg-swatch' }, el('i', { style: { background: `var(${n})` } }), n)));
  }

  window.PSP.page('_styleguide', {
    title: 'Style guide',
    group: 'Design',
    render(ctx) {
      const p = ctx.params;
      const tab = p.tab || 'versions';
      const sort = { key: p.sort || 'live', dir: p.dir || 'desc' };
      const productInfo = ctx.product({ allowAll: p.allowAll !== '0' });
      const segment = p.segment || '';

      const tableCols = [
        { key: 'name', label: 'Service', sort: true },
        { key: 'connected', label: 'Connected', numeric: true, sort: true, define: 'set_up', render: (r) => `${r.connected}%` },
        { key: 'live', label: 'Used on a live form', numeric: true, sort: true, define: 'used_live_form', render: (r) => (r.live === null ? fmt.HIDDEN : `${r.live}%`) },
        { key: 'used12', label: 'Used in 12 months', numeric: true, sort: true, define: 'used_12m', render: (r) => `${r.used12}%` },
        { key: 'volume', label: 'Share of volume', numeric: true, sort: true, define: 'share_of_volume', render: (r) => `${r.volume}%` },
        { key: 'relied', label: 'Relied on alone', numeric: true, define: 'relied_alone' },
      ];
      const exportRows = () => ({ filename: 'integrations.csv', columns: tableCols.map((c) => ({ key: c.key, label: c.label })), rows: services });

      const filterBar = ui.filterBar({
        product: { value: productInfo.code, allowAll: p.allowAll !== '0', fallback: productInfo.fallback, onChange: (v) => ctx.set({ product: v }) },
        segment: {
          value: segment, onChange: (v) => ctx.set({ segment: v }),
          options: [
            { group: 'Release', options: [{ key: 'release:11.5', label: 'On 11.5', sites: 240 }, { key: 'release:11.4', label: 'On 11.4', sites: 100 }] },
            { group: 'Language', options: [{ key: 'lang:de', label: 'Site in German', sites: 25, disabled: true, reason: 'under 50 sites' }] },
          ],
        },
        extra: [ui.select({ label: 'Period', value: p.period || '12', options: [{ value: '4', label: 'Last 4 weeks' }, { value: '12', label: 'Last 12 weeks' }, { value: '26', label: 'Last 26 weeks' }], fk: 'period', onChange: (v) => ctx.set({ period: v }) })],
        actions: { copyLink: true, exportTable: exportRows },
      });

      const versionsPanel = ui.tabPanel('versions', [
        ui.tiles([
          { label: 'On the latest release', value: '59%', note: 'Thrive Leads 11.5', define: 'latest_release' },
          { label: 'Active sites', value: '410', note: 'About, rounded to 5', define: 'active_site' },
          { label: 'Auto-updates on', value: '71%', note: 'Of active sites', define: 'auto_updates' },
          { label: 'On PHP with no security fixes', value: null, note: 'Hidden to protect small groups', define: 'unsupported_php' },
        ]),
        el('div', { class: 'card-grid' },
          ui.card({
            title: 'Which release are sites on?', sub: 'Share of active sites. 11.4.1 counts as 11.4.', define: 'latest_release',
            viewAll: { href: '#/insights/releases' },
            body: ui.barList(releases, { other: { label: 'Other', share: 8, sites: 35 }, badge: (r) => (r.latest ? 'Latest' : r.behind >= 2 ? `${r.behind} behind` : null), sub: (r) => `Released ${window.PSP.shortDate(r.released_at)}` }),
          }),
          ui.card({
            title: 'Which features are set up, and used?', sub: 'Share of active sites, on one scale.', define: 'in_use',
            viewAll: { href: '#/insights/features', label: 'View all' },
            body: ui.nestedBars(features, { onSelect: () => window.PSP.toast('A row that opens a detail page') }),
          }))]);

      const adoptionPanel = ui.tabPanel('adoption', [
        ui.card({ title: 'How fast are releases adopted?', sub: 'Share of active sites on each release or newer, by weeks since it shipped.', body: ui.withTable(ui.adoptionChart(curves), ui.adoptionTable(curves)) }),
        ui.card({ title: 'Weekly activations and deactivations', sub: 'Activations above the line, deactivations below. Dashed lines are releases.', define: 'activated', body: ui.withTable(ui.activationsChart(activations), ui.activationsTable(activations)) }),
      ]);

      const statesPanel = ui.tabPanel('states', [
        el('div', { class: 'card-grid' },
          ui.card({ title: 'Empty', body: ui.empty('No integrations are connected yet.') }),
          ui.card({ title: 'Not enough data', body: ui.notEnough('A rate needs 100 sites in the group. This group has about 60.') }),
          ui.card({ title: 'Error', body: ui.errorState('The demo server did not answer.', { retry: () => window.PSP.toast('Trying again') }) })),
      ]);

      const root = [
        ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Style guide' }], title: 'Style guide', purpose: 'Every shared component with sample data. Not part of the product; this page is for people building the console.' }),
        filterBar,
        ui.coverage(coverage, { note: segment ? 'Showing the segment you chose. Trends and checks cover all sites.' : '' }),
        ui.tabs({ tabs: [{ id: 'versions', label: 'Versions' }, { id: 'adoption', label: 'Adoption' }, { id: 'states', label: 'States' }], value: tab, onChange: (t) => ctx.set({ tab: t }), label: 'Style guide sections' }),
        tab === 'adoption' ? adoptionPanel : tab === 'states' ? statesPanel : versionsPanel,

        ui.card({
          title: 'Which services do sites use?', sub: '3 services cover 80% of live use. 1 is a candidate to retire.', define: 'retirement_check',
          body: ui.table({
            columns: tableCols, rows: services, sort,
            onSort: (s) => ctx.set({ sort: s.key, dir: s.dir }, { replace: true }),
            rowHref: (r) => `#/_styleguide?tab=${tab}&service=${encodeURIComponent(r.name)}`,
            footer: { name: 'All services', connected: '62%', live: '45%', used12: '55%', volume: '100%', relied: 'about 40' },
            caption: 'Integrations',
          }),
        }),

        section('Bar list, small multiples', 'Bars on one scale across cards so they compare honestly. A share of 1 to 9 sites shows "fewer than 10".',
          el('div', { class: 'card-grid' }, ['Thrive Leads', 'Thrive Apprentice'].map((n, i) => ui.card({
            title: n, body: ui.barList([{ label: 'PHP 8.3', share: i ? 41 : 52, sites: i ? 110 : 210 }, { label: 'PHP 8.2', share: i ? 30 : 27, sites: i ? 80 : 110 }, { label: 'PHP 8.1', share: i ? 18 : 14, sites: i ? 50 : 55 }, { label: 'PHP 7.4', share: null, sites: null }], { scale: 60, other: { label: 'Other', share: i ? 11 : 7, sites: i ? 30 : 30 }, sub: (r) => ui.status(r.label === 'PHP 8.3' ? 'good' : r.label === 'PHP 8.2' ? 'good' : r.label === 'PHP 8.1' ? 'warning' : 'critical', r.label === 'PHP 8.1' ? 'Security fixes only' : r.label === 'PHP 7.4' ? 'End of life' : 'Supported') }),
          })))),

        section('Status, badges, callouts', 'Status always has an icon and a label. The accent marks what needs a decision.',
          el('div', { class: 'sg-row' }, [['good', 'Supported'], ['warning', 'Security fixes only'], ['serious', 'Deactivated'], ['critical', 'End of life'], ['neutral', 'Unknown']].map(([k, l]) => ui.status(k, l)), ui.badge('Latest'), ui.badge('2 behind'), ui.badge('Needs attention', 'accent')),
          ui.callout({ text: 'PHP 8.1 loses security fixes on Jan 1. Sites on unsupported PHP go from 18% to 44%.', href: '#/insights/php?tab=whatif' }),
          ui.callout({ text: 'All clear. Nothing changed that needs a decision this week.', quiet: true })),

        section('Definitions, toasts, buttons', 'Select the ? to read how a measure is counted. Esc closes it.',
          el('div', { class: 'sg-row' },
            el('span', {}, '4-week deactivation rate ', ui.define('deactivation_rate_4w')),
            el('span', {}, 'Fewer than 10 ', ui.define('fewer_than_10')),
            el('button', { type: 'button', class: 'btn', text: 'Show a toast', onclick: () => window.PSP.toast('Link copied') }),
            el('button', { type: 'button', class: 'btn', text: 'Toast with Undo', onclick: () => window.PSP.toast('Comment removed', '', { duration: 10000, action: { label: 'Undo', onClick: () => window.PSP.toast('Comment restored') } }) }),
            el('button', { type: 'button', class: 'btn btn-primary', text: 'Primary (one per page)' }),
            el('button', { type: 'button', class: 'btn-link', text: 'Text link button' }),
            ui.segmented({ label: 'Example', value: p.seg || 'dashboard', options: [{ value: 'dashboard', label: 'Dashboard' }, { value: 'site', label: 'Site' }], onChange: (v) => ctx.set({ seg: v }) }))),

        section('Color tokens', 'Data colors are separate from the accent. The accent never colors a data mark.',
          swatches(['--bg', '--surface', '--surface-2', '--surface-3', '--border', '--border-strong', '--text', '--text-2', '--text-3', '--accent', '--accent-soft']),
          swatches(['--series-1', '--series-2', '--series-3', '--ord-light', '--ord-dark', '--good', '--warning', '--serious', '--critical', '--neutral'])),

        section('Type scale', 'Sizes 12, 13, 14, 16, 20 and 28; weights 400, 500 and 600.',
          el('div', { class: 'sg-type' },
            el('div', { style: { fontSize: '28px', fontWeight: '600' }, text: '28 semibold, 410 sites' }),
            el('div', { style: { fontSize: '20px', fontWeight: '600' }, text: '20 semibold, page title' }),
            el('div', { style: { fontSize: '16px', fontWeight: '600' }, text: '16 semibold, card title' }),
            el('div', { text: '14 regular, body text and table cells' }),
            el('div', { style: { fontSize: '13px' }, class: 'muted', text: '13 regular, notes and filters' }),
            el('div', { style: { fontSize: '12px' }, class: 'muted', text: '12 regular, chart labels and captions' }))),
      ];
      ui.mount(ctx.el, () => root);
    },
  });
})();
