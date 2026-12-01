/* Backup and restore: one file holding every record and photo, so a lost phone is not a lost time card. */
(function () {
  'use strict';
  const B = window.Bundy, C = B.core, U = B.ui;

  const toDataURL = (blob) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  function fromDataURL(url) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url || ''); if (!m) return null;
    const bin = atob(m[2]), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  }

  async function build() {
    const state = B.app.state, photos = {}; let lost = 0;
    for (const id of new Set(Object.values(state.days).flatMap((d) => d.photos))) {
      try { const blob = await B.store.photos.get(id); if (blob) photos[id] = await toDataURL(blob); else lost++; } catch (e) { lost++; }
    }
    const slug = state.profile.name.trim().toLowerCase().replace(/[^a-z0-9ñ]+/g, '-').replace(/^-|-$/g, '') || 'ojt';
    const text = JSON.stringify({ app: 'bundy', format: 1, exportedAt: new Date().toISOString(), state, photos });
    return { text, name: `bundy-backup-${slug}-${B.app.now().key}.json`, lost };
  }
  const markDone = () => B.app.commit((s) => { s.meta.lastBackup = Date.now(); });

  async function save() {
    const f = await build(); U.download(f.name, f.text, 'application/json'); markDone();
    U.toast(f.lost ? `Backup downloaded. ${f.lost} photos could not be read.` : 'Backup downloaded. Keep a copy in Drive, email or chat.');
  }
  const canShare = () => { try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] }); } catch (e) { return false; } };
  async function share() {
    const f = await build();
    // many share targets only accept plain text files
    const file = new File([f.text], f.name.replace(/\.json$/, '.txt'), { type: 'text/plain' });
    try { await navigator.share({ files: [file], title: 'Bundy backup' }); markDone(); } catch (e) { if (e.name !== 'AbortError') { U.toast('Sharing did not work. Downloading instead.'); U.download(f.name, f.text, 'application/json'); markDone(); } }
  }

  async function restore(file) {
    let data, state;
    try {
      if (file.size > 80e6) throw new Error('too big');
      data = JSON.parse(await file.text());
      if (data.app !== 'bundy') throw new Error('other app');
      state = C.normalizeState(data.state);
    } catch (e) { U.toast('That file is not a Bundy backup.'); return false; }
    const days = Object.keys(state.days).length, total = C.summarize(state, B.app.now()).total;
    const has = Object.keys(B.app.state.days).length;
    const ok = await U.confirm({ title: 'Restore this backup?', message: `${state.profile.name || 'No name'}: ${days} days on record, ${C.fmtDur(total)} rendered.${has ? ` This replaces the ${has} days now on this device.` : ''}`, yes: 'Restore', danger: has > 0 });
    if (!ok) return false;
    let failed = 0;
    for (const id in data.photos || {}) {
      const blob = /^[\w-]{1,60}$/.test(id) ? fromDataURL(data.photos[id]) : null;
      try { if (blob) await B.store.photos.put(id, blob); else failed++; } catch (e) { failed++; }
    }
    state.setup = true; state.meta.lastBackup = Date.now();
    B.app.replace(state);
    U.toast(failed ? `Restored, but ${failed} photos could not be saved.` : 'Backup restored');
    return true;
  }

  /* a button that opens the file picker */
  const picker = (label, opts = {}) => {
    const input = U.h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', class: 'sr', tabindex: -1, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await restore(f); } });
    return U.h('span', { class: opts.block ? 'picker block' : 'picker' }, U.button(label, { kind: opts.kind, icon: 'upload', onclick: () => input.click() }), input);
  };

  B.backup = { build, save, share, canShare, restore, picker };
})();
