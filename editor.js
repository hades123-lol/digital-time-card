/* The day editor (times, status, journal, photos) and the "add past days" form. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  const urls = new Map();

  /* a picture kept on the device, loaded when it is shown */
  function photo(id, alt) {
    const img = h('img', { alt: alt || 'Photo from this day', loading: 'eager' });
    const set = (u) => { img.src = u; };
    if (urls.has(id)) set(urls.get(id));
    else B.store.photos.get(id).then((blob) => { if (!blob) { img.alt = 'Photo is missing'; return; } if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob)); set(urls.get(id)); }).catch(() => { img.alt = 'Photo could not be opened'; });
    return img;
  }
  function viewPhoto(id) { U.sheet({ title: 'Photo', body: h('div', { class: 'viewer' }, photo(id)), wide: true }); }

  const timeFields = (values, indexes, onchange) => {
    const inputs = {};
    const groups = [['Morning', 0, 1], ['Afternoon', 2, 3], ['Overtime', 4, 5]].filter((g) => indexes.includes(g[1]) || indexes.includes(g[2]));
    const node = h('div', { class: 'punch-grid' }, groups.map(([name, a, b]) => h('fieldset', null, h('legend', null, name), [a, b].filter((i) => indexes.includes(i)).map((i) => {
      inputs[i] = U.input('time', C.toInput(values[i]), { oninput: (e) => onchange(i, C.parseTime(e.target.value)) });
      return U.field(i % 2 ? 'Out' : 'In', inputs[i]);
    }))));
    return { node, inputs };
  };
  const scheduleTimes = (s) => (s.sched.mode === 2 ? [s.sched.in, null, null, s.sched.out, null, null] : [s.sched.in, s.sched.breakStart, s.sched.breakEnd, s.sched.out, null, null]);
  /* which time boxes to show: 2-punch users only see lunch boxes if they have data */
  const visibleSlots = (s, p) => (s.sched.mode === 2 && p[1] == null && p[2] == null ? [0, 3, 4, 5] : [0, 1, 2, 3, 4, 5]);

  function open(startKey, options = {}) {
    const app = B.app;
    let key = startKey, draft, original, sheet;
    const body = h('div', { class: 'editor' });
    const snapshot = () => JSON.stringify(draft);
    const load = () => { draft = C.cleanDay(app.state.days[key] || C.emptyDay()); original = snapshot(); };
    const dirty = () => snapshot() !== original;

    function paint() {
      const s = app.state, holiday = C.holidayName(s, key), preview = h('output', { class: 'preview', 'aria-live': 'polite' }), error = h('p', { class: 'error', role: 'alert' });
      const check = () => {
        const o = C.orderPunches(draft.p), now = app.now();
        let problem = o.error;
        const has = draft.p.some((v) => v != null);
        if (has && key > now.key) problem = 'That date has not happened yet. For a planned absence, set the status only.';
        else if (key === now.key && o.p.some((v) => v != null && v > now.min + 5)) problem = 'One of these times is later than the time now.';
        const trial = Object.assign({}, s, { days: { [key]: Object.assign({}, draft, { p: o.p }) } });
        const c = C.computeDay(trial, key);
        const bits = [`Counted ${C.fmtDur(c.counted)}`];
        if (c.late) bits.push(`late ${C.fmtDur(c.late)}`);
        if (c.under) bits.push(`left ${C.fmtDur(c.under)} early`);
        if (c.missing || (c.open >= 0 && key < now.key)) bits.push('a time out is still missing');
        preview.textContent = problem ? '' : `${bits.join(', ')}.`;
        error.textContent = problem; return problem ? null : o.p;
      };
      const times = timeFields(draft.p, visibleSlots(s, draft.p), (i, v) => { draft.p[i] = v; check(); });
      const date = U.input('date', key, { onchange: async (e) => { const next = e.target.value; if (!C.isKey(next)) return; if (dirty() && !(await U.confirm({ title: 'Discard changes?', message: `Your changes to ${C.fmtDate(key)} are not saved yet.`, yes: 'Discard', danger: true }))) { e.target.value = key; return; } key = next; load(); paint(); } });
      const status = U.select(Object.entries(C.STATUS), draft.status, { onchange: (e) => { draft.status = e.target.value; check(); } });
      const credit = U.input('number', draft.credit ? C.fmtHours(draft.credit) : '', { min: 0, max: 24, step: 'any', inputmode: 'decimal', placeholder: '0', oninput: (e) => { const n = Number(e.target.value); draft.credit = n > 0 && n <= 24 ? Math.round(n * 60) : 0; check(); } });
      const note = U.input('text', draft.note, { maxlength: 300, placeholder: 'e.g. Half day, seminar', oninput: (e) => { draft.note = e.target.value; } });
      const tasks = h('textarea', { rows: 5, maxlength: 6000, value: draft.tasks, placeholder: 'What did you work on? What did you learn?', oninput: (e) => { draft.tasks = e.target.value; } });
      const gallery = h('div', { class: 'gallery' });
      const paintPhotos = () => {
        const pick = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', onchange: async (e) => {
          const files = [...e.target.files].slice(0, 8 - draft.photos.length), into = draft;
          for (const f of files) { try { into.photos.push(await B.store.photos.add(await B.store.shrink(f))); } catch (x) { U.toast(x.message || 'The photo could not be saved.'); } }
          paintPhotos();
        } });
        gallery.replaceChildren(...draft.photos.map((id) => h('figure', null, h('button', { type: 'button', class: 'thumb', 'aria-label': 'View photo', onclick: () => viewPhoto(id) }, photo(id)), U.button('', { kind: 'square remove', icon: 'close', aria: 'Remove photo', onclick: () => { draft.photos = draft.photos.filter((x) => x !== id); paintPhotos(); } }))),
          draft.photos.length < 8 ? h('label', { class: 'add-photo' }, U.icon('camera'), h('span', null, 'Add photo'), pick) : '');
      };
      paintPhotos();
      const quick = h('div', { class: 'row' },
        U.button('Use my schedule', { kind: 'small', onclick: () => { const t = scheduleTimes(app.state); t[4] = draft.p[4]; t[5] = draft.p[5]; draft.p = t; paint(); } }),
        U.button('Clear times', { kind: 'small ghost', onclick: () => { draft.p = [null, null, null, null, null, null]; paint(); } }));
      body.replaceChildren(
        U.field('Date', date, holiday ? `Holiday: ${holiday}` : ''),
        h('section', null, times.node, quick, preview, error),
        h('div', { class: 'two' }, U.field('Status', status), U.field('Extra hours to credit', credit, 'For approved work outside your punches')),
        U.field('Remarks (shown on your time record)', note),
        U.field('Accomplishments', tasks), gallery);
      check();
      if (sheet) {
        const save = () => {
          const p = check(); if (!p) { error.scrollIntoView({ block: 'center' }); return; }
          draft.p = p; const copy = C.cleanDay(draft), k = key; sheet.force();
          app.commit((st) => { st.days[k] = copy; }, `Saved ${C.fmtDate(k, { month: 'short', day: 'numeric' })}`);
        };
        const actions = [];
        if (app.state.days[key]) actions.push(U.button('Delete day', { kind: 'ghost danger-text', icon: 'trash', onclick: async () => { if (!(await U.confirm({ title: 'Delete this day?', message: `Times, notes and photos for ${C.fmtDate(key)} will be removed.`, yes: 'Delete day', danger: true }))) return; const k = key; sheet.force(); app.commit((st) => { delete st.days[k]; }, 'Day deleted'); } }));
        actions.push(h('span', { class: 'grow' }), U.button('Save', { kind: 'primary', icon: 'check', onclick: save }));
        sheet.setActions(actions);
      }
      return tasks;
    }

    load();
    sheet = U.sheet({ title: 'Edit day', body, guard: async () => !dirty() || U.confirm({ title: 'Discard changes?', message: 'This day has changes that are not saved yet.', yes: 'Discard', danger: true }) });
    const tasks = paint();
    if (options.focus === 'tasks') tasks.focus();
  }

  /* fill in a range of days at once, e.g. after losing a paper time card */
  function bulk(preset = {}) {
    const app = B.app, s = app.state, today = app.now().key;
    const yesterday = C.addDays(today, -1);
    const o = {
      from: preset.from || (s.goal.start <= yesterday ? s.goal.start : yesterday), to: preset.to || yesterday,
      days: s.sched.days.slice(), skipHolidays: true, overwrite: false, p: scheduleTimes(s)
    };
    const summary = h('output', { class: 'preview big', 'aria-live': 'polite' }), error = h('p', { class: 'error', role: 'alert' });
    let sheet, plan, ordered;
    const addBtn = U.button('Add days', { kind: 'primary', icon: 'plus', onclick: () => {
      const keys = plan.keys, p = ordered; sheet.force();
      app.commit((st) => { for (const k of keys) { const d = C.cleanDay(st.days[k] || C.emptyDay()); d.p = p.slice(); d.status = ''; d.credit = 0; st.days[k] = d; } }, `Added ${keys.length} ${keys.length === 1 ? 'day' : 'days'}`);
    } });
    const check = () => {
      const r = C.orderPunches(o.p); ordered = r.p;
      let problem = r.error;
      if (!problem && !ordered.some((v) => v != null)) problem = 'Enter at least a time in and a time out.';
      if (!problem && C.readPunches(ordered).open >= 0) problem = 'Every time in needs a time out.';
      if (!problem && C.readPunches(ordered).dangling.length) problem = 'Each in and out must come in pairs.';
      if (!problem && !(C.isKey(o.from) && C.isKey(o.to) && o.from <= o.to)) problem = 'The start date must be on or before the end date.';
      if (!problem && o.to > today) problem = 'Past days only. The end date cannot be in the future.';
      plan = problem ? { keys: [] } : C.bulkPlan(s, Object.assign({}, o, { p: ordered }));
      error.textContent = problem;
      if (problem) summary.textContent = '';
      else {
        const sk = plan.skipped, why = [];
        const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        if (sk.off) why.push(many(sk.off, 'rest day'));
        if (sk.holiday) why.push(many(sk.holiday, 'holiday'));
        if (sk.filled) why.push(`${many(sk.filled, 'day')} already recorded`);
        summary.replaceChildren(h('strong', null, `${plan.keys.length} ${plan.keys.length === 1 ? 'day' : 'days'}, ${C.fmtDur(plan.minutes)}`), h('small', null, why.length ? `Skipping ${why.join(', ')}.` : 'No days skipped.'));
      }
      addBtn.disabled = !plan.keys.length;
    };
    const body = h('div', { class: 'editor' },
      h('p', null, 'Put the same times on many past days. You can adjust any single day afterwards.'),
      h('div', { class: 'two' }, U.field('From', U.input('date', o.from, { max: today, oninput: (e) => { o.from = e.target.value; check(); } })), U.field('To', U.input('date', o.to, { max: today, oninput: (e) => { o.to = e.target.value; check(); } }))),
      U.dayPicker(o.days, (v) => { o.days = v; check(); }),
      timeFields(o.p, visibleSlots(s, o.p), (i, v) => { o.p[i] = v; check(); }).node,
      U.toggle('Skip holidays', true, (v) => { o.skipHolidays = v; check(); }),
      U.toggle('Replace days that already have a record', false, (v) => { o.overwrite = v; check(); }),
      summary, error);
    sheet = U.sheet({ title: 'Add past days', body });
    sheet.setActions([h('span', { class: 'grow' }), addBtn]);
    check();
  }

  B.editor = { open, bulk, photo, viewPhoto, scheduleTimes };
})();
