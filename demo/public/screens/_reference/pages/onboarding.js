/* Onboarding: where onboarding fails, and for whom. */
(() => {
  'use strict';
  const { el, ui, fmt } = window.PSP;

  const NOT_ENOUGH = 'Not enough data yet';

  function rateText(r) {
    if (r.rate) return fmt.range(r.rate);
    return r.n === null ? fmt.HIDDEN : NOT_ENOUGH;
  }

  function flagNode(r) {
    if (r.flag === 'higher') return ui.status('good', 'Higher than the rest');
    if (r.flag === 'lower') return ui.status('warning', 'Lower than the rest');
    return null;
  }

  function overallNode(o) {
    if (o.rate) {
      return el('p', { class: 'ob-overall' },
        el('strong', { text: `Overall: ${fmt.range(o.rate)}` }),
        ` of about ${fmt.count(o.n)} new activations reached first value within 30 days.`);
    }
    return ui.notEnough(`About ${fmt.count(o.n)} new activations so far. A rate needs 100.`);
  }

  window.PSP.page('insights/onboarding', {
    title: 'Onboarding',
    group: 'Product insights',
    async render(ctx) {
      const p = ctx.product({ allowAll: false });
      const promise = ctx.view('onboarding', { product: p.code });
      const b = ctx.reason === 'params' && ctx.el.children.length ? await ui.loading(ctx.el, promise) : await promise;
      if (!ctx.alive()) return;

      const fv = b.first_value;
      const dims = fv.dims || [];
      const dim = dims.find((d) => d.dim === ctx.params.by) || dims[0] || null;

      ui.mount(ctx.el, () => {
        const bar = ui.filterBar({
          product: { value: p.code, allowAll: false, fallback: p.fallback, onChange: (code) => ctx.set({ product: code }) },
          extra: dims.length ? [ui.select({
            label: 'Break down by', value: dim.dim, fk: 'ob-by',
            options: dims.map((d) => ({ value: d.dim, label: d.label })),
            onChange: (v) => ctx.set({ by: v }),
          })] : [],
          actions: {
            copyLink: true,
            exportTable: () => (dim ? {
              filename: `onboarding-${p.code}-${dim.dim}.csv`,
              columns: [
                { key: 'label', label: dim.label },
                { key: 'n', label: 'New activations', value: (r) => fmt.count(r.n) },
                { key: 'rate', label: 'Reached first value within 30 days', value: rateText },
                { key: 'flag', label: 'Compared with the rest', value: (r) => (r.flag === 'higher' ? 'Higher than the rest' : r.flag === 'lower' ? 'Lower than the rest' : '') },
              ],
              rows: dim.rows,
            } : null),
          },
        });
        const body = dim ? [
          overallNode(fv.overall),
          ui.table({
            caption: `First value by ${dim.label.toLowerCase()}`,
            columns: [
              { key: 'label', label: dim.label },
              { key: 'n', label: 'New activations', numeric: true, render: (r) => fmt.count(r.n) },
              { key: 'rate', label: 'Reached first value within 30 days', numeric: true, define: 'first_value', render: rateText },
              { key: 'flag', label: 'Compared with the rest', render: (r) => flagNode(r) || el('span') },
            ],
            rows: dim.rows,
          }),
          el('p', { class: 'muted ob-note', text: `A rate needs 100 activations in the group. ${fv.comparisons} ${fv.comparisons === 1 ? 'comparison on this page has' : 'comparisons on this page have'} enough data, and a difference is highlighted only if it holds up after allowing for that many. Release, PHP and language are as they were at activation.` }),
        ] : ui.empty('No activations to break down yet.');
        return [
          ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Onboarding' }], title: 'Onboarding', purpose: 'Where onboarding fails, and for whom: how many new sites reach first value, and what they ran when they activated.' }),
          bar,
          ui.coverage(b.coverage),
          ui.card({
            title: 'Where does onboarding fail, and for whom?',
            sub: `${b.scope.name} sites activated at least 30 days ago, by what they ran at activation.`,
            define: 'first_value',
            body,
          }),
        ];
      });
    },
  });
})();
