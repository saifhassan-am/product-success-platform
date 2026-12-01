/* One language: sites by product, how often the two languages differ, and how much is translated.
   A port of the language page in console/pages/languages.js. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;

  const SORTS = ['label', 'dashboard', 'site', 'strings', 'gap'];

  /** The link back to Languages, keeping the product and the sort. */
  const listHref = (p) => S.href('languages.html', { product: p.product, ...(SORTS.includes(p.sort) ? { sort: p.sort, dir: p.dir === 'asc' ? 'asc' : 'desc' } : {}) });

  /** What goes inside a header element: the crumbs, title and purpose. */
  const headerInner = (o) => S.pageHeader(o).replace(/^<header[^>]*>/, '').replace(/<\/header>$/, '');

  const PURPOSE = 'Sites by product, how often the dashboard and site languages differ, and how much is translated.';

  S.page({
    defaults: { product: 'all', code: 'es', sort: '', dir: '' },
    product: { allowAll: true },

    load: (p, opts) => S.view('languages', { product: p.product }, opts),

    regions(b, p) {
      const d = b.details[p.code];
      const row = b.rows.find((r) => r.code === p.code);
      const label = d ? d.label : (row ? row.label : 'Language');
      const back = listHref(p);
      const out = {
        header: headerInner({ crumbs: [{ label: 'Insights', href: 'overview.html' }, { label: 'Languages', href: back }, { label }], title: label, purpose: PURPOSE }),
        back: h('a', { class: 'btn-link lang-back', href: back }, '← All languages'),
        coverage: S.coverage(b.coverage),
      };

      if (!d) {
        return {
          ...out, byproduct: '', grid: '',
          missing: S.card({ title: `Is there data for this language in ${S.productName(p.product)}?`, body: S.empty(`This language is not shown separately for ${S.productName(p.product)}. Fewer than 10 sites use it, or it is grouped under Other languages.`, { title: 'No page for this language' }) }),
        };
      }

      // Sites by product: two lists on one scale.
      const scale = S.barScale(d.by_product.flatMap((r) => [r.dashboard.share, r.site.share]));
      const listFor = (key) => S.barList(d.by_product.map((r) => ({ label: r.name, share: r[key].share, sites: r[key].sites })), {
        scale,
        subHtml: (r) => (r.sites === 0 ? h('span', { class: 'bar-sub' }, 'None') : null),
      });
      const byproduct = S.card({
        title: `Which products have sites using ${label}?`,
        sub: 'Share of each product\'s active sites, on one scale.',
        body: h('div', { class: 'lang-split' },
          h('section', {}, h('h3', { class: 'lang-h' }, 'As the dashboard language', S.define('dashboard_language')), listFor('dashboard')),
          h('section', {}, h('h3', { class: 'lang-h' }, 'As the site language', S.define('site_language')), listFor('site'))),
      });

      // How often the two differ.
      const m = d.mismatch;
      let mismatchBody;
      if (!m) {
        mismatchBody = S.notEnough(`Fewer than 10 sites use ${label} as either language.`);
      } else {
        mismatchBody = [
          S.tiles([{
            label: 'Sites where the two languages differ',
            value: m.share === null ? null : `${m.share}%`,
            note: `Among about ${fmt.count(m.population)} sites that use ${label} as either one`,
          }]),
          m.pairs.length
            ? [h('p', { class: 'muted lang-explain' }, esc(m.pairs_note)), S.barList(m.pairs, { unit: 'sites' })]
            : h('p', { class: 'muted lang-explain' }, esc(m.sites === null ? 'Fewer than 10 sites differ, so no pairs are shown.' : 'No pair is common enough to show.')),
        ].join('');
      }
      const mismatch = S.card({
        title: 'How often do the two languages differ?',
        sub: `${label}: for example, the dashboard in English on a site that shows visitors another language.`,
        define: 'dashboard_language',
        body: mismatchBody,
      });

      // Strings translated.
      const strings = S.card({
        title: `How much of each product is translated into ${label}?`,
        sub: b.strings_note,
        define: 'strings_translated',
        body: S.table({
          columns: [
            { key: 'name', label: 'Product', render: (r) => esc(r.name) },
            { key: 'percent', label: 'Strings translated', numeric: true, sort: (r) => (r.strings_translated ? r.strings_translated.percent : null), render: (r) => (r.strings_translated ? esc(`${r.strings_translated.percent}%`) : h('span', { class: 'muted' }, 'No translation files')) },
            { key: 'updated', label: 'Last updated', sort: (r) => (r.strings_translated ? r.strings_translated.updated : null), render: (r) => (r.strings_translated ? esc(S.shortDate(r.strings_translated.updated)) : null) },
          ],
          rows: d.strings,
          rowHeader: true,
          caption: `Strings translated into ${label}`,
        }),
      });

      return { ...out, byproduct, grid: mismatch + strings, missing: '' };
    },

    exportTable(b, p) {
      const d = b.details[p.code];
      if (!d) return null;
      return {
        filename: `language-${p.code}-${p.product}.csv`,
        columns: [
          { key: 'name', label: 'Product' },
          { key: 'dash', label: 'Dashboard language, share of sites (%)', value: (r) => (r.dashboard.share === null ? fmt.HIDDEN : r.dashboard.share) },
          { key: 'site', label: 'Site language, share of sites (%)', value: (r) => (r.site.share === null ? fmt.HIDDEN : r.site.share) },
        ],
        rows: d.by_product,
      };
    },

    after(b, p) {
      const d = b.details[p.code];
      const row = b.rows.find((r) => r.code === p.code);
      document.title = `${d ? d.label : (row ? row.label : 'Language')} · Languages · Product Success`;
    },
  });
})();
