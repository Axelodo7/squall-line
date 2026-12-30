// Settings: what can be changed, the key bindings, and the screen that changes them. game.js decides what each value does.
window.SL = window.SL || {};
(() => {
  'use strict';
  const $ = id => document.getElementById(id), make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  /* ---------- the settings themselves ---------- */
  const PCT = { unit: '%', scale: 100 };
  const TABS = [
    { id: 'controls', name: 'Controls', rows: [
      { k: 'sens', def: 1, label: 'Steering sensitivity', note: 'How sharply the jet answers keys, stick or touch pad', min: .5, max: 2, step: .05, ...PCT },
      { k: 'help', def: 'Full', label: 'Flying help', note: 'Full minds the speed, nudges you onto the target, fires and drops flares for you. Some leaves missiles and speed to you', pick: ['Full', 'Some', 'Off'] },
      { k: 'stick', def: false, label: 'Invert up and down' },
      { k: 'pad', def: 1, label: 'Touch button size', min: .8, max: 1.4, step: .05, ...PCT },
      { k: 'lefty', def: false, label: 'Touch stick on the right' },
      { k: 'look', def: 1, label: 'Look-around sensitivity', note: 'How far the view turns when you drag on the side without the stick', min: .4, max: 2.5, step: .05, ...PCT },
      { k: 'fireLook', def: false, label: 'Look while holding Fire', note: 'Slide the thumb that is on Fire to turn the view' },
      { k: 'lookBack', def: true, label: 'View swings back when you let go', note: 'When off, double-tap that side to look ahead again' },
      { k: 'tilt', def: false, label: 'Steer by tilting the phone', note: 'Hold it how you like at launch: that becomes level flight' },
      { k: 'buzz', def: true, label: 'Vibration', note: 'Where the phone and browser support it' },
      { k: 'mouse', def: false, label: 'Steer with the mouse', note: 'Left button fires guns, right button fires a missile' },
      { k: 'msens', def: 1, label: 'Mouse sensitivity', min: .3, max: 3, step: .05, ...PCT },
      { k: 'dead', def: .14, label: 'Gamepad dead zone', note: 'Raise it if the jet drifts by itself', min: .02, max: .4, step: .02, ...PCT },
      { k: 'tap', def: true, label: 'Double-tap left or right to roll' }], keys: true },
    { id: 'graphics', name: 'Graphics', rows: [
      { k: 'gfx', def: 'Auto', label: 'Quality', note: 'Auto lowers the detail only when the game runs slowly', pick: ['Auto', 'Low', 'Medium', 'High'] },
      { k: 'res', def: 1, label: 'Resolution', note: 'Lower is faster, higher is sharper', min: .5, max: 1.5, step: .05, late: true, ...PCT },
      { k: 'bright', def: 1, label: 'Brightness', min: .6, max: 1.6, step: .05, ...PCT },
      { k: 'fov', def: 62, label: 'Field of view', min: 50, max: 90, step: 1, unit: '°', scale: 1 },
      { k: 'clouds', def: true, label: 'Volumetric clouds', note: 'Clouds with real depth that you can fly through. Turn off for simpler, faster ones' },
      { k: 'glow', def: 1, label: 'Glow', min: 0, max: 2, step: .1, ...PCT },
      { k: 'shake', def: 1, label: 'Camera shake', min: 0, max: 1.5, step: .1, ...PCT },
      { k: 'motion', def: true, label: 'Speed blur and heat haze' },
      { k: 'flare', def: true, label: 'Lens flare' },
      { k: 'grain', def: true, label: 'Film grain' },
      { k: 'shadow', def: true, label: 'Shadows on your jet' },
      { k: 'fps', def: false, label: 'Show frame rate' }] },
    { id: 'sound', name: 'Sound', rows: [
      { k: 'sound', def: true, label: 'Sound' },
      { k: 'vMain', def: 1, label: 'Overall volume', min: 0, max: 1, step: .05, ...PCT },
      { k: 'vFx', def: 1, label: 'Effects and engine', min: 0, max: 1, step: .05, ...PCT },
      { k: 'vMusic', def: 1, label: 'Music', min: 0, max: 1, step: .05, ...PCT },
      { k: 'voice', def: true, label: 'Voices' },
      { k: 'vVoice', def: 1, label: 'Voice volume', min: 0, max: 1, step: .05, ...PCT },
      { k: 'subs', def: true, label: 'Subtitles' }] },
    { id: 'game', name: 'Game', rows: [
      { k: 'diff', def: 'Breeze', label: 'Difficulty', note: 'Harder settings score more', pick: ['Breeze', 'Gale', 'Hurricane'], ready: true },
      { k: 'assist', def: true, label: 'Flight assist', note: 'On: left and right turn the jet. Off: they only roll it, for stunts. This is not landing help' },
      { k: 'landHelp', def: false, label: 'Automatic landing', note: 'Longshore can land the jet for you. When this is off, you land by hand' },
      { k: 'story', def: true, label: 'Story scenes', note: 'Between sorties; each plays once' },
      { k: 'cine', def: true, label: 'Cinematics', note: 'The launch shot, and slow motion on the last kill' }], move: true }];
  const ROWS = {}; for (const t of TABS) for (const r of t.rows) ROWS[r.k] = r;
  // a saved value is used only if it still makes sense
  SL.loadOptions = store => { if (!store.get('righted', false)) { if (store.get('assist', true) === false) store.set('assist', true); store.set('righted', true); } const o = {}; for (const k in ROWS) { const r = ROWS[k], v = store.get(k, r.def); o[k] = r.pick ? (r.pick.includes(v) ? v : r.def) : typeof r.def === 'boolean' ? !!v : typeof v === 'number' && isFinite(v) ? Math.max(r.min, Math.min(r.max, v)) : r.def; } return o; };

  /* ---------- key bindings ---------- */
  const GROUPS = [['Flying', [['up', 'Nose up'], ['down', 'Nose down'], ['left', 'Turn left'], ['right', 'Turn right'], ['thrU', 'Throttle up'], ['thrD', 'Throttle down'], ['boost', 'Afterburner'], ['brake', 'Airbrake'], ['roll', 'Barrel roll'], ['yawL', 'Rudder left'], ['yawR', 'Rudder right'], ['dock', 'Landing wheels']]],
    ['Fighting', [['gun', 'Guns'], ['missile', 'Missile'], ['flare', 'Flares'], ['next', 'Next target'], ['order', 'Orders for Bracken']]], ['Everything else', [['view', 'Change camera'], ['pause', 'Pause'], ['mute', 'Sound on or off']]]];
  const USUAL = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], thrU: ['KeyE', ''], thrD: ['KeyQ', ''], boost: ['ShiftLeft', 'ShiftRight'], brake: ['KeyB', ''], roll: ['KeyR', ''], yawL: ['KeyZ', ''], yawR: ['KeyX', ''], dock: ['KeyL', ''],
    gun: ['Space', ''], missile: ['KeyF', 'Enter'], flare: ['KeyC', ''], next: ['KeyT', ''], order: ['KeyG', ''], view: ['KeyV', ''], pause: ['KeyP', ''], mute: ['KeyM', ''] };
  const TITLE = {}; for (const [, list] of GROUPS) for (const [a, n] of list) TITLE[a] = n;
  // keys the browser or the system would act on as well
  const TAKEN = /^(Escape|Tab|F\d+|Control|Meta|OS|Alt|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Browser|Launch|Media|Audio|Power|Sleep|Wake|Fn|Unidentified)/;
  let printed = null; try { const k = navigator.keyboard; if (k && k.getLayoutMap) k.getLayoutMap().then(m => { printed = m; if (SL.keys.changed) SL.keys.changed(); }).catch(() => {}); } catch (e) {}
  const NAMES = { Space: 'Space', Enter: 'Enter', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', PageUp: 'Page up', PageDown: 'Page down', NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .' };
  const label = c => { if (!c) return ''; if (/^(Key|Digit|Semi|Quote|Comma|Period|Slash|Back|Minus|Equal|Bracket|Intl)/.test(c) && c !== 'Backspace' && printed && printed.get(c)) return printed.get(c).toUpperCase(); return NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); };
  const K = SL.keys = { of: {}, map: {}, changed: null, title: TITLE, label,
    load(store) { K.store = store; const saved = store.get('keys', {}) || {}, seen = new Set(); for (const a in USUAL) { const v = Array.isArray(saved[a]) ? saved[a] : USUAL[a]; K.of[a] = [0, 1].map(i => { const c = typeof v[i] === 'string' && !TAKEN.test(v[i]) ? v[i] : ''; if (!c || seen.has(c)) return ''; seen.add(c); return c; }); } K.index(); },
    index() { for (const c in K.map) delete K.map[c]; for (const a in K.of) for (const c of K.of[a]) if (c) K.map[c] = a; if (K.changed) K.changed(); },
    // gives a key to an action. The key leaves whatever it did before; returns that action, if any
    bind(a, slot, code) { const was = K.map[code]; if (code && was) K.of[was] = K.of[was].map(c => c === code ? '' : c); K.of[a][slot] = code; K.store.set('keys', K.of); K.index(); return was && was !== a ? was : null; },
    reset() { for (const a in USUAL) K.of[a] = USUAL[a].slice(); K.store.set('keys', K.of); K.index(); },
    // the name to print in a hint
    name(a) { const v = K.of[a].filter(Boolean).map(label); return !v.length ? '[no key]' : v.length === 2 && v[0] === 'Left Shift' && v[1] === 'Right Shift' ? 'Shift' : v[0]; },
    both(a) { const v = K.of[a].filter(Boolean).map(label), s = [...new Set(v.map(x => x.replace(/^(Left|Right) Shift$/, 'Shift')))]; return s.join(' / ') || 'Not set'; },
    steer() { const set = i => ['up', 'left', 'down', 'right'].map(a => K.of[a][i]), one = s => { if (s.some(c => !c)) return s.every(c => !c) ? '' : s.filter(Boolean).map(label).join(' '); if (s.join() === 'ArrowUp,ArrowLeft,ArrowDown,ArrowRight') return 'Arrows'; const l = s.map(label); return l.every(x => x.length === 1) ? l.join('') : l.join(' '); }; return [one(set(0)), one(set(1))].filter(Boolean).join(' / ') || 'Not set'; } };

  /* ---------- the screen ---------- */
  // host: { opt, set(key, value), inFlight(), closed() }
  SL.settings = host => {
    const root = $('settings'), tabs = $('stabs'), body = $('sbody'), say = $('ssay'); let tab = TABS[0], wait = null; const ui = { open: false };
    const show = v => r => r.pick ? v : Math.round(v * r.scale) + r.unit, put = (r, v) => { host.set(r.k, v); };
    function range(r, id) { const box = make('div', 'srange'), i = make('input'), out = make('output'); Object.assign(i, { type: 'range', id, min: r.min, max: r.max, step: r.step, value: host.opt[r.k] }); const tell = () => { out.textContent = show(+i.value)(r); i.setAttribute('aria-valuetext', out.textContent); i.style.setProperty('--at', (i.value - r.min) / (r.max - r.min) * 100 + '%'); }; tell(); i.oninput = () => { tell(); if (!r.late) put(r, +i.value); }; i.onchange = () => put(r, +i.value); box.append(i, out); return box; }
    function flip(r, id) { const b = make('button', 'sflip'), tell = () => { const v = host.opt[r.k]; b.setAttribute('aria-checked', v); b.textContent = v ? 'On' : 'Off'; }; b.type = 'button'; b.id = id; b.setAttribute('role', 'switch'); b.setAttribute('aria-labelledby', id + '-l'); b.onclick = () => { put(r, !host.opt[r.k]); tell(); }; tell(); return b; }
    function pick(r, id) { const box = make('div', 'spick'), off = r.ready && host.inFlight(), bs = r.pick.map(v => { const b = make('button', '', v); b.type = 'button'; b.setAttribute('role', 'radio'); b.disabled = off; b.onclick = () => { put(r, v); tell(); }; return b; }); const tell = () => bs.forEach((b, i) => b.setAttribute('aria-checked', r.pick[i] === host.opt[r.k])); box.id = id; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-labelledby', id + '-l'); tell(); box.append(...bs); return box; }
    function row(r) { const id = 's-' + r.k, e = make('div', 'srow'), l = make('label', '', r.label); l.id = id + '-l'; if (!r.pick && typeof r.def !== 'boolean') l.htmlFor = id; const t = make('div'); t.append(l); const note = r.ready && host.inFlight() ? 'Change this in the main menu, between sorties' : r.note; if (note) t.append(make('small', '', note)); e.append(t, r.pick ? pick(r, id) : typeof r.def === 'boolean' ? flip(r, id) : range(r, id)); return e; }
    function keyRow(a) { const e = make('div', 'srow skey'), up = host.opt.stick && (a === 'up' ? 'down' : a === 'down' ? 'up' : ''), name = TITLE[up || a], box = make('div', 'skeys'); e.append(make('span', '', name)); for (const i of [0, 1]) { const c = K.of[a][i], b = make('button', c ? '' : 'none', c ? label(c) : i ? '+' : 'Not set'); b.type = 'button'; b.id = 'k-' + a + i; if (!c && !i && !K.of[a][1]) b.classList.add('miss'); b.setAttribute('aria-label', name + (i ? ', second key: ' : ', key: ') + (c ? label(c) : 'not set') + '. Press to change'); b.onclick = () => listen(a, i, name); box.append(b); } e.append(box); return e; }
    function draw(focus) {
      wait = null; body.textContent = ''; tabs.textContent = ''; for (const t of TABS) { const b = make('button', '', t.name); b.type = 'button'; b.id = 'tab-' + t.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === tab); b.setAttribute('aria-controls', 'sbody'); b.tabIndex = t === tab ? 0 : -1; b.onclick = () => { tab = t; say.textContent = ''; body.scrollTop = 0; draw('tab-' + t.id); }; tabs.append(b); }
      body.setAttribute('aria-labelledby', 'tab-' + tab.id); for (const r of tab.rows) body.append(row(r));
      if (tab.move && !host.inFlight()) { const box = make('div', 'smove'), t = make('textarea'), a = make('button', 'opt', 'Copy my progress'), b = make('button', 'opt', 'Load progress'); t.id = 'smtext'; t.rows = 2; t.spellcheck = false; t.setAttribute('aria-label', 'Progress code'); t.placeholder = 'Paste a progress code here'; a.type = b.type = 'button';
        a.onclick = async () => { t.value = host.pack(); t.select(); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (x) {} } say.textContent = ok ? 'Copied. Open the other copy of the game, paste it into this box there, and choose Load progress.' : 'Select the text in the box and copy it, then paste it into the other copy of the game.'; };
        b.onclick = () => { if (!t.value.trim()) { say.textContent = 'Paste a progress code into the box first.'; t.focus(); return; } if (b.dataset.sure !== '1') { if (!host.check(t.value)) { say.textContent = 'That is not a progress code. Copy the whole text and try again.'; return; } b.dataset.sure = '1'; b.textContent = 'Replace what is here?'; say.textContent = 'This replaces the progress and settings in this copy of the game.'; return; } host.unpack(t.value); };
        body.append(make('h3', '', 'Move your progress')); body.append(make('p', 'shelp', 'Scores, story, salvage, jets and settings, for example to take them to the offline version.')); box.append(t, a, b); body.append(box); }
      if (tab.keys) { body.append(make('h3', '', 'Keys')); body.append(make('p', 'shelp', 'Choose a box, then press the new key. Backspace empties it and Esc cancels.')); for (const [n, list] of GROUPS) { body.append(make('h4', '', n)); for (const [a] of list) body.append(keyRow(a)); } }
      $('sreset').textContent = 'Reset ' + tab.name.toLowerCase(); if (focus && $(focus)) $(focus).focus({ preventScroll: focus.startsWith('tab-') });
    }
    function listen(a, i, name) { draw(); wait = { a, i, name }; const b = $('k-' + a + i); b.textContent = 'Press a key'; b.classList.add('wait'); b.focus(); say.textContent = 'Press the new key for ' + name.toLowerCase() + '.'; }
    function caught(code) {
      const { a, i, name } = wait, id = 'k-' + a + i; if (code === 'Escape') { say.textContent = 'Nothing changed.'; draw(id); return; }
      if (code === 'Backspace') { K.bind(a, i, ''); say.textContent = K.of[a].some(Boolean) ? 'Removed.' : name + ' has no key now.'; draw(id); return; }
      if (TAKEN.test(code)) { say.textContent = 'The browser uses that key. Try another one.'; return; }
      const from = K.bind(a, i, code); say.textContent = name + ' is now ' + label(code) + '.' + (from ? ' It was ' + TITLE[from].toLowerCase() + (K.of[from].some(Boolean) ? ', which still has ' + label(K.of[from].find(Boolean)) + '.' : ', which has no key now.') : ''); draw(id);
    }
    // while the screen is open it hears every key first, so nothing reaches the game
    addEventListener('keydown', e => { if (!ui.open) return; if (wait) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) caught(e.code); return; }
      if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); ui.close(); return; }
      const on = document.activeElement; if (on && on.getAttribute('role') === 'tab' && /^Arrow(Left|Right)$/.test(e.code)) { const n = TABS.length, j = (TABS.indexOf(tab) + (e.code === 'ArrowRight' ? 1 : n - 1)) % n; e.preventDefault(); tab = TABS[j]; say.textContent = ''; draw('tab-' + tab.id); }
      e.stopImmediatePropagation(); }, true);
    root.addEventListener('pointerdown', e => { if (wait && !e.target.closest('.wait')) { say.textContent = 'Nothing changed.'; const t = e.target.closest('button,input'); if (!t || !t.id || t.id.startsWith('k-')) draw(); else wait = null; } });
    $('sreset').onclick = () => { for (const r of tab.rows) if (!(r.ready && host.inFlight())) put(r, r.def); if (tab.keys) K.reset(); say.textContent = 'Everything on this page is back to its starting value.'; draw(); };
    $('sdone').onclick = () => ui.close();
    ui.show = () => { ui.open = true; root.hidden = false; say.textContent = ''; draw('tab-' + tab.id); body.scrollTop = 0; }; ui.close = () => { if (!ui.open) return; ui.open = false; wait = null; root.hidden = true; host.closed(); }; ui.refresh = () => { if (ui.open && !wait) draw(); };
    return ui;
  };
})();
