// Spaced repetition for the map quizzes ("Review"). Every question of a quiz is a card. A round played perfectly puts
// its questions on the stack; from then on they come back for review: a new card after 1 minute, then after 10
// minutes, and from there after ever longer intervals, without the random spread Anki gives them, so questions
// learned together stay due together.
// Those intervals come from FSRS, the scheduler Anki now recommends, as it is, with nothing added: it keeps a model
// of how well each card is remembered, and schedules it for when the chance of recalling it has fallen to the
// target retention (90%). A card that is missed comes back after a few days, not at the start. Anki's older
// scheduler, SM-2, is the other choice in the settings: fixed factors (good × the card's ease, hard × 1.2).
// Both take a card through the steps the way Anki does: again goes back to the first step, hard repeats the step,
// good moves on, easy ends them. Every answer counts, whenever it is given: there is no waiting for a step to be
// due. A card missed and asked again (a replay: at the end of the same review, or in an ordinary round's Retry) was
// just shown: answered right, it is rated by hand, hard (the default, also when none is picked in time), good or easy;
// wrong, it is not known again (engine/app/review.js). Only a card's first answer in a review counts for the review's result and the day's
// count.
// A review asks the cards that are due, or all of them ("refresh everything").
// Answers are rated by the clock instead of by buttons (see engine/app/review.js), with Anki's four ratings:
//   again  (not known)  a wrong click, or no answer before the time limit
//   hard   (unsure)     right on the first click, but slower than the "known" time
//   good   (known)      right on the first click within the "known" time
//   easy   (instantly)  right on the first click within the "easy" time, and only the card's first answer of the day
// A replay answered right by buttons instead: Hard, Good, Easy.
// The setting "Rating" (rate) lets the player rate a review's right answers by hand, the clock's grade the one filled
// (a replay's: Hard), with the buttons Easy, Good, Hard (see engine/app/review.js for how each plays):
//   clock  Clock only: by the clock, a replay by hand (the default)
//   quick  Pick in 4 s: every right answer, the next question asked at once; the clock's grade if none is picked
//          within 4 s or before the next answer
//   wait   Pick and wait: every right answer, the review waiting for the pick
//   slow   Pick when slow: as wait, for an answer slower than "known" and a replay; quicker ones by the clock
//   end    Pick at the end: by the clock at once (a replay: Hard), every grade changeable in the review's results
//          (regrade: the card back as it was before the answer, and answered again)
// Ordinary rounds count too, for cards on the stack: a wrong click is not known, a quick first-try answer known.
// One review asks at most 50 cards, and at 200 cards reviewed in a day the due ones wait for the next day; both
// limits are settings. Putting new cards on the stack has no limit: players arrive knowing a lot already.
// Catch-up: a card left a week or more past its due date (the setting "Rusty after", in days) is rusty, as after a
// week or two without reviews; and it stays rusty, once answered, where that answer was missed or unsure, until it is
// re-learned or known on a later day (r). A card's first answer after it was re-learned counts as one given rusty, so
// a re-learning that didn't take is offered again. (Not FSRS's chance of recalling it: with its default parameters that falls
// too slowly to say so, a card of 10 days still at 83% two weeks late.) Two settings use it. Re-learn rusty cards (on unless
// turned off): a quiz page offers them to re-learn, a group of its layer at a time (Re-learn: engine/app/review.js),
// which counts as no review: the cards come up tomorrow instead (relearned). Gentle review (off unless turned on): a
// review asks rusty cards more gently: the best remembered first, a miss again two questions later, twice the time
// limit; and a review over several quizzes asks a quiz with rusty cards in one go.
//
// Everything is kept in this browser, through store.js, which says how it is written there. Here it is:
//   a deck, the cards of one quiz page (in the page's record, so quizzes can come and go):
//     { t: page title, c: { '<kind>|<item id>': card } }
//     A card is a question on one map: its key is '<kind>@<look>|<item id>', the look being the map it is played
//     on ("quiz", "overlay", "street", "bare", "sat"; in a city quiz "free" or "quiz" for the dots, with "+<background>" where that
//     is not the drawn map: "free+street"). A question learned on two maps is two cards, each reviewed on its own
//     map. With "Cards per map" off (a setting, `perMap`; the user's choice, 2026-10-21, others keep it on) a question
//     has one card per way of answering it (its kind: Map, List, Type, Pairs, Draw… each their own, '<kind>~list'),
//     whatever map it is played on: answers on any map count for it, in ordinary rounds and reviews; a perfect round
//     gives a card only to a question that has none, and moves the card it has to its map if that is harder (quiz,
//     overlay, street, bare, sat; in a city quiz the dots before the map by distance, each on the drawn map, the overlay,
//     the street map, the bare map, the satellite map: `hardness`). A question's cards on several maps (from before, or from another
//     browser) become one when the setting is turned off, and on every page that opens with it off (`single`).
//     Turned on again, they stay one, and perfect rounds on other maps make cards of their own again.
//     (Cards from before have no look in their key, '<kind>|<item id>': one that keeps its m and b is that
//     map's card, under the new key once its quiz page next opens. One without is given a map by its quiz page
//     when it next opens, once: the one worked out from the best results (engine/model/review.js); until then
//     it counts and is reviewed like any card.) A page's cards fall into its layers by their <kind> (a
//     regions quiz: island groups, provinces, kabupaten), and a layer's cards by their look: the review page lists
//     and reviews each on its own (`layers` and their `maps`, and `kinds` of a run: "<kind>" or "<kind>@<look>").
//     The names of the layers are kept with the cards (the record's `layers`: { <kind>: label }), written by the
//     quiz page.
//     card  { d: due (ms), i: interval in days, e: ease (SM-2), st, df: stability in days and difficulty (FSRS; a
//             card without them gets them from i and e), l: last answered (ms), n: times it was missed in review,
//             s: its learning step (2, 3…: a new card's first, second… step; 1: the step after a miss, if the
//             settings have one; none once it is in review), x: 1 while its question is missing from the quiz,
//             m, b, p: how the last perfect round with it was played, which is how it is reviewed: the map
//             ("quiz", "overlay", "street", "bare", "sat", or in a city quiz "quiz" for the dots and "free" for the map
//             by distance), a city quiz's background if it wasn't the drawn map ("overlay", "street", "bare", "sat"),
//             and when (ms); w: when it was last re-learned, r: since when it has been rusty, answered so and not known
//             (see Catch-up) }
//   the settings  { easy, fast, limit }: seconds for "easy", for "known" and for the time limit;
//                 { round, day }: the most cards one review asks, and the most reviewed in a day;
//                 perMap: false where "Cards per map" is off (see above);
//                 catchUp: false where "Re-learn rusty cards" is off, gentle: true where "Gentle review" is on; rusty:
//                 "Rusty after", in days past its due date (see above); stackStats, stackHeat: true where the review
//                 page's Stack shows a summary of its Stats, and the heatmap (assets/js/stats.js);
//                 goalOn, goal: "Daily goal" on, and its cards a day; setsOn, setSize: "Sets" on, and the questions in
//                 one (engine/app/review.js);
//                 rate: how a review's answers are rated, "clock", "quick", "wait", "slow" or "end" (see above);
//                 the schedule, named as in Anki's options: { algo: "fsrs" or "sm2", retain: FSRS's target
//                 retention in %, steps: a new card's learning steps in minutes,
//                 restep: the relearning step after a miss in minutes (0: none), max: the longest interval in days,
//                 and for SM-2 only: keep: the new interval after a miss in % of the old one, first: the graduating
//                 interval in days, ease: the starting ease in %, hard: the interval after an unsure answer in % }
//   the day       { d: the day (its start, ms), n: cards reviewed that day }
//   the run       a review over several quizzes (one quiz, a country's quizzes, or all of them):
//                 { back: the page it ends on, t: when it began (ms), total: its cards,
//                   left: { quiz id: [cards still to ask] },
//                   again: { quiz id: [cards that weren't known, asked again at the end] },
//                   res: the cards' first answers in order (0 not known, 1 unsure, 2 known, 3 instantly),
//                   rated: with "Pick at the end", every answer, to be graded again in the results (see regrade) }

