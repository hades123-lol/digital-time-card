/* Ties it together: state, saving, navigation, the ticking clock and installing. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  const ROUTES = [['today', 'Today'], ['card', 'Time card'], ['journal', 'Journal'], ['reports', 'Reports'], ['settings', 'Settings']];
  let state, route = 'today', lastMinute = '', installEvent = null;
  const view = () => document.getElementById('view');

  const now = () => { const d = new Date(); return { key: C.toKey(d), min: d.getHours() * 60 + d.getMinutes(), sec: d.getSeconds(), date: d }; };

  function persist() { if (!B.store.save(state)) U.toast('Could not save. Storage is full or blocked. Download a backup now.'); }

  function render() {
    const name = state.setup ? route : 'setup';
    document.body.dataset.view = name;
    const v = B.views[name], held = view().contains(document.activeElement) ? document.activeElement : null;
    const keep = !held ? null : held.classList.contains('punch') ? '.punch' : held.getAttribute('aria-label') ? `[aria-label="${CSS.escape(held.getAttribute('aria-label'))}"]` : null;
    view().replaceChildren(v.render());
    document.title = `${v.title} | Bundy`;
    document.querySelectorAll('.nav a').forEach((a) => { if (a.dataset.route === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    // keep keyboard users where they were
    if (keep) { const again = view().querySelector(keep); if (again) again.focus({ preventScroll: true }); }
    lastMinute = stamp();
  }
  const stamp = () => { const n = now(); return `${n.key} ${n.min}`; };

  /* change records, save, redraw, and offer to undo changed days */
  function commit(mutator, message) {
    const before = JSON.parse(JSON.stringify(state.days));
    mutator(state);
    for (const k in state.days) if (C.isBlank(state.days[k])) delete state.days[k];
    persist(); render();
    if (!message) return;
    const changed = [...new Set([...Object.keys(before), ...Object.keys(state.days)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(state.days[k]));
    const after = new Map(changed.map((k) => [k, JSON.stringify(state.days[k])]));
    U.toast(message, changed.length ? { label: 'Undo', run: () => {
      // leave alone any day that was edited again since
      for (const k of changed) { if (JSON.stringify(state.days[k]) !== after.get(k)) continue; if (before[k]) state.days[k] = before[k]; else delete state.days[k]; }
      persist(); render(); U.toast('Undone');
    } } : null);
  }
  /* settings change without redrawing, so typing is not interrupted */
  function set(mutator) { mutator(state); persist(); }
  function replace(next) { state = next; persist(); theme(); render(); }

  async function reset() {
    B.store.erase();
    try { await B.store.photos.clear(); } catch (e) { /* no photo storage */ }
    location.hash = ''; location.reload();
  }

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  function theme() {
    const mode = state.ui.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : state.ui.theme;
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]').content = mode === 'dark' ? '#0a0f22' : '#e6edfb';
  }

  function go(name) { if (location.hash === `#${name}`) { route = name; render(); } else location.hash = name; }
  function onRoute() {
    const name = location.hash.slice(1);
    const next = ROUTES.some(([r]) => r === name) ? name : 'today';
    const moved = next !== route; route = next; render();
    if (moved) { document.getElementById('print-root').replaceChildren(); window.scrollTo(0, 0); view().focus({ preventScroll: true }); }
  }

  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  async function install() {
    if (!installEvent) return;
    const e = installEvent; installEvent = null;
    e.prompt(); try { await e.userChoice; } catch (x) { /* dismissed */ }
    render();
  }

  /* redraw only when nothing would be interrupted */
  const idle = () => !document.querySelector('dialog[open]') && !(document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName));
  function tick() {
    const n = now();
    if (state.setup && route === 'today') B.views.today.tick(n);
    if (stamp() !== lastMinute && state.setup && (route === 'today' || route === 'card') && idle()) render();
  }

  function start() {
    const loaded = B.store.load(); state = loaded.state;
    const nav = document.querySelector('.nav ul');
    nav.append(...ROUTES.map(([r, label]) => h('li', null, h('a', { href: `#${r}`, 'data-route': r }, U.icon(r), h('span', null, label)))));
    theme(); dark.addEventListener && dark.addEventListener('change', theme);
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (idle() && state.setup) render(); });
    window.addEventListener('appinstalled', () => { installEvent = null; U.toast('Bundy is installed'); if (idle()) render(); });
    // another tab saved something: show the same data here
    window.addEventListener('storage', (e) => { if (e.key === B.store.KEY) { state = B.store.load().state; theme(); if (idle()) render(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state.setup && (route === 'today' || route === 'card') && idle()) render(); });
    onRoute();
    setInterval(tick, 1000);
    if (loaded.problem) { const bar = h('div', { class: 'problem', role: 'alert' }, loaded.problem); document.body.prepend(bar); }
    if (state.setup) B.store.photos.tidy(state).catch(() => {});
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is unavailable here */ });
  }

  B.app = { get state() { return state; }, now, commit, set, replace, reset, render, go, theme, installed, install, canInstall: () => !!installEvent && !installed() };
  document.addEventListener('DOMContentLoaded', start);
})();
