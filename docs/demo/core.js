/* Product Success Console (demo): shared core.
   Vanilla JS, no framework, no build step. Exposes window.PSP.
   Everything that comes from the server is inserted with textContent (the el() helper), never as HTML.
   The #/_styleguide page shows every component in use, with sample data. */
(() => {
  'use strict';

  const PSP = (window.PSP = window.PSP || {});
  const HIDDEN = 'fewer than 10';

  // ------------------------------------------------------------------ small helpers

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const store = {
    get(key, fallback) { try { return localStorage.getItem('psp.' + key) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem('psp.' + key, value); } catch { /* storage unavailable */ } },
  };

  const storedRole = store.get('role', 'support');
  const state = {
    role: storedRole === 'pm' ? 'pm' : 'support',
    live: false,
    products: [],
    actor: '',
    path: '',
  };

  /** Build an element. Children that are not nodes become text. `text` sets textContent. */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
      else if (key === 'disabled' || key === 'checked' || key === 'selected') node[key] = true;
      else if (key === 'value' && /^(input|select|textarea)$/i.test(tag)) node.value = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs = {}, text) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // The GitHub Pages copy has no server: static-api.js answers the same requests in the browser.
  const browserOnly = () => !!window.PSPStatic;
  const now = () => (browserOnly() && window.PSPStatic.now ? window.PSPStatic.now() : Date.now());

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

  // ------------------------------------------------------------------ formatting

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

  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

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

  // ------------------------------------------------------------------ toast

  /** toast(message, kind, { action: { label, onClick }, duration }). kind is '' or 'error'. Returns the node. */
  function toast(message, kind = '', opts = {}) {
    const host = $('#toasts');
    const node = el('div', { class: `toast ${kind}` }, el('span', { text: message }));
    if (opts.action) {
      node.append(el('button', { type: 'button', text: opts.action.label, onclick: () => { node.remove(); opts.action.onClick(); } }));
    }
    if (host) host.append(node);
    setTimeout(() => node.remove(), opts.duration || (kind === 'error' ? 6000 : 3500));
    return node;
  }

  // ------------------------------------------------------------------ tooltip

  const tipEl = () => $('#tooltip');
  function placeTip(x, y) {
    const tip = tipEl();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2))}px`;
    tip.style.top = `${Math.max(8, y - tip.offsetHeight - 12)}px`;
  }
  /** Show the shared tooltip at a pointer position. nodes: array of nodes or strings. */
  function tipShow(x, y, nodes) {
    const tip = tipEl();
    if (!tip) return;
    tip.replaceChildren(...nodes.filter(Boolean).map((n) => (n instanceof Node ? n : document.createTextNode(String(n)))));
    tip.hidden = false;
    placeTip(x, y);
  }
  function tipHide() { const tip = tipEl(); if (tip) tip.hidden = true; }

  /** Tooltip on hover and focus. It adds to the page, it is never the only way to read a value. */
  function attachTip(node, build) {
    let touchTimer = null;
    const show = (evt) => {
      const rect = node.getBoundingClientRect();
      const x = evt && evt.clientX ? evt.clientX : rect.left + rect.width / 2;
      const y = evt && evt.clientY ? evt.clientY : rect.top;
      tipShow(x, y, build());
      if (evt && evt.pointerType === 'touch') { clearTimeout(touchTimer); touchTimer = setTimeout(tipHide, 2500); }
    };
    node.addEventListener('pointermove', show);
    node.addEventListener('pointerleave', tipHide);
    node.addEventListener('focus', () => show());
    node.addEventListener('blur', tipHide);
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

  // ------------------------------------------------------------------ router

  const pages = [];
  let current = null; // { path, page, el, token, cleanups }
  let tokenSeq = 0;
  const roleSubs = new Set();

  function page(pattern, def) {
    const segs = String(pattern).replace(/^#?\/?|\/$/g, '').split('/').filter(Boolean);
    pages.push({ pattern, segs, def: { ...def, pattern } });
  }

  function matchPage(path) {
    const parts = path.split('/').filter(Boolean);
    let best = null;
    for (const p of pages) {
      if (p.segs.length !== parts.length) continue;
      const params = {};
      let literals = 0;
      const ok = p.segs.every((s, i) => {
        if (s.startsWith(':')) { params[s.slice(1)] = decodeURIComponent(parts[i]); return true; }
        if (s === parts[i]) { literals += 1; return true; }
        return false;
      });
      if (ok && (!best || literals > best.literals)) best = { page: p.def, params, literals };
    }
    return best;
  }

  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const [pathPart, queryPart = ''] = raw.split('?');
    const path = pathPart.replace(/\/+$/g, '');
    const query = {};
    new URLSearchParams(queryPart).forEach((v, k) => { query[k] = v; });
    return { path, query };
  }

  function buildHash(path, query) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query || {})) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
    return `#/${path}${q.toString() ? `?${q}` : ''}`;
  }

  /** Go to a hash link. { replace: true } replaces the history entry. */
  function go(hash, { replace = false } = {}) {
    const target = hash.startsWith('#') ? hash : `#/${hash.replace(/^\//, '')}`;
    if (target === location.hash) return;
    if (replace) { history.replaceState(null, '', target); route('nav'); } else location.hash = target;
  }

  const defaultPath = () => (state.role === 'pm' ? 'insights' : 'customers');

  function markNav(path) {
    $$('.nav-link').forEach((a) => {
      const r = a.dataset.route;
      const on = path === r || (!a.hasAttribute('data-exact') && path.startsWith(`${r}/`));
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function runCleanups(cur) {
    if (!cur) return;
    const list = cur.cleanups.splice(0);
    list.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  }

  function makeCtx(cur, params, query) {
    const ctx = {
      params: { ...query, ...params },
      path: cur.path,
      el: cur.el,
      page: cur.page,
      api,
      view,
      alive: () => current === cur && cur.token === ctx.token,
      token: cur.token,
      reason: cur.reason,
      /** Merge a patch into the query and update the link. Empty values remove the key. */
      set(patch, { replace = false, silent = false } = {}) {
        const loc = parseHash();
        const next = { ...loc.query };
        for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === '') delete next[k]; else next[k] = v; }
        const hash = buildHash(cur.path, next);
        if (hash === location.hash) return;
        if (silent) { history.replaceState(null, '', hash); Object.assign(ctx.params, patch); } else go(hash, { replace });
      },
      /** The product this page shows: { code, name, fallback }. It also writes the product into the link. */
      product(opts = {}) {
        const r = scope.resolve(ctx.params, opts);
        if (ctx.params.product !== r.code) ctx.set({ product: r.code }, { silent: true });
        return { code: r.code, name: productName(r.code), fallback: r.fallback };
      },
      onCleanup(fn) { cur.cleanups.push(fn); },
      onLive(fn) { cur.cleanups.push(onLive(fn)); },
      title(text) { setTitle(text); },
    };
    return ctx;
  }

  function setTitle(text) { document.title = text ? `${text} · Product Success` : 'Product Success Console (demo)'; }

  function closeOverlays() {
    drawer.close({ silent: true });
    define.close();
    tipHide();
    closeNav(false);
  }

  async function route(reason = 'nav') {
    const loc = parseHash();
    if (!loc.path) { history.replaceState(null, '', `#/${defaultPath()}`); return route(reason); }
    const match = matchPage(loc.path);
    const pathChanged = !current || current.path !== loc.path;
    const mainEl = $('#view');
    if (!mainEl) return;

    if (pathChanged) {
      runCleanups(current);
      closeOverlays();
      const container = el('div', { class: 'page' });
      current = { path: loc.path, page: match ? match.page : null, el: container, token: 0, cleanups: [], reason: 'nav' };
      mainEl.replaceChildren(container);
      window.scrollTo(0, 0);
      state.path = loc.path;
      markNav(loc.path);
    } else {
      runCleanups(current);
      current.reason = reason === 'nav' ? 'params' : reason;
    }
    const cur = current;
    cur.token = ++tokenSeq;
    if (pathChanged) cur.reason = 'nav';

    if (!match) {
      setTitle('Page not found');
      cur.el.replaceChildren(ui.pageHeader({ title: 'Page not found', purpose: 'That link does not go anywhere in this console.' }),
        el('p', {}, el('a', { href: `#/${defaultPath()}`, text: 'Go to the start page' })));
      return;
    }

    const ctx = makeCtx(cur, match.params, loc.query);
    const title = typeof match.page.title === 'function' ? match.page.title(ctx) : match.page.title;
    setTitle(title);
    if (pathChanged) cur.el.replaceChildren(ui.skeleton());
    try {
      await match.page.render(ctx);
    } catch (e) {
      if (ctx.alive()) {
        cur.el.replaceChildren(ui.errorState(e.message || 'Something went wrong.', { retry: () => route('refresh') }));
        toast(e.message || 'Something went wrong.', 'error');
      }
      return;
    }
    if (!ctx.alive()) return;
    $$('[data-skeleton]', cur.el).forEach((n) => n.remove());
    if (pathChanged) {
      const h1 = $('h1', cur.el);
      if (h1) h1.focus({ preventScroll: true });
    }
  }

  // ------------------------------------------------------------------ role, live

  const liveSubs = new Set();
  let liveTimer = null;
  function onLive(fn) { liveSubs.add(fn); return () => liveSubs.delete(fn); }
  function setLive(on) {
    state.live = on;
    clearInterval(liveTimer);
    if (on) liveTimer = setInterval(() => liveSubs.forEach((fn) => { try { fn(); } catch { /* ignore */ } }), 4000);
  }

  function onRole(fn) { roleSubs.add(fn); return () => roleSubs.delete(fn); }
  function applyRole() {
    $$('[data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === state.role)));
    document.body.dataset.role = state.role;
  }
  function setRole(role) {
    if (role !== 'pm' && role !== 'support') return;
    state.role = role;
    store.set('role', role);
    applyRole();
    roleSubs.forEach((fn) => { try { fn(role); } catch { /* ignore */ } });
    if (current) route('role');
  }

  // ------------------------------------------------------------------ focus, drawer, modal, nav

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
    /** Open the side drawer with these nodes. The node with data-close (if any) gets focus. */
    open(nodes, { onClose = null } = {}) {
      const d = $('#drawer');
      if (!this.isOpen()) this.opener = document.activeElement;
      this.onClose = onClose;
      $('#drawer-body').replaceChildren(...[].concat(nodes).filter(Boolean));
      $('#scrim').hidden = false;
      d.hidden = false;
      d.scrollTop = 0;
      const first = $('[data-close]', d) || $(FOCUSABLE, d);
      if (first) first.focus();
    },
    /** Replace the drawer's content without moving focus or scroll (for refreshes). */
    set(nodes) { $('#drawer-body').replaceChildren(...[].concat(nodes).filter(Boolean)); },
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
        $('#access-log-body').replaceChildren(entries.length
          ? ui.table({
            caption: 'Access log',
            columns: [
              { key: 'when', label: 'When', render: (e) => `${shortDate(e.created_at)} ${new Date(e.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` },
              { key: 'actor', label: 'Who' },
              { key: 'action', label: 'What', render: (e) => String(e.action).replace('_', ' ') },
              { key: 'target', label: 'Detail', render: (e) => e.target || '' },
            ],
            rows: entries,
            rowHeader: false,
          })
          : ui.empty('Nothing logged yet.'));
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

  // ------------------------------------------------------------------ UI components

  const ui = {};

  /** Run build() and replace the container's children, keeping focus on the control that had it (matched by data-fk). */
  ui.mount = (container, build) => {
    const active = document.activeElement;
    const key = active && container.contains(active) ? active.getAttribute('data-fk') : null;
    const out = build();
    container.replaceChildren(...[].concat(out).filter(Boolean));
    if (key) { const again = container.querySelector(`[data-fk="${key}"]`); if (again) again.focus({ preventScroll: true }); }
  };

  /** Draw at the container's real width and again when it changes, so chart text stays at 12px on any screen. */
  function responsive(host, draw) {
    let last = 0;
    const run = (force) => {
      const w = Math.round(host.clientWidth || 0);
      if (!force && (w === 0 || Math.abs(w - last) < 8)) return;
      if (w) last = w;
      host.replaceChildren(draw(w || 640));
    };
    run(true);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => run(false)).observe(host);
    return host;
  }

  // ---- page header, filter bar, coverage, tabs

  ui.pageHeader = ({ crumbs = [], title, purpose = '', actions = null } = {}) => el('header', { class: 'page-header' },
    crumbs.length ? el('nav', { 'aria-label': 'Breadcrumb' }, el('ol', { class: 'crumbs' }, crumbs.map((c, i) => el('li', {},
      c.href && i < crumbs.length - 1 ? el('a', { href: c.href, text: c.label }) : el('span', { text: c.label, 'aria-current': i === crumbs.length - 1 ? 'page' : null }))))) : null,
    el('h1', { tabindex: '-1', text: title }),
    purpose ? el('p', { class: 'page-purpose', text: purpose }) : null,
    actions);

  ui.select = ({ label, value = '', options = [], onChange, disabled = false, reason = '', note = '', fk = '', grow = false } = {}) => {
    const select = el('select', { 'data-fk': fk || `sel-${label}`, disabled: disabled || null, onchange: (e) => onChange && onChange(e.target.value) },
      options.map((o) => {
        if (o.group) return el('optgroup', { label: o.group }, o.options.map((x) => el('option', { value: x.value, text: x.label, disabled: x.disabled || null, selected: String(x.value) === String(value) || null })));
        return el('option', { value: o.value, text: o.label, disabled: o.disabled || null, selected: String(o.value) === String(value) || null });
      }));
    return el('label', { class: `field${grow ? ' grow' : ''}` }, el('span', { text: label }), select,
      disabled && reason ? el('span', { class: 'field-reason', text: reason }) : null,
      note ? el('span', { class: 'field-note', text: note }) : null);
  };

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

  /**
   * The Period control, the same on every dated page: fixed periods (4, 12, 26 weeks, 12
   * months), the complete weeks it covers underneath, and periods with too little data
   * disabled with the reason. period: { weeks, from, to, options: [{ weeks, label, disabled, reason }] }.
   */
  ui.period = ({ period, onChange, fk = 'filter-period' } = {}) => ui.select({
    label: 'Period', value: String(period.weeks), fk,
    options: (period.options || []).map((o) => ({ value: String(o.weeks), label: o.disabled && o.reason ? `${o.label || periodLabel(o.weeks)} (${o.reason})` : (o.label || periodLabel(o.weeks)), disabled: !!o.disabled })),
    note: period.from && period.to ? spanLabel(period.from, period.to) : '',
    onChange,
  });

  ui.segmented = ({ options = [], value, onChange, label = '' } = {}) => el('div', { class: 'segmented', role: 'group', 'aria-label': label },
    options.map((o) => el('button', { type: 'button', 'data-fk': `seg-${label}-${o.value}`, 'aria-pressed': String(o.value === value), text: o.label, onclick: () => onChange && onChange(o.value) })));

  function segmentOptions(seg) {
    const fmtOpt = (o) => ({ value: o.key, label: o.reason ? `${o.label} (${o.reason})` : o.sites !== undefined ? `${o.label} (${fmt.count(o.sites)})` : o.label, disabled: !!o.disabled });
    const list = seg.options || [];
    const grouped = list.length && list[0].options;
    return [{ value: '', label: seg.allLabel || 'All active sites' }, ...(grouped ? list.map((g) => ({ group: g.group, options: g.options.map(fmtOpt) })) : list.map(fmtOpt))];
  }

  ui.filterBar = ({ product = null, segment = null, extra = [], actions = {} } = {}) => {
    const bar = el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Filters' });
    if (product) {
      const allowed = product.allowed || null;
      const options = [
        ...(product.allowAll ? [{ value: 'all', label: 'All products' }] : []),
        ...state.products.filter((p) => !allowed || allowed.includes(p.code)).map((p) => ({ value: p.code, label: p.name })),
      ];
      bar.append(ui.select({
        label: 'Product', value: product.value, options, fk: 'filter-product', disabled: product.disabled, reason: product.reason,
        onChange: (v) => { scope.set(v); if (product.onChange) product.onChange(v); },
      }));
    }
    if (segment) {
      bar.append(ui.select({
        label: segment.label || 'Segment', value: segment.value || '', options: segmentOptions(segment), fk: 'filter-segment',
        disabled: segment.disabled, reason: segment.reason, onChange: (v) => segment.onChange && segment.onChange(v),
      }));
    }
    [].concat(extra).filter(Boolean).forEach((n) => bar.append(n));

    const hasActions = actions.copyLink || actions.exportTable;
    let exportBtn = null;
    if (hasActions) {
      const box = el('div', { class: 'filter-actions' });
      if (actions.copyLink) box.append(el('button', { type: 'button', class: 'btn', 'data-fk': 'copy-link', text: 'Copy link', onclick: () => ui.copyLink() }));
      if (actions.exportTable) {
        exportBtn = el('button', { type: 'button', class: 'btn', 'data-fk': 'export-table', text: 'Export table', onclick: () => {
          const out = actions.exportTable();
          if (!out || (Array.isArray(out) ? !out.length : !out.rows || !out.rows.length)) { toast('There is nothing to export yet.'); return; }
          if (Array.isArray(out)) ui.exportCsv('export.csv', Object.keys(out[0]).map((k) => ({ key: k, label: k })), out);
          else ui.exportCsv(out.filename || 'export.csv', out.columns, out.rows);
        } });
        box.append(exportBtn);
      }
      bar.append(box);
    }
    if (product && product.fallback) bar.append(el('p', { class: 'filter-note', text: `Showing ${productName(product.value)}. This page is per product.` }));
    // A disabled control's reason is shown once, under the control itself (ui.select), not repeated here.
    /** Call after the data loads: disables Export table while exportTable() has nothing to give. */
    bar.refreshExport = () => {
      if (!exportBtn) return;
      const out = actions.exportTable();
      exportBtn.disabled = !out || (Array.isArray(out) ? !out.length : !out.rows || !out.rows.length);
    };
    return bar;
  };

  ui.coverage = (c, { note = '' } = {}) => {
    if (!c) return null;
    const consent = c.consent;
    const skew = c.skew || 'Opted-in sites run newer PHP and update faster than the rest, so read these as a best case.';
    const funnelId = `cov-${Math.random().toString(36).slice(2, 8)}`;
    const funnel = el('div', { class: 'coverage-funnel', id: funnelId, hidden: true },
      consent ? el('p', { text: `Of about ${fmt.count(consent.asked)} sites asked, ${consent.anonymous_share}% shared product data, ${consent.identified_share}% chose Help me succeed and ${consent.declined_share}% said no thanks.` }) : null,
      c.help_me_succeed_share !== undefined ? el('p', { text: `${c.help_me_succeed_share}% of the sites in this data chose Help me succeed; the rest share anonymous product data only.` }) : null,
      el('p', { text: c.census ? 'Census numbers are shown where available.' : 'There is no census yet, so every number comes from opted-in sites.' }));
    const toggle = el('button', { type: 'button', class: 'coverage-toggle', 'aria-expanded': 'false', 'aria-controls': funnelId, text: "Who's in the data", onclick: () => {
      const open = funnel.hidden;
      funnel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    } });
    return el('div', { class: 'coverage' },
      el('div', { class: 'coverage-line' },
        el('span', {}, el('strong', { text: `Based on about ${fmt.count(c.sites)} opted-in production sites.` }), ` ${skew}`),
        ui.define('sample'), toggle),
      note ? el('p', { text: note }) : null,
      funnel);
  };

  ui.tabs = ({ tabs = [], value, onChange, label = 'Sections', idPrefix = 'tab' } = {}) => {
    const list = el('div', { class: 'tabs', role: 'tablist', 'aria-label': label });
    const buttons = tabs.map((t) => el('button', {
      type: 'button', role: 'tab', class: 'tab', id: `${idPrefix}-${t.id}`, 'data-fk': `${idPrefix}-${t.id}`,
      'aria-selected': String(t.id === value), 'aria-controls': `${idPrefix}-panel-${t.id}`, tabindex: t.id === value ? '0' : '-1',
      disabled: t.disabled || null, text: t.label, onclick: () => { if (t.id !== value && onChange) onChange(t.id); },
    }));
    list.addEventListener('keydown', (e) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (!keys.includes(e.key)) return;
      const enabled = tabs.filter((t) => !t.disabled);
      const at = enabled.findIndex((t) => t.id === value);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : (at + (e.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
      e.preventDefault();
      const target = enabled[next];
      if (target && onChange) { onChange(target.id); const b = document.getElementById(`${idPrefix}-${target.id}`); if (b) b.focus(); }
    });
    list.append(...buttons);
    return list;
  };

  ui.tabPanel = (id, children, { idPrefix = 'tab' } = {}) => el('div', { class: 'tab-panel', role: 'tabpanel', id: `${idPrefix}-panel-${id}`, 'aria-labelledby': `${idPrefix}-${id}`, tabindex: '0' }, children);

  // ---- card, tiles

  ui.card = ({ title, question, sub, actions, body, viewAll, define: defineKey, id } = {}) => {
    const heading = question || title;
    const bodyEl = el('div', { class: 'card-body' }, body);
    const head = el('div', { class: `card-head${viewAll ? ' is-link' : ''}` },
      el('div', {}, el('h2', { class: 'card-title' }, heading, defineKey ? ui.define(defineKey) : null), sub ? el('p', { class: 'card-sub', text: sub }) : null),
      (actions || viewAll) ? el('div', { class: 'card-actions' }, actions, viewAll ? el('a', { class: 'view-all', href: viewAll.href, text: `${viewAll.label || 'View all'} →` }) : null) : null);
    const node = el('section', { class: 'card', id: id || null }, head, bodyEl);
    node.bodyEl = bodyEl;
    return node;
  };

  ui.tiles = (items = []) => el('div', { class: 'tiles' }, items.map((t) => {
    const hidden = t.value === null || t.value === undefined;
    return el('div', { class: 'tile' },
      el('div', { class: 'tile-label' }, el('span', { text: t.label }), t.define ? ui.define(t.define) : null),
      el('div', { class: `tile-value${hidden ? ' is-hidden' : ''}`, text: hidden ? HIDDEN : String(t.value) }),
      t.note ? el('div', { class: 'tile-note', text: t.note }) : null);
  }));

  // ---- bars

  /** A round top for a list's bar scale, so the longest bar fills most of the track. Bars always start at zero. */
  ui.barScale = (values) => {
    const max = Math.max(1, ...values.filter((v) => v !== null && v !== undefined));
    return Math.min(100, Math.ceil(max / 10) * 10);
  };
  const barWidth = (v, scale) => `${Math.max(0.6, (v / scale) * 100)}%`;

  function barRowShell(o, r, inner) {
    const href = o.href ? o.href(r) : null;
    if (href) return el('a', { class: 'bar-row is-select', href }, inner);
    if (o.onSelect) return el('button', { type: 'button', class: 'bar-row is-select', onclick: () => o.onSelect(r) }, inner);
    return el('div', { class: 'bar-row' }, inner);
  }

  /**
   * Horizontal bars on one scale. Row: { label, share, sites }. Keys can change with shareKey and countKey.
   * Options: other, label(r), sub(r), badge(r), unit, onSelect(r), href(r), scale, shareKey, countKey.
   */
  ui.barList = (rows, o = {}) => {
    const sk = o.shareKey || 'share', ck = o.countKey || 'sites', unit = o.unit || 'sites';
    const labelOf = o.label || ((r) => r.label);
    const scale = o.scale || ui.barScale([...rows.map((r) => r[sk]), o.other ? o.other[sk] : null]);
    const build = (r, isOther) => {
      const share = r[sk];
      const hidden = share === null || share === undefined;
      const badge = !isOther && o.badge ? o.badge(r) : null;
      const sub = !isOther && o.sub ? o.sub(r) : null;
      const inner = [
        el('div', { class: 'bar-name' }, el('span', { text: isOther ? r.label : labelOf(r) }), badge ? el('span', { class: 'badge', text: badge }) : null, sub ? (sub instanceof Node ? sub : el('span', { class: 'bar-sub', text: sub })) : null),
        el('div', { class: 'bar-track', 'aria-hidden': 'true' }, hidden ? null : el('div', { class: `bar-fill${isOther ? ' is-other' : ''}`, style: { width: barWidth(share, scale) } })),
        el('div', { class: 'bar-value' }, hidden ? HIDDEN : `${share}%`, hidden || r[ck] === null || r[ck] === undefined ? null : el('small', { text: fmt.count(r[ck]) })),
      ];
      const row = barRowShell(isOther ? {} : o, r, inner);
      if (hidden) row.classList.add('is-hidden');
      if (isOther) row.classList.add('is-other');
      if (!hidden) attachTip(row, () => [el('strong', { text: `${share}%` }), el('div', { text: `${isOther ? r.label : labelOf(r)}: ${fmt.count(r[ck])} ${unit}` })]);
      return el('li', {}, row);
    };
    const items = rows.map((r) => build(r, false));
    if (o.other) items.push(build(o.other, true));
    return el('ul', { class: 'bars' }, items);
  };

  /**
   * Two-tone bars: the light bar is "set up", the dark bar inside it is "in use".
   * Row: { label, outer, inner, note, sub, tip: [lines], onSelect, href }. Shares are whole percents or null.
   * Options: scale, outerLabel, innerLabel, legend (default true), onSelect(r), href(r).
   */
  ui.nestedBars = (rows, o = {}) => {
    const outerLabel = o.outerLabel || 'Set up', innerLabel = o.innerLabel || 'In use';
    const scale = o.scale || ui.barScale(rows.map((r) => r.outer));
    const items = rows.map((r) => {
      const hidden = r.outer === null || r.outer === undefined;
      const note = r.note !== undefined ? r.note : hidden ? '' : r.inner === null || r.inner === undefined ? `${innerLabel.toLowerCase()}: ${HIDDEN}` : `${r.inner}% ${innerLabel.toLowerCase()}`;
      const inner = [
        el('div', { class: 'bar-name' }, el('span', { text: r.label }), r.sub ? el('span', { class: 'bar-sub', text: r.sub }) : null),
        el('div', { class: 'bar-track', 'aria-hidden': 'true' },
          hidden ? null : el('div', { class: 'bar-fill outer', style: { width: barWidth(r.outer, scale) } }),
          hidden || r.inner === null || r.inner === undefined ? null : el('div', { class: 'bar-fill inner', style: { width: barWidth(r.inner, scale) } })),
        el('div', { class: 'bar-value' }, hidden ? HIDDEN : `${r.outer}%`, note ? el('small', { text: note }) : null),
      ];
      const row = barRowShell({ onSelect: r.onSelect || o.onSelect, href: r.href ? () => r.href : o.href }, r, inner);
      if (hidden) row.classList.add('is-hidden');
      if (!hidden) attachTip(row, () => (r.tip && r.tip.length ? r.tip : [`${r.label}`, `${outerLabel}: ${r.outer}%`]).map((t, i) => (i ? el('div', { text: t }) : el('strong', { text: t }))));
      return el('li', {}, row);
    });
    return el('div', { class: 'stack' },
      o.legend === false ? null : el('div', { class: 'legend', 'aria-hidden': 'true' }, el('span', {}, el('i', { class: 'key outer' }), outerLabel), el('span', {}, el('i', { class: 'key inner' }), innerLabel)),
      el('ul', { class: 'bars' }, items));
  };

  // ---- table

  const isEmpty = (v) => v === null || v === undefined || v === '';
  function sortRows(rows, cols, sort) {
    const col = cols.find((c) => c.key === sort.key);
    if (!col || !col.sort) return rows;
    const val = (r) => (typeof col.sort === 'function' ? col.sort(r) : r[col.key]);
    const dir = sort.dir === 'asc' ? 1 : -1;
    return rows.map((r, i) => ({ r, i, v: val(r) })).sort((a, b) => {
      if (isEmpty(a.v)) return isEmpty(b.v) ? a.i - b.i : 1; // empty values sort last, in both directions
      if (isEmpty(b.v)) return -1;
      const d = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), undefined, { numeric: true, sensitivity: 'base' });
      return d * dir || a.i - b.i;
    }).map((x) => x.r);
  }

  /**
   * Sortable table. columns: [{ key, label, numeric, sort: true | fn(row), render(row), define }].
   * Options: rows, sort { key, dir }, onSort(sort), onRowClick(row), rowHref(row), footer (object by column key, or array),
   * caption, empty, rowHeader (default true: the first column is the row header).
   */
  ui.table = (o) => {
    const cols = o.columns;
    let sort = o.sort ? { ...o.sort } : null;
    const clickable = !!(o.onRowClick || o.rowHref);
    const rowHeader = o.rowHeader !== false;
    const wrap = el('div', { class: `table-wrap${o.footer ? ' has-foot' : ''}${clickable ? ' has-click' : ''}` });

    const cellContent = (c, r, i) => {
      const v = c.render ? c.render(r, i) : r[c.key];
      return isEmpty(v) ? el('span', { class: 'cell-empty', text: 'n/a' }) : v;
    };
    const draw = () => {
      if (!o.rows || !o.rows.length) { wrap.replaceChildren(ui.empty(o.empty || 'Nothing to show yet.')); return; }
      const rows = sort ? sortRows(o.rows, cols, sort) : o.rows;
      const head = el('tr', {}, cols.map((c) => {
        const active = !!sort && sort.key === c.key;
        const th = el('th', { scope: 'col', class: c.numeric ? 'num' : '', 'aria-sort': c.sort ? (active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none') : null });
        const label = c.sort
          ? el('button', { type: 'button', class: `sort${active ? ' active' : ''}`, 'data-fk': `sort-${c.key}`, onclick: () => {
            sort = { key: c.key, dir: active ? (sort.dir === 'desc' ? 'asc' : 'desc') : (c.numeric ? 'desc' : 'asc') };
            draw();
            const again = wrap.querySelector(`[data-fk="sort-${c.key}"]`);
            if (again) again.focus({ preventScroll: true });
            if (o.onSort) o.onSort({ ...sort });
          } }, c.label, el('span', { class: 'sort-mark', 'aria-hidden': 'true', text: active ? (sort.dir === 'asc' ? '▲' : '▼') : '↕' }))
          : el('span', { text: c.label });
        th.append(el('span', { class: 'th-inner' }, label, c.define ? ui.define(c.define) : null));
        return th;
      }));
      const body = rows.map((r, i) => {
        const href = o.rowHref ? o.rowHref(r) : null;
        const tr = el('tr', { class: clickable ? 'is-click' : '' }, cols.map((c, ci) => {
          let content = cellContent(c, r, i);
          if (ci === 0 && href) content = el('a', { class: 'row-link', href }, content);
          return el(ci === 0 && rowHeader ? 'th' : 'td', { class: c.numeric ? 'num' : '', scope: ci === 0 && rowHeader ? 'row' : null }, content);
        }));
        if (clickable) {
          const activate = () => { if (href) go(href); else o.onRowClick(r); };
          tr.addEventListener('click', (e) => { if (!e.target.closest('a, button, input, select, label') && !String(window.getSelection && window.getSelection()).length) activate(); });
          if (!href) {
            tr.setAttribute('tabindex', '0');
            tr.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === tr) { e.preventDefault(); activate(); } });
          }
        }
        return tr;
      });
      let foot = null;
      if (o.footer) {
        const get = (c, i) => (Array.isArray(o.footer) ? o.footer[i] : o.footer[c.key]);
        foot = el('tfoot', {}, el('tr', {}, cols.map((c, i) => el(i === 0 ? 'th' : 'td', { class: c.numeric ? 'num' : '', scope: i === 0 ? 'row' : null }, get(c, i)))));
      }
      wrap.replaceChildren(el('table', {}, o.caption ? el('caption', { class: 'sr-only', text: o.caption }) : null, el('thead', {}, head), el('tbody', {}, body), foot));
    };
    draw();
    return wrap;
  };

  // ---- charts

  const niceMax = (v) => {
    if (v <= 0) return 10;
    const p = 10 ** Math.floor(Math.log10(v));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v);
  };

  /**
   * Line chart: up to three series in fixed order, direct labels at the line ends, a crosshair tooltip.
   * series: [{ name, points: [{ x, y, live, noTip }] }]. Options: xMax, yMax (100), yTicks, xTicks, yFormat, xFormat,
   * tipTitle(x), ariaLabel, legendLabel(series).
   */
  ui.lineChart = (o) => {
    const series = o.series.filter((s) => s.points.filter((p) => p.y !== null && p.y !== undefined).length);
    const yMax = o.yMax || 100;
    const yTicks = o.yTicks || [0, 25, 50, 75, 100];
    const xMax = o.xMax;
    const xTicks = o.xTicks || Array.from({ length: Math.floor(xMax / 2) + 1 }, (_, i) => i * 2);
    const yFmt = o.yFormat || ((v) => `${v}%`);
    const xFmt = o.xFormat || ((x) => String(x));
    const host = el('div', { class: 'chart' });
    return responsive(host, (W) => {
      const narrow = W < 560;
      const H = narrow ? 220 : 250, m = { l: 44, r: narrow ? 12 : 124, t: 14, b: 32 };
      const x = (v) => m.l + (Math.min(v, xMax) / xMax) * (W - m.l - m.r);
      const y = (v) => m.t + (1 - v / yMax) * (H - m.t - m.b);
      const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.ariaLabel || `Line chart of ${series.map((s) => s.name).join(', ')}. The table view has every number.` });
      yTicks.forEach((t) => {
        root.append(svg('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), class: t === 0 ? 'baseline' : 'gridline' }));
        root.append(svg('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end' }, yFmt(t)));
      });
      xTicks.forEach((t) => root.append(svg('text', { x: x(t), y: H - 10, 'text-anchor': 'middle' }, xFmt(t))));
      const labels = [];
      series.forEach((s, i) => {
        const pts = s.points.filter((p) => p.y !== null && p.y !== undefined && p.x <= xMax);
        if (pts.length < 2) return;
        root.append(svg('path', { d: pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(' '), class: `series s${i + 1}`, fill: 'none' }));
        const last = pts[pts.length - 1];
        root.append(svg('circle', { cx: x(last.x), cy: y(last.y), r: 4, class: `end s${i + 1}${last.live ? ' live' : ''}` }));
        labels.push({ y: y(last.y), x: x(last.x), text: `${s.name}  ${yFmt(last.y)}` });
      });
      if (!narrow) {
        labels.sort((a, b) => a.y - b.y);
        for (let k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 15) labels[k].y = labels[k - 1].y + 15;
        labels.forEach((l) => root.append(svg('text', { x: l.x + 9, y: l.y + 4, class: 'series-label' }, l.text)));
      }
      const cross = svg('line', { y1: m.t, y2: H - m.b, class: 'crosshair', visibility: 'hidden' });
      root.append(cross);
      const hit = svg('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' });
      root.append(hit);
      const tol = xMax / 12;
      hit.addEventListener('pointermove', (evt) => {
        const box = root.getBoundingClientRect();
        const px = ((evt.clientX - box.left) / (box.width || W)) * W;
        const xv = Math.max(0, Math.min(xMax, ((px - m.l) / (W - m.l - m.r)) * xMax));
        const near = series.map((s) => {
          const p = s.points.filter((q) => !q.noTip && q.y !== null && q.y !== undefined).reduce((b, q) => (!b || Math.abs(q.x - xv) < Math.abs(b.x - xv) ? q : b), null);
          return p && Math.abs(p.x - xv) < tol ? { s, p } : null;
        }).filter(Boolean);
        if (!near.length) { cross.setAttribute('visibility', 'hidden'); tipHide(); return; }
        cross.setAttribute('x1', x(near[0].p.x)); cross.setAttribute('x2', x(near[0].p.x)); cross.setAttribute('visibility', 'visible');
        tipShow(evt.clientX + 12, evt.clientY, [el('strong', { text: o.tipTitle ? o.tipTitle(near[0].p.x) : xFmt(near[0].p.x) }), ...near.map((n) => el('div', { text: `${n.s.name}: ${yFmt(n.p.y)}${n.p.live ? ' (today)' : ''}` }))]);
      });
      hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); tipHide(); });
      const legend = series.length > 1 || o.legendAlways
        ? el('div', { class: 'legend' }, series.map((s, i) => el('span', {}, el('i', { class: `key s${i + 1}` }), o.legendLabel ? o.legendLabel(s) : s.name)))
        : null;
      return el('div', { class: 'chart' }, legend, root, o.note ? el('p', { class: 'chart-note', text: o.note }) : null);
    });
  };

  /** Table view for lineChart: one row per point. Options: seriesHeader, xHeader, yHeader, xFormat, yFormat. */
  ui.lineChartTable = (o) => ui.table({
    caption: o.caption || 'Chart data',
    rowHeader: false,
    columns: [
      { key: 'series', label: o.seriesHeader || 'Series' },
      { key: 'x', label: o.xHeader || 'X', numeric: true },
      { key: 'y', label: o.yHeader || 'Value', numeric: true },
    ],
    rows: o.series.flatMap((s) => s.points.filter((p) => !p.noTip).map((p) => ({
      series: s.name,
      x: (o.xFormat || String)(p.x) + (p.live ? ' (today)' : ''),
      y: p.y === null || p.y === undefined ? HIDDEN : (o.yFormat || ((v) => `${v}%`))(p.y),
    }))),
  });

  /**
   * Mirrored columns on one axis: "up" above the line, "down" below, the same scale both ways.
   * columns: [{ label, up, down, tipTitle, tipLines: [string] }]. Options: markers [{ at, label }] (at is a column
   * position, fractions allowed), upLabel, downLabel, ariaLabel, showLegendMarkers.
   */
  ui.columnChart = (o) => {
    const cols = o.columns;
    const markers = o.markers || [];
    const upLabel = o.upLabel || 'Up', downLabel = o.downLabel || 'Down';
    const host = el('div', { class: 'chart' });
    return responsive(host, (W) => {
      const narrow = W < 560;
      const H = narrow ? 240 : 280, m = { l: 44, r: narrow ? 12 : 84, t: 26, b: 30 };
      const plotW = W - m.l - m.r, half = (H - m.t - m.b) / 2, zero = m.t + half;
      const top = niceMax(Math.max(10, ...cols.flatMap((c) => [c.up || 0, c.down || 0])));
      const band = plotW / Math.max(1, cols.length);
      const barW = Math.max(3, Math.min(26, band * 0.62));
      const cx = (i) => m.l + band * (i + 0.5);
      const h = (v) => (v / top) * half;
      const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': o.ariaLabel || `${upLabel} above the line and ${downLabel} below, by column. The table view has every number.` });
      for (const f of [1, 0.5, 0, -0.5, -1]) {
        const yy = zero - f * half;
        root.append(svg('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: f === 0 ? 'baseline' : 'gridline' }));
        root.append(svg('text', { x: m.l - 8, y: yy + 4, 'text-anchor': 'end' }, num(Math.abs(f) * top)));
      }
      const every = Math.ceil(cols.length / Math.max(3, Math.floor(plotW / 70)));
      cols.forEach((c, i) => { if (i % every === 0) root.append(svg('text', { x: cx(i), y: H - 10, 'text-anchor': 'middle' }, c.label)); });
      // Rounded only at the data end, square on the zero line.
      const bar = (x0, y0, len, dir) => {
        const r = Math.min(4, len, barW / 2), e = y0 + dir * len;
        return `M${x0},${y0} V${e - dir * r} Q${x0},${e} ${x0 + r},${e} H${x0 + barW - r} Q${x0 + barW},${e} ${x0 + barW},${e - dir * r} V${y0} Z`;
      };
      const hover = svg('rect', { y: m.t, height: H - m.t - m.b, width: band, class: 'col-hover', visibility: 'hidden' });
      root.append(hover);
      cols.forEach((c, i) => {
        const x0 = cx(i) - barW / 2;
        if (c.up) root.append(svg('path', { d: bar(x0, zero - 1, Math.max(1, h(c.up) - 1), -1), class: 'col s1' }));
        if (c.down) root.append(svg('path', { d: bar(x0, zero + 1, Math.max(1, h(c.down) - 1), 1), class: 'col s2' }));
      });
      let lastLabelX = -99;
      markers.forEach((mk) => {
        const x0 = m.l + mk.at * band;
        if (x0 < m.l || x0 > W - m.r) return;
        root.append(svg('line', { x1: x0, x2: x0, y1: m.t - 4, y2: H - m.b, class: 'release-line' }));
        if (x0 - lastLabelX > 34) { root.append(svg('text', { x: x0, y: m.t - 9, class: 'release-label' }, mk.label)); lastLabelX = x0; }
      });
      if (!narrow) {
        root.append(svg('text', { x: W - m.r + 8, y: zero - 8, class: 'series-label' }, upLabel));
        root.append(svg('text', { x: W - m.r + 8, y: zero + 17, class: 'series-label' }, downLabel));
      }
      cols.forEach((c, i) => {
        const hit = svg('rect', { x: m.l + band * i, y: m.t, width: band, height: H - m.t - m.b, fill: 'transparent' });
        hit.addEventListener('pointermove', (evt) => {
          hover.setAttribute('x', m.l + band * i);
          hover.setAttribute('visibility', 'visible');
          tipShow(evt.clientX + 12, evt.clientY, [el('strong', { text: c.tipTitle || c.label }), ...(c.tipLines || []).map((t) => el('div', { text: t }))]);
        });
        hit.addEventListener('pointerleave', () => { hover.setAttribute('visibility', 'hidden'); tipHide(); });
        root.append(hit);
      });
      const legend = el('div', { class: 'legend' },
        el('span', {}, el('i', { class: 'key s1' }), upLabel),
        el('span', {}, el('i', { class: 'key s2' }), downLabel),
        markers.length ? el('span', {}, el('i', { class: 'key release' }), o.markerLegend || 'Release') : null);
      return el('div', { class: 'chart' }, legend, root);
    });
  };

  /** Table view for columnChart: label, up, down. */
  ui.columnChartTable = (o) => ui.table({
    caption: o.caption || 'Chart data',
    rowHeader: false,
    columns: [{ key: 'label', label: o.labelHeader || 'Column' }, { key: 'up', label: o.upLabel || 'Up', numeric: true }, { key: 'down', label: o.downLabel || 'Down', numeric: true }],
    rows: o.columns.map((c) => ({ label: c.tipTitle || c.label, up: fmt.count(c.up), down: fmt.count(c.down) })),
  });

  /** A Chart | Table switch. Both views are built once; the table is the accessible view of the chart. */
  ui.withTable = (chartNode, tableNode, { value = 'chart', onChange = null, label = 'Show as' } = {}) => {
    const box = el('div', { class: 'view-toggle' });
    const show = (v) => {
      chartNode.hidden = v !== 'chart';
      tableNode.hidden = v !== 'table';
      $$('[data-vt]', box).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vt === v)));
      if (onChange) onChange(v);
    };
    box.append(el('div', { class: 'view-toggle-bar' }, el('div', { class: 'segmented', role: 'group', 'aria-label': label },
      ['chart', 'table'].map((v) => el('button', { type: 'button', 'data-vt': v, 'data-fk': `vt-${v}`, 'aria-pressed': String(v === value), text: v === 'chart' ? 'Chart' : 'Table', onclick: () => show(v) })))), chartNode, tableNode);
    chartNode.hidden = value !== 'chart';
    tableNode.hidden = value !== 'table';
    return box;
  };

  /** Adoption curves (releases). curves: [{ release, released_at, points: [{ weeks, share, live }] }]. */
  const curveSeries = (curves) => curves.map((c) => ({ name: c.release, points: c.points.map((p) => ({ x: p.weeks, y: p.share, live: p.live, noTip: p.weeks <= 0 })) }));
  ui.adoptionChart = (curves, { maxWeeks = 8 } = {}) => ui.lineChart({
    series: curveSeries(curves), xMax: maxWeeks, xTicks: Array.from({ length: Math.floor(maxWeeks / 2) + 1 }, (_, i) => i * 2),
    xFormat: (w) => (w === 0 ? 'Release' : `${w} wk`), tipTitle: (w) => `${Number(w).toFixed(1)} weeks after release`,
    legendLabel: (s) => { const c = curves.find((k) => k.release === s.name); return c && c.released_at ? `${s.name}, released ${shortDate(c.released_at)}` : s.name; },
    ariaLabel: `Adoption of ${curves.map((c) => c.release).join(', ')} by weeks since release. The table view has every number.`,
    note: 'The last point on each line is today, part way through the week.',
  });
  ui.adoptionTable = (curves) => ui.lineChartTable({
    series: curveSeries(curves), caption: 'Adoption by weeks since release', seriesHeader: 'Release', xHeader: 'Weeks since release', yHeader: 'On this release or newer', xFormat: (w) => Number(w).toFixed(1),
  });

  /** Weekly activations chart (Activations page). b is the activations bundle: { series, markers, product, weeks }. */
  ui.activationsChart = (b) => {
    const series = b.series;
    if (!series.length) return ui.empty('No weeks to show yet.');
    const firstDay = Date.parse(`${series[0].start}T00:00:00Z`);
    return ui.columnChart({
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
  ui.activationsTable = (b) => ui.table({
    caption: 'Activations by week',
    rowHeader: true,
    columns: [
      { key: 'week', label: 'Week', render: (w) => `Week of ${dayLabel(w.start)}` },
      { key: 'activated', label: 'Activated', numeric: true, define: 'activated', render: (w) => fmt.count(w.activated) },
      { key: 'first_seen', label: 'First seen', numeric: true, define: 'first_seen', render: (w) => fmt.count(w.first_seen) },
      { key: 'came_back', label: 'Came back', numeric: true, define: 'came_back', render: (w) => fmt.count(w.came_back) },
      { key: 'deactivated', label: 'Deactivated', numeric: true, define: 'deactivated', render: (w) => fmt.count(w.deactivated) },
      { key: 'net', label: 'Net change', numeric: true, define: 'net_change', render: (w) => fmt.signed(w.net) },
    ],
    rows: b.series,
  });

  // ---- define popover

  let openPop = null; // { btn, pop }
  function closePop(restore = false) {
    if (!openPop) return;
    const { btn, pop, off } = openPop;
    openPop = null;
    pop.remove();
    off();
    btn.setAttribute('aria-expanded', 'false');
    if (restore) btn.focus();
  }

  /** A small "How is this counted?" button. Opens the glossary text in place; Esc closes. Returns null for an unknown key. */
  const define = (key) => {
    const g = (window.PSP_GLOSSARY || {})[key];
    if (!g) { if (window.console) console.warn(`PSP.ui.define: no glossary entry for "${key}"`); return null; }
    const btn = el('button', { type: 'button', class: 'define-btn', 'aria-label': `How is "${g.term}" counted?`, 'aria-expanded': 'false', 'aria-haspopup': 'dialog', title: 'How is this counted?', text: '?' });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (openPop && openPop.btn === btn) { closePop(true); return; }
      closePop();
      const pop = el('div', { class: 'popover', role: 'dialog', 'aria-label': g.term }, el('div', { class: 'popover-title', text: g.term }), el('div', { class: 'popover-text', text: g.text }));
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
    });
    return btn;
  };
  define.close = (restore = false) => closePop(restore);
  define.isOpen = () => !!openPop;
  ui.define = define;

  // ---- states

  ui.empty = (text, { title = '' } = {}) => el('div', { class: 'state' }, el('span', { class: 'state-icon', 'aria-hidden': 'true', text: 'i' }), title ? el('strong', { text: title }) : null, el('p', { text }));
  ui.notEnough = (text = 'A rate needs 100 sites in the group.') => el('div', { class: 'state' }, el('span', { class: 'state-icon', 'aria-hidden': 'true', text: '…' }), el('strong', { text: 'Not enough data yet' }), text ? el('p', { text }) : null);
  ui.errorState = (message, { retry = null } = {}) => el('div', { class: 'state is-error', role: 'alert' }, el('span', { class: 'state-icon', 'aria-hidden': 'true', text: '!' }), el('strong', { text: "That didn't load" }), el('p', { text: message }), retry ? el('button', { type: 'button', class: 'btn', text: 'Try again', onclick: retry }) : null);
  ui.skeleton = () => el('div', { class: 'skeleton', 'data-skeleton': '', 'aria-label': 'Loading', role: 'status' }, el('i'), el('i'), el('i'), el('i'));

  /** Fade only this node while the promise runs; never blank it. Returns the promise's result. */
  ui.loading = async (node, promise) => {
    const timer = setTimeout(() => { node.classList.add('is-loading'); node.setAttribute('aria-busy', 'true'); }, 120);
    try { return await promise; } finally { clearTimeout(timer); node.classList.remove('is-loading'); node.removeAttribute('aria-busy'); }
  };

  const STATUS = {
    good: '✓', warning: '!', serious: '‖', critical: '×', neutral: '?',
  };
  const STATUS_ALIAS = { supported: 'good', active: 'good', security: 'warning', slipping: 'warning', eol: 'critical', uninstalled: 'critical', deactivated: 'serious', quiet: 'neutral', unknown: 'neutral' };
  const STATUS_ICON = { quiet: '…' };
  /** Status dot with an icon and a label. Keys: good, warning, serious, critical, neutral, and the aliases supported, active, security, slipping, eol, deactivated, quiet, uninstalled, unknown. */
  ui.status = (statusKey, label) => {
    const key = STATUS[statusKey] ? statusKey : STATUS_ALIAS[statusKey] || 'neutral';
    return el('span', { class: `status status-${key}` }, el('span', { class: 'status-icon', 'aria-hidden': 'true', text: STATUS_ICON[statusKey] || STATUS[key] }), label);
  };

  ui.badge = (text, kind = '') => el('span', { class: `badge${kind ? ` ${kind}` : ''}`, text });

  /** A line that asks for a decision. { text, href, linkLabel, quiet }. */
  ui.callout = ({ text, href, linkLabel = 'See why →', quiet = false } = {}) => el('div', { class: `callout${quiet ? ' is-quiet' : ''}` }, el('span', { class: 'callout-text', text }), href ? el('a', { href, text: linkLabel }) : null);

  // ---- export, copy link

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  /** Download a CSV of what the table shows. columns: [{ key, label, value(row) }]. */
  ui.exportCsv = (filename, columns, rows) => {
    const lines = [columns.map((c) => csvCell(c.label)).join(',')];
    rows.forEach((r) => lines.push(columns.map((c) => csvCell(c.value ? c.value(r) : r[c.key])).join(',')));
    const blob = new Blob([`﻿${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.`);
  };

  ui.copyLink = async () => {
    const href = location.href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      const t = el('textarea', { 'aria-hidden': 'true', style: { position: 'fixed', opacity: '0' } });
      t.value = href;
      document.body.append(t);
      t.select();
      try { document.execCommand('copy'); } catch { /* nothing more to try */ }
      t.remove();
    }
    toast('Link copied');
  };

  // ------------------------------------------------------------------ boot

  function wireShell() {
    $$('[data-role]').forEach((b) => b.addEventListener('click', () => setRole(b.dataset.role)));
    // The browser-only copy ships without the Live switch.
    const live = $('#live');
    if (live) live.addEventListener('change', (e) => setLive(e.target.checked));
    const log = $('#open-access-log');
    if (log) log.addEventListener('click', () => accessLog.open());
    const modal = $('#access-log');
    if (modal) {
      $('[data-close]', modal).addEventListener('click', () => accessLog.close());
      modal.addEventListener('click', (e) => { if (e.target === modal) accessLog.close(); });
      modal.addEventListener('keydown', (e) => trapFocus(modal, e));
    }
    const d = $('#drawer');
    if (d) d.addEventListener('keydown', (e) => trapFocus(d, e));
    const scrim = $('#scrim');
    if (scrim) scrim.addEventListener('click', () => drawer.close());
    const toggle = $('#nav-toggle');
    if (toggle) toggle.addEventListener('click', () => (document.body.classList.contains('nav-open') ? closeNav() : openNav()));
    const navScrim = $('#nav-scrim');
    if (navScrim) navScrim.addEventListener('click', () => closeNav());
    $$('.nav-link').forEach((a) => a.addEventListener('click', () => closeNav(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (define.isOpen()) define.close(true);
      else if (modal && !modal.hidden) accessLog.close();
      else if (drawer.isOpen()) drawer.close();
      else closeNav();
    });
    applyRole();
  }

  async function boot() {
    wireShell();
    try {
      const data = await api('/api/v1/console/products');
      state.products = data.products;
      state.actor = data.actor || '';
    } catch (e) {
      state.products = FALLBACK_PRODUCTS;
      toast(`${browserOnly() ? "Can't load the demo data" : "Can't reach the demo server"}: ${e.message}`, 'error');
    }
    window.addEventListener('hashchange', () => route('nav'));
    await route('nav');
  }

  Object.assign(PSP, {
    $, $$, el, svg, api, view, num, pct, plural, fmt, ago, shortDate, dayLabel, periodLabel, periodShort, spanLabel, toast, attachTip, tip: { show: tipShow, hide: tipHide },
    store, state, scope, productName, productCodes, page, go, setTitle, drawer, accessLog, onLive, onRole, setRole, setLive, trapFocus, ui,
  });
  Object.defineProperty(PSP, 'live', { get: () => state.live });
  Object.defineProperty(PSP, 'role', { get: () => state.role });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