const SRS = (() => {
  const MISSED = 0, UNSURE = 1, KNOWN = 2, INSTANT = 3; // the answers; as ratings (1 to 4): again, hard, good, easy
  const DAY = 864e5, MINUTE = 6e4;
  const ROLLOVER = 4; // a day starts at 4 am, as in Anki
  const MIN_EASE = 1.3, EASY_BONUS = 1.3, EASY_DAYS = 4; // SM-2, as in Anki: the least ease, and what easy adds
  const OPTS = { easy: 2, fast: 6, limit: 15, round: 50, day: 200, perMap: true, rate: "clock", algo: "fsrs", retain: 90, steps: [1, 10], restep: 10, keep: 50, first: 1, ease: 250, hard: 120, max: 36500, catchUp: true, gentle: false, rusty: 7, stackStats: false, stackHeat: false, goalOn: false, goal: 100, setsOn: false, setSize: 25 };


  // Start (4 am) of the day ts falls in, or of the day n days later: by the calendar, so clock changes don't shift it.
  function dayStart(ts, n = 0) {
    const d = new Date(ts);
    d.setHours(d.getHours() - ROLLOVER);
    d.setHours(ROLLOVER, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }
  const days = (from, to) => Math.round((dayStart(to) - dayStart(from)) / DAY);

  /* ---------- the schedule ---------- */
  // FSRS-6, the Free Spaced Repetition Scheduler, with its default parameters: the formulas of the reference
  // implementation (open-spaced-repetition/py-fsrs 6.3.2). It keeps two numbers per card: its stability st, the
  // days after which the chance of recalling it has fallen to 90%, and its difficulty df, from 1 to 10. From the
  // days since the last answer it works out that chance (the retrievability), from the answer the new stability and
  // difficulty, and from the stability the interval after which the chance is the target retention.
  const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
  const DECAY = -W[20], FACTOR = 0.9 ** (1 / DECAY) - 1, MIN_STABILITY = 0.001;
  const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4; // its ratings
  const within = (x, min, max) => Math.min(max, Math.max(min, x));
  const firstDifficulty = r => W[4] - Math.exp(W[5] * (r - 1)) + 1;
  const retrievability = (t, st) => (1 + FACTOR * t / st) ** DECAY;
  const fsrsInterval = (st, o) => within(Math.round(st / FACTOR * ((o.retain / 100) ** (1 / DECAY) - 1)), 1, o.max);
  // The memory of a card after an answer. Asked again the same day, its stability changes by the short-term rule.
  function remember(card, g, now) {
    const r = g + 1, t = days(card.l, now), st = card.st, df = card.df, recalled = retrievability(t, st);
    const sameDay = Math.exp(W[17] * (r - 3 + W[18])) * st ** -W[19]; // a right answer never lowers the stability
    if (t < 1) card.st = st * (r === AGAIN ? sameDay : Math.max(1, sameDay));
    else if (r === AGAIN) card.st = Math.min(W[11] * df ** -W[12] * ((st + 1) ** W[13] - 1) * Math.exp((1 - recalled) * W[14]), st / Math.exp(W[17] * W[18]));
    else card.st = st * (1 + Math.exp(W[8]) * (11 - df) * st ** -W[9] * (Math.exp((1 - recalled) * W[10]) - 1) * (r === HARD ? W[15] : 1) * (r === EASY ? W[16] : 1));
    card.st = Math.max(MIN_STABILITY, card.st);
    card.df = within(W[7] * firstDifficulty(EASY) + (1 - W[7]) * (df + (10 - df) * -W[6] * (r - 3) / 9), 1, 10);
  }
  // A card without that memory gets one: a card in review that SM-2 scheduled, by FSRS's own conversion (the
  // stability its interval stands for at 90%, the difficulty its ease stands for); any other as a new card whose
  // first answer was known, which is how cards get on the stack.
  const learned = card => Object.assign(card, { st: W[GOOD - 1], df: within(firstDifficulty(GOOD), 1, 10) });
  function recollect(card) {
    if (card.st != null && card.df != null) return;
    if (card.s || !(card.i >= 1) || !(card.e > 1)) { learned(card); return; }
    card.st = Math.max(card.i, MIN_STABILITY);
    card.df = within(11 - (card.e - 1) / (Math.exp(W[8]) * card.st ** -W[9] * (Math.exp(0.1 * W[10]) - 1)), 1, 10);
  }

  // A new card: on its first learning step, or in review at once if the settings have no steps.
  function fresh(now) {
    const o = opts(), card = { i: o.first, e: o.ease / 100, l: now, n: 0 };
    if (o.algo === "fsrs") { learned(card); card.i = fsrsInterval(card.st, o); }
    return o.steps.length ? { ...card, d: now + o.steps[0] * MINUTE, s: 2 } : { ...card, d: dayStart(now, card.i) };
  }
  // An answer to a card, by the scheduler of the settings: FSRS, or SM-2 (Anki's older one), each as it is in Anki.
  // Both take a card through its steps the same way (s: 2, 3… a new card's; 1: the one after a miss): not known goes
  // back to the first step, unsure repeats the step (the first one after the mean of it and the second, or 1.5 × it
  // if it is the only one), known moves on to the next step, or after the last one into review with the card's
  // interval, and instantly goes into review at once.
  function grade(card, g, now) {
    // (as rusty goes, a card's first answer after it was re-learned counts as given rusty: that review says whether it took)
    const o = opts(), fsrs = o.algo === "fsrs", was = rusty(card, now, o) || (card.w != null && !(card.l > card.w));
    if (fsrs) { recollect(card); remember(card, g, now); }
    const intoReview = () => { delete card.s; if (fsrs) card.i = fsrsInterval(card.st, o); card.d = dayStart(now, card.i); };
    if (card.s) {
      const after = card.s === 1, steps = (after ? [o.restep] : o.steps).filter(m => m > 0), at = after ? 0 : card.s - 2;
      if (!steps.length || (at >= steps.length && g !== MISSED) || g === INSTANT || (g === KNOWN && at + 1 >= steps.length)) {
        if (!fsrs && !after && g === INSTANT) card.i = Math.max(card.i, EASY_DAYS);
        intoReview();
      } else if (g === MISSED) { if (!after) card.s = 2; card.d = now + steps[0] * MINUTE; }
      else if (g === UNSURE) card.d = now + (at > 0 ? steps[at] : steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[0] * 1.5) * MINUTE;
      else { card.s = at + 3; card.d = now + steps[at + 1] * MINUTE; }
    } else if (g === MISSED) {
      // A lapse. FSRS has lowered the stability by its rule for a forgotten card; SM-2 keeps a share of the interval
      // (none, in Anki) and lowers the ease. The card is learned again first if the settings have a step for that.
      card.n = (card.n || 0) + 1;
      if (!fsrs) Object.assign(card, { e: Math.max(MIN_EASE, card.e - 0.2), i: Math.max(1, Math.floor(card.i * o.keep / 100)) });
      if (o.restep) { card.s = 1; card.d = now + o.restep * MINUTE; if (fsrs) card.i = fsrsInterval(card.st, o); } else intoReview();
    } else if (fsrs) intoReview();
    else {
      const ivl = card.i, ease = card.e, hard = o.hard / 100;
      card.e = Math.max(MIN_EASE, ease + [0, -0.15, 0, 0.15][g]);
      if (card.d > now) {
        // Reviewed before it was due: only the days that really passed count, and known never shortens the interval.
        const passed = Math.max(0, ivl - days(now, card.d));
        card.i = Math.floor(Math.max(1, g === UNSURE ? Math.max(ivl * hard / 2, passed * hard) : Math.max(ivl, passed * ease) * (g === INSTANT ? (EASY_BONUS + 1) / 2 : 1)));
      } else {
        // Unsure: 1.2 × the interval. Known: the interval (plus half the days overdue) × ease. Instantly: the interval
        // (plus the days overdue) × ease × 1.3. Each a day more at least than the one before.
        const late = days(card.d, now), slow = Math.max(hard > 1 ? ivl + 1 : 1, Math.floor(ivl * hard));
        const good = Math.max(slow + 1, Math.floor((ivl + Math.floor(late / 2)) * ease));
        card.i = g === UNSURE ? slow : g === KNOWN ? good : Math.max(good + 1, Math.floor((ivl + late) * ease * EASY_BONUS));
      }
      card.i = Math.min(card.i, o.max);
      card.d = dayStart(now, card.i);
    }
    if (!fsrs) { delete card.st; delete card.df; } // SM-2 doesn't keep them up: FSRS would work them out anew
    card.l = now;
    // (rusty, and not known: rusty still, until re-learned or known on a later day; a replay's Good the same day is not)
    if (g <= UNSURE && was) card.r = card.r || now;
    else if (g >= KNOWN && card.r && dayStart(now) > dayStart(card.r)) delete card.r;
    return card;
  }

  /* ---------- decks: the cards of one quiz page ---------- */
  const cards = (list, as) => Object.fromEntries(Object.entries(list).map(([k, c]) => [k, as(c)]));
  // A page's cards, under the keys they have now (cards kept from before under a key without their map: see
  // STORE.cardKeys).
  function deck(id) { const r = STORE.quiz(id); return { t: r.title || "", c: cards(STORE.cardKeys(r.cards || {}, r.moved), STORE.cardIn) }; }
  function save(id, d) { STORE.setQuiz(id, r => { if (d.t) r.title = d.t; r.cards = cards(d.c, STORE.cardOut); }); }
  // Takes a page's cards off the stack: all of them, those of one layer, or those of one layer played on one map.
  function remove(id, kind = null, look = null) {
    STORE.setQuiz(id, r => {
      if (kind == null) { delete r.cards; return; }
      for (const k in r.cards || {}) if (kindOf(k) === kind && (look == null || lookOf(k, STORE.cardIn(r.cards[k])) === look)) delete r.cards[k];
      if (r.cards && !Object.keys(r.cards).length) delete r.cards;
    });
  }
  // The layer a card belongs to (its key up to the look or the item); the layers' names, as the quiz page wrote them,
  // else made from the kind's key.
  const kindOf = key => { const bar = key.indexOf('|'), at = key.indexOf('@'); return key.slice(0, at >= 0 && at < bar ? at : bar); };
  const nameOf = (id, kind) => (STORE.quiz(id).layers || {})[kind] || kind.replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
  // The groups of each layer's cards (the record's `grouped`: { '<kind>': [[group title, [item ids]]…] }, in the quiz's
  // order: Indonesia's kabupaten and kota by province, area codes by their first digits), written by the quiz page.
  function setGroups(id, grouped) {
    const was = JSON.stringify(STORE.quiz(id).grouped || {});
    if (JSON.stringify(grouped) !== was) STORE.setQuiz(id, r => { if (Object.keys(grouped).length) r.grouped = grouped; else delete r.grouped; });
  }
  // … as item -> group title, per layer
  function groupsOf(id) {
    const out = {}, g = STORE.quiz(id).grouped || {};
    for (const kind in g) { const m = out[kind] = new Map(); for (const [title, items] of g[kind]) for (const item of items) m.set(item, title); }
    return out;
  }
  function setLayers(id, names) {
    const was = JSON.stringify(STORE.quiz(id).layers || {});
    if (JSON.stringify(names) !== was) STORE.setQuiz(id, r => { r.layers = names; });
  }
  // What a page's cards are called on the review page (the record's `called`: { '<kind>|<item id>': [question,
  // more] }), written by the quiz page, which alone knows. (`names` held a longer form before: gone with it.)
  function setNames(id, names) {
    const r = STORE.quiz(id), was = JSON.stringify(r.called || {});
    if (JSON.stringify(names) !== was || r.names) STORE.setQuiz(id, r => { r.called = names; delete r.names; });
  }
  const calledOf = id => STORE.quiz(id).called || {};
  // The maps a page's cards can be played on, as the quiz page says them (for sorting cards on the review page).
  const looksOf = id => STORE.quiz(id).looks || null;
  function setLooks(id, looks) { if (JSON.stringify(looksOf(id)) !== JSON.stringify(looks)) STORE.setQuiz(id, r => { r.looks = looks; }); }
  // Sorts a layer's cards that don't say their map onto one (items: a Set of item ids, only those): they become its
  // cards (where the same
  // question has a card of that map already, the two are one: the one answered last stays), and their old keys are
  // kept in `moved`, so that an old copy coming back from another browser is known as these.
  function sort(id, kind, look, items = null) {
    const [map, back] = look.split('+'), at = STORE.time(Date.now());
    STORE.setQuiz(id, r => {
      for (const k of Object.keys(r.cards || {})) {
        const bar = k.indexOf('|');
        if (k.lastIndexOf('@', bar) >= 0 || kindOf(k) !== kind || r.cards[k].map || (items && !items.has(k.slice(bar + 1)))) continue;
        const c = { ...r.cards[k], map, ...(back ? { back } : {}) }, key = k.slice(0, bar) + '@' + look + k.slice(bar);
        if (!r.cards[key] || (STORE.ms(r.cards[key].last) || 0) < (STORE.ms(c.last) || 0)) r.cards[key] = c;
        delete r.cards[k];
        (r.moved ||= {})[k] = { to: look, at };
        r.moved[key] = { to: null, at };
      }
    });
  }
  // What converting some cards to another map (see convert) does: how many cards move, and how many questions then
  // have two cards or more on that map (of which one stays).
  function clash(id, kind, from, to) {
    const d = deck(id), on = new Map(); let moving = 0;
    for (const k of Object.keys(d.c)) {
      const look = lookOf(k, d.c[k]), moves = look !== to && (from == null || look === from);
      if ((kind != null && kindOf(k) !== kind) || (!moves && look !== to)) continue;
      if (moves) moving++;
      const q = kindOf(k) + k.slice(k.indexOf('|'));
      on.set(q, (on.get(q) || 0) + 1);
    }
    return { moving, merged: [...on.values()].filter(n => n > 1).length };
  }
  // Converts cards to another map (to): those of one layer (kind; null: all of them) on one map (from; null: on any
  // other). They become that map's cards, with their progress; where a question then has two cards on that map (one
  // there already, or from two maps), the one answered last stays, as wherever cards become one (the review page
  // asks the player first). The keys moved from and into are kept in `moved` (see STORE.cardKeys), so that a copy of
  // the old cards coming back from another browser is known as these.
  function convert(id, kind, from, to) {
    const [map, back] = to.split('+'), at = STORE.time(Date.now());
    STORE.setQuiz(id, r => {
      const cards = STORE.cardKeys(r.cards || {}, r.moved);
      r.moved ||= {};
      for (const k of Object.keys(cards)) {
        const look = lookOf(k, STORE.cardIn(cards[k]));
        if ((kind != null && kindOf(k) !== kind) || look === to || (from != null && look !== from)) continue;
        const key = `${kindOf(k)}@${to}|${k.slice(k.indexOf('|') + 1)}`;
        const { missing, back: _, ...c } = cards[k];
        if (!cards[key] || (STORE.ms(cards[key].last) || 0) < (STORE.ms(c.last) || 0)) cards[key] = { ...c, map, ...(back ? { back } : {}) };
        delete cards[k];
        r.moved[k] = { to, at };
        r.moved[key] = { to: null, at };
      }
      r.cards = cards;
    });
  }
  /* ---------- "Cards per map" off: one card a question, whatever the map ---------- */
  // How hard a map is (a look): the quiz map, the overlay, the street map, the bare map, the satellite map; in a city
  // quiz the dots before the map by distance, each on the drawn map, the overlay, the street map, the bare map, the
  // satellite map (as MAPS in engine/model/results.js,
  // and the backgrounds' picker). A card without a map is the easiest.
  const hardness = look => { const [map, back] = look.split('+'); return LOOKS.indexOf(map) * 10 + Math.max(0, LOOKS.indexOf(back)); };
  const question = key => kindOf(key) + key.slice(key.indexOf('|')); // '<kind>|<item id>'
  const copies = (d, key) => Object.keys(d.c).filter(k => question(k) === question(key)); // a question's cards, on any map
  // A question's card (key: the question on the map it is played on): that map's, else its card on another map (the
  // hardest, while it has several), else null.
  const cardOf = (d, key) => (d.c[key] ? key : copies(d, key).sort((a, b) => hardness(lookOf(b, d.c[b])) - hardness(lookOf(a, d.c[a])))[0] || null);
  // The card an answer goes to (key: the question on the map it is played on): that map's, or with "Cards per map"
  // off the question's card on whatever map; key where there is none.
  const keyOf = (id, key) => (opts().perMap ? key : cardOf(deck(id), key) || key);
  // How well a card is learned, to pick one of a question's cards: FSRS its stability, SM-2 its interval.
  function learnt(c) { if (opts().algo !== "fsrs") return c.i || 0; const x = { ...c }; recollect(x); return x.st; }
  // Makes cards of a question one, under one key (into: Map of that key -> [the cards' keys]), in the page's record:
  // its schedule (due, interval, ease, stability, difficulty, step, last answered, misses) that of the card learned
  // best (of two alike, the one answered last), its map the key's, and when it was last played perfectly that of the
  // card that was there, if one was. The keys left are kept in `moved`, and the key they went to with when its card
  // was last answered (see STORE.cardKeys), so that a copy of any of them from a browser that hasn't seen this is known
  // as this card; a review on its way knows them by the new key. The answer log keeps their answers as they were.
  function join(id, into) {
    if (!into.size) return;
    const at = STORE.time(Date.now()), gone = new Map(); // key left -> key gone to
    STORE.setQuiz(id, r => {
      const cards = STORE.cardKeys(r.cards || {}, r.moved);
      r.moved ||= {};
      for (const [to, from] of into) {
        const have = from.filter(k => cards[k]).map(k => [k, STORE.cardIn(cards[k])]);
        if (!have.length) continue;
        const [best] = have.sort(([, a], [, b]) => learnt(b) - learnt(a) || (b.l || 0) - (a.l || 0))[0];
        const look = lookOf(to, {}), [map, back] = look.split('+'), there = cards[to], { map: _, back: __, played, ...c } = cards[best];
        cards[to] = { ...c, map, ...(back ? { back } : {}), ...(there && there.played ? { played: there.played } : {}) };
        for (const [k] of have) if (k !== to) { delete cards[k]; r.moved[k] = { to: look, at }; gone.set(k, to); }
        r.moved[to] = { to: null, at, ...(c.last ? { last: c.last } : {}) };
      }
      r.cards = cards;
    });
    const run = STORE.review().run;
    if (!run || !gone.size) return;
    let renamed = false;
    for (const list of [run.left, run.again]) if (list && list[id]) {
      const keys = [...new Set(list[id].map(k => gone.get(k) || k))];
      if (keys.join() !== list[id].join()) { list[id] = keys; renamed = true; }
    }
    if (renamed) setRun(run);
  }
  // A question's cards on several maps made one (see join), on the hardest map of those it was played perfectly on
  // (p), else of them all: those of one page, or of every page. (Cards that don't say their map wait for their quiz
  // page to give them one: see sort.)
  function single(id = null) {
    if (id == null) { for (const q of STORE.quizIds()) if (STORE.quiz(q).cards) single(q); return; }
    const d = deck(id), by = new Map(), into = new Map();
    for (const k of Object.keys(d.c)) if (lookOf(k, d.c[k])) by.set(question(k), [...(by.get(question(k)) || []), k]);
    const harder = (a, b) => (hardness(lookOf(b, d.c[b])) > hardness(lookOf(a, d.c[a])) ? b : a);
    for (const keys of by.values()) if (keys.length > 1) { const played = keys.filter(k => d.c[k].p); into.set((played.length ? played : keys).reduce(harder), keys); }
    join(id, into);
  }
  // The map a card is played on: its look, from its key (see above), else from what the card keeps.
  const lookOf = (key, c) => { const bar = key.indexOf('|'), at = key.indexOf('@'); return at >= 0 && at < bar ? key.slice(at + 1, bar) : (c.m || '') + (c.b ? '+' + c.b : ''); };
  const LOOKS = ['quiz', 'overlay', 'street', 'bare', 'sat', 'free']; // their order on the review page; a card without a map last
  const lookRank = l => { const i = LOOKS.indexOf(l.split('+')[0]); return l ? (i < 0 ? LOOKS.length : i) * 10 + (l.includes('+') ? 1 : 0) : 99; };
  // A deck with only the cards of some layers, or of some layers on some maps, or of one group of a layer (kinds:
  // ["<kind>", "<kind>@<look>", "<kind>#<group>" or "<kind>@<look>#<group>"]; null: all of them).
  const fits = (kinds, k, c, G) => kinds.some(spec => {
    const [s, group] = spec.split('#'), at = s.indexOf('@');
    const ok = at < 0 ? kindOf(k) === s : kindOf(k) === s.slice(0, at) && lookOf(k, c) === s.slice(at + 1);
    return ok && (group === undefined || (G[kindOf(k)] && G[kindOf(k)].get(k.slice(k.indexOf('|') + 1))) === group);
  });
  const part = (d, kinds, G = kinds && kinds.some(s => s.includes('#')) ? groupsOf(d.id) : {}) => (kinds ? { ...d, c: Object.fromEntries(Object.entries(d.c).filter(([k, c]) => fits(kinds, k, c, G))) } : d);
  // A deck's layers with their numbers, in the order their first card was put on the stack; and in each, its maps,
  // and its groups (where its cards are in two or more), each with its maps.
  function layers(d, now) {
    const kinds = [...new Set(Object.keys(d.c).map(kindOf))], G = groupsOf(d.id), titles = STORE.quiz(d.id).grouped || {};
    const mapsOf = (key, own, group = '') => [...new Set(Object.entries(own.c).map(([k, c]) => lookOf(k, c)))].filter(Boolean).sort((a, b) => lookRank(a) - lookRank(b))
      .map(look => ({ look, ...stats(part(d, [key + '@' + look + group], G), now) })).filter(m => m.total);
    return kinds.map(key => {
      const own = part(d, [key]);
      // (a card that doesn't say its map, until its quiz page gives it one, is in the layer's numbers only)
      const groups = (titles[key] || []).map(([title]) => { const g = part(d, [key + '#' + title], G); return { title, ...stats(g, now), maps: mapsOf(key, g, '#' + title) }; }).filter(g => g.total);
      return { key, label: nameOf(d.id, key), ...stats(own, now), maps: mapsOf(key, own), groups: groups.length > 1 ? groups : [] };
    }).filter(l => l.total);
  }
  const decks = () => STORE.quizIds().filter(id => STORE.quiz(id).cards).map(id => ({ id, ...deck(id) }));
  // Cards that can be asked (their question is still in the quiz), and the ones due now, longest due first.
  const all = d => Object.keys(d.c).filter(k => !d.c[k].x);
  const due = (d, now) => all(d).filter(k => d.c[k].d <= now).sort((a, b) => d.c[a].d - d.c[b].d);
  // How well a card is remembered now, as FSRS sees it: its chance of recalling it since its last answer, its
  // retrievability (SM-2's cards with the memory recollect gives them). Gentle review asks the best remembered first.
  function recall(card, now) {
    if (!card || card.l == null) return 1;
    const c = { st: card.st, df: card.df, i: card.i, e: card.e, s: card.s }; recollect(c);
    return retrievability(Math.max(0, (now - card.l) / DAY), c.st);
  }
  // Rusty: due the setting "Rusty after" days ago or more (a card still in its steps too), or answered so and not
  // known since (r, see grade). With their settings on, a page's rusty cards are re-learned a group at a time (its
  // Re-learn), and a review asks them more gently (engine/app/review.js).
  const rusty = (card, now, o = opts()) => !!card && !card.x && (!!card.r || (card.d != null && now - card.d >= o.rusty * DAY));
  // Cards re-learned (a group's round all right at the first try): those due before tomorrow come up tomorrow,
  // their memory as it was, so the next review asks them after a night (and they are rusty no more until then); w: when.
  function relearned(id, keys, now) {
    const d = deck(id), t = dayStart(now, 1);
    for (const k of keys) { const c = d.c[k]; if (!c) continue; c.w = now; delete c.r; if (c.d < t) c.d = t; }
    save(id, d);
  }
  // A page's cards that can be asked, each with its layer, map, item, when it is due and its interval (days): the
  // review page's lists of cards.
  const cardList = id => { const d = deck(id); return all(d).map(k => ({ key: k, kind: kindOf(k), look: lookOf(k, d.c[k]), item: k.slice(k.indexOf('|') + 1), due: d.c[k].d, interval: d.c[k].i })); };
  function stats(d, now) {
    const keys = all(d), times = keys.map(k => d.c[k].d);
    return { total: keys.length, due: times.filter(t => t <= now).length, next: times.reduce((m, t) => Math.min(m, t), Infinity) };
  }
  // A review's cards, out of these decks: [{ id, key }]. The due ones, longest due first, as many as the limits per
  // review and per day allow. Or, with every, out of all cards those not answered for longest (the limit per review
  // only), so that asking for all again goes on through the stack. Cards that tie are picked at random.
  function pick(list, every, now) {
    const o = opts(), cap = every ? o.round : Math.min(o.round, dayLeft(now));
    return shuffle(list.flatMap(d => (every ? all(d) : due(d, now)).map(k => ({ id: d.id, key: k, at: every ? d.c[k].l : d.c[k].d }))))
      .sort((a, b) => a.at - b.at).slice(0, cap);
  }
  // Cards reviewed today (a day starts at 4 am), how many more the day's limit allows, and counting one.
  const today = now => { const t = STORE.review().day; return t && STORE.ms(t.date) === dayStart(now) ? t.reviewed : 0; };
  const dayLeft = now => Math.max(0, opts().day - today(now));
  const reviewed = now => { const n = today(now) + 1; STORE.setReview(r => { r.day = { date: STORE.time(dayStart(now)), reviewed: n }; }); };
  // The daily goal (goalOn, goal): reviews a day, as the answer log has them (answers.js: a card's first answer in a
  // review, not a replay), by the day's start (reviewDays); the days in a row up to today with need of them or more
  // (today's not yet reached doesn't break it; its count the log's or the day's own, the larger, as the log is written
  // some seconds after); and whether today's reaching it was told already (goalTold; told: it is now).
  function reviewDays(answers) { const m = new Map(); for (const a of answers) if (a.review && !a.replay) { const d = dayStart(a.at); m.set(d, (m.get(d) || 0) + 1); } return m; }
  function streak(days, now, need = 1) {
    const t = dayStart(now), count = d => (d === t ? Math.max(days.get(d) || 0, today(now)) : days.get(d) || 0);
    let n = 0;
    for (let i = count(t) >= need ? 0 : -1; count(dayStart(now, i)) >= need; i--) n++;
    return n;
  }
  function goalTold(now, told = false) {
    const day = STORE.time(dayStart(now)), was = STORE.review().goalTold === day;
    if (told && !was) STORE.setReview(r => { r.goalTold = day; });
    return was;
  }
  // Put questions on the stack (those not on it yet), at a new card's first step: due in a minute. Returns how many.
  // on: how their round, a perfect one, was played ({ m, b }): kept with every one of its cards, those on the stack
  // already too, since a card is reviewed the way it was last played perfectly. With "Cards per map" off, a question
  // with a card on another map gets none: its card moves to this map if this one is harder (see join), and is left as
  // it is if not.
  function add(id, title, keys, now, on = null) {
    if (!opts().perMap) {
      const had = deck(id), into = new Map();
      keys = keys.filter(k => {
        const was = cardOf(had, k);
        if (!was || was === k) return true;
        if (hardness(lookOf(k, {})) <= hardness(lookOf(was, had.c[was]))) return false;
        into.set(k, copies(had, k));
        return true;
      });
      join(id, into);
    }
    const d = deck(id); let n = 0;
    for (const k of keys) {
      if (!d.c[k]) { d.c[k] = fresh(now); n++; }
      if (on) { const c = d.c[k]; c.m = on.m; if (on.b) c.b = on.b; else delete c.b; c.p = now; }
    }
    if (n) d.t = title;
    if (n || (on && keys.length)) save(id, d);
    return n;
  }
  // A card's due day moved by hand (the review page's "By due"), without an answer: its history (last answer, misses,
  // difficulty or ease) stays, and its interval becomes one that fits the new day, as if it had been the interval
  // all along. how: 'now', due today, the interval being the days since the last answer; 'sooner', half the
  // interval, counted from the last answer (today if that day has passed); 'later', twice the interval. For FSRS the
  // stability is the one whose interval that is (with the target retention, the chance of recalling the card has
  // then fallen to it on the new day), so the next answer is worked out from there. A card still in its steps only
  // has its time moved: to now, half or twice as far off. Not counted as a review.
  function reschedule(id, key, how, now) {
    const d = deck(id), card = d.c[key];
    if (!card) return null;
    if (card.s) card.d = how === 'now' ? now : now + Math.max(0, card.d - now) * (how === 'sooner' ? 0.5 : 2);
    else {
      const o = opts(), fsrs = o.algo === "fsrs", passed = Math.max(1, days(card.l, now));
      if (fsrs) recollect(card);
      // (FSRS: the interval a stability stands for, unrounded, and the stability that stands for an interval)
      const toRetain = (o.retain / 100) ** (1 / DECAY) - 1, ivlOf = st => st / FACTOR * toRetain, stOf = ivl => ivl * FACTOR / toRetain;
      const was = fsrs ? ivlOf(card.st) : card.i;
      let ivl = how === 'now' ? passed : within(Math.round(was * (how === 'sooner' ? 0.5 : 2)), 1, o.max), due = dayStart(card.l, ivl);
      if (how === 'now' || due <= now) { ivl = passed; due = now; }
      card.i = ivl; card.d = due;
      if (fsrs) card.st = Math.max(MIN_STABILITY, stOf(ivl));
    }
    save(id, d);
    return card;
  }
  // The clock gives "easy" only to a card's first answer of the day: answered again the same day (a round played
  // again, a review after a round) it was just seen, and is "known" at most (the user's rule, 2026-10-21: quick
  // repeats had pushed cards months ahead). clocked: the rating the clock gives an answer at `now` (g: by its times).
  const seenToday = (card, now) => !!card && card.l != null && dayStart(card.l) === dayStart(now);
  const clocked = (id, key, g, now) => (g === INSTANT && seenToday(deck(id).c[key], now) ? KNOWN : g);
  // chosen: a rating the player gave (by the buttons), not the clock's. late: the answer was given at `now` and is
  // rated only since, by hand: the answer log finds it by that time, written already or not.
  function answer(id, key, g, now, chosen = false, late = false) {
    const d = deck(id), card = d.c[key];
    if (!card) return null;
    if (!chosen && g === INSTANT && seenToday(card, now)) g = KNOWN;
    const step = card.s; // (its rating and new interval go into the answer log, with whether it was being learned)
    grade(card, g, now); save(id, d);
    if (typeof ANSWERS === "object") ANSWERS.graded(id, key, g, card, step, late ? now : null);
    return card;
  }
  // "Pick at the end": an answer graded again, e { q: quiz, k: card key, g: its grade, b: the card before the answer,
  // at: when it was given (ms) }: the card put back as it was before, and answered again at that time with g (by
  // hand). Not where the card has been answered since: null then, and the grade stays.
  function regrade(e, g) {
    const d = deck(e.q), card = d.c[e.k];
    if (!card || !e.b || card.l !== e.at) return null;
    const again = { ...e.b }, step = again.s;
    grade(again, g, e.at); d.c[e.k] = again; save(e.q, d);
    if (typeof ANSWERS === "object") ANSWERS.graded(e.q, e.k, g, again, step, e.at);
    e.g = g;
    return again;
  }
  // The list of a review's answers with "Pick at the end", in its results: each right one with Easy, Good and Hard,
  // its grade pressed. list: [{ q, k, n: its name, s: seconds, g, r: 1 a replay }] (see regrade); change(j, g): the
  // j-th graded again, false where it can't be (the card answered since); titles: { quiz id: title }, under each
  // answer's name where the list spans several quizzes.
  function gradeList(list, change, titles = null) {
    const box = document.createElement("div"), el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
    box.className = "rate-list";
    box.setAttribute("aria-label", "Grades");
    list.forEach((e, j) => {
      const row = el("div", "rl-row"), name = el("b", null, e.n), secs = el("span", "s");
      if (e.r) name.append(el("small", null, "again"));
      if (titles && titles[e.q]) name.append(el("small", "quiz", titles[e.q]));
      if (e.g === MISSED) { row.append(name, secs, el("span", "tag", "Not known")); box.append(row); return; }
      secs.textContent = `${e.s.toFixed(1)} s`;
      const seg = el("div", "rate-grades");
      seg.setAttribute("role", "group");
      seg.setAttribute("aria-label", e.n);
      const buttons = [["Easy", INSTANT], ["Good", KNOWN], ["Hard", UNSURE]].map(([label, g]) => {
        const b = el("button", null, label);
        b.type = "button";
        b.setAttribute("aria-pressed", String(e.g === g));
        b.onclick = () => {
          if (b.getAttribute("aria-pressed") === "true" || change(j, g) === false) return;
          for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
        };
        return b;
      });
      seg.append(...buttons);
      row.append(name, secs, seg);
      box.append(row);
    });
    return box;
  }

  /* ---------- across quizzes: a review of one quiz, one country or everything ---------- */
  // The decks whose quiz is in data/site/quizzes.json (its "quizzes"), with their numbers; longest due first.
  function overview(quizzes, now) {
    const byId = new Map(quizzes.filter(q => q.url).map(q => [q.id, q]));
    return decks().filter(d => byId.has(d.id))
      .map(d => ({ id: d.id, quiz: byId.get(d.id), title: d.t || byId.get(d.id).title, ...stats(d, now), layers: layers(d, now) }))
      .filter(d => d.total).sort((a, b) => a.next - b.next);
  }
  // A review over several quizzes is shuffled in groups: a card can only be asked on its own quiz's page (its map),
  // and every change of page has to load, so a page asks a few of its cards before the review moves on to a quiz
  // picked at random (see engine/app/review.js). Cards that weren't known are asked again at the end, until they are.
  const GROUP = 3; // cards asked on a quiz's page before the review may move to another
  const run = () => ({ back: "review.html", t: Infinity, total: 0, left: {}, again: {}, res: [], ...STORE.review().run });
  const setRun = r => STORE.setReview(v => { v.run = r; });
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // The run's cards still to ask, per quiz: [{ id, quiz, keys }]. Once every card has been asked, those that weren't
  // known. Quizzes that are not (or no longer) listed in data/site/quizzes.json are left out, and so are cards whose
  // question is gone.
  function pools(quizzes) {
    const r = run(), byId = new Map(quizzes.filter(q => q.url).map(q => [q.id, q]));
    const pool = lists => decks().filter(d => byId.has(d.id))
      .map(d => ({ id: d.id, quiz: byId.get(d.id), keys: (lists[d.id] || []).filter(k => d.c[k] && !d.c[k].x) })).filter(p => p.keys.length);
    const first = pool(r.left);
    return first.length ? first : pool(r.again);
  }
  // The quiz of a card drawn at random from those left: a quiz with more cards left comes up more often.
  function draw(list) {
    let n = Math.random() * list.reduce((sum, p) => sum + p.keys.length, 0);
    return list.find(p => (n -= p.keys.length) < 0) || null;
  }
  // The quiz whose page the run goes to next, or null when the run is over.
  const nextStop = quizzes => draw(pools(quizzes));
  // On the page of quiz id: its cards to ask now, in order, and the quiz to go to afterwards (null: no cards left
  // anywhere else). A group of this quiz's cards, picked at random (all of them if it has no more than a group left),
  // then the draw of the next quiz; if that is this quiz again, another group follows at once.
  function stretch(quizzes, id) {
    const list = pools(quizzes), mine = list.find(p => p.id === id), keys = [];
    if (!mine) return { keys, next: draw(list) };
    // (Gentle review: a quiz with rusty cards asked all at once, before the next)
    const now = Date.now(), d = deck(id);
    if (opts().gentle && mine.keys.some(k => rusty(d.c[k], now))) { keys.push(...mine.keys.splice(0)); return { keys, next: draw(list) }; }
    mine.keys = shuffle(mine.keys);
    for (;;) {
      keys.push(...mine.keys.splice(0, GROUP));
      const pool = draw(list);
      if (pool !== mine) return { keys, next: pool };
    }
  }
  // Note an answer given in the run. Returns whether it was the card's first answer in it (those make its result).
  function ran(id, key, g) {
    const r = run(), again = r.again[id] || [], first = !again.includes(key);
    if (first) r.res.push(g);
    r.left[id] = (r.left[id] || []).filter(k => k !== key);
    r.again[id] = g === MISSED ? [...again.filter(k => k !== key), key] : again.filter(k => k !== key);
    setRun(r);
    return first;
  }
  // A first answer of the run rated by hand after it was noted (its place in res, i).
  const rerun = (i, g) => { const r = run(); if (i != null && i < r.res.length) { r.res[i] = g; setRun(r); } };
  // "Pick at the end": an answer of the run kept for its results (see regrade), and graded again there (j: its place).
  const keepRated = e => { const r = run(); (r.rated ||= []).push(e); setRun(r); };
  function regradeRun(j, g) {
    const r = run(), e = r.rated && r.rated[j];
    if (!e || !regrade(e, g)) return false;
    if (e.i != null && e.i < r.res.length) r.res[e.i] = g;
    setRun(r);
    return true;
  }
  // [not known, unsure, known] among answers (a run's res); instantly is known too.
  const tally = res => [MISSED, UNSURE, KNOWN].map(g => res.filter(x => Math.min(x, KNOWN) === g).length);
  // The address of a quiz in review mode (…?review), or of the page the run ends on (…?done). root: the site.
  function stopUrl(root, stop) {
    const u = new URL(stop ? stop.quiz.url : run().back, root);
    u.searchParams.set(stop ? "review" : "done", "1");
    return u.href;
  }
  // Start a run over the quizzes with these ids (null: all of them) and return the address to open first.
  // all: out of every learned card instead of only the due ones (see pick); back: the page to end on;
  // kinds: { <quiz id>: [layers] } keeps a quiz to the cards of those layers.
  function startRun(root, quizzes, { ids = null, all: every = false, back = "review.html", kinds = null } = {}) {
    const now = Date.now(), listed = new Set(quizzes.filter(q => q.url).map(q => q.id)), left = {};
    const cards = pick(decks().filter(d => listed.has(d.id) && (!ids || ids.includes(d.id))).map(d => part(d, kinds && kinds[d.id])), every, now);
    for (const c of cards) (left[c.id] ||= []).push(c.key);
    setRun({ back, t: now, total: cards.length, left, again: {}, res: [] });
    return stopUrl(root, nextStop(quizzes));
  }

  // A practice over several quizzes: the review page's Practice for a whole list (Weak spots, Mix-ups). Its stops are
  // quiz pages' practice addresses (…?practice=…&items=…, see stats.js), played one after another: a page opened as
  // one has ?run=<its place, from 1>, and when its round is over the next one opens, straight on as in a review
  // (engine/app/review.js), then the page the practice started from (back). Kept as the review's `practice`, which
  // belongs to this browser like its `run`. Returns the address to open first.
  function startPractice(root, stops, back) {
    STORE.setReview(v => { v.practice = { stops, back }; });
    return practiceStop(root, 0);
  }
  // The address of the practice's stop i (from 0), or once past the last, of the page it ends on (the practice then over).
  function practiceStop(root, i) {
    const p = STORE.review().practice;
    if (p && i < p.stops.length) {
      const u = new URL(p.stops[i], root);
      u.searchParams.set("run", i + 1);
      return u.href;
    }
    STORE.setReview(v => { delete v.practice; });
    return new URL(p ? p.back : "review.html", root).href;
  }

  const RATINGS = ["clock", "quick", "wait", "slow", "end"]; // the setting "Rating" (see the top)
  // The settings' names in store.js.
  const KEPT_AS = [["easy", "easy"], ["fast", "known"], ["limit", "limit"], ["round", "perReview"], ["day", "perDay"], ["perMap", "perMap"], ["rate", "rating"], ["algo", "scheduler"], ["retain", "retention"],
    ["steps", "steps"], ["restep", "missStep"], ["keep", "kept"], ["first", "firstInterval"], ["ease", "ease"], ["hard", "unsure"], ["max", "longest"], ["catchUp", "catchUp"], ["gentle", "gentle"], ["rusty", "rustyAfter"],
    ["stackStats", "stackStats"], ["stackHeat", "stackHeat"], ["goalOn", "dailyGoalOn"], ["goal", "dailyGoal"], ["setsOn", "sets"], ["setSize", "setSize"]];
  function opts() {
    const kept = STORE.settings(), o = { ...OPTS };
    for (const [here, there] of KEPT_AS) if (kept[there] != null) o[here] = kept[there];
    const sane = (key, min, max = Infinity) => { if (!(o[key] >= min && o[key] <= max)) o[key] = OPTS[key]; };
    sane("fast", 1); sane("round", 1); sane("day", 1);
    if (!(o.limit > o.fast)) o.limit = Math.max(OPTS.limit, o.fast * 2);
    if (!(o.easy >= 0 && o.easy < o.fast)) o.easy = Math.min(OPTS.easy, o.fast / 2); // 0: no answer is "easy"
    if (o.algo !== "sm2") o.algo = "fsrs";
    if (typeof o.perMap !== "boolean") o.perMap = OPTS.perMap;
    if (typeof o.catchUp !== "boolean") o.catchUp = OPTS.catchUp;
    if (typeof o.gentle !== "boolean") o.gentle = OPTS.gentle;
    for (const key of ["stackStats", "stackHeat", "goalOn", "setsOn"]) if (typeof o[key] !== "boolean") o[key] = OPTS[key];
    sane("goal", 1, 10000); sane("setSize", 5, 500);
    if (!RATINGS.includes(o.rate)) o.rate = OPTS.rate;
    if (!Array.isArray(o.steps) || !o.steps.every(m => m > 0)) o.steps = OPTS.steps;
    sane("retain", 70, 97); sane("restep", 0); sane("keep", 0, 100); sane("first", 1); sane("ease", MIN_EASE * 100); sane("hard", 50); sane("max", 1); sane("rusty", 1, 365);
    return o;
  }
  const setOpts = o => STORE.setSettings(s => { for (const [here, there] of KEPT_AS) if (o[here] != null) s[there] = o[here]; });
  // Back to the defaults, for these settings.
  const resetOpts = keys => STORE.setSettings(s => { for (const [here, there] of KEPT_AS) if (keys.includes(here)) delete s[there]; });

  // How long until ts: "now", "in 10 min", "tomorrow", "in 5 days".
  function until(ts, now) {
    if (ts <= now) return "now";
    const n = days(now, ts);
    if (n < 1) { const m = Math.ceil((ts - now) / MINUTE); return m < 60 ? `in ${m} min` : `in ${Math.round(m / 60)} h`; }
    return n === 1 ? "tomorrow" : n < 60 ? `in ${n} days` : n < 730 ? `in ${Math.round(n / 30.4)} months` : `in ${(n / 365).toFixed(1)} years`;
  }

  // A page that opens with "Cards per map" off makes a question's cards on several maps one (those from another
  // browser too), and so when the online copy brings some while it is open (sync.js).
  if (!opts().perMap) single();
  addEventListener("geoquizzes:fresh", () => { if (!opts().perMap) single(); });

  return { MISSED, UNSURE, KNOWN, INSTANT, grade, deck, save, remove, setLayers, setGroups, setNames, calledOf, cardList, reschedule, setLooks, looksOf, sort, clash, convert, keyOf, single, decks, all, due, stats, pick, today, dayLeft, reviewed, add, answer, clocked, regrade, gradeList, overview, run, setRun, nextStop, stretch, ran, rerun, keepRated, regradeRun, tally, stopUrl, startRun, startPractice, practiceStop, opts, setOpts, resetOpts, until, dayStart, days , recall, rusty, relearned, reviewDays, streak, goalTold };
})();
