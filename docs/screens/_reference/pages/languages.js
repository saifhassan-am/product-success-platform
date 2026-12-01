/* Languages page and the language detail page. */
(() => {
  'use strict';
  const PSP = window.PSP;
  const { el, ui, fmt } = PSP;

  const SORTS = ['label', 'dashboard', 'site', 'strings', 'gap'];

  /** Link to the Languages page, keeping the scope and the sort. */
  const listHref = (p, params = {}) => {
    const q = [`product=${encodeURIComponent(p)}`];
    if (SORTS.includes(params.sort)) q.push(`sort=${params.sort}`, `dir=${params.dir === 'asc' ? 'asc' : 'desc'}`);
    return `#/insights/languages?${q.join('&')}`;
  };
  const detailHref = (code, p, params) => `#/insights/languages/${encodeURIComponent(code)}${listHref(p, params).slice(listHref(p, params).indexOf('?'))}`;

  const shareOf = (cell) => (cell ? cell.share : null);

  async function load(ctx, p) {
    const built = ctx.el.dataset.built === 'languages';
    const promise = PSP.view('languages', { product: p.code });
    const bundle = built ? await ui.loading(ctx.el, promise) : await promise;
    return bundle;
  }

  const productBar = (ctx, p, exportTable) => ui.filterBar({
    product: { value: p.code, allowAll: true, onChange: (code) => ctx.set({ product: code }) },
    segment: null,
    actions: { copyLink: true, exportTable },
  });

  // ---- the list

  PSP.page('insights/languages', {
    title: 'Languages',
    group: 'Product insights',
    async render(ctx) {
      const p = ctx.product({ allowAll: true });
      const bundle = await load(ctx, p);
      if (!ctx.alive()) return;
      const all = p.code === 'all';
      const sort = { key: SORTS.includes(ctx.params.sort) ? ctx.params.sort : 'dashboard', dir: ctx.params.dir === 'asc' ? 'asc' : 'desc' };

      const columns = [
        { key: 'label', label: 'Language', sort: true },
        { key: 'dashboard', label: 'As dashboard language', numeric: true, sort: (r) => shareOf(r.dashboard), define: 'dashboard_language', render: (r) => fmt.share(shareOf(r.dashboard)) },
        { key: 'site', label: 'As site language', numeric: true, sort: (r) => shareOf(r.site), define: 'site_language', render: (r) => fmt.share(shareOf(r.site)) },
        {
          key: 'strings', label: 'Strings translated', numeric: true, define: 'strings_translated',
          sort: (r) => (r.strings_translated ? r.strings_translated.percent : null),
          render: (r) => (r.strings_translated ? `${r.strings_translated.percent}%` : el('span', { class: 'muted', text: all ? 'Pick a product' : 'No translation files' })),
        },
        {
          key: 'gap', label: 'Translation gap', define: 'translation_gap', sort: (r) => (r.gap ? 1 : 0),
          render: (r) => (r.gap
            ? el('span', {}, ui.status('warning', 'Translation gap'), all && r.gap_products.length ? el('small', { class: 'muted lang-gap-in', text: ` in ${r.gap_products.map((c) => PSP.productName(c)).join(', ')}` }) : null)
            : el('span', { class: 'muted', text: 'No gap' })),
        },
      ];
      const other = bundle.other;
      const footer = other ? { label: other.label, dashboard: fmt.share(shareOf(other.dashboard)), site: fmt.share(shareOf(other.site)) } : null;

      const exportTable = () => ({
        filename: `languages-${p.code}.csv`,
        columns: [
          { key: 'label', label: 'Language' },
          { key: 'dashboard', label: 'As dashboard language (%)', value: (r) => fmt.share(shareOf(r.dashboard)) },
          { key: 'site', label: 'As site language (%)', value: (r) => fmt.share(shareOf(r.site)) },
          { key: 'strings', label: 'Strings translated (%)', value: (r) => (r.strings_translated ? r.strings_translated.percent : all ? 'Pick a product' : 'No translation files') },
          { key: 'gap', label: 'Translation gap', value: (r) => (r.gap ? 'Yes' : 'No') },
        ],
        rows: [...bundle.rows, ...(other ? [{ label: other.label, dashboard: other.dashboard, site: other.site, strings_translated: null, gap: false }] : [])],
      });
      const bar = productBar(ctx, p, exportTable);

      const nonEnglish = bundle.dashboard_not_english_share;
      const card = ui.card({
        title: 'Which languages do sites use, and are they translated?',
        sub: `${nonEnglish === null ? 'Fewer than 10' : `${nonEnglish}%`} of sites use a dashboard language other than English. Share of active sites.`,
        body: [
          el('p', { class: 'muted lang-explain' },
            el('strong', { text: 'Dashboard language' }), ': what our screens must speak. ',
            el('strong', { text: 'Site language' }), ': what visitors see.'),
          all ? el('p', { class: 'muted lang-explain', text: 'Pick a product to see strings translated.' }) : null,
          ui.table({
            columns, rows: bundle.rows, sort, footer,
            onSort: (s) => ctx.set({ sort: s.key, dir: s.dir }, { replace: true }),
            rowHref: (r) => detailHref(r.code, p.code, { sort: sort.key, dir: sort.dir }),
            caption: 'Languages',
            empty: 'No languages to show yet.',
          }),
          el('p', { class: 'muted small lang-explain' }, `${bundle.gap_rule} ${bundle.strings_note}`),
        ],
      });

      ui.mount(ctx.el, () => [
        ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Languages' }], title: 'Languages', purpose: 'Which languages sites use, and how well each is translated.' }),
        bar,
        ui.coverage(bundle.coverage),
        card,
      ]);
      ctx.el.dataset.built = 'languages';
      if (bar.refreshExport) bar.refreshExport();
    },
  });

  // ---- one language

  PSP.page('insights/languages/:code', {
    title: 'Language',
    group: 'Product insights',
    async render(ctx) {
      const p = ctx.product({ allowAll: true });
      const code = ctx.params.code;
      const bundle = await load(ctx, p);
      if (!ctx.alive()) return;
      const d = bundle.details[code];
      const row = bundle.rows.find((r) => r.code === code);
      const label = d ? d.label : (row ? row.label : 'Language');
      ctx.title(`${label} · Languages`);
      const back = listHref(p.code, ctx.params);
      const backLink = el('a', { class: 'btn-link lang-back', href: back, text: '← All languages' });
      const header = ui.pageHeader({
        crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Languages', href: back }, { label }],
        title: label,
        purpose: 'Sites by product, how often the dashboard and site languages differ, and how much is translated.',
      });

      if (!d) {
        const bar = productBar(ctx, p, () => null);
        ui.mount(ctx.el, () => [header, backLink, bar, ui.coverage(bundle.coverage),
          ui.card({ title: `Is there data for this language in ${p.name}?`, body: ui.empty(`This language is not shown separately for ${p.name}. Fewer than 10 sites use it, or it is grouped under Other languages.`, { title: 'No page for this language' }) })]);
        ctx.el.dataset.built = 'languages';
        if (bar.refreshExport) bar.refreshExport();
        return;
      }

      const exportTable = () => ({
        filename: `language-${code}-${p.code}.csv`,
        columns: [
          { key: 'name', label: 'Product' },
          { key: 'dash', label: 'Dashboard language, share of sites (%)', value: (r) => (r.dashboard.share === null ? fmt.HIDDEN : r.dashboard.share) },
          { key: 'site', label: 'Site language, share of sites (%)', value: (r) => (r.site.share === null ? fmt.HIDDEN : r.site.share) },
        ],
        rows: d.by_product,
      });
      const bar = productBar(ctx, p, exportTable);

      // Sites by product: two lists on one scale.
      const scale = ui.barScale(d.by_product.flatMap((r) => [r.dashboard.share, r.site.share]));
      const listFor = (key) => ui.barList(d.by_product.map((r) => ({ label: r.name, share: r[key].share, sites: r[key].sites })), {
        scale,
        sub: (r) => (r.sites === 0 ? el('span', { class: 'bar-sub', text: 'None' }) : null),
      });
      const byProduct = ui.card({
        title: `Which products have sites using ${label}?`,
        sub: 'Share of each product\'s active sites, on one scale.',
        body: el('div', { class: 'lang-split' },
          el('section', {}, el('h3', { class: 'lang-h' }, 'As the dashboard language', ui.define('dashboard_language')), listFor('dashboard')),
          el('section', {}, el('h3', { class: 'lang-h' }, 'As the site language', ui.define('site_language')), listFor('site'))),
      });

      // Mismatch.
      const m = d.mismatch;
      let mismatchBody;
      if (!m) {
        mismatchBody = ui.notEnough(`Fewer than 10 sites use ${label} as either language.`);
      } else {
        mismatchBody = [
          ui.tiles([{
            label: 'Sites where the two languages differ',
            value: m.share === null ? null : `${m.share}%`,
            note: `Among about ${fmt.count(m.population)} sites that use ${label} as either one`,
          }]),
          m.pairs.length
            ? [el('p', { class: 'muted lang-explain', text: m.pairs_note }), ui.barList(m.pairs, { unit: 'sites' })]
            : el('p', { class: 'muted lang-explain', text: m.sites === null ? 'Fewer than 10 sites differ, so no pairs are shown.' : 'No pair is common enough to show.' }),
        ];
      }
      const mismatch = ui.card({
        title: 'How often do the two languages differ?',
        sub: `${label}: for example, the dashboard in English on a site that shows visitors another language.`,
        define: 'dashboard_language',
        body: mismatchBody,
      });

      // Strings translated.
      const strings = ui.card({
        title: `How much of each product is translated into ${label}?`,
        sub: bundle.strings_note,
        define: 'strings_translated',
        body: ui.table({
          columns: [
            { key: 'name', label: 'Product' },
            { key: 'percent', label: 'Strings translated', numeric: true, sort: (r) => (r.strings_translated ? r.strings_translated.percent : null), render: (r) => (r.strings_translated ? `${r.strings_translated.percent}%` : el('span', { class: 'muted', text: 'No translation files' })) },
            { key: 'updated', label: 'Last updated', sort: (r) => (r.strings_translated ? r.strings_translated.updated : null), render: (r) => (r.strings_translated ? PSP.shortDate(r.strings_translated.updated) : null) },
          ],
          rows: d.strings,
          rowHeader: true,
          caption: `Strings translated into ${label}`,
        }),
      });

      ui.mount(ctx.el, () => [header, backLink, bar, ui.coverage(bundle.coverage), byProduct, el('div', { class: 'card-grid' }, mismatch, strings)]);
      ctx.el.dataset.built = 'languages';
      if (bar.refreshExport) bar.refreshExport();
    },
  });
})();
