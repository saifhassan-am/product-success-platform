/* Customers: sites that need a person to reach out, and where each one is stuck.
   A port of console/pages/customers.js, in the pattern of onboarding.js:
     1. customers.html holds the whole default screen (Thrive Leads, Today's focus, Support role) as markup.
        Parts that come from data sit in [data-region] elements and are baked by bin/bake-screens.mjs.
     2. This file says how to load the data and how to render each region, and carries what the page does on top
        of the shared behaviour: the site drawer, logging a contact, Export list, the funnel and health shortcuts,
        the search box and the "/" key.
   Same API calls as the console: summary, worklist, sites/<id>, sites/<id>/outreach and export.csv. */
(() => {
  'use strict';
  const S = window.Screens;
  const { esc, h, num, pct, plural, ago, shortDate } = S;

  const HEALTH = { active: 'Active', slipping: 'Slipping', quiet: 'Gone quiet', deactivated: 'Deactivated', uninstalled: 'Uninstalled' };
  const VIEWS = [['today', "Today's focus"], ['stuck', 'All stuck'], ['all', 'All opted-in sites']];
  const VIEW_NOTES = {
    today: 'The accounts most likely to respond today, one row per account. Accounts at the pilot stage are randomly assigned the first time they appear here.',
    stuck: 'Every contactable account past the usual time for its stage, one row per account.',
    all: "Every production site whose account holder opted in to 'Help me succeed'.",
  };
  const ROLE_NOTE = "You're viewing as Product. Names, URLs and emails are hidden, and sites show as IDs, the way Metabase will see them.";

  // State that survives a re-render of the page (a Live tick, a role switch, a new link).
  const T = { product: null, lastStages: new Map(), openSite: null, moved: new Set(), live: false };

  const pm = () => S.role === 'pm';
  const status = (key) => S.status(key, HEALTH[key] || key);
  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const qs = (extra = {}) => new URLSearchParams({ product: T.product, ...extra }).toString();

  /** The link's parameters, cleaned the way the console cleans them. The search is off for the Product role. */
  function clean(p) {
    const view = VIEWS.some(([id]) => id === p.view) ? p.view : 'today';
    return {
      product: p.product,
      view,
      stage: /^[1-5]$/.test(p.stage || '') ? p.stage : '',
      health: HEALTH[p.health] ? p.health : '',
      sort: p.sort === 'recent' ? 'recent' : '',
      q: pm() ? '' : String(p.q || '').trim(),
    };
  }
  const filtered = (f) => !!(f.stage || f.health || f.q || f.sort);

  function phpWarn(v) {
    if (!v) return false;
    const [maj, min] = String(v).split('.').map(Number);
    return maj < 8 || (maj === 8 && min <= 1);
  }
  const phpNode = (v) => (!v ? '' : phpWarn(v) ? S.status('warning', `PHP ${v}`) : esc(`PHP ${v}`));

  const stageDots = (stage) => h('span', { class: 'cu-dots', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((s) => h('i', { class: s <= stage ? 'on' : '' })));

  const scrollToWorklist = () => {
    const w = document.getElementById('worklist');
    if (w && w.scrollIntoView) w.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  // ------------------------------------------------------------------ summary regions

  function heroHtml(s) {
    const m = s.main_measure;
    return [
      h('div', { class: `cu-hero-value num${m.rate === null ? ' is-small' : ''}` }, esc(m.rate === null ? 'Not enough data yet' : pct(m.rate))),
      h('p', { class: 'cu-hero-sub' }, esc(`Of ${plural(m.n, 'new activation')} since launch, counted once 30 days have passed. This is the number product fixes and outreach should move.`)),
    ].join('');
  }

  const healthHtml = (s) => Object.keys(HEALTH).map((key) => h('li', {},
    h('button', {
      type: 'button', class: 'cu-health-row', 'data-fk': `health-${key}`, 'data-cu-health': key,
      'aria-label': `${HEALTH[key]}: ${num(s.health[key])} sites. Show ${HEALTH[key].toLowerCase()} sites.`,
    }, status(key), h('span', { class: 'cu-count num' }, esc(num(s.health[key])))))).join('');

  const tilesHtml = (s) => {
    const c = s.coverage;
    return S.tiles([
      { label: 'Sites sharing data', value: num(c.sites), note: `${num(c.anonymous)} anonymous, ${num(c.identified)} identified` },
      { label: 'Accounts support can contact', value: num(c.contactable_accounts), note: "Account holder said yes to 'Help me succeed'", define: 'help_me_succeed' },
      { label: 'Staging and local sites', value: num(c.excluded_non_production), note: 'Left out of every number here' },
      { label: 'Withdrew consent', value: num(s.withdrawn), note: 'Their data was deleted' },
    ]);
  };

  function funnelHtml(s, f) {
    const max = Math.max(1, ...s.funnel.map((x) => x.reached));
    return h('ul', { class: 'cu-funnel' }, s.funnel.map((x) => {
      const width = (x.reached / max) * 100;
      const t = x.threshold;
      const meta = [];
      meta.push(esc(x.stage === 1 ? 'Starting point' : `${pct(x.from_previous)} of the previous stage`));
      if (x.stuck) meta.push(h('span', { class: 'cu-stuck' }, esc(`${plural(x.stuck, 'account')} stuck, can be contacted`)));
      if (t) meta.push(esc(`Stuck after ${t.stuck_after} days (${t.source === 'data' ? `from ${num(t.n)} sites` : 'default until there is data'})`));
      if (x.stage === 5) meta.push(esc(`${num(x.here)} getting results every week`));
      const tip = [
        `${num(x.reached)} sites`,
        `reached ${x.name.toLowerCase()} (${x.label.toLowerCase()})`,
        `${num(x.here)} are here now and still active`,
        t && t.typical !== null ? `Typical time to move on: ${t.typical} days` : null,
      ].filter(Boolean);
      return h('li', {}, h('button', {
        type: 'button', class: 'cu-funnel-row', 'data-fk': `stage-${x.stage}`, 'data-cu-stage': x.stage, 'aria-pressed': String(f.stage === String(x.stage)),
        'aria-label': `Stage ${x.stage}, ${x.name}: ${x.reached} sites reached it. Show stuck sites at this stage.`,
      },
      h('span', { class: 'cu-stage-name' }, h('strong', {}, esc(`${x.stage}. ${x.name}`)), x.label !== x.name ? h('span', {}, esc(x.label)) : ''),
      h('div', { class: 'cu-track', 'data-tip': JSON.stringify(tip) }, h('div', { class: 'cu-fill', style: `width: ${width}%` })),
      h('span', { class: 'cu-reached num' }, esc(num(x.reached))),
      h('span', { class: 'cu-stage-meta' }, meta.map((m, i) => (i ? ` · ${m}` : m)))));
    }));
  }

  const funnelTableHtml = (s) => S.table({
    caption: 'Sites by stage',
    columns: [
      { key: 'stage', label: 'Stage', render: (f) => esc(`${f.stage}. ${f.name}: ${f.label}`) },
      { key: 'reached', label: 'Sites reached', numeric: true, render: (f) => esc(num(f.reached)) },
      { key: 'here', label: 'Here now', numeric: true, render: (f) => esc(num(f.here)) },
      { key: 'from_previous', label: 'From previous', numeric: true, render: (f) => (f.from_previous === null ? null : esc(pct(f.from_previous))) },
      { key: 'stuck', label: 'Accounts stuck, contactable', numeric: true, render: (f) => (f.stuck === null ? null : esc(num(f.stuck))) },
      { key: 'after', label: 'Stuck after', numeric: true, render: (f) => (f.threshold ? esc(`${f.threshold.stuck_after} days (${f.threshold.source})`) : null) },
      { key: 'typical', label: 'Typical days', numeric: true, render: (f) => (f.threshold && f.threshold.typical !== null ? esc(String(f.threshold.typical)) : null) },
    ],
    rows: s.funnel,
  });

  function pilotHtml(p) {
    if (!p) return '';
    const c = p.arms.contact;
    const hd = p.arms.holdout;
    const meter = (label, arm) => h('div', { class: 'cu-meter-row' },
      h('span', {}, esc(label)),
      h('div', { class: 'cu-meter', role: 'img', 'aria-label': `${label}: ${arm.assigned} of ${p.target_per_group} accounts` },
        h('span', { style: `width: ${Math.min(100, (arm.assigned / p.target_per_group) * 100)}%` })),
      h('span', { class: 'num' }, esc(`${num(arm.assigned)} of ${num(p.target_per_group)}`)));

    let result;
    if (p.ready) {
      result = S.callout({
        quiet: true,
        text: `Result: ${p.primary.diff >= 0 ? '+' : ''}${pct(p.primary.diff, 1)} points. Contact ${pct(c.primary_rate)} vs. holdout ${pct(hd.primary_rate)} reached First value within 30 days (95% range ${pct(p.primary.low, 1)} to ${pct(p.primary.high, 1)}).`,
      });
    } else {
      const slow = p.weeks_to_target !== null && p.weeks_to_target > 26;
      result = h('div', { class: 'stack' },
        S.callout({
          quiet: true,
          text: `Too early to read. The result is read once both groups reach ${num(p.target_per_group)} accounts with 30 days of follow-up. ${p.weeks_to_target !== null
            ? `At the current pace (${p.assignments_per_week} accounts a week), that's about ${plural(p.weeks_to_target, 'week')} away, around ${shortDate(p.projected_finish)}.`
            : 'No accounts were assigned in the last 4 weeks.'}`,
        }),
        slow ? h('p', { class: 'cu-warn-text' }, esc("At this pace the pilot is too slow to be useful. Invite already-connected customers to 'Help me succeed', or widen who's eligible.")) : '');
    }

    const early = h('details', { class: 'cu-early' },
      h('summary', {}, esc("Early numbers (don't decide on these)")),
      S.table({
        caption: 'Early pilot numbers',
        columns: [
          { key: 'name', label: 'Group' },
          { key: 'assigned', label: 'Assigned', numeric: true, render: (r) => esc(num(r.a.assigned)) },
          { key: 'n', label: 'Followed 30 days', numeric: true, render: (r) => esc(num(r.a.primary_n)) },
          { key: 'hits', label: 'Reached First value', numeric: true, render: (r) => esc(num(r.a.primary_hits)) },
          { key: 'rate', label: 'Rate', numeric: true, render: (r) => esc(pct(r.a.primary_rate)) },
          { key: 'contacted', label: 'Actually contacted', numeric: true, render: (r) => (r.name === 'Holdout' ? '' : esc(num(r.a.actually_contacted))) },
        ],
        rows: [{ name: 'Contact', a: c }, { name: 'Holdout', a: hd }],
      }),
      h('p', { class: 'muted' }, esc('With groups this small the gap is mostly noise. Reading it now is how pilots produce confident wrong answers.')));

    return S.card({
      title: 'Does outreach move people from Live to First value?',
      sub: 'Pre-registered. Randomized by account, 50/50, both groups measured from the moment of assignment.',
      body: h('div', { class: 'cu-pilot-grid' },
        h('div', { class: 'stack' }, meter('Contact', c), meter('Holdout', hd), result),
        h('div', { class: 'stack' },
          h('ol', { class: 'cu-steps' },
            h('li', {}, esc("Accounts stuck at Live enter today's list.")),
            h('li', {}, esc('The first time, each is randomly put in Contact or Holdout.')),
            h('li', {}, esc('Holdout accounts still get full help if they reach out. Only proactive outreach is withheld.')),
            h('li', {}, esc('Outcome: reached First value within 30 days of assignment, whether or not the contact happened.'))),
          early)),
    });
  }

  // ------------------------------------------------------------------ worklist regions

  function tabsHtml(view, total) {
    return S.tabs({
      idPrefix: 'wl', label: 'Worklist view', value: view,
      tabs: VIEWS.map(([id, label]) => ({ id, label: id === view && total !== undefined ? `${label} (${num(total)})` : label })),
    });
  }

  function worklistHtml(w, f) {
    if (!w.rows.length) {
      const fl = filtered(f);
      return [
        S.empty(
          fl ? 'Try a different stage or health, or clear the filters.' : 'Every contactable account is within the usual time for its stage.',
          { title: fl ? 'No sites match these filters' : 'Nobody is stuck right now' }),
        fl ? h('div', { class: 'cu-empty-action' }, h('button', { type: 'button', class: 'btn', 'data-cu-clear': true }, 'Clear filters')) : '',
      ].join('');
    }
    const hidePii = pm();
    const html = S.table({
      caption: 'Worklist',
      rowHeader: false,
      rows: w.rows,
      onRowClick: true,
      rowAttrs: (r) => ({
        'aria-label': `${r.site_name}, stage ${r.stage} ${r.stage_label}. Open details.`,
        'data-install': r.install_id,
        class: `is-click${r.pilot && r.pilot.arm === 'holdout' ? ' is-holdout' : ''}${T.moved.has(r.install_id) ? ' flash' : ''}`,
      }),
      columns: [
        {
          key: 'priority', label: 'Priority',
          render: (r) => h('div', {},
            h('span', { class: 'cu-score num' }, esc(String(r.priority))),
            h('div', { class: 'cu-reasons' }, r.reasons.map((x) => h('span', { class: `chip${x.tone === 'down' ? ' down' : ''}` }, esc(x.label))))),
        },
        {
          key: 'site', label: 'Site',
          render: (r) => h('div', { class: 'cu-site' },
            h('strong', {}, esc(r.site_name)),
            hidePii ? h('div', { class: 'muted' }, esc(`Account ${r.account_id}`))
              : h('div', { class: 'muted', title: r.site_url || null }, esc((r.site_url || '').replace(/^https?:\/\//, ''))),
            hidePii ? '' : h('div', { class: 'muted', title: r.account_email || null }, esc([r.account_name, r.account_email].filter(Boolean).join(' · '))),
            r.other_stuck_sites ? h('div', { class: 'muted' }, esc(`+${r.other_stuck_sites} more stuck ${r.other_stuck_sites === 1 ? 'site' : 'sites'} on this account`)) : ''),
        },
        { key: 'stage', label: 'Stage', render: (r) => h('span', { class: 'cu-stage' }, stageDots(r.stage), esc(`${r.stage}. ${r.stage_label}`)) },
        {
          key: 'days', label: 'Time in stage',
          render: (r) => h('div', {},
            r.days_in_stage === null ? '' : h('div', { class: 'nowrap', title: r.days_is_lower_bound ? 'At least this long. Counted from when they opted in, because earlier dates are not used for timing.' : null }, esc(`${r.days_in_stage}${r.days_is_lower_bound ? '+' : ''} days`)),
            r.overdue !== null && r.overdue >= 1 ? h('div', { class: `cu-overdue${r.stuck ? ' is-stuck' : ''}` }, esc(`${r.overdue}× the usual`)) : ''),
        },
        { key: 'health', label: 'Health', render: (r) => status(r.health) },
        {
          key: 'setup', label: 'Setup',
          render: (r) => h('div', { class: 'cu-env' }, phpNode(r.php_version), r.wp_version ? h('span', {}, esc(`WP ${r.wp_version}`)) : ''),
        },
        { key: 'pilot', label: 'Pilot', render: (r) => (r.pilot ? S.badge(r.pilot.arm === 'holdout' ? "Holdout: don't contact" : 'Contact') : null) },
        {
          key: 'next', label: 'Next step',
          render: (r) => h('div', {}, h('div', {}, esc(r.next_step)), r.last_contact_at ? h('div', { class: 'muted' }, esc(`Last contact ${ago(r.last_contact_at)}`)) : ''),
        },
      ],
    });
    // The console adds this class to the table's wrapper.
    return html.replace(/^<div class="([^"]*)"/, '<div class="$1 cu-worklist"');
  }

  // ------------------------------------------------------------------ site drawer

  const fact = (label, valueHtml) => h('div', { class: 'cu-fact' }, h('dt', {}, esc(label)), h('dd', {}, valueHtml));
  const section = (title, body) => h('section', { class: 'drawer-section' }, h('h3', {}, esc(title)), body);

  /** The drawer's HTML. keepDraft carries what someone is typing across a Live refresh. */
  function drawerHtml(d, keepDraft) {
    const hidePii = pm();
    const s = d.site;
    const holdout = d.pilot && d.pilot.arm === 'holdout';
    const val = (sel) => { const n = S.$(sel); return n ? n.value : null; };
    const draft = keepDraft ? { message: val('#cu-message'), channel: val('#cu-log-channel'), outcome: val('#cu-log-outcome'), note: val('#cu-log-note') } : null;

    const head = h('div', { class: 'drawer-head' },
      h('div', { class: 'grow' },
        h('h2', { id: 'drawer-title' }, esc(s.site_name)),
        hidePii ? h('p', { class: 'muted' }, esc(`Account ${s.account_id}`))
          : h('p', { class: 'muted' }, s.site_url ? h('a', { href: s.site_url, target: '_blank', rel: 'noopener noreferrer' }, esc(s.site_url.replace(/^https?:\/\//, ''))) : ''),
        hidePii ? '' : h('p', { class: 'muted' }, esc([s.account_name, s.account_email, s.plan].filter(Boolean).join(' · '))),
        h('div', { class: 'cu-pills' },
          S.badge(s.tier === 'identified' ? 'Help me succeed' : 'Anonymous'),
          s.agency ? S.badge(`Agency, ${s.account_sites} sites`) : '',
          S.badge(d.product.name))),
      h('button', { type: 'button', class: 'icon-btn', 'data-close': true, 'aria-label': 'Close' }, '×'));

    const facts = h('dl', { class: 'cu-facts' },
      fact('Stage', esc(`${d.stage}. ${d.stage_label}`)),
      fact('Health', status(d.health)),
      fact('In this stage', d.days_in_stage === null ? '' : esc(`${d.days_in_stage}${d.days_is_lower_bound ? '+' : ''} days${d.threshold ? ` (stuck after ${d.threshold})` : ''}`)),
      fact('Priority', esc(String(d.priority))));

    const pilotNotice = d.pilot ? S.callout({
      quiet: true,
      text: holdout
        ? `Holdout: don't contact them first. Randomly held out of proactive outreach on ${shortDate(d.pilot.assigned_at)}. If they reach out, help them normally.`
        : `In the pilot's contact group. Randomly assigned to contact on ${shortDate(d.pilot.assigned_at)}. Their outcome counts whether or not the contact happens.`,
    }) : '';

    const ladder = h('ol', { class: 'cu-ladder' }, d.ladder.map((st) => {
      const done = !!st.reached_at;
      return h('li', { class: `${done ? 'done' : ''}${done && st.stage === d.stage ? ' ' : ''}${st.stage === d.stage ? 'current' : ''}`, 'aria-current': st.stage === d.stage ? 'step' : null },
        h('span', { class: 'cu-dot', 'aria-hidden': 'true' }, esc(done ? '✓' : String(st.stage))),
        h('div', {}, h('strong', {}, esc(st.name)), h('span', { class: 'muted' }, esc(st.label))),
        h('span', { class: 'muted' }, esc(done
          ? `${shortDate(st.reached_at)}${st.source === 'backfill' ? ' · before opt-in' : st.source === 'reconciled' ? ' · recovered' : ''}`
          : 'Not yet')));
    }));

    const blockers = d.blockers.length
      ? h('ul', { class: 'cu-blockers' }, d.blockers.map((b) => h('li', {}, h('span', { class: `cu-level ${b.level}` }, esc(capitalize(b.level))), h('span', {}, esc(b.text)))))
      : h('p', { class: 'muted' }, 'Nothing blocking that we can see.');

    const message = draft && draft.message !== null ? draft.message : d.next_step.message;
    const messageBox = h('textarea', { id: 'cu-message', rows: '8', 'aria-label': 'Message to start from' }, `\n${esc(message)}`);

    let action;
    if (hidePii) {
      action = h('p', { class: 'muted' }, 'Switch to Support to see contact details and log outreach.');
    } else {
      const blockedReason = holdout ? 'Holdout accounts are not contacted first.' : (!d.eligible && d.health !== 'active' ? 'This site is not active right now.' : null);
      const opts = (map, chosen) => Object.entries(map).map(([k, v]) => h('option', { value: k, selected: chosen === k ? true : null }, esc(v)));
      const pick = (map, chosen) => (chosen !== null && chosen !== undefined && map[chosen] ? chosen : null);
      action = h('form', { class: 'cu-log-form' },
        h('label', { class: 'field' }, h('span', {}, 'Channel'), h('select', { id: 'cu-log-channel' }, opts(d.channels, draft ? pick(d.channels, draft.channel) : null))),
        h('label', { class: 'field' }, h('span', {}, 'Outcome'), h('select', { id: 'cu-log-outcome' }, opts(d.outcomes, draft ? pick(d.outcomes, draft.outcome) : null))),
        h('label', { class: 'field full' }, h('span', {}, 'Note'),
          h('input', { id: 'cu-log-note', type: 'text', placeholder: 'Optional, e.g. sent the display rules checklist', maxlength: '2000', value: draft && draft.note !== null ? draft.note : null })),
        h('div', { class: 'cu-row full' },
          h('button', { type: 'submit', class: 'btn btn-primary', disabled: !!holdout }, 'Log contact'),
          blockedReason ? h('span', { class: 'muted' }, esc(blockedReason)) : ''));
    }

    // No ready-to-send message for holdout accounts: copying one is how a holdout gets contaminated.
    const showMessage = !hidePii && !holdout;
    const nextStep = h('div', { class: 'stack' },
      h('div', {}, h('strong', {}, esc(d.next_step.title)), h('p', { class: 'muted' }, esc(d.next_step.why))),
      holdout ? h('p', { class: 'muted' }, 'If they write in, this is the likely issue. There is no outbound message for holdout accounts.') : '',
      showMessage ? h('label', { class: 'field' }, h('span', {}, 'Message to start from (edit before sending)'), messageBox) : '',
      showMessage ? h('div', { class: 'cu-row' }, h('button', { type: 'button', class: 'btn', 'data-cu-copy': true }, 'Copy message')) : '',
      action);

    // Weekly results: one series, so no legend; the heading names it.
    const maxWeek = Math.max(1, ...d.weeks.map((w) => w.value || 0));
    const lastIdx = d.weeks.map((w) => w.value !== null).lastIndexOf(true);
    const weeks = h('div', { class: 'cu-weeks', role: 'list', 'aria-label': `${d.product.value_label} per week` }, d.weeks.map((w, i) => {
      const height = w.value ? Math.max(3, (w.value / maxWeek) * 70) : 0;
      const tip = [w.value === null ? 'No check-in' : num(w.value), `${d.product.value_label}, week ${w.week.split('-W')[1]}`];
      return h('div', { class: 'cu-week', role: 'listitem', tabindex: '0', 'aria-label': `${w.week}: ${w.value === null ? 'no check-in' : w.value}`, 'data-tip': JSON.stringify(tip) },
        i === lastIdx && w.value !== null ? h('span', { class: 'cu-cap num', style: `bottom: ${height + 4}px` }, esc(String(w.value))) : '',
        h('div', { class: `cu-col${w.value === null ? ' none' : ''}`, style: `height: ${height}px` }));
    }));
    const weekLabels = h('div', { class: 'cu-week-labels', 'aria-hidden': 'true' }, d.weeks.map((w, i) => h('span', {}, esc(i === d.weeks.length - 1 ? 'This wk' : `W${w.week.split('-W')[1]}`))));
    const weeksBody = d.weeks.some((w) => w.value)
      ? h('div', {}, weeks, weekLabels)
      : h('p', { class: 'muted' }, esc(`No ${d.product.value_label} in the last 8 weeks.`));

    const timeline = d.timeline.length
      ? h('ul', { class: 'cu-timeline' }, d.timeline.map((t) => h('li', {}, h('time', { datetime: t.at }, esc(shortDate(t.at))), h('span', {}, esc(t.text)))))
      : h('p', { class: 'muted' }, 'Nothing yet.');

    const p = d.profile;
    const row = (label, value) => [h('dt', {}, esc(label)), h('dd', {}, esc(value))];
    const profile = h('dl', { class: 'cu-profile' },
      hidePii ? '' : row('Site name', s.site_name || ''),
      hidePii ? '' : row('URL', s.site_url || ''),
      h('dt', {}, 'PHP'), h('dd', {}, phpNode(p.php_version) || ''),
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

    const products = h('ul', { class: 'cu-pills' }, d.products.map((pr) => h('li', {}, h('span', { class: 'chip' }, esc(`${pr.name}: ${pr.stage}. ${pr.stage_label} · `), esc(HEALTH[pr.health] || pr.health)))));

    const otherSites = d.account_other_sites.length
      ? h('ul', { class: 'cu-timeline' }, d.account_other_sites.map((o) => h('li', {},
        h('span', { class: 'muted' }, esc(o.environment === 'production' ? '' : o.environment)),
        h('span', {}, h('button', { type: 'button', class: 'btn-link', 'data-cu-site': o.install_id }, esc(o.site_name)), esc(` ${o.stage}. ${o.stage_label}, ${HEALTH[o.health] ? HEALTH[o.health].toLowerCase() : o.health}`)))))
      : null;

    return [
      head,
      facts,
      d.reasons.length ? h('div', { class: 'cu-reasons' }, d.reasons.map((x) => h('span', { class: `chip${x.tone === 'down' ? ' down' : ''}` }, esc(x.label)))) : '',
      pilotNotice,
      section('Journey', ladder),
      section("What's in the way", blockers),
      section('Suggested next step', nextStep),
      section(`${capitalize(d.product.value_label)} per week`, weeksBody),
      section('Timeline', timeline),
      section('Site profile', h('div', { class: 'stack' }, profile, h('p', { class: 'muted' }, esc(`Latest values only. Updated in place when they change (last change ${p.updated_at ? ago(p.updated_at) : 'unknown'}); no history is kept.`)))),
      section('Thrive products on this site', products),
      otherSites ? section('Other sites on this account', otherSites) : '',
    ].filter(Boolean).join('');
  }

  async function openSite(installId, { quiet = false, keep = false } = {}) {
    T.openSite = installId;
    try {
      const d = await S.api(`/api/v1/console/sites/${installId}?${qs()}`);
      if (T.openSite !== installId) return;
      const html = drawerHtml(d, keep);
      if (quiet && S.drawer.isOpen()) S.drawer.set(html);
      else S.drawer.open(html, { onClose: () => onDrawerClosed(installId) });
    } catch (e) {
      S.toast(e.message, 'error');
      if (!quiet) { T.openSite = null; S.drawer.close(); }
    }
  }

  function onDrawerClosed(installId) {
    if (T.openSite === installId) T.openSite = null;
    // A Live refresh may have replaced the row that opened the drawer, so put focus back by site.
    const row = S.$$('#view tr[data-install]').find((tr) => tr.dataset.install === installId);
    if (row && document.activeElement !== row) row.focus({ preventScroll: true });
  }

  async function copyText(textarea) {
    try {
      await navigator.clipboard.writeText(textarea.value);
      S.toast('Message copied');
    } catch {
      textarea.select();
      S.toast('Selected. Press Cmd+C or Ctrl+C to copy.');
    }
  }

  async function logContact(form) {
    const submit = S.$('button[type="submit"]', form);
    submit.disabled = true;
    try {
      await S.api(`/api/v1/console/sites/${T.openSite}/outreach?${qs()}`, {
        method: 'POST',
        body: JSON.stringify({ channel: S.$('#cu-log-channel').value, outcome: S.$('#cu-log-outcome').value, note: S.$('#cu-log-note').value }),
      });
      S.toast('Contact logged');
      await openSite(T.openSite, { quiet: true });
      S.setParams({}); // load the worklist and summary again, so Last contact and the pilot numbers show it
    } catch (err) {
      S.toast(err.message, 'error');
      submit.disabled = false;
    }
  }

  // ------------------------------------------------------------------ export

  async function exportList() {
    const f = clean({ ...S.params(), product: T.product });
    const href = `/api/v1/console/export.csv?${qs({ view: f.view, stage: f.stage, health: f.health, sort: f.sort, q: f.q, role: S.role })}`;
    try {
      const file = window.PSPStatic ? await window.PSPStatic.exportFile(href, S.role) : null;
      const a = document.createElement('a');
      a.href = file ? file.url : href;
      a.download = file ? file.name : '';
      document.body.append(a);
      a.click();
      a.remove();
      if (file) setTimeout(() => URL.revokeObjectURL(file.url), 1000);
      S.toast('Exported. The file has account IDs and stages, no contact details.');
    } catch (e) {
      S.toast(e.message, 'error');
    }
  }

  // ------------------------------------------------------------------ page behaviour

  const clearFilters = () => S.setParams({ stage: '', health: '', sort: '', q: '' });

  // The remembered view: with no view in the link, the console opens the one used last.
  if (!S.state.baking && !new URLSearchParams(location.search).has('view')) {
    const remembered = S.store.get('view', 'today');
    if (remembered === 'stuck' || remembered === 'all') S.writeLink({ ...S.params(), view: remembered }, { replace: true });
  }

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t.closest) return;
    // The worklist tabs choose the view in the link; there is one panel, whose id follows the view.
    const tab = t.closest('#worklist [role="tab"]');
    if (tab) {
      e.stopPropagation();
      if (!tab.disabled && tab.getAttribute('aria-selected') !== 'true') S.setParams({ view: tab.getAttribute('data-value') });
      return;
    }
    // A health count: all opted-in sites with that health.
    const hl = t.closest('[data-cu-health]');
    if (hl) { S.setParams({ health: hl.getAttribute('data-cu-health'), stage: '', view: 'all' }); scrollToWorklist(); return; }
    // A funnel stage: who is stuck there. Selecting it again clears it.
    const st = t.closest('[data-cu-stage]');
    if (st) {
      const stage = String(st.getAttribute('data-cu-stage'));
      const same = clean(S.params()).stage === stage;
      const patch = { stage: same ? '' : stage, health: '' };
      if (!same) patch.view = Number(stage) <= 4 ? 'stuck' : 'all';
      S.setParams(patch);
      if (!same) scrollToWorklist();
      return;
    }
    if (t.closest('[data-fk="wl-clear"], [data-cu-clear]')) { clearFilters(); return; }
    if (t.closest('[data-fk="export-list"]')) { exportList(); return; }
    if (t.closest('[data-cu-copy]')) { const box = S.$('#cu-message'); if (box) copyText(box); return; }
    const other = t.closest('[data-cu-site]');
    if (other) { openSite(other.getAttribute('data-cu-site')); }
  }, true);

  // A row opens the site in the drawer (click, or Enter and Space from the keyboard).
  document.addEventListener('screens:activate', (e) => {
    const tr = e.target.closest && e.target.closest('tr[data-install]');
    if (tr) openSite(tr.dataset.install);
  });

  document.addEventListener('submit', (e) => {
    if (e.target.matches && e.target.matches('form.cu-log-form')) { e.preventDefault(); logContact(e.target); }
  });

  // The search waits a moment after typing, then writes the link.
  let debounce;
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'cu-search') return;
    clearTimeout(debounce);
    const box = e.target;
    debounce = setTimeout(() => S.setParams({ q: box.value.trim() }), 220);
  });

  // "/" focuses the search, unless a field, the drawer or the access log has the keyboard.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || pm()) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    if (S.drawer.isOpen()) return;
    const al = S.$('#access-log');
    if (al && !al.hidden) return;
    const box = S.$('#cu-search');
    if (!box) return;
    e.preventDefault();
    box.focus();
  });

  // Switching role closes the drawer: what it shows depends on the role.
  S.onRole(() => { S.drawer.close({ silent: true }); T.openSite = null; });

  // ------------------------------------------------------------------ page

  S.page({
    defaults: { product: 'tl', view: 'today', stage: '', health: '', sort: '', q: '' },
    product: { allowAll: false },
    roleAware: true,
    live: true,
    reset: { product: ['stage', 'health', 'q'] },
    errorRegion: 'wl-body',

    async load(p, { fresh } = {}) {
      const f = clean(p);
      if (T.product !== null && T.product !== p.product) {
        S.drawer.close({ silent: true });
        T.openSite = null;
        T.lastStages.clear();
      }
      T.product = p.product;
      // Worklist first: loading today's list can randomize accounts into the pilot, and the summary should include them.
      const w = await S.api(`/api/v1/console/worklist?${qs({ view: f.view, stage: f.stage, health: f.health, sort: f.sort, q: f.q })}`);
      const s = await S.api(`/api/v1/console/summary?${qs()}`);
      T.moved = new Set();
      T.live = !!fresh;
      w.rows.forEach((r) => {
        const prev = T.lastStages.get(r.install_id);
        if (fresh && prev !== undefined && r.stage > prev) {
          T.moved.add(r.install_id);
          S.toast(`${r.site_name} moved to ${r.stage}. ${r.stage_label}`);
        }
        T.lastStages.set(r.install_id, r.stage);
      });
      return { w, s };
    },

    regions({ w, s }, p, ctx) {
      const f = clean(p);
      return {
        'role-note': pm() ? S.callout({ text: ROLE_NOTE, quiet: true }) : '',
        // Shown only when this page can't show the remembered scope ("All products").
        note: ctx.fallback ? esc(`Showing ${S.productName(p.product)}. This page is per product.`) : '',
        hero: heroHtml(s),
        health: healthHtml(s),
        tiles: tilesHtml(s),
        funnel: funnelHtml(s, f),
        'funnel-table': funnelTableHtml(s),
        pilot: pilotHtml(s.pilot),
        'wl-sub': esc(VIEW_NOTES[f.view]),
        stage: S.select({
          label: 'Stage', value: f.stage, fk: 'wl-stage', param: 'stage', inner: true,
          options: [{ value: '', label: 'Any stage' }, ...s.funnel.map((x) => ({ value: String(x.stage), label: `${x.stage}. ${x.name}: ${x.label}` }))],
        }),
        tabs: tabsHtml(f.view, w.total),
        'wl-body': worklistHtml(w, f),
      };
    },

    after(data, p) {
      const f = clean(p);
      if (!S.state.baking) S.store.set('view', f.view);
      // One panel; its id and label follow the view.
      const panel = S.$('#worklist [role="tabpanel"]');
      if (panel) { panel.id = `wl-panel-${f.view}`; panel.setAttribute('aria-labelledby', `wl-${f.view}`); }
      const clear = S.$('[data-fk="wl-clear"]');
      if (clear) clear.hidden = !filtered(f);
      // The search is for the Support role. While someone is typing, leave what they typed alone.
      const box = S.$('#cu-search');
      if (box) {
        box.disabled = pm();
        box.placeholder = pm() ? 'Search is for the Support role' : 'Site, URL, name or email  ( / )';
        if (box.value.trim() !== f.q) box.value = f.q;
      }
      // A Live refresh keeps the open drawer up to date without wiping what someone is typing.
      if (T.live && T.openSite && S.drawer.isOpen()) openSite(T.openSite, { quiet: true, keep: true });
    },
  });
})();
