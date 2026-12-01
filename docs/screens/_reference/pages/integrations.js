/* Integrations and integration detail pages. Data: PSP.view('integrations', { period, product, segment }).
   The period sets "used in the period" and the share of volume. Connected, used now and relied on
   alone are now; failing sites are last week; the retirement check is always 12 months. */
(() => {
  'use strict';
  const { el, ui, fmt, periodShort } = window.PSP;
  const HIDDEN = fmt.HIDDEN;
  const DEFAULT_SORT = { key: 'used', dir: 'desc' };

  function qs(obj) {
    const p = new URLSearchParams();
    Object.keys(obj).forEach((k) => { if (obj[k] !== '' && obj[k] !== null && obj[k] !== undefined) p.set(k, obj[k]); });
    const s = p.toString();
    return s ? `?${s}` : '';
  }

  /** Share and count as a cell. 0 is "None", null is "fewer than 10". */
  function shareCell(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined || count === null || count === undefined) return HIDDEN;
    return el('span', {}, `${share}%`, el('span', { class: 'cell-sub', text: `about ${fmt.count(count)} sites` }));
  }
  function shareText(share, count) {
    if (count === 0) return 'None';
    if (share === null || share === undefined) return HIDDEN;
    return `${share}%`;
  }
  function countText(count) {
    if (count === 0) return 'None';
    if (count === null || count === undefined) return HIDDEN;
    return count;
  }
  /** Sort value for a count: none is lowest, "fewer than 10" sits between none and the smallest shown count. */
  const countSort = (count) => (count === 0 ? 0 : count === null || count === undefined ? 5 : count);

  /** relied_alone is "none", "fewer than 10" or a rounded number. */
  function reliedText(v) {
    if (typeof v === 'number') return `About ${fmt.count(v)} sites`;
    if (v === 'none') return 'None';
    return v || HIDDEN;
  }
  function reliedExport(v) {
    if (typeof v === 'number') return v;
    return v === 'none' ? 'None' : (v || HIDDEN);
  }
  const reliedSort = (r) => (r.relied_alone_sites === 0 ? 0 : r.relied_alone_sites === null || r.relied_alone_sites === undefined ? 5 : r.relied_alone_sites);

  /** Share of volume: None, fewer than 10 sending sites, Hidden (protects a small group), or the share. */
  function volumeText(r) {
    if (r.volume_state === 'none') return 'None';
    if (r.volume_state === 'few') return HIDDEN;
    if (r.volume_state === 'hidden') return 'Hidden';
    return r.volume_share === null || r.volume_share === undefined ? HIDDEN : `${r.volume_share}%`;
  }
  function volumeCell(r) {
    return r.volume_state === 'hidden' ? el('span', {}, 'Hidden', ' ', ui.define('volume_hidden')) : volumeText(r);
  }
  /** Hidden and "fewer than 10" sort below every shown share. */
  const volumeSort = (r) => (r.volume_state === 'shown' ? r.volume_share : r.volume_state === 'none' ? -1 : -2);
  /** Sites where it's failing: "none", "fewer than 10" or a rounded number. */
  function failingText(v) {
    if (typeof v === 'number') return `About ${fmt.count(v)} sites`;
    if (v === 'none') return 'None';
    return v || HIDDEN;
  }
  const failingSort = (r) => (typeof r.failing === 'number' ? r.failing : r.failing === 'none' ? 0 : 5);
  const usualText = (u) => (typeof u === 'number' ? `Usually about ${fmt.count(u)}.` : u === 'none' ? 'Usually none.' : 'Usually fewer than 10.');
  function ofConnectedText(r) {
    if (r.connected === 0) return null;
    return r.used_of_connected === null || r.used_of_connected === undefined ? HIDDEN : `${r.used_of_connected}%`;
  }

  function summaryNode(s, usedLabel) {
    if (!s) return null;
    const parts = [];
    if (s.covers_80 === null || s.covers_80 === undefined) parts.push('Too few sites use a service on a live form to say which cover 80% of live use.');
    else parts.push(`${s.covers_80} ${s.covers_80 === 1 ? 'service covers' : 'services cover'} 80% of live use.`);
    if (s.volume_leader) parts.push(`${s.volume_leader.name} has the largest share of volume we can show (${s.volume_leader.share}%).`);
    if (s.candidates === 0) parts.push('None are candidates to retire.');
    else parts.push(`${s.candidates} ${s.candidates === 1 ? 'is a candidate' : 'are candidates'} to retire.`);
    const names = [];
    if (s.covers_80_names && s.covers_80_names.length) names.push(`Cover 80%: ${s.covers_80_names.join(', ')}.`);
    if (s.candidate_names && s.candidate_names.length) names.push(`Candidates: ${s.candidate_names.join(', ')}.`);
    return el('div', { class: 'int-summary' },
      el('p', { class: 'int-summary-line' }, el('strong', { text: parts.join(' ') }), ' ', ui.define('retirement_check')),
      names.length ? el('p', { class: 'muted int-summary-names', text: names.join(' ') }) : null);
  }

  // ---- Integrations list

  window.PSP.page('insights/integrations', {
    title: 'Integrations',
    group: 'Product insights',
    async render(ctx) {
      const info = ctx.product({ allowAll: false });
      const product = info.code;
      const segment = ctx.params.segment || '';
      let sort = ctx.params.sort ? { key: ctx.params.sort, dir: ctx.params.dir === 'asc' ? 'asc' : 'desc' } : { ...DEFAULT_SORT };
      const bundle = await window.PSP.view('integrations', { period: ctx.params.period || '', product, segment });
      if (!ctx.alive()) return;

      const vol = bundle.volume || {};
      const rows = bundle.rows || [];
      const usedLabel = bundle.used_label || 'Used on a live form';
      const period = bundle.period;
      const when = periodShort(period.weeks);
      const base = () => ({ period: ctx.params.period || '', product, segment, sort: sort.key, dir: sort.dir });
      const rowHref = (r) => `#/insights/integrations/${encodeURIComponent(r.key)}${qs(base())}`;

      const columns = [
        { key: 'name', label: 'Service', sort: true },
        { key: 'connected', label: 'Connected now', numeric: true, sort: (r) => countSort(r.connected), define: 'connected', render: (r) => shareCell(r.connected_share, r.connected) },
        { key: 'used', label: `${usedLabel} now`, numeric: true, sort: (r) => countSort(r.used), define: 'used_live_form', render: (r) => shareCell(r.used_share, r.used) },
        { key: 'used_period', label: `${usedLabel}, ${when}`, numeric: true, sort: (r) => countSort(r.used_period), define: 'used_period', render: (r) => shareCell(r.used_period_share, r.used_period) },
        vol.shown ? { key: 'volume', label: `Share of volume, ${when}`, numeric: true, sort: volumeSort, define: 'share_of_volume', render: volumeCell } : null,
        vol.shown ? { key: 'failing', label: "Sites where it's failing, last week", numeric: true, sort: failingSort, define: 'failing_sites', render: (r) => failingText(r.failing) } : null,
        { key: 'alone', label: 'Relied on alone now', numeric: true, sort: reliedSort, define: 'relied_alone', render: (r) => reliedText(r.relied_alone) },
        { key: 'check', label: 'Retirement check, 12 months', sort: (r) => (r.retirement && r.retirement.candidate ? 1 : 0), define: 'retirement_check', render: (r) => (r.retirement && r.retirement.candidate ? ui.badge('Candidate to retire') : el('span', { class: 'muted', text: 'Not a candidate' })) },
      ].filter(Boolean);

      const cardBody = el('div', {});
      const drawTable = (focusKey) => {
        const tableNode = ui.table({
          columns, rows, sort, caption: bundle.label || 'Integrations', rowHref,
          empty: 'No services in this catalog.',
          onSort: (s) => {
            sort = s;
            ctx.set({ sort: s.key, dir: s.dir }, { replace: true, silent: true });
            drawTable(s.key);
          },
        });
        tableNode.classList.add('int-table');
        cardBody.replaceChildren(tableNode);
        if (focusKey) {
          const btn = cardBody.querySelector(`[data-fk="sort-${focusKey}"]`);
          if (btn) btn.focus({ preventScroll: true });
        }
      };
      drawTable();

      const exportTable = () => ({
        filename: `integrations-${product}-${period.weeks}-weeks.csv`,
        columns: [
          { key: 'name', label: 'Service' },
          { key: 'connected_share', label: 'Connected now (share of sites)' }, { key: 'connected', label: 'Connected now (sites)' },
          { key: 'used_share', label: `${usedLabel} now (share of sites)` }, { key: 'used', label: `${usedLabel} now (sites)` },
          { key: 'used_period_share', label: `${usedLabel}, ${when} (share of sites)` }, { key: 'used_period', label: `${usedLabel}, ${when} (sites)` },
          ...(vol.shown ? [{ key: 'volume', label: `Share of volume, ${when}` }, { key: 'failing', label: `Sites where it's failing (week of ${vol.last_week})` }] : []),
          { key: 'ofconn', label: 'Used of those connected' },
          { key: 'alone', label: 'Relied on alone' },
          { key: 'check', label: 'Retirement check' },
        ],
        rows: rows.map((r) => ({
          name: r.name,
          connected_share: shareText(r.connected_share, r.connected), connected: countText(r.connected),
          used_share: shareText(r.used_share, r.used), used: countText(r.used),
          used_period_share: shareText(r.used_period_share, r.used_period), used_period: countText(r.used_period),
          volume: volumeText(r), failing: failingText(r.failing), ofconn: ofConnectedText(r) || 'n/a', alone: reliedExport(r.relied_alone),
          check: r.retirement && r.retirement.candidate ? 'Candidate to retire' : 'Not a candidate',
        })),
      });

      const bar = ui.filterBar({
        product: { value: product, allowAll: false, fallback: info.fallback, onChange: (code) => ctx.set({ product: code, segment: '' }) },
        segment: { value: segment, label: 'Segment', allLabel: 'All active sites', options: bundle.segments || [], onChange: (key) => ctx.set({ segment: key }) },
        extra: [ui.period({ period, onChange: (v) => ctx.set({ period: v }) })],
        actions: { copyLink: true, exportTable },
      });

      const noneNote = bundle.none_share === 0 ? 'Every site has a service connected.'
        : bundle.none_share === null || bundle.none_share === undefined ? `${HIDDEN} of sites have no service connected.`
          : `${bundle.none_share}% of sites have no service connected.`;

      ui.mount(ctx.el, () => [
        ui.pageHeader({
          crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Integrations' }],
          title: 'Integrations',
          purpose: `${bundle.label || 'Services'} that ${info.name} sites connect, and how much each one is used.`,
        }),
        bar,
        ui.coverage(bundle.coverage, { note: segment && bundle.segment_note ? bundle.segment_note : '' }),
        summaryNode(bundle.summary, usedLabel),
        ui.card({
          title: `Which ${(bundle.label || 'services').toLowerCase()} do sites use?`,
          sub: `${noneNote} Sorted by ${usedLabel.toLowerCase()}, highest first, until you pick another column. Select a row to open it.`
            + ` Each column names its time: "now," the ${when}, last week (the week of ${vol.last_week || 'the last complete week'}), or the retirement check's 12 months.`,
          body: vol.note || (vol.shown && vol.counted_note)
            ? el('div', { class: 'stack' }, el('p', { class: 'muted int-volume-note', text: [vol.note, vol.shown ? vol.counted_note : null].filter(Boolean).join(' ') }), cardBody)
            : cardBody,
        }),
      ]);
      bar.refreshExport();
    },
  });

  // ---- Integration detail

  function criterionNode(c) {
    const soon = c.state === 'too_soon';
    const state = soon ? 'soon' : c.met === true ? 'met' : c.met === false ? 'not-met' : 'na';
    const icon = soon ? '…' : c.met === true ? '✓' : c.met === false ? '×' : '–';
    const label = soon ? 'Too soon to know' : c.met === true ? 'Met' : c.met === false ? 'Not met' : "Doesn't apply";
    return el('li', { class: `int-crit is-${state}` },
      el('span', { class: 'int-crit-state' }, el('span', { class: 'int-crit-icon', 'aria-hidden': 'true', text: icon }), el('strong', { text: label })),
      el('span', { class: 'int-crit-text', text: c.label }));
  }

  window.PSP.page('insights/integrations/:key', {
    title: 'Integration',
    group: 'Product insights',
    async render(ctx) {
      const info = ctx.product({ allowAll: false });
      const product = info.code;
      const key = ctx.params.key;
      // Detail pages cover all active sites, so the segment is not part of the request. The period is.
      const periodParam = ctx.params.period || '';
      const bundle = await window.PSP.view('integrations', { period: periodParam, product });
      if (!ctx.alive()) return;
      const period = bundle.period;
      const when = periodShort(period.weeks);

      const back = `#/insights/integrations${qs({ period: periodParam, product, segment: ctx.params.segment, sort: ctx.params.sort, dir: ctx.params.dir })}`;
      const backLink = el('a', { class: 'btn-link feat-back', href: back, text: '← Back to Integrations' });
      const d = bundle.details && bundle.details[key];
      const bar = ui.filterBar({
        product: { value: product, allowAll: false, onChange: (code) => window.PSP.go(`#/insights/integrations${qs({ period: periodParam, product: code })}`) },
        segment: { value: '', label: 'Segment', allLabel: 'All active sites', options: bundle.segments || [], disabled: true, reason: bundle.segment_note || 'Integration pages always cover all active sites.' },
        extra: [ui.period({ period, onChange: (v) => ctx.set({ period: v }) })],
        actions: { copyLink: true },
      });

      if (!d) {
        ctx.title('Integration not found');
        ui.mount(ctx.el, () => [
          ui.pageHeader({ crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Integrations', href: back }, { label: 'Not found' }], title: 'Integration not found', purpose: `${info.name} has no service with that name.` }),
          backLink, bar, ui.coverage(bundle.coverage),
        ]);
        return;
      }

      const r = d.row;
      const vol = bundle.volume || {};
      const w = d.working;
      const usedLabel = bundle.used_label || 'Used on a live form';
      ctx.title(`${d.name} (${info.name})`);

      const sub = (share, count) => (count === 0 || count === null || count === undefined ? undefined : `About ${fmt.count(count)} sites`);
      const val = (share, count) => (count === 0 ? 'None' : share === null || share === undefined ? null : `${share}%`);
      const tiles = ui.tiles([
        { label: 'Connected now', value: val(r.connected_share, r.connected), note: sub(r.connected_share, r.connected) || 'Share of active sites', define: 'connected' },
        { label: `${usedLabel} now`, value: val(r.used_share, r.used), note: sub(r.used_share, r.used) || 'Share of active sites', define: 'used_live_form' },
        { label: `${usedLabel}, ${when}`, value: val(r.used_period_share, r.used_period), note: sub(r.used_period_share, r.used_period) || 'Share of active sites', define: 'used_period' },
        vol.counted ? { label: `Share of volume, ${when}`, value: volumeText(r) === HIDDEN ? null : volumeText(r), note: d.concentration !== null && d.concentration !== undefined ? `Its 10 largest sites send about ${d.concentration}% of it` : r.volume_state === 'hidden' ? 'Hidden to protect a small group' : (vol.counted_note || 'Share of what the product sent'), define: r.volume_state === 'hidden' ? 'volume_hidden' : 'share_of_volume' } : null,
        { label: 'Used of those connected', value: r.connected === 0 ? 'n/a' : r.used_of_connected === null || r.used_of_connected === undefined ? null : `${r.used_of_connected}%`, note: 'Of the sites that connect it', define: 'used_of_connected' },
        { label: 'Relied on alone now', value: typeof r.relied_alone === 'number' ? `About ${fmt.count(r.relied_alone)}` : r.relied_alone === 'none' ? 'None' : null, note: 'Sites with no other service in live use', define: 'relied_alone' },
      ].filter(Boolean));

      tiles.classList.add('int-tiles');

      // Each product whose catalog has it
      const byProduct = d.by_product || [];
      const byBody = ui.table({
        columns: [
          { key: 'name', label: 'Product', render: (p) => (p.code === product ? el('span', {}, p.name, ' ', ui.badge('This page')) : el('a', { href: `#/insights/integrations/${encodeURIComponent(d.key)}${qs({ period: periodParam, product: p.code })}`, text: p.name })) },
          { key: 'connected', label: 'Connected', numeric: true, render: (p) => shareCell(p.connected_share, p.connected) },
          { key: 'used', label: 'In live use', numeric: true, define: 'used_live_form', render: (p) => shareCell(p.used_share, p.used) },
          { key: 'used12', label: 'Used in the last 12 months', numeric: true, define: 'used_12m', render: (p) => shareCell(p.used_12m_share, p.used_12m) },
        ],
        rows: byProduct, caption: 'By product', empty: 'No product has this service in its catalog.',
      });

      // Used alongside
      const alongside = d.alongside || [];
      const alongBody = alongside.length
        ? ui.barList(alongside, { unit: 'sites', label: (a) => a.name, href: (a) => `#/insights/integrations/${encodeURIComponent(a.key)}${qs({ period: periodParam, product })}` })
        : el('p', { class: 'muted', text: 'No other service qualifies. A pair needs 10 sites with both and 10 with only this one.' });

      // Newer vs older
      const nvo = d.newer_vs_older;
      let nvoBody;
      if (!nvo) nvoBody = ui.notEnough('Each group needs 100 sites, and we show both groups or neither.');
      else {
        nvoBody = el('div', { class: 'stack' },
          ui.table({
            columns: [
              { key: 'label', label: 'Sites' },
              { key: 'sites', label: 'Sites in group', numeric: true, render: (g) => `About ${fmt.count(g.sites)}` },
              { key: 'connected_share', label: 'Connected', numeric: true, render: (g) => (g.connected_share === null ? HIDDEN : `${g.connected_share}%`) },
              { key: 'used_share', label: usedLabel, numeric: true, render: (g) => (g.used_share === null ? HIDDEN : `${g.used_share}%`) },
            ],
            rows: [nvo.newer, nvo.older], caption: 'Newer and older sites',
          }),
          el('p', { class: 'muted feat-caveat', text: nvo.caveat }));
      }

      // Is it working?
      let workCard = null;
      if (w) {
        const lead = typeof w.failing === 'number' ? `Last week, it was failing on about ${fmt.count(w.failing)} sites.`
          : w.failing === 'none' ? "Last week, it wasn't failing on any site." : 'Last week, it was failing on fewer than 10 sites.';
        const cellText = (v) => (v === null || v === undefined ? 'Nothing sent' : typeof v === 'number' ? `About ${fmt.count(v)}` : v === 'none' ? 'None' : 'Fewer than 10');
        const strip = el('ol', { class: 'int-strip', 'aria-label': "Sites where it's failing, the last 12 weeks" }, (w.strip || []).map((c) => el('li', { class: `int-strip-cell${typeof c.failing === 'number' ? ' is-alert' : ''}${c.failing === null || c.failing === undefined ? ' is-empty' : ''}` },
          el('span', { class: 'int-strip-week', text: c.label }),
          el('span', { class: 'int-strip-value', text: cellText(c.failing) }))));
        workCard = ui.card({
          title: 'Is it working?',
          sub: "Sites where more than half of what the product sent to it failed. Counted in sites, so one big site with a broken connection counts once.",
          define: 'failing_sites',
          body: el('div', { class: 'int-work' },
            el('p', { class: 'int-work-lead' }, el('strong', { text: lead }), ` ${usualText(w.usual)}`),
            w.kind ? el('p', { class: 'int-work-kind', text: `Most often: ${w.kind}.` }) : null,
            el('h3', { class: 'int-strip-title', text: 'The last 12 weeks, by the week starting' }),
            strip),
        });
      }

      // Retirement check
      const ret = d.retirement;
      const retCard = ret ? ui.card({
        title: 'Is it a candidate to retire?',
        sub: 'A reading of usage, not advice. Usage cannot see everything.',
        define: 'retirement_check',
        body: el('div', { class: 'int-ret' },
          el('div', { class: 'int-verdict' },
            el('strong', { class: 'int-verdict-text', text: ret.candidate ? 'A candidate to retire.' : 'Not a candidate.' }),
            el('span', { class: 'muted int-sample', text: ret.sample })),
          el('ul', { class: 'int-crits', 'aria-label': 'The three criteria' }, (ret.criteria || []).map(criterionNode)),
          el('div', { class: 'int-impact' },
            el('h3', { text: 'Who would be affected' }),
            el('p', { text: ret.impact && ret.impact.text ? ret.impact.text : '' })),
          el('div', { class: 'int-limits' },
            el('h3', { text: 'What usage cannot see' }),
            el('p', { text: ret.limits || '' }),
            el('p', { class: 'int-check-intro', text: 'Check these before deciding:' }),
            el('ul', { class: 'int-checklist' }, (ret.checklist || []).map((t) => el('li', { text: t }))))),
      }) : null;

      ui.mount(ctx.el, () => [
        ui.pageHeader({
          crumbs: [{ label: 'Insights', href: '#/insights' }, { label: 'Integrations', href: back }, { label: d.name }],
          title: d.name,
          purpose: `${bundle.label || 'Service'} in ${info.name}. How many sites connect it, how much is sent through it, and whether it's working.`,
        }),
        backLink,
        bar,
        ui.coverage(bundle.coverage),
        tiles,
        workCard,
        retCard,
        ui.card({ title: 'Which products use it?', sub: 'Each product whose catalog has this service. Always now and the last 12 months, whatever the period.', body: byBody }),
        ui.card({ title: 'What is it used alongside?', sub: 'Share of the sites that connect this now that also connect the other.', define: 'used_alongside', body: alongBody }),
        ui.card({ title: 'How do newer and older sites compare?', sub: 'Context only. It never decides anything. Connected and used now.', define: 'newer_vs_older', body: nvoBody }),
      ]);
    },
  });
})();
