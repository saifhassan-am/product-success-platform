/* Product Success Console screens: the shared runtime. Exposes window.Screens.
   Plain JavaScript, no framework, no build step. Loaded after static-api.js and glossary.js.

   What is in here, in order:
     1. small helpers        esc, h (build an HTML string), storage, state
     2. formatting           num, pct, plural, fmt, ago, shortDate, dayLabel, period labels
     3. data                 api, view (same published JSON the console reads)
     4. link parameters      params, href, setParams
     5. render helpers       HTML-string versions of every PSP.ui component in console/core.js
     6. behaviour            wired once, by delegation: define popovers, tooltips, tabs, table
                             sorting, selects, toasts, drawer, modal, phone menu, role, Live
     7. page lifecycle       Screens.page({ defaults, load, regions, ... })

   Rules for the render helpers:
     * Every helper returns an HTML string, built to the same elements, classes, attributes and
       text as the DOM that console/core.js builds, so the same CSS applies.
     * Text is always passed through esc(). Helpers escape what they are given as text (titles,
       labels, option names). Anything that is HTML (a table cell, a card body, an action) is
       a string you built with other helpers, and must have esc() on every piece of text in it. */
(() => {
  'use strict';

  const Screens = (window.Screens = window.Screens || {});
  const HIDDEN = 'fewer than 10';

  // ------------------------------------------------------------------ 1. small helpers

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** Escape text for HTML (also safe inside a double-quoted attribute). */
  const esc = (value) => String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /** Attributes as a string. null, undefined and false are left out; true is a bare attribute. */
  const attrs = (o) => Object.entries(o || {}).map(([k, v]) => {
    if (v === null || v === undefined || v === false) return '';
    if (v === true) return ` ${k}`;
    if (k === 'class' && v === '') return '';
    return ` ${k}="${esc(v)}"`;
  }).join('');

  /** Build an element as a string: h('div', { class: 'x' }, child, [child, child]). Children are HTML. */
  const h = (tag, a, ...kids) => `<${tag}${attrs(a)}>${kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false).join('')}</${tag}>`;

  /** Put an attribute on the first tag of an HTML string (used to hide one side of a Chart | Table switch). */
  const withAttr = (html, name) => html.replace(/^<([a-z0-9]+)/i, `<$1 ${name}`);

  const store = {
    get(key, fallback) { try { return localStorage.getItem('psp.' + key) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem('psp.' + key, value); } catch { /* storage unavailable */ } },
  };

  const params0 = new URLSearchParams(location.search);
  const BAKING = params0.get('bake') === '1';

  const storedRole = BAKING ? 'support' : store.get('role', 'support');
  const state = {
    role: storedRole === 'pm' ? 'pm' : 'support',
    live: false,
    products: [],
    actor: '',
    baking: BAKING,
  };

  // ------------------------------------------------------------------ 2. formatting

  const browserOnly = () => !!window.PSPStatic;
  const now = () => (browserOnly() && window.PSPStatic.now ? window.PSPStatic.now() : Date.now());

  const num = (n) => (n === null || n === undefined ? 'n/a' : Number(n).toLocaleString());
  const pct = (x, digits = 0) => (x === null || x === undefined ? 'n/a' : `${(x * 100).toFixed(digits)}%`);
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const fmt = {
    HIDDEN,
    count: (n) => (n === null || n === undefined ? HIDDEN : Number(n).toLocaleString()),
    share: (n) => (n === null || n === undefined ? HIDDEN : `${n}%`),
    sites: (n) => (n === null || n === undefined ? `${HIDDEN} sites` : `${Number(n).toLocaleString()} ${n === 1 ? 'site' : 'sites'}`),
    signed: (n) => (n === null || n === undefined ? HIDDEN : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Number(Math.abs(n)).toLocaleString()}`),
    range: (r) => (r && r.value !== null && r.value !== undefined ? `${r.value}% (${r.low} to ${r.high}%)` : null),
  };

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

  function ago(iso) {
    if (!iso) return 'never';
    // Calendar days, so a time late yesterday reads "yesterday", not "today".
    const days = Math.round((startOfDay(new Date(now())) - startOfDay(new Date(iso))) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 14) return `${days}d ago`;
    if (days < 70) return `${Math.round(days / 7)}w ago`;
    return `${Math.round(days / 30)}mo ago`;
  }

  function shortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const sameYear = d.getFullYear() === new Date(now()).getFullYear();
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  }

  /** "Nov 3" for a date-only or date-time string, in UTC so the day never shifts. */
  const dayLabel = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

  /** "Last 4 weeks" ... "Last 12 months", the same words the server uses. */
  const periodLabel = (weeks) => (Number(weeks) === 52 ? 'Last 12 months' : `Last ${weeks} weeks`);
  /** "last 12 weeks", for column headers and sentences. */
  const periodShort = (weeks) => periodLabel(weeks).replace(/^L/, 'l');
  /** "Sep 1 to Nov 22", with years when the span crosses one. */
  const spanLabel = (from, to) => {
    const y = (iso) => String(iso).slice(0, 4);
    const day = (iso, withYear) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
    const cross = y(from) !== y(to);
    return `${day(from, cross)} to ${day(to, cross)}`;
  };

  // ------------------------------------------------------------------ 3. data

  /** One API call, answered by static-api.js in the browser (or the PHP server if there is no PSPStatic). */
  async function api(path, options = {}) {
    if (browserOnly()) return window.PSPStatic.request(path, options, state.role);
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'X-Demo-Role': state.role, ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  const viewCache = new Map();
  /** Load a published view bundle. Empty and missing parameters are left out. Answers are cached per link. */
  function view(name, query = {}, { fresh = false } = {}) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query || {})) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
    const path = `/api/v1/console/views/${encodeURIComponent(name)}${q.toString() ? `?${q}` : ''}`;
    if (fresh) viewCache.delete(path);
    if (!viewCache.has(path)) viewCache.set(path, api(path).catch((e) => { viewCache.delete(path); throw e; }));
    return viewCache.get(path);
  }

  // ------------------------------------------------------------------ products and scope

  const FALLBACK_PRODUCTS = [{ code: 'tl', name: 'Thrive Leads' }, { code: 'ta', name: 'Thrive Apprentice' }, { code: 'tqb', name: 'Thrive Quiz Builder' }];
  const productName = (code) => (code === 'all' ? 'All products' : (state.products.find((p) => p.code === code) || { name: code }).name);
  const productCodes = () => state.products.map((p) => p.code);

  /** One remembered scope (psp.scope) and the last single product (psp.product). A link always wins. */
  const scope = {
    get() { const s = store.get('scope', 'all'); return s === 'all' || productCodes().includes(s) ? s : 'all'; },
    lastProduct() { const p = store.get('product', ''); return productCodes().includes(p) ? p : productCodes()[0] || 'tl'; },
    set(code) {
      if (code !== 'all' && !productCodes().includes(code)) return;
      store.set('scope', code);
      if (code !== 'all') store.set('product', code);
    },
    /** Returns { code, fallback }. fallback is true when the page can't show "all" and used the last single product. */
    resolve(params = {}, { allowAll = true, allowed = null } = {}) {
      const valid = (c) => (c === 'all' ? allowAll : productCodes().includes(c) && (!allowed || allowed.includes(c)));
      const wanted = params.product || scope.get();
      if (valid(wanted)) return { code: wanted, fallback: false };
      const last = scope.lastProduct();
      return { code: valid(last) ? last : (allowed || productCodes())[0], fallback: true };
    },
  };

  // ------------------------------------------------------------------ 4. link parameters

  /** The page's link parameters as a plain object (empty values left out, the bake flag removed). */
  function params() {
    const out = {};
    new URLSearchParams(location.search).forEach((v, k) => { if (v !== '' && k !== 'bake') out[k] = v; });
    return out;
  }

  /** A query string ("?a=1&b=2") for an object. Empty and missing values are left out. */
  function query(obj) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(obj || {})) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
    return q.toString() ? `?${q}` : '';
  }

  /** A link to another screen: href('features.html', { product: 'tl', period: 12 }) -> "features.html?product=tl&period=12". */
  const href = (file, obj) => `${file}${query(obj)}`;

  /** Replace or push the page's own link with these parameters, without reloading. Returns the link. */
  function writeLink(obj, { replace = false } = {}) {
    const url = `${location.pathname}${query(obj)}${location.hash}`;
    if (url === `${location.pathname}${location.search}${location.hash}`) return url;
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    return url;
  }

  // ------------------------------------------------------------------ 5. render helpers

  // ---- page header, selects, filter bar, coverage, tabs

  /** crumbs: [{ label, href }]; the last crumb is the current page. */
  const pageHeader = ({ crumbs = [], title, purpose = '', actions = '' } = {}) => h('header', { class: 'page-header' },
    crumbs.length ? h('nav', { 'aria-label': 'Breadcrumb' }, h('ol', { class: 'crumbs' }, crumbs.map((c, i) => h('li', {},
      c.href && i < crumbs.length - 1 ? h('a', { href: c.href }, esc(c.label)) : h('span', { 'aria-current': i === crumbs.length - 1 ? 'page' : null }, esc(c.label)))))) : '',
    h('h1', { tabindex: '-1' }, esc(title)),
    purpose ? h('p', { class: 'page-purpose' }, esc(purpose)) : '',
    actions);

  /**
   * A labelled select. options: [{ value, label, disabled }] or [{ group, options: [...] }].
   * param: the link parameter it sets (adds data-param, so the change is wired for you).
   * replace: the change replaces the current history entry instead of adding one (adds data-replace).
   * inner: true returns only what goes inside the <label class="field">, for a region on a hand-written label.
   */
  const select = ({ label, value = '', options = [], disabled = false, reason = '', note = '', fk = '', grow = false, param = '', replace = false, inner = false } = {}) => {
    const opt = (o) => h('option', { value: o.value, disabled: o.disabled || null, selected: String(o.value) === String(value) || null }, esc(o.label));
    const body = options.map((o) => (o.group ? h('optgroup', { label: o.group }, o.options.map(opt)) : opt(o)));
    const parts = [h('span', {}, esc(label)),
      h('select', { 'data-fk': fk || `sel-${label}`, 'data-param': param || null, 'data-replace': param && replace ? '' : null, disabled: disabled || null }, body),
      disabled && reason ? h('span', { class: 'field-reason' }, esc(reason)) : '',
      note ? h('span', { class: 'field-note' }, esc(note)) : ''];
    return inner ? parts.join('') : h('label', { class: `field${grow ? ' grow' : ''}` }, parts);
  };

  /**
   * The Period control, the same on every dated page. period: { weeks, from, to, options: [{ weeks, label, disabled, reason }] }.
   * Periods with too little data are disabled with the reason.
   */
  const period = ({ period: p, fk = 'filter-period', param = 'period' } = {}) => select({
    label: 'Period', value: String(p.weeks), fk, param,
    options: (p.options || []).map((o) => ({ value: String(o.weeks), label: o.disabled && o.reason ? `${o.label || periodLabel(o.weeks)} (${o.reason})` : (o.label || periodLabel(o.weeks)), disabled: !!o.disabled })),
    note: p.from && p.to ? spanLabel(p.from, p.to) : '',
  });

  /** A group of toggle buttons. param: the link parameter each button sets to its value. */
  const segmented = ({ options = [], value, label = '', param = '' } = {}) => h('div', { class: 'segmented', role: 'group', 'aria-label': label },
    options.map((o) => h('button', { type: 'button', 'data-fk': `seg-${label}-${o.value}`, 'aria-pressed': String(o.value === value), 'data-param': param || null, 'data-value': param ? o.value : null }, esc(o.label))));

  function segmentOptions(seg) {
    const fmtOpt = (o) => ({ value: o.key, label: o.reason ? `${o.label} (${o.reason})` : o.sites !== undefined ? `${o.label} (${fmt.count(o.sites)})` : o.label, disabled: !!o.disabled });
    const list = seg.options || [];
    const grouped = list.length && list[0].options;
    return [{ value: '', label: seg.allLabel || 'All active sites' }, ...(grouped ? list.map((g) => ({ group: g.group, options: g.options.map(fmtOpt) })) : list.map(fmtOpt))];
  }

  /**
   * The whole filter bar as one string. Most screens write the bar by hand and only render the parts that
   * depend on data; use this when the entire bar is a region.
   * product: { value, allowAll, allowed, disabled, reason, fallback }; segment: { value, label, allLabel, options, disabled, reason };
   * extra: HTML strings; actions: { copyLink, exportTable } (booleans: the page supplies the rows, see Screens.page).
   */
  const filterBar = ({ product = null, segment = null, extra = [], actions = {} } = {}) => {
    const parts = [];
    if (product) {
      const allowed = product.allowed || null;
      const options = [
        ...(product.allowAll ? [{ value: 'all', label: 'All products' }] : []),
        ...state.products.filter((p) => !allowed || allowed.includes(p.code)).map((p) => ({ value: p.code, label: p.name })),
      ];
      parts.push(select({ label: 'Product', value: product.value, options, fk: 'filter-product', disabled: product.disabled, reason: product.reason, param: 'product' }));
    }
    if (segment) {
      parts.push(select({ label: segment.label || 'Segment', value: segment.value || '', options: segmentOptions(segment), fk: 'filter-segment', disabled: segment.disabled, reason: segment.reason, param: 'segment' }));
    }
    [].concat(extra).filter(Boolean).forEach((x) => parts.push(x));
    if (actions.copyLink || actions.exportTable) {
      parts.push(h('div', { class: 'filter-actions' },
        actions.copyLink ? h('button', { type: 'button', class: 'btn', 'data-fk': 'copy-link', 'data-action': 'copy-link' }, 'Copy link') : '',
        actions.exportTable ? h('button', { type: 'button', class: 'btn', 'data-fk': 'export-table', 'data-action': 'export' }, 'Export table') : ''));
    }
    if (product && product.fallback) parts.push(h('p', { class: 'filter-note' }, esc(`Showing ${productName(product.value)}. This page is per product.`)));
    return h('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Filters' }, parts);
  };

  /** The "Based on about N sites" line with "Who's in the data". id must be unique on the page. */
  const coverage = (c, { note = '', id = 'coverage-funnel' } = {}) => {
    if (!c) return '';
    const consent = c.consent;
    const skew = c.skew || 'Opted-in sites run newer PHP and update faster than the rest, so read these as a best case.';
    const funnel = h('div', { class: 'coverage-funnel', id, hidden: true },
      consent ? h('p', {}, esc(`Of about ${fmt.count(consent.asked)} sites asked, ${consent.anonymous_share}% shared product data, ${consent.identified_share}% chose Help me succeed and ${consent.declined_share}% said no thanks.`)) : '',
      c.help_me_succeed_share !== undefined ? h('p', {}, esc(`${c.help_me_succeed_share}% of the sites in this data chose Help me succeed; the rest share anonymous product data only.`)) : '',
      h('p', {}, esc(c.census ? 'Census numbers are shown where available.' : 'There is no census yet, so every number comes from opted-in sites.')));
    return h('div', { class: 'coverage' },
      h('div', { class: 'coverage-line' },
        h('span', {}, h('strong', {}, esc(`Based on about ${fmt.count(c.sites)} opted-in production sites.`)), esc(` ${skew}`)),
        define('sample'),
        h('button', { type: 'button', class: 'coverage-toggle', 'aria-expanded': 'false', 'aria-controls': id }, "Who's in the data")),
      note ? h('p', {}, esc(note)) : '',
      funnel);
  };

  /**
   * Tabs. tabs: [{ id, label, disabled }]. Clicking one shows its panel and, when param is set, writes ?param=id.
   * Pair each with tabPanel(id, ...). Hide the panels that are not selected.
   */
  const tabs = ({ tabs: list = [], value, label = 'Sections', idPrefix = 'tab', param = '' } = {}) => h('div', { class: 'tabs', role: 'tablist', 'aria-label': label, 'data-param': param || null },
    list.map((t) => h('button', {
      type: 'button', role: 'tab', class: 'tab', id: `${idPrefix}-${t.id}`, 'data-fk': `${idPrefix}-${t.id}`, 'data-value': t.id,
      'aria-selected': String(t.id === value), 'aria-controls': `${idPrefix}-panel-${t.id}`, tabindex: t.id === value ? '0' : '-1', disabled: t.disabled || null,
    }, esc(t.label))));

  const tabPanel = (id, children, { idPrefix = 'tab', hidden = false } = {}) => h('div', { class: 'tab-panel', role: 'tabpanel', id: `${idPrefix}-panel-${id}`, 'aria-labelledby': `${idPrefix}-${id}`, tabindex: '0', hidden: hidden || null }, children);

  // ---- card, tiles

  /** title/question/sub are text. actions and body are HTML. viewAll: { href, label }. define: a glossary key. */
  const card = ({ title, question, sub, actions = '', body = '', viewAll, define: defineKey, id } = {}) => {
    const heading = question || title;
    return h('section', { class: 'card', id: id || null },
      h('div', { class: `card-head${viewAll ? ' is-link' : ''}` },
        h('div', {}, h('h2', { class: 'card-title' }, esc(heading), defineKey ? define(defineKey) : ''), sub ? h('p', { class: 'card-sub' }, esc(sub)) : ''),
        (actions || viewAll) ? h('div', { class: 'card-actions' }, actions, viewAll ? h('a', { class: 'view-all', href: viewAll.href }, esc(`${viewAll.label || 'View all'} →`)) : '') : ''),
      h('div', { class: 'card-body' }, body));
  };

  /** items: [{ label, value, note, define }]. A null value shows "fewer than 10". */
  const tiles = (items = []) => h('div', { class: 'tiles' }, items.map((t) => {
    const hidden = t.value === null || t.value === undefined;
    return h('div', { class: 'tile' },
      h('div', { class: 'tile-label' }, h('span', {}, esc(t.label)), t.define ? define(t.define) : ''),
      h('div', { class: `tile-value${hidden ? ' is-hidden' : ''}` }, esc(hidden ? HIDDEN : String(t.value))),
      t.note ? h('div', { class: 'tile-note' }, esc(t.note)) : '');
  }));

  // ---- bars

  /** A round top for a list's bar scale, so the longest bar fills most of the track. Bars always start at zero. */
  const barScale = (values) => {
    const max = Math.max(1, ...values.filter((v) => v !== null && v !== undefined));
    return Math.min(100, Math.ceil(max / 10) * 10);
  };
  const barWidth = (v, scale) => `${Math.max(0.6, (v / scale) * 100)}%`;

  /** A bar row is a link (href), a button (select, with data attributes), or a plain div. */
  function barRow(o, r, inner, extra) {
    const link = o.href ? o.href(r) : null;
    if (link) return h('a', { class: `bar-row is-select${extra.cls}`, href: link, 'data-tip': extra.tip }, inner);
    if (o.select) return h('button', { type: 'button', class: `bar-row is-select${extra.cls}`, 'data-tip': extra.tip, ...o.select(r) }, inner);
    return h('div', { class: `bar-row${extra.cls}`, 'data-tip': extra.tip }, inner);
  }

  /**
   * Horizontal bars on one scale. Row: { label, share, sites }. Keys can change with shareKey and countKey.
   * Options: other, label(r), sub(r) text, subHtml(r) html, badge(r), unit, href(r), select(r) -> data attributes for a button row,
   * scale, shareKey, countKey.
   */
  const barList = (rows, o = {}) => {
    const sk = o.shareKey || 'share', ck = o.countKey || 'sites', unit = o.unit || 'sites';
    const labelOf = o.label || ((r) => r.label);
    const scale = o.scale || barScale([...rows.map((r) => r[sk]), o.other ? o.other[sk] : null]);
    const build = (r, isOther) => {
      const share = r[sk];
      const hidden = share === null || share === undefined;
      const badgeText = !isOther && o.badge ? o.badge(r) : null;
      const sub = !isOther && o.sub ? o.sub(r) : null;
      const subHtml = !isOther && o.subHtml ? o.subHtml(r) : null;
      const name = isOther ? r.label : labelOf(r);
      const inner = [
        h('div', { class: 'bar-name' }, h('span', {}, esc(name)), badgeText ? h('span', { class: 'badge' }, esc(badgeText)) : '', subHtml || (sub ? h('span', { class: 'bar-sub' }, esc(sub)) : '')),
        h('div', { class: 'bar-track', 'aria-hidden': 'true' }, hidden ? '' : h('div', { class: `bar-fill${isOther ? ' is-other' : ''}`, style: `width: ${barWidth(share, scale)}` })),
        h('div', { class: 'bar-value' }, esc(hidden ? HIDDEN : `${share}%`), hidden || r[ck] === null || r[ck] === undefined ? '' : h('small', {}, esc(fmt.count(r[ck])))),
      ];
      const cls = `${hidden ? ' is-hidden' : ''}${isOther ? ' is-other' : ''}`;
      const tip = hidden ? null : JSON.stringify([`${share}%`, `${name}: ${fmt.count(r[ck])} ${unit}`]);
      return h('li', {}, barRow(isOther ? {} : o, r, inner, { cls, tip }));
    };
    const items = rows.map((r) => build(r, false));
    if (o.other) items.push(build(o.other, true));
    return h('ul', { class: 'bars' }, items);
  };

  /**
   * Two-tone bars: the light bar is "set up", the dark bar inside it is "in use".
   * Row: { label, outer, inner, note, sub, tip: [lines], href }. Shares are whole percents or null.
   * Options: scale, outerLabel, innerLabel, legend (default true), href(r), select(r).
   */
  const nestedBars = (rows, o = {}) => {
    const outerLabel = o.outerLabel || 'Set up', innerLabel = o.innerLabel || 'In use';
    const scale = o.scale || barScale(rows.map((r) => r.outer));
    const items = rows.map((r) => {
      const hidden = r.outer === null || r.outer === undefined;
      const note = r.note !== undefined ? r.note : hidden ? '' : r.inner === null || r.inner === undefined ? `${innerLabel.toLowerCase()}: ${HIDDEN}` : `${r.inner}% ${innerLabel.toLowerCase()}`;
      const inner = [
        h('div', { class: 'bar-name' }, h('span', {}, esc(r.label)), r.sub ? h('span', { class: 'bar-sub' }, esc(r.sub)) : ''),
        h('div', { class: 'bar-track', 'aria-hidden': 'true' },
          hidden ? '' : h('div', { class: 'bar-fill outer', style: `width: ${barWidth(r.outer, scale)}` }),
          hidden || r.inner === null || r.inner === undefined ? '' : h('div', { class: 'bar-fill inner', style: `width: ${barWidth(r.inner, scale)}` })),
        h('div', { class: 'bar-value' }, esc(hidden ? HIDDEN : `${r.outer}%`), note ? h('small', {}, esc(note)) : ''),
      ];
      const tip = hidden ? null : JSON.stringify(r.tip && r.tip.length ? r.tip : [`${r.label}`, `${outerLabel}: ${r.outer}%`]);
      const rowOpts = { href: r.href ? () => r.href : o.href, select: o.select };
      return h('li', {}, barRow(rowOpts, r, inner, { cls: hidden ? ' is-hidden' : '', tip }));
    });
    return h('div', { class: 'stack' },
      o.legend === false ? '' : h('div', { class: 'legend', 'aria-hidden': 'true' }, h('span', {}, h('i', { class: 'key outer' }), esc(outerLabel)), h('span', {}, h('i', { class: 'key inner' }), esc(innerLabel))),
      h('ul', { class: 'bars' }, items));
  };

  // ---- table

  const isEmpty = (v) => v === null || v === undefined || v === '';

  /** Compare two sort values the way the console does: numbers numerically, text by locale with numbers inside it. */
  const compareValues = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }));

  /** Empty values sort last in both directions; ties keep their first order. */
  function sortRows(rows, cols, sort) {
    const col = cols.find((c) => c.key === sort.key);
    if (!col || !col.sort) return rows;
    const val = (r) => (typeof col.sort === 'function' ? col.sort(r) : r[col.key]);
    const dir = sort.dir === 'asc' ? 1 : -1;
    return rows.map((r, i) => ({ r, i, v: val(r) })).sort((a, b) => {
      if (isEmpty(a.v)) return isEmpty(b.v) ? a.i - b.i : 1;
      if (isEmpty(b.v)) return -1;
      return compareValues(a.v, b.v) * dir || a.i - b.i;
    }).map((x) => x.r);
  }

  /**
   * Sortable table. columns: [{ key, label, numeric, sort: true | fn(row), render(row, i) -> HTML, define }].
   * Options: rows, sort { key, dir } (the first order), footer (object by column key, or array; HTML), caption, empty,
   * rowHeader (default true: the first column is the row header), rowHref(row) (the first cell becomes a link and the
   * whole row clickable), rowAttrs(row) -> attributes for the row, onRowClick: true (rows are focusable and send a
   * "screens:activate" event; set rowAttrs to say which row).
   * Sortable columns put each cell's sort value in data-sort, so the page sorts the table in the DOM with no code.
   */
  const table = (o) => {
    const cols = o.columns;
    const sort = o.sort ? { ...o.sort } : null;
    const clickable = !!(o.onRowClick || o.rowHref);
    const rowHeader = o.rowHeader !== false;
    const wrapClass = `table-wrap${o.footer ? ' has-foot' : ''}${clickable ? ' has-click' : ''}`;
    if (!o.rows || !o.rows.length) return h('div', { class: wrapClass }, empty(o.empty || 'Nothing to show yet.'));
    const rows = sort ? sortRows(o.rows, cols, sort) : o.rows;

    const sortValue = (c, r) => (typeof c.sort === 'function' ? c.sort(r) : r[c.key]);
    const head = h('tr', {}, cols.map((c) => {
      const active = !!sort && sort.key === c.key;
      let type = null;
      if (c.sort) type = o.rows.map((r) => sortValue(c, r)).filter((v) => !isEmpty(v)).every((v) => typeof v === 'number') ? 'number' : 'text';
      const label = c.sort
        ? h('button', { type: 'button', class: `sort${active ? ' active' : ''}`, 'data-fk': `sort-${c.key}` }, esc(c.label), h('span', { class: 'sort-mark', 'aria-hidden': 'true' }, active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'))
        : h('span', {}, esc(c.label));
      return h('th', { scope: 'col', class: c.numeric ? 'num' : '', 'aria-sort': c.sort ? (active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : null, 'data-sort-type': type },
        h('span', { class: 'th-inner' }, label, c.define ? define(c.define) : ''));
    }));
    const body = rows.map((r, i) => {
      const link = o.rowHref ? o.rowHref(r) : null;
      const cells = cols.map((c, ci) => {
        const v = c.render ? c.render(r, i) : esc(r[c.key]);
        let content = isEmpty(v) ? h('span', { class: 'cell-empty' }, 'n/a') : v;
        if (ci === 0 && link) content = h('a', { class: 'row-link', href: link }, content);
        const sv = c.sort ? sortValue(c, r) : null;
        return h(ci === 0 && rowHeader ? 'th' : 'td', { class: c.numeric ? 'num' : '', scope: ci === 0 && rowHeader ? 'row' : null, 'data-sort': c.sort && !isEmpty(sv) ? sv : null }, content);
      });
      return h('tr', { class: clickable ? 'is-click' : '', tabindex: clickable && !link ? '0' : null, ...(o.rowAttrs ? o.rowAttrs(r) : {}) }, cells);
    });
    let foot = '';
    if (o.footer) {
      const get = (c, i) => (Array.isArray(o.footer) ? o.footer[i] : o.footer[c.key]);
      foot = h('tfoot', {}, h('tr', {}, cols.map((c, i) => h(i === 0 ? 'th' : 'td', { class: c.numeric ? 'num' : '', scope: i === 0 ? 'row' : null }, get(c, i) || ''))));
    }
    return h('div', { class: wrapClass }, h('table', {}, o.caption ? h('caption', { class: 'sr-only' }, esc(o.caption)) : '', h('thead', {}, head), h('tbody', {}, body), foot));
  };

  // ---- charts
  //
  // A chart is a host element carrying its data in data-chart (JSON) and holding an SVG. The SVG is
  // drawn at the host's real width and drawn again when that changes, so chart text stays at 12px on
  // any screen. The data in the attribute also drives the hover tooltips (see the behaviour section).

  const niceMax = (v) => {
    if (v <= 0) return 10;
    const p = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v);
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  const BAKE_WIDTH = 720; // charts in baked markup are drawn at this width, then redrawn to fit on load

  /** The host: <div class="chart" data-chart="line|columns" data-spec="..."> with the first drawing inside. */
  function chartHost(kind, spec) {
    const draw = kind === 'line' ? drawLine : drawColumns;
    return h('div', { class: 'chart', 'data-chart': kind, 'data-spec': JSON.stringify(spec) }, draw(spec, BAKE_WIDTH));
  }

  const legendKey = (cls, text) => h('span', {}, h('i', { class: `key ${cls}` }), esc(text));

  /** Line geometry for a drawing width. Shared by the drawing and the hover code. */
  const lineGeom = (W, spec) => {
    const narrow = W < 560;
    const H = narrow ? 220 : 250, m = { l: 44, r: narrow ? 12 : 124, t: 14, b: 32 };
    return {
      narrow, H, m,
      x: (v) => m.l + (Math.min(v, spec.xMax) / spec.xMax) * (W - m.l - m.r),
      y: (v) => m.t + (1 - v / spec.yMax) * (H - m.t - m.b),
    };
  };

  function drawLine(spec, W) {
    const { narrow, H, m, x, y } = lineGeom(W, spec);
    const svg = [];
    spec.yTicks.forEach(([t, label]) => {
      svg.push(`<line x1="${m.l}" x2="${r2(W - m.r)}" y1="${r2(y(t))}" y2="${r2(y(t))}" class="${t === 0 ? 'baseline' : 'gridline'}"></line>`);
      svg.push(`<text x="${m.l - 8}" y="${r2(y(t) + 4)}" text-anchor="end">${esc(label)}</text>`);
    });
    spec.xTicks.forEach(([t, label]) => svg.push(`<text x="${r2(x(t))}" y="${H - 10}" text-anchor="middle">${esc(label)}</text>`));
    const labels = [];
    spec.series.forEach((s, i) => {
      const pts = s.points.filter((p) => p.x <= spec.xMax);
      if (pts.length < 2) return;
      svg.push(`<path d="${pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ')}" class="series s${i + 1}" fill="none"></path>`);
      const last = pts[pts.length - 1];
      svg.push(`<circle cx="${r2(x(last.x))}" cy="${r2(y(last.y))}" r="4" class="end s${i + 1}${last.live ? ' live' : ''}"></circle>`);
      labels.push({ y: y(last.y), x: x(last.x), text: `${s.name}  ${last.yt}` });
    });
    if (!narrow) {
      labels.sort((a, b) => a.y - b.y);
      for (let k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 15) labels[k].y = labels[k - 1].y + 15;
      labels.forEach((l) => svg.push(`<text x="${r2(l.x + 9)}" y="${r2(l.y + 4)}" class="series-label">${esc(l.text)}</text>`));
    }
    svg.push(`<line y1="${m.t}" y2="${H - m.b}" class="crosshair" visibility="hidden"></line>`);
    svg.push(`<rect x="${m.l}" y="${m.t}" width="${r2(W - m.l - m.r)}" height="${H - m.t - m.b}" fill="transparent" data-hit="line"></rect>`);
    const label = spec.aria || `Line chart of ${spec.series.map((s) => s.name).join(', ')}. The table view has every number.`;
    const legend = spec.series.length > 1 || spec.legendAlways
      ? h('div', { class: 'legend' }, spec.series.map((s, i) => legendKey(`s${i + 1}`, s.legend || s.name)))
      : '';
    return h('div', { class: 'chart' }, legend,
      `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${svg.join('')}</svg>`,
      spec.note ? h('p', { class: 'chart-note' }, esc(spec.note)) : '');
  }

  /**
   * Line chart: up to three series in fixed order, direct labels at the line ends, a crosshair tooltip.
   * series: [{ name, points: [{ x, y, live, noTip }] }]. Options: xMax, yMax (100), yTicks, xTicks, yFormat, xFormat,
   * tipTitle(x), ariaLabel, legendLabel(series), legendAlways, note.
   */
  const lineChart = (o) => {
    const yFmt = o.yFormat || ((v) => `${v}%`);
    const xFmt = o.xFormat || ((x) => String(x));
    const alive = (p) => p.y !== null && p.y !== undefined;
    const series = o.series.filter((s) => s.points.some(alive));
    const xTicks = o.xTicks || Array.from({ length: Math.floor(o.xMax / 2) + 1 }, (_, i) => i * 2);
    return chartHost('line', {
      series: series.map((s) => ({
        name: s.name,
        legend: o.legendLabel ? o.legendLabel(s) : s.name,
        points: s.points.filter(alive).map((p) => ({ x: p.x, y: p.y, yt: yFmt(p.y), tt: o.tipTitle ? o.tipTitle(p.x) : xFmt(p.x), live: !!p.live, noTip: !!p.noTip })),
      })),
      xMax: o.xMax, yMax: o.yMax || 100,
      yTicks: (o.yTicks || [0, 25, 50, 75, 100]).map((t) => [t, yFmt(t)]),
      xTicks: xTicks.map((t) => [t, xFmt(t)]),
      aria: o.ariaLabel || '', note: o.note || '', legendAlways: !!o.legendAlways,
    });
  };

  /** Table view for lineChart: one row per point. Options: series, caption, seriesHeader, xHeader, yHeader, xFormat, yFormat. */
  const lineChartTable = (o) => table({
    caption: o.caption || 'Chart data',
    rowHeader: false,
    columns: [
      { key: 'series', label: o.seriesHeader || 'Series' },
      { key: 'x', label: o.xHeader || 'X', numeric: true },
      { key: 'y', label: o.yHeader || 'Value', numeric: true },
    ],
    rows: o.series.flatMap((s) => s.points.filter((p) => !p.noTip).map((p) => ({
      series: esc(s.name),
      x: esc((o.xFormat || String)(p.x) + (p.live ? ' (today)' : '')),
      y: esc(p.y === null || p.y === undefined ? HIDDEN : (o.yFormat || ((v) => `${v}%`))(p.y)),
    }))),
  });

  function drawColumns(spec, W) {
    const cols = spec.columns;
    const narrow = W < 560;
    const H = narrow ? 240 : 280, m = { l: 44, r: narrow ? 12 : 84, t: 26, b: 30 };
    const plotW = W - m.l - m.r, half = (H - m.t - m.b) / 2, zero = m.t + half;
    const top = niceMax(Math.max(10, ...cols.flatMap((c) => [c.up || 0, c.down || 0])));
    const band = plotW / Math.max(1, cols.length);
    const barW = Math.max(3, Math.min(26, band * 0.62));
    const cx = (i) => m.l + band * (i + 0.5);
    const hgt = (v) => (v / top) * half;
    const svg = [];
    for (const f of [1, 0.5, 0, -0.5, -1]) {
      const yy = zero - f * half;
      svg.push(`<line x1="${m.l}" x2="${r2(W - m.r)}" y1="${r2(yy)}" y2="${r2(yy)}" class="${f === 0 ? 'baseline' : 'gridline'}"></line>`);
      svg.push(`<text x="${m.l - 8}" y="${r2(yy + 4)}" text-anchor="end">${esc(num(Math.abs(f) * top))}</text>`);
    }
    const every = Math.ceil(cols.length / Math.max(3, Math.floor(plotW / 70)));
    cols.forEach((c, i) => { if (i % every === 0) svg.push(`<text x="${r2(cx(i))}" y="${H - 10}" text-anchor="middle">${esc(c.label)}</text>`); });
    // Rounded only at the data end, square on the zero line.
    const bar = (x0, y0, len, dir) => {
      const r = Math.min(4, len, barW / 2), e = y0 + dir * len;
      return `M${r2(x0)},${r2(y0)} V${r2(e - dir * r)} Q${r2(x0)},${r2(e)} ${r2(x0 + r)},${r2(e)} H${r2(x0 + barW - r)} Q${r2(x0 + barW)},${r2(e)} ${r2(x0 + barW)},${r2(e - dir * r)} V${r2(y0)} Z`;
    };
    svg.push(`<rect y="${m.t}" height="${H - m.t - m.b}" width="${r2(band)}" class="col-hover" visibility="hidden"></rect>`);
    cols.forEach((c, i) => {
      const x0 = cx(i) - barW / 2;
      if (c.up) svg.push(`<path d="${bar(x0, zero - 1, Math.max(1, hgt(c.up) - 1), -1)}" class="col s1"></path>`);
      if (c.down) svg.push(`<path d="${bar(x0, zero + 1, Math.max(1, hgt(c.down) - 1), 1)}" class="col s2"></path>`);
    });
    let lastLabelX = -99;
    (spec.markers || []).forEach((mk) => {
      const x0 = m.l + mk.at * band;
      if (x0 < m.l || x0 > W - m.r) return;
      svg.push(`<line x1="${r2(x0)}" x2="${r2(x0)}" y1="${m.t - 4}" y2="${H - m.b}" class="release-line"></line>`);
      if (x0 - lastLabelX > 34) { svg.push(`<text x="${r2(x0)}" y="${m.t - 9}" class="release-label">${esc(mk.label)}</text>`); lastLabelX = x0; }
    });
    if (!narrow) {
      svg.push(`<text x="${r2(W - m.r + 8)}" y="${r2(zero - 8)}" class="series-label">${esc(spec.upLabel)}</text>`);
      svg.push(`<text x="${r2(W - m.r + 8)}" y="${r2(zero + 17)}" class="series-label">${esc(spec.downLabel)}</text>`);
    }
    cols.forEach((c, i) => svg.push(`<rect x="${r2(m.l + band * i)}" y="${m.t}" width="${r2(band)}" height="${H - m.t - m.b}" fill="transparent" data-hit="col" data-i="${i}"></rect>`));
    const label = spec.aria || `${spec.upLabel} above the line and ${spec.downLabel} below, by column. The table view has every number.`;
    const legend = h('div', { class: 'legend' }, legendKey('s1', spec.upLabel), legendKey('s2', spec.downLabel), (spec.markers || []).length ? legendKey('release', spec.markerLegend || 'Release') : '');
    return h('div', { class: 'chart' }, legend, `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${svg.join('')}</svg>`);
  }

  /**
   * Mirrored columns on one axis: "up" above the line, "down" below, the same scale both ways.
   * columns: [{ label, up, down, tipTitle, tipLines: [string] }]. Options: markers [{ at, label }] (at is a column
   * position, fractions allowed), upLabel, downLabel, ariaLabel, markerLegend.
   */
  const columnChart = (o) => chartHost('columns', {
    columns: o.columns.map((c) => ({ label: c.label, up: c.up || 0, down: c.down || 0, tt: c.tipTitle || c.label, tl: c.tipLines || [] })),
    markers: o.markers || [], upLabel: o.upLabel || 'Up', downLabel: o.downLabel || 'Down', aria: o.ariaLabel || '', markerLegend: o.markerLegend || '',
  });

  /** Table view for columnChart: label, up, down. */
  const columnChartTable = (o) => table({
    caption: o.caption || 'Chart data',
    rowHeader: false,
    columns: [{ key: 'label', label: o.labelHeader || 'Column' }, { key: 'up', label: o.upLabel || 'Up', numeric: true }, { key: 'down', label: o.downLabel || 'Down', numeric: true }],
    rows: o.columns.map((c) => ({ label: esc(c.tipTitle || c.label), up: esc(fmt.count(c.up)), down: esc(fmt.count(c.down)) })),
  });

  /** A Chart | Table switch. Pass both views as HTML; the table is the accessible view of the chart. */
  const withTable = (chartHtml, tableHtml, { value = 'chart', label = 'Show as' } = {}) => h('div', { class: 'view-toggle' },
    h('div', { class: 'view-toggle-bar' }, h('div', { class: 'segmented', role: 'group', 'aria-label': label },
      ['chart', 'table'].map((v) => h('button', { type: 'button', 'data-vt': v, 'data-fk': `vt-${v}`, 'aria-pressed': String(v === value) }, v === 'chart' ? 'Chart' : 'Table')))),
    value === 'chart' ? chartHtml : withAttr(chartHtml, 'hidden'),
    value === 'table' ? tableHtml : withAttr(tableHtml, 'hidden'));

  /** Adoption curves (releases). curves: [{ release, released_at, points: [{ weeks, share, live }] }]. */
  const curveSeries = (curves) => curves.map((c) => ({ name: c.release, points: c.points.map((p) => ({ x: p.weeks, y: p.share, live: p.live, noTip: p.weeks <= 0 })) }));
  const adoptionChart = (curves, { maxWeeks = 8 } = {}) => lineChart({
    series: curveSeries(curves), xMax: maxWeeks, xTicks: Array.from({ length: Math.floor(maxWeeks / 2) + 1 }, (_, i) => i * 2),
    xFormat: (w) => (w === 0 ? 'Release' : `${w} wk`), tipTitle: (w) => `${Number(w).toFixed(1)} weeks after release`,
    legendLabel: (s) => { const c = curves.find((k) => k.release === s.name); return c && c.released_at ? `${s.name}, released ${shortDate(c.released_at)}` : s.name; },
    ariaLabel: `Adoption of ${curves.map((c) => c.release).join(', ')} by weeks since release. The table view has every number.`,
    note: 'The last point on each line is today, part way through the week.',
  });
  const adoptionTable = (curves) => lineChartTable({
    series: curveSeries(curves), caption: 'Adoption by weeks since release', seriesHeader: 'Release', xHeader: 'Weeks since release', yHeader: 'On this release or newer', xFormat: (w) => Number(w).toFixed(1),
  });

  /** Weekly activations chart (Activations page). b is the activations bundle: { series, markers, product, weeks }. */
  const activationsChart = (b) => {
    const series = b.series;
    if (!series.length) return empty('No weeks to show yet.');
    const firstDay = Date.parse(`${series[0].start}T00:00:00Z`);
    return columnChart({
      columns: series.map((w) => ({
        label: dayLabel(w.start), up: w.activated, down: w.deactivated, tipTitle: `Week of ${dayLabel(w.start)}`,
        tipLines: [`Activated: ${fmt.count(w.activated)}`, `${fmt.count(w.first_seen)} first seen, ${fmt.count(w.came_back)} came back`, `Deactivated: ${fmt.count(w.deactivated)}`, `Net change: ${fmt.signed(w.net)}`,
          ...b.markers.filter((mk) => mk.week === w.week).map((mk) => `Released: ${mk.version}`)],
      })),
      markers: b.markers.map((mk) => ({ at: (Date.parse(mk.released_at) - firstDay) / (7 * 86400000), label: mk.version })),
      upLabel: 'Activated', downLabel: 'Deactivated',
      ariaLabel: `Activations and deactivations each week for ${b.product.name}, the last ${b.weeks} weeks. The table view has every number.`,
    });
  };
  const activationsTable = (b) => table({
    caption: 'Activations by week',
    rowHeader: true,
    columns: [
      { key: 'week', label: 'Week', render: (w) => esc(`Week of ${dayLabel(w.start)}`) },
      { key: 'activated', label: 'Activated', numeric: true, define: 'activated', render: (w) => esc(fmt.count(w.activated)) },
      { key: 'first_seen', label: 'First seen', numeric: true, define: 'first_seen', render: (w) => esc(fmt.count(w.first_seen)) },
      { key: 'came_back', label: 'Came back', numeric: true, define: 'came_back', render: (w) => esc(fmt.count(w.came_back)) },
      { key: 'deactivated', label: 'Deactivated', numeric: true, define: 'deactivated', render: (w) => esc(fmt.count(w.deactivated)) },
      { key: 'net', label: 'Net change', numeric: true, define: 'net_change', render: (w) => esc(fmt.signed(w.net)) },
    ],
    rows: b.series,
  });

  // ---- define button, states, status, badge, callout

  /** A small "How is this counted?" button. Opens the glossary text in place; Esc closes. '' for an unknown key. */
  const define = (key) => {
    const g = (window.PSP_GLOSSARY || {})[key];
    if (!g) { if (window.console) console.warn(`Screens.define: no glossary entry for "${key}"`); return ''; }
    return h('button', { type: 'button', class: 'define-btn', 'data-define': key, 'aria-label': `How is "${g.term}" counted?`, 'aria-expanded': 'false', 'aria-haspopup': 'dialog', title: 'How is this counted?' }, '?');
  };

  const empty = (text, { title = '' } = {}) => h('div', { class: 'state' }, h('span', { class: 'state-icon', 'aria-hidden': 'true' }, 'i'), title ? h('strong', {}, esc(title)) : '', h('p', {}, esc(text)));
  const notEnough = (text = 'A rate needs 100 sites in the group.') => h('div', { class: 'state' }, h('span', { class: 'state-icon', 'aria-hidden': 'true' }, '…'), h('strong', {}, 'Not enough data yet'), text ? h('p', {}, esc(text)) : '');
  const errorState = (message, { retry = false } = {}) => h('div', { class: 'state is-error', role: 'alert' }, h('span', { class: 'state-icon', 'aria-hidden': 'true' }, '!'), h('strong', {}, "That didn't load"), h('p', {}, esc(message)), retry ? h('button', { type: 'button', class: 'btn', 'data-action': 'retry' }, 'Try again') : '');
  const skeleton = () => h('div', { class: 'skeleton', 'data-skeleton': true, 'aria-label': 'Loading', role: 'status' }, h('i'), h('i'), h('i'), h('i'));

  const STATUS = { good: '✓', warning: '!', serious: '‖', critical: '×', neutral: '?' };
  const STATUS_ALIAS = { supported: 'good', active: 'good', security: 'warning', slipping: 'warning', eol: 'critical', uninstalled: 'critical', deactivated: 'serious', quiet: 'neutral', unknown: 'neutral' };
  const STATUS_ICON = { quiet: '…' };
  /** Status dot with an icon and a label. Keys: good, warning, serious, critical, neutral, and the aliases supported, active, security, slipping, eol, deactivated, quiet, uninstalled, unknown. */
  const status = (statusKey, label) => {
    const key = STATUS[statusKey] ? statusKey : STATUS_ALIAS[statusKey] || 'neutral';
    return h('span', { class: `status status-${key}` }, h('span', { class: 'status-icon', 'aria-hidden': 'true' }, STATUS_ICON[statusKey] || STATUS[key]), esc(label));
  };

  const badge = (text, kind = '') => h('span', { class: `badge${kind ? ` ${kind}` : ''}` }, esc(text));

  /** A line that asks for a decision. { text, href, linkLabel, quiet }. */
  const callout = ({ text, href: link, linkLabel = 'See why →', quiet = false } = {}) => h('div', { class: `callout${quiet ? ' is-quiet' : ''}` }, h('span', { class: 'callout-text' }, esc(text)), link ? h('a', { href: link }, esc(linkLabel)) : '');

  // ---- toast, export, copy link (these act on the page, so they build DOM)

  /** toast(message, kind, { action: { label, onClick }, duration }). kind is '' or 'error'. Returns the node. */
  function toast(message, kind = '', opts = {}) {
    const host = $('#toasts');
    const node = document.createElement('div');
    node.className = `toast ${kind}`;
    const text = document.createElement('span');
    text.textContent = message;
    node.append(text);
    if (opts.action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = opts.action.label;
      b.addEventListener('click', () => { node.remove(); opts.action.onClick(); });
      node.append(b);
    }
    if (host) host.append(node);
    setTimeout(() => node.remove(), opts.duration || (kind === 'error' ? 6000 : 3500));
    return node;
  }

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  /** Download a CSV of what the table shows. columns: [{ key, label, value(row) }]. */
  function exportCsv(filename, columns, rows) {
    const lines = [columns.map((c) => csvCell(c.label)).join(',')];
    rows.forEach((r) => lines.push(columns.map((c) => csvCell(c.value ? c.value(r) : r[c.key])).join(',')));
    const blob = new Blob([`﻿${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.`);
  }

  async function copyLink() {
    const link = location.href;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const t = document.createElement('textarea');
      t.setAttribute('aria-hidden', 'true');
      t.style.cssText = 'position:fixed;opacity:0';
      t.value = link;
      document.body.append(t);
      t.select();
      try { document.execCommand('copy'); } catch { /* nothing more to try */ }
      t.remove();
    }
    toast('Link copied');
  }

  /** Fade only this node while the promise runs; never blank it. Returns the promise's result. */
  async function loading(node, promise) {
    const timer = setTimeout(() => { node.classList.add('is-loading'); node.setAttribute('aria-busy', 'true'); }, 120);
    try { return await promise; } finally { clearTimeout(timer); node.classList.remove('is-loading'); node.removeAttribute('aria-busy'); }
  }

  // ------------------------------------------------------------------ 6. behaviour

  // ---- tooltip

  const tipEl = () => $('#tooltip');
  function placeTip(x, y) {
    const tip = tipEl();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2))}px`;
    tip.style.top = `${Math.max(8, y - tip.offsetHeight - 12)}px`;
  }
  /** Show the shared tooltip at a pointer position. lines: text; the first is bold. */
  function tipShow(x, y, lines) {
    const tip = tipEl();
    if (!tip) return;
    tip.replaceChildren(...lines.filter((l) => l !== null && l !== undefined).map((l, i) => {
      const n = document.createElement(i ? 'div' : 'strong');
      n.textContent = String(l);
      return n;
    }));
    tip.hidden = false;
    placeTip(x, y);
  }
  function tipHide() { const tip = tipEl(); if (tip) tip.hidden = true; }

  let touchTimer = null;
  /** Tooltip for a bar row (data-tip holds the lines as JSON). */
  function rowTip(node, evt) {
    let lines;
    try { lines = JSON.parse(node.getAttribute('data-tip')); } catch { return; }
    const rect = node.getBoundingClientRect();
    const x = evt && evt.clientX ? evt.clientX : rect.left + rect.width / 2;
    const y = evt && evt.clientY ? evt.clientY : rect.top;
    tipShow(x, y, lines);
    if (evt && evt.pointerType === 'touch') { clearTimeout(touchTimer); touchTimer = setTimeout(tipHide, 2500); }
  }

  // ---- charts: drawing at the real width, and hover

  const specs = new WeakMap();
  const specOf = (host) => {
    const raw = host.getAttribute('data-spec');
    if (!specs.has(host) || specs.get(host).raw !== raw) { try { specs.set(host, { raw, spec: JSON.parse(raw) }); } catch { return null; } }
    return specs.get(host).spec;
  };
  const charts = {
    observer: null,
    /** Draw one chart host at its real width. Hidden hosts (no width yet) keep their drawing until they show. */
    draw(host, force = false) {
      if (state.baking) return;
      const spec = specOf(host);
      if (!spec) return;
      const w = Math.round(host.clientWidth || 0);
      if (!w || (!force && Math.abs(w - (host.__w || 0)) < 8)) return;
      host.__w = w;
      host.innerHTML = (host.getAttribute('data-chart') === 'line' ? drawLine : drawColumns)(spec, w);
    },
    /** Draw every chart under root and keep them drawn as their width changes. Call after rendering. */
    refresh(root = document) {
      if (state.baking) return;
      if (!charts.observer && typeof ResizeObserver !== 'undefined') charts.observer = new ResizeObserver((es) => es.forEach((e) => charts.draw(e.target)));
      $$('[data-chart]', root).forEach((host) => { charts.draw(host, true); if (charts.observer) charts.observer.observe(host); });
    },
  };

  function chartHover(evt) {
    const hit = evt.target.closest ? evt.target.closest('[data-hit]') : null;
    if (!hit) return false;
    const host = hit.closest('[data-chart]');
    const spec = host && specOf(host);
    if (!spec) return false;
    const svg = hit.closest('svg');
    const W = svg.viewBox.baseVal.width;
    const box = svg.getBoundingClientRect();
    if (hit.getAttribute('data-hit') === 'line') {
      const { m, x } = lineGeom(W, spec);
      const cross = $('.crosshair', svg);
      const px = ((evt.clientX - box.left) / (box.width || W)) * W;
      const xv = Math.max(0, Math.min(spec.xMax, ((px - m.l) / (W - m.l - m.r)) * spec.xMax));
      const tol = spec.xMax / 12;
      const near = spec.series.map((s) => {
        const p = s.points.filter((q) => !q.noTip).reduce((b, q) => (!b || Math.abs(q.x - xv) < Math.abs(b.x - xv) ? q : b), null);
        return p && Math.abs(p.x - xv) < tol ? { s, p } : null;
      }).filter(Boolean);
      if (!near.length) { cross.setAttribute('visibility', 'hidden'); tipHide(); return true; }
      cross.setAttribute('x1', x(near[0].p.x)); cross.setAttribute('x2', x(near[0].p.x)); cross.setAttribute('visibility', 'visible');
      tipShow(evt.clientX + 12, evt.clientY, [near[0].p.tt, ...near.map((n) => `${n.s.name}: ${n.p.yt}${n.p.live ? ' (today)' : ''}`)]);
    } else {
      const i = Number(hit.getAttribute('data-i'));
      const c = spec.columns[i];
      const hover = $('.col-hover', svg);
      hover.setAttribute('x', hit.getAttribute('x'));
      hover.setAttribute('visibility', 'visible');
      tipShow(evt.clientX + 12, evt.clientY, [c.tt, ...c.tl]);
    }
    return true;
  }
  function chartLeave(svg) {
    const cross = $('.crosshair', svg), hover = $('.col-hover', svg);
    if (cross) cross.setAttribute('visibility', 'hidden');
    if (hover) hover.setAttribute('visibility', 'hidden');
    tipHide();
  }

  // ---- define popover

  let openPop = null; // { btn, pop, off }
  function closePop(restore = false) {
    if (!openPop) return;
    const { btn, pop, off } = openPop;
    openPop = null;
    pop.remove();
    off();
    btn.setAttribute('aria-expanded', 'false');
    if (restore) btn.focus();
  }
  function togglePop(btn) {
    if (openPop && openPop.btn === btn) { closePop(true); return; }
    closePop();
    const g = (window.PSP_GLOSSARY || {})[btn.getAttribute('data-define')];
    if (!g) return;
    const pop = document.createElement('div');
    pop.className = 'popover';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', g.term);
    pop.innerHTML = `<div class="popover-title">${esc(g.term)}</div><div class="popover-text">${esc(g.text)}</div>`;
    document.body.append(pop);
    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth, hgt = pop.offsetHeight;
    pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    const below = r.bottom + 8 + hgt < window.innerHeight || r.top - 8 - hgt < 0;
    pop.style.top = `${below ? r.bottom + 8 : r.top - 8 - hgt}px`;
    const outside = (ev) => { if (!pop.contains(ev.target) && ev.target !== btn) closePop(); };
    const dismiss = () => closePop();
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    openPop = { btn, pop, off: () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('scroll', dismiss, true); window.removeEventListener('resize', dismiss); } };
    btn.setAttribute('aria-expanded', 'true');
  }
  define.close = (restore = false) => closePop(restore);
  define.isOpen = () => !!openPop;

  // ---- focus trap, drawer, access log, phone menu

  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function trapFocus(container, evt) {
    if (evt.key !== 'Tab') return;
    const items = $$(FOCUSABLE, container).filter((n) => !n.hidden && n.offsetParent !== null);
    if (!items.length) { evt.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (evt.shiftKey && document.activeElement === first) { evt.preventDefault(); last.focus(); }
    else if (!evt.shiftKey && document.activeElement === last) { evt.preventDefault(); first.focus(); }
  }

  const drawer = {
    opener: null,
    onClose: null,
    isOpen() { const d = $('#drawer'); return !!d && !d.hidden; },
    /** Open the side drawer with this HTML. The element with data-close (if any) gets focus. */
    open(html, { onClose = null } = {}) {
      const d = $('#drawer');
      if (!this.isOpen()) this.opener = document.activeElement;
      this.onClose = onClose;
      $('#drawer-body').innerHTML = html;
      $('#scrim').hidden = false;
      d.hidden = false;
      d.scrollTop = 0;
      const first = $('[data-close]', d) || $(FOCUSABLE, d);
      if (first) first.focus();
    },
    /** Replace the drawer's content without moving focus or scroll (for refreshes). */
    set(html) { $('#drawer-body').innerHTML = html; },
    close({ silent = false } = {}) {
      const d = $('#drawer');
      if (!d || d.hidden) return;
      d.hidden = true;
      $('#scrim').hidden = true;
      const cb = this.onClose;
      this.onClose = null;
      if (!silent && this.opener && document.contains(this.opener)) this.opener.focus();
      if (cb) cb();
    },
  };

  const accessLog = {
    opener: null,
    async open() {
      this.opener = document.activeElement;
      try {
        const { entries } = await api('/api/v1/console/access-log');
        $('#access-log-body').innerHTML = entries.length
          ? table({
            caption: 'Access log',
            columns: [
              { key: 'when', label: 'When', render: (e) => esc(`${shortDate(e.created_at)} ${new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`) },
              { key: 'actor', label: 'Who', render: (e) => esc(e.actor) },
              { key: 'action', label: 'What', render: (e) => esc(String(e.action).replace('_', ' ')) },
              { key: 'target', label: 'Detail', render: (e) => esc(e.target || '') },
            ],
            rows: entries,
            rowHeader: false,
          })
          : empty('Nothing logged yet.');
        $('#access-log').hidden = false;
        $('#access-log [data-close]').focus();
      } catch (e) {
        toast(e.message, 'error');
      }
    },
    close() {
      const m = $('#access-log');
      if (!m || m.hidden) return;
      m.hidden = true;
      if (this.opener && document.contains(this.opener)) this.opener.focus();
    },
  };

  function openNav() {
    document.body.classList.add('nav-open');
    $('#nav-scrim').hidden = false;
    const t = $('#nav-toggle');
    if (t) t.setAttribute('aria-expanded', 'true');
    const first = $('.nav-link', $('#sidebar'));
    if (first) first.focus();
  }
  function closeNav(restoreFocus = true) {
    if (!document.body.classList.contains('nav-open')) return;
    document.body.classList.remove('nav-open');
    $('#nav-scrim').hidden = true;
    const t = $('#nav-toggle');
    if (t) { t.setAttribute('aria-expanded', 'false'); if (restoreFocus) t.focus(); }
  }

  // ---- role and Live

  const roleSubs = new Set();
  function onRole(fn) { roleSubs.add(fn); return () => roleSubs.delete(fn); }
  function applyRole() {
    $$('button[data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === state.role)));
    document.body.dataset.role = state.role;
  }
  function setRole(role) {
    if (role !== 'pm' && role !== 'support') return;
    state.role = role;
    if (!state.baking) store.set('role', role);
    applyRole();
    roleSubs.forEach((fn) => { try { fn(role); } catch { /* ignore */ } });
  }

  // The Live switch, as in the browser-only console: while it is on, anything subscribed with onLive
  // runs every 4 seconds (the console's pages reload their data; here the data is a frozen copy).
  const liveSubs = new Set();
  let liveTimer = null;
  function onLive(fn) { liveSubs.add(fn); return () => liveSubs.delete(fn); }
  function setLive(on) {
    state.live = on;
    clearInterval(liveTimer);
    if (on) liveTimer = setInterval(() => liveSubs.forEach((fn) => { try { fn(); } catch { /* ignore */ } }), 4000);
  }

  // ---- tabs, sorting in the DOM

  function selectTab(tab) {
    const list = tab.closest('[role="tablist"]');
    $$('[role="tab"]', list).forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.setAttribute('tabindex', on ? '0' : '-1');
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    $$('[data-chart]', document.getElementById(tab.getAttribute('aria-controls')) || document).forEach((host) => charts.draw(host, true));
  }

  /** Sort a table in the DOM by one column's data-sort values. Same ordering rules as the console's sortRows. */
  function sortTable(button) {
    const th = button.closest('th');
    const tbl = button.closest('table');
    const idx = Array.from(th.parentNode.children).indexOf(th);
    const active = th.getAttribute('aria-sort') !== 'none';
    const dir = active ? (th.getAttribute('aria-sort') === 'descending' ? 'asc' : 'desc') : (th.classList.contains('num') ? 'desc' : 'asc');
    const numeric = th.getAttribute('data-sort-type') === 'number';
    const body = tbl.tBodies[0];
    const rows = Array.from(body.rows);
    rows.forEach((r, i) => { if (r.dataset.i === undefined) r.dataset.i = String(i); }); // remember the first order
    const val = (r) => {
      const cell = r.cells[idx];
      const v = cell ? cell.getAttribute('data-sort') : null;
      return v === null || v === '' ? null : (numeric ? Number(v) : v);
    };
    const sign = dir === 'asc' ? 1 : -1;
    rows.map((r) => ({ r, i: Number(r.dataset.i), v: val(r) })).sort((a, b) => {
      if (isEmpty(a.v)) return isEmpty(b.v) ? a.i - b.i : 1;
      if (isEmpty(b.v)) return -1;
      return compareValues(a.v, b.v) * sign || a.i - b.i;
    }).forEach((x) => body.append(x.r));
    $$('thead th', tbl).forEach((t) => {
      const b = $('button.sort', t);
      if (!b) return;
      const on = t === th;
      t.setAttribute('aria-sort', on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none');
      b.classList.toggle('active', on);
      $('.sort-mark', b).textContent = on ? (dir === 'asc' ? '▲' : '▼') : '↕';
    });
    tbl.dispatchEvent(new CustomEvent('screens:sort', { bubbles: true, detail: { index: idx, dir } }));
  }

  // ---- link-parameter controls: a change writes the link and tells the page

  let onParamChange = null; // set by Screens.page; without a page the link is just updated

  /** Merge a patch into the page's parameters and update the link. Empty values remove the key. */
  function setParams(patch, { replace = false } = {}) {
    if (onParamChange) { onParamChange(patch, { replace }); return; }
    const next = { ...params() };
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === '') delete next[k]; else next[k] = v; }
    writeLink(next, { replace });
  }

  /** Make the controls match the parameters: selects, segmented buttons and tab lists with data-param. */
  function syncControls(p, root = document) {
    $$('select[data-param]', root).forEach((s) => {
      const v = p[s.getAttribute('data-param')];
      if (v !== undefined && Array.from(s.options).some((o) => o.value === String(v))) s.value = String(v);
    });
    $$('button[data-param][data-value]', root).forEach((b) => {
      const v = p[b.getAttribute('data-param')];
      if (v !== undefined) b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === String(v)));
    });
    $$('[role="tablist"][data-param]', root).forEach((list) => {
      const id = p[list.getAttribute('data-param')];
      const tab = id ? $$('[role="tab"]', list).find((t) => t.getAttribute('data-value') === String(id)) : null;
      if (tab && !tab.disabled) selectTab(tab);
    });
  }

  // ---- everything is wired once, by delegation

  function wireOnce() {
    if (wireOnce.done) return;
    wireOnce.done = true;

    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t.closest) return;

      const def = t.closest('[data-define]');
      if (def) { e.stopPropagation(); togglePop(def); return; }

      const cov = t.closest('.coverage-toggle');
      if (cov) { const f = document.getElementById(cov.getAttribute('aria-controls')); const open = f.hidden; f.hidden = !open; cov.setAttribute('aria-expanded', String(open)); return; }

      const tab = t.closest('[role="tab"]');
      if (tab && !tab.disabled) {
        if (tab.getAttribute('aria-selected') !== 'true') {
          selectTab(tab);
          const param = tab.closest('[role="tablist"]').getAttribute('data-param');
          if (param) setParams({ [param]: tab.getAttribute('data-value') });
        }
        return;
      }

      const sortBtn = t.closest('button.sort');
      if (sortBtn) { sortTable(sortBtn); return; }

      const vt = t.closest('.view-toggle [data-vt]');
      if (vt) {
        const box = vt.closest('.view-toggle');
        const kids = Array.from(box.children);
        const [chart, tbl] = [kids[1], kids[2]];
        chart.hidden = vt.dataset.vt !== 'chart';
        tbl.hidden = vt.dataset.vt !== 'table';
        $$('[data-vt]', box).forEach((b) => b.setAttribute('aria-pressed', String(b === vt)));
        $$('[data-chart]', box).forEach((host) => charts.draw(host, true));
        return;
      }

      const seg = t.closest('button[data-param][data-value]');
      if (seg) { setParams({ [seg.getAttribute('data-param')]: seg.getAttribute('data-value') }); return; }

      if (t.closest('[data-action="copy-link"]')) { copyLink(); return; }

      const row = t.closest('tr.is-click');
      if (row && !t.closest('a, button, input, select, label') && !String(window.getSelection && window.getSelection()).length) {
        const link = row.querySelector('a.row-link');
        if (link) location.href = link.href;
        else row.dispatchEvent(new CustomEvent('screens:activate', { bubbles: true }));
        return;
      }

      const role = t.closest('[data-role]');
      if (role && role.matches('button')) { setRole(role.dataset.role); return; }
      if (t.closest('#open-access-log')) { accessLog.open(); return; }
      if (t.closest('#access-log [data-close]') || t.id === 'access-log') { accessLog.close(); return; }
      if (t.closest('#drawer [data-close]') || t.id === 'scrim') { drawer.close(); return; }
      if (t.closest('#nav-toggle')) { document.body.classList.contains('nav-open') ? closeNav() : openNav(); return; }
      if (t.id === 'nav-scrim') { closeNav(); return; }
      if (t.closest('.nav-link')) closeNav(false);
    });

    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'live') { setLive(t.checked); return; }
      if (t.matches && t.matches('select[data-param]')) {
        const name = t.getAttribute('data-param');
        if (name === 'product') scope.set(t.value);
        setParams({ [name]: t.value }, { replace: t.hasAttribute('data-replace') });
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (define.isOpen()) define.close(true);
        else if ($('#access-log') && !$('#access-log').hidden) accessLog.close();
        else if (drawer.isOpen()) drawer.close();
        else closeNav();
        return;
      }
      const modal = $('#access-log');
      if (modal && !modal.hidden && modal.contains(e.target)) trapFocus(modal, e);
      const d = $('#drawer');
      if (d && !d.hidden && d.contains(e.target)) trapFocus(d, e);
      // Arrow keys move between tabs.
      const list = e.target.closest && e.target.closest('[role="tablist"]');
      if (list && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        const enabled = $$('[role="tab"]', list).filter((t) => !t.disabled);
        const at = enabled.findIndex((t) => t.getAttribute('aria-selected') === 'true');
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
        e.preventDefault();
        enabled[next].click();
        enabled[next].focus();
        return;
      }
      // A clickable row without a link works from the keyboard.
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr.is-click[tabindex]')) {
        e.preventDefault();
        e.target.dispatchEvent(new CustomEvent('screens:activate', { bubbles: true }));
      }
    });

    // Tooltips: bar rows (hover and focus) and chart hit areas (hover).
    document.addEventListener('pointermove', (e) => {
      if (!e.target.closest) return;
      if (chartHover(e)) return;
      const n = e.target.closest('[data-tip]');
      if (n) rowTip(n, e);
    });
    document.addEventListener('pointerout', (e) => {
      if (!e.target.closest) return;
      const hit = e.target.closest('[data-hit]');
      if (hit) {
        const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-hit]') : null;
        if (!to || to.closest('svg') !== hit.closest('svg')) chartLeave(hit.closest('svg'));
        return;
      }
      const n = e.target.closest('[data-tip]');
      if (n && !n.contains(e.relatedTarget)) tipHide();
    });
    document.addEventListener('focusin', (e) => { const n = e.target.closest && e.target.closest('[data-tip]'); if (n) rowTip(n); });
    document.addEventListener('focusout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) tipHide(); });

    applyRole();
    const live = $('#live');
    if (live) live.checked = false;
  }

  let initPromise = null;
  /** Wire the shell and load the product list. Safe to call more than once; Screens.page calls it for you. */
  function init() {
    wireOnce();
    initPromise ??= api('/api/v1/console/products').then((data) => {
      state.products = data.products;
      state.actor = data.actor || '';
    }).catch((e) => {
      state.products = FALLBACK_PRODUCTS;
      toast(`${browserOnly() ? "Can't load the demo data" : "Can't reach the demo server"}: ${e.message}`, 'error');
    });
    return initPromise;
  }

  // ------------------------------------------------------------------ 7. page lifecycle

  /**
   * Screens.page(def) runs one screen. def:
   *   defaults    the link parameters the page understands, with the values the baked markup shows,
   *               e.g. { product: 'tl', by: '' }. A parameter that is missing from the link takes its default.
   *   product     optional: { allowAll, allowed }. Resolves params.product from the link, then the remembered
   *               scope, and writes it into the link, as the console does. ctx.fallback says it fell back.
   *   roleAware   true when the content changes with the role (Customers). The baked markup is the Support view.
   *   load(params, { fresh })        returns the data (usually Screens.view(...))
   *   regions(data, params, ctx)     returns { regionName: html } for every [data-region] that depends on data
   *   exportTable(data, params)      for the Export table button: { filename, columns, rows } or an array of rows
   *   after(data, params, ctx)       optional, runs after every render (attach anything the page needs)
   *   live        true to reload quietly every few seconds while the Live switch is on
   *   reset       { product: ['segment'] }: parameters to clear when another changes
   *   errorRegion region that shows "That didn't load" (default: the last region on the page)
   * Modes: normal; ?bake=1 renders every region for the default state and sets window.__screensBaked.
   * window.__screensReady is true once the page is settled in any mode.
   */
  function page(def) {
    const ctrl = { params: {}, data: null, ctx: {}, started: false };
    const root = () => $('#view') || document.body;
    const regionEls = () => $$('[data-region]', root());
    const lastHtml = new Map();
    let seq = 0;

    const isDefault = (p, ctx) => Object.keys(def.defaults || {}).every((k) => String(p[k] ?? '') === String(def.defaults[k] ?? ''))
      && !ctx.fallback && (!def.roleAware || state.role === 'support');

    /** Read the link into params (defaults filled in), resolving the product the way the console does. */
    function resolve() {
      const p = { ...(def.defaults || {}), ...params() };
      const ctx = { fallback: false, role: state.role, product: null };
      if (def.product) {
        const r = scope.resolve(params(), def.product);
        p.product = r.code;
        ctx.fallback = r.fallback;
        ctx.product = { code: r.code, name: productName(r.code), fallback: r.fallback };
      }
      return { p, ctx };
    }

    /** Put each region's HTML in place, keeping focus on the control that had it. Only changed regions are touched. */
    function apply(map) {
      const active = document.activeElement;
      for (const el of regionEls()) {
        const name = el.getAttribute('data-region');
        if (!(name in map)) continue;
        const html = map[name] || '';
        if (lastHtml.get(el) === html) continue;
        const key = active && el.contains(active) ? active.getAttribute('data-fk') : null;
        el.innerHTML = html;
        el.hidden = html === '';
        lastHtml.set(el, html);
        if (key) { const again = el.querySelector(`[data-fk="${key}"]`); if (again) again.focus({ preventScroll: true }); }
      }
      for (const name of Object.keys(map)) if (!regionEls().some((el) => el.getAttribute('data-region') === name)) console.warn(`Screens.page: no [data-region="${name}"] on this page`);
    }

    function showError(message) {
      const els = regionEls();
      const target = els.find((el) => el.getAttribute('data-region') === def.errorRegion) || els[els.length - 1];
      if (target) { target.innerHTML = errorState(message, { retry: true }); target.hidden = false; lastHtml.delete(target); }
      toast(message || 'Something went wrong.', 'error');
    }

    function settle() {
      syncControls(ctrl.params);
      refreshExport();
      charts.refresh(root());
      if (def.after && ctrl.data) def.after(ctrl.data, ctrl.params, ctrl.ctx);
    }

    /** Export table is disabled while there is nothing to export. */
    function refreshExport() {
      if (!def.exportTable || !ctrl.data) return;
      const out = def.exportTable(ctrl.data, ctrl.params);
      const none = !out || (Array.isArray(out) ? !out.length : !out.rows || !out.rows.length);
      $$('[data-action="export"]', root()).forEach((b) => { b.disabled = none; });
    }

    /**
     * Load and render. reason: 'start', 'params', 'role', 'live'. keep: the start's context, so a
     * product fallback found before the link was rewritten still shows its note on the first render.
     */
    async function render(reason, keep = null) {
      const mine = ++seq;
      window.__screensReady = false;
      const { p, ctx } = resolve();
      if (keep && keep.fallback) {
        ctx.fallback = true;
        if (ctx.product) ctx.product.fallback = true;
      }
      ctrl.params = p; ctrl.ctx = ctx;
      syncControls(p);
      const quiet = reason === 'live';
      const els = regionEls();
      const timer = quiet ? null : setTimeout(() => els.forEach((el) => { el.classList.add('is-loading'); el.setAttribute('aria-busy', 'true'); }), 120);
      try {
        const data = await def.load(p, { fresh: quiet });
        if (mine !== seq) return;
        ctrl.data = data;
        apply(def.regions(data, p, ctx));
        settle();
      } catch (e) {
        if (mine === seq) showError(e.message || 'Something went wrong.');
      } finally {
        clearTimeout(timer);
        els.forEach((el) => { el.classList.remove('is-loading'); el.removeAttribute('aria-busy'); });
      }
      if (mine === seq) window.__screensReady = true;
    }

    async function start() {
      await init();
      if (state.baking) {
        // Bake: every region, for the default state, whatever the link or storage say.
        ctrl.params = { ...(def.defaults || {}) };
        ctrl.ctx = { fallback: false, role: 'support', product: def.product ? { code: ctrl.params.product, name: productName(ctrl.params.product), fallback: false } : null };
        try {
          ctrl.data = await def.load(ctrl.params, {});
          apply(def.regions(ctrl.data, ctrl.params, ctrl.ctx));
          window.__screensBaked = true;
        } catch (e) {
          window.__screensBakeError = e.message || String(e);
        }
        window.__screensReady = true;
        return;
      }
      const { p, ctx } = resolve();
      if (def.product && params().product !== p.product) writeLink({ ...params(), product: p.product }, { replace: true });
      ctrl.params = p; ctrl.ctx = ctx;
      if (isDefault(p, ctx)) {
        // The baked markup is already the right screen: keep it and attach behaviour.
        syncControls(p);
        charts.refresh(root());
        window.__screensReady = true;
        // Load the data in the background, for Export table and the next change.
        def.load(p, {}).then((data) => { ctrl.data = data; refreshExport(); }).catch(() => {});
      } else {
        await render('start', ctx);
      }
    }

    // A control changed a parameter: update the link, then re-render what changed.
    onParamChange = (patch, { replace = false } = {}) => {
      const next = { ...ctrl.params };
      for (const [k, v] of Object.entries(patch)) {
        next[k] = v;
        for (const dep of (def.reset && def.reset[k]) || []) next[dep] = (def.defaults && def.defaults[dep]) ?? '';
      }
      const clean = {};
      for (const [k, v] of Object.entries(next)) if (v !== '' && v !== null && v !== undefined) clean[k] = v;
      writeLink(clean, { replace });
      render('params');
    };
    window.addEventListener('popstate', () => render('params'));
    onRole((role) => { if (def.roleAware) render('role'); });
    if (def.live) onLive(() => render('live'));

    // Export table and Try again.
    document.addEventListener('click', async (e) => {
      if (!e.target.closest) return;
      if (e.target.closest('[data-action="retry"]')) { render('params'); return; }
      if (!e.target.closest('[data-action="export"]') || !def.exportTable) return;
      try {
        if (!ctrl.data) ctrl.data = await def.load(ctrl.params, {});
      } catch (err) { toast(err.message, 'error'); return; }
      const out = def.exportTable(ctrl.data, ctrl.params);
      if (!out || (Array.isArray(out) ? !out.length : !out.rows || !out.rows.length)) { toast('There is nothing to export yet.'); return; }
      if (Array.isArray(out)) exportCsv('export.csv', Object.keys(out[0]).map((k) => ({ key: k, label: k })), out);
      else exportCsv(out.filename || 'export.csv', out.columns, out.rows);
    });

    const go = () => { ctrl.started = true; start(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    return ctrl;
  }

  // Pages with no data of their own (the catalog, the styleguide) call Screens.ready() to be marked settled.
  function ready() {
    const done = () => init().then(() => { charts.refresh(document); window.__screensReady = true; window.__screensBaked = true; });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', done); else done();
  }

  Object.assign(Screens, {
    $, $$, esc, attrs, h, withAttr, store, state, init, ready, page,
    api, view, num, pct, plural, fmt, ago, shortDate, dayLabel, periodLabel, periodShort, spanLabel,
    params, query, href, writeLink, setParams, syncControls,
    scope, productName, productCodes,
    pageHeader, select, period, segmented, filterBar, coverage, tabs, tabPanel, card, tiles,
    barScale, barList, nestedBars, table, sortRows, lineChart, lineChartTable, columnChart, columnChartTable, withTable,
    adoptionChart, adoptionTable, activationsChart, activationsTable,
    define, empty, notEnough, errorState, skeleton, status, badge, callout,
    toast, exportCsv, copyLink, loading, charts, tip: { show: tipShow, hide: tipHide },
    drawer, accessLog, onRole, onLive, setRole, setLive, trapFocus,
  });
  Object.defineProperty(Screens, 'role', { get: () => state.role });
  Object.defineProperty(Screens, 'live', { get: () => state.live });

  // Wire the shell as soon as the page exists, so menus work even on screens with no data.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireOnce); else wireOnce();
})();
