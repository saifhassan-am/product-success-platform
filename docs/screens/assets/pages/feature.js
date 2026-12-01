/* One feature: how many sites set it up, how many use it, and what it is used alongside.
   A port of the feature page in console/pages/features.js. The Period is kept in every link and in Back. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;
  const HIDDEN = fmt.HIDDEN;

  /** The Segment options (the control is disabled on this page, but shows the same list). */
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
  const ruleInner = (rule) => `${h('strong', {}, 'In use means: ')}${esc(`${rule || RULE_FALLBACK}. `)}${S.define('in_use')}${h('span', { class: 'muted' }, ' Set up is always now.')}`;

  /** What goes inside a header element: the crumbs, title and purpose. */
  const headerInner = (o) => S.pageHeader(o).replace(/^<header[^>]*>/, '').replace(/<\/header>$/, '');

  const noteSites = (count) => (count === 0 || count === null || count === undefined ? undefined : `About ${fmt.count(count)} sites`);

  S.page({
    defaults: { key: 'popup', product: 'tl', period: '', segment: '', q: '', sort: '', dir: '' },
    product: { allowAll: false },

    // Detail pages cover all active sites, so the segment is not part of the request. The period is.
    load: (p, opts) => S.view('features', { period: p.period, product: p.product }, opts),

    regions(b, p) {
      const name = S.productName(p.product);
      const when = S.periodShort(b.period.weeks);
      const back = S.href('features.html', { period: p.period, product: p.product, segment: p.segment, q: p.q, sort: p.sort, dir: p.dir });
      const d = b.details && b.details[p.key];
      const out = {
        back: h('a', { class: 'btn-link feat-back', href: back }, '← Back to Features'),
        segment: S.select({ label: 'Segment', value: '', options: segmentOptions(b.segments || []), disabled: true, reason: b.segment_note || 'Feature pages always cover all active sites.', fk: 'filter-segment', inner: true }),
        period: periodInner(b.period),
        coverage: S.coverage(b.coverage),
      };

      if (!d) {
        return {
          ...out,
          header: headerInner({ crumbs: [{ label: 'Insights', href: 'overview.html' }, { label: 'Features', href: back }, { label: 'Not found' }], title: 'Feature not found', purpose: `${name} has no feature with that name.` }),
          tiles: '', rule: '', now: '', grid: '', compare: '',
        };
      }

      const r = d.row;
      const tiles = S.tiles([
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
      if (r.usage === 'none') bandsBody = h('p', { class: 'muted' }, 'None. No site has set this up.');
      else if (r.usage === 'few') bandsBody = h('p', { class: 'muted' }, 'Fewer than 10 sites set this up, so the split is hidden.');
      else {
        bandsBody = S.table({
          columns: [
            { key: 'label', label: 'Items per site', render: (x) => esc(x.label) },
            { key: 'share', label: 'Share of sites that set it up', numeric: true, render: (x) => esc(x.sites === 0 ? 'None' : x.share === null ? HIDDEN : `${x.share}%`) },
            { key: 'sites', label: 'Sites', numeric: true, render: (x) => esc(x.sites === 0 ? 'None' : x.sites === null ? HIDDEN : `About ${fmt.count(x.sites)}`) },
          ],
          rows: d.bands || [], caption: 'Items per site',
        });
      }

      // Newer vs older
      const nvo = d.newer_vs_older;
      let nvoBody;
      if (!nvo) nvoBody = S.notEnough('Each group needs 100 sites, and we show both groups or neither.');
      else {
        nvoBody = h('div', { class: 'stack' },
          S.table({
            columns: [
              { key: 'label', label: 'Sites', render: (g) => esc(g.label) },
              { key: 'sites', label: 'Sites in group', numeric: true, render: (g) => esc(`About ${fmt.count(g.sites)}`) },
              { key: 'set_up_share', label: 'Set up', numeric: true, render: (g) => esc(g.set_up_share === null ? HIDDEN : `${g.set_up_share}%`) },
              { key: 'in_use_share', label: 'In use', numeric: true, render: (g) => esc(r.set_up_only ? 'Set up only' : g.in_use_share === null ? HIDDEN : `${g.in_use_share}%`) },
            ],
            rows: [nvo.newer, nvo.older], caption: 'Newer and older sites',
          }),
          h('p', { class: 'muted feat-caveat' }, esc(nvo.caveat)));
      }

      // Used alongside
      const alongside = d.alongside || [];
      const alongBody = alongside.length
        ? S.barList(alongside, { unit: 'sites', label: (a) => a.name, href: (a) => S.href('feature.html', { key: a.key, period: p.period, product: p.product }) })
        : h('p', { class: 'muted' }, 'No other feature qualifies. A pair needs 10 sites with both and 10 with only this one.');

      return {
        ...out,
        header: headerInner({ crumbs: [{ label: 'Insights', href: 'overview.html' }, { label: 'Features', href: back }, { label: d.name }], title: d.name, purpose: `${d.group} in ${name}. How many sites set it up, and how many use it.` }),
        tiles,
        rule: ruleInner(b.in_use_rule),
        now: esc('The cards below are always now, whatever the period: set up now, and in use in the last 28 days.'),
        grid: S.card({ title: 'How many does each site set up?', sub: 'Among sites that set it up now.', body: bandsBody })
          + S.card({ title: 'What is it used alongside?', sub: 'Share of the sites that set this up now that also set up the other.', define: 'used_alongside', body: alongBody }),
        compare: S.card({ title: 'How do newer and older sites compare?', sub: 'Context only. It never decides anything. In use here is the last 28 days.', define: 'newer_vs_older', body: nvoBody }),
      };
    },

    after(b, p) {
      const d = b.details && b.details[p.key];
      document.title = `${d ? `${d.name} (${S.productName(p.product)})` : 'Feature not found'} · Product Success`;
      const sel = S.$('select[data-fk="filter-product"]');
      if (sel && sel.value !== p.product) sel.value = p.product;
    },
  });

  // On a feature's page the Product control goes to that product's Features list, keeping the Period.
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.matches || !t.matches('select[data-fk="filter-product"]')) return;
    S.scope.set(t.value);
    location.href = S.href('features.html', { period: S.params().period, product: t.value });
  });
})();
