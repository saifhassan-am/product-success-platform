/* Activations and deactivations. A port of console/pages/activations.js.
   activations.html holds the whole default screen (All products, Last 12 weeks) as markup; the parts that come from
   data sit in [data-region] elements and are baked by bin/bake-screens.mjs. This file loads the same published
   bundles the console reads, renders each region, and ports what only this page does: sorting the comparison table
   and choosing a product from it, the chart and reasons views, and removing a comment with a 10-second Undo. */
(() => {
  'use strict';
  const S = window.Screens;
  const { esc, h, fmt } = S;

  const HIDDEN = fmt.HIDDEN;
  const SHOWN = 5;
  const UNDO_MS = 10000;
  const PERIODS = [4, 12, 26, 52];
  const BANDS = ['any', 'first_week', 'later'];
  // The eleven reasons in the order the question lists them (the middle nine are shuffled for each person there).
  const REASONS = [
    ['temporary', 'Temporary, troubleshooting or testing'], ['not_working', "Couldn't get it working"], ['hard_to_use', 'Too hard to use'],
    ['broke_after_update', 'Stopped working after an update'], ['conflict', 'Clashes with a theme or plugin'], ['slow', 'Slowed the site down'],
    ['missing', 'Missing something they need'], ['switching', 'Switching to another tool'], ['price', 'Too expensive, or license ended'],
    ['not_needed', "Don't need it anymore"], ['other', 'Something else'],
  ];
  // The comparison table's columns, in order. Sorting by "Off within 30 days" is not remembered in the link (as in the console).
  const COLUMN_KEYS = ['name', 'active', 'activated', 'deactivated', 'net', 'rate_4w', 'off_7d', 'off_30d', 'top_reason', 'answered'];
  const SORT_KEYS = ['name', 'active', 'activated', 'deactivated', 'net', 'rate_4w', 'off_7d', 'top_reason', 'answered'];

  const count = (n) => fmt.count(n);
  const signed = (n) => fmt.signed(n);
  const orNull = (n, f) => (n === null || n === undefined ? null : f(n));
  const fixed = (x, d) => Number(x).toFixed(d);
  const hasRate = (r) => !!r && r.value !== null && r.value !== undefined;
  const rate = (r) => (hasRate(r) ? `${fixed(r.value, r.decimals)}%` : null);
  const rangeText = (r) => (hasRate(r) ? `${fixed(r.low, r.decimals)} to ${fixed(r.high, r.decimals)}%` : null);
  const notYet = (r) => (r && r.why === 'too_recent' ? 'Too soon to know' : 'Not enough data yet');
  const weekOf = (iso) => `Week of ${S.dayLabel(iso)}`;

  const weeksOf = (p) => (PERIODS.includes(Number(p.weeks)) ? Number(p.weeks) : 12);
  const bandOf = (p) => (BANDS.includes(p.band) && p.band !== 'any' ? p.band : 'any');
  const reasonOf = (p) => (REASONS.some(([k]) => k === p.reason) ? p.reason : '');

  // ------------------------------------------------------------------ data

  const cache = new Map();
  function getBundle(product, weeks, fresh) {
    const key = `${product}|${weeks}`;
    if (fresh) cache.delete(key);
    if (!cache.has(key)) {
      const q = new URLSearchParams({ product, weeks: String(weeks) }).toString();
      cache.set(key, S.api(`/api/v1/console/activations?${q}`).catch((e) => { cache.delete(key); throw e; }));
    }
    return cache.get(key);
  }

  // ------------------------------------------------------------------ removed comments

  // The console is one page, so a removal lasts while you move between its pages. Here each screen is its own
  // document, so removals that have been sent are kept for the visit in sessionStorage and left out of every bundle.
  const REMOVED_KEY = 'psp.act.removed';
  const readRemoved = () => { try { return JSON.parse(sessionStorage.getItem(REMOVED_KEY) || '[]'); } catch { return []; } };
  const writeRemoved = (list) => { try { sessionStorage.setItem(REMOVED_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ } };
  function rememberRemoved(item) {
    const list = readRemoved();
    if (!list.some((x) => x.id === item.id)) writeRemoved([...list, item]);
  }
  function withoutRemoved(b) {
    const gone = readRemoved();
    if (!gone.length) return b;
    const out = (c) => gone.some((x) => x.id === c.id || (x.product === c.product && x.text === c.text));
    const comments = {};
    for (const [key, list] of Object.entries(b.comments)) comments[key] = { ...list, items: list.items.filter((c) => !out(c)) };
    return { ...b, comments };
  }

  // A removal is hidden at once and sent to the server only after UNDO_MS, so Undo costs nothing.
  const hidden = new Set(); // comment ids hidden while Undo is still possible
  const pending = new Map(); // id -> { timer, product, node, comment }
  let ctrl = null;
  let afterFocus = null; // what to focus once the next render has settled

  const repaint = () => S.setParams({}, { replace: true });

  async function commit(id, { keepalive = false } = {}) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(id);
    if (item.node) item.node.remove(); // too late to undo now
    rememberRemoved(item.comment);
    try {
      await S.api(`/api/v1/console/activations/comments/${id}/remove?product=${encodeURIComponent(item.product)}`, { method: 'POST', body: '{}', keepalive });
      cache.clear();
      hidden.delete(id);
      if (!keepalive) repaint();
    } catch (e) {
      hidden.delete(id);
      S.toast(e.message, 'error');
      if (!keepalive) repaint();
    }
  }

  function removeComment(id, product, index, comment) {
    if (pending.has(id)) return;
    hidden.add(id);
    const node = S.toast('Comment removed', '', { duration: UNDO_MS, action: { label: 'Undo', onClick: () => undo(id) } });
    pending.set(id, { timer: setTimeout(() => commit(id), UNDO_MS), product, node, comment: { id, product: comment.product, text: comment.text } });
    afterFocus = () => {
      const buttons = S.$$('#act-comments .act-remove');
      const next = buttons[Math.min(index, buttons.length - 1)] || S.$('[data-fk="act-reason"]');
      if (next) next.focus({ preventScroll: true });
    };
    repaint();
  }

  function undo(id) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    pending.delete(id);
    hidden.delete(id);
    afterFocus = () => {
      const back = S.$$('#act-comments .act-remove').find((b) => b.dataset.id === String(id));
      if (back) back.focus({ preventScroll: true });
    };
    repaint();
  }

  // Leaving the tab or the page before the 10 seconds end: send the removals now.
  const flushAll = (opts) => { [...pending.keys()].forEach((id) => commit(id, opts)); };
  window.addEventListener('pagehide', () => flushAll({ keepalive: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll({ keepalive: true }); });

  // ------------------------------------------------------------------ pieces

  const coverageLine = (b) => {
    const c = b.coverage;
    return h('div', { class: 'coverage' },
      h('div', { class: 'coverage-line' },
        h('span', {},
          h('strong', {}, esc(`Counts come from about ${count(c.active_at_start)} opted-in production sites`)),
          esc(` that had ${b.product.code === 'all' ? 'a product' : b.product.name} on when the period began. Local and staging sites are left out. `),
          esc(`Reasons come from about ${count(c.answers)} answers to the deactivation question, from any site that chose to answer${c.answers_opted_in_share === null ? '' : `; ${c.answers_opted_in_share}% of them from opted-in sites`}. `),
          S.define('sample'))),
      h('p', {},
        'Weeks run Monday to Sunday and are written each Wednesday, once a switch-off has stayed off for 48 hours. ',
        h('strong', {}, 'Demo: '),
        esc("these totals are invented at the scale we'd expect from opted-in sites in production, so they're bigger than the few hundred sites on the other pages.")));
  };

  function tilesHtml(b) {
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
    return items.map((it) => {
      const none = it.value === null || it.value === undefined;
      return h('div', { class: 'tile' },
        h('div', { class: 'tile-label' }, h('span', {}, esc(it.label)), it.define ? S.define(it.define) : ''),
        h('div', { class: `tile-value${none || it.small ? ' is-hidden' : ''}` }, esc(none ? HIDDEN : String(it.value))),
        it.note ? h('div', { class: 'tile-note' }, esc(it.note)) : '');
    }).join('');
  }

  const small = (text) => h('small', { class: 'range' }, esc(text));
  const muted = (text) => h('span', { class: 'muted' }, esc(text));
  const rateCell = (r) => (hasRate(r) ? esc(rate(r)) + small(rangeText(r)) : muted(r ? notYet(r) : 'Not enough data yet'));

  function compareColumns(b, current) {
    const nameCell = (r) => (r === b.table.total
      ? esc(r.name)
      : h('button', {
        type: 'button', class: 'btn-link act-pick', 'aria-pressed': String(r.code === current), 'data-fk': `pick-${r.code}`, 'data-pick': r.code === current ? 'all' : r.code,
        title: r.code === current ? 'Show all products' : `Show ${r.name} on this page`,
      }, esc(r.name), r.code === current ? h('span', { class: 'act-showing' }, ' (showing)') : ''));
    return [
      { key: 'name', label: 'Product', sort: true, render: nameCell },
      { key: 'active', label: 'Active at start', numeric: true, sort: (r) => r.active, render: (r) => esc(count(r.active)) },
      { key: 'activated', label: 'Activated', numeric: true, sort: (r) => r.activated, define: 'activated', render: (r) => esc(count(r.activated)) + small(`${count(r.first_seen)} first seen`) },
      { key: 'deactivated', label: 'Deactivated', numeric: true, sort: (r) => r.deactivated, define: 'deactivated', render: (r) => esc(count(r.deactivated)) },
      { key: 'net', label: 'Net change', numeric: true, sort: (r) => r.net, define: 'net_change', render: (r) => esc(signed(r.net)) },
      { key: 'rate_4w', label: '4-week deactivation rate', numeric: true, sort: (r) => (hasRate(r.rate_4w) ? r.rate_4w.value : null), define: 'deactivation_rate_4w', render: (r) => rateCell(r.rate_4w) },
      { key: 'off_7d', label: 'Off within 7 days', numeric: true, sort: (r) => (hasRate(r.off_7d) ? r.off_7d.value : null), define: 'off_7d', render: (r) => rateCell(r.off_7d) },
      { key: 'off_30d', label: 'Off within 30 days', numeric: true, sort: (r) => (hasRate(r.off_30d) ? r.off_30d.value : null), define: 'off_30d', render: (r) => rateCell(r.off_30d) },
      {
        key: 'top_reason', label: 'Top reason (not counting temporary)', sort: (r) => (r.top_reason ? r.top_reason.label : null),
        render: (r) => (r.top_reason ? esc(r.top_reason.label) + small(`${r.top_reason.share}% of answers`) : muted('Not enough answers yet')),
      },
      { key: 'answered', label: 'Answered the question', numeric: true, sort: (r) => r.answered, define: 'answered', render: (r) => (r.answered === null ? muted('Not enough data yet') : esc(`${r.answered}%`)) },
    ];
  }

  function compareBody(b, p) {
    const columns = compareColumns(b, p.product);
    const total = b.table.total;
    const footer = {};
    columns.forEach((c) => { footer[c.key] = c.render(total); });
    const key = SORT_KEYS.includes(p.sort) ? p.sort : 'active';
    const dir = p.dir === 'asc' ? 'asc' : 'desc';
    return S.table({ columns, rows: b.table.rows, footer, caption: 'Products compared', sort: { key, dir } });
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

  function reasonsSub(b, band) {
    const r = b.reasons.bands[band];
    return `${r.enough ? `Share of about ${count(r.counted)} answers that gave a reason other than "temporary." ` : ''}${r.temporary_share !== null ? `"Temporary" was ${r.temporary_share}% of answers and is left out.` : ''}`.trim();
  }

  function reasonsBody(b, p, band) {
    const r = b.reasons.bands[band];
    const t = b.reasons.table;
    const bars = r.enough
      ? S.barList(r.rows, { other: r.other, unit: 'answers' })
      : S.notEnough('Each reason needs 10 answers to show, and at least one has to.');
    const cols = t.columns;
    const rows = [
      { label: 'Temporary (left out of the shares)', temp: cols.map((c) => (c.temporary_share === null ? HIDDEN : `${c.temporary_share}% of answers`)) },
      ...t.rows,
    ];
    const table = S.table({
      caption: 'Reasons by time since activation',
      columns: [
        { key: 'label', label: 'Reason', render: (row) => esc(row.label) },
        ...cols.map((c, i) => ({
          key: `c${i}`, label: `${c.label} (${count(c.answers)} answers)`, numeric: true,
          render: (row) => (row.temp ? esc(row.temp[i]) : (row.cells[i] === null ? muted(row.key === '_other' ? 'none' : 'in Other') : esc(`${row.cells[i]}%`))),
        })),
      ],
      rows,
    });
    return h('div', { class: 'stack' },
      S.withTable(bars, table, { value: p.reasons === 'table' ? 'table' : 'chart', label: 'Show reasons as' }),
      h('p', { class: 'muted act-note' }, 'People answer when they click Deactivate, so reasons include some switch-offs that were undone within 48 hours and never counted as deactivations.'),
      h('p', { class: 'muted act-note' }, esc(b.product.code === 'all' ? 'Each product column has its own small groups folded into "Other reasons."' : 'Each column has its own small groups folded into "Other reasons."')),
      h('p', {}, h('a', { href: 'deactivation-question.html', target: '_blank', rel: 'noopener', 'aria-label': 'See the question, opens in a new tab' }, 'See the question')));
  }

  function commentsSub(band) {
    const bandNote = band === 'any' ? '' : band === 'first_week' ? ' Only answers from the first week after activating.' : ' Only answers from after the first week.';
    return `Newest first, with the product, release, reason and week only.${bandNote}`;
  }

  function commentsBody(b, band, reason) {
    const list = b.comments[`${reason}|${band}`];
    let body;
    if (!list || !list.enough) {
      body = S.notEnough('Comments only show once this filter has 10 answers.');
    } else {
      const items = list.items.filter((c) => !hidden.has(c.id)).slice(0, SHOWN);
      body = !items.length
        ? S.empty('No comments for this reason yet.')
        : h('ul', { class: 'act-comments' }, items.map((c, i) => h('li', {},
          h('blockquote', {}, esc(c.text)),
          h('div', { class: 'act-comment-meta' },
            h('span', {}, esc([`${c.product} ${c.version}`, c.reason, c.first_week ? 'First week' : null, weekOf(c.week_start)].filter(Boolean).join(' · '))),
            h('button', {
              type: 'button', class: 'btn-link act-remove', 'data-id': String(c.id), 'data-index': String(i), 'data-product': b.product.code, 'data-text': c.text, 'data-comment-product': c.product,
              title: 'Remove a comment that still has personal details in it', 'aria-label': `Remove this comment: ${c.text.slice(0, 40)}`,
            }, 'Remove')))));
    }
    return h('div', { class: 'stack' }, body, h('p', { class: 'muted act-note' }, 'Cleaned of emails, links, phone numbers and license keys when they arrive, and deleted after 12 months. If one still has personal details, remove it. You have 10 seconds to undo.'));
  }

  /** The inside of a card, for a region that is the card's own <section>. */
  const cardInner = (html) => html.replace(/^<section class="card">/, '').replace(/<\/section>$/, '');

  function followUp(f, key) {
    const named = key === 'conflict' ? 'It clashes with my theme or another plugin' : "I'm switching to another tool";
    return cardInner(S.card({
      title: f.title,
      sub: f.named_share === null ? 'Not enough answers yet.' : `${f.named_share}% of the about ${count(f.answers)} people who picked "${named}" named one.`,
      body: f.rows.length ? S.barList(f.rows, { other: f.other, unit: 'answers' }) : S.notEnough('Each name needs 10 answers to show.'),
    }));
  }

  // ------------------------------------------------------------------ page

  // The period last chosen is remembered, as in the console, and written into the link.
  if (!S.state.baking) {
    const link = S.params();
    if (!link.weeks) {
      const asked = Number(S.store.get('act.weeks', '12'));
      S.writeLink({ ...link, weeks: String(PERIODS.includes(asked) ? asked : 12) }, { replace: true });
    }
  }

  ctrl = S.page({
    defaults: { product: 'all', weeks: '12', band: '', view: '', reasons: '', reason: '', sort: '', dir: '' },
    product: { allowAll: true },

    load: async (p, opts) => withoutRemoved(await getBundle(p.product, weeksOf(p), opts && opts.fresh)),

    regions(b, p) {
      const weeks = weeksOf(p);
      const band = bandOf(p);
      const reason = reasonOf(p);
      const chartView = p.view === 'table' ? 'table' : 'chart';
      const options = (b.period_options || (b.periods && b.periods.length ? b.periods : PERIODS).map((w) => ({ weeks: w, label: S.periodLabel(w) })));
      return {
        purpose: esc(`${b.product.name}, the ${S.periodShort(b.weeks)} of complete weeks.`),
        period: S.select({
          label: 'Period', value: String(weeks), fk: 'act-period', param: 'weeks', inner: true,
          options: options.map((o) => ({ value: String(o.weeks), label: o.disabled && o.reason ? `${o.label || S.periodLabel(o.weeks)} (${o.reason})` : (o.label || S.periodLabel(o.weeks)), disabled: !!o.disabled })),
          note: b.period && b.period.from && b.period.to ? S.spanLabel(b.period.from, b.period.to) : '',
        }),
        coverage: coverageLine(b),
        tiles: tilesHtml(b),
        'chart-sub': esc(b.markers.length
          ? 'Activations above the line, deactivations below. Dashed lines are releases.'
          : `Activations above the line, deactivations below.${b.product.code === 'all' ? ' Pick one product to see its releases.' : ''}`),
        'chart-body': S.withTable(S.activationsChart(b), S.activationsTable(b), { value: chartView, label: 'Show week by week as' }),
        compare: compareBody(b, p),
        'reasons-sub': esc(reasonsSub(b, band)),
        'reasons-body': reasonsBody(b, p, band),
        'comments-sub': esc(commentsSub(band)),
        'comments-body': commentsBody(b, band, reason),
        'follow-conflict': followUp(b.follow_ups.conflict, 'conflict'),
        'follow-switching': followUp(b.follow_ups.switching, 'switching'),
      };
    },

    exportTable: (b, p) => exportFor(b, weeksOf(p)),

    after(b, p) {
      // A link with a period the page doesn't have is corrected, as in the console.
      if (S.params().weeks !== String(weeksOf(p))) S.writeLink({ ...S.params(), weeks: String(weeksOf(p)) }, { replace: true });
      if (afterFocus) { const f = afterFocus; afterFocus = null; f(); }
    },
  });

  // ------------------------------------------------------------------ behaviour the shared runtime doesn't cover

  /** Update link parameters without drawing again (the page already shows the change). */
  function quietSet(patch) {
    Object.assign(ctrl.params, patch);
    const clean = {};
    for (const [k, v] of Object.entries(ctrl.params)) if (v !== '' && v !== null && v !== undefined) clean[k] = v;
    S.writeLink(clean, { replace: true });
  }

  // Sorting the comparison table is done in the page; the order is kept in the link.
  document.addEventListener('screens:sort', (e) => {
    if (!e.target.closest || !e.target.closest('#act-compare')) return;
    const key = COLUMN_KEYS[e.detail.index];
    quietSet({ sort: key, dir: e.detail.dir });
  });

  // The Chart | Table switches are kept in the link.
  document.addEventListener('click', (e) => {
    const vt = e.target.closest && e.target.closest('.view-toggle [data-vt]');
    if (vt) {
      const name = vt.closest('[data-region]') && vt.closest('[data-region]').getAttribute('data-region') === 'chart-body' ? 'view' : 'reasons';
      quietSet({ [name]: vt.dataset.vt === 'table' ? 'table' : '' });
      return;
    }
    const pick = e.target.closest && e.target.closest('.act-pick');
    if (pick) { S.scope.set(pick.dataset.pick); S.setParams({ product: pick.dataset.pick }); return; }
    const rm = e.target.closest && e.target.closest('.act-remove');
    if (rm) {
      removeComment(Number(rm.dataset.id), rm.dataset.product, Number(rm.dataset.index), { product: rm.dataset.commentProduct, text: rm.dataset.text });
    }
  });

  // The period chosen is remembered for the next visit.
  document.addEventListener('change', (e) => {
    if (e.target.matches && e.target.matches('select[data-param="weeks"]')) S.store.set('act.weeks', e.target.value);
  });
})();
