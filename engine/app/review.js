// The review, as it runs on a page (the rules: model/review.js; the cards and their schedule: srs.js, storage.schedule).
//
// Due and All beside the page's title start a review of this page's cards: the due ones, or all of them. A review over
// several quizzes, started on the review page or a country page, comes here as ?review=1 and asks three of this page's
// cards drawn at random, then goes on to the next quiz the run draws. A practice over several quizzes (the review
// page's Practice for a whole list) comes here as ?run=<n> and goes on the same way once its round is played. Every
// question has a clock: a bar under it that runs down to the time limit, green while a right answer still counts as known, a notch where "easy" ends and one where
// "known" ends; run out, the answer shows and must still be given. A card not known comes back at the end of the review;
// asked again (a replay), answered right it is rated by hand: Easy, Good or Hard in a column over the map (the keys 4,
// 3, 2; Enter: the one filled, Hard), Hard when its bar runs out, and nothing goes on until then. Only a card's first
// answer counts for the review's result and the day's count. Only the last answer stays coloured on the map, and the
// areas of everything learned so far stay lit, so the map gives nothing away (on the overlay all of them, each there to
// be tapped). A map picked during a review is the one for the rest of it.
// The setting "Rating" (srs.js) rates every right answer by hand instead, in the same column, the clock's grade filled
// (a replay's: Hard), and taken if none is picked:
//   Pick in 4 s     the next question asked at once, its clock running: the column stays 4 s, or until the next
//                   answer; after the last question on the page (before the next quiz's page, or the results) the
//                   review waits for it. The keys rate only where the next question's way to answer takes none
//                   (a tap on the map, Pairs), and never in a field
//   Pick and wait   the answer green on the map, the review waiting until a grade is picked (no bar)
//   Pick when slow  as Pick and wait for an answer slower than "known" (and a replay); quicker ones by the clock
//   Pick at the end every answer by the clock at once (a replay: Hard), and listed in the results with Easy, Good,
//                   Hard to grade it again there (SRS.regrade); a review over several quizzes lists them on the page
//                   it ends on
// Whatever the column, a click anywhere else on the page (not a drag of the map) takes the one filled; what it clicks
// still does its own job, but a tap on the map never answers the next question as well.
// Cards (modes/cards.js) are rated by the player on the card itself, Easy, Good, Hard or Missed, never by the clock:
// no bar, no column, whatever the setting Rating says, and a replay is rated the same way.
// Ordinary rounds count too, quietly, for cards on the stack: a wrong try is "not known", a first-try answer within the
// known time "known", a card of Cards as it is rated; a perfect round puts its questions on the stack.
// Catch-up (srs.js): cards left the setting "Rusty after" days past their due date are rusty, as after a week or two
// away, and stay so where answered then and not known, until re-learned. With "Re-learn rusty cards" on, Re-learn
// beside Due and All re-learns them, a group of their layer at a time (Nigeria's states: North West, then North East…;
// Brazil's codes: 1x, 2x…): the group's places named on the map, a tap on one saying what it is (the App's warm), then
// a round of the whole group, an ordinary round that counts for nothing, its results offering the next group (and
// Again, Retry missed). As in learning, a group is re-learned once a round of all of it is answered right, each at the
// first try: its cards put off until tomorrow (SRS.relearned), so the next review asks them after a night and says
// whether it took; until then they stay rusty (Retry missed is practice). The
// review page's Re-learn on a quiz's, a layer's or a group's line opens the page as ?relearn=<layer>#<group> (either
// may be left out) and is gone back to once the re-learning ends (?return). With "Gentle review" on, a review with
// rusty cards asks them gently: a layer at a time, the best remembered first, a miss again two questions later, with
// twice the time limit.
// Motivation (srs.js): with "Sets" on, a review stops for a break after every "Set size" questions (a review over
// several quizzes: counted through it), "Set 2 of 6 done" and how it went over the page, its clock stopped until Next
// set (or Stop here: End). With "Daily goal" on, the day's cards reaching the goal (as the daily limit counts them)
// is told once a day: in the break before the next question, or in the results; with the days in a row it was reached.
//
//   const review = makeReview(deps)   (deps.play(def): a round started as the App starts one)
//   review.hooks          what the Game asks of it (game.review): grade, asked, missed, answered, after, finished
//   review.look(look)     a map picked during the review: for the rest of it
//   review.active()       a review is being played
//   review.away()         End with nothing answered: back to where a run or a practice was started (true), or not

const RATE_TIME = 4000, LEAD = 1500, GROUP_PAUSE = 700, SOON = 2;

