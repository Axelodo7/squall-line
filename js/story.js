// The story. Four chapters over fourteen sorties: who is stealing the islands' storm warnings, what they are building with them,
// and what Longshore did twelve years ago. Scenes play before and after sorties, over the live sky; each plays once, and can be
// read or heard again in the logbook. One decision near the end changes who is with you for the last sortie and how it closes.
window.SL = window.SL || {};
SL.STORY = (() => {
  'use strict';
  const T = 'Tallow', B = 'Bracken', R = 'Ragwing', S = 'Skua';
  // each speaker flies a pennant: field, mark, shape
  const CAST = { Tallow: ['#ffd23f', '#0b2530', 'bar'], Bracken: ['#8fc46a', '#0b2530', 'half'], Ragwing: ['#c81e3c', '#f3dfe2', 'torn'], Skua: ['#f3f3ee', '#ff7a1a', 'point'], Fulmar: ['#39414a', '#e8e4d8', 'bar'], Tern: ['#c8322a', '#f1eee6', 'half'], Merrow: ['#7fb7c9', '#eef7f0', 'dot'], Wren: ['#5b5563', '#f3dfe2', 'point'] };
  const CHAPTERS = [{ name: 'Small Weather', of: [0, 16, 1, 7, 17, 2] }, { name: 'What They Took', of: [11, 5, 9, 6, 12] }, { name: 'The Engine', of: [8, 15, 18, 10, 13] }, { name: 'The Long Storm', of: [3, 14] }];
  // a line is [who, words, recording]; `if` picks between the two endings
  const SCENES = {
    b0: { name: 'The new pilot', sid: 0, lines: [
      [T, 'There are thirty-nine storm stations across the Sill Islands, and this ship keeps every one of them talking. When a station goes quiet, somebody has to go and look. This spring, eleven have gone quiet. You are our new Petrel pilot. So go and look.', 'st-open'],
      [B, 'You must be the new pilot. I am Bracken. I fly on your wing, and I make the tea. People complain about both.', 'st-b0']] },
    a0: { name: 'Odd sort of thieves', sid: 0, lines: [
      [B, 'Odd sort of thieves. They left the tools and the money tin. All they wanted was the storm cores.', 'st-a0-1'],
      [T, 'A storm core hears bad weather three days before it comes. It is no use to anybody but us. You could not even sell it.', 'st-a0-2']] },
    b16: { name: 'The combat school', sid: 16, lines: [
      [T, 'Before I send you out again, somebody wants a look at you. Fulmar taught every Petrel pilot we ever had, and has not been impressed since.', 'st-b16-1'],
      ['Fulmar', 'I was impressed once. It was a Tuesday. Get your helmet.', 'st-b16-2']] },
    a16: { name: 'High praise', sid: 16, lines: [
      ['Fulmar', 'You think about the jet too much. Think about the pilot in the other one. Where do they want to be? Go and be there first.', 'st-a16-1'],
      [B, 'That was twenty-six whole words of advice. I got four.', 'st-a16-2']] },
    b17: { name: 'The other pair', sid: 17, lines: [
      ['Tern', 'Fulmar says you two are good. Fulmar also says the soup here is good, so let us not get carried away.', 'st-b17-1'],
      [B, 'I do not like that one. I do like the soup.', 'st-b17-2']] },
    a17: { name: 'What a wingman is for', sid: 17, lines: [
      ['Tern', 'Fine. You were better. Do not tell anybody I said it.', 'st-a17-1'],
      ['Fulmar', 'Twelve years ago I had a pilot who flew off alone, on the worst night there ever was. Best I ever taught. I should have been on that wing. So I teach pairs now.', 'st-a17-2']] },
    b18: { name: 'Guests for the night', sid: 18, lines: [
      [T, 'Stay aboard the Bellwether tonight. Her engines are in pieces, and the raiders know exactly where she is.', 'st-b18-1'],
      [B, 'I have never slept on a battleship. I still have not.', 'st-b18-2']] },
    a18: { name: 'Still floating', sid: 18, lines: [
      ['Tern', 'I heard about last night. Two Razorbills, in the dark. All right. You can have my locker.', 'st-a18-1'],
      [T, 'The Bellwether is still floating, and Halyard still has its battleship. Get some sleep. We go to the bay in the morning.', 'st-a18-2']] },
    a1: { name: 'The old chart', sid: 1, lines: [
      [B, 'Here is a funny thing. The old chart in the tea room shows forty stations. We look after thirty-nine.', 'st-a1-1'],
      [T, 'Old charts are full of mistakes, Bracken. Get some rest.', 'st-a1-2']] },
    a7: { name: 'Polite raiders', sid: 7, lines: [
      [T, 'The station is warm again. They say the raiders came for their heating coils last week, and said sorry on the way out.', 'st-a7-1'],
      [B, 'What kind of raider says sorry?', 'st-a7-2']] },
    b2: { name: 'Listening', sid: 2, lines: [
      [T, 'Those towers are not stealing power. They are listening. Somebody is copying down every forecast we make.', 'st-b2']] },
    a2: { name: 'A list of parts', sid: 2, lines: [
      [B, 'Cores to hear a storm. Coils to warm one. Forecasts to find one. What do you build with all that, Tallow?', 'st-a2-1'],
      [T, 'Nothing good. And I can only think of one pilot who would know how.', 'st-a2-2'],
      [B, 'You have gone quiet. You never go quiet.', 'st-a2-3']] },
    b11: { name: 'A wager', sid: 11, lines: [
      [S, 'Petrel! They say you are quick. Race me. If you win, I will tell you where the flock keeps its treasure. If I win, I get to be unbearable.', 'st-b11']] },
    a11: { name: 'Ask her', sid: 11, lines: [
      [S, 'Fine. A deal is a deal. Your forecasts are in Halyard, and a train is taking the rest across the sand. I only race for those people. I never asked what it was all for.', 'st-a11-1'],
      [S, 'You should ask somebody, though. Ask your radio lady about Merrow.', 'st-a11-2'],
      [B, 'What is Merrow?', 'st-a11-3'],
      [T, 'An island. It is late. Go to bed, both of you.', 'st-a11-4']] },
    a5: { name: 'What the report says', sid: 5, lines: [
      [B, 'I looked it up. Merrow had three hundred people and a storm station. It drowned in one night, twelve years ago. The report says the station never called for help.', 'st-a5-1'],
      [T, 'Yes. That is what the report says.', 'st-a5-2']] },
    a9: { name: 'The ringed island', sid: 9, lines: [
      [B, 'There was a chart on that train. All our stations, crossed off one at a time. And one island with a ring around it. Merrow again.', 'st-a9']] },
    a6: { name: 'Somebody is calling', sid: 6, lines: [
      [B, 'We have the cores back, and one of them is still talking. There is a station calling on it, over and over. It says it is Merrow.', 'st-a6-1'],
      [T, 'That is not possible. Merrow is under the sea.', 'st-a6-2'],
      [B, 'Then who is calling?', 'st-a6-3']] },
    a12: { name: 'The night of the storm', sid: 12, lines: [
      [T, 'I had one working line that night, and two islands calling. Halyard has fifty thousand people. I was told to keep the line for Halyard, so I did.', 'st-a12-1'],
      [T, 'But I heard her. I heard Merrow call until four in the morning. Then somebody put a report in front of me that said they never did, and I signed it.', 'st-a12-2'],
      [B, 'And Linnet?', 'st-a12-3'],
      [T, 'Flew out there alone, against orders, and found nothing but water. I never heard that voice again, until today.', 'st-a12-4']] },
    b8: { name: 'What it is for', sid: 8, lines: [
      [T, 'So now we know what it is all for. It is an engine that can steer a storm. It has ears, and it has a map. All it needs is heat.', 'st-b8']] },
    a8: { name: 'Steer it where?', sid: 8, lines: [
      [B, 'An engine that steers storms. Steers them where?', 'st-a8-1'],
      [T, 'Away from the small islands, and over Halyard, I should think. So that the city can find out what it is like to call, and have nobody answer.', 'st-a8-2']] },
    b15: { name: 'The old guard ship', sid: 15, lines: [
      [T, 'The Bellwether guarded Halyard for sixty years. Last night somebody locked her crew below and sailed her out of the harbor.', 'st-b15-1'],
      [B, 'What do raiders want with a battleship?', 'st-b15-2'],
      [T, 'Nobody argues with a battleship. They mean to keep the whole city indoors until the storm arrives.', 'st-b15-3']] },
    a15: { name: 'Soup', sid: 15, lines: [
      [B, 'The captain gave us soup, and this. It is the raiders\u2019 own chart. A bay full of stone towers, with a big red cross on it.', 'st-a15-1'],
      [T, 'That will be the Rookery. Finish your soup.', 'st-a15-2']] },
    a10: { name: 'No games this time', sid: 10, lines: [
      [S, 'Petrel, it is Skua. No games this time. The engine was never on the Rookery. It is out at sea, it is running, and they cannot switch it off.', 'st-a10-1'],
      [S, 'It was meant for Halyard. Now it is coming for everybody. My sister lives on the Terraces. Please.', 'st-a10-2']] },
    a13: { name: 'Not an order', sid: 13, lines: [
      [B, 'The storm is still growing. All we have done is tell people where to stand.', 'st-a13-1'],
      [T, 'Then somebody has to go inside it and break the engine. I will not order you to do that. I have had enough of orders.', 'st-a13-2'],
      [B, 'She is asking, Petrel. I think we are going.', 'st-a13-3']] },
    a3: { name: 'The raft', sid: 3, lines: [
      [B, 'I can see a raft. Ragwing is alive, down there in the water. But the storm is closing, Petrel, and we have time for one thing.', 'st-a3']],
      ask: { text: 'What do you do?', key: 'mercy', a: ['Pull Ragwing out', 'Bracken makes the rescue, so you fly the last sortie alone.', [
        [T, 'We do not leave people in the water. Not again. Bracken, go and get our Linnet.', 'st-y1'],
        [R, 'You should have left me there. Listen, then. I built that engine. I can tell you how to break it.', 'st-y2']]], b: ['Go for the engine', 'Bracken stays on your wing. Somebody else will have to look for the raft.', [
        [T, 'Mark the place. We are coming back for that raft, if there is anything left to come back in.', 'st-n1'],
        [S, 'Leave the raft to me. I am fast, remember? You go and break the thing.', 'st-n2']]] } },
    a14: { name: 'Fair, with a light wind', sid: 14, end: true, lines: [
      [T, 'This is Longshore, to every station. The storm is over. Before I give you the weather, there is something I should have said twelve years ago.', 'st-e1'],
      [T, 'Merrow called us that night. I heard them, and I did not answer. Their names were left out of the report. They are going back in, every one.', 'st-e2'],
      [R, 'There is a lamp burning on Merrow again. I lit it this morning. It could use a keeper, and I am tired of being angry.', 'st-e3', true],
      [S, 'I found your raft, by the way. One pilot, very cold and very cross. I took Linnet home to Merrow. There is a lamp burning there again.', 'st-e4', false],
      [B, 'That makes forty. The old chart was right all along. Does anybody want tea?', 'st-e5'],
      [T, 'All stations, this is Longshore, with your weather. Fair, with a light wind, from Halyard all the way out to Merrow.', 'st-e6']] }
  };
  Object.assign(SCENES, {
    b22: { name: 'Before all this', sid: 22, lines: [
      [R, 'This is the part nobody tells. I was Linnet, and I had a jet, a radio, and a mother on Merrow. Then I had a radio.', 'st-b22-1'],
      ['Wren', 'So what is the plan? Please tell me there is a plan.', 'st-b22-2'],
      [R, 'We take the one thing that can hear a storm coming. And nobody gets hurt, Wren. Not one person.', 'st-b22-3']] },
    a22: { name: 'They listen', sid: 22, lines: [
      ['Wren', 'Three storm cores. I have never held one. What do they do?', 'st-a22-1'],
      [R, 'They listen. That is more than anybody did for us.', 'st-a22-2']] },
    b23: { name: 'Do not wait up', sid: 23, lines: [
      [R, 'It is twelve years tonight. I am going back to Merrow, to light the lamp. Do not wait up for me.', 'st-b23']] },
    a23: { name: 'Lost in the fog', sid: 23, lines: [
      ['Fulmar', 'I told Tallow I lost you in the fog. I have never lost anybody in fog.', 'st-a23-1'],
      [R, 'Thank you, Fulmar. I should have waited for you, that night. I should have let you fly on my wing.', 'st-a23-2']] },
    b24: { name: 'Somewhere they will notice', sid: 24, lines: [
      ['Wren', 'It really works? I thought you were making it up.', 'st-b24-1'],
      [R, 'It can pick up a storm, and put it down somewhere else. Somewhere they will notice.', 'st-b24-2']] },
    a24: { name: 'You know the rest', sid: 24, lines: [
      [R, 'I could not switch it off. I built it out of everything I was angry about, and none of that had a switch.', 'st-a24-1'],
      [R, 'Then a little bird came out of the storm, flying the way I used to. You know the rest.', 'st-a24-2']] } });
  // recordings for lines spoken in flight, found by how the line begins
  const VOICE = { 'f-up': 'So you are the new Petrel', 'f-r1': 'Round one.', 'f-r2': 'Round two.', 'f-r3': 'Round three.', 'f-w1': 'Good. You kept', 'f-w2': 'Ha! That was', 'f-w3': 'And there I go', 'f-l1': 'You had me, and', 'f-l2': 'You turned early', 'f-l3': 'You flew straight', 'f-out': 'I am out. Nicely', 'f-fight': 'Fight is on when', 'f-scis': 'Scissors.', 'f-roll': 'Big lazy roll', 'f-down': 'Down I go.', 'f-over': 'Over the top.', 'f-brake': 'Brakes. Told', 'f-home': 'That will do.', 'f-beat': 'That is the school',
    'k-tall': 'Is this them?', 'k-sun': 'That was the sun!', 'p-close': 'Stay close to me', 'p-paint': 'I am more paint', 'p-tail': 'One on my tail!', 'p-drag': 'Got it! Keep', 'd-razor': 'Two more, high and', 'd-one': 'One down, and', 'd-first': 'First group,', 'd-torp': 'Torpedo in the water', 'd-east': 'Second group,', 'd-west': 'Third group,', 'd-home': 'Nothing left on the scope', 't-bait': 'Got it! The data',
    's-three': 'Three balloons, three', 's-hook': 'It has hooked a pod', 's-pod': 'Pod away!', 's-over': 'That one is over the hills', 's-home': 'The sky is clear, and the balloons', 's-roll': 'The runway is clear', 's-wheels': 'Wheels down.', 's-firm': 'That was a firm one', 's-long': 'Too long.', 's-caught': 'Caught it!', 's-fish': 'Splash. Never mind',
    'c-burn': 'Two barges are burning', 'c-mark': 'Clover has lost her compass', 'c-home': 'They can see the runway lights', 'c-engine': 'That is the strangest fire engine', 'c-ducks': 'Look at that. Three', 'g-pics': 'Pictures, not shots', 'g-relay': 'There it is, in every picture', 'g-side': 'Get its good side',
    'n-hold': 'Hold your guns', 'n-low': 'Stay under two hundred feet', 'n-one': 'That is a hit!', 'n-two': 'Two. One more', 'n-quiet': 'She is dead in the water', 'n-near': 'She can nearly see Halyard', 'n-deck': 'Her captain says', 'n-away': 'Torpedo away!', 'n-miss': 'Missed her.', 'n-shells': 'Shells! Down', 'n-mags': 'Magpies, three of them', 'w-dark': 'Lights out, then', 'w-scope': 'I have lost that jet', 'w-lamp': 'It is on fire, and',
    'm-flats': 'Keep it low and slow', 'm-ears': 'The signal gets stronger', 'm-1': 'Longshore, this is Merrow station', 'm-2': 'Longshore, this is Merrow. The water', 'm-3': 'Longshore, I know there', 'm-breath': 'Tallow? Who was', 'm-4': 'We are all up in the church', 'm-5': 'If you can hear me', 'm-mother': 'That was my mother', 'm-heard': 'I heard her call', 'm-run': 'Petrel, get out of there. Please', 'm-go': 'You fly the way I', 'm-tell': 'Come home, Petrel. I will tell',
    'e-calling': 'This is Longshore, to all stations. There', 'e-lamps': 'Would you look at that', 'e-jammed': 'Something is jamming me', 'e-room': 'Is there room for one more', 'e-herons': 'Herons, coming for the ship', 'e-open': 'Listen to you, Tallow', 'e-ten': 'Ten stations left', 'e-every': 'Thirty-nine lamps',
    'w-sent': 'So she sent you', 'w-sorry': 'Linnet, it is Tallow', 'w-years': 'Twelve years. You', 'q-clock': 'It is so quiet in there', 'q-r3': 'There are three locks, on', 'q-b3': 'Three big machines', 'q-bolt': 'Lightning, building', 'q-heart': 'All three locks are gone', 'q-rheart': 'Go between the rings', 'q-bheart': 'It is wide open', 'q-apart': 'It is coming apart', 'q-sun': 'The wall is breaking up' };
  const SIDE = [22, 23, 24], ORDER = CHAPTERS.flatMap(c => c.of), chapterOf = sid => CHAPTERS.findIndex(c => c.of.includes(sid));
  Object.assign(VOICE, { 'o-cover': 'Covering you, Petrel', 'o-attack': 'On your target.', 'o-draw': 'Over here, you lot', 'o-wait': 'Give me a moment to get', 'y-jam': 'That strike blinded', 'y-ice': 'You are icing up', 'y-air': 'You have found a thermal', 'v-open': 'Here is today', 'v-done': 'That is the squall blown', 'v-end': 'I cannot see the end', 'v-razor': 'Razorbills in this one', 'v-three': 'That is three. The hangar', 'v-home': 'Good. Nobody ever beat',
    'u-dry': 'Petrel, you are down to fumes', 'u-cow': 'This is Tern, in the flying', 'u-in': 'You are in. Do not', 'u-slip': 'You slipped out', 'u-raid': 'Company! Break', 'u-brave': 'Are they gone', 'u-wind': 'The wind is getting up', 'u-home': 'That is you full', 'z-slow': 'Keep it slow, and keep it', 'z-whistle': 'They have whistles', 'z-first': 'There! Little orange', 'z-wreck': 'Those are not rescuers', 'z-more': 'More of them. Keep', 'z-all': 'That is every raft', 'z-home': 'Forty-one people',
    'x-open': 'I have you, Petrel. I cannot', 'x-hail': 'That is hail', 'x-hello': 'Hello? Is anybody there', 'x-ugly': 'Petrel! I have never been', 'x-lead': 'Ah. And those are', 'x-home': 'I can see both of you now', 'l-low': 'Low and quick, the way', 'l-shoot': 'And if somebody shoots', 'l-jump': 'Then we make them jump', 'l-chute': 'Chute open. Good', 'l-cross': 'Two patrol jets, coming up', 'l-sound': 'What does it sound like', 'l-rain': 'Rain. A long way', 'l-leave': 'That is all three. Now', 'l-small': 'It is so small', 'l-school': 'That was the school. There', 'l-quay': 'That was the quay', 'l-church': 'That was the church', 'l-lamp': 'There. Now somebody will', 'l-closed': 'Red jet over Merrow', 'l-turn': 'I know that turn', 'l-fog': 'I did not see anybody', 'l-bolt': 'Every bolt is tight', 'l-hears': 'Then let us see if', 'l-hum': 'It is humming', 'l-sky': 'One more. Then the whole', 'l-works': 'It works! Look', 'l-off': 'Right. That is plenty', 'l-did': 'I have. I did', 'l-run': 'Linnet, it is not stopping' });
  return { CAST, CHAPTERS, SCENES, VOICE, ORDER, SIDE, chapterOf };
})();

