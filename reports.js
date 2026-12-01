/* Printable papers: daily time record, accomplishment report and hour summary. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  const o = { type: 'dtr', month: '', cover: 'all', from: '', to: '', photos: true };

  const who = (s, extra) => h('dl', { class: 'who' }, [
    ['Name', s.profile.name], ['Course', s.profile.course], ['School', s.profile.school], ['Company', s.profile.company], ['Department', s.profile.department], ...extra
  ].filter(([, v]) => v).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
  const signatures = (s) => h('div', { class: 'signs' },
    h('div', null, h('p', null, 'Prepared by'), h('b', null, s.profile.name || ' '), h('span', null, 'Student trainee')),
    h('div', null, h('p', null, 'Verified by'), h('b', null, s.profile.supervisor || ' '), h('span', null, s.profile.supervisorTitle || 'Immediate supervisor')));
  const head = (title) => h('header', { class: 'paper-head' }, h('h2', null, title), h('p', null, 'On-the-job training'));

  function dtrRange() {
    const last = C.daysInMonth(o.month), a = o.cover === 'second' ? 16 : 1, b = o.cover === 'first' ? 15 : last;
    return [`${o.month}-${C.pad(a)}`, `${o.month}-${C.pad(b)}`];
  }
  function dtr(s, now) {
    const [from, to] = dtrRange(), t = (v) => C.fmtTime(v, s.ui.h24, true);
    const rows = C.range(from, to).map((k) => {
      const c = C.computeDay(s, k, now), d = c.day;
      const remark = [d.status ? C.STATUS[d.status] : '', c.holiday && !c.punches ? c.holiday : '', d.note, !s.sched.days.includes(C.weekday(k)) && !c.punches && !d.status ? C.fmtDate(k, { weekday: 'long' }) : '', c.missing ? 'Incomplete' : ''].filter(Boolean).join('; ');
      return h('tr', null, h('th', { scope: 'row' }, String(Number(k.slice(8)))), d.p.map((v) => h('td', null, t(v))), h('td', null, c.counted ? C.fmtClock(c.counted) : ''), h('td', { class: 'remark' }, remark));
    });
    const total = C.periodTotals(s, from, to, now);
    const upto = Object.keys(s.days).filter((k) => k <= to).reduce((a, k) => a + C.computeDay(s, k, now).counted, s.goal.priorMin);
    const period = `${C.fmtDate(from, { month: 'long' })} ${Number(from.slice(8))} to ${Number(to.slice(8))}, ${from.slice(0, 4)}`;
    return h('div', { class: 'paper dtr' }, head('Daily time record'), who(s, [['Period', period]]),
      h('table', null,
        h('colgroup', null, h('col', { class: 'c-day' }), Array.from({ length: 6 }, () => h('col', { class: 'c-time' })), h('col', { class: 'c-hours' }), h('col', null)),
        h('thead', null,
          h('tr', null, h('th', { rowspan: 2 }, 'Day'), h('th', { colspan: 2 }, 'Morning'), h('th', { colspan: 2 }, 'Afternoon'), h('th', { colspan: 2 }, 'Overtime'), h('th', { rowspan: 2 }, 'Hours'), h('th', { rowspan: 2 }, 'Remarks')),
          h('tr', null, ['In', 'Out', 'In', 'Out', 'In', 'Out'].map((x) => h('th', null, x)))),
        h('tbody', null, rows),
        h('tfoot', null, h('tr', null, h('th', { colspan: 7 }, 'Total for this period'), h('td', null, C.fmtClock(total.counted)), h('td', null, '')))),
      h('p', { class: 'carry' }, `Rendered to date: ${C.fmtDur(upto)} of ${s.goal.hours} hours. Remaining: ${C.fmtDur(Math.max(0, s.goal.hours * 60 - upto))}.`),
      h('p', { class: 'certify' }, 'I certify on my honor that this is a true and correct record of the hours of work I performed.'),
      signatures(s));
  }

  const worked = (s, now, from, to) => Object.keys(s.days).filter((k) => k >= from && k <= to).sort().map((k) => ({ k, c: C.computeDay(s, k, now) })).filter((x) => x.c.counted || x.c.day.tasks.trim() || x.c.day.photos.length);
  function accomplishment(s, now) {
    const list = worked(s, now, o.from, o.to), total = list.reduce((a, x) => a + x.c.counted, 0);
    const period = `${C.fmtDate(o.from)} to ${C.fmtDate(o.to)}`;
    return h('div', { class: 'paper accomp' }, head('Accomplishment report'), who(s, [['Period', period]]),
      list.length ? h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Date'), h('th', null, 'Hours'), h('th', null, 'Tasks accomplished'))),
        h('tbody', null, list.map(({ k, c }) => h('tr', null,
          h('th', { scope: 'row' }, C.fmtDate(k, { month: 'short', day: 'numeric' }), h('small', null, C.fmtDate(k, { weekday: 'short' }))),
          h('td', null, c.counted ? C.fmtClock(c.counted) : ''),
          h('td', { class: 'tasks' }, h('p', null, c.day.tasks.trim()), o.photos && c.day.photos.length ? h('div', { class: 'paper-photos' }, c.day.photos.map((id) => B.editor.photo(id))) : null)))),
        h('tfoot', null, h('tr', null, h('th', null, 'Total'), h('td', null, C.fmtClock(total)), h('td', null, ''))))
        : h('p', { class: 'nothing' }, 'No records in this period.'),
      signatures(s));
  }

  function summary(s, now) {
    const r = C.summarize(s, now), keys = Object.keys(s.days).filter((k) => k <= now.key).sort();
    const months = [...new Set(keys.map((k) => k.slice(0, 7)))];
    const rows = months.map((m) => { const t = C.periodTotals(s, `${m}-01`, `${m}-${C.pad(C.daysInMonth(m))}`, now); return h('tr', null, h('th', { scope: 'row' }, C.fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })), h('td', null, String(t.present)), h('td', null, String(t.absent)), h('td', null, C.fmtClock(t.late)), h('td', null, C.fmtClock(t.ot)), h('td', null, C.fmtClock(t.counted))); });
    const period = `${C.fmtDate(keys[0] && keys[0] < s.goal.start ? keys[0] : s.goal.start)} to ${C.fmtDate(r.reached || now.key)}`;
    return h('div', { class: 'paper summary' }, head('Summary of hours rendered'), who(s, [['Period', period]]),
      h('table', null,
        h('thead', null, h('tr', null, ['Month', 'Present', 'Absent', 'Late', 'Overtime', 'Hours'].map((x) => h('th', null, x)))),
        h('tbody', null, s.goal.priorMin ? h('tr', null, h('th', { scope: 'row' }, 'Carried over from earlier'), h('td', { colspan: 4 }, ''), h('td', null, C.fmtClock(s.goal.priorMin))) : null, rows),
        h('tfoot', null, h('tr', null, h('th', null, 'Total'), h('td', null, String(r.present)), h('td', null, String(r.absent)), h('td', null, C.fmtClock(r.lateMin)), h('td', null, C.fmtClock(r.otMin)), h('td', null, C.fmtClock(r.total))))),
      h('p', { class: 'carry' }, r.remaining ? `${C.fmtDur(r.total)} of ${s.goal.hours} required hours rendered. ${C.fmtDur(r.remaining)} remaining.` : `The required ${s.goal.hours} hours were completed${r.reached ? ` on ${C.fmtDate(r.reached)}` : ''}. Total rendered: ${C.fmtDur(r.total)}.`),
      signatures(s));
  }

  async function print(paper) {
    const root = document.getElementById('print-root');
    // wait for pictures so none print blank
    await Promise.all([...paper.querySelectorAll('img')].map((img) => new Promise((done) => { const check = (n) => { if ((img.src && img.complete) || n > 40) done(); else setTimeout(() => check(n + 1), 100); }; check(0); })));
    const copy = paper.cloneNode(true); copy.removeAttribute('style'); // print at full size, not the preview zoom
    root.replaceChildren(copy);
    await Promise.all([...root.querySelectorAll('img')].map((img) => (img.decode ? img.decode().catch(() => {}) : null)));
    const title = document.title, s = B.app.state;
    // the browser offers the page title as the PDF file name
    document.title = `${{ dtr: 'DTR', accomp: 'Accomplishment report', summary: 'Hours summary' }[o.type]} ${s.profile.name} ${o.type === 'dtr' ? o.month : o.type === 'accomp' ? `${o.from} to ${o.to}` : B.app.now().key}`.replace(/\s+/g, ' ').trim();
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  }

  function csv(from, to) {
    const s = B.app.state;
    U.download(`bundy-records-${from}-to-${to}.csv`, C.toCSV(s, from, to, B.app.now()), 'text/csv;charset=utf-8');
    U.toast('Spreadsheet file downloaded');
  }

  function defaults() {
    const s = B.app.state, now = B.app.now();
    if (!o.month) o.month = now.key.slice(0, 7);
    if (!o.from) { o.from = C.mondayOf(now.key); o.to = C.addDays(o.from, 6); }
    return { s, now };
  }

  B.views.reports = {
    title: 'Reports',
    render() {
      const { s, now } = defaults(), preview = h('div', { class: 'preview-frame', tabindex: 0, 'aria-label': 'Report preview' }), options = h('div', { class: 'report-options' });
      let paper;
      const draw = () => { paper = o.type === 'dtr' ? dtr(s, now) : o.type === 'accomp' ? accomplishment(s, now) : summary(s, now); preview.replaceChildren(paper); fit(); };
      // shrink the A4 sheet to the width available on screen
      const fit = () => requestAnimationFrame(() => { if (!paper || !preview.isConnected) return; const room = preview.clientWidth - 24; const k = Math.min(1, room / 760); paper.style.zoom = String(Math.max(0.42, k)); });
      const paintOptions = () => {
        const set = (patch) => { Object.assign(o, patch); paintOptions(); draw(); };
        let controls = null;
        if (o.type === 'dtr') controls = [U.field('Month', U.input('month', o.month, { onchange: (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) set({ month: e.target.value }); } })), U.field('Days', U.select([['all', 'Whole month'], ['first', '1 to 15'], ['second', '16 to end']], o.cover, { onchange: (e) => set({ cover: e.target.value }) }))];
        if (o.type === 'accomp') {
          const week = C.mondayOf(now.key), keys = Object.keys(s.days).sort();
          const quick = [['This week', week, C.addDays(week, 6)], ['Last week', C.addDays(week, -7), C.addDays(week, -1)], ['This month', `${now.key.slice(0, 7)}-01`, `${now.key.slice(0, 7)}-${C.pad(C.daysInMonth(now.key.slice(0, 7)))}`], ['Everything', keys[0] || s.goal.start, now.key]];
          const date = (label, k) => U.field(label, U.input('date', o[k], { onchange: (e) => { if (C.isKey(e.target.value)) { const patch = { [k]: e.target.value }; if (k === 'from' && e.target.value > o.to) patch.to = e.target.value; if (k === 'to' && e.target.value < o.from) patch.from = e.target.value; set(patch); } } }));
          controls = [h('div', { class: 'chips' }, quick.map(([label, a, b]) => h('button', { type: 'button', 'aria-pressed': String(o.from === a && o.to === b), onclick: () => set({ from: a, to: b }) }, label))), h('div', { class: 'two' }, date('From', 'from'), date('To', 'to')), U.toggle('Include photos', o.photos, (v) => set({ photos: v }))];
        }
        const keys = Object.keys(s.days).sort();
        const range = o.type === 'dtr' ? dtrRange() : o.type === 'accomp' ? [o.from, o.to] : [keys[0] || s.goal.start, keys[keys.length - 1] || now.key];
        options.replaceChildren(h('div', { class: 'stack' }, controls),
          h('div', { class: 'stack' }, U.button('Print or save as PDF', { kind: 'primary block', icon: 'print', onclick: () => print(paper) }), U.button('Download spreadsheet (CSV)', { kind: 'block', icon: 'download', onclick: () => csv(range[0], range[1]) })),
          h('p', { class: 'muted' }, 'To get a PDF, choose "Save as PDF" as the printer. Use A4 paper.'));
      };
      paintOptions(); draw();
      if (this.onresize) window.removeEventListener('resize', this.onresize);
      this.onresize = fit; window.addEventListener('resize', fit);
      return h('div', { class: 'reports' },
        h('div', { class: 'view-head' }, h('h1', null, 'Reports'), U.segmented('Report', [['dtr', 'Time record'], ['accomp', 'Accomplishments'], ['summary', 'Summary']], o.type, (v) => { o.type = v; paintOptions(); draw(); })),
        h('div', { class: 'report-layout' }, options, preview));
    }
  };

  B.reports = { openDTR(month) { o.type = 'dtr'; o.month = month; o.cover = 'all'; B.app.go('reports'); } };
})();