export function makeReview({ quiz, model, map, game, storage, screens, setup, play, root, srs: SRS, waitsFor, warm, openSetup }) {
  const { $, feedback, fmt, plural } = screens.ui, rules = model.review, page = storage.page;
  const { MISSED, UNSURE, KNOWN, INSTANT } = SRS, CLASS = [3, 1, 0, 0], RESULT = ['got', 't2', 't3', 'miss'], SAID = ['bad', 'unsure', 'ok', 'ok'];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const here = () => rules.lookOf({ map: game.def.look.map, back: map.backShown });
  const cardFor = (P, id, look) => SRS.keyOf(page, rules.cardKey(P, id, look));
  const how = () => ({ chosen: setup.look, asked: setup.asked ? setup.asked() : [] });
  const stack = () => rules.stack(SRS, storage, how());
  const title = () => (document.querySelector('#qbar h1') || {}).textContent || document.title;
  // S: the review being played; P: an ordinary round's question; pend: a Retry round's replays, rated once the round
  // goes on; hand: the column an answer is to open (made as its members are answered); C: the column open (see below)
  let S = null, P = null, raf = 0, pend = [], hand = null, C = null;

  /* ---------- Due and All ---------- */
  const wrap = document.createElement('div'); wrap.className = 'rv-go'; wrap.id = 'reviewWrap';
  wrap.innerHTML = '<button class="ghost small" id="reviewDue" type="button"></button><button class="ghost small" id="reviewAll" type="button"></button><button class="ghost small" id="reviewRelearn" type="button" hidden></button>';
  { const h1 = document.querySelector('#qbar h1'), row = document.createElement('div'); row.className = 'brand-row'; h1.replaceWith(row); row.append(h1, wrap); } // (beside the title in the header)
  const due = wrap.querySelector('#reviewDue'), all = wrap.querySelector('#reviewAll'), again = wrap.querySelector('#reviewRelearn');
  function syncButtons() {
    const now = Date.now(), deck = stack().deck, s = SRS.stats(deck, now), limit = !SRS.dayLeft(now);
    wrap.hidden = !s.total;
    due.disabled = !s.due || limit;
    due.textContent = `Due ${s.due}`; all.textContent = `All ${s.total}`;
    due.title = !s.total ? '' : !s.due ? `Next ${SRS.until(s.next, now)}` : limit ? 'Daily limit' : '';
    const n = SRS.opts().catchUp ? SRS.all(deck).filter(c => SRS.rusty(deck.c[c], now)).length : 0;
    again.hidden = !n; again.textContent = `Re-learn ${n}`; again.title = `${plural(n, ['card', 'cards'])} a week or more overdue, or missed or unsure since: re-learned a group at a time (counts as no review)`;
  }
  due.onclick = () => open('due');
  all.onclick = () => open('all');
  again.onclick = () => relearn();
  const syncIfShown = () => { if (!document.hidden && !$('setup').hidden) syncButtons(); };
  document.addEventListener('visibilitychange', syncIfShown);
  setInterval(syncIfShown, 15000);

  /* ---------- the clock ---------- */
  const bar = document.createElement('div'), fill = document.createElement('i');
  bar.className = 'rv-timer'; bar.hidden = true; bar.append(fill);
  $('ask').after(bar);
  const ticks = document.createElement('div'); ticks.className = 'ticks'; ticks.id = 'rvTicks';
  $('ticks').after(ticks);

  /* ---------- a review: cards in shuffled order, whatever their kind ---------- */
  function open(which, drawn) {
    const { deck, items } = stack(), run = which === 'run' ? SRS.run() : null;
    let keys = run ? drawn.keys.filter(c => items[c]) : shuffle(SRS.pick([{ id: page, ...deck }], which === 'all', Date.now()).map(c => c.key));
    if (!keys.length) return false;
    const now = Date.now(), rusty = new Set(SRS.opts().gentle ? keys.filter(c => SRS.rusty(deck.c[c], now)) : []);
    if (rusty.size) keys = gently(keys, deck, now);
    S = {
      rusty, // (Gentle review: its rusty cards, asked gently)
      chain: !!run, next: run && drawn.next, leaving: false,
      res: [], total: keys.length, n: [0, 0, 0], counted: new Set(), list: [],
      t0: performance.now() - (run && isFinite(run.t) ? Date.now() - run.t : 0), // (a review over several quizzes: since it began)
      asked: 0, prev: null, look: (run && run.look) || {},
      rounds: rules.plan(SRS, keys, items, deck, how()),
      lit: P0 => SRS.all(deck).filter(c => items[c] && items[c][0] === P0.key).flatMap(c => P0.kind.areas[items[c][1]]),
    };
    $('app').classList.remove('moving');
    nextRound();
    return true;
  }
  // A catch-up review's order: a layer at a time, the layer with the best remembered card first, and in each the best
  // remembered first, so the first answers come easily
  function gently(keys, deck, now) {
    const sure = c => SRS.recall(deck.c[c], now), layer = c => rules.parse(c).family, at = new Map();
    const best = keys.slice().sort((a, b) => sure(b) - sure(a));
    for (const c of best) if (!at.has(layer(c))) at.set(layer(c), at.size);
    return best.sort((a, b) => at.get(layer(a)) - at.get(layer(b)));
  }
  // (the map picked during the review, as far as this page has it)
  const lookFor = way => {
    const l = S.look, out = {};
    if (l.map && way.map !== 'free' && quiz.maps.includes(l.map)) out.map = l.map;
    if (l.back && quiz.backs.includes(l.back)) out.back = l.back;
    return out;
  };
  const light = P0 => { if (P0.kind.dim !== false) map.dim(map.overlaid() ? map.ids : S.lit(P0)); };
  function nextRound() {
    const wait = waitsFor(model.kinds.playOf(S.rounds[0].play));
    if (wait.length) { Promise.all(wait).then(nextRound, () => {}); return; }
    const { play: key, ids, way } = S.rounds.shift(), P0 = model.kinds.playOf(key), fb = $('fb');
    S.way = way;
    // a new round clears the panel and the map; the last answer and what was said of it stay
    const said = S.asked ? [fb.className, [...fb.childNodes]] : null;
    play({ play: P0, items: ids, retry: true, review: true, ordered: S.rusty.size > 0, look: { map: way.map, back: way.back, ...lookFor(way) }, t0: S.t0 });
    light(P0);
    const label = $('sScore').nextElementSibling; if (label) label.textContent = 'Known';
    if (said) { fb.className = said[0]; fb.replaceChildren(...said[1]); }
    if (S.prev && P0.mode !== 'cards') map.mark(S.prev.areas, S.prev.cls); // (a card's map shows its own place alone)
    showStats();
  }
  // the review's answers so far: kept in the run over several quizzes, so they carry on from page to page
  function progress() {
    if (!S.chain) return { res: S.res, total: S.total, known: S.n[KNOWN] };
    const run = SRS.run();
    return { res: run.res, total: Math.max(run.total, run.res.length, 1), known: SRS.tally(run.res)[KNOWN] };
  }
  let shown = '';
  function showStats() {
    if (!S || !game.def || !game.def.review) return;
    const { res, total, known } = progress();
    let streak = 0; while (streak < res.length && res[res.length - 1 - streak] >= KNOWN) streak++;
    $('sQ').textContent = `${Math.min(res.length + 1, total)}/${total}`;
    $('sScore').textContent = known; $('sStreak').textContent = streak;
    // (an answer waiting for its pick shows green, as on the map)
    const green = C && C.green ? C.items[0].tick : -1, cls = i => RESULT[CLASS[i === green ? KNOWN : res[i]]];
    const state = res.length + '/' + total + ':' + res.map((g, i) => cls(i)).join();
    if (state === shown && ticks.children.length === total) return;
    shown = state;
    ticks.replaceChildren(...Array.from({ length: total }, (_, i) => { const t = document.createElement('i'); t.className = i < res.length ? cls(i) : i === res.length ? 'now' : ''; return t; }));
  }

  /* ---------- several quizzes ---------- */
  let index = null;
  // (this page as a stop of a practice over several quizzes: its place in it, from 1; see srs.js startPractice)
  const practiceAt = Math.max(0, parseInt(new URLSearchParams(location.search).get('run'), 10) || 0);
  // (the page a practice of this quiz goes back to, ?return: the review page's tab it was started on; only this site's pages)
  // (?relearn: the review page's Re-learn, see above; then back to ?return)
  const relearnSpec = new URLSearchParams(location.search).get('relearn');
  const practiceBack = (() => { const b = new URLSearchParams(location.search).get('return'); if (!b) return null; try { const u = new URL(b, root); return u.origin === new URL(root).origin ? u.href : null; } catch (e) { return null; } })();
  const relearnBack = relearnSpec != null ? practiceBack : null;
  async function travel() {
    stack();
    index ||= fetch(root + 'data/site/quizzes.json').then(r => r.json()).then(j => j.quizzes.filter(q => !q.hidden)).catch(() => [{ id: page, url: location.pathname }]);
    const drawn = SRS.stretch(await index, page);
    if (!open('run', drawn)) location.href = SRS.stopUrl(root, drawn.next);
  }
  // this page's cards asked: on to the next quiz after a moment (the page keeps looking as it does while playing)
  function leave() {
    S.leaving = true;
    $('app').classList.add('moving');
    setTimeout(async () => {
      const stop = S.next || SRS.nextStop(await index);
      if (stop && stop.id === page) travel(); else location.href = SRS.stopUrl(root, stop);
    }, GROUP_PAUSE);
  }

  /* ---------- a question ---------- */
  function unmark() {
    const { K, id, areas } = S.prev;
    map.mark(areas, RESULT, false);
    if (K === game.def.play.kind) map.label(K, id, false);
    S.prev = null;
  }
  function asked(q) {
    // (a rating the review waits for, left open by a round begun anew, or a Retry round's replays: the one filled)
    if ((C && C.wait) || pend.length) rate(null, 'quiet');
    hand = null;
    if (!q) return;
    const P0 = game.def.play, o = SRS.opts(), cards = P0.mode === 'cards';
    if (game.def.relearn) { P = null; bar.hidden = true; return; } // (re-learning: no clock, and nothing counts)
    if (cards) { // (rated by hand: no clock)
      if (!game.def.review) { P = null; return; }
      if (S.prev) unmark();
      Object.assign(S, { t: performance.now(), late: false, again: false, rate: o.rate });
      if (!S.asked) map.home();
      showStats(); bar.hidden = true; cancelAnimationFrame(raf);
      return;
    }
    const t = rules.times(P0, q.id, { all: game.round.needAll(), group: q.group }, o);
    // a card asked again after a miss was just shown: never "easy" by the clock
    const key = cardFor(P0, q.id, game.def.review ? S.way.look : here());
    const replay = game.def.review ? (S.chain ? (SRS.run().again[page] || []).includes(key) : S.counted.has(key)) : game.def.retry;
    const easy = replay ? -1 : t.easy;
    if (!game.def.review) { P = { t: performance.now() + (q.pos ? 0 : LEAD), easy, fast: t.known, missed: false }; return; }
    if (S.prev && P0.kind.areas[q.id].some(a => S.prev.areas.includes(a))) unmark(); // (the last answer must not give this one away)
    const limit = S.rusty.has(key) && !replay ? t.limit * 2 : t.limit; // (a rusty card: twice the time)
    Object.assign(S, { t: performance.now() + (S.asked ? 0 : LEAD), easy, fast: t.known, limit, late: false, again: replay, rate: o.rate });
    if (!S.asked) map.home();
    showStats();
    bar.hidden = false;
    bar.style.setProperty('--easy', `${100 - S.easy / S.limit * 100}%`); bar.style.setProperty('--known', `${100 - S.fast / S.limit * 100}%`);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function tick() {
    if (!game.def || !game.def.review || $('play').hidden) { bar.hidden = true; return; }
    const q = game.round.asked();
    if (q && !q.revealed && !(C && C.go) && !S.hold) { // (nor during a break) // (no clock while the review waits for a rating)
      const t = performance.now() - S.t;
      fill.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - t / S.limit))})`;
      bar.classList.toggle('slow', t > S.fast);
      if (t >= S.limit) { S.late = true; game.timeUp(); }
    }
    raf = requestAnimationFrame(tick);
  }
  // (rated: Cards' rating, taken as it is)
  function grade(missed, rated) {
    if (C && !C.wait) rate(null, 'next'); // (Pick in 4 s: an answer closes the rating still open)
    const t = Math.max(0, performance.now() - S.t);
    S.g = rated ?? rules.grade({ ms: t, wrong: missed, late: S.late, easy: S.easy, known: S.fast });
    S.secs = t / 1000;
    S.how = rated == null ? byHand(S.g, S.again) : null;
    return CLASS[S.how && S.how.green ? KNOWN : S.g]; // (a pick waited for: green on the map meanwhile)
  }
  // How the setting "Rating" has a right answer rated: null, by the clock; else { wait: the review waits for it,
  // timed: 4 s, then the one filled, green: green on the map while it waits }
  function byHand(g, replay) {
    if (g === MISSED) return null;
    switch (S.rate) {
      case 'quick': return { wait: false, timed: true };
      case 'wait': return { wait: true, timed: false, green: true };
      case 'slow': return g === UNSURE || replay ? { wait: true, timed: false, green: true } : null;
      case 'end': return null;
      default: return replay ? { wait: true, timed: true } : null; // (Clock only: a replay's rating, as before)
    }
  }
  // an ordinary round: the first wrong try on a question counts as not known (once), for its card on the map played
  function missed(id) {
    if (!P || P.missed) return;
    P.missed = true;
    SRS.answer(page, cardFor(game.def.play, id, here()), MISSED, Date.now());
  }
  // (rated: Cards' rating, whatever the round: the card's schedule takes it as it is)
  function answered(id, result, n, rated) {
    const P0 = game.def.play, K = P0.kind, right = result === 0, cards = rated != null;
    if (game.def.relearn) return null;
    if (!game.def.review) {
      if (n && !right && P) P.missed = false; // (each missed code of a group counts as missed)
      const key = cardFor(P0, id, here()), c = SRS.deck(page).c[key];
      if (cards) SRS.answer(page, key, rated, Date.now(), true);
      else if (!right) missed(id);
      else if (game.def.retry) { if (c && !c.x && P && !P.missed) pend.push(key); } // (the Retry round: a replay, rated by hand)
      else if (P && !P.missed && performance.now() - P.t <= P.fast) SRS.answer(page, key, performance.now() - P.t <= P.easy ? INSTANT : KNOWN, Date.now());
      return null;
    }
    const g = S.g, now = Date.now(), key = cardFor(P0, id, S.way.look); // (the card asked, whatever map is picked meanwhile)
    // a card's first answer in a review is graded by the clock and counts; asked again (a replay): right, rated by hand;
    // wrong, not known again. With the setting "Rating", right answers by hand too (byHand), or by the clock and
    // listed for the results (Pick at the end).
    const first = S.chain ? SRS.ran(page, key, g) : !S.counted.has(key), replay = !first && g !== MISSED;
    const ri = S.chain && first ? SRS.run().res.length - 1 : null, si = S.res.length; // (its places in the results)
    const how = cards ? null : byHand(g, replay), listed = !cards && S.rate === 'end', told = screens.question.told(P0, id);
    const rec = cards ? g : replay ? UNSURE : SRS.clocked(page, key, g, now); // (the one filled: the clock's, a replay's Hard)
    const before = listed && g !== MISSED ? SRS.deck(page).c[key] : null;
    let card = null;
    if (how) (hand ||= { items: [], rec, ...how }).items.push({ key, at: now, first, si, ri, tick: S.chain ? ri : si });
    else card = SRS.answer(page, key, listed ? rec : g, now, replay || cards);
    if (listed) {
      const e = { q: page, k: key, n: told, s: Math.round(S.secs * 10) / 10, g: g === MISSED ? MISSED : rec, r: replay ? 1 : 0, b: before, at: now, i: ri, si, f: first };
      if (S.chain) SRS.keepRated(e); else S.list.push(e);
    }
    S.counted.add(key); S.res.push(g); S.asked++;
    if (first) { S.n[Math.min(g, KNOWN)]++; SRS.reviewed(now); }
    if (listed && g !== MISSED && rec !== g) settle({ key, first, si, ri }, rec); // (a replay listed as Hard)
    if (S.prev) unmark();
    S.prev = { K, id, key, areas: K.areas[id], cls: RESULT[CLASS[how && how.green ? KNOWN : g]] };
    queueMicrotask(() => { // (after the Game has said its own)
      screens.question.said(how && how.green ? 'ok' : SAID[g], g === MISSED ? told : cards ? `✓ ${told}` : `✓ ${told} · ${S.secs.toFixed(1)} s`, card ? [`Next ${SRS.until(card.d, now)}`] : []);
    });
    if (g === MISSED && S.rusty.has(key) && !['pairs', 'cards'].includes(P0.mode)) {
      game.round.again(id, SOON); // (a catch-up review: two questions later, in this round)
      if (!S.chain) S.total++;
    } else if (g === MISSED && !S.chain) {
      if (S.rounds.length) rules.enqueue(S.rounds, P0.key, id, S.way); else { game.round.again(id); $('ticks').append(document.createElement('i')); }
      S.total++;
    }
    queueMicrotask(() => {
      if (!game.def || !game.def.review) return;
      showStats();
      // (map play waits a moment before its results; with more to ask, here or on another page, on at once)
      if ((C && C.go) || game.round.asked() || $('play').hidden) return;
      if (S.rounds.length) nextRound(); else if (S.chain) leave();
    });
    return { replay: !first };
  }

  /* ---------- rating by hand: the column ---------- */
  // Easy, Good, Hard over the map, the one taken if none is picked filled (rec: the clock's grade, or Hard for a
  // replay), with the bar of its 4 s where it has them. C: { items: [{ key, at: when answered (ms), first, si, ri,
  // tick: its places in the results and the ticks }] (a Retry round's: { key } only), rec, wait, timed, green, go: how
  // the round goes on, where it waits for the rating }.
  const rateBox = document.createElement('div'), col = document.createElement('div'), rateBar = document.createElement('span'), rateFill = document.createElement('i');
  rateBox.className = 'rv-rate'; rateBox.setAttribute('role', 'group'); rateBox.setAttribute('aria-label', 'Rating');
  col.append(...[['Easy', INSTANT, '4'], ['Good', KNOWN, '3'], ['Hard', UNSURE, '2']].map(([label, g, key]) => {
    const b = document.createElement('button'), k = document.createElement('kbd');
    b.type = 'button'; b.dataset.g = g; b.onclick = () => rate(g, 'pick'); k.textContent = key; b.append(label, k);
    return b;
  }));
  rateBar.append(rateFill); rateBox.append(rateBar, col);
  function column(c) {
    C = c;
    for (const b of col.children) { const on = +b.dataset.g === c.rec; b.classList.toggle('def', on); b.title = on ? 'Enter' : ''; }
    rateBar.hidden = !c.timed;
    (document.querySelector('.app.nomap') ? document.body : $('stage')).append(rateBox);
    if (c.timed) {
      c.end = performance.now() + RATE_TIME;
      c.timer = setTimeout(() => { if (C === c) rate(null, 'time'); }, RATE_TIME);
      const run = () => { if (C !== c) return; rateFill.style.transform = `scaleY(${Math.max(0, (c.end - performance.now()) / RATE_TIME)})`; c.raf = requestAnimationFrame(run); };
      run();
    }
    if (S && game.def && game.def.review) showStats();
  }
  // An answer's column, once all its members are answered, or a Retry round's replays: the round goes on at once, or
  // once it is rated (the review waits for it; Pick in 4 s after the last question on the page).
  function after(go) {
    const c = hand || (pend.length ? { items: pend.map(key => ({ key })), rec: UNSURE, wait: true, timed: true } : null);
    hand = null; pend = [];
    if (!c) { go(); return; }
    column(c);
    if (c.wait || (game.def.review && !game.round.asked() && !S.rounds.length)) c.go = go; else go();
  }
  // The column closed: g picked, or (null) the one filled. how: 'pick' (a button or key, or a click elsewhere), 'time'
  // (its 4 s), 'next' (the next question answered), 'quiet' (the round ended or begun anew, the page left: the round
  // doesn't go on from here).
  function rate(g, how) {
    const c = C || (pend.length ? { items: pend.map(key => ({ key })), rec: UNSURE } : null);
    if (!c) return;
    C = null; pend = [];
    clearTimeout(c.timer); cancelAnimationFrame(c.raf);
    rateBox.remove();
    const final = g ?? c.rec, now = Date.now(), said = how === 'pick' || how === 'time';
    for (const it of c.items) {
      const card = SRS.answer(page, it.key, final, it.at ?? now, g != null || !it.first, it.at != null);
      if (it.si == null) { if (card && said && game.def && game.def.review) screens.question.said(null, null, [`Next ${SRS.until(card.d, now)}`]); continue; }
      settle(it, final);
      if (said && S && game.def && game.def.review) screens.question.said(SAID[final], null, card ? [`Next ${SRS.until(card.d, now)}`] : []);
    }
    if (S && game.def && game.def.review) showStats();
    if (said && c.go) c.go();
  }
  // A grade given by hand, in the review's records: its result, the ticks, and its colour on the map if it is the last
  // answer there.
  function settle(it, g) {
    const was = S.res[it.si];
    if (it.first && was !== g) { S.n[Math.min(was, KNOWN)]--; S.n[Math.min(g, KNOWN)]++; }
    S.res[it.si] = g;
    if (S.chain && it.ri != null) SRS.rerun(it.ri, g);
    if (S.prev && S.prev.key === it.key) { map.mark(S.prev.areas, RESULT, false); S.prev.cls = RESULT[CLASS[g]]; map.mark(S.prev.areas, S.prev.cls); }
  }
  // The keys 4, 3, 2 and Enter, while the column is open. With the next question asked (Pick in 4 s), only where its
  // way to answer takes no keys, and never in a field.
  const KEYLESS = new Set(['map', 'free', 'pairs']);
  addEventListener('keydown', e => {
    if (!C || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!C.wait && !C.go && (!game.def || !KEYLESS.has(game.def.play.mode) || (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')))) return;
    const g = e.key === 'Enter' ? (rateBox.contains(e.target) ? null : C.rec) : { 2: UNSURE, 3: KNOWN, 4: INSTANT }[e.key];
    if (g == null) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) rate(g, 'pick');
  }, true);
  // A click anywhere but the column takes the one filled: one that began while that column was open (Pick in 4 s: the
  // tap that answers the next question opens that answer's column) and moved no more than a tap does (a drag of the
  // map is no click). What it clicked still does its own job; the rating is taken just after, so a tap on the map,
  // ignored while the review waits, never answers the next question as well.
  const TAP = 8; // px
  let down = null;
  addEventListener('pointerdown', e => { down = C && !rateBox.contains(e.target) ? { c: C, x: e.clientX, y: e.clientY } : null; }, true);
  addEventListener('click', e => {
    const d = down; down = null;
    if (!d || C !== d.c || rateBox.contains(e.target) || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP) return;
    setTimeout(() => { if (C === d.c) rate(null, 'pick'); });
  }, true);
  addEventListener('pagehide', () => rate(null, 'quiet'));

  /* ---------- Pick at the end: the review's answers in its results, each to be graded again ---------- */
  const listBox = document.createElement('div'); listBox.hidden = true;
  $('rLine').parentElement.after(listBox);
  function results() {
    const [no, unsure, known] = S.chain ? SRS.tally(SRS.run().res) : S.n;
    $('rScore').textContent = `${known} of ${no + unsure + known}`;
    $('rLine').textContent = `${unsure} unsure · ${no} not known · ${fmt((S.tEnd ??= performance.now()) - S.t0)}`;
  }
  // (the daily goal reached and not yet told: told in the results)
  function goalLine() {
    const o = SRS.opts(), now = Date.now();
    if (!o.goalOn || SRS.today(now) < o.goal || SRS.goalTold(now, true)) return;
    $('rLine').textContent += ' · daily goal reached';
    streakOf(now).then(n => { if (n > 1) $('rLine').textContent += ` · ${n} days in a row`; });
  }
  const streakOf = now => ANSWERS_LOG().then(a => SRS.streak(SRS.reviewDays(a), now, SRS.opts().goal), () => 0);
  const ANSWERS_LOG = () => (typeof ANSWERS === 'object' ? ANSWERS.all().then(r => r.answers) : Promise.resolve([]));

  /* ---------- sets and the daily goal: a break ---------- */
  // Before a question (see asked): the questions answered a whole number of sets (not yet stopped there), or the goal
  // reached and not yet told. The break lies over the page; its clock starts anew once it is left.
  const pause = document.createElement('dialog');
  pause.className = 'rv-break';
  document.body.append(pause);
  function breakDue() {
    if (!S || !game.def || !game.def.review || game.def.relearn) return null;
    const o = SRS.opts(), { res, total } = progress(), now = Date.now();
    const set = o.setsOn && res.length > 0 && res.length % o.setSize === 0 && res.length < total && S.brokeAt !== res.length;
    const goal = o.goalOn && SRS.today(now) >= o.goal && !SRS.goalTold(now);
    return set || goal ? { set, goal } : null;
  }
  function hold({ set, goal }) {
    const o = SRS.opts(), { res, total } = progress(), now = Date.now(), N = o.setSize;
    S.hold = true;
    if (set) S.brokeAt = res.length;
    if (goal) SRS.goalTold(now, true);
    const k = Math.round(res.length / N), sets = Math.ceil(total / N), part = res.slice(-N), known = part.filter(g => g >= KNOWN).length;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    // (a ring: the sets done of all, or the goal: whole)
    const share = set ? k / sets : 1, R = 34, L = 2 * Math.PI * R;
    const ring = el('div', 'rv-ring');
    ring.innerHTML = `<svg viewBox="0 0 84 84" aria-hidden="true"><circle class="track" cx="42" cy="42" r="${R}"/><circle class="done" cx="42" cy="42" r="${R}" stroke-dasharray="${L * share} ${L}" transform="rotate(-90 42 42)"/></svg>`;
    ring.append(el('b', '', set ? `${k}/${sets}` : '✓'));
    const lines = [];
    if (set) lines.push(`${known} of ${part.length} known · ${total - res.length} ${total - res.length === 1 ? 'question' : 'questions'} left`);
    const today = SRS.today(now);
    if (o.goalOn) lines.push(goal ? `${today} cards today` : today >= o.goal ? `Daily goal reached ✓ · ${today} cards today` : `Daily goal ${today} / ${o.goal}`);
    const sub = el('p', 'rv-sub', lines.join('\n')), streak = el('p', 'rv-streak');
    const go = el('button', 'primary', set ? 'Next set' : 'Keep going'), stop = el('button', 'ghost', goal ? 'Stop for today' : 'Stop here');
    go.type = stop.type = 'button';
    const acts = el('div', 'rv-acts'); acts.append(go, stop);
    pause.replaceChildren(ring, el('h2', '', goal ? 'Daily goal reached' : `Set ${k} of ${sets} done`), sub, streak, acts);
    const leave = then => () => { if (!S || !S.hold) return; S.hold = false; pause.close(); S.t = performance.now(); then(); };
    go.onclick = leave(() => { const f = $('play').querySelector('input:not([type=hidden])'); if (f && f.offsetParent) f.focus(); }); // (a way typed into: its field again)
    stop.onclick = leave(() => $('endBtn').click());
    pause.oncancel = e => { e.preventDefault(); go.click(); }; // (Escape: on)
    pause.showModal(); go.focus();
    if (o.goalOn) streakOf(now).then(n => { if (n > 0) streak.textContent = `🔥 ${n} ${n === 1 ? 'day' : 'days'} in a row`; });
  }

  function listed() {
    const list = S.chain ? SRS.run().rated || [] : S.list;
    listBox.replaceChildren();
    listBox.hidden = !list.length;
    if (!list.length) return;
    const quizzes = [...new Set(list.map(e => e.q))], titles = quizzes.length > 1 ? Object.fromEntries(quizzes.map(q => [q, SRS.deck(q).t || q])) : null;
    listBox.append(SRS.gradeList(list, (j, g) => {
      if (S.chain) { if (!SRS.regradeRun(j, g)) return false; }
      else {
        const e = S.list[j];
        if (!SRS.regrade(e, g)) return false;
        if (e.f) { S.n[Math.min(S.res[e.si], KNOWN)]--; S.n[Math.min(g, KNOWN)]++; }
        S.res[e.si] = g;
      }
      results();
      return true;
    }, titles));
  }

  /* ---------- Re-learn: the rusty cards, a group of their layer at a time ---------- */
  // R: the re-learning, { units: [{ play, ids, keys, way, title, group }] in the order of the review's rounds and the
  // layer's groups, i: the one on now, done: those played through }. A unit is a group of a layer as its round list has them,
  // all of its places, on the map its rusty cards are asked on; a layer without groups, its rusty cards alone.
  let R = null;
  const next = document.createElement('button');
  next.className = 'primary'; next.type = 'button'; next.hidden = true;
  $('menuBtn').before(next);
  // (spec: '<layer>#<group>', the review page's line: those alone)
  function relearn(spec = '') {
    const { deck, items } = stack(), now = Date.now(), [layer, group] = spec.split('#');
    const keys = SRS.all(deck).filter(c => items[c] && SRS.rusty(deck.c[c], now) && (!layer || rules.parse(c).family === layer)), units = [], layers = new Map();
    for (const { play: key, ids, way } of rules.plan(SRS, keys, items, deck, how())) { // (a layer on a map: one list)
      const k = key + '\n' + way.look;
      (layers.get(k) || layers.set(k, { key, way, ids: [] }).get(k)).ids.push(...ids);
    }
    for (const { key, way, ids } of layers.values()) {
      const P0 = model.kinds.playOf(key), K = P0.kind, groups = K.groups && K.groups.length > 1 ? K.groups : null;
      const parts = groups ? groups.filter(g => (!group || g.title === group) && ids.some(id => g.ids.includes(id))).map(g => [`${P0.label} · ${g.title}`, g.ids, g.title]) : [[P0.label, ids, null]];
      for (const [title, of, g] of parts) units.push({ play: key, ids: of, keys: of.map(id => cardFor(P0, id, way.look)), way, title, group: g });
    }
    if (!units.length) { if (spec) screens.ui.toast('Nothing to re-learn here now'); return; }
    R = { units, i: 0, done: 0 };
    step();
  }
  // the group on now: its places named on the map (the App's warm), then its round
  function step() {
    const u = R.units[R.i], P0 = model.kinds.playOf(u.play), look = { map: u.way.map, back: u.way.back };
    const go = () => warm({ play: P0, ids: u.ids, look, step: `Re-learn · ${R.i + 1} of ${R.units.length}`, title: u.title,
      sub: `${plural(u.ids.length, ['place', 'places'])}, named on the map: tap one to see what it is, then practise them. This counts as no review.` },
    () => play({ play: P0, items: u.ids, group: u.ids, relearn: true, look }), stop);
    const wait = waitsFor(P0);
    if (wait.length) Promise.all(wait).then(go, () => {}); else go();
  }
  // its round over (or its Retry missed): the whole group right at the first try, its cards come up tomorrow; anything
  // less, they all stay rusty (Again for another go). The results offer the next group (or the end).
  function relearnt(result) {
    const u = R.units[R.i], ok = new Set(result.queue.filter((id, i) => result.res[i] === 0)), all = u.ids.every(id => ok.has(id));
    if (all && !u.played) { SRS.relearned(page, u.keys, Date.now()); u.played = true; R.done++; syncButtons(); }
    const last = R.i + 1 >= R.units.length;
    next.hidden = false;
    next.textContent = last ? 'Done' : `Next: ${R.units[R.i + 1].title}`;
    next.onclick = () => { next.hidden = true; if (last) stop(); else { R.i++; step(); } };
    $('rLine').textContent += ` · re-learn ${R.i + 1} of ${R.units.length}` + (u.played ? '' : ': all right at once to re-learn it');
  }
  function stop() {
    const n = R ? R.done : 0;
    R = null; next.hidden = true;
    if (relearnBack) { location.href = relearnBack; return; } // (opened from the review page: back there)
    openSetup(); syncButtons();
    if (n) screens.ui.toast(`Re-learned ${plural(n, ['group', 'groups'])}: they come up for review tomorrow`);
  }

  function finished(result) {
    next.hidden = true;
    if (result.def.relearn) { if (R) relearnt(result); return; }
    // (a rating left open: its filled one; Pick in 4 s carries it on into the page's next round)
    if (!(C && !C.wait && !C.go && result.def.review && !result.ended && S && S.rounds.length)) rate(null, 'quiet');
    listBox.hidden = true;
    const P0 = result.def.play;
    // a perfect round puts its questions on the stack, as cards of the map it was played on
    if (!quiz.single && result.complete && !result.def.retry && result.score === result.n) {
      const n = SRS.add(page, title(), result.items.map(id => rules.cardKey(P0, id, here())), Date.now(), { m: result.def.look.map, ...(map.backShown !== 'quiz' ? { b: map.backShown } : {}) });
      if (n) $('rLine').textContent += ` · +${n} review`;
    }
    syncButtons();
    // a stop of a practice over several quizzes (?run): its round played, on to the next stop after a moment, as a
    // review goes from quiz to quiz; ended early, the practice is over: back to the page it was started on
    if (practiceAt && !result.def.review) {
      $('app').classList.add('moving');
      setTimeout(() => { location.href = SRS.practiceStop(root, result.ended ? Infinity : practiceAt); }, GROUP_PAUSE);
      return;
    }
    // a practice of one quiz from the review page (?practice…&return=): back there once played, or ended early
    if (practiceBack && setup.practice && !result.def.review) {
      $('app').classList.add('moving');
      setTimeout(() => { location.href = practiceBack; }, GROUP_PAUSE);
      return;
    }
    if (!result.def.review || !S || S.leaving) return;
    // a review over several quizzes ended early: over, back to the page it was started on, its result there
    if (result.ended && S.chain) { S.leaving = true; $('app').classList.add('moving'); const r = SRS.run(); r.left = {}; r.again = {}; SRS.setRun(r); setTimeout(() => { location.href = SRS.stopUrl(root, null); }, GROUP_PAUSE); return; }
    if (!result.ended && S.rounds.length) { nextRound(); return; }
    cancelAnimationFrame(raf); bar.hidden = true;
    if (!result.ended && S.chain) { leave(); return; }
    results();
    goalLine();
    listed();
    [...$('done').querySelectorAll('.legend li')].forEach((li, i) => { li.lastChild.textContent = ['Known', 'Unsure', '', 'Not known'][i]; });
  }

  // End before anything is answered: a review over several quizzes, or a practice started on the review page, goes
  // back to the page it was started on as well (true: it goes)
  function away() {
    if (practiceAt) { location.href = SRS.practiceStop(root, Infinity); return true; }
    if (practiceBack && setup.practice) { location.href = practiceBack; return true; }
    if (S && S.chain && game.def && game.def.review) { S.leaving = true; const r = SRS.run(); r.left = {}; r.again = {}; SRS.setRun(r); location.href = SRS.stopUrl(root, null); return true; }
    return false;
  }

  syncButtons();
  // ?cards: opened out of sight by the review page, to give old cards their map (stack): done
  if (window.parent !== window && new URLSearchParams(location.search).has('cards')) parent.postMessage('geoquizzes:cards', '*');
  if (new URLSearchParams(location.search).has('review')) queueMicrotask(travel);
  if (relearnSpec != null) queueMicrotask(() => relearn(relearnSpec)); // (the review page's Re-learn)

  return {
    hooks: { grade, asked: q => { asked(q); const b = q && breakDue(); if (b) hold(b); }, missed, answered, after, finished },
    away,
    active: () => !!(game.def && game.def.review),
    rating: () => !!C,
    look(l) { if (!S) return; S.look = { ...S.look, ...l }; light(game.def.play); if (S.chain) { const r = SRS.run(); r.look = S.look; SRS.setRun(r); } },
  };
}
