// Game Night's globe: the satellite photos of Easy to Hard (EOX's cloudless mosaic of the Sentinel-2 photos of 2025,
// to zoom level 8, enlarged closer in) on a sphere, drawn by MapLibre GL JS (lib/, BSD-3-Clause). North stays up: a
// drag turns the globe, a pinch or the wheel zooms, and the globe keeps its size while it turns. The whole world's
// photos of the level the whole globe is seen at are loaded at the start (64, 432 KB), so that no part of the globe
// is ever empty, whichever way it is turned; the closer levels come as the view needs them. A page links
// lib/maplibre-gl.css and globe.css and imports this file:
//
//   const globe = createGlobe(element, { color, onPin, scale });
//                               color: the player's; onPin(point): the pin was set; scale: the size of the marks,
//                               names and lines (1 as a phone wants them, more for a TV seen from the sofa)
//   globe.ready                 a promise: the globe is drawn
//   globe.filled                a promise: the whole world's photos are there (true), or could not be loaded (false:
//                               the world's one coarse photo stays under the others)
//   globe.ask()                 a new place: the globe is cleared and whole in view, and a tap on it sets the pin
//   globe.pin                   the pin, { lat, lng }, or null
//   globe.lock()                the pin stays where it is (a tap sets none any more); gives the pin
//   globe.reveal({ answer, guesses, fit })
//                               the place and everyone's guesses, each with a line to the place, and the view on them:
//                               answer { lat, lng, name } (the name can be left out: the mark alone), guesses
//                               [{ lat, lng, name, color, note, me }] (note: what follows the name, as
//                               "1,240 km · 81"; me: the player's own, drawn over the others),
//                               fit 'all' (the view takes every guess it can, as the TV wants it) or 'mine' (the
//                               place and the player's own guess)
//   globe.color(c)              the player's color from now on
//   globe.map                   MapLibre's map, for anything else
//   COLORS                      twelve colors for players, each clear on the photos and apart from the others
//
// A globe nobody guesses on (the TV's) is never asked: it only reveals. Points are { lat, lng } in degrees.
// Guesses on the far side of the globe are hidden, as their lines are from the globe's edge on, until the globe is
// turned to them.
import * as maplibregl from './lib/maplibre-gl.mjs';

const RAD = Math.PI / 180;
const SAT = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg';
const CREDIT = '© EOX · Copernicus Sentinel data 2025 · MapLibre';   // (EOxCloudless: CC BY-NC-SA 4.0, credit asked for)
const MAX_ZOOM = 9;            // level 8's photos four times enlarged, about as close as Easy to Hard's map goes
const WORLD_LEVEL = 3;         // the level whose photos of the whole world are loaded at the start: 8 × 8 of them
const FILL = 0.92;             // the whole globe takes this share of the element's shorter side
const START = { lat: 20, lng: 10 };
export const COLORS = ['#F2B705', '#FF5D5D', '#4DB8FF', '#C77DFF', '#FF9F45', '#5EE6A8', '#FF7AC8', '#FFFFFF', '#B4F03C', '#7C8CFF', '#FFD9A0', '#3DE0E0'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const vec = p => [Math.cos(p.lat * RAD) * Math.cos(p.lng * RAD), Math.cos(p.lat * RAD) * Math.sin(p.lng * RAD), Math.sin(p.lat * RAD)];
const point = v => ({ lat: Math.asin(clamp(v[2], -1, 1)) / RAD, lng: Math.atan2(v[1], v[0]) / RAD });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const between = (a, b) => Math.acos(clamp(dot(vec(a), vec(b)), -1, 1));   // the angle between two points, in radians

// The great circle from a to b, as points of the unit sphere in steps of 1 degree at most.
function arc(a, b) {
  const A = vec(a), B = vec(b), w = Math.acos(clamp(dot(A, B), -1, 1));
  if (w < 1e-6 || w > Math.PI - 1e-6) return [];
  const n = Math.max(1, Math.ceil(w / RAD)), out = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.sin((1 - i / n) * w) / Math.sin(w), u = Math.sin(i / n * w) / Math.sin(w);
    out.push([A[0] * s + B[0] * u, A[1] * s + B[1] * u, A[2] * s + B[2] * u]);
  }
  return out;
}

