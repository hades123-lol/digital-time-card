/* The journal: what was done each day. It feeds the accomplishment report. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  let query = '', month = '';

  B.views.journal = {
    title: 'Journal',
    render() {
      const s = B.app.state, now = B.app.now();
      const all = Object.keys(s.days).sort().reverse();
      const entries = all.filter((k) => s.days[k].tasks.trim() || s.days[k].photos.length);
      const unwritten = all.filter((k) => k <= now.key && !s.days[k].tasks.trim() && C.computeDay(s, k, now).counted > 0);
      const months = [...new Set(entries.map((k) => k.slice(0, 7)))];
      if (month && !months.includes(month)) month = '';
      const list = h('div', { class: 'entries', 'aria-live': 'polite' });
      const paint = () => {
        const q = query.trim().toLowerCase();
        const shown = entries.filter((k) => (!month || k.startsWith(month)) && (!q || `${s.days[k].tasks} ${s.days[k].note}`.toLowerCase().includes(q)));
        if (!entries.length) { list.replaceChildren(h('div', { class: 'empty' }, h('h2', null, 'No entries yet'), h('p', null, 'Write a few lines about each duty day. They become your accomplishment report, ready to print.'), U.button("Write today's entry", { kind: 'primary', icon: 'edit', onclick: () => B.editor.open(now.key, { focus: 'tasks' }) }))); return; }
        if (!shown.length) { list.replaceChildren(h('div', { class: 'empty' }, h('p', null, 'No entry matches your search.'))); return; }
        list.replaceChildren(...shown.map((k) => {
          const d = s.days[k], c = C.computeDay(s, k, now);
          return h('article', { class: 'entry' },
            h('div', { class: 'entry-date', 'aria-hidden': 'true' }, h('b', null, String(Number(k.slice(8)))), h('span', null, C.fmtDate(k, { month: 'short' }))),
            h('div', { class: 'entry-body' },
              h('header', null, h('h2', null, C.fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })), h('span', null, c.counted ? C.fmtDur(c.counted) : C.STATUS[d.status])),
              d.tasks.trim() ? h('p', null, d.tasks.trim()) : h('p', { class: 'muted' }, 'Photos only. Add what you did.'),
              d.photos.length ? h('div', { class: 'gallery' }, d.photos.map((id) => h('button', { type: 'button', class: 'thumb', 'aria-label': 'View photo', onclick: () => B.editor.viewPhoto(id) }, B.editor.photo(id)))) : null,
              U.button('Edit', { kind: 'small ghost', icon: 'edit', aria: `Edit entry for ${C.fmtDate(k)}`, onclick: () => B.editor.open(k, { focus: 'tasks' }) })));
        }));
      };
      paint();
      return h('div', { class: 'journal' },
        h('div', { class: 'view-head' }, h('h1', null, 'Journal'), U.button("Write today's entry", { kind: 'primary', icon: 'edit', onclick: () => B.editor.open(now.key, { focus: 'tasks' }) })),
        entries.length ? h('div', { class: 'filters' },
          h('label', { class: 'search' }, U.icon('search'), h('span', { class: 'sr' }, 'Search entries'), U.input('search', query, { placeholder: 'Search your entries', oninput: (e) => { query = e.target.value; paint(); } })),
          U.select([['', 'All months'], ...months.map((m) => [m, C.fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })])], month, { 'aria-label': 'Month', onchange: (e) => { month = e.target.value; paint(); } })) : null,
        unwritten.length ? h('div', { class: 'unwritten' }, h('p', null, `${unwritten.length} worked ${unwritten.length === 1 ? 'day has' : 'days have'} no notes yet.`), h('div', { class: 'chips' }, unwritten.slice(0, 8).map((k) => h('button', { type: 'button', onclick: () => B.editor.open(k, { focus: 'tasks' }) }, C.fmtDate(k, { month: 'short', day: 'numeric' }))))) : null,
        list);
    }
  };
})();
