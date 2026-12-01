/* Languages: which languages sites use, and how well each is translated. A port of the list in console/pages/languages.js.
   Sorting keeps the sort in the link, so each language's page and its Back link carry it. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;

  const SORTS = ['label', 'dashboard', 'site', 'strings', 'gap'];
  const shareOf = (cell) => (cell ? cell.share : null);

  /** The link to a language's page, keeping the product and the sort. */
  const detailHref = (code, product, sort) => S.href('language.html', {
    code, product, ...(SORTS.includes(sort.key) ? { sort: sort.key, dir: sort.dir } : {}),
  });

  S.page({
    defaults: { product: 'all', sort: '', dir: '' },
    product: { allowAll: true },

    load: (p, opts) => S.view('languages', { product: p.product }, opts),

    regions(b, p) {
      const all = p.product === 'all';
      const sort = { key: SORTS.includes(p.sort) ? p.sort : 'dashboard', dir: p.dir === 'asc' ? 'asc' : 'desc' };
      const nonEnglish = b.dashboard_not_english_share;
      const columns = [
        { key: 'label', label: 'Language', sort: true, render: (r) => esc(r.label) },
        { key: 'dashboard', label: 'As dashboard language', numeric: true, sort: (r) => shareOf(r.dashboard), define: 'dashboard_language', render: (r) => esc(fmt.share(shareOf(r.dashboard))) },
        { key: 'site', label: 'As site language', numeric: true, sort: (r) => shareOf(r.site), define: 'site_language', render: (r) => esc(fmt.share(shareOf(r.site))) },
        {
          key: 'strings', label: 'Strings translated', numeric: true, define: 'strings_translated',
          sort: (r) => (r.strings_translated ? r.strings_translated.percent : null),
          render: (r) => (r.strings_translated ? esc(`${r.strings_translated.percent}%`) : h('span', { class: 'muted' }, esc(all ? 'Pick a product' : 'No translation files'))),
        },
        {
          key: 'gap', label: 'Translation gap', define: 'translation_gap', sort: (r) => (r.gap ? 1 : 0),
          render: (r) => (r.gap
            ? h('span', {}, S.status('warning', 'Translation gap'), all && r.gap_products.length ? h('small', { class: 'muted lang-gap-in' }, esc(` in ${r.gap_products.map((c) => S.productName(c)).join(', ')}`)) : '')
            : h('span', { class: 'muted' }, 'No gap')),
        },
      ];
      const other = b.other;
      const footer = other ? { label: esc(other.label), dashboard: esc(fmt.share(shareOf(other.dashboard))), site: esc(fmt.share(shareOf(other.site))) } : null;
      return {
        coverage: S.coverage(b.coverage),
        sub: esc(`${nonEnglish === null ? 'Fewer than 10' : `${nonEnglish}%`} of sites use a dashboard language other than English. Share of active sites.`),
        body: [
          h('p', { class: 'muted lang-explain' }, h('strong', {}, 'Dashboard language'), esc(': what our screens must speak. '), h('strong', {}, 'Site language'), esc(': what visitors see.')),
          all ? h('p', { class: 'muted lang-explain' }, esc('Pick a product to see strings translated.')) : '',
          S.table({
            columns, rows: b.rows, sort, footer,
            rowHref: (r) => detailHref(r.code, p.product, sort),
            caption: 'Languages',
            empty: 'No languages to show yet.',
          }),
          h('p', { class: 'muted small lang-explain' }, esc(`${b.gap_rule} ${b.strings_note}`)),
        ].join(''),
      };
    },

    exportTable(b, p) {
      const all = p.product === 'all';
      const other = b.other;
      return {
        filename: `languages-${p.product}.csv`,
        columns: [
          { key: 'label', label: 'Language' },
          { key: 'dashboard', label: 'As dashboard language (%)', value: (r) => fmt.share(shareOf(r.dashboard)) },
          { key: 'site', label: 'As site language (%)', value: (r) => fmt.share(shareOf(r.site)) },
          { key: 'strings', label: 'Strings translated (%)', value: (r) => (r.strings_translated ? r.strings_translated.percent : all ? 'Pick a product' : 'No translation files') },
          { key: 'gap', label: 'Translation gap', value: (r) => (r.gap ? 'Yes' : 'No') },
        ],
        rows: [...b.rows, ...(other ? [{ label: other.label, dashboard: other.dashboard, site: other.site, strings_translated: null, gap: false }] : [])],
      };
    },
  });

  // A click on a column head sorts the table in place (shared behaviour); keep the sort in the link, and
  // draw the table again from the data so the language links carry the new sort.
  document.addEventListener('screens:sort', (e) => {
    const { index, dir } = e.detail;
    if (SORTS[index]) S.setParams({ sort: SORTS[index], dir }, { replace: true });
  });
})();
