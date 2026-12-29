// Runs before everything else. If a part of the game cannot arrive or start, the menu says what happened and what to do about it.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), again = () => location.reload();
  let said = false;
  window.SQUALL_STOP = (title, text) => {
    if (said) return; said = true;
    for (const id of ['loading', 'pause', 'settings', 'debrief', 'touch', 'scene', 'logbook']) $(id).hidden = true;
    $('menu').hidden = false; $('menu').classList.add('stopped'); $('mname').textContent = title; $('mmeta').textContent = ''; $('mbrief').textContent = text;
    const b = $('launch'); b.disabled = false; b.classList.remove('busy'); b.textContent = 'Try again'; b.onclick = again;
  };
  addEventListener('error', e => {
    if (window.squall) return; const t = e.target, file = t && t.tagName === 'SCRIPT'; if (!file && !e.message) return;
    if (file) window.SQUALL_STOP('Part of the game is missing', 'One of its files did not load. Check your connection, then try again.');
    else window.SQUALL_STOP('The game could not start', 'Reload the page. If it stops here again, try another browser. (' + String(e.message).slice(0, 120) + ')');
  }, true);
  // the lettering arrives when it can; a slow font server must not hold up the page
  if (document.getElementById('fonts')) return; // the offline version carries its lettering inside the page
  const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'lib/fonts.css';
  f.onload = () => document.fonts && document.fonts.load && document.fonts.load('600 12px "Martian Mono"'); document.head.append(f);
})();
