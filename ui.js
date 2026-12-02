/* Small interface toolkit: building elements, icons, messages and dialogs.
   Text is always inserted as text, never as HTML. */
(function () {
  'use strict';
  const B = window.Bundy;

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const p in v) el.style.setProperty(p, v[p]);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else el.append(c instanceof Node ? c : document.createTextNode(String(c))); };
    children.forEach(add);
    // a select can only take its value once its options exist
    if (tag === 'select' && attrs && attrs.value != null) el.value = attrs.value;
    return el;
  }

  /* line icons drawn on a 24 grid */
  const PATHS = {
    today: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2',
    card: 'M6 3h12v18H6zM6 8h12M10 8v13M14 8v13M10 3v2h4V3',
    journal: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6M9 11.5h4',
    reports: 'M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5',
    plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17l9-10',
    edit: 'M4 20h4l11-11-4-4L4 16zM13.500 6.500l4 4', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
    camera: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z',
    download: 'M12 4v11M7 10.500l5 5 5-5M5 20h14', upload: 'M12 16V5M7 9.500l5-5 5 5M5 20h14',
    share: 'M12 15V4M8 7.500 12 3.500l4 4M7 11H5v9h14v-9h-2', print: 'M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z',
    flip: 'M4 9h13l-3.500-3.500M20 15H7l3.500 3.500', alert: 'M12 4 2.500 20h19zM12 10v4.500M12 17.200v.1',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500', phone: 'M7 3h10v18H7zM11 18h2'
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon'); p.setAttribute('d', PATHS[name] || ''); s.append(p); return s;
  }

  const button = (label, opts = {}) => h('button', { type: 'button', class: `btn ${opts.kind || ''}`.trim(), onclick: opts.onclick, disabled: opts.disabled, 'aria-label': opts.aria }, opts.icon ? icon(opts.icon) : null, label ? h('span', null, label) : null);

  let uid = 0;
  /* label, control and optional hint, properly linked */
  function field(label, control, hint) {
    const id = control.id || `f${++uid}`; control.id = id;
    const hintEl = hint ? h('small', { id: `${id}-h` }, hint) : null;
    if (hintEl) control.setAttribute('aria-describedby', `${id}-h`);
    return h('div', { class: 'field' }, h('label', { for: id }, label), control, hintEl);
  }
  const input = (type, value, extra = {}) => h('input', Object.assign({ type, value: value == null ? '' : value }, extra));
  const select = (options, value, extra = {}) => h('select', Object.assign({ value: String(value) }, extra), options.map(([v, label]) => h('option', { value: String(v) }, label)));
  const toggle = (label, checked, onchange, hint) => { const box = h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }); return h('label', { class: 'switch' }, box, h('i', { 'aria-hidden': 'true' }), h('span', null, label, hint ? h('small', null, hint) : null)); };
  /* radio options in a pill; a glass lens glides to the one that is chosen */
  function segmented(label, options, value, onchange, extra) {
    const name = `seg${++uid}`, thumb = h('i', { class: 'seg-thumb', 'aria-hidden': 'true' });
    const fs = h('fieldset', { class: `segmented${extra ? ` ${extra}` : ''}` }, h('legend', { class: 'sr' }, label), thumb, options.map(([v, text]) => h('label', null, h('input', { type: 'radio', name, value: String(v), checked: v === value, onchange: () => { onchange(v); place(); } }), h('span', null, text))));
    function place() {
      const on = fs.querySelector('input:checked'); if (!on || !fs.offsetWidth) return;
      const l = on.parentNode; fs.style.setProperty('--sx', `${l.offsetLeft}px`); fs.style.setProperty('--sw', `${l.offsetWidth}px`);
      if (!fs.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => fs.classList.add('ready')));
    }
    // laid out only once it is on the page
    if (window.ResizeObserver) new ResizeObserver(place).observe(fs);
    return fs;
  }
  /* numbers that run up to their value */
  function countUp(el, to, fmt, ms = 1100) {
    if (!(to > 0)) return;
    const t0 = performance.now(), ease = (x) => 1 - Math.pow(1 - x, 4);
    el.textContent = fmt(0);
    const step = (t) => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / ms); el.textContent = fmt(Math.round(to * ease(k))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function dayPicker(selected, onchange) {
    const set = new Set(selected);
    return h('fieldset', { class: 'daypick' }, h('legend', null, 'Duty days'), [1, 2, 3, 4, 5, 6, 0].map((d) => h('label', null, h('input', { type: 'checkbox', checked: set.has(d), onchange: (e) => { if (e.target.checked) set.add(d); else set.delete(d); onchange([...set].sort()); } }), h('span', null, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]))));
  }

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(message, action) {
    const host = document.getElementById('toast'); clearTimeout(toastTimer);
    // an open dialog sits above the page, so the message has to live inside it
    const dialogs = document.querySelectorAll('dialog[open]'), parent = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
    if (host.parentNode !== parent) parent.append(host);
    host.replaceChildren(h('div', { class: 'toast' }, h('span', null, message), action ? h('button', { type: 'button', onclick: () => { host.replaceChildren(); action.run(); } }, action.label) : null));
    toastTimer = setTimeout(() => { const t = host.firstChild; if (!t) return; t.classList.add('leave'); setTimeout(() => { if (host.firstChild === t) host.replaceChildren(); }, 280); }, action ? 8000 : 3500);
  }

  /* ---------- dialogs ---------- */
  function sheet({ title, body, actions, onclose, wide, guard }) {
    const dlg = h('dialog', { class: `sheet${wide ? ' wide' : ''}`, 'aria-label': title });
    let leaving = false;
    // it slides away before it closes
    const force = () => { if (!dlg.open || leaving) return; leaving = true; if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return dlg.close(); dlg.classList.add('closing'); setTimeout(() => { if (dlg.open) dlg.close(); }, 240); };
    // guard may ask before unsaved work is thrown away
    const close = async () => { if (guard && !(await guard())) return; force(); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    const foot = h('footer', null);
    dlg.append(h('header', null, h('h2', null, title), button('', { kind: 'ghost square', icon: 'close', aria: 'Close', onclick: close })), h('div', { class: 'sheet-body' }, body), foot);
    const setActions = (list) => { foot.replaceChildren(...(list || [])); foot.hidden = !list || !list.length; };
    setActions(actions);
    dlg.addEventListener('close', () => { const t = document.getElementById('toast'); if (dlg.contains(t)) document.body.append(t); dlg.remove(); if (onclose) onclose(); });
    // a tap on the dimmed backdrop closes it
    let downOnBackdrop = false;
    dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg; });
    dlg.addEventListener('click', (e) => { if (e.target === dlg && downOnBackdrop) close(); });
    document.body.append(dlg); dlg.showModal();
    return { el: dlg, close, force, setActions };
  }
  function confirm({ title, message, yes, danger }) {
    return new Promise((resolve) => {
      let answer = false;
      const s = sheet({ title, body: h('p', null, message), onclose: () => resolve(answer) });
      s.el.classList.add('small');
      s.setActions([button('Cancel', { onclick: s.close }), button(yes, { kind: danger ? 'danger' : 'primary', onclick: () => { answer = true; s.close(); } })]);
    });
  }

  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type }), url = URL.createObjectURL(blob), a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* the thunk of the punch */
  let audio = null;
  function thunk() {
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      audio = audio || new A(); if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + 0.16;
      const len = Math.floor(audio.sampleRate * 0.09), buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1100; g.gain.value = 0.5; src.connect(f).connect(g).connect(audio.destination); src.start(t);
      const o = audio.createOscillator(), og = audio.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12); og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.14); o.connect(og).connect(audio.destination); o.start(t); o.stop(t + 0.15);
    } catch (e) { /* sound is a bonus */ }
  }

  B.views = {};

  B.ui = { h, icon, button, field, input, select, toggle, segmented, countUp, dayPicker, toast, sheet, confirm, download, thunk };
})();
