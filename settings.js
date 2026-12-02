/* Settings. Every change is saved as soon as it is made. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let lead = 10, until = '', current = null;

  const section = (title, ...children) => h('section', { class: 'group' }, h('h2', null, title), h('div', { class: 'stack' }, children));
  const save = (mutator, message = 'Saved') => { B.app.set(mutator); U.toast(message); };

  const text = (label, key, extra = {}) => U.field(label, U.input('text', B.app.state.profile[key], Object.assign({ maxlength: 120, onchange: (e) => save((s) => { s.profile[key] = e.target.value.trim(); }) }, extra)));
  const number = (label, value, min, max, apply, hint) => U.field(label, U.input('number', value, { min, max, step: 'any', inputmode: 'decimal', onchange: (e) => { const n = Number(e.target.value); if (e.target.value === '' || !(n >= min && n <= max)) { e.target.value = value; U.toast(`Enter a number from ${min} to ${max}.`); return; } value = n; save((s) => apply(s, n)); } }), hint);
  const time = (label, key) => U.field(label, U.input('time', C.toInput(B.app.state.sched[key]), { onchange: (e) => { const v = C.parseTime(e.target.value); if (v == null) { e.target.value = C.toInput(B.app.state.sched[key]); return; } save((s) => { s.sched[key] = v; }); refreshStandard(); } }));
  let standardNote = null;
  const refreshStandard = () => { if (standardNote) standardNote.textContent = `That is ${C.fmtDur(C.standardMinutes(B.app.state.sched))} of duty in a full day.`; };

  function holidays() {
    const box = h('div', { class: 'stack' });
    const paint = () => {
      const s = B.app.state, year = Number(B.app.now().key.slice(0, 4));
      const custom = Object.keys(s.holidays.custom).sort();
      const date = U.input('date', ''), name = U.input('text', '', { maxlength: 80, placeholder: 'e.g. Foundation day' });
      box.replaceChildren(
        U.toggle('Count Philippine regular holidays', s.holidays.auto, (v) => { save((st) => { st.holidays.auto = v; }); paint(); }, "Add the two Eid holidays and special non-working days below once they're announced."),
        s.holidays.auto ? h('details', null, h('summary', null, `Regular holidays in ${year} and ${year + 1}`), h('ul', { class: 'plain' }, [year, year + 1].flatMap((y) => Object.entries(C.regularHolidays(y)).sort().map(([k, n]) => h('li', null, h('span', null, C.fmtDate(k)), h('span', null, n)))))) : null,
        h('h3', null, 'Other days without duty'),
        custom.length ? h('ul', { class: 'plain' }, custom.map((k) => h('li', null, h('span', null, C.fmtDate(k)), h('span', null, s.holidays.custom[k]), U.button('', { kind: 'square ghost', icon: 'trash', aria: `Remove ${C.fmtDate(k)}`, onclick: () => { save((st) => { delete st.holidays.custom[k]; }, 'Removed'); paint(); } })))) : h('p', { class: 'muted' }, 'None added.'),
        h('div', { class: 'add-row' }, U.field('Date', date), U.field('Name', name), U.button('Add', { icon: 'plus', onclick: () => { if (!C.isKey(date.value)) { U.toast('Pick a date first.'); date.focus(); return; } save((st) => { st.holidays.custom[date.value] = name.value.trim() || 'No duty'; }, 'Added'); paint(); } })));
    };
    paint(); return box;
  }

  function install() {
    const app = B.app;
    if (app.installed()) return h('p', null, 'Bundy is installed on this device.');
    if (app.canInstall()) return h('div', { class: 'stack' }, h('p', null, 'Put Bundy on your home screen or desktop. It opens in its own window and works offline.'), U.button('Install Bundy', { kind: 'primary', icon: 'phone', onclick: () => app.install() }));
    if (location.protocol === 'file:') return h('p', null, 'You opened the files directly, so installing is not available. Run it with Live Server in VS Code, or upload the folder to a host with HTTPS.');
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return h('p', null, ios ? 'In Safari, tap the Share button, then "Add to Home Screen".' : 'Open the browser menu and choose "Install app" or "Add to Home screen". The address must start with https, or be localhost.');
  }


  /* light, dark or automatic, each drawn as it will look */
  function themes() {
    const pick = (v, el) => { B.app.setTheme(v, el); setTimeout(summary, 0); };
    return h('fieldset', { class: 'themes' }, h('legend', { class: 'sr' }, 'Theme'),
      [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Automatic']].map(([v, name]) => h('label', { class: 'swatch', 'data-mode': v },
        h('input', { type: 'radio', name: 'theme', value: v, checked: B.app.state.ui.theme === v, onchange: (e) => pick(v, e.target.parentNode.querySelector('.sw-art')) }),
        h('span', { class: 'sw-art' }, h('i')), h('span', { class: 'sw-name' }, name))));
  }
  const summary = () => { const el = document.querySelector('.settings-list [data-id="look"] span'); const s = B.app.state; if (el) el.textContent = `${{ auto: 'Automatic', light: 'Light', dark: 'Dark' }[s.ui.theme]}, ${s.ui.h24 ? '24-hour' : '12-hour'} time`; };

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daysLabel = (d) => (d.join() === '1,2,3,4,5' ? 'Mon to Fri' : d.length ? [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => DAYS[x]).join(', ') : 'No duty days');
  const wide = () => window.matchMedia('(min-width: 900px)').matches;

  B.views.settings = {
    title: 'Settings',
    render() {
      const s = B.app.state, now = B.app.now();
      if (!current && wide()) current = 'look';
      if (!until) until = s.goal.target && s.goal.target > now.key ? s.goal.target : C.summarize(s, now).finish || C.addMonths(now.key.slice(0, 7), 4) + '-01';
      const photoCount = Object.values(s.days).reduce((a, d) => a + d.photos.length, 0);
      const when = (k) => C.fmtTime(s.sched[k], s.ui.h24);
      const customCount = Object.keys(s.holidays.custom).length;

      const panels = [
        { id: 'look', title: 'Appearance', summary: `${{ auto: 'Automatic', light: 'Light', dark: 'Dark' }[s.ui.theme]}, ${s.ui.h24 ? '24-hour' : '12-hour'} time`, body: () => [
          h('p', { class: 'muted' }, 'Pick how Bundy looks. Automatic follows your device.'), themes(),
          U.toggle('24-hour time', s.ui.h24, (v) => { save((st) => { st.ui.h24 = v; }); summary(); }),
          U.toggle('Punch sound', s.ui.sound, (v) => { save((st) => { st.ui.sound = v; }); if (v) U.thunk(); })] },
        { id: 'details', title: 'Your details', summary: [s.profile.name || 'Not set', s.profile.company].filter(Boolean).join(', '), body: () => [
          text('Full name', 'name', { autocomplete: 'name' }), text('Course and year', 'course'), text('School', 'school'), text('Company', 'company'), text('Department', 'department'), text('Supervisor', 'supervisor'), text("Supervisor's position", 'supervisorTitle')] },
        { id: 'hours', title: 'Hour requirement', summary: `${s.goal.hours} hours, starting ${C.fmtDate(s.goal.start, { month: 'short', day: 'numeric' })}`, body: () => [
          number('Required hours', s.goal.hours, 1, 5000, (st, n) => { st.goal.hours = Math.round(n); }),
          number('Hours rendered before using Bundy', Number(C.fmtHours(s.goal.priorMin)), 0, 5000, (st, n) => { st.goal.priorMin = Math.round(n * 60); }, 'Only hours that are not entered day by day, or they will be counted twice.'),
          U.field('OJT start date', U.input('date', s.goal.start, { onchange: (e) => { if (C.isKey(e.target.value)) save((st) => { st.goal.start = e.target.value; }); } })),
          U.field('Target finish date (optional)', U.input('date', s.goal.target, { onchange: (e) => save((st) => { st.goal.target = C.isKey(e.target.value) ? e.target.value : ''; }) }), 'Shows how many hours a day you need to make it.')] },
        { id: 'schedule', title: 'Work schedule', summary: `${daysLabel(s.sched.days)}, ${when('in')} to ${when('out')}`, body: () => {
          standardNote = h('p', { class: 'muted' }); refreshStandard();
          return [U.dayPicker(s.sched.days, (v) => save((st) => { st.sched.days = v; })),
            h('div', { class: 'two' }, time('Duty starts', 'in'), time('Duty ends', 'out')),
            h('div', { class: 'two' }, time('Break starts', 'breakStart'), time('Break ends', 'breakEnd')), standardNote,
            U.field('Punches per day', U.select([[4, '4: in, break out, break in, out'], [2, '2: in and out, break deducted automatically']], s.sched.mode, { onchange: (e) => save((st) => { st.sched.mode = Number(e.target.value); }) }))]; } },
        { id: 'rules', title: 'How hours are counted', summary: `Grace ${s.rules.grace} min, ${s.rules.block === 1 ? 'exact minutes' : s.rules.block === 60 ? 'whole hours' : `${s.rules.block}-minute blocks`}`, body: () => [
          h('p', { class: 'muted' }, 'Ask your coordinator which rules your school follows.'),
          U.toggle('Count time before duty starts', s.rules.countEarly, (v) => save((st) => { st.rules.countEarly = v; })),
          U.toggle('Count overtime', s.rules.countOT, (v) => save((st) => { st.rules.countOT = v; })),
          number('Grace period for lateness, in minutes', s.rules.grace, 0, 180, (st, n) => { st.rules.grace = Math.round(n); }),
          number('Most hours counted in one day', Number(C.fmtHours(s.rules.capMin)), 0, 24, (st, n) => { st.rules.capMin = Math.round(n * 60); }, 'Enter 0 for no limit.'),
          U.field('Count each day in blocks of', U.select([[1, 'Exact minutes'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, 'Whole hours']], s.rules.block, { onchange: (e) => save((st) => { st.rules.block = Number(e.target.value); }) }), 'Leftover minutes below one block are dropped.')] },
        { id: 'holidays', title: 'Holidays', summary: `${s.holidays.auto ? 'Philippine holidays on' : 'Holidays off'}${customCount ? `, ${customCount} of your own` : ''}`, body: () => [holidays()] },
        { id: 'reminders', title: 'Reminders', summary: 'Calendar alerts for time in and out', body: () => [
          h('p', null, "Add time in and time out reminders to your phone's calendar. They ring even when Bundy is closed."),
          h('div', { class: 'two' }, U.field('Remind me', U.select([[0, 'At the exact time'], [5, '5 minutes before'], [10, '10 minutes before'], [30, '30 minutes before']], lead, { onchange: (e) => { lead = Number(e.target.value); } })), U.field('Repeat until', U.input('date', until, { onchange: (e) => { if (C.isKey(e.target.value)) until = e.target.value; } }))),
          U.button('Download calendar file', { icon: 'download', onclick: () => { const st = B.app.state, today = B.app.now().key; if (!st.sched.days.length) return U.toast('Pick at least one duty day first.'); if (until < today) return U.toast('Pick a repeat date in the future.'); U.download('bundy-reminders.ics', C.toICS(st, today, until, lead), 'text/calendar;charset=utf-8'); U.toast('Open the downloaded file to add the reminders.'); } }),
          h('p', { class: 'muted' }, 'Holidays still ring. Delete those in your calendar if you like.')] },
        { id: 'backup', title: 'Backup and data', summary: s.meta.lastBackup ? `Last backup ${new Date(s.meta.lastBackup).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}` : 'No backup yet', body: () => {
          const persisted = h('p', { class: 'muted' });
          if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then((v) => { persisted.textContent = v ? 'This browser has agreed to keep your data.' : 'The browser may clear data if space runs very low. Back up regularly.'; }).catch(() => {});
          return [h('p', null, `${Object.keys(s.days).length} days and ${photoCount} photos are saved on this device only.`),
            h('p', { class: 'muted' }, s.meta.lastBackup ? `Last backup: ${new Date(s.meta.lastBackup).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}` : 'No backup yet.'), persisted,
            h('div', { class: 'row wrap' }, U.button('Download backup', { kind: 'primary', icon: 'download', onclick: async () => { await B.backup.save(); B.app.render(); } }), B.backup.canShare() ? U.button('Share backup', { icon: 'share', onclick: () => B.backup.share() }) : null, B.backup.picker('Restore from file')),
            h('hr', null),
            U.button('Erase everything', { kind: 'ghost danger-text', icon: 'trash', onclick: async () => { if (!(await U.confirm({ title: 'Erase everything?', message: 'All time records, journal entries, photos and settings on this device will be deleted. This cannot be undone. Download a backup first if you may need them.', yes: 'Erase everything', danger: true }))) return; B.app.reset(); } })]; } },
        { id: 'install', title: 'Install the app', summary: B.app.installed() ? 'Installed on this device' : 'Open it from your home screen', body: () => [install()] }
      ];
      const open = panels.find((p) => p.id === current);
      const choose = (id) => { current = id; B.app.render('swap'); window.scrollTo(0, 0); };
      const list = h('nav', { class: 'settings-list', 'aria-label': 'Settings sections' }, panels.map((p) => h('button', { type: 'button', 'data-id': p.id, 'aria-current': p.id === current ? 'true' : null, onclick: () => choose(p.id) }, h('strong', null, p.title), h('span', null, p.summary))));
      const detail = h('div', { class: 'settings-detail' }, open ? [
        h('button', { type: 'button', class: 'back', onclick: () => choose(null) }, U.icon('left'), h('span', null, 'Settings')),
        h('section', { class: 'group' }, h('h2', null, open.title), h('div', { class: 'stack' }, open.body()))] : null);
      return h('div', { class: `settings${open ? ' has-detail' : ''}` }, h('div', { class: 'view-head' }, h('h1', null, 'Settings')), h('div', { class: 'settings-layout' }, list, detail));
    }
  };
})();
