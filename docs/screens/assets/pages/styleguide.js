/* Style guide: every shared component with realistic sample data. A port of console/pages/_styleguide.js.
   Nothing here comes from the server: the sample data is below. The header, filter bar, tab list, color tokens
   and type scale are markup in styleguide.html; the components in use are regions, rendered from this data. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;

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

  /** The console's hash links map one to one onto the screen files. */
  const link = (hash) => hash.replace(/^#\/insights\/?/, '').replace(/^(\w*)/, '$1.html');

  const tableCols = [
    { key: 'name', label: 'Service', sort: true },
    { key: 'connected', label: 'Connected', numeric: true, sort: true, define: 'set_up', render: (r) => esc(`${r.connected}%`) },
    { key: 'live', label: 'Used on a live form', numeric: true, sort: true, define: 'used_live_form', render: (r) => esc(r.live === null ? fmt.HIDDEN : `${r.live}%`) },
    { key: 'used12', label: 'Used in 12 months', numeric: true, sort: true, define: 'used_12m', render: (r) => esc(`${r.used12}%`) },
    { key: 'volume', label: 'Share of volume', numeric: true, sort: true, define: 'share_of_volume', render: (r) => esc(`${r.volume}%`) },
    { key: 'relied', label: 'Relied on alone', numeric: true, define: 'relied_alone' },
  ];

  const section = (title, note, ...body) => h('h2', {}, esc(title)) + (note ? h('p', { class: 'sg-note' }, esc(note)) : '') + body.join('');

  /** An error state whose button shows a toast, as the console's sample does (the shared one reloads the page). */
  const errorSample = (message) => h('div', { class: 'state is-error', role: 'alert' },
    h('span', { class: 'state-icon', 'aria-hidden': 'true' }, '!'), h('strong', {}, "That didn't load"), h('p', {}, esc(message)),
    h('button', { type: 'button', class: 'btn', 'data-sg-toast': 'Trying again' }, 'Try again'));

  // Buttons that show a toast, wired once for the whole page.
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-sg-toast]');
    if (!t) return;
    const kind = t.getAttribute('data-sg-toast');
    if (kind === 'undo') S.toast('Comment removed', '', { duration: 10000, action: { label: 'Undo', onClick: () => S.toast('Comment restored') } });
    else S.toast(kind);
  });

  S.page({
    defaults: { product: 'all', segment: '', period: '12', tab: 'versions', seg: 'dashboard', sort: 'live', dir: 'desc' },
    product: { allowAll: true },

    load: () => Promise.resolve({}),

    regions(data, p) {
      const tab = p.tab || 'versions';
      const sort = { key: p.sort || 'live', dir: p.dir || 'desc' };
      const segment = p.segment || '';
      const panel = (id, children) => S.tabPanel(id, children, { hidden: tab !== id });

      const versions = panel('versions', [
        S.tiles([
          { label: 'On the latest release', value: '59%', note: 'Thrive Leads 11.5', define: 'latest_release' },
          { label: 'Active sites', value: '410', note: 'About, rounded to 5', define: 'active_site' },
          { label: 'Auto-updates on', value: '71%', note: 'Of active sites', define: 'auto_updates' },
          { label: 'On PHP with no security fixes', value: null, note: 'Hidden to protect small groups', define: 'unsupported_php' },
        ]),
        h('div', { class: 'card-grid' },
          S.card({
            title: 'Which release are sites on?', sub: 'Share of active sites. 11.4.1 counts as 11.4.', define: 'latest_release',
            viewAll: { href: link('#/insights/releases') },
            body: S.barList(releases, { other: { label: 'Other', share: 8, sites: 35 }, badge: (r) => (r.latest ? 'Latest' : r.behind >= 2 ? `${r.behind} behind` : null), sub: (r) => `Released ${S.shortDate(r.released_at)}` }),
          }),
          S.card({
            title: 'Which features are set up, and used?', sub: 'Share of active sites, on one scale.', define: 'in_use',
            viewAll: { href: link('#/insights/features'), label: 'View all' },
            body: S.nestedBars(features, { select: () => ({ 'data-sg-toast': 'A row that opens a detail page' }) }),
          })),
      ].join(''));

      const adoption = panel('adoption', [
        S.card({ title: 'How fast are releases adopted?', sub: 'Share of active sites on each release or newer, by weeks since it shipped.', body: S.withTable(S.adoptionChart(curves), S.adoptionTable(curves)) }),
        S.card({ title: 'Weekly activations and deactivations', sub: 'Activations above the line, deactivations below. Dashed lines are releases.', define: 'activated', body: S.withTable(S.activationsChart(activations), S.activationsTable(activations)) }),
      ].join(''));

      const states = panel('states', h('div', { class: 'card-grid' },
        S.card({ title: 'Empty', body: S.empty('No integrations are connected yet.') }),
        S.card({ title: 'Not enough data', body: S.notEnough('A rate needs 100 sites in the group. This group has about 60.') }),
        S.card({ title: 'Error', body: errorSample('The demo server did not answer.') })));

      const bar = (i) => S.card({
        title: ['Thrive Leads', 'Thrive Apprentice'][i],
        body: S.barList([{ label: 'PHP 8.3', share: i ? 41 : 52, sites: i ? 110 : 210 }, { label: 'PHP 8.2', share: i ? 30 : 27, sites: i ? 80 : 110 }, { label: 'PHP 8.1', share: i ? 18 : 14, sites: i ? 50 : 55 }, { label: 'PHP 7.4', share: null, sites: null }],
          { scale: 60, other: { label: 'Other', share: i ? 11 : 7, sites: 30 }, subHtml: (r) => h('span', { class: 'bar-sub' }, S.status(r.label === 'PHP 8.3' || r.label === 'PHP 8.2' ? 'good' : r.label === 'PHP 8.1' ? 'warning' : 'critical', r.label === 'PHP 8.1' ? 'Security fixes only' : r.label === 'PHP 7.4' ? 'End of life' : 'Supported')) }),
      });

      return {
        coverage: S.coverage(coverage, { note: segment ? 'Showing the segment you chose. Trends and checks cover all sites.' : '' }),
        panels: versions + adoption + states,
        services: h('div', { class: 'card-head' },
          h('div', {}, h('h2', { class: 'card-title' }, 'Which services do sites use?', S.define('retirement_check')), h('p', { class: 'card-sub' }, '3 services cover 80% of live use. 1 is a candidate to retire.')))
          + h('div', { class: 'card-body' }, S.table({
            columns: tableCols, rows: services, sort,
            rowHref: (r) => `styleguide.html?tab=${tab}&service=${encodeURIComponent(r.name)}`,
            footer: { name: 'All services', connected: '62%', live: '45%', used12: '55%', volume: '100%', relied: 'about 40' },
            caption: 'Integrations',
          })),
        bars: section('Bar list, small multiples', 'Bars on one scale across cards so they compare honestly. A share of 1 to 9 sites shows "fewer than 10".',
          h('div', { class: 'card-grid' }, bar(0), bar(1))),
        status: section('Status, badges, callouts', 'Status always has an icon and a label. The accent marks what needs a decision.',
          h('div', { class: 'sg-row' }, [['good', 'Supported'], ['warning', 'Security fixes only'], ['serious', 'Deactivated'], ['critical', 'End of life'], ['neutral', 'Unknown']].map(([k, l]) => S.status(k, l)).join(''), S.badge('Latest'), S.badge('2 behind'), S.badge('Needs attention', 'accent')),
          S.callout({ text: 'PHP 8.1 loses security fixes on Jan 1. Sites on unsupported PHP go from 18% to 44%.', href: link('#/insights/php?tab=whatif') }),
          S.callout({ text: 'All clear. Nothing changed that needs a decision this week.', quiet: true })),
        defs: section('Definitions, toasts, buttons', 'Select the ? to read how a measure is counted. Esc closes it.',
          h('div', { class: 'sg-row' },
            h('span', {}, '4-week deactivation rate ', S.define('deactivation_rate_4w')),
            h('span', {}, 'Fewer than 10 ', S.define('fewer_than_10')),
            h('button', { type: 'button', class: 'btn', 'data-sg-toast': 'Link copied' }, 'Show a toast'),
            h('button', { type: 'button', class: 'btn', 'data-sg-toast': 'undo' }, 'Toast with Undo'),
            h('button', { type: 'button', class: 'btn btn-primary' }, 'Primary (one per page)'),
            h('button', { type: 'button', class: 'btn-link' }, 'Text link button'),
            S.segmented({ label: 'Example', value: p.seg || 'dashboard', param: 'seg', options: [{ value: 'dashboard', label: 'Dashboard' }, { value: 'site', label: 'Site' }] }))),
      };
    },

    exportTable: () => ({ filename: 'integrations.csv', columns: tableCols.map((c) => ({ key: c.key, label: c.label })), rows: services }),
  });
})();