// The scene player and the logbook. host: {store, say(recording, done), hush, onScene(on), speaking}
SL.teller = host => {
  'use strict';
  const Y = SL.STORY, $ = id => document.getElementById(id), make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const save = Object.assign({ seen: {}, done: {}, mercy: null }, host.store.get('story', {})), keep = () => host.store.set('story', save);
  const NS = 'http://www.w3.org/2000/svg';
  // a signal pennant for whoever is speaking
  function pennant(who) {
    const [f, m, k] = Y.CAST[who] || Y.CAST.Tallow, s = document.createElementNS(NS, 'svg'), add = (t, a) => { const e = document.createElementNS(NS, t); for (const n in a) e.setAttribute(n, a[n]); s.append(e); }; s.setAttribute('viewBox', '0 0 48 34'); s.setAttribute('aria-hidden', 'true');
    add('rect', { x: 1, y: 0, width: 3, height: 34, fill: '#eef7f0' });
    const shape = { bar: '4,3 46,3 46,29 4,29', half: '4,3 46,8 46,24 4,29', torn: '4,3 46,3 40,9 46,14 38,18 45,24 36,29 4,29', point: '4,3 46,16 4,29', dot: '4,3 46,3 36,16 46,29 4,29' }[k]; add('polygon', { points: shape, fill: f });
    if (k === 'bar') add('rect', { x: 21, y: 3, width: 8, height: 26, fill: m }); else if (k === 'half') add('polygon', { points: '4,3 25,5.5 25,26.5 4,29', fill: m }); else if (k === 'torn') add('polygon', { points: '10,29 26,3 33,3 17,29', fill: m }); else if (k === 'point') add('polygon', { points: '4,10 26,16 4,22', fill: m }); else add('circle', { cx: 19, cy: 16, r: 6.5, fill: m });
    return s; }
  const box = $('scene'), who = $('swho'), flag = $('sflag'), txt = $('stext'), ask = $('sask'), more = $('smore');
  let run = null, wait = 0;
  const pick = lines => lines.filter(l => l[3] === undefined || l[3] === !!save.mercy);
  function line(l) {
    clearTimeout(wait); who.textContent = l[0]; flag.textContent = ''; flag.append(pennant(l[0])); txt.textContent = l[1]; box.style.setProperty('--who', Y.CAST[l[0]][0] === '#c81e3c' ? '#ff8ea3' : Y.CAST[l[0]][0]); for (const e of [flag, who, txt]) { e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); }
    const me = run, read = Math.max(2.4, l[1].length * .066), next = s => { if (run === me && me.line === l) wait = setTimeout(step, s * 1000); }; me.line = l; let told = false;
    host.say(l[2], s => { told = true; next(s ? s + .55 : read); }); setTimeout(() => { if (!told && run === me && me.line === l) next(read); }, 2500); // no sound card, no recording: read at a steady pace
  }
  function step() {
    clearTimeout(wait); if (!run || run.asking) return; host.hush(); const l = run.lines.shift(); if (l) { if (host.cut) host.cut(l[0]); line(l); return; }
    const s = run.scene; if (s) { save.seen[run.id] = true; keep(); if (s.ask && !run.asked && !run.replay) return choose(s.ask); if (s.ask && run.replay && !run.asked && save.mercy !== null) { run.asked = true; run.lines = (save.mercy ? s.ask.a : s.ask.b)[2].slice(); return step(); } }
    const q = run.queue.shift(); if (q) return open_(q); finish(); }
  function open_(id) { const s = Y.SCENES[id]; run.id = id; run.scene = s; run.asked = false; run.lines = pick(s.lines); if (run.at) run.at(id); step(); }
  function choose(a) { run.asking = true; ask.textContent = ''; ask.hidden = false; more.hidden = $('sskip').hidden = true; ask.append(make('p', '', a.text)); for (const [k, o] of [[true, a.a], [false, a.b]]) { const b = make('button', 'choice'); b.type = 'button'; b.append(make('b', '', o[0]), make('span', '', o[1])); b.onclick = e => { e.stopPropagation(); save[a.key] = k; keep(); ask.hidden = true; more.hidden = $('sskip').hidden = false; run.asking = false; run.asked = true; run.lines = o[2].slice(); step(); }; ask.append(b); } ask.querySelector('button').focus(); }
  function finish() { clearTimeout(wait); const f = run && run.done; run = null; host.hush(); box.hidden = true; host.onScene(false); if (f) f(); }
  // skipping still stops at a decision
  function skip() { if (!run || run.asking) return; for (;;) { const s = run.scene; save.seen[run.id] = true; if (s.ask && !run.asked && !run.replay) { keep(); run.lines = []; host.hush(); clearTimeout(wait); return choose(s.ask); } const q = run.queue.shift(); if (!q) break; run.id = q; run.scene = Y.SCENES[q]; run.asked = false; if (run.at) run.at(q); } keep(); finish(); }
  function play(ids, done, o = {}) { if (!ids.length) { if (done) done(); return; } run = { queue: ids.slice(), done, replay: !!o.replay, at: o.at, cut: o.cut, lines: [] }; ask.hidden = true; more.hidden = $('sskip').hidden = false; box.hidden = false; host.onScene(true); open_(run.queue.shift()); more.focus({ preventScroll: true }); }
  box.addEventListener('click', e => { if (!e.target.closest('#sskip,#sask')) step(); }); $('sskip').onclick = e => { e.stopPropagation(); skip(); };
  addEventListener('keydown', e => { if (!run || run.asking || e.repeat) return; if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); skip(); } else if (['Space', 'Enter', 'ArrowRight'].includes(e.code) && !(e.target.id === 'sskip')) { e.preventDefault(); e.stopImmediatePropagation(); step(); } }, true);

  /* ---------- the logbook ---------- */
  const names = {}; let sure = 0;
  function log(missions, close) {
    for (const m of missions) names[m.sid] = m.name; const b = $('lbody'); b.textContent = ''; const last = Y.ORDER.find(s => !save.done[s]);
    const page = k => { const q = Y.SCENES[k], s = q.sid, d = make('details', 'entry'), t = make('summary'); t.append(make('b', '', q.name), make('small', '', (k[0] === 'b' ? 'Before ' : 'After ') + names[s])); d.append(t); const said = pick(q.lines).concat(q.ask && save.mercy !== null ? (save.mercy ? q.ask.a : q.ask.b)[2] : []); for (const l of said) { const p = make('p'); p.append(make('b', '', l[0]), ' ' + l[1]); d.append(p); }
      const w = make('button', 'opt', 'Watch again'); w.type = 'button'; w.onclick = () => { $('logbook').hidden = true; host.again([k], () => { $('logbook').hidden = false; w.focus(); }); }; d.append(w); return d; };
    Y.CHAPTERS.forEach((c, i) => { const got = c.of.some(s => save.done[s] || s === last && Object.keys(save.seen).some(k => Y.SCENES[k].sid === s)), h = make('h3', '', 'Chapter ' + (i + 1) + (got || i === Y.chapterOf(last) ? ', ' + c.name : '')); b.append(h); if (!got) { b.append(make('p', 'shelp', i === Y.chapterOf(last) ? 'Fly ' + names[last] + ' to begin.' : 'Not reached yet.')); return; }
      for (const s of c.of) for (const k of ['b' + s, 'a' + s]) if (Y.SCENES[k] && save.seen[k]) b.append(page(k)); });
    if (Y.SIDE.some(s => save.seen['b' + s])) { b.append(make('h3', '', 'The Flock')); for (const s of Y.SIDE) for (const k of ['b' + s, 'a' + s]) if (Y.SCENES[k] && save.seen[k]) b.append(page(k)); }
    const n = Y.ORDER.filter(s => save.done[s]).length; $('lsay').textContent = n === Y.ORDER.length ? 'The story is complete.' : n + ' of ' + Y.ORDER.length + ' story sorties flown.'; const r = $('lreset'); r.textContent = 'Start the story again'; r.hidden = !Object.keys(save.seen).length; sure = 0;
    r.onclick = () => { if (!sure) { sure = 1; r.textContent = 'Press again to start over'; $('lsay').textContent = 'Your best scores are kept.'; return; } save.seen = {}; save.done = {}; save.mercy = null; keep(); log(missions, close); if (host.reset) host.reset(); };
    $('ldone').onclick = () => { $('logbook').hidden = true; close(); }; $('logbook').hidden = false; $('ldone').focus(); }
  return { save, play, log, skip, step, get on() { return !!run; }, get asking() { return !!(run && run.asking); },
    // what should be heard before flying sid: anything left over from the last sortie, then its own opening
    due(sid) { const a = []; if (Y.SIDE.includes(sid)) { const k = Y.SIDE.indexOf(sid), q = Y.SIDE[k - 1]; if (q && save.done[q] && Y.SCENES['a' + q] && !save.seen['a' + q]) a.push('a' + q); if (Y.SCENES['b' + sid] && !save.seen['b' + sid]) a.push('b' + sid); return a; } const i = Y.ORDER.indexOf(sid); if (i < 0) return a; const p = Y.ORDER[i - 1]; if (p !== undefined && save.done[p] && Y.SCENES['a' + p] && !save.seen['a' + p]) a.push('a' + p); if (Y.SCENES['b' + sid] && !save.seen['b' + sid]) a.push('b' + sid); return a; },
    after: sid => Y.SCENES['a' + sid] && !save.seen['a' + sid] ? ['a' + sid] : [], finished(sid) { if (Y.ORDER.includes(sid) || sid >= 19) { save.done[sid] = true; keep(); } }, next: () => Y.ORDER.find(s => !save.done[s]), get mercy() { return !!save.mercy; }, begun: () => Object.keys(save.done).length > 0 };
};
