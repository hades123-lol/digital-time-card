/* Ties it together: state, saving, navigation, the ticking clock and installing. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui, h = U.h;
  const ROUTES = [['today', 'Today'], ['card', 'Time card'], ['journal', 'Journal'], ['reports', 'Reports'], ['settings', 'Settings']];
  let state, route = 'today', lastMinute = '', installEvent = null, booted = false, pending = '', enterTimer = 0, placed = false;
  const view = () => document.getElementById('view');

  const now = () => { const d = new Date(); return { key: C.toKey(d), min: d.getHours() * 60 + d.getMinutes(), sec: d.getSeconds(), date: d }; };

  function persist() { if (!B.store.save(state)) U.toast('Could not save. Storage is full or blocked. Download a backup now.'); }

  const ENTER = '.view-head, .today > .clock, .today-side > *, .card-layout > *, .journal > :not(.entries), .entries > :nth-child(-n+6), .settings-layout > *, .report-layout > *';
  const SWAP = '.settings-detail > *, .settings:not(.has-detail) .settings-list';
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* one orchestrated entrance when a screen opens, never on a plain refresh */
  function animateIn(mode) {
    if (reduced()) return;
    const swap = mode === 'swap';
    [...view().querySelectorAll(swap ? SWAP : ENTER)].forEach((el, i) => { el.style.setProperty('--i', Math.min(i, 8)); el.classList.add(swap ? 'swap' : 'rise'); });
    if (swap) return;
    view().classList.add('enter'); clearTimeout(enterTimer); enterTimer = setTimeout(() => view().classList.remove('enter'), 2000);
    view().querySelectorAll('[data-min]').forEach((el) => U.countUp(el, Number(el.dataset.min), C.fmtClock));
  }

  function render(mode) {
    if (!booted) return;
    const name = state.setup ? route : 'setup';
    document.body.dataset.view = name;
    const v = B.views[name], held = view().contains(document.activeElement) ? document.activeElement : null;
    const keep = !held ? null : held.classList.contains('punch') ? '.punch' : held.getAttribute('aria-label') ? `[aria-label="${CSS.escape(held.getAttribute('aria-label'))}"]` : null;
    view().replaceChildren(v.render());
    document.title = `${v.title} | Bundy`;
    document.querySelectorAll('[data-route]').forEach((a) => { if (a.dataset.route === route) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const title = document.querySelector('.m-title'); if (title) title.textContent = v.title;
    place();
    // keep keyboard users where they were
    if (keep) { const again = view().querySelector(keep); if (again) again.focus({ preventScroll: true }); }
    lastMinute = stamp();
    const m = mode || pending; pending = '';
    if (m) animateIn(m);
  }

  /* slide the glass lens under the current link, and under the current icon on the dock */
  function place() {
    const links = document.querySelector('.nav-links'), dock = document.querySelector('.dock');
    if (!links || !dock) return;
    const cur = links.querySelector('[aria-current="page"]'), ind = links.querySelector('.nav-ind');
    if (cur && links.offsetWidth) { ind.style.width = `${cur.offsetWidth}px`; ind.style.transform = `translateX(${cur.offsetLeft}px)`; }
    dock.style.setProperty('--k', String(Math.max(0, ROUTES.findIndex(([r]) => r === route))));
    if (!placed && (links.offsetWidth || dock.offsetWidth)) { placed = true; requestAnimationFrame(() => requestAnimationFrame(() => { links.classList.add('ready'); dock.classList.add('ready'); })); }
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
  function replace(next) { state = next; persist(); theme(); render('route'); }

  async function reset() {
    B.store.erase();
    try { await B.store.photos.clear(); } catch (e) { /* no photo storage */ }
    location.hash = ''; location.reload();
  }

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const effective = () => (state.ui.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : state.ui.theme);
  function theme() {
    const mode = effective();
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]').content = mode === 'dark' ? '#0c0d0f' : '#ececee';
    document.querySelectorAll('.theme-btn').forEach((b) => { b.setAttribute('aria-label', `Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`); const t = b.querySelector('.t'); if (t) t.textContent = mode === 'dark' ? 'Light' : 'Dark'; });
    document.querySelectorAll('.themes input').forEach((i) => { i.checked = i.value === state.ui.theme; });
  }
  /* the new theme spreads out from the button that was pressed */
  function setTheme(value, from) {
    const apply = () => { set((s) => { s.ui.theme = value; }); theme(); };
    if (document.startViewTransition && from && !reduced()) {
      const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const t = document.startViewTransition(apply);
      t.ready.then(() => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
    } else {
      const root = document.documentElement; root.classList.add('theming'); apply(); setTimeout(() => root.classList.remove('theming'), 650);
    }
  }
  const toggleTheme = (from) => setTheme(effective() === 'dark' ? 'light' : 'dark', from);

  /* the floating capsule on wide screens, a top bar and a dock on phones */
  function chrome() {
    const themeBtn = () => h('button', { type: 'button', class: 'theme-btn', onclick: (e) => toggleTheme(e.currentTarget) }, h('span', { class: 'tglyph' }), h('span', { class: 't' }, 'Dark'));
    const logo = () => h('a', { class: 'logo', href: '#today', 'aria-label': 'Bundy, Today' }, 'B');
    const nav = h('nav', { class: 'nav', 'aria-label': 'Main' }, logo(), h('div', { class: 'nav-links' }, h('i', { class: 'nav-ind' }), ROUTES.map(([r, label]) => h('a', { href: `#${r}`, 'data-route': r }, label))), themeBtn());
    nav.addEventListener('pointermove', (e) => { const r = nav.getBoundingClientRect(); nav.style.setProperty('--nx', `${e.clientX - r.left}px`); nav.style.setProperty('--ny', `${e.clientY - r.top}px`); });
    document.querySelector('.nav-wrap').append(nav);
    document.querySelector('.m-bar').append(logo(), h('p', { class: 'm-title' }), themeBtn());
    document.querySelector('.dock').append(h('i', { class: 'dk' }), ...ROUTES.map(([r, label]) => h('a', { href: `#${r}`, 'data-route': r, 'aria-label': label, title: label }, U.icon(r))));
    window.addEventListener('resize', place);
  }

  function go(name) { if (location.hash === `#${name}`) { route = name; render(); } else location.hash = name; }
  function onRoute() {
    const name = location.hash.slice(1);
    const next = ROUTES.some(([r]) => r === name) ? name : 'today';
    const moved = next !== route; route = next; if (moved) pending = 'route'; render();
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

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function start() {
    const loaded = B.store.load(); state = loaded.state;
    chrome();
    theme(); dark.addEventListener && dark.addEventListener('change', theme);
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (idle() && state.setup) render(); });
    window.addEventListener('appinstalled', () => { installEvent = null; U.toast('Bundy is installed'); if (idle()) render(); });
    // another tab saved something: show the same data here
    window.addEventListener('storage', (e) => { if (e.key === B.store.KEY) { state = B.store.load().state; theme(); if (idle()) render(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state.setup && (route === 'today' || route === 'card') && idle()) render(); });
    setInterval(tick, 1000);
    if (loaded.problem) { const bar = h('div', { class: 'problem', role: 'alert' }, loaded.problem); document.body.prepend(bar); }
    if (state.setup) B.store.photos.tidy(state).catch(() => {});
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is unavailable here */ });
    // the opening screen stays until the fonts are in and the mark has had its moment
    const fonts = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, wait(2500)]) : Promise.resolve();
    Promise.all([fonts, wait(reduced() ? 300 : 1500)]).then(() => {
      booted = true; pending = 'route'; onRoute();
      const splash = document.getElementById('splash');
      if (splash) { splash.classList.add('out'); setTimeout(() => splash.remove(), 1000); }
    });
  }

  B.app = { get state() { return state; }, now, commit, set, replace, reset, render, go, theme, setTheme, installed, install, canInstall: () => !!installEvent && !installed() };
  document.addEventListener('DOMContentLoaded', start);
})();
