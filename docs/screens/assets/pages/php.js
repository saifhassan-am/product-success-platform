/* PHP page, and the shared pattern for the PHP and WordPress pages (tabs, what-if tool, by product).
   A port of console/pages/php.js. wordpress.html loads this file first, then wordpress.js, which hands over
   its own config; php.html loads only this file and uses the PHP config below. */
(() => {
  'use strict';
  const S = window.Screens;
  const { esc, fmt, h } = S;

  const TABS = ['versions', 'whatif', 'byproduct'];
  const tabOf = (p) => (TABS.includes(p.tab) ? p.tab : 'versions');

  /** The options of the Segment select (the same words as the console's filter bar). */
  function segmentOptions(list) {
    const fmtOpt = (o) => ({ value: o.key, label: o.reason ? `${o.label} (${o.reason})` : o.sites !== undefined ? `${o.label} (${fmt.count(o.sites)})` : o.label, disabled: !!o.disabled });
    const grouped = list.length && list[0].options;
    return [{ value: '', label: 'All active sites' }, ...(grouped ? list.map((g) => ({ group: g.group, options: g.options.map(fmtOpt) })) : list.map(fmtOpt))];
  }

  /** The segment the link may carry: only on Versions, and never for All products. */
  const segmentFor = (p) => (tabOf(p) === 'versions' && p.product !== 'all' ? (p.segment || '') : '');

  /** The "What if we raise the minimum?" card. Identical on both pages. */
  function whatIfCard(bundle, p) {
    const w = bundle.whatif;
    const pick = (value, options, dflt) => (options.includes(value) ? value : dflt);
    const php = pick(p.minphp, w.php_options, w.default.php);
    const wp = pick(p.minwp, w.wp_options, w.default.wp);
    const r = w.results[`${php}|${wp}`];
    const all = bundle.scope.product === 'all';
    const what = all ? 'updates for at least one Thrive plugin' : `${bundle.scope.name} updates`;
    const opt = (o, today) => ({ value: o, label: o === today ? `${o} (today's minimum)` : o });

    const result = [];
    if (!r || r.sites === null) {
      result.push(h('p', { class: 'whatif-big is-hidden' }, esc(fmt.HIDDEN)),
        h('p', {}, esc(`Fewer than 10 active sites would stop getting ${what}.`)));
    } else {
      result.push(h('p', { class: 'whatif-big' }, esc(`${r.share}%`)),
        h('p', {}, h('strong', {}, esc(`About ${fmt.count(r.sites)} active sites`)), esc(` would stop getting ${what}.`)));
      if (r.views_share !== null && r.views_share !== undefined) {
        const gap = r.views_share - r.share;
        const reach = Math.abs(gap) <= 3 ? 'about the same as their share of sites' : gap < 0 ? 'less than their share of sites, so they tend to be smaller sites' : 'more than their share of sites, so they tend to be busier sites';
        result.push(h('p', { class: 'muted' }, esc(`They get ${r.views_share}% of the product's visitor views in the last 7 days: ${reach}.`)));
      }
      result.push(h('p', { class: 'muted' },
        esc(`Across all three products: about ${fmt.count(r.any_product_sites)} sites. ${r.accounts === null ? 'Fewer than 10 Help me succeed accounts are' : `About ${fmt.count(r.accounts)} Help me succeed accounts are`} among them, and we could tell them in advance.`),
        S.define('help_me_succeed')));
    }
    return S.card({
      title: 'What if we raise the minimum?',
      sub: `Pick the lowest PHP and WordPress versions the plugins would still support. Showing ${bundle.scope.name}.`,
      define: 'what_if',
      body: [
        h('div', { class: 'whatif-controls' },
          S.select({ label: 'Minimum PHP', value: php, options: w.php_options.map((o) => opt(o, w.php_minimum_today)), fk: 'minphp', param: 'minphp', replace: true }),
          S.select({ label: 'Minimum WordPress', value: wp, options: w.wp_options.map((o) => opt(o, w.wp_minimum_today)), fk: 'minwp', param: 'minwp', replace: true })),
        h('div', { class: 'whatif-result', 'aria-live': 'polite' }, result),
        h('p', { class: 'muted small' }, 'Worked out ahead of time for every pair, so nothing is added up on this page. Opt-in sites only, which understates old PHP. A census would fix that.'),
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
    const scale = S.barScale([bp.max_share]);
    const labels = {};
    bp.products.forEach((pr) => pr.versions.rows.forEach((r) => { labels[r.key] = r.label; }));
    return [
      h('p', { class: 'muted topic-note' }, 'Every product on the same scale, so bar lengths compare across products.'),
      h('div', { class: 'card-grid topic-multiples' }, bp.products.map((pr) => {
        const rows = bp.keys.map((k) => pr.versions.rows.find((r) => r.key === k) || { key: k, label: labels[k] || k, share: null, sites: null });
        return S.card({
          title: cfg.byProductQuestion(pr.name),
          sub: pr.versions.total === null ? 'Fewer than 10 sites.' : `About ${fmt.count(pr.versions.total)} active sites.`,
          body: S.barList(rows, { other: pr.versions.other, scale, sub: cfg.multiSub, subHtml: cfg.multiSubHtml, badge: cfg.rowBadge }),
        });
      })),
    ].join('');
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

  /** Starts a PHP or WordPress page. cfg comes from this file or wordpress.js. */
  function start(cfg) {
    const productOptions = (allProducts) => [{ value: 'all', label: 'All products' }, ...allProducts.map((x) => ({ value: x.code, label: x.name }))];
    S.page({
      defaults: { product: 'all', tab: 'versions', segment: '', minphp: '', minwp: '' },
      product: { allowAll: true },
      reset: { product: ['segment'] },

      async load(p, opts) {
        const ask = (segment) => S.view(cfg.view, { product: p.product, segment }, opts);
        const seg = segmentFor(p);
        try {
          return await ask(seg);
        } catch (e) {
          if (!seg) throw e;
          const next = { ...S.params() };
          delete next.segment;
          S.writeLink(next, { replace: true });
          return ask('');
        }
      },

      regions(b, p, ctx) {
        const tab = tabOf(p);
        const picked = b.segment ? b.segment.key : '';
        const byProduct = tab === 'byproduct';
        const segment = p.product === 'all'
          ? { value: '', options: [], disabled: true, reason: 'Segments are per product.' }
          : tab !== 'versions'
            ? { value: '', options: b.segments, disabled: true, reason: b.segment_note }
            : { value: picked, options: b.segments, disabled: false, reason: '' };
        return {
          product: S.select({
            label: 'Product', value: p.product, options: productOptions(S.state.products), fk: 'filter-product', param: 'product', inner: true,
            disabled: byProduct, reason: byProduct ? 'By product always shows every product.' : '',
          }),
          segment: S.select({
            label: 'Segment', value: segment.value, options: segmentOptions(segment.options || []), fk: 'filter-segment', param: 'segment', inner: true,
            disabled: segment.disabled, reason: segment.reason,
          }),
          note: ctx.fallback ? esc(`Showing ${S.productName(p.product)}. This page is per product.`) : '',
          coverage: S.coverage(b.coverage, { note: picked ? `Showing ${b.segment.label}. ${b.segment_note}` : '' }),
          versions: cfg.versionsPanel(b, { product: p.product, segment: picked }),
          whatif: whatIfCard(b, p),
          byproduct: byProductPanel(b, cfg),
        };
      },

      // The three panels are regions themselves, so filling one must not unhide it.
      after(b, p) {
        const tab = tabOf(p);
        TABS.forEach((id) => { const el = document.getElementById(`tab-panel-${id}`); if (el) el.hidden = id !== tab; });
      },

      exportTable(b, p) {
        const tab = tabOf(p);
        return tab === 'whatif' ? whatIfExport(b) : tab === 'byproduct' ? byProductExport(b, cfg) : versionsExport(b, cfg);
      },
    });
  }

  S.versionTopic = { start, cfg: null };

  // ---- PHP

  const phpCfg = {
    view: 'php',
    versionHeader: 'PHP version',
    exportColumns: [{ key: 'status_label', label: 'php.net status' }],
    rowSubHtml: (r) => (r.status ? h('span', { class: 'bar-sub', title: r.status_note || '' }, S.status(r.status, r.status_label)) : null),
    multiSub: null,
    rowBadge: () => null,
    byProductQuestion: (name) => `Which PHP versions do ${name} sites run?`,
    versionsPanel(bundle, st) {
      const v = bundle.versions;
      const e = bundle.eol;
      const tiles = S.tiles([
        { label: 'On PHP with no security fixes', value: v.unsupported_share === null ? null : `${v.unsupported_share}%`, note: 'Share of sites in this view', define: 'unsupported_php' },
        { label: "Today's minimum PHP", value: v.minimum, note: 'What the plugins require now' },
        { label: 'Sites in this view', value: v.total === null ? null : `About ${fmt.count(v.total)}`, note: 'Rounded, opted-in sites', define: 'active_site' },
      ]);
      let callout = '';
      if (e) {
        const after = e.share_now !== null && e.share_after !== null ? ` Sites on unsupported PHP go from ${e.share_now}% to ${e.share_after}%.` : '';
        callout = S.callout({
          text: e.soon ? `${e.label} loses security fixes on ${e.date_label}.${after}` : `Next end of life: ${e.label} loses security fixes on ${e.date_label}.${after}`,
          href: S.href('php.html', { product: st.product, tab: 'whatif' }),
          linkLabel: 'See what a higher minimum would do →',
          quiet: !e.soon,
        });
      }
      return [
        tiles,
        callout,
        S.card({
          title: 'Which PHP versions are sites on?',
          sub: st.segment ? 'Share of the sites in the segment, newest version first.' : 'Share of active sites, newest version first.',
          define: 'php_support_status',
          body: S.barList(v.rows, {
            other: v.other,
            subHtml: phpCfg.rowSubHtml,
            badge: (r) => (r.key === v.minimum ? "Today's minimum" : null),
          }),
        }),
      ].join('');
    },
  };
  phpCfg.multiSubHtml = phpCfg.rowSubHtml;

  // Whichever page this is, wait until every script has run, then start it.
  document.addEventListener('DOMContentLoaded', () => start(S.versionTopic.cfg || phpCfg));
})();
