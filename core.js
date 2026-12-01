/* Bundy core: dates, time math, hour computation and exports.
   Nothing here touches the page, so it can be tested with plain Node. */
(function (root) {
  'use strict';
  const B = root.Bundy || (root.Bundy = {});

  /* ---------- dates are "YYYY-MM-DD" keys in local time ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const isKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && toKey(fromKey(k)) === k;
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
  const weekday = (k) => fromKey(k).getDay();
  const mondayOf = (k) => addDays(k, -((weekday(k) + 6) % 7));
  const range = (from, to) => { const out = []; for (let k = from; k <= to && out.length < 1500; k = addDays(k, 1)) out.push(k); return out; };
  const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const fmtDate = (k, opts) => fromKey(k).toLocaleDateString('en-PH', opts || { month: 'short', day: 'numeric', year: 'numeric' });

  /* ---------- times are minutes after midnight of the record's date ---------- */
  const parseTime = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); if (!m) return null; const v = Number(m[1]) * 60 + Number(m[2]); return Number(m[1]) < 24 && Number(m[2]) < 60 ? v : null; };
  const toInput = (v) => (v == null ? '' : `${pad(Math.floor(v / 60) % 24)}:${pad(v % 60)}`);
  function fmtTime(v, h24, bare) {
    if (v == null) return '';
    const t = ((v % 1440) + 1440) % 1440, h = Math.floor(t / 60), m = pad(t % 60);
    if (h24) return `${pad(h)}:${m}`;
    return `${h % 12 || 12}:${m}${bare ? '' : h < 12 ? ' AM' : ' PM'}`;
  }
  const fmtDur = (min) => { const v = Math.max(0, Math.round(min)), h = Math.floor(v / 60), m = v % 60; return m ? `${h}h ${pad(m)}m` : `${h}h`; };
  const fmtClock = (min) => { const v = Math.max(0, Math.round(min)); return `${Math.floor(v / 60)}:${pad(v % 60)}`; };
  const fmtHours = (min) => String(Math.round((min / 60) * 100) / 100);

  const SLOTS = ['Morning in', 'Morning out', 'Afternoon in', 'Afternoon out', 'Overtime in', 'Overtime out'];
  const STATUS = { '': 'On duty', absent: 'Absent', holiday: 'Holiday', leave: 'Excused', suspended: 'Suspended' };

  /* ---------- state ---------- */
  function defaultState(today) {
    return {
      v: 1, setup: false,
      profile: { name: '', school: '', course: '', company: '', department: '', supervisor: '', supervisorTitle: '' },
      goal: { hours: 486, priorMin: 0, start: today || toKey(new Date()), target: '' },
      sched: { days: [1, 2, 3, 4, 5], in: 480, out: 1020, breakStart: 720, breakEnd: 780, mode: 4 },
      rules: { grace: 0, countEarly: true, countOT: true, capMin: 0, block: 1 },
      holidays: { auto: true, custom: {} },
      ui: { theme: 'auto', h24: false, sound: true },
      days: {},
      meta: { lastBackup: 0, created: Date.now() }
    };
  }
  const emptyDay = () => ({ p: [null, null, null, null, null, null], status: '', credit: 0, note: '', tasks: '', photos: [] });
  const isBlank = (d) => !d || (d.p.every((v) => v == null) && !d.status && !d.credit && !d.note.trim() && !d.tasks.trim() && !d.photos.length);

  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max || 200) : '');
  const int = (v, lo, hi, dflt) => { const n = Math.round(Number(v)); return v !== null && v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : dflt; };
  const punch = (v) => (v == null ? null : int(v, 0, 2879, null));
  function cleanDay(raw) {
    const d = emptyDay(); if (!raw || typeof raw !== 'object') return d;
    if (Array.isArray(raw.p)) d.p = d.p.map((_, i) => punch(raw.p[i]));
    d.status = Object.prototype.hasOwnProperty.call(STATUS, raw.status) ? raw.status : '';
    d.credit = int(raw.credit, 0, 1440, 0); d.note = str(raw.note, 300); d.tasks = str(raw.tasks, 6000);
    d.photos = Array.isArray(raw.photos) ? raw.photos.filter((x) => typeof x === 'string' && /^[\w-]{1,60}$/.test(x)).slice(0, 12) : [];
    return d;
  }
  /* accepts anything (a backup file, old storage) and returns a safe state */
  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !raw.days || typeof raw.days !== 'object') throw new Error('This is not Bundy data.');
    const s = defaultState(), r = raw;
    s.setup = !!r.setup;
    for (const k in s.profile) s.profile[k] = str(r.profile && r.profile[k], 120);
    const g = r.goal || {}; s.goal.hours = int(g.hours, 1, 5000, 486); s.goal.priorMin = int(g.priorMin, 0, 300000, 0); if (isKey(g.start)) s.goal.start = g.start; s.goal.target = isKey(g.target) ? g.target : '';
    const c = r.sched || {};
    if (Array.isArray(c.days)) s.sched.days = [...new Set(c.days.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
    for (const k of ['in', 'out', 'breakStart', 'breakEnd']) s.sched[k] = int(c[k], 0, 1439, s.sched[k]);
    s.sched.mode = c.mode === 2 ? 2 : 4;
    const u = r.rules || {}; s.rules.grace = int(u.grace, 0, 180, 0); s.rules.countEarly = u.countEarly !== false; s.rules.countOT = u.countOT !== false; s.rules.capMin = int(u.capMin, 0, 1440, 0); s.rules.block = [1, 5, 15, 30, 60].includes(u.block) ? u.block : 1;
    const h = r.holidays || {}; s.holidays.auto = h.auto !== false;
    for (const k in h.custom || {}) if (isKey(k)) s.holidays.custom[k] = str(h.custom[k], 80) || 'No duty';
    const ui = r.ui || {}; s.ui.theme = ['auto', 'light', 'dark'].includes(ui.theme) ? ui.theme : 'auto'; s.ui.h24 = !!ui.h24; s.ui.sound = ui.sound !== false;
    for (const k in r.days) if (isKey(k)) { const d = cleanDay(r.days[k]); if (!isBlank(d)) s.days[k] = d; }
    const m = r.meta || {}; s.meta.lastBackup = int(m.lastBackup, 0, 9e12, 0); s.meta.created = int(m.created, 0, 9e12, s.meta.created);
    return s;
  }

  /* ---------- holidays ---------- */
  function easter(y) { // anonymous Gregorian computus
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return toKey(new Date(y, mo - 1, da, 12));
  }
  const cache = {};
  /* Philippine regular holidays that can be worked out by date (the two Eid dates are announced yearly) */
  function regularHolidays(y) {
    if (cache[y]) return cache[y];
    let heroes = `${y}-08-31`; while (weekday(heroes) !== 1) heroes = addDays(heroes, -1);
    const e = easter(y);
    return (cache[y] = {
      [`${y}-01-01`]: "New Year's Day", [addDays(e, -3)]: 'Maundy Thursday', [addDays(e, -2)]: 'Good Friday',
      [`${y}-04-09`]: 'Araw ng Kagitingan', [`${y}-05-01`]: 'Labor Day', [`${y}-06-12`]: 'Independence Day', [heroes]: 'National Heroes Day',
      [`${y}-11-30`]: 'Bonifacio Day', [`${y}-12-25`]: 'Christmas Day', [`${y}-12-30`]: 'Rizal Day'
    });
  }
  const holidayName = (s, k) => s.holidays.custom[k] || (s.holidays.auto ? regularHolidays(Number(k.slice(0, 4)))[k] : '') || '';
  const isWorkday = (s, k) => s.sched.days.includes(weekday(k)) && !holidayName(s, k);

  /* ---------- computation ---------- */
  const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  function breakWithin(sched, a, b) {
    const bs = sched.breakStart; let be = sched.breakEnd; if (be < bs) be += 1440;
    return overlap(a, b, bs, be) + overlap(a, b, bs + 1440, be + 1440);
  }
  const schedOut = (sched) => (sched.out <= sched.in ? sched.out + 1440 : sched.out);
  function standardMinutes(sched) { const a = sched.in, b = schedOut(sched); return Math.max(0, b - a - breakWithin(sched, a, b)); }

  /* which punch pairs are complete, which one is still running, and whether something is missing */
  function readPunches(p) {
    const done = [], used = new Set();
    const take = (i, j, straight) => { if (p[i] != null && p[j] != null) { done.push({ i, j, a: p[i], b: p[j], straight: !!straight }); used.add(i).add(j); } };
    take(0, 1); take(2, 3);
    if (p[1] == null && p[2] == null) take(0, 3, true);
    take(4, 5);
    const filled = p.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0), last = filled.length ? filled[filled.length - 1] : -1;
    // only the latest punch can still be running, and only if it is an "in"
    const open = last >= 0 && last % 2 === 0 && !used.has(last) ? last : -1;
    const dangling = filled.filter((i) => !used.has(i) && i !== open);
    return { done, open, dangling, last, count: filled.length };
  }

  /* now = { key, min } lets a session that is still running count live */
  function computeDay(s, key, now) {
    const d = s.days[key] || emptyDay(), r = readPunches(d.p), holiday = holidayName(s, key), workday = s.sched.days.includes(weekday(key)) && !holiday;
    let running = false, openAt = r.open >= 0 ? d.p[r.open] : null;
    const sessions = r.done.slice();
    if (r.open >= 0 && now) {
      const end = key === now.key ? now.min : key === addDays(now.key, -1) ? now.min + 1440 : null;
      // a night shift may still be running after midnight; anything longer is a forgotten punch
      if (end != null && end >= openAt && end - openAt <= 960) { running = true; sessions.push({ i: r.open, j: -1, a: openAt, b: end, straight: s.sched.mode === 2 && r.open === 0 }); }
    }
    let regular = 0, ot = 0;
    for (const x of sessions) {
      let a = x.a; const b = x.b;
      if (x.i === 4) { ot += Math.max(0, b - a); continue; }
      if (!s.rules.countEarly && workday && a < s.sched.in && s.sched.in - a <= 240) a = s.sched.in;
      let m = Math.max(0, b - a);
      if (x.straight) m = Math.max(0, m - breakWithin(s.sched, a, b));
      regular += m;
    }
    let worked = regular + (s.rules.countOT ? ot : 0);
    if (s.rules.block > 1 && !running) worked = Math.floor(worked / s.rules.block) * s.rules.block;
    if (s.rules.capMin) worked = Math.min(worked, s.rules.capMin);
    if (d.status === 'absent') worked = 0;
    const counted = worked + d.credit;

    let late = 0, under = 0;
    if (workday && !d.status) {
      const first = d.p[0] != null ? { v: d.p[0], expect: s.sched.in } : d.p[2] != null ? { v: d.p[2], expect: s.sched.breakEnd } : null;
      if (first && first.v - first.expect > s.rules.grace && first.v - first.expect < 720) late = first.v - first.expect;
      const lastOut = d.p[3] != null ? d.p[3] : d.p[1];
      const finished = lastOut != null && r.open < 0 && !(now && key === now.key && d.p[3] == null);
      if (finished) { const end = schedOut(s.sched); if (lastOut < end) under = Math.max(0, end - lastOut - breakWithin(s.sched, lastOut, end)); }
    }
    const missing = r.dangling.length > 0 || (r.open >= 0 && !running && !!now && key < now.key);
    return { day: d, regular, ot, worked, counted, credit: d.credit, late, under, running, open: r.open, openAt, missing, holiday, workday, punches: r.count };
  }

  /* ---------- the punch button ---------- */
  const PUNCH_LABEL4 = ['Time in', 'Break out', 'Break in', 'Time out', 'Start overtime', 'End overtime'];
  const PUNCH_LABEL2 = { 0: 'Time in', 3: 'Time out', 4: 'Start overtime', 5: 'End overtime' };
  const punchLabel = (sched, i, last) => { if (sched.mode === 2) return PUNCH_LABEL2[i] || PUNCH_LABEL4[i]; if (i === 2 && last < 0) return 'Time in'; if (i === 3 && last === 0) return 'Time out'; return PUNCH_LABEL4[i]; };
  /* returns { key, min, index, label, others[] } or index null when the day is full */
  function nextPunch(s, now) {
    let key = now.key, min = now.min;
    const yKey = addDays(key, -1), y = s.days[yKey], t = s.days[key];
    if (y && (!t || t.p.every((v) => v == null))) {
      const r = readPunches(y.p), overnight = s.sched.out <= s.sched.in;
      if (r.open >= 0 && min + 1440 - y.p[r.open] <= 960 && min + 1440 >= y.p[r.open] && (overnight || min < 360)) { key = yKey; min += 1440; }
    }
    const p = (s.days[key] || emptyDay()).p, { last } = readPunches(p), order = s.sched.mode === 2 ? [0, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
    const rest = order.filter((i) => i > last);
    let index = rest.length ? rest[0] : null;
    if (s.sched.mode === 4 && index != null) {
      const midBreak = (s.sched.breakStart + s.sched.breakEnd) / 2;
      if (last < 0 && min >= midBreak && min < schedOut(s.sched)) index = 2;
      // still on the first punch close to going home: they worked straight through
      if (last === 0 && min >= schedOut(s.sched) - 90) index = 3;
    }
    return { key, min, index, last, label: index == null ? '' : punchLabel(s.sched, index, last), others: rest.filter((i) => i !== index).map((i) => ({ index: i, label: SLOTS[i] })) };
  }

  /* checks typed punches: keeps them in order and carries past midnight */
  function orderPunches(values) {
    const out = values.slice(); let prev = null;
    for (let i = 0; i < out.length; i++) {
      if (out[i] == null) continue;
      let v = out[i] % 1440; if (prev != null) while (v < prev) v += 1440;
      out[i] = v; prev = v;
    }
    const r = readPunches(out);
    for (const x of r.done) {
      if (x.b - x.a > 960) return { p: out, error: `${SLOTS[x.i]} to ${SLOTS[x.j].toLowerCase()} is over 16 hours. Check AM and PM.` };
      if (x.b === x.a) return { p: out, error: `${SLOTS[x.i]} and ${SLOTS[x.j].toLowerCase()} are the same time.` };
    }
    const f = out.filter((v) => v != null);
    if (f.length && (f[f.length - 1] - f[0] > 1200 || f[f.length - 1] > 2879)) return { p: out, error: 'These times span more than 20 hours. Check that they are in order.' };
    return { p: out, error: '' };
  }

  /* ---------- totals and forecast ---------- */
  function summarize(s, now) {
    const keys = Object.keys(s.days).sort();
    let tracked = 0, present = 0, absent = 0, lateDays = 0, lateMin = 0, underMin = 0, otMin = 0;
    const missing = [], worked = [];
    for (const k of keys) {
      const c = computeDay(s, k, now);
      tracked += c.counted;
      if (c.punches || c.counted) present++;
      if (c.day.status === 'absent') absent++;
      if (c.late) { lateDays++; lateMin += c.late; }
      underMin += c.under; otMin += c.ot;
      if (c.missing) missing.push(k);
      if (c.worked > 0 && !c.running && k <= now.key) worked.push(c.worked);
    }
    const total = s.goal.priorMin + tracked, need = s.goal.hours * 60, remaining = Math.max(0, need - total);
    const recent = worked.slice(-10), std = standardMinutes(s.sched);
    const useAvg = recent.length >= 5;
    let perDay = useAvg ? Math.round(recent.reduce((a, v) => a + v, 0) / recent.length) : std;
    if (s.rules.capMin) perDay = Math.min(perDay, s.rules.capMin);

    // walk the calendar forward until the remaining minutes are used up
    const today = computeDay(s, now.key, now);
    const todayOpen = today.workday && !today.day.status && (today.day.p[3] == null) && now.min < schedOut(s.sched);
    let start = todayOpen ? now.key : addDays(now.key, 1);
    if (s.goal.start > start) start = s.goal.start;
    let finish = '', daysLeft = 0;
    if (remaining > 0 && perDay > 0 && s.sched.days.length) {
      let left = remaining;
      for (let k = start, n = 0; n < 1500; n++, k = addDays(k, 1)) {
        const d = s.days[k];
        if (k !== now.key && d && (d.status || d.credit)) continue; // planned leave, already counted
        if (!isWorkday(s, k)) continue;
        left -= k === now.key ? Math.max(0, perDay - today.counted) : perDay; daysLeft++;
        if (left <= 0) { finish = k; break; }
      }
    }
    let targetPerDay = 0, targetDays = 0;
    if (remaining > 0 && s.goal.target && s.goal.target >= start) {
      for (const k of range(start, s.goal.target)) if (isWorkday(s, k)) targetDays++;
      if (targetDays) targetPerDay = Math.ceil((remaining + (todayOpen && start === now.key ? today.counted : 0)) / targetDays);
    }
    // the date the requirement was actually reached
    let reached = '';
    if (!remaining) { let run = s.goal.priorMin; for (const k of keys) { run += computeDay(s, k, now).counted; if (run >= need) { reached = k; break; } } }
    return { total, need, remaining, tracked, percent: Math.min(100, (total / need) * 100), present, absent, lateDays, lateMin, underMin, otMin, missing, perDay, basis: useAvg ? 'recent' : 'schedule', finish, daysLeft, targetPerDay, targetDays, reached, today };
  }

  function periodTotals(s, from, to, now) {
    const t = { counted: 0, present: 0, absent: 0, late: 0, under: 0, ot: 0 };
    for (const k of range(from, to)) { if (!s.days[k]) continue; const c = computeDay(s, k, now); t.counted += c.counted; if (c.punches || c.counted) t.present++; if (c.day.status === 'absent') t.absent++; t.late += c.late; t.under += c.under; t.ot += c.ot; }
    return t;
  }

  /* ---------- filling in many past days at once ---------- */
  function bulkPlan(s, opts) {
    const keys = [], skipped = { off: 0, holiday: 0, filled: 0 };
    if (!isKey(opts.from) || !isKey(opts.to) || opts.from > opts.to) return { keys, skipped, minutes: 0 };
    for (const k of range(opts.from, opts.to)) {
      if (!opts.days.includes(weekday(k))) { skipped.off++; continue; }
      if (opts.skipHolidays && holidayName(s, k)) { skipped.holiday++; continue; }
      const d = s.days[k];
      if (!opts.overwrite && d && (d.p.some((v) => v != null) || d.status || d.credit)) { skipped.filled++; continue; }
      keys.push(k);
    }
    let minutes = 0;
    for (const k of keys) { const trial = Object.assign({}, s, { days: { [k]: Object.assign(emptyDay(), { p: opts.p }) } }); minutes += computeDay(trial, k).counted; }
    return { keys, skipped, minutes };
  }

  /* ---------- exports ---------- */
  function csvCell(v) { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }
  function toCSV(s, from, to, now) {
    const rows = [['Date', 'Day', ...SLOTS, 'Hours counted', 'Late (min)', 'Undertime (min)', 'Status', 'Remarks', 'Accomplishments']];
    for (const k of range(from, to)) {
      const d = s.days[k]; if (!d) continue; const c = computeDay(s, k, now);
      rows.push([k, fmtDate(k, { weekday: 'short' }), ...d.p.map((v) => fmtTime(v, s.ui.h24)), fmtHours(c.counted), c.late, c.under, STATUS[d.status], d.note || c.holiday, d.tasks]);
    }
    return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }
  /* weekly reminders for the phone's own calendar, which can alert even when the app is closed */
  function toICS(s, fromKeyStr, untilKey, lead) {
    const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const stamp = (k, min) => `${addDays(k, Math.floor(min / 1440)).replace(/-/g, '')}T${pad(Math.floor(min / 60) % 24)}${pad(min % 60)}00`;
    let first = fromKeyStr; for (let i = 0; i < 7 && !s.sched.days.includes(weekday(first)); i++) first = addDays(first, 1);
    const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const event = (id, title, min, shift) => {
      // an overnight time out falls on the following weekday
      const day = addDays(first, shift), by = s.sched.days.map((d) => BY[(d + shift) % 7]).join(',');
      return ['BEGIN:VEVENT', `UID:bundy-${id}-${first}@local`, `DTSTAMP:${now}`, `DTSTART:${stamp(day, min)}`, 'DURATION:PT5M', `RRULE:FREQ=WEEKLY;BYDAY=${by};UNTIL=${addDays(untilKey, shift).replace(/-/g, '')}T235959`, `SUMMARY:${title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, `TRIGGER:-PT${lead}M`, 'END:VALARM', 'END:VEVENT'];
    };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bundy//OJT time card//EN', 'CALSCALE:GREGORIAN', ...event('in', 'OJT time in', s.sched.in, 0), ...event('out', 'OJT time out', s.sched.out, s.sched.out <= s.sched.in ? 1 : 0), 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }

  Object.assign(B, {
    core: {
      pad, toKey, fromKey, isKey, addDays, weekday, mondayOf, range, daysInMonth, addMonths, fmtDate, parseTime, toInput, fmtTime, fmtDur, fmtClock, fmtHours,
      SLOTS, STATUS, defaultState, emptyDay, isBlank, cleanDay, normalizeState, easter, regularHolidays, holidayName, isWorkday, breakWithin, standardMinutes, schedOut,
      readPunches, computeDay, punchLabel, nextPunch, orderPunches, summarize, periodTotals, bulkPlan, toCSV, toICS
    }
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = B.core;
})(typeof window !== 'undefined' ? window : globalThis);
