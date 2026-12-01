/* Customers page (Support). Sites that need a person to reach out, and where each one is stuck.
   Everything from the server is inserted with textContent (the el() helper), never as HTML.
   Same API calls as before: summary, worklist, sites/<id>, sites/<id>/outreach and export.csv. */
(() => {
  'use strict';
  const P = window.PSP;
  const { el, ui } = P;
  const { num, pct, plural, ago, shortDate } = P;

  const HEALTH = { active: 'Active', slipping: 'Slipping', quiet: 'Gone quiet', deactivated: 'Deactivated', uninstalled: 'Uninstalled' };
  const VIEWS = [['today', "Today's focus"], ['stuck', 'All stuck'], ['all', 'All opted-in sites']];
  const VIEW_NOTES = {
    today: 'The accounts most likely to respond today, one row per account. Accounts at the pilot stage are randomly assigned the first time they appear here.',
    stuck: 'Every contactable account past the usual time for its stage, one row per account.',
    all: "Every production site whose account holder opted in to 'Help me succeed'.",
  };
  const ROLE_NOTE = "You're viewing as Product. Names, URLs and emails are hidden, and sites show as IDs, the way Metabase will see them.";

  // State that survives a re-render of the page (a Live tick, a role switch, a new link).
  const S = {
    product: null, view: 'today', filters: { stage: '', health: '', sort: '', q: '' },
    lastStages: new Map(), openSite: null, summary: null, busy: false, wlSeq: 0,
  };
  // The current page's nodes and render context. Null when the page is not on screen.
  let R = null;

  const qs = (extra = {}) => new URLSearchParams({ product: S.product, ...extra }).toString();
  const status = (key) => ui.status(key, HEALTH[key] || key);
  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const pm = () => P.role === 'pm';
  const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const setSelect = (sel, value) => { Array.from(sel.options).forEach((o) => { o.selected = o.value === value; }); };

  function phpWarn(v) {
    if (!v) return false;
    const [maj, min] = String(v).split('.').map(Number);
    return maj < 8 || (maj === 8 && min <= 1);
  }
  const phpNode = (v) => (!v ? '' : phpWarn(v) ? ui.status('warning', `PHP ${v}`) : `PHP ${v}`);

  function stageDots(stage) {
    return el('span', { class: 'cu-dots', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((s) => el('i', { class: s <= stage ? 'on' : '' })));
  }

  function writeUrl() {
    if (!R) return;
    const f = S.filters;
    R.ctx.set({ view: S.view, stage: f.stage, health: f.health, sort: f.sort, q: f.q }, { silent: true });
  }

  function scrollToWorklist() {
    if (R && R.worklist && R.worklist.scrollIntoView) R.worklist.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  // ------------------------------------------------------------------ summary

  function renderSummary(s) {
    S.summary = s;
    const m = s.main_measure;
    R.hero.replaceChildren(
      el('div', { class: `cu-hero-value num${m.rate === null ? ' is-small' : ''}`, text: m.rate === null ? 'Not enough data yet' : pct(m.rate) }),
      el('p', { class: 'cu-hero-sub', text: `Of ${plural(m.n, 'new activation')} since launch, counted once 30 days have passed. This is the number product fixes and outreach should move.` }));

    const c = s.coverage;
    R.tiles.replaceChildren(ui.tiles([
      { label: 'Sites sharing data', value: num(c.sites), note: `${num(c.anonymous)} anonymous, ${num(c.identified)} identified` },
      { label: 'Accounts support can contact', value: num(c.contactable_accounts), note: "Account holder said yes to 'Help me succeed'", define: 'help_me_succeed' },
      { label: 'Staging and local sites', value: num(c.excluded_non_production), note: 'Left out of every number here' },
      { label: 'Withdrew consent', value: num(s.withdrawn), note: 'Their data was deleted' },
    ]));

    R.health.replaceChildren(...Object.keys(HEALTH).map((key) => el('li', {},
      el('button', {
        type: 'button', class: 'cu-health-row', 'data-fk': `health-${key}`,
        'aria-label': `${HEALTH[key]}: ${num(s.health[key])} sites. Show ${HEALTH[key].toLowerCase()} sites.`,
        onclick: () => { S.filters.health = key; S.filters.stage = ''; syncControls(); renderFunnel(); setView('all'); scrollToWorklist(); },
      }, status(key), el('span', { class: 'cu-count num', text: num(s.health[key]) })))));

    renderFunnel();
    renderPilot(s.pilot);

    const sel = R.stageSelect;
    sel.replaceChildren(el('option', { value: '', text: 'Any stage' }), ...s.funnel.map((f) => el('option', { value: String(f.stage), text: `${f.stage}. ${f.name}: ${f.label}` })));
    setSelect(sel, S.filters.stage);
  }

  function renderFunnel() {
    const s = S.summary;
    if (!s) return;
    const max = Math.max(1, ...s.funnel.map((f) => f.reached));
    const rows = s.funnel.map((f) => {
      const width = (f.reached / max) * 100;
      const t = f.threshold;
      const meta = [];
      meta.push(f.stage === 1 ? 'Starting point' : `${pct(f.from_previous)} of the previous stage`);
      if (f.stuck) meta.push(el('span', { class: 'cu-stuck', text: `${plural(f.stuck, 'account')} stuck, can be contacted` }));
      if (t) meta.push(`Stuck after ${t.stuck_after} days (${t.source === 'data' ? `from ${num(t.n)} sites` : 'default until there is data'})`);
      if (f.stage === 5) meta.push(`${num(f.here)} getting results every week`);

      const track = el('div', { class: 'cu-track' }, el('div', { class: 'cu-fill', style: { width: `${width}%` } }));
      P.attachTip(track, () => [
        el('strong', { text: `${num(f.reached)} sites` }),
        el('div', { text: `reached ${f.name.toLowerCase()} (${f.label.toLowerCase()})` }),
        el('div', { text: `${num(f.here)} are here now and still active` }),
        t && t.typical !== null ? el('div', { text: `Typical time to move on: ${t.typical} days` }) : null,
      ]);
      return el('li', {}, el('button', {
        type: 'button', class: 'cu-funnel-row', 'data-fk': `stage-${f.stage}`, 'aria-pressed': String(S.filters.stage === String(f.stage)),
        'aria-label': `Stage ${f.stage}, ${f.name}: ${f.reached} sites reached it. Show stuck sites at this stage.`,
        onclick: () => {
          const same = S.filters.stage === String(f.stage);
          S.filters.stage = same ? '' : String(f.stage);
          S.filters.health = '';
          syncControls();
          renderFunnel();
          setView(same ? S.view : (f.stage <= 4 ? 'stuck' : 'all'));
          if (!same) scrollToWorklist();
        },
      },
      el('span', { class: 'cu-stage-name' }, el('strong', { text: `${f.stage}. ${f.name}` }), f.label !== f.name ? el('span', { text: f.label }) : null),
      track,
      el('span', { class: 'cu-reached num', text: num(f.reached) }),
      el('span', { class: 'cu-stage-meta' }, meta.map((x, i) => [i ? ' · ' : null, x]))));
    });
    ui.mount(R.funnel, () => el('ul', { class: 'cu-funnel' }, rows));

    R.funnelTable.replaceChildren(ui.table({
      caption: 'Sites by stage',
      columns: [
        { key: 'stage', label: 'Stage', render: (f) => `${f.stage}. ${f.name}: ${f.label}` },
        { key: 'reached', label: 'Sites reached', numeric: true, render: (f) => num(f.reached) },
        { key: 'here', label: 'Here now', numeric: true, render: (f) => num(f.here) },
        { key: 'from_previous', label: 'From previous', numeric: true, render: (f) => (f.from_previous === null ? null : pct(f.from_previous)) },
        { key: 'stuck', label: 'Accounts stuck, contactable', numeric: true, render: (f) => (f.stuck === null ? null : num(f.stuck)) },
        { key: 'after', label: 'Stuck after', numeric: true, render: (f) => (f.threshold ? `${f.threshold.stuck_after} days (${f.threshold.source})` : null) },
        { key: 'typical', label: 'Typical days', numeric: true, render: (f) => (f.threshold && f.threshold.typical !== null ? String(f.threshold.typical) : null) },
      ],
      rows: s.funnel,
    }));
  }

  function renderPilot(p) {
    const slot = R.pilot;
    if (!p) { slot.hidden = true; slot.replaceChildren(); return; }
    slot.hidden = false;
    const c = p.arms.contact;
    const h = p.arms.holdout;
    const meter = (label, arm) => el('div', { class: 'cu-meter-row' },
      el('span', { text: label }),
      el('div', { class: 'cu-meter', role: 'img', 'aria-label': `${label}: ${arm.assigned} of ${p.target_per_group} accounts` },
        el('span', { style: { width: `${Math.min(100, (arm.assigned / p.target_per_group) * 100)}%` } })),
      el('span', { class: 'num', text: `${num(arm.assigned)} of ${num(p.target_per_group)}` }));

    let result;
    if (p.ready) {
      result = ui.callout({
        quiet: true,
        text: `Result: ${p.primary.diff >= 0 ? '+' : ''}${pct(p.primary.diff, 1)} points. Contact ${pct(c.primary_rate)} vs. holdout ${pct(h.primary_rate)} reached First value within 30 days (95% range ${pct(p.primary.low, 1)} to ${pct(p.primary.high, 1)}).`,
      });
    } else {
      const slow = p.weeks_to_target !== null && p.weeks_to_target > 26;
      result = el('div', { class: 'stack' },
        ui.callout({
          quiet: true,
          text: `Too early to read. The result is read once both groups reach ${num(p.target_per_group)} accounts with 30 days of follow-up. ${p.weeks_to_target !== null
            ? `At the current pace (${p.assignments_per_week} accounts a week), that's about ${plural(p.weeks_to_target, 'week')} away, around ${shortDate(p.projected_finish)}.`
            : 'No accounts were assigned in the last 4 weeks.'}`,
        }),
        slow ? el('p', { class: 'cu-warn-text', text: "At this pace the pilot is too slow to be useful. Invite already-connected customers to 'Help me succeed', or widen who's eligible." }) : null);
    }

    const early = el('details', { class: 'cu-early' },
      el('summary', { text: "Early numbers (don't decide on these)" }),
      ui.table({
        caption: 'Early pilot numbers',
        columns: [
          { key: 'name', label: 'Group' },
          { key: 'assigned', label: 'Assigned', numeric: true, render: (r) => num(r.a.assigned) },
          { key: 'n', label: 'Followed 30 days', numeric: true, render: (r) => num(r.a.primary_n) },
          { key: 'hits', label: 'Reached First value', numeric: true, render: (r) => num(r.a.primary_hits) },
          { key: 'rate', label: 'Rate', numeric: true, render: (r) => pct(r.a.primary_rate) },
          { key: 'contacted', label: 'Actually contacted', numeric: true, render: (r) => (r.name === 'Holdout' ? '' : num(r.a.actually_contacted)) },
        ],
        rows: [{ name: 'Contact', a: c }, { name: 'Holdout', a: h }],
      }),
      el('p', { class: 'muted', text: 'With groups this small the gap is mostly noise. Reading it now is how pilots produce confident wrong answers.' }));

    slot.replaceChildren(ui.card({
      title: 'Does outreach move people from Live to First value?',
      sub: 'Pre-registered. Randomized by account, 50/50, both groups measured from the moment of assignment.',
      body: el('div', { class: 'cu-pilot-grid' },
        el('div', { class: 'stack' }, meter('Contact', c), meter('Holdout', h), result),
        el('div', { class: 'stack' },
          el('ol', { class: 'cu-steps' },
            el('li', { text: "Accounts stuck at Live enter today's list." }),
            el('li', { text: 'The first time, each is randomly put in Contact or Holdout.' }),
            el('li', { text: 'Holdout accounts still get full help if they reach out. Only proactive outreach is withheld.' }),
            el('li', { text: 'Outcome: reached First value within 30 days of assignment, whether or not the contact happened.' })),
          early)),
    }));
  }

  // ------------------------------------------------------------------ worklist

  async function loadWorklist({ quiet = false } = {}) {
    if (!R) return;
    const seq = ++S.wlSeq;
    const wrap = R.wlBody;
    const request = P.api(`/api/v1/console/worklist?${qs({ view: S.view, ...S.filters })}`);
    const w = quiet ? await request : await ui.loading(wrap, request);
    // A newer request, or another page, took over while this one loaded.
    if (!R || seq !== S.wlSeq) return;
    renderWorklist(w, quiet);
  }

  const filtered = () => !!(S.filters.stage || S.filters.health || S.filters.q || S.filters.sort);

  function renderTabs(total) {
    ui.mount(R.tabsSlot, () => ui.tabs({
      idPrefix: 'wl', label: 'Worklist view', value: S.view,
      tabs: VIEWS.map(([id, label]) => ({ id, label: id === S.view && total !== undefined ? `${label} (${num(total)})` : label })),
      onChange: (id) => setView(id),
    }));
  }

  function renderWorklist(w, quiet) {
    R.wlSub.textContent = VIEW_NOTES[S.view];
    R.total = w.total;
    renderTabs(w.total);
    R.clear.hidden = !filtered();
    R.wlPanel.id = `wl-panel-${S.view}`;
    R.wlPanel.setAttribute('aria-labelledby', `wl-${S.view}`);

    if (!w.rows.length) {
      const f = filtered();
      R.wlBody.replaceChildren(ui.empty(
        f ? 'Try a different stage or health, or clear the filters.' : 'Every contactable account is within the usual time for its stage.',
        { title: f ? 'No sites match these filters' : 'Nobody is stuck right now' }),
      f ? el('div', { class: 'cu-empty-action' }, el('button', { type: 'button', class: 'btn', text: 'Clear filters', onclick: clearFilters })) : null);
      return;
    }

    const moved = new Set();
    w.rows.forEach((r) => {
      const prev = S.lastStages.get(r.install_id);
      if (quiet && prev !== undefined && r.stage > prev) {
        moved.add(r.install_id);
        P.toast(`${r.site_name} moved to ${r.stage}. ${r.stage_label}`);
      }
      S.lastStages.set(r.install_id, r.stage);
    });

    const hidePii = pm();
    const table = ui.table({
      caption: 'Worklist',
      rowHeader: false,
      rows: w.rows,
      onRowClick: (r) => openSite(r.install_id),
      columns: [
        {
          key: 'priority', label: 'Priority',
          render: (r) => el('div', {},
            el('span', { class: 'cu-score num', text: String(r.priority) }),
            el('div', { class: 'cu-reasons' }, r.reasons.map((x) => el('span', { class: `chip${x.tone === 'down' ? ' down' : ''}`, text: x.label })))),
        },
        {
          key: 'site', label: 'Site',
          render: (r) => el('div', { class: 'cu-site' },
            el('strong', { text: r.site_name }),
            hidePii ? el('div', { class: 'muted', text: `Account ${r.account_id}` })
              : el('div', { class: 'muted', title: r.site_url || null, text: (r.site_url || '').replace(/^https?:\/\//, '') }),
            hidePii ? null : el('div', { class: 'muted', title: r.account_email || null, text: [r.account_name, r.account_email].filter(Boolean).join(' · ') }),
            r.other_stuck_sites ? el('div', { class: 'muted', text: `+${r.other_stuck_sites} more stuck ${r.other_stuck_sites === 1 ? 'site' : 'sites'} on this account` }) : null),
        },
        { key: 'stage', label: 'Stage', render: (r) => el('span', { class: 'cu-stage' }, stageDots(r.stage), `${r.stage}. ${r.stage_label}`) },
        {
          key: 'days', label: 'Time in stage',
          render: (r) => el('div', {},
            r.days_in_stage === null ? null : el('div', { class: 'nowrap', title: r.days_is_lower_bound ? 'At least this long. Counted from when they opted in, because earlier dates are not used for timing.' : null, text: `${r.days_in_stage}${r.days_is_lower_bound ? '+' : ''} days` }),
            r.overdue !== null && r.overdue >= 1 ? el('div', { class: `cu-overdue${r.stuck ? ' is-stuck' : ''}`, text: `${r.overdue}× the usual` }) : null),
        },
        { key: 'health', label: 'Health', render: (r) => status(r.health) },
        {
          key: 'setup', label: 'Setup',
          render: (r) => el('div', { class: 'cu-env' }, phpNode(r.php_version), r.wp_version ? el('span', { text: `WP ${r.wp_version}` }) : null),
        },
        { key: 'pilot', label: 'Pilot', render: (r) => (r.pilot ? ui.badge(r.pilot.arm === 'holdout' ? "Holdout: don't contact" : 'Contact') : null) },
        {
          key: 'next', label: 'Next step',
          render: (r) => el('div', {}, el('div', { text: r.next_step }), r.last_contact_at ? el('div', { class: 'muted', text: `Last contact ${ago(r.last_contact_at)}` }) : null),
        },
      ],
    });
    table.classList.add('cu-worklist');
    // Table rows keep the server's order, so rows line up with the data.
    P.$$('tbody tr', table).forEach((tr, i) => {
      const r = w.rows[i];
      if (!r) return;
      tr.setAttribute('aria-label', `${r.site_name}, stage ${r.stage} ${r.stage_label}. Open details.`);
      tr.dataset.install = r.install_id;
      if (r.pilot && r.pilot.arm === 'holdout') tr.classList.add('is-holdout');
      if (moved.has(r.install_id)) tr.classList.add('flash');
    });
    R.wlBody.replaceChildren(table);
  }

  function setView(view) {
    S.view = view;
    P.store.set('view', view);
    writeUrl();
    syncControls();
    loadWorklist().catch((e) => P.toast(e.message, 'error'));
  }

  function clearFilters() {
    S.filters = { stage: '', health: '', sort: '', q: '' };
    writeUrl();
    syncControls();
    renderFunnel();
    loadWorklist().catch((e) => P.toast(e.message, 'error'));
  }

  function syncControls() {
    if (!R) return;
    setSelect(R.stageSelect, S.filters.stage);
    setSelect(R.healthSelect, S.filters.health);
    setSelect(R.sortSelect, S.filters.sort);
    R.search.value = S.filters.q;
    R.clear.hidden = !filtered();
    renderTabs(R.total);
  }

  // ------------------------------------------------------------------ site drawer

  async function openSite(installId, { quiet = false, keep = false } = {}) {
    S.openSite = installId;
    try {
      const d = await P.api(`/api/v1/console/sites/${installId}?${qs()}`);
      if (S.openSite !== installId || !R) return;
      const nodes = drawerNodes(d, keep);
      if (quiet && P.drawer.isOpen()) P.drawer.set(nodes);
      else P.drawer.open(nodes, { onClose: () => onDrawerClosed(installId) });
    } catch (e) {
      P.toast(e.message, 'error');
      if (!quiet) { S.openSite = null; P.drawer.close(); }
    }
  }

  function onDrawerClosed(installId) {
    if (S.openSite === installId) S.openSite = null;
    // A Live refresh may have replaced the row that opened the drawer, so put focus back by site.
    if (!R) return;
    const row = P.$$('#view tr[data-install]').find((tr) => tr.dataset.install === installId);
    if (row && document.activeElement !== row) row.focus({ preventScroll: true });
  }

  const fact = (label, value) => el('div', { class: 'cu-fact' }, el('dt', { text: label }), el('dd', {}, value));
  const section = (title, body) => el('section', { class: 'drawer-section' }, el('h3', { text: title }), body);

  function drawerNodes(d, keepDraft) {
    const hidePii = pm();
    const s = d.site;
    const holdout = d.pilot && d.pilot.arm === 'holdout';
    // A Live refresh must not wipe what someone is typing.
    const draft = keepDraft ? {
      message: P.$('#cu-message') ? P.$('#cu-message').value : null,
      channel: P.$('#cu-log-channel') ? P.$('#cu-log-channel').value : null,
      outcome: P.$('#cu-log-outcome') ? P.$('#cu-log-outcome').value : null,
      note: P.$('#cu-log-note') ? P.$('#cu-log-note').value : null,
    } : null;

    const head = el('div', { class: 'drawer-head' },
      el('div', { class: 'grow' },
        el('h2', { id: 'drawer-title', text: s.site_name }),
        hidePii ? el('p', { class: 'muted', text: `Account ${s.account_id}` })
          : el('p', { class: 'muted' }, s.site_url ? el('a', { href: s.site_url, target: '_blank', rel: 'noopener noreferrer', text: s.site_url.replace(/^https?:\/\//, '') }) : null),
        hidePii ? null : el('p', { class: 'muted', text: [s.account_name, s.account_email, s.plan].filter(Boolean).join(' · ') }),
        el('div', { class: 'cu-pills' },
          ui.badge(s.tier === 'identified' ? 'Help me succeed' : 'Anonymous'),
          s.agency ? ui.badge(`Agency, ${s.account_sites} sites`) : null,
          ui.badge(d.product.name))),
      el('button', { type: 'button', class: 'icon-btn', 'data-close': '', 'aria-label': 'Close', text: '×', onclick: () => P.drawer.close() }));

    const facts = el('dl', { class: 'cu-facts' },
      fact('Stage', `${d.stage}. ${d.stage_label}`),
      fact('Health', status(d.health)),
      fact('In this stage', d.days_in_stage === null ? '' : `${d.days_in_stage}${d.days_is_lower_bound ? '+' : ''} days${d.threshold ? ` (stuck after ${d.threshold})` : ''}`),
      fact('Priority', String(d.priority)));

    const pilotNotice = d.pilot ? ui.callout({
      quiet: true,
      text: holdout
        ? `Holdout: don't contact them first. Randomly held out of proactive outreach on ${shortDate(d.pilot.assigned_at)}. If they reach out, help them normally.`
        : `In the pilot's contact group. Randomly assigned to contact on ${shortDate(d.pilot.assigned_at)}. Their outcome counts whether or not the contact happens.`,
    }) : null;

    const ladder = el('ol', { class: 'cu-ladder' }, d.ladder.map((st) => {
      const done = !!st.reached_at;
      return el('li', { class: `${done ? 'done' : ''} ${st.stage === d.stage ? 'current' : ''}`, 'aria-current': st.stage === d.stage ? 'step' : null },
        el('span', { class: 'cu-dot', 'aria-hidden': 'true', text: done ? '✓' : String(st.stage) }),
        el('div', {}, el('strong', { text: st.name }), el('span', { class: 'muted', text: st.label })),
        el('span', { class: 'muted', text: done
          ? `${shortDate(st.reached_at)}${st.source === 'backfill' ? ' · before opt-in' : st.source === 'reconciled' ? ' · recovered' : ''}`
          : 'Not yet' }));
    }));

    const blockers = d.blockers.length
      ? el('ul', { class: 'cu-blockers' }, d.blockers.map((b) => el('li', {}, el('span', { class: `cu-level ${b.level}`, text: capitalize(b.level) }), el('span', { text: b.text }))))
      : el('p', { class: 'muted', text: 'Nothing blocking that we can see.' });

    const messageBox = el('textarea', { id: 'cu-message', rows: '8', 'aria-label': 'Message to start from' });
    messageBox.value = draft && draft.message !== null ? draft.message : d.next_step.message;

    let action;
    if (hidePii) {
      action = el('p', { class: 'muted', text: 'Switch to Support to see contact details and log outreach.' });
    } else {
      const blockedReason = holdout ? 'Holdout accounts are not contacted first.' : (!d.eligible && d.health !== 'active' ? 'This site is not active right now.' : null);
      const channel = el('select', { id: 'cu-log-channel' }, Object.entries(d.channels).map(([k, v]) => el('option', { value: k, text: v })));
      const outcome = el('select', { id: 'cu-log-outcome' }, Object.entries(d.outcomes).map(([k, v]) => el('option', { value: k, text: v })));
      const note = el('input', { id: 'cu-log-note', type: 'text', placeholder: 'Optional, e.g. sent the display rules checklist', maxlength: '2000' });
      if (draft) {
        if (draft.channel !== null && d.channels[draft.channel]) channel.value = draft.channel;
        if (draft.outcome !== null && d.outcomes[draft.outcome]) outcome.value = draft.outcome;
        if (draft.note !== null) note.value = draft.note;
      }
      const submit = el('button', { type: 'submit', class: 'btn btn-primary', text: 'Log contact', disabled: !!holdout });
      action = el('form', {
        class: 'cu-log-form',
        onsubmit: async (e) => {
          e.preventDefault();
          submit.disabled = true;
          try {
            await P.api(`/api/v1/console/sites/${S.openSite}/outreach?${qs()}`, { method: 'POST', body: JSON.stringify({ channel: channel.value, outcome: outcome.value, note: note.value }) });
            P.toast('Contact logged');
            await openSite(S.openSite, { quiet: true });
            loadWorklist({ quiet: true }).catch((err) => P.toast(err.message, 'error'));
          } catch (err) {
            P.toast(err.message, 'error');
            submit.disabled = false;
          }
        },
      },
      el('label', { class: 'field' }, el('span', { text: 'Channel' }), channel),
      el('label', { class: 'field' }, el('span', { text: 'Outcome' }), outcome),
      el('label', { class: 'field full' }, el('span', { text: 'Note' }), note),
      el('div', { class: 'cu-row full' }, submit, blockedReason ? el('span', { class: 'muted', text: blockedReason }) : null));
    }

    // No ready-to-send message for holdout accounts: copying one is how a holdout gets contaminated.
    const showMessage = !hidePii && !holdout;
    const nextStep = el('div', { class: 'stack' },
      el('div', {}, el('strong', { text: d.next_step.title }), el('p', { class: 'muted', text: d.next_step.why })),
      holdout ? el('p', { class: 'muted', text: 'If they write in, this is the likely issue. There is no outbound message for holdout accounts.' }) : null,
      showMessage ? el('label', { class: 'field' }, el('span', { text: 'Message to start from (edit before sending)' }), messageBox) : null,
      showMessage ? el('div', { class: 'cu-row' }, el('button', { type: 'button', class: 'btn', text: 'Copy message', onclick: () => copyText(messageBox) })) : null,
      action);

    // Weekly results: one series, so no legend; the heading names it.
    const maxWeek = Math.max(1, ...d.weeks.map((w) => w.value || 0));
    const lastIdx = d.weeks.map((w) => w.value !== null).lastIndexOf(true);
    const weeks = el('div', { class: 'cu-weeks', role: 'list', 'aria-label': `${d.product.value_label} per week` }, d.weeks.map((w, i) => {
      const height = w.value ? Math.max(3, (w.value / maxWeek) * 70) : 0;
      const node = el('div', { class: 'cu-week', role: 'listitem', tabindex: '0', 'aria-label': `${w.week}: ${w.value === null ? 'no check-in' : w.value}` },
        i === lastIdx && w.value !== null ? el('span', { class: 'cu-cap num', style: { bottom: `${height + 4}px` }, text: String(w.value) }) : null,
        el('div', { class: `cu-col${w.value === null ? ' none' : ''}`, style: { height: `${height}px` } }));
      P.attachTip(node, () => [el('strong', { text: w.value === null ? 'No check-in' : num(w.value) }), el('div', { text: `${d.product.value_label}, week ${w.week.split('-W')[1]}` })]);
      return node;
    }));
    const weekLabels = el('div', { class: 'cu-week-labels', 'aria-hidden': 'true' }, d.weeks.map((w, i) => el('span', { text: i === d.weeks.length - 1 ? 'This wk' : `W${w.week.split('-W')[1]}` })));
    const weeksBody = d.weeks.some((w) => w.value)
      ? el('div', {}, weeks, weekLabels)
      : el('p', { class: 'muted', text: `No ${d.product.value_label} in the last 8 weeks.` });

    const timeline = d.timeline.length
      ? el('ul', { class: 'cu-timeline' }, d.timeline.map((t) => el('li', {}, el('time', { datetime: t.at, text: shortDate(t.at) }), el('span', { text: t.text }))))
      : el('p', { class: 'muted', text: 'Nothing yet.' });

    const p = d.profile;
    const row = (label, value) => [el('dt', { text: label }), el('dd', { text: value })];
    const profile = el('dl', { class: 'cu-profile' },
      hidePii ? null : row('Site name', s.site_name || ''),
      hidePii ? null : row('URL', s.site_url || ''),
      el('dt', { text: 'PHP' }), el('dd', {}, phpNode(p.php_version) || ''),
      row('WordPress', p.wp_version || ''),
      row('Database', p.db_version || ''),
      row('Site language', p.locale || ''),
      row('Dashboard language', p.admin_locale || p.locale || ''),
      row(`Auto-updates (${d.product.name})`, p.auto_updates === null || p.auto_updates === undefined ? 'Unknown' : (p.auto_updates ? 'On' : 'Off')),
      row('Multisite', p.multisite ? 'Yes' : 'No'),
      row('Environment', p.environment || ''),
      row('Theme', p.theme || ''),
      row('Thrive products', Object.entries(p.thrive_products || {}).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(', ')),
      row('Other plugins', (p.other_plugins || []).join(', ') || 'None from the tracked list'),
      row('Last admin seen', p.last_admin_seen_at ? `${shortDate(p.last_admin_seen_at)} (${ago(p.last_admin_seen_at)})` : 'Unknown'),
      row('Consent', p.consent_version || ''));

    const products = el('ul', { class: 'cu-pills' }, d.products.map((pr) => el('li', {}, el('span', { class: 'chip' }, `${pr.name}: ${pr.stage}. ${pr.stage_label} · `, HEALTH[pr.health] || pr.health))));

    const otherSites = d.account_other_sites.length
      ? el('ul', { class: 'cu-timeline' }, d.account_other_sites.map((o) => el('li', {},
        el('span', { class: 'muted', text: o.environment === 'production' ? '' : o.environment }),
        el('span', {}, el('button', { type: 'button', class: 'btn-link', text: o.site_name, onclick: () => openSite(o.install_id) }), ` ${o.stage}. ${o.stage_label}, ${HEALTH[o.health] ? HEALTH[o.health].toLowerCase() : o.health}`))))
      : null;

    return [
      head,
      facts,
      d.reasons.length ? el('div', { class: 'cu-reasons' }, d.reasons.map((x) => el('span', { class: `chip${x.tone === 'down' ? ' down' : ''}`, text: x.label }))) : null,
      pilotNotice,
      section('Journey', ladder),
      section("What's in the way", blockers),
      section('Suggested next step', nextStep),
      section(`${capitalize(d.product.value_label)} per week`, weeksBody),
      section('Timeline', timeline),
      section('Site profile', el('div', { class: 'stack' }, profile, el('p', { class: 'muted', text: `Latest values only. Updated in place when they change (last change ${p.updated_at ? ago(p.updated_at) : 'unknown'}); no history is kept.` }))),
      section('Thrive products on this site', products),
      otherSites ? section('Other sites on this account', otherSites) : null,
    ].filter(Boolean);
  }

  async function copyText(textarea) {
    try {
      await navigator.clipboard.writeText(textarea.value);
      P.toast('Message copied');
    } catch {
      textarea.select();
      P.toast('Selected. Press Cmd+C or Ctrl+C to copy.');
    }
  }

  // ------------------------------------------------------------------ export

  async function exportList() {
    const href = `/api/v1/console/export.csv?${qs({ view: S.view, ...S.filters, role: P.role })}`;
    try {
      const file = window.PSPStatic ? await window.PSPStatic.exportFile(href, P.role) : null;
      const a = el('a', { href: file ? file.url : href, download: file ? file.name : '' });
      document.body.append(a);
      a.click();
      a.remove();
      if (file) setTimeout(() => URL.revokeObjectURL(file.url), 1000);
      P.toast('Exported. The file has account IDs and stages, no contact details.');
    } catch (e) {
      P.toast(e.message, 'error');
    }
  }

  // ------------------------------------------------------------------ refresh

  async function refresh({ quiet = false } = {}) {
    if (S.busy || !R) return;
    S.busy = true;
    const ctx = R.ctx;
    try {
      // Worklist first: loading today's list can randomize accounts into the pilot, and the summary should include them.
      await loadWorklist({ quiet });
      const s = await P.api(`/api/v1/console/summary?${qs()}`);
      if (R && R.ctx === ctx) renderSummary(s);
      if (R && S.openSite && P.drawer.isOpen()) await openSite(S.openSite, { quiet: true, keep: true });
    } catch (e) {
      P.toast(e.message, 'error');
    } finally {
      S.busy = false;
    }
  }

  // ------------------------------------------------------------------ page

  P.page('customers', {
    title: 'Customers',
    group: 'Support',
    async render(ctx) {
      const p = ctx.product({ allowAll: false });
      const hidePii = pm();
      const params = ctx.params;

      if (S.product !== null && S.product !== p.code) {
        P.drawer.close({ silent: true });
        S.openSite = null;
        S.lastStages.clear();
        S.summary = null;
      }
      if (ctx.reason === 'role') { P.drawer.close({ silent: true }); S.openSite = null; }
      S.product = p.code;
      const wantedView = params.view || P.store.get('view', 'today');
      S.view = VIEWS.some(([id]) => id === wantedView) ? wantedView : 'today';
      S.filters = {
        stage: /^[1-5]$/.test(params.stage || '') ? params.stage : '',
        health: HEALTH[params.health] ? params.health : '',
        sort: params.sort === 'recent' ? 'recent' : '',
        q: hidePii ? '' : (params.q || '').trim(),
      };
      R = null;

      // Worklist first: loading today's list can randomize accounts into the pilot, and the summary should include them.
      const first = (async () => {
        const w = await ctx.api(`/api/v1/console/worklist?${qs({ view: S.view, ...S.filters })}`);
        const s = await ctx.api(`/api/v1/console/summary?${qs()}`);
        return { w, s };
      })();
      const { w, s } = ctx.reason === 'nav' ? await first : await ui.loading(ctx.el, first);
      if (!ctx.alive()) return;

      const page = { ctx };
      // ---- filter bar for the product
      const bar = ui.filterBar({
        product: {
          value: p.code, allowAll: false, fallback: p.fallback,
          onChange: (code) => ctx.set({ product: code, stage: '', health: '', q: '' }),
        },
        actions: { copyLink: true },
      });

      // ---- summary slots
      page.hero = el('div', { class: 'cu-hero' });
      page.health = el('ul', { class: 'cu-health' });
      page.tiles = el('div', {});
      const summaryRow = el('div', { class: 'card-grid' },
        ui.card({ title: 'Are new activations reaching First value?', define: 'first_value', body: page.hero }),
        ui.card({ title: 'How healthy are the sites?', sub: 'Select a status to see those sites.', body: page.health }));
      const whoSection = el('section', { class: 'cu-who', 'aria-label': "Who's in the data" },
        el('h2', { class: 'section-title', text: "Who's in the data" }), page.tiles);

      // ---- funnel
      page.funnel = el('div', {});
      page.funnelTable = el('div', {});
      const funnelCard = ui.card({
        title: 'Where are sites on the way to First value?',
        sub: "Sites that reached each stage. Select a stage to see who's stuck there.",
        body: ui.withTable(page.funnel, page.funnelTable, { label: 'Show funnel as' }),
      });
      page.pilot = el('div', { hidden: true });

      // ---- worklist
      page.stageSelect = ui.select({ label: 'Stage', value: S.filters.stage, fk: 'wl-stage', options: [{ value: '', label: 'Any stage' }], onChange: (v) => { S.filters.stage = v; writeUrl(); renderFunnel(); syncControls(); loadWorklist().catch((e) => P.toast(e.message, 'error')); } });
      const healthField = ui.select({ label: 'Health', value: S.filters.health, fk: 'wl-health', options: [{ value: '', label: 'Any health' }, ...Object.entries(HEALTH).map(([value, label]) => ({ value, label }))], onChange: (v) => { S.filters.health = v; writeUrl(); syncControls(); loadWorklist().catch((e) => P.toast(e.message, 'error')); } });
      const sortField = ui.select({ label: 'Sort', value: S.filters.sort, fk: 'wl-sort', options: [{ value: '', label: 'Priority' }, { value: 'recent', label: 'Recently active' }], onChange: (v) => { S.filters.sort = v; writeUrl(); syncControls(); loadWorklist().catch((e) => P.toast(e.message, 'error')); } });
      page.search = el('input', {
        type: 'search', id: 'cu-search', 'data-fk': 'wl-search', autocomplete: 'off', disabled: hidePii || null,
        placeholder: hidePii ? 'Search is for the Support role' : 'Site, URL, name or email  ( / )', value: S.filters.q,
      });
      let debounce;
      page.search.addEventListener('input', () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => { S.filters.q = page.search.value.trim(); writeUrl(); if (R) { R.clear.hidden = !filtered(); } loadWorklist().catch((err) => P.toast(err.message, 'error')); }, 220);
      });
      ctx.onCleanup(() => clearTimeout(debounce));
      const searchField = el('label', { class: 'field grow' }, el('span', { text: 'Search' }), page.search);
      page.clear = el('button', { type: 'button', class: 'btn', 'data-fk': 'wl-clear', text: 'Clear filters', hidden: !filtered(), onclick: clearFilters });
      const wlFilters = ui.filterBar({ product: null, extra: [page.stageSelect, healthField, sortField, searchField, page.clear] });
      // Keep references to the real <select> elements, not their labels.
      page.stageSelect = P.$('select', page.stageSelect);
      page.healthSelect = P.$('select', healthField);
      page.sortSelect = P.$('select', sortField);

      page.wlSub = el('p', { class: 'card-sub' });
      page.tabsSlot = el('div', {});
      page.wlBody = el('div', {});
      page.wlPanel = el('div', { class: 'tab-panel', role: 'tabpanel', id: 'wl-panel', tabindex: '-1' }, wlFilters, page.wlBody);
      page.worklist = el('section', { class: 'card', id: 'worklist' },
        el('div', { class: 'card-head' },
          el('div', {}, el('h2', { class: 'card-title', text: 'Which sites need a person?' }), page.wlSub),
          el('div', { class: 'card-actions' }, el('button', { type: 'button', class: 'btn', 'data-fk': 'export-list', text: 'Export list', onclick: exportList }))),
        page.tabsSlot, page.wlPanel);
      page.worklist.querySelector('.card-head h2').id = 'worklist-title';
      page.worklist.setAttribute('aria-labelledby', 'worklist-title');

      R = page;
      R.total = w.total;

      ui.mount(ctx.el, () => [
        ui.pageHeader({ crumbs: [], title: 'Customers', purpose: 'Sites that need a person to reach out, and where each one is stuck.' }),
        hidePii ? ui.callout({ text: ROLE_NOTE, quiet: true }) : null,
        bar,
        summaryRow,
        whoSection,
        funnelCard,
        page.pilot,
        page.worklist,
      ]);

      renderSummary(s);
      renderWorklist(w, false);
      syncControls();

      // Keep S.lastStages primed so the first Live tick can tell which sites moved.
      ctx.onLive(() => refresh({ quiet: true }));
      ctx.onCleanup(() => { if (R === page) R = null; });

      const onKey = (e) => {
        if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || pm()) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
        if (P.drawer.isOpen()) return;
        const al = P.$('#access-log');
        if (al && !al.hidden) return;
        e.preventDefault();
        page.search.focus();
      };
      document.addEventListener('keydown', onKey);
      ctx.onCleanup(() => document.removeEventListener('keydown', onKey));
    },
  });
})();
