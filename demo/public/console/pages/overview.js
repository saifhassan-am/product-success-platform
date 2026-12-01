/* Overview: what needs a decision now, then one card per topic. */
(() => {
  'use strict';
  const { el, ui } = window.PSP;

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

  /** Keep the "?" button with the last word of the card title, so it never wraps alone. */
  function glueDefine(card) {
    const h = card.querySelector('.card-title');
    const btn = h && h.querySelector('.define-btn');
    const text = h && h.firstChild;
    if (!btn || !text || text.nodeType !== 3) return;
    const words = text.textContent.split(' ');
    const last = words.pop();
    text.textContent = words.length ? `${words.join(' ')} ` : '';
    const group = el('span', { class: 'ov-title-end' }, last);
    h.insertBefore(group, btn);
    group.append(btn);
  }

  /** The headline number with its label, then three rows. `entry` is { headline, rows, compare? }. */
  function cardBody(entry) {
    const h = entry.headline || {};
    const rows = entry.rows || [];
    return [
      el('div', { class: 'ov-headline' },
        h.value !== null && h.value !== undefined ? el('span', { class: 'ov-value', text: String(h.value) }) : null,
        el('span', { class: 'ov-label', text: h.label || '' })),
      entry.compare ? el('p', { class: 'ov-compare', text: `${entry.compare.value}, ${entry.compare.label}` }) : null,
      rows.length
        ? el('ul', { class: 'ov-rows' }, rows.map((r) => el('li', { class: 'ov-row' },
          el('span', { class: 'ov-row-label', text: r.label }),
          el('span', { class: 'ov-row-value', text: r.value === null || r.value === undefined ? window.PSP.fmt.HIDDEN : String(r.value) }),
          r.share !== null && r.share !== undefined
            ? el('span', { class: 'ov-track', 'aria-hidden': 'true' }, el('i', { style: { width: `${Math.max(1, Math.min(100, Number(r.share)))}%` } }))
            : null)))
        : el('p', { class: 'muted', text: 'Nothing to list yet.' }),
    ];
  }

  /** Card for a topic that has one entry per product. The dropdown swaps the entry without leaving the page. */
  function productCard(topic, group, ctx) {
    const entries = group.products || [];
    const key = `${topic.key}_product`;
    let code = CODES.includes(ctx.params[key]) && entries.some((e) => e.code === ctx.params[key]) ? ctx.params[key] : group.default;
    const current = () => entries.find((e) => e.code === code) || entries[0];
    const body = el('div', { class: 'ov-body' });
    const card = ui.card({
      title: topic.question, define: topic.define,
      actions: null,
      body,
    });
    const link = el('a', { class: 'view-all', href: '#', text: 'View all →' });
    const select = () => ui.select({
      label: 'Product', value: code, fk: `ov-${topic.key}-product`,
      options: entries.map((e) => ({ value: e.code, label: e.name })),
      onChange: (v) => { code = v; ctx.set({ [key]: v }, { silent: true }); draw(); },
    });
    function draw() {
      const entry = current();
      link.setAttribute('href', entry.link);
      ui.mount(body, () => [select(), ...cardBody(topic.key === 'integrations' ? entry : entry)]);
    }
    draw();
    // The whole header is the click target, so build it like the shared card does.
    const head = card.querySelector('.card-head');
    head.classList.add('is-link');
    let actions = head.querySelector('.card-actions');
    if (!actions) { actions = el('div', { class: 'card-actions' }); head.append(actions); }
    actions.append(link);
    glueDefine(card);
    return card;
  }

  function simpleCard(topic, entry) {
    const card = ui.card({
      title: topic.question, define: topic.define,
      viewAll: entry.link ? { href: entry.link, label: 'View all' } : null,
      body: cardBody(entry),
    });
    glueDefine(card);
    return card;
  }

  window.PSP.page('insights', {
    title: 'Overview',
    group: 'Product insights',
    async render(ctx) {
      const promise = ctx.view('overview', {});
      const bundle = ctx.reason === 'params' && ctx.el.children.length ? await ui.loading(ctx.el, promise) : await promise;
      if (!ctx.alive()) return;

      const attention = bundle.attention || [];
      const cards = bundle.cards || {};

      ui.mount(ctx.el, () => [
        ui.pageHeader({ crumbs: [], title: 'Overview', purpose: 'What needs a decision now, then one card per topic. All products, each site counted once.' }),
        ui.filterBar({ product: null, actions: { copyLink: true } }),
        ui.coverage(bundle.coverage),
        el('section', { class: 'ov-attention', 'aria-labelledby': 'ov-attention-h' },
          el('h2', { id: 'ov-attention-h', class: 'ov-h2' }, 'Needs attention', ui.define('needs_attention')),
          el('div', { class: 'callouts' }, attention.length
            ? attention.map((a) => ui.callout({ text: a.text, href: a.link }))
            : ui.callout({ text: bundle.all_clear || 'All clear. Nothing changed that needs a decision this week.', quiet: true }))),
        el('div', { class: 'card-grid ov-grid' }, TOPICS.map((t) => {
          const entry = cards[t.key];
          if (!entry) return null;
          const node = t.product ? productCard(t, entry, ctx) : simpleCard(t, entry);
          node.classList.add(`ov-card-${t.key}`);
          return node;
        })),
      ]);
    },
  });
})();
