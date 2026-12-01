/* The deactivation question: a faithful copy of the script in console/survey.html. Nothing is sent anywhere. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const PRODUCTS = {
    tl: { name: 'Thrive Leads', version: '11.5', desc: 'Build and show opt-in forms, popups and more.', switching: ['OptinMonster', 'ConvertBox', 'Bloom', 'Convert Pro', 'Elementor popups', 'Popup Maker', "My email service's own forms", 'Something else'] },
    tqb: { name: 'Thrive Quiz Builder', version: '11.4', desc: 'Quizzes and surveys that segment your audience.', switching: ['Interact', 'Typeform', 'Formidable Forms', 'WPForms', 'Quiz and Survey Master', 'Something else'] },
    ta: { name: 'Thrive Apprentice', version: '11.4', desc: 'Online courses and memberships.', switching: ['LearnDash', 'LifterLMS', 'Tutor LMS', 'MemberPress', 'A hosted course platform', 'Something else'] },
  };
  const CLASHES = ['Divi', 'Elementor', 'Astra', 'GeneratePress', 'Kadence', 'WP Rocket', 'LiteSpeed Cache', 'Autoptimize', 'WooCommerce', 'Another Thrive product', 'Something else'];
  const REASONS = [
    ['temporary', "It's temporary. I'm troubleshooting or testing something."],
    ['not_working', "I couldn't get it working."],
    ['hard_to_use', "It's too hard to use."],
    ['broke_after_update', 'It stopped working after an update.'],
    ['conflict', 'It clashes with my theme or another plugin.'],
    ['slow', 'It slowed my site down.'],
    ['missing', "It's missing something I need."],
    ['switching', "I'm switching to another tool."],
    ['price', "It's too expensive, or my license ended."],
    ['not_needed', "I don't need it anymore. The project or site is finished."],
    ['other', 'Something else.'],
  ];
  const PROBLEMS = ['not_working', 'hard_to_use', 'broke_after_update', 'conflict', 'slow'];
  const active = { tl: true, tqb: true, ta: true };
  let current = null;
  let opener = null;

  // "Temporary" first and "Something else" last; the nine between them in a random order for each person.
  function order() {
    const middle = REASONS.slice(1, -1);
    for (let i = middle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [middle[i], middle[j]] = [middle[j], middle[i]];
    }
    return [REASONS[0], ...middle, REASONS[REASONS.length - 1]];
  }

  function drawPlugins() {
    const rows = Object.entries(PRODUCTS).map(([code, p]) => {
      const tr = document.createElement('tr');
      tr.className = active[code] ? '' : 'inactive';
      const name = document.createElement('td');
      name.innerHTML = '<div class="plugin-name"></div><div class="row-actions"></div>';
      name.querySelector('.plugin-name').textContent = p.name;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = active[code] ? 'Deactivate' : 'Activate';
      btn.setAttribute('aria-label', `${active[code] ? 'Deactivate' : 'Activate'} ${p.name}`);
      btn.addEventListener('click', () => (active[code] ? openQuestion(code, btn) : (active[code] = true, $('#done').hidden = true, drawPlugins())));
      name.querySelector('.row-actions').append(btn);
      const desc = document.createElement('td');
      desc.className = 'desc';
      desc.textContent = `${p.desc} Version ${p.version}.`;
      tr.append(name, desc);
      return tr;
    });
    $('#plugins').replaceChildren(...rows);
  }

  function select(label, options) {
    const wrap = document.createElement('label');
    wrap.className = 'follow';
    wrap.textContent = label;
    const s = document.createElement('select');
    s.id = 'follow-up';
    s.append(new Option('Choose one', ''), ...options.map((o) => new Option(o, o)));
    wrap.append(s);
    return wrap;
  }

  function openQuestion(code, from) {
    current = code;
    opener = from;
    const p = PRODUCTS[code];
    $('#q-title').textContent = `Quick question before ${p.name} turns off`;
    $('#reasons').replaceChildren(...order().map(([key, label]) => {
      const row = document.createElement('label');
      row.className = 'reason';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'reason';
      input.value = key;
      input.addEventListener('change', () => choose(key));
      const text = document.createElement('span');
      text.textContent = label;
      row.append(input, text);
      return row;
    }));
    $('#comment').value = '';
    $('#counter').textContent = '0 / 500';
    $('#contact-me').checked = false;
    $('#more').hidden = true;
    $('#contact').hidden = true;
    $('#send').disabled = true;
    privacy();
    $('#scrim').hidden = false;
    $('#reasons input').focus();
  }

  function choose(key) {
    document.querySelectorAll('.follow').forEach((n) => n.remove());
    const row = document.querySelector(`#reasons input[value="${key}"]`).closest('.reason');
    if (key === 'conflict') row.after(select('Which one? (optional)', CLASHES));
    if (key === 'switching') row.after(select('Which one? (optional)', PRODUCTS[current].switching));
    $('#more').hidden = key === 'temporary';
    $('#comment-label').textContent = PROBLEMS.includes(key) ? 'What happened? (optional)' : key === 'missing' ? 'What do you need? (optional)' : 'Tell us more (optional)';
    $('#contact').hidden = !(PROBLEMS.includes(key) && $('#tier').value === 'identified');
    $('#send').disabled = false;
  }

  function privacy() {
    const tier = $('#tier').value;
    $('#privacy').textContent = tier === 'identified'
      ? "Your account is on Help me succeed, so this answer is added to your site's record and our support team can see it."
      : `We get your answer, the product version, and whether you've had it for less than a week. Not your site address or account.${tier === 'anonymous' ? ' This site shares product data, so if you skip, we count the skip with the product version only.' : ' Nothing is sent if you skip.'}`;
  }

  function close(deactivate, sent) {
    $('#scrim').hidden = true;
    if (!deactivate) {
      opener && opener.focus();
      return;
    }
    const p = PRODUCTS[current];
    active[current] = false;
    const tier = $('#tier').value;
    const items = [];
    if (sent) {
      const reason = document.querySelector('#reasons input:checked').value;
      const follow = document.querySelector('#follow-up');
      items.push(`${p.name} ${p.version}, "${REASONS.find((r) => r[0] === reason)[1]}"${follow && follow.value ? `, ${follow.value}` : ''}`);
      if ($('#comment').value.trim()) items.push('The comment, after removing emails, links, phone numbers and license keys');
      items.push(`Within 7 days of activating: no. Site shares product data: ${tier === 'none' ? 'no' : 'yes'}.`);
      if (tier === 'identified') items.push("Added to the site's timeline for support.");
      if (tier === 'identified' && $('#contact-me').checked) items.push('A support ticket from the account, with the site address and this answer.');
    } else if (tier === 'none') {
      items.push('Nothing. The site is not opted in, and skipping sends nothing.');
    } else {
      items.push(`A skip, with ${p.name} ${p.version} only.`);
    }
    $('#done-title').textContent = `${p.name} deactivated. In the demo, this is what would have been sent:`;
    $('#done-list').replaceChildren(...items.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    $('#done').hidden = false;
    drawPlugins();
    $('#done').focus?.();
  }

  $('#cancel').addEventListener('click', () => close(false));
  $('#skip').addEventListener('click', () => close(true, false));
  $('#send').addEventListener('click', () => close(true, true));
  $('#scrim').addEventListener('click', (e) => { if (e.target.id === 'scrim') close(false); });
  $('#comment').addEventListener('input', (e) => { $('#counter').textContent = `${e.target.value.length} / 500`; });
  $('#tier').addEventListener('change', () => {
    privacy();
    const picked = document.querySelector('#reasons input:checked');
    $('#contact').hidden = !(picked && PROBLEMS.includes(picked.value) && $('#tier').value === 'identified');
  });
  document.addEventListener('keydown', (e) => {
    if ($('#scrim').hidden) return;
    if (e.key === 'Escape') close(false);
    if (e.key === 'Tab') {
      // Keep focus inside the question while it's open.
      const nodes = [...$('#dialog').querySelectorAll('button, input, select, textarea')].filter((n) => !n.disabled && n.offsetParent !== null);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  const params = new URLSearchParams(location.search);
  if (['none', 'anonymous', 'identified'].includes(params.get('tier'))) $('#tier').value = params.get('tier');
  drawPlugins();
  openQuestion(PRODUCTS[params.get('product')] ? params.get('product') : 'tl', document.querySelector('#plugins button'));
  window.__screensReady = true;
})();
