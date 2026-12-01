/* One integration: how many sites connect it, whether it is working, and whether it is a candidate to retire.
   A port of the detail page in console/pages/integrations.js. integration.html holds the default screen
   (Mailchimp, Thrive Leads); the parts that come from data are [data-region] elements, baked by bin/bake-screens.mjs. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;
  const HIDDEN = fmt.HIDDEN;

  /** Share and count as a cell. 0 is "None", null is "fewer than 10". */
  function shareCell(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined || count === null || count === undefined) return esc(HIDDEN);
    return h('span', {}, esc(`${share}%`), h('span', { class: 'cell-sub' }, esc(`about ${fmt.count(count)} sites`)));
  }
  function volumeText(r) {
    if (r.volume_state === 'none') return 'None';
    if (r.volume_state === 'few') return HIDDEN;
    if (r.volume_state === 'hidden') return 'Hidden';
    return r.volume_share === null || r.volume_share === undefined ? HIDDEN : `${r.volume_share}%`;
  }
  const usualText = (u) => (typeof u === 'number' ? `Usually about ${fmt.count(u)}.` : u === 'none' ? 'Usually none.' : 'Usually fewer than 10.');

  /** The inside of an element's HTML: each card, the header and the tiles are regions on elements written by hand. */
  const inner = (html) => (html ? html.replace(/^<[^>]+>/, '').replace(/<\/[a-z0-9]+>$/i, '') : '');

  function criterionHtml(c) {
    const soon = c.state === 'too_soon';
    const state = soon ? 'soon' : c.met === true ? 'met' : c.met === false ? 'not-met' : 'na';
    const icon = soon ? '…' : c.met === true ? '✓' : c.met === false ? '×' : '–';
    const label = soon ? 'Too soon to know' : c.met === true ? 'Met' : c.met === false ? 'Not met' : "Doesn't apply";
    return h('li', { class: `int-crit is-${state}` },
      h('span', { class: 'int-crit-state' }, h('span', { class: 'int-crit-icon', 'aria-hidden': 'true' }, esc(icon)), h('strong', {}, esc(label))),
      h('span', { class: 'int-crit-text' }, esc(c.label)));
  }

  /** The list this page came from, with the Period, product, segment and sort it was opened with. */
  const backHref = (p) => S.href('integrations.html', { period: p.period, product: p.product, segment: p.segment, sort: p.sort, dir: p.dir });

  const ctrl = S.page({
    defaults: { product: 'tl', key: 'mailchimp', period: '', segment: '', sort: '', dir: '' },
    product: { allowAll: false },
    errorRegion: 'tiles',

    // Detail pages cover all active sites, so the segment is not part of the request. The period is.
    load: (p, opts) => S.view('integrations', { period: p.period, product: p.product }, opts),

    regions(b, p, ctx) {
      const info = ctx.product;
      const when = S.periodShort(b.period.weeks);
      const back = backHref(p);
      const d = b.details && b.details[p.key];
      // The product select goes back to the list (see below), so it sets no link parameter here.
      const bar = S.filterBar({
        product: { value: p.product, allowAll: false },
        segment: { value: '', label: 'Segment', allLabel: 'All active sites', options: b.segments || [], disabled: true, reason: b.segment_note || 'Integration pages always cover all active sites.' },
        extra: [S.period({ period: b.period })],
        actions: { copyLink: true },
      }).replace('data-fk="filter-product" data-param="product"', 'data-fk="filter-product"');
      const backHtml = h('a', { class: 'btn-link feat-back', href: back }, '← Back to Integrations');
      const none = { head: '', back: backHtml, bar, coverage: S.coverage(b.coverage), tiles: '', work: '', retire: '', byproduct: '', alongside: '', newer: '' };

      if (!d) {
        return {
          ...none,
          head: inner(S.pageHeader({ crumbs: [{ label: 'Insights', href: 'overview.html' }, { label: 'Integrations', href: back }, { label: 'Not found' }], title: 'Integration not found', purpose: `${info.name} has no service with that name.` })),
        };
      }

      const r = d.row;
      const vol = b.volume || {};
      const w = d.working;
      const usedLabel = b.used_label || 'Used on a live form';

      const sub = (share, count) => (count === 0 || count === null || count === undefined ? undefined : `About ${fmt.count(count)} sites`);
      const val = (share, count) => (count === 0 ? 'None' : share === null || share === undefined ? null : `${share}%`);
      const tiles = S.tiles([
        { label: 'Connected now', value: val(r.connected_share, r.connected), note: sub(r.connected_share, r.connected) || 'Share of active sites', define: 'connected' },
        { label: `${usedLabel} now`, value: val(r.used_share, r.used), note: sub(r.used_share, r.used) || 'Share of active sites', define: 'used_live_form' },
        { label: `${usedLabel}, ${when}`, value: val(r.used_period_share, r.used_period), note: sub(r.used_period_share, r.used_period) || 'Share of active sites', define: 'used_period' },
        vol.counted ? { label: `Share of volume, ${when}`, value: volumeText(r) === HIDDEN ? null : volumeText(r), note: d.concentration !== null && d.concentration !== undefined ? `Its 10 largest sites send about ${d.concentration}% of it` : r.volume_state === 'hidden' ? 'Hidden to protect a small group' : (vol.counted_note || 'Share of what the product sent'), define: r.volume_state === 'hidden' ? 'volume_hidden' : 'share_of_volume' } : null,
        { label: 'Used of those connected', value: r.connected === 0 ? 'n/a' : r.used_of_connected === null || r.used_of_connected === undefined ? null : `${r.used_of_connected}%`, note: 'Of the sites that connect it', define: 'used_of_connected' },
        { label: 'Relied on alone now', value: typeof r.relied_alone === 'number' ? `About ${fmt.count(r.relied_alone)}` : r.relied_alone === 'none' ? 'None' : null, note: 'Sites with no other service in live use', define: 'relied_alone' },
      ].filter(Boolean));

      // Each product whose catalog has it
      const byBody = S.table({
        columns: [
          { key: 'name', label: 'Product', render: (pr) => (pr.code === p.product ? h('span', {}, esc(pr.name), ' ', S.badge('This page')) : h('a', { href: S.href('integration.html', { key: d.key, period: p.period, product: pr.code }) }, esc(pr.name))) },
          { key: 'connected', label: 'Connected', numeric: true, render: (pr) => shareCell(pr.connected_share, pr.connected) },
          { key: 'used', label: 'In live use', numeric: true, define: 'used_live_form', render: (pr) => shareCell(pr.used_share, pr.used) },
          { key: 'used12', label: 'Used in the last 12 months', numeric: true, define: 'used_12m', render: (pr) => shareCell(pr.used_12m_share, pr.used_12m) },
        ],
        rows: d.by_product || [], caption: 'By product', empty: 'No product has this service in its catalog.',
      });

      // Used alongside
      const alongside = d.alongside || [];
      const alongBody = alongside.length
        ? S.barList(alongside, { unit: 'sites', label: (a) => a.name, href: (a) => S.href('integration.html', { key: a.key, period: p.period, product: p.product }) })
        : h('p', { class: 'muted' }, 'No other service qualifies. A pair needs 10 sites with both and 10 with only this one.');

      // Newer vs older
      const nvo = d.newer_vs_older;
      const nvoBody = !nvo ? S.notEnough('Each group needs 100 sites, and we show both groups or neither.')
        : h('div', { class: 'stack' },
          S.table({
            columns: [
              { key: 'label', label: 'Sites', render: (g) => esc(g.label) },
              { key: 'sites', label: 'Sites in group', numeric: true, render: (g) => esc(`About ${fmt.count(g.sites)}`) },
              { key: 'connected_share', label: 'Connected', numeric: true, render: (g) => esc(g.connected_share === null ? HIDDEN : `${g.connected_share}%`) },
              { key: 'used_share', label: usedLabel, numeric: true, render: (g) => esc(g.used_share === null ? HIDDEN : `${g.used_share}%`) },
            ],
            rows: [nvo.newer, nvo.older], caption: 'Newer and older sites',
          }),
          h('p', { class: 'muted feat-caveat' }, esc(nvo.caveat)));

      // Is it working?
      let workCard = '';
      if (w) {
        const lead = typeof w.failing === 'number' ? `Last week, it was failing on about ${fmt.count(w.failing)} sites.`
          : w.failing === 'none' ? "Last week, it wasn't failing on any site." : 'Last week, it was failing on fewer than 10 sites.';
        const cellText = (v) => (v === null || v === undefined ? 'Nothing sent' : typeof v === 'number' ? `About ${fmt.count(v)}` : v === 'none' ? 'None' : 'Fewer than 10');
        const strip = h('ol', { class: 'int-strip', 'aria-label': "Sites where it's failing, the last 12 weeks" }, (w.strip || []).map((c) => h('li', { class: `int-strip-cell${typeof c.failing === 'number' ? ' is-alert' : ''}${c.failing === null || c.failing === undefined ? ' is-empty' : ''}` },
          h('span', { class: 'int-strip-week' }, esc(c.label)),
          h('span', { class: 'int-strip-value' }, esc(cellText(c.failing))))));
        workCard = S.card({
          title: 'Is it working?',
          sub: "Sites where more than half of what the product sent to it failed. Counted in sites, so one big site with a broken connection counts once.",
          define: 'failing_sites',
          body: h('div', { class: 'int-work' },
            h('p', { class: 'int-work-lead' }, h('strong', {}, esc(lead)), ` ${esc(usualText(w.usual))}`),
            w.kind ? h('p', { class: 'int-work-kind' }, esc(`Most often: ${w.kind}.`)) : '',
            h('h3', { class: 'int-strip-title' }, 'The last 12 weeks, by the week starting'),
            strip),
        });
      }

      // Retirement check
      const ret = d.retirement;
      const retCard = ret ? S.card({
        title: 'Is it a candidate to retire?',
        sub: 'A reading of usage, not advice. Usage cannot see everything.',
        define: 'retirement_check',
        body: h('div', { class: 'int-ret' },
          h('div', { class: 'int-verdict' },
            h('strong', { class: 'int-verdict-text' }, ret.candidate ? 'A candidate to retire.' : 'Not a candidate.'),
            h('span', { class: 'muted int-sample' }, esc(ret.sample))),
          h('ul', { class: 'int-crits', 'aria-label': 'The three criteria' }, (ret.criteria || []).map(criterionHtml)),
          h('div', { class: 'int-impact' },
            h('h3', {}, 'Who would be affected'),
            h('p', {}, esc(ret.impact && ret.impact.text ? ret.impact.text : ''))),
          h('div', { class: 'int-limits' },
            h('h3', {}, 'What usage cannot see'),
            h('p', {}, esc(ret.limits || '')),
            h('p', { class: 'int-check-intro' }, 'Check these before deciding:'),
            h('ul', { class: 'int-checklist' }, (ret.checklist || []).map((t) => h('li', {}, esc(t)))))),
      }) : '';

      return {
        ...none,
        head: inner(S.pageHeader({
          crumbs: [{ label: 'Insights', href: 'overview.html' }, { label: 'Integrations', href: back }, { label: d.name }],
          title: d.name,
          purpose: `${b.label || 'Service'} in ${info.name}. How many sites connect it, how much is sent through it, and whether it's working.`,
        })),
        tiles: inner(tiles),
        work: inner(workCard),
        retire: inner(retCard),
        byproduct: inner(S.card({ title: 'Which products use it?', sub: 'Each product whose catalog has this service. Always now and the last 12 months, whatever the period.', body: byBody })),
        alongside: inner(S.card({ title: 'What is it used alongside?', sub: 'Share of the sites that connect this now that also connect the other.', define: 'used_alongside', body: alongBody })),
        newer: inner(S.card({ title: 'How do newer and older sites compare?', sub: 'Context only. It never decides anything. Connected and used now.', define: 'newer_vs_older', body: nvoBody })),
      };
    },

    // The page title names the service.
    after(b, p, ctx) {
      const d = b.details && b.details[p.key];
      document.title = d ? `${d.name} (${ctx.product.name}) · Product Success` : 'Integration not found · Product Success';
    },
  });

  // A product change goes back to the list for that product, keeping the Period.
  document.addEventListener('change', (e) => {
    const sel = e.target;
    if (!sel || !sel.matches || !sel.matches('select[data-fk="filter-product"]')) return;
    location.href = S.href('integrations.html', { period: ctrl.params.period, product: sel.value });
  });
})();