export function createGlobe(el, opts = {}) {
  el.classList.add('gn-globe');
  const scale = opts.scale || 1;
  el.style.setProperty('--gn-scale', scale);
  let color = opts.color || '#F2B705', state = 'idle', pin = null, pinMark = null, marks = [], names = [], routes = [], target = null;

  // The camera looks at the globe's nearest point from `far` pixels away, so a globe of radius R shows as a disc of
  // radius far · R / √(far² + 2 · far · R); R is 512 · 2^zoom / 2π at the equator, and MapLibre holds it there at
  // every latitude (its lowest zoom is meant at the equator, and it lowers the zoom towards the poles by itself).
  const far = () => el.clientHeight / 2 / Math.tan(map.getVerticalFieldOfView() * RAD / 2);
  const radiusFor = disc => { const d = far(); return (disc * disc + disc * Math.hypot(disc, d)) / d; };   // the R that shows as that disc
  const zoomFor = (R, lat) => Math.log2(R * 2 * Math.PI * Math.cos(lat * RAD) / 512);
  const whole = () => radiusFor(Math.min(el.clientWidth, el.clientHeight) / 2 * FILL);
  const TILE = (window.devicePixelRatio || 1) >= 2 ? 128 : 256;   // (a sharp screen takes the photos one level deeper, each at half its size)

  const map = new maplibregl.Map({
    container: el,
    style: {
      version: 8,
      projection: { type: 'globe' },
      sources: {
        far: { type: 'raster', tiles: [SAT], tileSize: 256, minzoom: 0, maxzoom: 0 },   // the world in its one photo of level 0: there at once
        sat: { type: 'raster', tiles: [SAT], tileSize: TILE, minzoom: 0, maxzoom: 8 },
      },
      layers: [
        { id: 'far', type: 'raster', source: 'far', paint: { 'raster-fade-duration': 0 } },
        { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 150 } },
      ],
      sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 4, 0.6, 6, 0] },
    },
    center: [START.lng, START.lat], zoom: 1, minZoom: -2, maxZoom: MAX_ZOOM, maxPitch: 0,
    attributionControl: false, dragRotate: false, touchPitch: false, pitchWithRotate: false, rollEnabled: false,
    doubleClickZoom: false, clickTolerance: 6, refreshExpiredTiles: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  const credit = document.createElement('div');
  credit.className = 'gn-credit'; credit.textContent = CREDIT;
  el.append(credit);

  // The whole globe is the farthest view; it starts there, and is back there when the element changes its size.
  let fitted = false;
  function fit() {
    if (!el.clientWidth || !el.clientHeight) return;
    const least = zoomFor(whole(), 0);
    map.setMinZoom(clamp(least, -2, MAX_ZOOM));
    if (!fitted) { fitted = true; map.jumpTo({ zoom: zoomFor(whole(), map.getCenter().lat) }); }
  }
  fit();
  map.on('resize', fit);

  // MapLibre takes the photos' level from the zoom at the middle of the view, and lowers that zoom towards the poles
  // to hold the globe's size: with the middle far north, the lands south of it that are still in view would come a
  // level or two too coarse. So the photos are told to be smaller there, by as much as gives the lands within 50
  // degrees of the middle (closer in: within the view) the level they would have in the middle.
  const radius = () => 512 * 2 ** map.getZoom() / (2 * Math.PI * Math.cos(map.getCenter().lat * RAD));   // the globe's, in pixels
  function detail() {
    const source = map.getSource('sat');
    if (!source) return;
    const lat = Math.abs(map.getCenter().lat);
    const seen = Math.min(50, Math.asin(Math.min(1, Math.hypot(el.clientWidth, el.clientHeight) / 2 / radius())) / RAD);
    source.tileSize = TILE * Math.cos(lat * RAD) / Math.cos(Math.max(0, lat - seen) * RAD);
  }
  map.on('move', detail);

  const ready = new Promise(done => map.once('load', () => { fit(); done(); }));

  // The whole world at level 3: its 64 photos, joined into one picture, which lies under the photos as the one tile
  // of a level 0 of its own. MapLibre loads a tile when it comes into view; this one is always in view, so the far
  // side of the globe is there before it is turned to. A photo that does not come is asked for three times; without
  // all 64 there is no joined picture (no world with holes): the one photo of level 0 stays.
  async function world() {
    const n = 2 ** WORLD_LEVEL, canvas = document.createElement('canvas'), cx = canvas.getContext('2d');
    canvas.width = canvas.height = 256 * n;
    const photo = async (x, y) => {
      for (let tries = 1; ; tries++) {
        try {
          // (fetched, not through an <img>: MapLibre loads the same photos through <img>s at the same time, and
          // Safari then refuses some of MapLibre's as "bad image data")
          const answer = await fetch(SAT.replace('{z}', WORLD_LEVEL).replace('{y}', y).replace('{x}', x));
          if (!answer.ok) throw new Error(answer.status);
          const img = await createImageBitmap(await answer.blob());
          cx.drawImage(img, x * 256, y * 256, 256, 256);
          if (img.close) img.close();
          return;
        } catch (e) { if (tries === 3) throw new Error(`photo ${WORLD_LEVEL}/${y}/${x} did not load`); await new Promise(go => setTimeout(go, 500 * tries)); }
      }
    };
    await Promise.all(Array.from({ length: n * n }, (_, i) => photo(i % n, Math.floor(i / n))));
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.92));
    if (!blob) throw new Error('the joined picture could not be made');
    return URL.createObjectURL(blob);
  }
  const filled = Promise.all([world(), ready]).then(([url]) => {
    map.addSource('world', { type: 'raster', tiles: [url], tileSize: 256, minzoom: 0, maxzoom: 0 });
    map.addLayer({ id: 'world', type: 'raster', source: 'world', paint: { 'raster-fade-duration': 0 } }, 'sat');
    return new Promise(done => { const there = () => { if (map.isSourceLoaded('world')) { map.off('sourcedata', there); done(true); } }; map.on('sourcedata', there); there(); });
  }).catch(e => { console.warn('Globe: the whole world\'s photos were not loaded: ' + e.message); return false; });

  // A mark on the globe: a dot in its color, and its name over it (with what follows the name).
  function mark(cls, p, c, name, note, z) {
    const m = document.createElement('div');
    m.className = 'gn-mark ' + cls; m.style.setProperty('--c', c); m.style.zIndex = z;
    m.append(document.createElement('i'));
    const marker = new maplibregl.Marker({ element: m, anchor: 'center', opacityWhenCovered: '0' }).setLngLat([p.lng, p.lat]).addTo(map);
    if (name) {
      const s = document.createElement('span'); s.textContent = name;
      if (note) { const n = document.createElement('small'); n.textContent = note; s.append(n); }
      m.append(s);
      names.push({ at: p, label: s, z });
    }
    return marker;
  }
  // The names, each over its dot: kept inside the element, and one that would lie on another or on the place's mark
  // (the place's first, then the player's own, then the others as given) moved up past it. Those behind the globe
  // are hidden with their dots.
  function place() {
    if (!names.length) return;
    const W = el.clientWidth, R = radius(), edge = R / (R + far()), mid = vec({ lat: map.getCenter().lat, lng: map.getCenter().lng }), set = [];
    if (target && dot(vec(target), mid) >= edge) { const a = map.project([target.lng, target.lat]), r = 11 * scale; set.push({ x0: a.x - r, x1: a.x + r, y0: a.y - r, y1: a.y + r }); }
    for (const n of names) {
      if (dot(vec(n.at), mid) < edge) continue;
      const w = n.w ||= n.label.offsetWidth, h = n.h ||= n.label.offsetHeight, gap = n.gap ||= parseFloat(getComputedStyle(n.label).bottom) || 13;
      const dotAt = map.project([n.at.lng, n.at.lat]), off = dotAt.x < -12 || dotAt.x > W + 12;   // (its dot beside the element: no name at the edge for it)
      n.label.style.visibility = off ? 'hidden' : '';
      if (off) continue;
      const x = clamp(dotAt.x, w / 2 + 6, Math.max(w / 2 + 6, W - w / 2 - 6));
      let y = dotAt.y - gap - h;
      for (let i = 0; i < 12; i++) {
        const on = set.find(r => x - w / 2 < r.x1 + 3 && x + w / 2 > r.x0 - 3 && y < r.y1 + 3 && y + h > r.y0 - 3);
        if (!on) break;
        y = on.y0 - h - 4;
      }
      set.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h });
      n.label.style.transform = `translate(${(x - w / 2 - dotAt.x).toFixed(1)}px,${(y - (dotAt.y - gap - h)).toFixed(1)}px)`;
    }
  }
  if (document.fonts) document.fonts.ready.then(() => { for (const n of names) n.w = n.h = 0; place(); });   // (the names' widths in their own font)

  // The lines from the guesses to the place, drawn over the globe and under the marks at every move of it (MapLibre's
  // own lines end at Web Mercator's edge, 5 degrees short of the poles, which a line from Chicago to Novosibirsk
  // crosses). Each is drawn as far as the globe's edge: the part behind the globe is left out.
  const ink = document.createElement('canvas'), pen = ink.getContext('2d');
  ink.className = 'gn-lines';
  map.getCanvasContainer().append(ink);
  function draw() {
    const w = el.clientWidth, h = el.clientHeight, dpr = window.devicePixelRatio || 1;
    if (ink.width !== Math.round(w * dpr) || ink.height !== Math.round(h * dpr)) { ink.width = Math.round(w * dpr); ink.height = Math.round(h * dpr); }
    pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.clearRect(0, 0, w, h);
    if (!routes.length) return;
    const R = radius(), edge = R / (R + far()) + 1e-4, mid = vec({ lat: map.getCenter().lat, lng: map.getCenter().lng });
    const paths = routes.map(r => {
      const path = new Path2D();
      const to = (v, start) => { const p = point(v), at = map.project([p.lng, p.lat]); if (start) path.moveTo(at.x, at.y); else path.lineTo(at.x, at.y); };
      const cut = (a, b, da, db) => { const t = da / (da - db), v = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], l = Math.hypot(...v); return v.map(c => c / l); };   // where a step meets the globe's edge
      let down = false;
      for (let i = 0; i < r.points.length; i++) {
        const v = r.points[i], d = dot(v, mid) - edge, u = r.points[i - 1], du = i ? dot(u, mid) - edge : -1;
        if (d >= 0) { if (!down && i) to(cut(u, v, du, d), true); to(v, !down && !i); down = true; }
        else { if (down) to(cut(u, v, du, d), false); down = false; }
      }
      return path;
    });
    pen.lineCap = pen.lineJoin = 'round';
    pen.strokeStyle = 'rgba(6,18,28,.6)'; pen.lineWidth = 5 * scale;
    for (const path of paths) pen.stroke(path);
    pen.lineWidth = 2.5 * scale;
    paths.forEach((path, i) => { pen.strokeStyle = routes[i].color; pen.stroke(path); });
  }
  map.on('move', () => { draw(); place(); });
  map.on('resize', () => { draw(); place(); });

  function clear() {
    for (const m of marks) m.remove();
    marks = []; names = []; routes = []; target = null;
    if (pinMark) pinMark.remove();
    pinMark = null; pin = null;
    draw();
  }

  // A tap sets the pin while a place is asked; one beside the globe sets none (MapLibre gives the globe's edge for
  // it, which lies somewhere else on the screen).
  map.on('click', e => {
    if (state !== 'ask') return;
    const back = map.project(e.lngLat);
    if (Math.hypot(back.x - e.point.x, back.y - e.point.y) > 2) return;
    const p = e.lngLat.wrap();
    pin = { lat: p.lat, lng: p.lng };
    if (pinMark) pinMark.setLngLat([pin.lng, pin.lat]); else pinMark = mark('gn-pin', pin, color, '', '', 2);
    if (opts.onPin) opts.onPin({ ...pin });
  });

  // The view on a set of points: turned to their middle (the place itself where that has no middle), and as close
  // as shows them all within `share` of the element's shorter half; never closer than `near` (a zoom, at the equator's
  // measure) nor farther than the whole globe, on which a point beyond 72 degrees from the middle is at the edge or behind it.
  function view(points, around, share, near) {
    const sum = points.map(vec).reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0]), len = Math.hypot(...sum);
    const mid = len > 0.2 * points.length ? point(sum.map(c => c / len)) : around;
    const w = Math.min(72 * RAD, Math.max(...points.map(p => between(mid, p)), 0.002)), d = far();
    const reach = Math.min(el.clientWidth, el.clientHeight) / 2 * share;
    // a point w from the middle shows far · R · sin w / (far + R · (1 − cos w)) from the element's middle
    const R = clamp(reach * d / (d * Math.sin(w) - reach * (1 - Math.cos(w))), whole(), 512 * 2 ** near / (2 * Math.PI));
    return { center: [mid.lng, mid.lat], zoom: Math.min(MAX_ZOOM, zoomFor(R, mid.lat)) };
  }

  const globe = {
    map, ready, filled,
    get pin() { return pin ? { ...pin } : null; },
    color(c) { color = c; if (pinMark) pinMark.getElement().style.setProperty('--c', c); },
    ask() {
      clear(); state = 'ask'; el.classList.add('asking');
      map.easeTo({ zoom: zoomFor(whole(), map.getCenter().lat), duration: 700, essential: true });
    },
    lock() {
      if (state === 'ask') { state = 'locked'; el.classList.remove('asking'); if (pinMark) pinMark.getElement().classList.add('locked'); }
      return globe.pin;
    },
    reveal({ answer, guesses = [], fit: which = 'all' }) {
      clear(); state = 'shown'; el.classList.remove('asking');
      const shown = guesses.filter(g => g && Number.isFinite(g.lat) && Number.isFinite(g.lng));
      routes = shown.map(g => ({ color: g.color || color, points: arc(g, answer) }));
      target = { lat: answer.lat, lng: answer.lng };
      marks.push(mark('gn-answer', answer, '#1E8757', answer.name || '', '', 3));
      for (const g of [...shown.filter(g => g.me), ...shown.filter(g => !g.me)]) marks.push(mark('gn-guess' + (g.me ? ' me' : ''), g, g.color || color, g.name || '', g.note || '', g.me ? 2 : 1));
      draw(); place();
      const mine = shown.filter(g => g.me), framed = which === 'mine' && mine.length ? mine : shown;
      map.flyTo({ ...view([answer, ...framed], answer, 0.72, 6), duration: 1600, essential: true });
    },
  };
  return globe;
}
