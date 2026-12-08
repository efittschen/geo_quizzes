// The App: the view on screen and who gets the map's taps in it, the page's buttons and keys, what the page's link asks
// for, the review (review.js, once srs.js is there).
//
//   view       shows                                   the map's taps go to
//   setup      the rounds and choices (Start)           Setup: a custom quiz made by tapping
//   play       the question, the answer mode            the answer mode in use
//   done       the results                              nobody
//   explore    an area and what is asked of it; My stats   Explore, or My stats (the area under the tap, exact)
//   warm       a group to re-learn, named on the map       the warm-up: what the area under the tap is (exact)
// Learn is a sheet over all of them.
//
//   const app = createApp(deps)
//   app.start()          the page opened: Setup (a practice from the review page: played at once)
//   app.show(view)

import { makeReview } from './review.js';

export function createApp({ quiz, model, map, game, modes, formats, screens, storage, root, words }) {
  const { $ } = screens.ui, { setup, explore, stats, learn, results } = screens;
  let view = 'setup', review = null, hold = { def: null };

  // The kind on the map: the one played, picked on the setup screen, or explored (My stats: the one it shows).
  const activeKind = () => (view === 'warm' ? warming.P0.kind : view === 'explore' ? model.kinds.byKey[stats.kind() || quiz.exploreKind] : view === 'setup' ? model.kinds.byKey[setup.kind()] : game.def.play.kind);
  // the kind drawn as its layout, with the options' looks: its colours (not where they would give the answer away),
  // every label (lettersLabel, while playing)
  function layout() {
    const K = activeKind(), o = setup.options();
    words.bring(K.key).catch(() => {}); // (the layer open: its words, so that Start does not wait for them)
    map.draw(view === 'play' || view === 'done' ? game.def.play.drawn : view === 'warm' ? warming.P0.drawn : K, { hints: o.hints, letters: o.letters && view === 'play', asking: view === 'play' });
  }
  setup.onMap = layout;
  setup.overview = round => explore.preview(round);
  // the item under the mouse outlined (a kind that picks areas: the area alone); in play not where the place asked is
  // outlined already, nor while drawing
  function hover(area) {
    const P = view === 'play' && game.def ? game.def.play : null;
    if (!area || (P && (P.format === 'outline' || P.mode === 'draw'))) return map.hover(area, null);
    const K = activeKind(), id = K.primary(area);
    map.hover(area, K.pickAll ? [area] : id ? K.areas[id] : null);
  }
  const RECEIVERS = {
    setup: { hover: (area, point) => { if (setup.previewed && explore.hover(area, point)) map.hover(null, null); else hover(area); }, tap: (area, point) => { if (setup.previewed) explore.tap(area, point); else if (area) setup.tap(area); } }, // (the round drawn as Explore's overview: its taps and hovers there)
    play: { hover, tap: (area, point, ok) => { if (game.mode && !game.rating) game.mode.tap(area, point, ok); } },
    done: { hover, tap() {} },
    warm: { hover, exact: true, tap: area => { if (area) warmTap(area); } },
    explore: { hover: (area, point) => { if (!stats.kind() && explore.hover(area, point)) map.hover(null, null); else hover(area); }, exact: true, tap: (area, point) => { if (stats.kind()) { if (area) stats.tap(area); } else explore.tap(area, point); } },
  };

  function show(id) {
    view = id;
    const P = game.def && game.def.play, playing = id === 'play' || id === 'done';
    // a way that answers without the map (a list, typing, four to pick from, a shape) has none while playing and on its
    // results: the panel takes the page (.nomap)
    $('app').classList.toggle('nomap', playing && !!P && ['list', 'listback', 'type', 'typeback', 'pick', 'pickback', 'shape'].includes(P.way));
    $('app').classList.toggle('naming', id === 'play' && !!P && P.way === 'name'); // (Name it: on a phone the answer under the field)
    if (id !== 'play') formats.hide();
    for (const x of ['setup', 'play', 'done', 'explore', 'warm']) $(x).hidden = x !== id;
    $('app').classList.toggle('playing', id !== 'setup');
    $('startbar').hidden = id !== 'setup';
    // the map picker: on the setup screen, and during a review (the map its cards are asked on)
    const picking = id === 'setup' || (id === 'play' && !!review && review.active());
    setup.bar.hidden = !picking;
    map.look('picking', id === 'setup');
    map.look('fade', playing); // (hint colours fade while playing and on the results: the answers' colours stand out)
    map.look('freeplay', id === 'play' && map.shown === 'free'); // (map play hides the dots still to be asked)
    $('app').classList.toggle('reviewing', !!review && review.active() && playing);
    if (id !== 'setup') setup.close();
    map.receive(RECEIVERS[id]);
    minPanel();
    layout();
  }

  // The panel minimized while playing (.mini, ../css/quiz-page.css: a card over the map), for a window that shares the
  // screen: its button beside End round, the choice kept (the settings' panelSmall). Not where the map isn't the
  // page's (a way without it, Cards) nor in Pairs, whose board is over the map. Until a choice is made, minimized on a
  // handheld's short screen on its side (the AYN Thor's top screen), not on an iPhone or iPad (-webkit-touch-callout:
  // Safari on iOS alone).
  const HANDHELD = '(min-width:761px) and (min-height:420px) and (max-height:720px) and (min-aspect-ratio:17/10) and (pointer:coarse)';
  const small = () => { const s = storage.settings().panelSmall; return s !== undefined ? s : matchMedia(HANDHELD).matches && !CSS.supports('-webkit-touch-callout', 'none'); };
  function minPanel() {
    const P = game.def && game.def.play, can = view === 'play' && !!P && !['pairs', 'cards'].includes(P.mode) && !$('app').classList.contains('nomap');
    const on = can && small(), b = $('minBtn'), name = on ? 'Show the panel' : 'Minimize the panel';
    $('app').classList.toggle('mini', on);
    b.hidden = !can; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', name); b.title = name;
  }
  $('minBtn').onclick = () => { const on = !small(); storage.keepSettings(s => { s.panelSmall = on; }); minPanel(); };

  // Re-learning a group (review.js): its places lit and named on the map they are asked on, a tap on one saying what it
  // is, as Explore does, until the group is practised (go) or the re-learning stopped (stop).
  let warming = null;
  function warm({ play: P0, ids, look, step, title, sub }, go, stop) {
    if (game.mode) game.mode.close();
    warming = { P0, ids };
    $('wStep').textContent = step; $('wTitle').textContent = title; $('wSub').textContent = sub;
    screens.ui.feedback($('wInfo'), '', '', []);
    map.use(look.map); show('warm'); map.back(look.back || 'quiz'); map.clear();
    const areas = ids.flatMap(id => P0.kind.areas[id]);
    map.dim(areas);
    for (const id of ids) map.label(P0.kind, id);
    if (!map.plain()) map.frameAreas(areas);
    const leave = then => () => { map.clearLabels(); warming = null; then(); };
    $('wGo').onclick = leave(go); $('wStop').onclick = leave(stop);
  }
  function warmTap(area) {
    const K = warming.P0.kind, id = K.primary(area), info = quiz.explore ? quiz.explore(area) : null;
    map.highlight([area]);
    if (info && info.title) screens.ui.feedback($('wInfo'), '', info.title, info.sub);
    else if (id != null) screens.ui.feedback($('wInfo'), '', screens.question.told(warming.P0, id), []);
  }

  // What a play waits for: the areas' own outlines where it takes them, its layer's words (and those of the layer it is
  // in another language of)
  const waitsFor = P => [...(map.wants(P) ? [map.outlines()] : []), ...[P.kind.key, P.kind.of].filter(key => key && model.kinds.byKey[key] && model.kinds.waiting(model.kinds.byKey[key])).map(words.bring)];
  function play(def) {
    hold.def = def;
    const go = () => game.play(def, modes.make(def.play, def.look.map), setup.options()), wait = waitsFor(def.play);
    if (!wait.length) return go();
    const start = $('startBtn'); start.disabled = true;
    Promise.all(wait).then(go, () => {}).finally(() => { start.disabled = false; });
  }
  game.on('start', () => show('play'));
  game.on('done', r => { results.show(r); show('done'); });
  function openSetup() {
    if (game.mode) game.mode.close();
    stats.close();
    show('setup');
    setup.open();
    layout();
  }
  // the view to go back to: the round's box (the street map alone stays where it is; all: the whole map)
  function frame(all) {
    const box = view === 'play' && game.def ? game.def.box : view === 'setup' ? setup.box() : null;
    if (map.plain()) { if (all) map.home(); return; }
    map.frame(box);
  }

  /* ---------- buttons and keys ---------- */
  $('startBtn').onclick = () => { const def = setup.choice(); if (def) play(def); };
  // (a group re-learned, review.js: Play again is all of it, after its Retry missed too, and no retry)
  const again = retry => { const g = hold.def.group; play({ ...hold.def, items: quiz.single ? quiz.single.draw() : g || hold.def.items, retry: !g && retry }); };
  $('restartBtn').onclick = () => again(hold.def.retry);
  $('againBtn').onclick = () => again(hold.def.retry);
  $('retryBtn').onclick = () => play({ ...hold.def, items: game.round.result().missed, retry: true });
  // (nothing answered: the setup; but a review or practice started elsewhere goes back there, see review.away)
  $('endBtn').onclick = () => { if (game.round.state.res.some(r => r !== undefined)) game.stop(); else if (!(review && review.away())) openSetup(); };
  $('menuBtn').onclick = openSetup;
  $('eBack').onclick = openSetup;
  // Explore (the button at the map's top left on the setup screen): every place on the map, a tap on one saying what it is
  $('exploreBtn').onclick = () => { words.bring(quiz.exploreKind).then(() => { enterExplore(); explore.open(setup.round()); }, () => {}); };
  function enterExplore() { if (game.mode) game.mode.close(); map.outlines().catch(() => {}); map.use(setup.look.map); map.clear(); show('explore'); }
  const openStats = key => words.bring(key).then(() => { enterExplore(); explore.hidePick(true); stats.open(key); }, () => {});
  stats.pick.onchange = () => openStats(stats.pick.value);
  $('eBack').addEventListener('click', () => { if (stats.kind()) stats.close(); explore.hidePick(false); });
  if ($('learnBtn')) $('learnBtn').onclick = () => map.outlines().then(learn.open, () => {});
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { if (learn.shown()) learn.close(); return; }
    if (e.target.closest && e.target.closest('dialog[open]')) return; // (a review's break: its own buttons)
    if (view === 'play' && game.mode && !(e.key === 'Enter' && e.target.tagName === 'BUTTON')) {
      if (e.key === ' ' && game.def.play.mode === 'draw') { e.preventDefault(); map.space(true); return; }
      game.mode.key(e);
      if (e.defaultPrevented) return;
    }
    if (e.key === '+' || e.key === '=') map.zoom(1.4); else if (e.key === '-') map.zoom(1 / 1.4); else if (e.key === '0') frame(true);
  });
  const spaceUp = () => map.space(false);
  document.addEventListener('keyup', e => { if (e.key === ' ' && map.spaceHeld()) { e.preventDefault(); spaceUp(); } });
  addEventListener('blur', spaceUp);

  /* ---------- the review ---------- */
  storage.schedule().then(SRS => {
    review = makeReview({ quiz, model, map, game, storage, screens, setup, play, root, srs: SRS, waitsFor, warm, openSetup });
    game.review = review.hooks;
    // a map picked during a review: for the rest of it, from the question on screen; the setup's choice stays
    setup.onPick = look => {
      if (!(view === 'play' && review.active())) return false;
      if (look.map) map.use(look.map, true);
      if (look.back) map.back(look.back);
      layout(); setup.pressLook({ map: map.shown, back: map.backShown });
      review.look(look);
      return true;
    };
    if (setup.practice && view === 'setup') $('startBtn').click(); // (Practice: at once, with its review counting)
  });

  return {
    show,
    start() { openSetup(); requestAnimationFrame(() => frame()); },
  };
}
