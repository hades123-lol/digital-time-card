/* The monthly time card, two sides like the paper one: days 1-15 and 16 to the end. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let month = '', side = 0, flipped = false;

  function monthLabel(ym) { return C.fmtDate(`${ym}-01`, { month: 'long', year: 'numeric' }); }

  function card(s, now) {
    const last = C.daysInMonth(month), from = side ? 16 : 1, to = side ? last : 15;
    const rows = [];
    for (let d = from; d <= to; d++) {
      const key = `${month}-${C.pad(d)}`, c = C.computeDay(s, key, now), p = c.day.p, has = c.punches > 0, read = C.readPunches(p);
      // an "in" that never got its "out" gets a question mark beside it
      const lost = (i) => c.missing && i % 2 === 1 && (read.dangling.includes(i - 1) || (read.open === i - 1 && !c.running));
      const off = !c.workday;
      const cls = [off ? 'off' : '', key === now.key ? 'now' : '', c.missing ? 'warn' : '', c.late ? 'late' : ''].join(' ').trim();
      const label = c.day.status ? C.STATUS[c.day.status] : !has ? c.holiday : '';
      const cells = label && !has
        ? [h('td', { colspan: 6, class: `word ${c.day.status}` }, label)]
        : p.map((v, i) => h('td', { class: i === 0 && c.late ? 'red' : '' }, v == null ? (lost(i) ? h('span', { class: 'q' }, '?') : '') : h('span', { class: 'stamp', style: { '--tilt': `${((d * 7 + i * 3) % 5) - 2}` } }, C.fmtTime(v, s.ui.h24, true))));
      const describe = `${C.fmtDate(key, { weekday: 'long', month: 'long', day: 'numeric' })}. ${has ? `${C.fmtDur(c.counted)} counted` : label || 'No record'}${c.missing ? ', a punch is missing' : ''}`;
      rows.push(h('tr', { class: cls, onclick: () => B.editor.open(key) },
        h('th', { scope: 'row' }, h('button', { type: 'button', 'aria-label': describe }, h('b', null, String(d)), h('small', null, C.fmtDate(key, { weekday: 'short' }).slice(0, 2)))),
        cells, h('td', { class: 'sum' }, c.counted ? C.fmtClock(c.counted) : '')));
    }
    const sideTotal = C.periodTotals(s, `${month}-${C.pad(from)}`, `${month}-${C.pad(to)}`, now), monthTotal = C.periodTotals(s, `${month}-01`, `${month}-${C.pad(last)}`, now);
    const end = `${month}-${C.pad(last)}`;
    const upto = Object.keys(s.days).filter((k) => k <= end).reduce((a, k) => a + C.computeDay(s, k, now).counted, s.goal.priorMin);
    return h('article', { class: `timecard side-${side ? 'b' : 'a'}${flipped ? ' flip' : ''}` },
      h('header', null,
        h('div', { class: 'punch-hole', 'aria-hidden': 'true' }),
        h('h2', null, 'Time card'),
        h('dl', null,
          h('div', null, h('dt', null, 'Name'), h('dd', null, s.profile.name || 'Add your name in Settings')),
          h('div', null, h('dt', null, 'Company'), h('dd', null, s.profile.company || 'Not set')),
          h('div', null, h('dt', null, 'Period'), h('dd', null, `${C.fmtDate(`${month}-${C.pad(from)}`, { month: 'long' })} ${from} to ${to}, ${month.slice(0, 4)}`)))),
      h('table', null,
        h('colgroup', null, h('col', { class: 'c-day' }), Array.from({ length: 6 }, () => h('col')), h('col', { class: 'c-sum' })),
        h('thead', null,
          h('tr', null, h('th', { rowspan: 2, scope: 'col' }, 'Day'), h('th', { colspan: 2, scope: 'colgroup' }, 'Morning'), h('th', { colspan: 2, scope: 'colgroup' }, 'Afternoon'), h('th', { colspan: 2, scope: 'colgroup' }, 'Overtime'), h('th', { rowspan: 2, scope: 'col' }, 'Hours')),
          h('tr', null, ['In', 'Out', 'In', 'Out', 'In', 'Out'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, rows)),
      h('footer', null,
        h('div', null, h('span', null, 'This side'), h('b', null, C.fmtClock(sideTotal.counted))),
        h('div', null, h('span', null, 'Whole month'), h('b', null, C.fmtClock(monthTotal.counted))),
        h('div', null, h('span', null, 'Total so far'), h('b', null, C.fmtClock(upto)))));
  }

  B.views.card = {
    title: 'Time card',
    render() {
      const s = B.app.state, now = B.app.now();
      if (!month) { month = now.key.slice(0, 7); side = Number(now.key.slice(8)) > 15 ? 1 : 0; }
      const go = (ym) => { month = ym; flipped = false; B.app.render(); };
      const turn = (v) => { if (v === side) return; side = v; flipped = true; B.app.render(); };
      const totals = C.periodTotals(s, `${month}-01`, `${month}-${C.pad(C.daysInMonth(month))}`, now);
      const stat = (label, value) => h('div', null, h('dt', null, label), h('dd', null, value));
      const node = h('div', { class: 'cardview' },
        h('div', { class: 'view-head' }, h('h1', null, 'Time card'),
          h('div', { class: 'row' }, U.button('Add past days', { icon: 'plus', onclick: () => B.editor.bulk() }), U.button('Print', { icon: 'print', onclick: () => B.reports.openDTR(month) }))),
        h('div', { class: 'card-layout' },
          h('div', { class: 'card-column' },
            h('div', { class: 'card-controls' },
              h('div', { class: 'month' }, U.button('', { kind: 'square', icon: 'left', aria: 'Previous month', onclick: () => go(C.addMonths(month, -1)) }), h('label', null, h('span', { class: 'sr' }, 'Month'), h('strong', null, monthLabel(month)), U.input('month', month, { onclick: (e) => { try { e.target.showPicker(); } catch (x) { /* typing still works */ } }, onchange: (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) go(e.target.value); } })), U.button('', { kind: 'square', icon: 'right', aria: 'Next month', onclick: () => go(C.addMonths(month, 1)) })),
              U.segmented('Side of the card', [[0, '1 to 15'], [1, `16 to ${C.daysInMonth(month)}`]], side, turn)),
            card(s, now)),
          h('aside', { class: 'month-stats' },
            h('h2', null, monthLabel(month)),
            h('dl', { class: 'facts' }, stat('Days present', String(totals.present)), stat('Hours counted', C.fmtDur(totals.counted)), stat('Overtime', C.fmtDur(totals.ot)), stat('Late', C.fmtDur(totals.late)), stat('Left early', C.fmtDur(totals.under)), stat('Absences', String(totals.absent))),
            h('p', { class: 'muted' }, 'Select any day on the card to add or correct its times. A red time in means late.'))));
      flipped = false;
      return node;
    }
  };
})();
