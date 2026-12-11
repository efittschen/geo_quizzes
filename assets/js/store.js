// Everything the site keeps in this browser (localStorage), all of it under "geoquizzes.":
//
//   geoquizzes.quiz.<quiz id>   one record per quiz page (its folder name, as in data/site/quizzes.json), with what it has of:
//     title    the page's title (set with its first review card)
//     moved    the keys cards were moved from by the player (sorted onto a map, or converted to another), or as a
//              question's cards became one ("Cards per map" off, see srs.js):
//              { <key>: { to: <look>, at: when } } (to null: cards were moved into that key then; last: when the
//              card a question's cards became there was last answered); see cardKeys
//     looks    the maps the page's cards can be played on (for sorting them on the review page)
//     layers   the names of the page's layers that have review cards: { <layer>: label } (see srs.js)
//     called   what its review cards are called on the review page: { "<layer>|<item>": [question, more] } (see srs.js)
//     grouped  the groups its layers' review cards are in, for the review page: { <layer>: [[group, [items]]…] } (see srs.js)
//     stars    progress per level, Beginner first; 1 means every round of the level was played perfectly. The quiz
//              page works it out from `best` and keeps it here for the home and country pages, which show the stars
//              without loading the quiz.
//     cards    the review stack (see srs.js): { "<layer>|<item>": { due, last, interval, ease, stability, difficulty, misses, step, missing, map, back, played, relearned, rusty } }
//              due and last are times; interval is in days; ease is the SM-2 scheduler's number, stability (days)
//              and difficulty (1 to 10) are FSRS's; step is
//              there while the card is still being learned (2, 3…: a new card's steps, 1: learned again after a
//              miss); missing: its question left the quiz; map, back and played: how the last perfect round
//              with it was played, which is how it is reviewed (the map, as in `best`; a city quiz's background if
//              it wasn't the drawn map), and when (a time); relearned: when it was last re-learned, rusty: since when it
//              has been rusty, answered so and not known (both srs.js)
//     best     the best result of every round played, per map: { "<layer>/<map>/<items>": { name, of, score, ms, points } }
//              <items> stands for the round's exact items, as their number and a fingerprint of the list (see `print`),
//              so a result counts for whatever round or custom quiz asks just those items, and no longer once a
//              round's items change. name: the round's label when it was played; of: the number of items;
//              points: map play (city quizzes)
//     custom   the player's own quizzes: [{ name, kind, ids }]
//     last     what was chosen last on the setup screen: { choice, kind, lang, map, topN, opts, sel: { <layer>: [ids] } }
//     paint    a town-name quiz's results from before it was a map quiz: { best: { <round>: drawings accepted }, choice },
//              taken into `best` as its page opens (paintIn)
//     changed  when `stars` and `custom` last changed here: { stars, custom } (times), and
//     cleared  when the stack was last removed: what a merge with the online copy goes by (see sync.js)
//     gone     the page is no more and another page's record took this one in: { to: <that quiz id>, at: when }; the
//              record is then this mark alone (see takeIn)
//   geoquizzes.settings         { easy, known, limit: the review clock's three times in seconds; perReview, perDay: the most
//                                 cards in one review and in one day; sound: false once answers are no longer said
//                                 aloud (see engine/formats/index.js); listOpen: true once a quiz's list of answers
//                                 to pick from is opened (it starts folded; see engine/modes/typed.js); panelSmall: the quiz page's panel minimized
//                                 (true) or not (false) while playing, once chosen (see engine/app/app.js); the review schedule (see srs.js): scheduler
//                                 ("fsrs" or "sm2"), retention, steps, missStep, kept, firstInterval, ease, unsure, longest;
//                                 perMap: false where "Cards per map" is off (a question's cards on several maps are
//                                 one, see srs.js); preview: false once a quiz page's Show preview is turned off (see
//                                 engine/screens/setup.js); catchUp: false once "Re-learn rusty cards" is turned off, gentle: true
//                                 once "Gentle review" is turned on, rustyAfter: the days past its due date after which a card is rusty (all
//                                 srs.js); stackStats, stackHeat: true once the review page's Stack shows a summary of
//                                 its Stats, and the heatmap (see stats.js); retentionView: "all" once Stats shows retention of all cards; dailyGoalOn, dailyGoal: "Daily goal" on, and
//                                 its cards a day; sets, setSize: "Sets" on, and the questions in one (engine/app/review.js); open: the folders open in "All quizzes"; changed: when any but `open` last
//                                 changed here (a time, for the online copy) }
//   geoquizzes.review           { day: { date, reviewed }: cards reviewed today; run: a review in progress; practice: a practice over
//                                 several quizzes in progress (both srs.js); goalTold: the day the daily goal was last
//                                 told reached (srs.js goalTold) }
//   geoquizzes.sync             the online copy, if the player named one (see sync.js): its link and what was seen
//                                 of it. It belongs to this browser: no data file holds it, and none replaces it.
//   geoquizzes.maps             the player's own Google Maps key, if they named one (see gmaps.js): { key, session,
//                                 expiry, bare: { session, expiry } (the bare map's), unofficial: true where the box
//                                 "Google Maps (unofficial)" is ticked, at, fault }. It too belongs to this browser
//                                 alone: the online copy does not take it, no data file holds it, and none replaces it.
//   geoquizzes.answers          answers given as a page closed, not yet in the answer log: the next page to open
//                                 writes them there. The log itself, every answer given in a quiz, is in IndexedDB
//                                 (assets/js/answers.js says how); the online copy takes it in chunks (sync.js).
//
// The data file of the review page ("Your data") is these entries as they are, and the answer log's chunks:
//   { app: "geo-quizzes", version: 2, saved, settings, review, quizzes: { <quiz id>: record }, older, answers }
// Put back, the file's entries take the place of these, and its chunks join the log (each the longer of two copies:
// see answers.js), so no answer is lost or counted twice.
//
// Before, the same things lay in many small entries: stars, cards and settings under other "geoquizzes." names, and a
// quiz's results and choices under a short name of its own ("idregions.best.…"). Entries of the first kind are
// carried over when this file loads; those of the second by their quiz page when it next opens (`adopt`), since only
// the page knows its short name. Until then they are the `older` part of a data file, so nothing is left behind.
const STORE = (() => {
  const P = 'geoquizzes.', QUIZ = P + 'quiz.', SETTINGS = P + 'settings', REVIEW = P + 'review', SYNC = P + 'sync', MAPS = P + 'maps', SPILL = P + 'answers';
  const keys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch (e) {} return out; };
  const parse = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const drop = key => { try { localStorage.removeItem(key); } catch (e) {} };
  const get = key => { const v = parse(key); return v && typeof v === 'object' ? v : {}; };
  const put = (key, v) => { try { if (Object.keys(v).length) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch (e) {} };
  // An entry is read, changed and written in one go, so two tabs on the same quiz do not undo each other's parts.
  // Every change is told to whoever listens: sync.js, which sends it to the online copy.
  let heard = null;
  const told = () => { if (heard) heard(); };
  const change = (key, f) => { const v = get(key); f(v); put(key, v); if (key !== SYNC && key !== MAPS) told(); };
  const now = () => time(Date.now());

  // A record is written with its parts in one order, and a best result's too, so the entries read alike.
  const PARTS = ['title', 'layers', 'stars', 'cards', 'best', 'custom', 'last', 'paint', 'changed', 'cleared'];
  const WHOLE = ['stars', 'custom']; // the parts a merge takes as a whole, from where they changed last
  function tidy(r) {
    const out = {};
    for (const k of PARTS) if (k in r) out[k] = r[k];
    for (const k in r) if (!(k in out)) out[k] = r[k];
    if (out.best) for (const [k, b] of Object.entries(out.best)) out.best[k] = { ...(b.name ? { name: b.name } : {}), of: b.of, score: b.score, ms: b.ms, ...(b.points != null ? { points: b.points } : {}) };
    return out;
  }
  const quiz = id => get(QUIZ + id);
  // A change to a record notes what a merge goes by: when a part taken as a whole changed, when the stack went.
  function setQuiz(id, f) {
    const r = quiz(id), was = WHOLE.map(k => JSON.stringify(r[k])), stack = !!r.cards;
    f(r);
    WHOLE.forEach((k, i) => { if (JSON.stringify(r[k]) !== was[i]) (r.changed ||= {})[k] = now(); });
    if (stack && !r.cards) r.cleared = now();
    put(QUIZ + id, tidy(r)); told();
  }
  const quizIds = () => keys().filter(k => k.startsWith(QUIZ) && !k.startsWith(QUIZ + '_log.')).map(k => k.slice(QUIZ.length)).sort(); // (not the answer log's chunks, see answers.js)
  const settings = () => get(SETTINGS);
  const setSettings = f => change(SETTINGS, s => { const was = JSON.stringify({ ...s, open: 0 }); f(s); if (JSON.stringify({ ...s, open: 0 }) !== was) s.changed = now(); });
  const review = () => get(REVIEW), setReview = f => change(REVIEW, f);

  // A set of items as "<their number>-<fingerprint>": the fingerprint is a short hash (FNV-1a) of the sorted list.
  function print(ids) {
    const s = [...ids].sort().join(',');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return `${ids.length}-${(h >>> 0).toString(36)}`;
  }

  // Times are kept as text ("2026-10-07T14:03:12.869Z"); the code counts in milliseconds.
  const time = ms => (Number.isFinite(ms) ? new Date(ms).toISOString() : ms), ms = t => (typeof t === 'string' ? Date.parse(t) : t);
  // A review card as kept, and as srs.js works with it: { d: due, l: last, i: interval, e: ease, st: stability, df: difficulty, n: misses, s: step, x: missing, m: map, b: back, p: played }.
  const memory = (c, st, df, as) => (c[st] != null && c[df] != null ? { [as[0]]: c[st], [as[1]]: c[df] } : {});
  const cardOut = c => ({ due: time(c.d), last: time(c.l), interval: c.i, ease: c.e, ...memory(c, 'st', 'df', ['stability', 'difficulty']), misses: c.n || 0, ...(c.s ? { step: c.s } : {}), ...(c.x ? { missing: true } : {}), ...(c.m ? { map: c.m } : {}), ...(c.b ? { back: c.b } : {}), ...(c.p ? { played: time(c.p) } : {}), ...(c.w ? { relearned: time(c.w) } : {}), ...(c.r ? { rusty: time(c.r) } : {}) });
  const cardIn = c => ({ d: ms(c.due), i: c.interval, e: c.ease, ...memory(c, 'stability', 'difficulty', ['st', 'df']), l: ms(c.last), n: c.misses || 0, ...(c.step ? { s: c.step } : {}), ...(c.missing ? { x: 1 } : {}), ...(c.map ? { m: c.map } : {}), ...(c.back ? { b: c.back } : {}), ...(c.played ? { p: ms(c.played) } : {}), ...(c.relearned ? { w: ms(c.relearned) } : {}), ...(c.rusty ? { r: ms(c.rusty) } : {}) });
  // A best result as kept, and as the quiz engine works with it: { s: score, t: time in ms, p: points }.
  const bestOut = (b, of, name) => ({ ...(name ? { name } : {}), of, score: b.s, ms: Math.round(b.t), ...(b.p != null ? { points: b.p } : {}) });
  const bestIn = b => (b ? { s: b.score, t: b.ms, p: b.points } : null);

  // A record's cards under the keys they have now. A card is a question on one map, '<kind>@<look>|<item>' (see
  // srs.js); one kept from before under '<kind>|<item>' that says its map goes under the key of that map (where a
  // card of the same question on the same map is there already, the two are one card: the one answered last stays).
  // One that doesn't say its map stays as it is until the player sorts it onto a map (the review page, see
  // SRS.sort). Cards the player moves, sorting them or converting them to another map (SRS.convert), leave their
  // key in the record's `moved` ({ <key>: { to, at } }, kept on every browser through the online copy): a copy under
  // that key answered no later than the move, from a browser that hasn't seen it, is left out, as it is the card
  // moved; one answered since (learned again on that map) stays. The key a question's cards became one under (SRS.join)
  // also says when that card was last answered (`last`): another copy under it answered no later than that is one of
  // the cards it was made of, and is left out too. No other card is ever left out. (A move of the first version is a
  // look alone, for an old key: a copy of it without its map is left out.)
  function cardKeys(cards, moved = {}) {
    const out = { ...cards };
    for (const k of Object.keys(out)) {
      const bar = k.indexOf('|'), c = out[k], t = moved[k], old = k.lastIndexOf('@', bar) < 0;
      if (t && (typeof t === 'string' ? old && !c.map : (ms(c.last) || 0) <= (ms(t.at) || 0) && (t.to || (t.last != null && ms(c.last) !== ms(t.last))))) { delete out[k]; continue; }
      if (!old || !c.map) continue;
      delete out[k];
      const key = k.slice(0, bar) + '@' + c.map + (c.back ? '+' + c.back : '') + k.slice(bar);
      if (!out[key] || (ms(out[key].last) || 0) < (ms(c.last) || 0)) out[key] = c;
    }
    return out;
  }

  /* ---------- entries of the layout before ---------- */
  const OLD_NAMES = ['choice', 'kind', 'lang', 'map', 'topN', 'opts'];
  const OLD = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)?\.(?:choice|kind|lang|map|opts|saved|topN|sel|sel\..+|best\..+)$/;
  const isOld = key => OLD.test(key) || (key.startsWith(P) && !key.startsWith(QUIZ) && key !== SETTINGS && key !== REVIEW && key !== SYNC && key !== MAPS && key !== SPILL);
  // Those under "geoquizzes.": stars, cards, drawings, settings, the review's state.
  function carryOver() {
    for (const key of keys()) {
      if (!key.startsWith(P) || key.startsWith(QUIZ) || key === SETTINGS || key === REVIEW || key === SYNC || key === MAPS || key === SPILL) continue;
      const name = key.slice(P.length), v = parse(key) || {};
      if (name.startsWith('rating.')) { if (Array.isArray(v.levels)) setQuiz(name.slice(7), r => { r.stars = v.levels; }); }
      else if (name.startsWith('srs.deck.')) setQuiz(name.slice(9), r => { if (v.t) r.title = v.t; r.cards = Object.fromEntries(Object.entries(v.c || {}).map(([k, c]) => [k, cardOut(c)])); });
      else if (name.startsWith('paint.')) setQuiz(name.slice(6), r => { r.paint = v; });
      else if (name === 'srs.opts') setSettings(s => { for (const [from, to] of [['fast', 'known'], ['limit', 'limit'], ['round', 'perReview'], ['day', 'perDay']]) if (v[from] != null) s[to] = v[from]; });
      else if (name === 'open') { if (Array.isArray(v)) setSettings(s => { s.open = v; }); }
      else if (name === 'srs.day') { if (v.d != null) setReview(r => { r.day = { date: time(v.d), reviewed: v.n }; }); }
      else if (name === 'srs.run') setReview(r => { r.run = v; });
      else continue; // not one of ours: left alone
      drop(key);
    }
  }
  // Those under a quiz's short name `key`, taken into the record of its page `id`. `kinds` are the page's layers,
  // the first one being where a selection saved without a layer belongs; another page on the same short name keeps
  // what is of its own layers.
  function adopt(id, key, kinds) {
    const pre = key + '.', old = keys().filter(k => k.startsWith(pre) && OLD.test(k));
    if (!old.length) return;
    setQuiz(id, r => {
      for (const k of old) {
        const name = k.slice(pre.length), v = parse(k), best = name.match(/^best\.([^.]+)\.([^.]+)\.(.*)$/);
        if (best) {
          if (!kinds.includes(best[1])) continue;
          const ids = best[3].split(',');
          if (v) (r.best ||= {})[`${best[1]}/${best[2]}/${print(ids)}`] = bestOut(v, ids.length);
        } else if (name === 'saved') {
          const all = Array.isArray(v) ? v : [], mine = all.filter(q => kinds.includes(q.kind)), rest = all.filter(q => !kinds.includes(q.kind));
          if (mine.length) r.custom = [...(r.custom || []), ...mine];
          if (rest.length) { try { localStorage.setItem(k, JSON.stringify(rest)); } catch (e) {} continue; }
        } else if (name === 'sel' || name.startsWith('sel.')) {
          const kind = name === 'sel' ? kinds[0] : name.slice(4), sel = ((r.last ||= {}).sel ||= {});
          if (!kinds.includes(kind)) continue;
          if (name !== 'sel' || !(kind in sel)) sel[kind] = v;
        } else if (OLD_NAMES.includes(name)) (r.last ||= {})[name] = v;
        else continue;
        drop(k);
      }
    });
  }

  /* ---------- records taken into others ---------- */
  // A page that is no more, whose record another page's takes in (TAKEN: { <its id>: [<that page's id>, the language
  // named there] }): its cards, best results, own quizzes, card names and moves, each under the layer it is there, and
  // merged as two copies are (sync.js: a card from where it was answered last, the better result); its layers' names
  // until that page writes its own. Its record is left as a mark alone (`gone`), which a merge keeps over any copy
  // (sync.js), so the online copy never brings it back. Done as this file loads, on every page, and once a data file
  // is put back; a record with more than the mark is taken in again.
  // 2026-10-21: the Reading pages (<country>-reading), now the Type mode of the city quiz's names in their script (its
  // layer 'local': names was local~type, names~<mode> local~<mode>).
  const TAKEN = Object.fromEntries(('oman=Arabic|bangladesh=Bangla|cambodia=Khmer|kazakhstan=Kazakh|bulgaria=Bulgarian|south-korea=Korean|sri-lanka=Sinhala & Tamil|'
    + 'thailand=Thai|russia=Russian|india=Local script|india-telugu=Telugu|india-kannada=Kannada|india-malayalam=Malayalam|india-gujarati=Gujarati|'
    + 'india-gurmukhi=Gurmukhi|india-odia=Odia|ukraine=Ukrainian|israel=Hebrew|taiwan=Chinese|serbia=Serbian|north-macedonia=Macedonian|cyprus=Greek|'
    + 'georgia=Georgian|kyrgyzstan=Kyrgyz|mongolia=Mongolian|tunisia=Arabic|bosnia-and-herzegovina=Cyrillic|laos=Lao|jordan=Arabic|lebanon=Arabic|'
    + 'qatar=Arabic|united-arab-emirates=Arabic|palestine=Arabic|bhutan=Dzongkha|nepal=Nepali|japan=Japanese|greece=Greek')
    .split('|').map(r => r.split('=')).map(([c, lang]) => [`${c}-reading`, [`${c}-cities`, lang]]));
  const MODE_NAMES = { type: 'Type', pairs: 'Pairs', pick: 'Pick', pickback: 'Pick back' };
  // (a round's better result, as sync.js has it)
  function better(a, b) {
    if (!a || !b) return a || b;
    const points = a.points != null || b.points != null, ahead = points ? (a.points || 0) - (b.points || 0) : a.score - b.score;
    const [won, lost] = ahead > 0 || (ahead === 0 && a.ms < b.ms) ? [a, b] : [b, a];
    return { ...won, score: Math.max(a.score, b.score), ...(won.name || lost.name ? { name: won.name || lost.name } : {}) };
  }
  // 2026-11-09: the town-name quizzes, painted on a page of their own until then, are map quizzes (Draw). A record's
  // `paint` results, the number of drawings accepted per round, become the best results of the rounds with the same
  // keys, on the quiz map (no time was kept), the better kept where one is there already; `paint` goes. rounds:
  // [{ key, best: the best's key, of, name }], from the page (engine/storage/index.js).
  function paintIn(id, rounds) {
    if (!quiz(id).paint) return;
    setQuiz(id, r => {
      const old = (r.paint && r.paint.best) || {};
      for (const q of rounds) if (old[q.key] != null) (r.best ||= {})[q.best] = better({ name: q.name, of: q.of, score: old[q.key] }, r.best[q.best]);
      delete r.paint;
    });
  }
  function takeIn() {
    for (const id of quizIds()) {
      const T = TAKEN[id], r = T ? quiz(id) : {};
      if (!T || Object.keys(r).every(k => k === 'gone')) continue;
      const [to, lang] = T, as = k => (k === 'names' ? 'local~type' : k.startsWith('names~') ? 'local' + k.slice(5) : k);
      const key = k => { const bar = k.indexOf('|'), at = k.indexOf('@'), end = at >= 0 && at < bar ? at : bar; return as(k.slice(0, end)) + k.slice(end); }; // ('<layer>[@<map>]|<item>')
      setQuiz(to, t => {
        const after = ms(t.cleared) || 0; // (none from before the stack there was removed)
        for (const [k, c] of Object.entries(r.cards || {})) {
          const there = (t.cards || {})[key(k)];
          if ((ms(c.last) || 0) > after && (!there || (ms(there.last) || 0) < (ms(c.last) || 0))) (t.cards ||= {})[key(k)] = c;
        }
        for (const [k, b] of Object.entries(r.best || {})) { const k2 = as(k.slice(0, k.indexOf('/'))) + k.slice(k.indexOf('/')); (t.best ||= {})[k2] = better(b, t.best[k2]); }
        for (const part of ['moved', 'called']) for (const [k, v] of Object.entries(r[part] || {})) (t[part] ||= {})[key(k)] ??= v;
        for (const k of Object.keys(r.layers || {})) { const mode = as(k).split('~')[1]; (t.layers ||= {})[as(k)] ??= mode ? `${lang} · ${MODE_NAMES[mode] || mode}` : lang; }
        const mine = (r.custom || []).map(q => ({ ...q, kind: as(q.kind).split('~')[0] })).filter(q => !(t.custom || []).some(p => JSON.stringify(p) === JSON.stringify(q)));
        if (mine.length) t.custom = [...(t.custom || []), ...mine];
      });
      put(QUIZ + id, { gone: { to, at: r.gone?.at || now() } }); told();
    }
  }

  /* ---------- the data file ---------- */
  function file() {
    const older = {};
    for (const key of keys().filter(isOld).sort()) older[key] = localStorage.getItem(key);
    return { app: 'geo-quizzes', version: 2, saved: new Date().toISOString(), settings: settings(), review: review(), quizzes: Object.fromEntries(quizIds().map(id => [id, quiz(id)])), older };
  }
  // Puts a data file in place of what is kept here. Entries of other pages on the same address are not touched.
  // Returns false for a file that is not one of ours.
  function restore(f) {
    const first = f?.app === 'geo-quizzes' && f.version === 1 && f.data && typeof f.data === 'object'; // the file format before
    if (!first && !(f?.app === 'geo-quizzes' && f.quizzes && typeof f.quizzes === 'object')) return false;
    for (const key of keys()) if ((key.startsWith(P) && key !== SYNC && key !== MAPS && key !== SPILL) || OLD.test(key)) drop(key);
    const raw = (entries, text) => { for (const [key, v] of Object.entries(entries || {})) if (isOld(key)) { try { localStorage.setItem(key, text ? v : JSON.stringify(v)); } catch (e) {} } };
    if (first) { raw(f.data, false); raw(f.raw, true); }
    else {
      raw(f.older, true);
      put(SETTINGS, f.settings && typeof f.settings === 'object' ? f.settings : {});
      put(REVIEW, f.review && typeof f.review === 'object' ? f.review : {});
      for (const [id, record] of Object.entries(f.quizzes)) if (record && typeof record === 'object') put(QUIZ + id, tidy(record));
    }
    carryOver(); takeIn();
    change(SYNC, s => { for (const k in s) if (k !== 'url') delete s[k]; }); // the online copy is compared anew
    return true;
  }

  /* ---------- the online copy ---------- */
  // What sync.js works with: its own entry; the entries it copies, by the name they have after "geoquizzes."
  // ("settings", "review", "quiz.<quiz id>"); one of them put in place as it is, which is not told as a change;
  // and `listen`, to be told of every other change.
  const sync = () => get(SYNC), setSync = f => change(SYNC, f);
  const maps = () => get(MAPS), setMaps = f => change(MAPS, f); // the player's Google Maps key (gmaps.js)
  const names = () => ['settings', 'review', ...quizIds().map(id => 'quiz.' + id)];
  const entry = name => get(P + name);
  const place = (name, v) => put(P + name, name.startsWith('quiz.') ? tidy(v) : v);
  const listen = f => { heard = f; };

  carryOver(); takeIn();
  return { cardKeys, quiz, setQuiz, quizIds, settings, setSettings, review, setReview, print, time, ms, cardOut, cardIn, bestOut, bestIn, adopt, paintIn, file, restore, sync, setSync, maps, setMaps, names, entry, place, listen };
})();
