/* Overview: what needs a decision now, then one card per topic. A port of console/pages/overview.js.
   The shell, header and the nine card frames are markup in overview.html; the data parts are regions. */
(() => {
  'use strict';
  const { esc, fmt, h } = window.Screens;
  const S = window.Screens;

  const CODES = ['tl', 'ta', 'tqb'];

  // One entry per card, in display order: the question it answers and the measure its headline needs defined.
  const TOPICS = [
    { key: 'releases', question: 'Are sites on the latest release?', define: 'latest_release' },
    { key: 'php', question: 'How many sites run PHP without security fixes?', define: 'unsupported_php' },
    { key: 'wordpress', question: 'How old are the WordPress versions sites run?' },
    { key: 'languages', question: 'Which languages do people use?', define: 'dashboard_language' },
    { key: 'features', question: 'Which features do sites use?', define: 'in_use', product: true },
    { key: 'integrations', question: 'Which services do sites connect?', define: 'used_live_form', product: true },
    { key: 'activations', question: 'Are people switching our plugins off?', define: 'deactivation_rate_4w' },
    { key: 'onboarding', question: 'Do new sites reach first value?', define: 'first_value' },
    { key: 'alongside', question: 'What do sites run alongside Thrive?' },
  ];

  const SINGULAR = { features: ['feature', 'key'], integrations: ['integration', 'key'], languages: ['language', 'code'] };

  /** The console's hash links map one to one onto the screen files: "#/insights/php?x=1" -> "php.html?x=1". */
  function screenLink(link) {
    if (!link) return '';
    const [path, q] = String(link).replace(/^#\//, '').split('?');
    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'insights') parts.shift();
    const page = parts[0] || 'overview';
    const query = q ? `&${q}` : '';
    if (parts.length > 1 && SINGULAR[page]) {
      const [file, param] = SINGULAR[page];
      return `${file}.html?${param}=${parts[1]}${query}`;
    }
    return `${page}.html${q ? `?${q}` : ''}`;
  }

  /** Keep the "?" button with the last word of the card title, so it never wraps alone. */
  function titleHtml(topic) {
    const def = topic.define ? S.define(topic.define) : '';
    if (!def) return esc(topic.question);
    const words = topic.question.split(' ');
    const last = words.pop();
    return `${words.length ? esc(`${words.join(' ')} `) : ''}${h('span', { class: 'ov-title-end' }, esc(last), def)}`;
  }

  /** The headline number with its label, then three rows. `entry` is { headline, rows, compare? }. */
  function cardBody(entry) {
    const hl = entry.headline || {};
    const rows = entry.rows || [];
    return [
      h('div', { class: 'ov-headline' },
        hl.value !== null && hl.value !== undefined ? h('span', { class: 'ov-value' }, esc(String(hl.value))) : '',
        h('span', { class: 'ov-label' }, esc(hl.label || ''))),
      entry.compare ? h('p', { class: 'ov-compare' }, esc(`${entry.compare.value}, ${entry.compare.label}`)) : '',
      rows.length
        ? h('ul', { class: 'ov-rows' }, rows.map((r) => h('li', { class: 'ov-row' },
          h('span', { class: 'ov-row-label' }, esc(r.label)),
          h('span', { class: 'ov-row-value' }, esc(r.value === null || r.value === undefined ? fmt.HIDDEN : String(r.value))),
          r.share !== null && r.share !== undefined
            ? h('span', { class: 'ov-track', 'aria-hidden': 'true' }, h('i', { style: `width: ${Math.max(1, Math.min(100, Number(r.share)))}%` }))
            : '')))
        : h('p', { class: 'muted' }, 'Nothing to list yet.'),
    ].join('');
  }

  /** What goes inside a card's frame: its head (title, View all) and body. */
  function frame(topic, link, body) {
    return h('div', { class: `card-head${link ? ' is-link' : ''}` },
      h('div', {}, h('h2', { class: 'card-title' }, titleHtml(topic))),
      link ? h('div', { class: 'card-actions' }, h('a', { class: 'view-all', href: link }, 'View all →')) : '')
      + h('div', { class: 'card-body' }, body);
  }

  /** A card with one entry per product: the Product dropdown swaps the entry. */
  function productCard(topic, group, p) {
    const entries = group.products || [];
    const key = `${topic.key}_product`;
    const code = CODES.includes(p[key]) && entries.some((e) => e.code === p[key]) ? p[key] : group.default;
    const entry = entries.find((e) => e.code === code) || entries[0];
    const select = S.select({
      label: 'Product', value: code, fk: `ov-${topic.key}-product`, param: key,
      options: entries.map((e) => ({ value: e.code, label: e.name })),
    });
    return frame(topic, screenLink(entry.link), h('div', { class: 'ov-body' }, select, cardBody(entry)));
  }

  function simpleCard(topic, entry) {
    return frame(topic, screenLink(entry.link), cardBody(entry));
  }

  S.page({
    defaults: { features_product: 'tl', integrations_product: 'tl' },

    load: (p, opts) => S.view('overview', {}, opts),

    regions(bundle, p) {
      const attention = bundle.attention || [];
      const cards = bundle.cards || {};
      const out = {
        coverage: S.coverage(bundle.coverage),
        attention: attention.length
          ? attention.map((a) => S.callout({ text: a.text, href: screenLink(a.link) })).join('')
          : S.callout({ text: bundle.all_clear || 'All clear. Nothing changed that needs a decision this week.', quiet: true }),
      };
      for (const t of TOPICS) {
        const entry = cards[t.key];
        out[`card-${t.key}`] = !entry ? '' : t.product ? productCard(t, entry, p) : simpleCard(t, entry);
      }
      return out;
    },
  });
})();
