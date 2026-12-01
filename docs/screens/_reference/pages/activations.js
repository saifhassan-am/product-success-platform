/* Activations page (all products or one). Like Insights, every number comes from the published
   tables: already rounded to the nearest 5, with small groups already removed. This file draws
   them and sorts the comparison table; it never adds anything up itself. */
(() => {
  'use strict';
  const P = window.PSP;
  const { el, ui, fmt } = P;

  const HIDDEN = fmt.HIDDEN;
  const SHOWN = 5;
  const UNDO_MS = 10000;
  const PERIODS = [4, 12, 26, 52];
  const BANDS = [['any', 'Any time'], ['first_week', 'First week'], ['later', 'Later']];
  // The eleven reasons in the order the question lists them (the middle nine are shuffled for each person there).
  const REASONS = [
    ['temporary', 'Temporary, troubleshooting or testing'], ['not_working', "Couldn't get it working"], ['hard_to_use', 'Too hard to use'],
    ['broke_after_update', 'Stopped working after an update'], ['conflict', 'Clashes with a theme or plugin'], ['slow', 'Slowed the site down'],
    ['missing', 'Missing something they need'], ['switching', 'Switching to another tool'], ['price', 'Too expensive, or license ended'],
    ['not_needed', "Don't need it anymore"], ['other', 'Something else'],
  ];
  const SORT_KEYS = ['name', 'active', 'activated', 'deactivated', 'net', 'rate_4w', 'off_7d', 'off_30d', 'top_reason', 'answered'];

  const count = (n) => fmt.count(n);
  const signed = (n) => fmt.signed(n);
  const orNull = (n, f) => (n === null || n === undefined ? null : f(n));
  const fixed = (x, d) => Number(x).toFixed(d);
  const hasRate = (r) => !!r && r.value !== null && r.value !== undefined;
  const rate = (r) => (hasRate(r) ? `${fixed(r.value, r.decimals)}%` : null);
  const rangeText = (r) => (hasRate(r) ? `${fixed(r.low, r.decimals)} to ${fixed(r.high, r.decimals)}%` : null);
  const notYet = (r) => (r && r.why === 'too_recent' ? 'Too soon to know' : 'Not enough data yet');
  const weekOf = (iso) => `Week of ${P.dayLabel(iso)}`;

  // ------------------------------------------------------------------ data

  const cache = new Map();
  function getBundle(product, weeks) {
    const key = `${product}|${weeks}`;
    if (!cache.has(key)) {
      const q = new URLSearchParams({ product, weeks: String(weeks) }).toString();
      cache.set(key, P.api(`/api/v1/console/activations?${q}`).catch((e) => { cache.delete(key); throw e; }));
    }
    return cache.get(key);
  }

  // ------------------------------------------------------------------ removing a comment, with Undo

  // A removal is hidden at once and sent to the server only after UNDO_MS, so Undo costs nothing.
  const hidden = new Set(); // comment ids hidden while Undo is still possible
  const pending = new Map(); // id -> { timer, product, node }
  let active = null; // { ctx, reload, repaintComments } for the page on screen

  async function commit(id, { keepalive = false } = {}) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(id);
    if (item.node) item.node.remove(); // too late to undo now
    try {
      await P.api(`/api/v1/console/activations/comments/${id}/remove?product=${encodeURIComponent(item.product)}`, { method: 'POST', body: '{}', keepalive });
      cache.clear();
      if (active && active.ctx.alive()) await active.reload();
      hidden.delete(id);
    } catch (e) {
      hidden.delete(id);
      P.toast(e.message, 'error');
      if (active && active.ctx.alive()) active.repaintComments();
    }
  }

  function removeComment(id, product, index) {
    if (pending.has(id)) return;
    hidden.add(id);
    const node = P.toast('Comment removed', '', { duration: UNDO_MS, action: { label: 'Undo', onClick: () => undo(id) } });
    pending.set(id, { timer: setTimeout(() => commit(id), UNDO_MS), product, node });
    if (!active) return;
    active.repaintComments();
    const buttons = P.$$('#act-comments .act-remove');
    const next = buttons[Math.min(index, buttons.length - 1)] || P.$('[data-fk="act-reason"]');
    if (next) next.focus({ preventScroll: true });
  }

  function undo(id) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(id);
    hidden.delete(id);
    if (!active) return;
    active.repaintComments();
    const back = P.$$('#act-comments .act-remove').find((b) => b.dataset.id === String(id));
    if (back) back.focus({ preventScroll: true });
  }

  // Leaving the tab or the page before the 10 seconds end: send the removals now.
  const flushAll = (opts) => { [...pending.keys()].forEach((id) => commit(id, opts)); };
  window.addEventListener('pagehide', () => flushAll({ keepalive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll({ keepalive: true }); });

  // ------------------------------------------------------------------ pieces

  function coverageLine(b) {
    const c = b.coverage;
    return el('div', { class: 'coverage' },
      el('div', { class: 'coverage-line' },
        el('span', {},
          el('strong', { text: `Counts come from about ${count(c.active_at_start)} opted-in production sites` }),
          ` that had ${b.product.code === 'all' ? 'a product' : b.product.name} on when the period began. Local and staging sites are left out. `,
          `Reasons come from about ${count(c.answers)} answers to the deactivation question, from any site that chose to answer${c.answers_opted_in_share === null ? '' : `; ${c.answers_opted_in_share}% of them from opted-in sites`}. `,
          ui.define('sample'))),
      el('p', {},
        'Weeks run Monday to Sunday and are written each Wednesday, once a switch-off has stayed off for 48 hours. ',
        el('strong', { text: 'Demo: ' }),
        "these totals are invented at the scale we'd expect from opted-in sites in production, so they're bigger than the few hundred sites on the other pages."));
  }

  function tilesFor(b) {
    const t = b.tiles;
    const items = [
      { label: 'Activated', value: orNull(t.activated, count), note: `${count(t.first_seen)} first seen, ${count(t.came_back)} came back`, define: 'activated' },
      { label: 'Deactivated', value: orNull(t.deactivated, count), note: 'Still off 48 hours later', define: 'deactivated' },
      { label: 'Net change', value: orNull(t.net, signed), note: 'Activated minus deactivated', define: 'net_change' },
      hasRate(t.rate_4w)
        ? { label: '4-week deactivation rate', value: rate(t.rate_4w), note: `95% range ${rangeText(t.rate_4w)}`, define: 'deactivation_rate_4w' }
        : { label: '4-week deactivation rate', value: 'Not enough data yet', note: 'Needs 100 active sites', define: 'deactivation_rate_4w', small: true },
      hasRate(t.off_7d)
        ? { label: 'Off within 7 days', value: rate(t.off_7d), note: `Of first-seen activations. 30 days: ${rate(t.off_30d) || notYet(t.off_30d).toLowerCase()}`, define: 'off_7d' }
        : { label: 'Off within 7 days', value: notYet(t.off_7d), note: 'Needs 100 first-seen activations', define: 'off_7d', small: true },
      t.answered === null
        ? { label: 'Answered the question', value: 'Not enough data yet', note: `Of about ${count(t.shown)} times it was shown on opted-in sites`, define: 'answered', small: true }
        : { label: 'Answered the question', value: `${t.answered}%`, note: `Of about ${count(t.shown)} times it was shown on opted-in sites`, define: 'answered' },
    ];
    const node = ui.tiles(items);
    items.forEach((it, i) => {
      const v = node.children[i] && node.children[i].querySelector('.tile-value');
      if (it.small && v) v.classList.add('is-hidden');
    });
    node.classList.add('act-tiles');
    return node;
  }

  const rateCell = (r) => (hasRate(r)
    ? [rate(r), el('small', { class: 'range', text: rangeText(r) })]
    : el('span', { class: 'muted', text: r ? notYet(r) : 'Not enough data yet' }));

  function compareCard(b, ctx, current, onPick) {
    const nameCell = (r) => (r.code === 'all' && r === b.table.total
      ? r.name
      : el('button', {
        type: 'button', class: 'btn-link act-pick', 'aria-pressed': String(r.code === current), 'data-fk': `pick-${r.code}`,
        title: r.code === current ? 'Show all products' : `Show ${r.name} on this page`,
        onclick: () => onPick(r.code === current ? 'all' : r.code),
      }, r.name, r.code === current ? el('span', { class: 'act-showing', text: ' (showing)' }) : null));
    const columns = [
      { key: 'name', label: 'Product', sort: true, render: nameCell },
      { key: 'active', label: 'Active at start', numeric: true, sort: (r) => r.active, render: (r) => count(r.active) },
      { key: 'activated', label: 'Activated', numeric: true, sort: (r) => r.activated, define: 'activated', render: (r) => [count(r.activated), el('small', { class: 'range', text: `${count(r.first_seen)} first seen` })] },
      { key: 'deactivated', label: 'Deactivated', numeric: true, sort: (r) => r.deactivated, define: 'deactivated', render: (r) => count(r.deactivated) },
      { key: 'net', label: 'Net change', numeric: true, sort: (r) => r.net, define: 'net_change', render: (r) => signed(r.net) },
      { key: 'rate_4w', label: '4-week deactivation rate', numeric: true, sort: (r) => (hasRate(r.rate_4w) ? r.rate_4w.value : null), define: 'deactivation_rate_4w', render: (r) => rateCell(r.rate_4w) },
      { key: 'off_7d', label: 'Off within 7 days', numeric: true, sort: (r) => (hasRate(r.off_7d) ? r.off_7d.value : null), define: 'off_7d', render: (r) => rateCell(r.off_7d) },
      { key: 'off_30d', label: 'Off within 30 days', numeric: true, sort: (r) => (hasRate(r.off_30d) ? r.off_30d.value : null), define: 'off_30d', render: (r) => rateCell(r.off_30d) },
      {
        key: 'top_reason', label: 'Top reason (not counting temporary)', sort: (r) => (r.top_reason ? r.top_reason.label : null),
        render: (r) => (r.top_reason ? [r.top_reason.label, el('small', { class: 'range', text: `${r.top_reason.share}% of answers` })] : el('span', { class: 'muted', text: 'Not enough answers yet' })),
      },
      { key: 'answered', label: 'Answered the question', numeric: true, sort: (r) => r.answered, define: 'answered', render: (r) => (r.answered === null ? el('span', { class: 'muted', text: 'Not enough data yet' }) : `${r.answered}%`) },
    ];
    const total = b.table.total;
    const footer = {};
    columns.forEach((c) => { footer[c.key] = c.key === 'name' ? total.name : c.render(total); });
    const key = SORT_KEYS.includes(ctx.params.sort) ? ctx.params.sort : 'active';
    const dir = ctx.params.dir === 'asc' ? 'asc' : 'desc';
    return ui.card({
      id: 'act-compare',
      title: 'How do the products compare?',
      sub: "Select a column heading to sort. Select a product's name to show it across this page.",
      body: ui.table({
        columns, rows: b.table.rows, footer, caption: 'Products compared', sort: { key, dir },
        onSort: (s) => ctx.set({ sort: s.key, dir: s.dir }, { silent: true }),
      }),
    });
  }

  function exportFor(b, weeks) {
    const txt = (r) => (hasRate(r) ? rate(r) : (r ? notYet(r) : 'Not enough data yet'));
    const rows = [...b.table.rows, b.table.total].map((r) => ({
      product: r.name,
      active: count(r.active),
      activated: count(r.activated),
      first_seen: count(r.first_seen),
      deactivated: count(r.deactivated),
      net: signed(r.net),
      rate_4w: txt(r.rate_4w),
      rate_4w_range: rangeText(r.rate_4w) || '',
      off_7d: txt(r.off_7d),
      off_30d: txt(r.off_30d),
      top_reason: r.top_reason ? `${r.top_reason.label} (${r.top_reason.share}% of answers)` : 'Not enough answers yet',
      answered: r.answered === null ? 'Not enough data yet' : `${r.answered}%`,
    }));
    return {
      filename: `activations-${b.product.code}-${weeks}-weeks.csv`,
      columns: [
        { key: 'product', label: 'Product' }, { key: 'active', label: 'Active at start' }, { key: 'activated', label: 'Activated' },
        { key: 'first_seen', label: 'First seen' }, { key: 'deactivated', label: 'Deactivated' }, { key: 'net', label: 'Net change' },
        { key: 'rate_4w', label: '4-week deactivation rate' }, { key: 'rate_4w_range', label: '4-week deactivation rate, 95% range' },
        { key: 'off_7d', label: 'Off within 7 days' }, { key: 'off_30d', label: 'Off within 30 days' },
        { key: 'top_reason', label: 'Top reason (not counting temporary)' }, { key: 'answered', label: 'Answered the question' },
      ],
      rows,
    };
  }

  function reasonsCard(b, ctx, band, reasonsView, onBand) {
    const r = b.reasons.bands[band];
    const t = b.reasons.table;
    const sub = `${r.enough ? `Share of about ${count(r.counted)} answers that gave a reason other than "temporary." ` : ''}${r.temporary_share !== null ? `"Temporary" was ${r.temporary_share}% of answers and is left out.` : ''}`.trim();

    const bars = r.enough
      ? ui.barList(r.rows, { other: r.other, unit: 'answers' })
      : ui.notEnough('Each reason needs 10 answers to show, and at least one has to.');

    const cols = t.columns;
    const rows = [
      { label: 'Temporary (left out of the shares)', temp: cols.map((c) => (c.temporary_share === null ? HIDDEN : `${c.temporary_share}% of answers`)) },
      ...t.rows,
    ];
    const table = ui.table({
      caption: 'Reasons by time since activation',
      columns: [
        { key: 'label', label: 'Reason' },
        ...cols.map((c, i) => ({
          key: `c${i}`, label: `${c.label} (${count(c.answers)} answers)`, numeric: true,
          render: (row) => (row.temp ? row.temp[i] : (row.cells[i] === null ? el('span', { class: 'muted', text: row.key === '_other' ? 'none' : 'in Other' }) : `${row.cells[i]}%`)),
        })),
      ],
      rows,
    });

    return ui.card({
      title: 'Why do people deactivate?',
      sub,
      actions: ui.segmented({ label: 'When they deactivated', value: band, options: BANDS.map(([value, label]) => ({ value, label })), onChange: onBand }),
      body: el('div', { class: 'stack' },
        ui.withTable(bars, table, {
          value: reasonsView === 'table' ? 'table' : 'chart', label: 'Show reasons as',
          onChange: (v) => ctx.set({ reasons: v === 'table' ? 'table' : '' }, { silent: true }),
        }),
        el('p', { class: 'muted act-note', text: 'People answer when they click Deactivate, so reasons include some switch-offs that were undone within 48 hours and never counted as deactivations.' }),
        el('p', { class: 'muted act-note', text: b.product.code === 'all' ? 'Each product column has its own small groups folded into "Other reasons."' : 'Each column has its own small groups folded into "Other reasons."' }),
        el('p', {}, el('a', { href: 'survey.html', target: '_blank', rel: 'noopener', 'aria-label': 'See the question, opens in a new tab', text: 'See the question' }))),
    });
  }

  function commentsCard(b, band, reason, onReason) {
    const list = b.comments[`${reason}|${band}`];
    const bandNote = band === 'any' ? '' : band === 'first_week' ? ' Only answers from the first week after activating.' : ' Only answers from after the first week.';
    let body;
    if (!list || !list.enough) {
      body = ui.notEnough('Comments only show once this filter has 10 answers.');
    } else {
      const items = list.items.filter((c) => !hidden.has(c.id)).slice(0, SHOWN);
      body = !items.length
        ? ui.empty('No comments for this reason yet.')
        : el('ul', { class: 'act-comments' }, items.map((c, i) => el('li', {},
          el('blockquote', { text: c.text }),
          el('div', { class: 'act-comment-meta' },
            el('span', { text: [`${c.product} ${c.version}`, c.reason, c.first_week ? 'First week' : null, weekOf(c.week_start)].filter(Boolean).join(' · ') }),
            el('button', {
              type: 'button', class: 'btn-link act-remove', 'data-id': String(c.id), text: 'Remove',
              title: 'Remove a comment that still has personal details in it', 'aria-label': `Remove this comment: ${c.text.slice(0, 40)}`,
              onclick: () => removeComment(c.id, b.product.code, i),
            })))));
    }
    return ui.card({
      // The id lets focus move to the next Remove button after a removal, and back after Undo.
      id: 'act-comments',
      title: 'What did people write?',
      sub: `Newest first, with the product, release, reason and week only.${bandNote}`,
      actions: ui.select({ label: 'Reason', value: reason, fk: 'act-reason', options: [{ value: '', label: 'All reasons' }, ...REASONS.map(([value, label]) => ({ value, label }))], onChange: onReason }),
      body: el('div', { class: 'stack' }, body, el('p', { class: 'muted act-note', text: 'Cleaned of emails, links, phone numbers and license keys when they arrive, and deleted after 12 months. If one still has personal details, remove it. You have 10 seconds to undo.' })),
    });
  }

  function followUp(f, key) {
    const named = key === 'conflict' ? 'It clashes with my theme or another plugin' : "I'm switching to another tool";
    return ui.card({
      title: f.title,
      sub: f.named_share === null ? 'Not enough answers yet.' : `${f.named_share}% of the about ${count(f.answers)} people who picked "${named}" named one.`,
      body: f.rows.length ? ui.barList(f.rows, { other: f.other, unit: 'answers' }) : ui.notEnough('Each name needs 10 answers to show.'),
    });
  }

  // ------------------------------------------------------------------ page

  P.page('activations', {
    title: 'Activations',
    group: 'Product insights',
    async render(ctx) {
      let p = ctx.product({ allowAll: true });
      const asked = Number(ctx.params.weeks || P.store.get('act.weeks', '12'));
      const weeks = PERIODS.includes(asked) ? asked : 12;
      let band = BANDS.some(([k]) => k === ctx.params.band) ? ctx.params.band : 'any';
      let reasonsView = ctx.params.reasons === 'table' ? 'table' : 'bars';
      let reason = REASONS.some(([k]) => k === ctx.params.reason) ? ctx.params.reason : '';
      if (ctx.params.weeks !== String(weeks)) ctx.set({ weeks: String(weeks) }, { silent: true });
      const chartView = ctx.params.view === 'table' ? 'table' : 'chart';

      const fetchBundle = async () => {
        try {
          return await getBundle(p.code, weeks);
        } catch (e) {
          // A product remembered from an older session may not exist any more.
          if (p.code === 'all') throw e;
          p = { code: 'all', name: 'All products', fallback: false };
          P.scope.set('all');
          ctx.set({ product: 'all' }, { silent: true });
          return getBundle('all', weeks);
        }
      };

      let b = ctx.reason === 'nav' ? await fetchBundle() : await ui.loading(ctx.el, fetchBundle());
      if (!ctx.alive()) return;

      const slots = { reasons: el('div', {}), comments: el('div', {}) };

      const repaintReasons = () => ui.mount(slots.reasons, () => reasonsCard(b, ctx, band, reasonsView, (v) => {
        band = v;
        ctx.set({ band: v === 'any' ? '' : v }, { silent: true });
        repaintReasons();
        repaintComments();
      }));
      const repaintComments = () => ui.mount(slots.comments, () => commentsCard(b, band, reason, (v) => {
        reason = v;
        ctx.set({ reason: v }, { silent: true });
        repaintComments();
      }));

      const draw = () => {
        const sub = `${b.product.name}, the ${P.periodShort(b.weeks)} of complete weeks.`;
        const bar = ui.filterBar({
          product: { value: p.code, allowAll: true, onChange: (code) => ctx.set({ product: code }) },
          extra: [ui.period({
            fk: 'act-period',
            period: { weeks, from: b.period.from, to: b.period.to, options: b.period_options || (b.periods && b.periods.length ? b.periods : PERIODS).map((w) => ({ weeks: w, label: P.periodLabel(w) })) },
            onChange: (v) => { P.store.set('act.weeks', v); ctx.set({ weeks: v }); },
          })],
          actions: { copyLink: true, exportTable: () => exportFor(b, weeks) },
        });
        const chartCard = ui.card({
          title: 'How many sites activate and deactivate each week?',
          sub: b.markers.length
            ? 'Activations above the line, deactivations below. Dashed lines are releases.'
            : `Activations above the line, deactivations below.${b.product.code === 'all' ? ' Pick one product to see its releases.' : ''}`,
          body: ui.withTable(ui.activationsChart(b), ui.activationsTable(b), {
            value: chartView, label: 'Show week by week as',
            onChange: (v) => ctx.set({ view: v === 'table' ? 'table' : '' }, { silent: true }),
          }),
        });
        ui.mount(ctx.el, () => [
          ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Activations' }], title: 'Activations', purpose: sub }),
          bar,
          coverageLine(b),
          tilesFor(b),
          chartCard,
          compareCard(b, ctx, p.code, (code) => { P.scope.set(code); ctx.set({ product: code }); }),
          el('div', { class: 'card-grid' }, slots.reasons, slots.comments),
          el('div', { class: 'card-grid' }, followUp(b.follow_ups.conflict, 'conflict'), followUp(b.follow_ups.switching, 'switching')),
          el('footer', { class: 'footnote', text: 'Totals only, never a single site. Counts are rounded to the nearest 5, groups under 10 are folded into "Other" with the next smallest, and rates are worked out from rounded counts, with a decimal place only for groups of 1,000 sites or more. Answers carry no site address, account or time of day.' }),
        ]);
        repaintReasons();
        repaintComments();
        bar.refreshExport();
      };

      draw();

      const view = {
        ctx,
        repaintComments,
        // After a removal reaches the server, draw the page again from fresh numbers.
        async reload() {
          const fresh = await getBundle(p.code, weeks);
          if (!ctx.alive()) return;
          b = fresh;
          draw();
        },
      };
      active = view;
      ctx.onCleanup(() => {
        if (active === view) active = null;
        // Going to another page counts as leaving; a filter change on this page does not.
        if (!/^#\/activations(\?|$)/.test(location.hash)) flushAll();
      });
    },
  });
})();
