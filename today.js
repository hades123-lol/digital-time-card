/* Today: the punch clock, today's card and the progress toward required hours. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let stamped = null, lcd = null;

  function status(s, now, next) {
    const c = C.computeDay(s, next.key, now), p = c.day.p, t = (v) => C.fmtTime(v, s.ui.h24);
    if (c.running) return `Clocked in since ${t(c.openAt)}`;
    if (c.day.status) return `Marked as ${C.STATUS[c.day.status].toLowerCase()}`;
    if (next.last === 1) return `On break since ${t(p[1])}`;
    if (next.last === 3) return `Timed out at ${t(p[3])}`;
    if (next.last === 5) return 'Done for today';
    if (c.holiday) return `Holiday: ${c.holiday}`;
    if (!c.workday) return 'Rest day';
    if (s.goal.start > now.key) return `OJT starts ${C.fmtDate(s.goal.start, { month: 'short', day: 'numeric' })}`;
    if (now.min > s.sched.in + s.rules.grace) return 'Not timed in yet';
    return `Duty starts ${t(s.sched.in)}`;
  }

  function timeParts(s, now) {
    const t = C.fmtTime(now.min, s.ui.h24, true), sec = C.pad(now.sec), half = s.ui.h24 ? '' : now.min < 720 ? 'AM' : 'PM';
    return { t, sec, half };
  }
  function tick(now) {
    if (!lcd || !lcd.isConnected) return;
    const x = timeParts(B.app.state, now);
    lcd.querySelector('.digits').textContent = x.t;
    lcd.querySelector('.sec').textContent = x.sec;
    lcd.querySelector('.half').textContent = x.half;
  }

  async function doPunch(index) {
    const app = B.app, s = app.state, now = app.now(), next = C.nextPunch(s, now);
    const p = (s.days[next.key] || C.emptyDay()).p, prev = next.last >= 0 ? p[next.last] : null;
    if (prev != null && next.min - prev < 1 && !(await U.confirm({ title: 'Punch again so soon?', message: 'Your last punch was less than a minute ago.', yes: 'Punch anyway' }))) return;
    if (prev != null && next.min < prev) { U.toast('Your last punch is later than the time now. Check it with Edit today.'); return; }
    const key = next.key, min = next.min, label = C.punchLabel(s.sched, index, next.last);
    stamped = { key, index };
    if (s.ui.sound) U.thunk();
    if (navigator.vibrate) navigator.vibrate([0, 160, 35]);
    app.commit((st) => { const d = C.cleanDay(st.days[key] || C.emptyDay()); d.p[index] = min; if (d.status === 'absent') d.status = ''; st.days[key] = d; }, `${label} at ${C.fmtTime(min, s.ui.h24)}`);
    B.store.keep();
  }

  function otherPunch(next) {
    const s = B.app.state; let sheet;
    sheet = U.sheet({ title: 'Punch a different slot', body: h('div', { class: 'stack' },
      h('p', null, `The time now, ${C.fmtTime(next.min, s.ui.h24)}, goes into the slot you choose.`),
      next.others.map((o) => U.button(o.label, { kind: 'block', onclick: () => { sheet.force(); doPunch(o.index); } }))) });
  }

  /* the slip of card that feeds through the slot */
  function strip(s, key, c) {
    const fresh = stamped && stamped.key === key ? stamped.index : -1;
    const cell = (i) => {
      const v = c.day.p[i];
      return h('div', { class: `cell${i === fresh ? ' fresh' : ''}` }, h('span', null, i % 2 ? 'Out' : 'In'), v == null ? h('b', { class: 'none' }, '--:--') : h('b', { class: 'stamp' }, C.fmtTime(v, s.ui.h24, true)));
    };
    return h('button', { type: 'button', class: `strip${fresh >= 0 ? ' feed' : ''}`, 'aria-label': `Edit ${C.fmtDate(key)}`, onclick: () => B.editor.open(key) },
      h('div', { class: 'strip-head' }, h('span', null, C.fmtDate(key, { weekday: 'long', month: 'short', day: 'numeric' })), h('strong', null, C.fmtClock(c.counted))),
      h('div', { class: 'strip-grid' }, [['Morning', 0], ['Afternoon', 2], ['Overtime', 4]].map(([name, i]) => h('div', { class: 'half-col' }, h('em', null, name), cell(i), cell(i + 1)))));
  }

  function clock(s, now) {
    const next = C.nextPunch(s, now), c = C.computeDay(s, next.key, now), x = timeParts(s, now);
    lcd = h('div', { class: 'lcd' },
      h('div', { class: 'lcd-top' }, h('span', null, C.fmtDate(now.key, { weekday: 'long', month: 'long', day: 'numeric' }))),
      h('div', { class: 'lcd-time', role: 'timer', 'aria-label': 'Time now' }, h('span', { class: 'digits' }, x.t), h('span', { class: 'lcd-side' }, h('span', { class: 'half' }, x.half), h('span', { class: 'sec' }, x.sec))),
      h('div', { class: 'lcd-status' }, h('span', { class: c.running ? 'led on' : 'led', 'aria-hidden': 'true' }), h('span', null, status(s, now, next)), c.running ? h('span', { class: 'lcd-run' }, `${C.fmtDur(c.counted)} today`) : null));
    const optional = next.index === 4;
    // green to come in, red to go out, amber for the break
    const kind = next.index == null ? 'done' : next.index === 1 ? 'break' : next.index % 2 ? 'out' : 'in';
    const punch = next.index == null
      ? h('button', { type: 'button', class: 'punch', 'data-kind': 'done', disabled: true }, h('span', null, 'All punches done'))
      : h('button', { type: 'button', class: `punch${optional ? ' quiet' : ''}`, 'data-kind': kind, onclick: () => doPunch(next.index) }, h('span', null, next.label));
    const first = s.profile.name.trim().split(/\s+/)[0];
    const node = h('section', { class: 'clock', 'aria-label': 'Punch clock' },
      h('div', { class: 'machine' },
        h('div', { class: 'plate' }, h('strong', null, 'Bundy'), h('span', null, first ? `${now.min < 720 ? 'Good morning' : now.min < 1080 ? 'Good afternoon' : 'Good evening'}, ${first}` : 'Time recorder')),
        lcd, punch,
        h('div', { class: 'clock-links' }, h('button', { type: 'button', onclick: () => B.editor.open(next.key) }, next.key === now.key ? 'Edit today' : 'Edit this shift'), next.others.length ? h('button', { type: 'button', onclick: () => otherPunch(next) }, 'Punch another slot') : null),
        h('div', { class: 'slot', 'aria-hidden': 'true' })),
      h('div', { class: 'slot-window' }, strip(s, next.key, c)));
    stamped = null;
    return node;
  }

  function progress(s, now) {
    const r = C.summarize(s, now), pct = Math.floor(r.percent);
    const fact = (label, value, note) => h('div', null, h('dt', null, label), h('dd', null, value, note ? h('small', null, note) : null));
    const facts = r.remaining
      ? [fact('Remaining', C.fmtDur(r.remaining)),
        fact('Duty days left', r.finish ? String(r.daysLeft) : 'Not known', r.finish ? `at ${C.fmtDur(r.perDay)} a day, ${r.basis === 'recent' ? 'your recent average' : 'your schedule'}` : 'Set your duty days in Settings'),
        fact('Expected finish', r.finish ? C.fmtDate(r.finish, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Not known'),
        s.goal.target ? fact(`To finish by ${C.fmtDate(s.goal.target, { month: 'short', day: 'numeric' })}`, r.targetDays ? `${C.fmtDur(r.targetPerDay)} a day` : 'Date has passed', r.targetDays ? `over ${r.targetDays} duty days` : 'Pick a new target in Settings') : null]
      : [fact('Requirement complete', r.reached ? C.fmtDate(r.reached) : 'Done', 'Congratulations. Print your time record from Reports.')];
    return h('section', { class: 'progress', 'aria-label': 'Progress' },
      h('h2', null, 'Hours rendered'),
      h('p', { class: 'hero' }, h('b', { 'data-min': r.total }, C.fmtClock(r.total)), h('span', null, `of ${s.goal.hours} hours`)),
      h('div', { class: 'ruler', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Share of required hours' }, h('i', { style: { width: `${r.percent}%` } })),
      h('div', { class: 'ruler-labels' }, h('span', null, '0'), h('strong', null, `${pct}% done`), h('span', null, String(s.goal.hours))),
      s.goal.priorMin ? h('p', { class: 'muted' }, `Includes ${C.fmtDur(s.goal.priorMin)} carried over from before.`) : null,
      h('dl', { class: 'facts' }, facts));
  }

  function week(s, now) {
    const start = C.mondayOf(now.key), days = C.range(start, C.addDays(start, 6)).map((k) => ({ k, c: C.computeDay(s, k, now) }));
    const std = C.standardMinutes(s.sched) || 480, max = Math.max(std, ...days.map((d) => d.c.counted)), total = days.reduce((a, d) => a + d.c.counted, 0);
    return h('section', { class: 'week' },
      h('header', null, h('h2', null, 'This week'), h('strong', null, C.fmtDur(total))),
      h('div', { class: 'bars', style: { '--std': `${(std / max) * 100}%` } }, days.map((d, n) => h('button', { type: 'button', style: { '--n': n }, class: `bar${d.k === now.key ? ' now' : ''}${d.c.workday ? '' : ' off'}`, 'aria-label': `${C.fmtDate(d.k, { weekday: 'long' })}: ${C.fmtDur(d.c.counted)}`, onclick: () => B.editor.open(d.k) },
        h('span', { class: 'value' }, d.c.counted ? C.fmtClock(d.c.counted) : ''), h('span', { class: 'track' }, h('i', { style: { height: `${(d.c.counted / max) * 100}%` } })), h('span', { class: 'day' }, C.fmtDate(d.k, { weekday: 'short' }))))));
  }

  function attention(s, now) {
    const app = B.app, r = C.summarize(s, now), items = [], short = (k) => C.fmtDate(k, { weekday: 'short', month: 'short', day: 'numeric' });
    const item = (title, text, label, run, tone) => h('li', { class: tone || '' }, h('div', null, h('strong', null, title), h('span', null, text)), U.button(label, { kind: 'small', onclick: run }));
    r.missing.slice(-4).reverse().forEach((k) => items.push(item(short(k), 'A time in or out is missing.', 'Fix', () => B.editor.open(k), 'warn')));
    // duty days that passed with nothing written down
    const created = C.toKey(new Date(s.meta.created));
    const from = s.goal.priorMin && created > s.goal.start ? created : s.goal.start, to = C.addDays(now.key, -1);
    if (from <= to) {
      const gaps = C.range(from, to).filter((k) => C.isWorkday(s, k) && !s.days[k]);
      if (gaps.length) items.push(item(`${gaps.length} duty ${gaps.length === 1 ? 'day has' : 'days have'} no record`, gaps.length === 1 ? short(gaps[0]) : `${short(gaps[0])} to ${short(gaps[gaps.length - 1])}. Add them, or mark absences.`, gaps.length === 1 ? 'Add it' : 'Add days', () => (gaps.length === 1 ? B.editor.open(gaps[0]) : B.editor.bulk({ from: gaps[0], to: gaps[gaps.length - 1] }))));
    }
    const count = Object.keys(s.days).length, age = Date.now() - s.meta.lastBackup;
    if ((count >= 3 || s.goal.priorMin) && age > 7 * 864e5) items.push(item('Back up your records', s.meta.lastBackup ? `Last backup was ${Math.floor(age / 864e5)} days ago.` : 'Records live only on this device. Keep a copy somewhere else.', 'Back up', () => B.backup.save()));
    if (app.canInstall()) items.push(item('Install Bundy', 'Open it from your home screen, even without internet.', 'Install', () => app.install()));
    return items.length ? h('section', { class: 'attention' }, h('h2', null, 'Needs your attention'), h('ul', null, items)) : null;
  }

  B.views.today = {
    title: 'Today',
    render() {
      const s = B.app.state, now = B.app.now();
      return h('div', { class: 'today' }, clock(s, now), h('div', { class: 'today-side' }, progress(s, now), attention(s, now), week(s, now)));
    },
    tick
  };
})();
