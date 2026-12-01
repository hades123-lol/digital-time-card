/* First run: three short steps. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let step = 0, draft = null, past = 'none', priorHours = '';

  B.views.setup = {
    title: 'Set up',
    render() {
      const app = B.app, today = app.now().key;
      if (!draft) draft = C.normalizeState(app.state);
      const root = h('div', { class: 'setup' });
      const go = (n) => { step = n; paint(); root.querySelector('h2').focus(); window.scrollTo(0, 0); };
      const profile = (label, key, extra = {}) => U.field(label, U.input('text', draft.profile[key], Object.assign({ maxlength: 120, oninput: (e) => { draft.profile[key] = e.target.value; } }, extra)));
      const time = (label, key) => U.field(label, U.input('time', C.toInput(draft.sched[key]), { oninput: (e) => { const v = C.parseTime(e.target.value); if (v != null) draft.sched[key] = v; } }));

      function paint() {
        let title, fields, check = () => '';
        const error = h('p', { class: 'error', role: 'alert' });
        if (step === 0) {
          title = 'About you';
          fields = [profile('Full name', 'name', { autocomplete: 'name', placeholder: 'As it should appear on your time record' }), profile('Course and year (optional)', 'course', { placeholder: 'e.g. BSIT 4' }), profile('School (optional)', 'school'), profile('Company (optional)', 'company'), profile('Department (optional)', 'department'), profile('Supervisor (optional)', 'supervisor')];
          check = () => (draft.profile.name.trim() ? '' : 'Enter your name to continue.');
        } else if (step === 1) {
          title = 'Your training';
          const hours = U.input('number', draft.goal.hours, { min: 1, max: 5000, inputmode: 'numeric', oninput: (e) => { draft.goal.hours = Number(e.target.value); chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.textContent) === draft.goal.hours))); } });
          const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Common requirements' }, [200, 300, 486, 600].map((n) => h('button', { type: 'button', 'aria-pressed': String(draft.goal.hours === n), onclick: () => { hours.value = n; hours.dispatchEvent(new Event('input')); } }, String(n))));
          fields = [U.field('Required hours', hours), chips,
            U.field('Start date', U.input('date', draft.goal.start, { oninput: (e) => { if (C.isKey(e.target.value)) draft.goal.start = e.target.value; } })),
            U.dayPicker(draft.sched.days, (v) => { draft.sched.days = v; }),
            h('div', { class: 'two' }, time('Duty starts', 'in'), time('Duty ends', 'out')),
            h('div', { class: 'two' }, time('Break starts', 'breakStart'), time('Break ends', 'breakEnd')),
            U.field('Punches per day', U.select([[4, '4: in, break out, break in, out'], [2, '2: in and out, break deducted automatically']], draft.sched.mode, { onchange: (e) => { draft.sched.mode = Number(e.target.value); } }))];
          check = () => (!(Number.isInteger(draft.goal.hours) && draft.goal.hours >= 1 && draft.goal.hours <= 5000) ? 'Required hours must be a whole number from 1 to 5000.' : !draft.sched.days.length ? 'Pick at least one duty day.' : C.standardMinutes(draft.sched) <= 0 ? 'Check your duty and break times.' : '');
        } else {
          title = 'Hours you already rendered';
          const started = draft.goal.start < today;
          if (!started) past = 'none';
          const extra = h('div', null);
          const paintExtra = () => extra.replaceChildren(past === 'total' ? U.field('Total hours so far', U.input('number', priorHours, { min: 0, max: 5000, step: 'any', inputmode: 'decimal', oninput: (e) => { priorHours = e.target.value; } }), 'Use the number your supervisor can confirm.') : past === 'days' ? h('p', { class: 'muted' }, 'Next, you will pick the dates and your usual times. You can correct single days afterwards.') : '');
          const choice = (value, label, note) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'past', checked: past === value, onchange: () => { past = value; paintExtra(); } }), h('span', null, h('strong', null, label), h('small', null, note)));
          fields = started
            ? [h('p', null, 'Lost your paper card, or starting midway? Bring your past hours in.'), h('div', { class: 'stack' }, choice('days', 'Add my past days', 'Best if you need a complete daily time record.'), choice('total', 'Enter one total', 'Quickest. No per-day details.'), choice('none', 'Skip for now', 'You can add them any time.')), extra]
            : [h('p', null, 'Your training has not started yet, so there is nothing to bring in. You are ready.')];
          paintExtra();
          check = () => (past === 'total' && !(Number(priorHours) > 0 && Number(priorHours) <= 5000) ? 'Enter your total hours, from 0.5 to 5000.' : '');
        }
        const next = () => {
          const problem = check(); if (problem) { error.textContent = problem; return; }
          if (step < 2) return go(step + 1);
          const done = draft; for (const k in done.profile) done.profile[k] = done.profile[k].trim();
          done.setup = true; done.goal.priorMin = past === 'total' ? Math.round(Number(priorHours) * 60) : 0;
          const fill = past === 'days';
          draft = null; step = 0; priorHours = ''; past = 'none';
          app.replace(done); app.go('today'); B.store.keep();
          if (fill) B.editor.bulk();
        };
        root.replaceChildren(
          h('div', { class: 'setup-intro' }, h('h1', null, 'Bundy'), h('p', null, 'Your OJT time card, saved on your own device.'),
            h('ol', { class: 'steps' }, ['About you', 'Your training', 'Past hours'].map((t, i) => h('li', { class: i === step ? 'current' : i < step ? 'done' : '', 'aria-current': i === step ? 'step' : null }, h('b', null, String(i + 1)), h('span', null, t)))),
            step === 0 ? h('div', { class: 'have-backup' }, h('p', null, 'Moving from another device?'), B.backup.picker('Restore a backup')) : null),
          h('form', { class: 'setup-form', novalidate: true, onsubmit: (e) => { e.preventDefault(); next(); } },
            h('h2', { tabindex: -1 }, title), h('div', { class: 'stack' }, fields), error,
            h('div', { class: 'row between' }, step ? U.button('Back', { icon: 'left', onclick: () => go(step - 1) }) : h('span', null), h('button', { type: 'submit', class: 'btn primary' }, h('span', null, step === 2 ? 'Start using Bundy' : 'Continue')))));
      }
      paint();
      return root;
    }
  };
})();
