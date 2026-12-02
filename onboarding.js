/* First run: three short steps. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let step = -1, draft = null, past = 'none', priorHours = '';

  B.views.setup = {
    title: 'Set up',
    render() {
      const app = B.app, today = app.now().key;
      if (!draft) draft = C.normalizeState(app.state);
      const root = h('div', { class: 'setup' });
      const go = (n) => { step = n; paint(true); const f = root.querySelector('[tabindex="-1"]'); if (f) f.focus({ preventScroll: true }); window.scrollTo(0, 0); };
      const profile = (label, key, extra = {}) => U.field(label, U.input('text', draft.profile[key], Object.assign({ maxlength: 120, oninput: (e) => { draft.profile[key] = e.target.value; } }, extra)));
      const time = (label, key) => { const f = U.field(label, U.input('time', C.toInput(draft.sched[key]), { oninput: (e) => { const v = C.parseTime(e.target.value); if (v != null) draft.sched[key] = v; } })); f.classList.add('keep'); return f; };

      const keep = (el) => { el.classList.add('keep'); return el; };
      const full = (el) => { el.classList.add('full'); return el; };
      const group = (title, ...nodes) => h('section', { class: 'onb-group' }, title ? h('h3', null, title) : null, h('div', { class: 'form-grid' }, nodes));
      const NAMES = ['About you', 'Your training', 'Past hours'];
      const themeBtn = () => { const b = h('button', { type: 'button', class: 'theme-btn', onclick: (e) => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', e.currentTarget) }, h('span', { class: 'tglyph' }), h('span', { class: 't' }, document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark')); b.setAttribute('aria-label', `Switch to ${document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'} mode`); return b; };
      const enter = (nodes, cls = 'swap') => nodes.forEach((el, i) => { if (!el) return; el.style.setProperty('--i', i); el.classList.add(cls); });

      /* the first thing anyone sees: what Bundy is, and one clear button */
      function welcome(animate) {
        const go0 = () => go(0);
        const parts = [
          h('span', { class: 'logo big', 'aria-hidden': 'true' }, 'B'),
          h('h1', { tabindex: -1 }, 'Bundy'),
          h('p', { class: 'welcome-lead' }, 'Your OJT time card, kept on your own device.'),
          h('div', { class: 'welcome-actions' }, h('button', { type: 'button', class: 'btn primary big', onclick: go0 }, h('span', null, 'Get started')), B.backup.picker('Restore a backup', { kind: 'ghost' }))];
        const points = h('ul', { class: 'welcome-points' }, ['Punch in and out with one tap.', 'Watch your required hours fill up.', 'Print your time record when you finish.'].map((t) => h('li', null, t)));
        root.replaceChildren(h('div', { class: 'welcome' }, h('div', { class: 'onb-top' }, h('span', null), themeBtn()), h('div', { class: 'welcome-main' }, parts), points, h('p', { class: 'welcome-note' }, 'Everything stays on this phone or computer. No account, no sign-in.')));
        if (animate !== false) enter([...parts, points], 'rise');
      }

      function paint(animate) {
        if (step < 0) return welcome(animate);
        let title, lead, fields, check = () => '';
        const error = h('p', { class: 'error', role: 'alert' });
        if (step === 0) {
          title = 'About you'; lead = 'This is how your name appears on printed time records.';
          fields = [group('You', full(profile('Full name', 'name', { autocomplete: 'name', placeholder: 'As it should appear on your time record' })), profile('Course and year', 'course', { placeholder: 'e.g. BSIT 4' }), profile('School', 'school')),
            group('Where you train', full(profile('Company', 'company')), profile('Department', 'department'), profile('Supervisor', 'supervisor'))];
          check = () => (draft.profile.name.trim() ? '' : 'Enter your name to continue.');
        } else if (step === 1) {
          title = 'Your training'; lead = 'Bundy uses this to count your hours and estimate your finish date.';
          const hours = U.input('number', draft.goal.hours, { min: 1, max: 5000, inputmode: 'numeric', oninput: (e) => { draft.goal.hours = Number(e.target.value); chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.textContent) === draft.goal.hours))); } });
          const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Common requirements' }, [200, 300, 486, 600].map((n) => h('button', { type: 'button', 'aria-pressed': String(draft.goal.hours === n), onclick: () => { hours.value = n; hours.dispatchEvent(new Event('input')); } }, String(n))));
          fields = [group('Requirement', keep(U.field('Required hours', hours)), keep(U.field('Start date', U.input('date', draft.goal.start, { oninput: (e) => { if (C.isKey(e.target.value)) draft.goal.start = e.target.value; } }))), full(chips)),
            group('Schedule', full(U.dayPicker(draft.sched.days, (v) => { draft.sched.days = v; })), time('Duty starts', 'in'), time('Duty ends', 'out'), time('Break starts', 'breakStart'), time('Break ends', 'breakEnd'),
              full(U.field('Punches per day', U.select([[4, '4: in, break out, break in, out'], [2, '2: in and out, break deducted automatically']], draft.sched.mode, { onchange: (e) => { draft.sched.mode = Number(e.target.value); } }))))];
          check = () => (!(Number.isInteger(draft.goal.hours) && draft.goal.hours >= 1 && draft.goal.hours <= 5000) ? 'Required hours must be a whole number from 1 to 5000.' : !draft.sched.days.length ? 'Pick at least one duty day.' : C.standardMinutes(draft.sched) <= 0 ? 'Check your duty and break times.' : '');
        } else {
          title = 'Hours you already rendered'; lead = 'Lost your paper card, or starting midway? Bring your past hours in.';
          const started = draft.goal.start < today;
          if (!started) past = 'none';
          const extra = h('div', null);
          const paintExtra = () => extra.replaceChildren(past === 'total' ? U.field('Total hours so far', U.input('number', priorHours, { min: 0, max: 5000, step: 'any', inputmode: 'decimal', oninput: (e) => { priorHours = e.target.value; } }), 'Use the number your supervisor can confirm.') : past === 'days' ? h('p', { class: 'muted' }, 'Next, you will pick the dates and your usual times. You can correct single days afterwards.') : '');
          const choice = (value, label, note) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'past', checked: past === value, onchange: () => { past = value; paintExtra(); } }), h('span', null, h('strong', null, label), h('small', null, note)));
          fields = started
            ? [h('div', { class: 'stack' }, choice('days', 'Add my past days', 'Best if you need a complete daily time record.'), choice('total', 'Enter one total', 'Quickest. No per-day details.'), choice('none', 'Skip for now', 'You can add them any time.')), extra]
            : [h('p', { class: 'onb-lead' }, 'Your training has not started yet, so there is nothing to bring in. You are ready.')];
          paintExtra();
          check = () => (past === 'total' && !(Number(priorHours) > 0 && Number(priorHours) <= 5000) ? 'Enter your total hours, from 0.5 to 5000.' : '');
        }
        const next = () => {
          const problem = check(); if (problem) { error.textContent = problem; return; }
          if (step < 2) return go(step + 1);
          const done = draft; for (const k in done.profile) done.profile[k] = done.profile[k].trim();
          done.setup = true; done.goal.priorMin = past === 'total' ? Math.round(Number(priorHours) * 60) : 0;
          const fill = past === 'days';
          draft = null; step = -1; priorHours = ''; past = 'none';
          app.replace(done); app.go('today'); B.store.keep();
          if (fill) B.editor.bulk();
        };
        const last = step === 2;
        const bar = h('ol', { class: 'onb-steps' }, NAMES.map((t, i) => h('li', { class: i === step ? 'current' : i < step ? 'done' : '', 'aria-current': i === step ? 'step' : null }, h('i', null, h('u', null)), h('span', null, t))));
        const head = [h('div', { class: 'onb-top' }, h('a', { class: 'onb-brand', href: '#', onclick: (e) => { e.preventDefault(); go(-1); } }, h('span', { class: 'logo' }, 'B'), h('b', null, 'Bundy')), themeBtn())];
        const card = h('form', { class: 'onb-card', novalidate: true, onsubmit: (e) => { e.preventDefault(); next(); } },
          bar, h('div', { class: 'onb-title' }, h('h2', { tabindex: -1 }, title), lead ? h('p', { class: 'onb-lead' }, lead) : null),
          h('div', { class: 'onb-fields' }, fields), error,
          h('div', { class: 'onb-actions' }, h('button', { type: 'button', class: 'btn', onclick: () => go(step - 1) }, U.icon('left'), h('span', null, 'Back')), h('button', { type: 'submit', class: 'btn primary' }, h('span', null, last ? 'Start using Bundy' : 'Continue'), last ? null : U.icon('right'))));
        root.replaceChildren(h('div', { class: 'onb' }, ...head, card));
        if (animate) enter([bar, card.querySelector('.onb-title'), ...card.querySelectorAll('.onb-fields > *'), card.querySelector('.onb-actions')]);
      }
      paint();
      return root;
    }
  };
})();
