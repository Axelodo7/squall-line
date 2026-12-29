// The ready room. Nineteen sorties, in story order, sit along one unbroken horizon line, each stretch of it the outline of the land you would fly
// over; pick a stretch and its name, job and briefing come up above it.
window.SL = window.SL || {};
SL.menu = host => {
  'use strict';
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  // outlines, 100 wide and 40 high; every one leaves and rejoins the horizon at 32 so the line never breaks
  const LAND = {
    0: '10,32 18,26 26,18 31,22 38,13 46,24 54,30 62,32 70,28 77,22 84,29 92,32',                                                           // islands
    1: '20,32 22,29 32,29 34,32 44,32 46,27 57,27 59,32 69,32 71,29 81,29 83,32',                                                           // three barges
    7: '8,32 10,22 27,20 30,32 40,32 43,14 52,11 60,13 64,32 74,32 76,25 90,24 92,32',                                                      // icebergs
    2: '12,29 20,27 22,27 23.5,9 25,27 40,23 50,22 51.5,5 53,22 66,26 74,27 75.5,11 77,27 88,31',                                           // siphon towers
    11: '10,30 20,20 27,9 33,19 39,14 47,27 56,30 64,22 72,6 80,20 88,29',                                                                  // peaks
    5: '8,32 8,22 16,22 16,27 22,27 22,12 31,12 31,20 38,20 38,5 46,5 46,17 54,17 54,24 61,24 61,10 70,10 70,21 79,21 79,28 88,28 88,32',   // the city
    9: '16,21 22,17 27,28 44,20 54,12 60,27 76,20 84,16 89,29',                                                                             // dunes
    6: '6,14 34,13 37,20 41,22 44,38 54,38 57,24 61,21 64,13 94,14',                                                                        // the canyon
    8: '16,28 30,18 40,8 44,7 47,13 54,13 57,7 61,8 72,19 86,28',                                                                           // the crater
    10: '8,32 10,16 14,11 19,12 22,31 32,32 35,10 40,5 46,7 50,30 60,32 63,19 68,14 73,17 76,32 82,32 85,23 90,21 94,32',                    // stone towers
    3: '5,32 8,24 6,19 11,15 13,9 21,6 29,8 34,13 36,20 40,25 42,32 58,32 60,25 64,20 66,13 71,8 79,6 87,9 89,15 94,19 92,24 95,32',          // the storm: two walls of cloud and the eye
    12: '10,32 16,29 24,29 28,32 44,32 46,27 50,27 53,9 56,27 60,29 63,32 78,32 80,14 83,14 85,32 92,32',                                    // a drowned town: rooftops, the church, the lighthouse
    13: '8,32 8,27 22,27 22,21 38,21 38,14 62,14 62,20 76,20 76,26 92,26 92,32',                                                            // the Terraces
    14: '6,32 8,25 14,25 14,29 22,29 24,32 38,32 42,16 47,9 50,8 53,9 58,16 62,32 76,32 78,28 86,28 86,24 92,24 94,32',                      // the engine among its rocks
    16: '6,32 14,29 26,29 28,22 44,22 46,29 58,30 70,30 72,17 86,17 88,29 95,32',                                                            // the salt flats and their mesas
    17: '6,31 16,22 22,25 32,11 38,18 44,8 52,21 60,14 66,22 76,10 84,22 94,31',                                                              // the autumn valley
    18: '4,32 8,32 10,27 28,27 30,23 38,23 40,16 43,16 44,8 46,8 47,16 51,16 53,21 57,14 61,14 62,21 66,26 88,26 90,32',                    // the ship at night
    15: '6,32 11,32 13,26 30,26 32,22 40,22 42,14 46,14 47,5 49,5 50,14 54,14 56,19 59,12 63,12 64,20 68,25 90,25 92,32',                  // the battleship
    4: '14,27 28,24 42,27 56,29 70,24 84,23' };                                                                                              // open country                                                                                              // open country
  Object.assign(LAND, { 30: '8,32 14,24 20,32 28,18 34,32 42,12 48,32 56,22 62,32 70,8 76,32 84,20 90,32', 31: '6,32 10,12 18,7 24,14 30,8 38,15 44,6 52,13 60,7 68,14 76,8 84,13 90,10 94,32', 19: '12,32 20,30 30,16 46,13 52,6 57,13 78,14 82,20 70,22 60,24 88,30', 20: '6,31 14,28 24,31 34,27 46,31 50,20 53,20 55,31 66,28 78,31 90,28', 21: '4,32 8,10 18,6 28,12 38,7 46,16 50,32 54,16 62,7 72,12 82,6 92,10 96,32', 22: '10,32 18,28 26,28 30,12 33,12 35,28 50,26 62,30 74,20 86,30', 23: '10,32 16,29 24,29 28,32 44,32 46,27 50,27 53,9 56,27 60,29 63,32 78,32 80,14 83,14 85,32', 24: '6,32 14,25 22,29 38,32 42,12 50,4 58,12 62,32 76,32 80,24 90,28' });
  const DAILY = 30, JOB = { 31: 'Endless waves', 19: 'Air refueling', 20: 'Night rescue', 21: 'Blind flight', 22: 'Play as Ragwing', 23: 'Play as Ragwing', 24: 'Play as Ragwing', 16: 'Mock dogfight', 17: 'Two on two', 18: 'Night deck launch', 15: 'Battleship', 0: 'Catch the thieves', 1: 'Escort and guide', 7: 'Icebreaker escort', 2: 'Photo run', 11: 'Race', 5: 'City chase', 9: 'Train strike', 6: 'Canyon chase', 8: 'Crater strike', 10: 'Mothership', 3: 'Storm duel', 4: 'Free flight', 12: 'Search', 13: 'Defend the ship', 14: 'The storm engine' }, Y = SL.STORY;
  const box = $('sorties'), tiles = []; let wait = 0;
  const svg = pts => { const s = document.createElementNS(NS, 'svg'), line = '0,32 ' + pts + ' 100,32'; s.setAttribute('viewBox', '0 0 100 40'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true'); for (const [tag, p, c] of [['polygon', '0,40 ' + line + ' 100,40', 'ground'], ['polyline', line, 'edge']]) { const e = document.createElementNS(NS, tag); e.setAttribute('points', p); e.setAttribute('class', c); s.append(e); } return s; };
  host.missions.forEach((m, i) => { const b = make('button', 'sortie'); b.type = 'button'; b.id = 'sortie-' + i; b.append(svg(LAND[m.sid] || LAND[0]), make('b', '', m.name), make('small')); b.onclick = () => pick(i); const c = Y.chapterOf(m.sid); const grp = { 4: 'Any time', 19: 'Special flights', 22: 'The Flock' }[m.sid]; if (c < 0) { if (grp) b.dataset.ch = grp; } else if (Y.CHAPTERS[c].of[0] === m.sid) b.dataset.ch = (c + 1) + '. ' + Y.CHAPTERS[c].name; box.append(b); tiles.push(b); });
  // left and right walk along the horizon; Home and End jump to its ends
  // and Enter flies the one you are on
  document.addEventListener('keydown', e => { if ($('menu').hidden || e.ctrlKey || e.altKey || e.metaKey) return; const n = tiles.length, at = host.sel(), on = document.activeElement, loose = on === document.body || box.contains(on);
    if (e.key === 'Enter' && loose) { e.preventDefault(); $('launch').click(); return; }
    const to = { ArrowRight: Math.min(n - 1, at + 1), ArrowLeft: Math.max(0, at - 1), Home: 0, End: n - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); pick(to); tiles[to].focus({ preventScroll: true }); });
  // the words change at once; the land behind them is only prepared once you settle on a sortie
  function pick(i) { if (i === host.sel()) return; host.choose(i); show(); clearTimeout(wait); wait = setTimeout(host.settle, 380); }
  function show() { const i = host.sel(), m = host.missions[i], best = host.best(m), run = m.sid === DAILY ? host.streak() : 0; tiles.forEach((b, k) => { const on = k === i, f = host.best(host.missions[k]); b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; const nx = host.tale.next() === host.missions[k].sid; b.lastChild.textContent = nx ? 'Next' : host.missions[k].sid === DAILY ? f ? 'Flown today' : 'New today' : f ? 'Force ' + f.f : ''; b.lastChild.className = nx ? 'next' : ''; });
    $('o-race').hidden = m.sid !== 11; $('o-prac').hidden = !!m.as; $('mname').textContent = m.name; $('mbrief').textContent = m.brief; const meta = $('mmeta'); meta.textContent = ''; const ch = Y.chapterOf(m.sid); for (const t of [ch < 0 ? '' : 'Chapter ' + (ch + 1), m.job || JOB[m.sid], m.free ? 'No clock' : m.hour, m.sid === DAILY ? (best ? 'Your best today: ' + best.s.toLocaleString('en-US') : 'Not flown yet') + (run > 1 ? ', ' + run + ' days in a row' : '') : m.score && best ? 'Best: ' + best.s.toLocaleString('en-US') : best ? 'Best: force ' + best.f : m.free ? '' : 'Not flown yet']) if (t) meta.append(make('span', '', t));
    const b = tiles[i]; if (box.scrollWidth > box.clientWidth + 4) box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  // how far along the map is: a thin line filling along the foot of Launch
  const ready = p => { const b = $('launch'); b.style.setProperty('--p', p); b.classList.toggle('busy', p < 1); };
  return { show, ready, cancel() { clearTimeout(wait); } };
};
