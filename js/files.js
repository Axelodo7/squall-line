// Where the game's own files come from. On the web they sit beside the page. In the offline version every one of them is packed into
// the page itself, so it runs from a single file with no connection.
window.SL = window.SL || {};
SL.files = (() => {
  'use strict';
  const packed = p => document.getElementById('f:' + p), open = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
  return {
    offline: !!document.querySelector('script[id^="f:"]'),
    async bytes(p) { const e = packed(p); if (e) return open(e.textContent.trim()).buffer; const r = await fetch(p); if (!r.ok) throw new Error(p); return r.arrayBuffer(); },
    image: p => new Promise((ok, no) => { const i = new Image(), e = packed(p); i.onload = () => ok(i); i.onerror = () => no(new Error(p)); i.src = e ? 'data:image/webp;base64,' + e.textContent.trim() : p; }),
    script: p => new Promise((ok, no) => { const s = document.createElement('script'), e = packed(p); if (e) { s.textContent = e.textContent; document.head.appendChild(s); ok(); return; } s.src = p; s.onload = ok; s.onerror = () => no(new Error(p)); document.head.appendChild(s); })
  };
})();
