// Game Night's games on a phone: the phone shows what the TV wrote into the room's stage (game.js) and writes its
// own pin, nothing else. While a place is asked: its name (or its story, which lies over the globe until Globe is
// pressed), the clock, and the globe to set the pin on; Lock in holds the pin, and at the clock's end the pin counts
// as it stands. Told: the place and everyone's pins on the globe, and the player's own distance and points. Then the
// board. A page links play.css, lib/maplibre-gl.css, globe.css and reverse.css.
//
//   const player = createPlayer({ net, code, me, el });     el: the element the game fills; me: this phone's player;
//                                                           code(): the room's code (a phone can go on to another room)
//   player.show(stage)     the stage as it is now, at every change of it (stage.who has this player)
//   player.hide()          no game for this phone
//
// The globe (globe.js, with MapLibre) and the story's view (reverse.js) are loaded when the first game needs them.
import { COLORS, ink } from './colors.js';
import { pinsPath, note, own, num, board } from './game.js';

export function createPlayer({ net, code, me, el }) {
  el.classList.add('gp');
  el.innerHTML = `
    <div class="gp-globe"></div>
    <div class="gp-ui">
      <header><div class="gp-bar"><span class="gp-tag"></span><span class="gp-clock"></span></div><h2 class="gp-name"></h2></header>
      <div class="gp-mid"><div class="gp-story"></div><div class="gp-rows"></div></div>
      <footer><p class="gp-result"></p><div class="gp-keys"><button class="gp-flip" type="button">Globe</button><button class="gp-go" type="button" disabled>Lock in</button></div></footer>
    </div>`;
  const $ = c => el.querySelector('.gp-' + c);
  let stage = null;
  let at = '';           // which place and phase is shown: a stage that only repeats it changes nothing
  let globe = null, making = null, view = null, tick = 0;
  import('./globe.js').catch(() => {});   // (fetched ahead, so that the first place's globe is there sooner)
  let locked = false;    // the pin is locked in
  let over = false;      // the clock has run out here

  const myPin = () => `${pinsPath(code(), stage.i)}/${me}`;
  const color = () => COLORS[stage.who[me].color];
  function theGlobe() {
    making = making || import('./globe.js').then(m => {
      globe = m.createGlobe($('globe'), { color: color(), onPin: p => {
        if (!stage || stage.phase !== 'ask' || locked || over) return;
        $('go').disabled = false;
        net.set(myPin(), { lat: p.lat, lng: p.lng, locked: false });
      } });
      return globe.ready;
    });
    return making.then(() => globe);
  }
  // A story lies over the globe; Globe shows the globe, Story the story again.
  function sheet(open) { el.classList.toggle('sheet', open); $('flip').textContent = open ? 'Globe' : 'Story'; }
  $('flip').addEventListener('click', () => sheet(!el.classList.contains('sheet')));
  $('go').addEventListener('click', () => {
    if (!stage || stage.phase !== 'ask' || locked || over || !globe || !globe.pin) return;
    locked = true;
    const p = globe.lock();
    $('go').textContent = 'Locked'; $('go').disabled = true;
    net.set(myPin(), { lat: p.lat, lng: p.lng, locked: true });
  });

  async function ask() {
    const st = stage, here = at;
    locked = over = false;
    $('name').textContent = st.kind === 'places' ? st.ask.name : '';
    $('result').textContent = ''; $('go').textContent = 'Lock in'; $('go').disabled = true;
    const beat = () => {
      const left = st.ends - net.now();
      $('clock').textContent = Math.max(0, Math.ceil(left / 1000)); $('clock').classList.toggle('low', left < 10500);
      if (left <= 0 && !over) { over = true; if (globe) globe.lock(); $('go').disabled = true; if (!locked) $('go').textContent = 'Time'; }
    };
    tick = setInterval(beat, 200); beat();
    if (st.kind === 'stories') {
      view = view || (await import('./reverse.js')).storyView($('story'));
      if (at !== here) return;
      view.show(st.ask); sheet(true);
    } else sheet(false);
    const g = await theGlobe();
    if (at !== here) return;   // (the game went on meanwhile)
    g.color(color()); g.ask();
    if (over) g.lock();
    const was = await net.get(myPin());   // (after a reload in the middle: a pin locked before stays locked)
    if (at === here && was && was.locked) { locked = true; g.lock(); $('go').textContent = 'Locked'; $('go').disabled = true; }
  }
  async function told() {
    const st = stage, here = at, res = st.told.res;
    $('name').textContent = st.told.answer.name; $('clock').textContent = '';
    $('result').textContent = own(res[me] || {});
    sheet(false);
    const g = await theGlobe();
    if (at !== here) return;
    g.reveal({ answer: st.told.answer, fit: 'mine', guesses: Object.keys(res).filter(id => Number.isFinite(res[id].lat) && st.who[id]).map(id => ({ lat: res[id].lat, lng: res[id].lng, name: st.who[id].name, color: COLORS[st.who[id].color], note: note(res[id]), me: id === me })) });
  }
  function rows() {
    $('name').textContent = stage.phase === 'end' ? 'Final' : ''; $('clock').textContent = ''; $('result').textContent = '';
    sheet(false);
    $('rows').replaceChildren(...board(stage).map(r => {
      const row = document.createElement('div'); row.className = 'gp-row' + (r.id === me ? ' me' : '');
      const chip = Object.assign(document.createElement('b'), { textContent: r.name });
      chip.style.setProperty('--c', COLORS[r.color]); chip.style.setProperty('--ink', ink(COLORS[r.color]));
      row.append(Object.assign(document.createElement('i'), { textContent: r.rank }), chip,
        Object.assign(document.createElement('em'), { textContent: stage.phase === 'end' || r.plus == null ? '' : '+' + num(r.plus) }),
        Object.assign(document.createElement('strong'), { textContent: num(r.total) }));
      return row;
    }));
  }

  // The screen stays on during a game, where the browser can keep it on.
  const awake = () => { if (!el.hidden && document.visibilityState === 'visible' && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  document.addEventListener('visibilitychange', awake);

  return {
    show(st) {
      stage = st;
      const key = `${st.kind}:${st.i}:${st.phase}:${st.ends || ''}`;
      if (key === at && !el.hidden) return;
      at = key; clearInterval(tick);
      el.hidden = false; el.dataset.kind = st.kind; el.dataset.phase = st.phase;
      $('tag').textContent = st.phase === 'end' ? '' : `${st.i + 1}/${st.n} · ${st.tag}`;
      awake();
      Promise.resolve(({ ask, told, board: rows, end: rows })[st.phase]()).catch(e => { console.error(e); $('result').textContent = String((e && (e.code || e.message)) || 'error'); });
    },
    hide() { clearInterval(tick); at = ''; stage = null; el.hidden = true; },
  };
}
