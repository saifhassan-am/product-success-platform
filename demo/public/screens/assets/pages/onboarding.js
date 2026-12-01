/* Onboarding: where onboarding fails, and for whom. A port of console/pages/onboarding.js.
   This is the pattern for every screen:
     1. onboarding.html holds the whole default screen as markup. Parts that come from data sit in
        [data-region] elements and are baked by bin/bake-screens.mjs.
     2. This file says how to load the data and how to render each region. Screens.page does the rest:
        keeps the baked markup for the default link, or loads and re-renders the regions for any other. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;

  const NOT_ENOUGH = 'Not enough data yet';

  function rateText(r) {
    if (r.rate) return fmt.range(r.rate);
    return r.n === null ? fmt.HIDDEN : NOT_ENOUGH;
  }

  function flagHtml(r) {
    if (r.flag === 'higher') return S.status('good', 'Higher than the rest');
    if (r.flag === 'lower') return S.status('warning', 'Lower than the rest');
    return '<span></span>';
  }

  function overallHtml(o) {
    if (o.rate) {
      return h('p', { class: 'ob-overall' },
        h('strong', {}, esc(`Overall: ${fmt.range(o.rate)}`)),
        esc(` of about ${fmt.count(o.n)} new activations reached first value within 30 days.`));
    }
    return S.notEnough(`About ${fmt.count(o.n)} new activations so far. A rate needs 100.`);
  }

  /** The dimension the page breaks down by: the link's `by`, or the first one. */
  const pickDim = (b, p) => {
    const dims = b.first_value.dims || [];
    return { dims, dim: dims.find((d) => d.dim === p.by) || dims[0] || null };
  };

  S.page({
    defaults: { product: 'tl', by: '' },
    product: { allowAll: false },

    load: (p, opts) => S.view('onboarding', { product: p.product }, opts),

    regions(b, p, ctx) {
      const fv = b.first_value;
      const { dims, dim } = pickDim(b, p);
      return {
        // "Break down by": the options depend on the product.
        by: dims.length ? S.select({
          label: 'Break down by', value: dim.dim, fk: 'ob-by', param: 'by', inner: true,
          options: dims.map((d) => ({ value: d.dim, label: d.label })),
        }) : '',
        // Shown only when this page can't show the remembered scope ("All products").
        note: ctx.fallback ? esc(`Showing ${S.productName(p.product)}. This page is per product.`) : '',
        coverage: S.coverage(b.coverage),
        sub: esc(`${b.scope.name} sites activated at least 30 days ago, by what they ran at activation.`),
        body: dim ? [
          overallHtml(fv.overall),
          S.table({
            caption: `First value by ${dim.label.toLowerCase()}`,
            columns: [
              { key: 'label', label: dim.label, render: (r) => esc(r.label) },
              { key: 'n', label: 'New activations', numeric: true, render: (r) => esc(fmt.count(r.n)) },
              { key: 'rate', label: 'Reached first value within 30 days', numeric: true, define: 'first_value', render: (r) => esc(rateText(r)) },
              { key: 'flag', label: 'Compared with the rest', render: flagHtml },
            ],
            rows: dim.rows,
          }),
          h('p', { class: 'muted ob-note' }, esc(`A rate needs 100 activations in the group. ${fv.comparisons} ${fv.comparisons === 1 ? 'comparison on this page has' : 'comparisons on this page have'} enough data, and a difference is highlighted only if it holds up after allowing for that many. Release, PHP and language are as they were at activation.`)),
        ].join('') : S.empty('No activations to break down yet.'),
      };
    },

    exportTable(b, p) {
      const { dim } = pickDim(b, p);
      return dim ? {
        filename: `onboarding-${p.product}-${dim.dim}.csv`,
        columns: [
          { key: 'label', label: dim.label },
          { key: 'n', label: 'New activations', value: (r) => fmt.count(r.n) },
          { key: 'rate', label: 'Reached first value within 30 days', value: rateText },
          { key: 'flag', label: 'Compared with the rest', value: (r) => (r.flag === 'higher' ? 'Higher than the rest' : r.flag === 'lower' ? 'Lower than the rest' : '') },
        ],
        rows: dim.rows,
      } : null;
    },
  });
})();
