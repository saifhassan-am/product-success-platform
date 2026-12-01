/* PHP page, and the shared pattern for the PHP and WordPress pages (tabs, what-if tool, by product). */
(() => {
  'use strict';
  const PSP = window.PSP;
  const { el, ui, fmt } = PSP;

  const TABS = [
    { id: 'versions', label: 'Versions' },
    { id: 'whatif', label: 'What if we raise the minimum?' },
    { id: 'byproduct', label: 'By product' },
  ];

  const hrefFor = (route, p, extra = {}) => {
    const q = { product: p, ...extra };
    return `#/${route}?${Object.entries(q).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
  };

  /** The "What if we raise the minimum?" card. Identical on both pages. */
  function whatIfCard(bundle, ctx) {
    const w = bundle.whatif;
    const pick = (value, options, dflt) => (options.includes(value) ? value : dflt);
    const php = pick(ctx.params.minphp, w.php_options, w.default.php);
    const wp = pick(ctx.params.minwp, w.wp_options, w.default.wp);
    const r = w.results[`${php}|${wp}`];
    const all = bundle.scope.product === 'all';
    const what = all ? 'updates for at least one Thrive plugin' : `${bundle.scope.name} updates`;
    const opt = (o, today) => ({ value: o, label: o === today ? `${o} (today's minimum)` : o });

    const result = [];
    if (!r || r.sites === null) {
      result.push(el('p', { class: 'whatif-big is-hidden', text: fmt.HIDDEN }),
        el('p', { text: `Fewer than 10 active sites would stop getting ${what}.` }));
    } else {
      result.push(el('p', { class: 'whatif-big', text: `${r.share}%` }),
        el('p', {}, el('strong', { text: `About ${fmt.count(r.sites)} active sites` }), ` would stop getting ${what}.`));
      if (r.views_share !== null && r.views_share !== undefined) {
        const gap = r.views_share - r.share;
        const reach = Math.abs(gap) <= 3 ? 'about the same as their share of sites' : gap < 0 ? 'less than their share of sites, so they tend to be smaller sites' : 'more than their share of sites, so they tend to be busier sites';
        result.push(el('p', { class: 'muted' }, `They get ${r.views_share}% of the product's visitor views in the last 7 days: ${reach}.`));
      }
      result.push(el('p', { class: 'muted' },
        `Across all three products: about ${fmt.count(r.any_product_sites)} sites. ${r.accounts === null ? 'Fewer than 10 Help me succeed accounts are' : `About ${fmt.count(r.accounts)} Help me succeed accounts are`} among them, and we could tell them in advance.`,
        ui.define('help_me_succeed')));
    }
    return ui.card({
      title: 'What if we raise the minimum?',
      sub: `Pick the lowest PHP and WordPress versions the plugins would still support. Showing ${bundle.scope.name}.`,
      define: 'what_if',
      body: [
        el('div', { class: 'whatif-controls' },
          ui.select({ label: 'Minimum PHP', value: php, options: w.php_options.map((o) => opt(o, w.php_minimum_today)), fk: 'minphp', onChange: (v) => ctx.set({ minphp: v }, { replace: true }) }),
          ui.select({ label: 'Minimum WordPress', value: wp, options: w.wp_options.map((o) => opt(o, w.wp_minimum_today)), fk: 'minwp', onChange: (v) => ctx.set({ minwp: v }, { replace: true }) })),
        el('div', { class: 'whatif-result', 'aria-live': 'polite' }, result),
        el('p', { class: 'muted small' }, 'Worked out ahead of time for every pair, so nothing is added up on this page. Opt-in sites only, which understates old PHP. A census would fix that.'),
      ],
    });
  }

  function whatIfExport(bundle) {
    const w = bundle.whatif;
    const rows = [];
    for (const php of w.php_options) {
      for (const wp of w.wp_options) {
        const r = w.results[`${php}|${wp}`];
        rows.push({ php, wp, sites: r.sites, share: r.share, views: r.views_share, any: r.any_product_sites, accounts: r.accounts });
      }
    }
    const hide = (v) => (v === null || v === undefined ? fmt.HIDDEN : v);
    return {
      filename: `what-if-${bundle.scope.product}.csv`,
      columns: [
        { key: 'php', label: 'Minimum PHP' }, { key: 'wp', label: 'Minimum WordPress' },
        { key: 'sites', label: 'Sites that would stop getting updates', value: (r) => hide(r.sites) },
        { key: 'share', label: 'Share of active sites (%)', value: (r) => hide(r.share) },
        { key: 'views', label: 'Share of visitor views (%)', value: (r) => (r.views === null ? 'n/a' : r.views) },
        { key: 'any', label: 'Sites on any product', value: (r) => hide(r.any) },
        { key: 'accounts', label: 'Help me succeed accounts', value: (r) => hide(r.accounts) },
      ],
      rows,
    };
  }

  /** Small multiples: one bar list per product, on one scale. */
  function byProductPanel(bundle, cfg) {
    const bp = bundle.by_product;
    const scale = ui.barScale([bp.max_share]);
    const labels = {};
    bp.products.forEach((pr) => pr.versions.rows.forEach((r) => { labels[r.key] = r.label; }));
    return [
      el('p', { class: 'muted topic-note' }, `Every product on the same scale, so bar lengths compare across products.`),
      el('div', { class: 'card-grid topic-multiples' }, bp.products.map((pr) => {
        const rows = bp.keys.map((k) => pr.versions.rows.find((r) => r.key === k) || { key: k, label: labels[k] || k, share: null, sites: null });
        return ui.card({
          title: cfg.byProductQuestion(pr.name),
          sub: pr.versions.total === null ? `Fewer than 10 sites.` : `About ${fmt.count(pr.versions.total)} active sites.`,
          body: ui.barList(rows, { other: pr.versions.other, scale, sub: cfg.multiSub, badge: cfg.rowBadge }),
        });
      })),
    ];
  }

  function byProductExport(bundle, cfg) {
    const rows = [];
    bundle.by_product.products.forEach((pr) => {
      pr.versions.rows.forEach((r) => rows.push({ product: pr.name, version: r.label, share: r.share, sites: r.sites }));
      if (pr.versions.other) rows.push({ product: pr.name, version: pr.versions.other.label, share: pr.versions.other.share, sites: pr.versions.other.sites });
    });
    return { filename: `${cfg.view}-by-product.csv`, columns: [{ key: 'product', label: 'Product' }, { key: 'version', label: cfg.versionHeader }, { key: 'share', label: 'Share of active sites (%)', value: (r) => (r.share === null ? fmt.HIDDEN : r.share) }, { key: 'sites', label: 'Sites', value: (r) => (r.sites === null ? fmt.HIDDEN : r.sites) }], rows };
  }

  function versionsExport(bundle, cfg) {
    const v = bundle.versions;
    const rows = v.rows.slice();
    if (v.other) rows.push({ ...v.other, status_label: '', released_at: null });
    return {
      filename: `${cfg.view}-${bundle.scope.product}${bundle.segment ? `-${bundle.segment.key.replace(/[^a-z0-9.]+/gi, '-')}` : ''}.csv`,
      columns: [{ key: 'label', label: cfg.versionHeader }, ...cfg.exportColumns,
        { key: 'share', label: 'Share of active sites (%)', value: (r) => (r.share === null ? fmt.HIDDEN : r.share) },
        { key: 'sites', label: 'Sites', value: (r) => (r.sites === null ? fmt.HIDDEN : r.sites) }],
      rows,
    };
  }

  /** Renders a PHP or WordPress page. cfg comes from php.js or wordpress.js. */
  async function render(ctx, cfg) {
    const p = ctx.product({ allowAll: true });
    const tab = TABS.some((t) => t.id === ctx.params.tab) ? ctx.params.tab : 'versions';
    const segKey = tab === 'versions' && p.code !== 'all' ? (ctx.params.segment || '') : '';
    const built = ctx.el.dataset.built === cfg.view;
    const ask = (segment) => PSP.view(cfg.view, { product: p.code, segment });
    let bundle;
    try {
      const promise = ask(segKey);
      bundle = built ? await ui.loading(ctx.el, promise) : await promise;
    } catch (e) {
      if (!segKey) throw e;
      ctx.set({ segment: '' }, { silent: true });
      bundle = await ask('');
    }
    if (!ctx.alive()) return;

    const picked = bundle.segment ? bundle.segment.key : '';
    const segment = p.code === 'all'
      ? { value: '', options: [], disabled: true, reason: 'Segments are per product.', onChange() {} }
      : tab !== 'versions'
        ? { value: '', options: bundle.segments, disabled: true, reason: bundle.segment_note, onChange() {} }
        : { value: picked, options: bundle.segments, onChange: (v) => ctx.set({ segment: v }) };

    const exporters = {
      versions: () => versionsExport(bundle, cfg),
      whatif: () => whatIfExport(bundle),
      byproduct: () => byProductExport(bundle, cfg),
    };
    const bar = ui.filterBar({
      product: tab === 'byproduct'
        ? { value: p.code, allowAll: true, disabled: true, reason: 'By product always shows every product.', onChange() {} }
        : { value: p.code, allowAll: true, onChange: (code) => ctx.set({ product: code, segment: '' }) },
      segment,
      actions: { copyLink: true, exportTable: exporters[tab] },
    });

    const panel = tab === 'whatif'
      ? [whatIfCard(bundle, ctx)]
      : tab === 'byproduct'
        ? byProductPanel(bundle, cfg)
        : cfg.versionsPanel(bundle, { product: p.code, segment: picked });

    ui.mount(ctx.el, () => [
      ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: cfg.crumb }], title: cfg.crumb, purpose: cfg.purpose }),
      bar,
      ui.coverage(bundle.coverage, { note: picked ? `Showing ${bundle.segment.label}. ${bundle.segment_note}` : '' }),
      ui.tabs({ tabs: TABS, value: tab, onChange: (id) => ctx.set({ tab: id }), label: `${cfg.crumb} sections` }),
      ui.tabPanel(tab, panel),
    ]);
    ctx.el.dataset.built = cfg.view;
    if (bar.refreshExport) bar.refreshExport();
  }

  // Shared with wordpress.js (it only reads this at render time).
  PSP.versionTopic = { render, hrefFor };

  // ---- PHP

  const cfg = {
    view: 'php',
    crumb: 'PHP',
    purpose: 'Which PHP versions sites run, which ones still get security fixes, and what happens if we raise the minimum.',
    versionHeader: 'PHP version',
    exportColumns: [{ key: 'status_label', label: 'php.net status' }],
    rowSub: (r) => (r.status ? el('span', { class: 'bar-sub', title: r.status_note || '' }, ui.status(r.status, r.status_label)) : null),
    multiSub: (r) => cfg.rowSub(r),
    rowBadge: () => null,
    byProductQuestion: (name) => `Which PHP versions do ${name} sites run?`,
    versionsPanel(bundle, st) {
      const v = bundle.versions;
      const e = bundle.eol;
      const route = 'insights/php';
      const tiles = ui.tiles([
        { label: 'On PHP with no security fixes', value: v.unsupported_share === null ? null : `${v.unsupported_share}%`, note: 'Share of sites in this view', define: 'unsupported_php' },
        { label: "Today's minimum PHP", value: v.minimum, note: 'What the plugins require now' },
        { label: 'Sites in this view', value: v.total === null ? null : `About ${fmt.count(v.total)}`, note: 'Rounded, opted-in sites', define: 'active_site' },
      ]);
      let callout = null;
      if (e) {
        const after = e.share_now !== null && e.share_after !== null ? ` Sites on unsupported PHP go from ${e.share_now}% to ${e.share_after}%.` : '';
        callout = ui.callout({
          text: e.soon ? `${e.label} loses security fixes on ${e.date_label}.${after}` : `Next end of life: ${e.label} loses security fixes on ${e.date_label}.${after}`,
          href: hrefFor(route, st.product, { tab: 'whatif' }),
          linkLabel: 'See what a higher minimum would do →',
          quiet: !e.soon,
        });
      }
      return [
        tiles,
        callout,
        ui.card({
          title: 'Which PHP versions are sites on?',
          sub: st.segment ? 'Share of the sites in the segment, newest version first.' : 'Share of active sites, newest version first.',
          define: 'php_support_status',
          body: ui.barList(v.rows, {
            other: v.other,
            sub: cfg.rowSub,
            badge: (r) => (r.key === v.minimum ? "Today's minimum" : null),
          }),
        }),
      ];
    },
  };

  PSP.page('insights/php', {
    title: 'PHP',
    group: 'Product insights',
    render: (ctx) => render(ctx, cfg),
  });
})();
