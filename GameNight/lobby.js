// Game Night's room and the seats in it, for the TV and the phones, over the line of net.js. A room is the tree
//
//   rooms/KXRT/made            when the TV made it (the keeper's clock, ms)
//   rooms/KXRT/players/<id>    { name, color, at }: a player's seat; color is the place in COLORS, at when they came
//   rooms/KXRT/here/<id>       true while that player's phone is on the line
//   rooms/KXRT/points/<id>     the player's points of the evening
//   rooms/KXRT/stage, pins     a game that is running (game.js)
//
// and its rules are: fifteen seats, one per color; no two players with one name (capitals aside); a name has at most
// twelve characters. A player's id is made on their phone and kept there, so a phone that comes back has its seat.
import { COLORS } from './colors.js';

export const SEATS = COLORS.length, NAME_MAX = 12;
const HOUR = 3600e3, KEEP = 12 * HOUR, STALE = 24 * HOUR;   // a TV goes on with its room for 12 h; after 24 h a code is free again
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';                     // (no vowels: four of them spell no word)
const MINE = 'gn-tv-room';                                  // the code of the room this TV made, in its browser's storage
const room = code => 'rooms/' + code;

export const tidy = name => [...String(name).replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
export const newId = () => 'p' + [...crypto.getRandomValues(new Uint32Array(2))].map(n => n.toString(36)).join('');

// The TV's room: the one this browser made before, if it is still there and under 12 hours old, else a new one under
// a code nobody holds (fresh: a new one in any case; the old one is removed, with everyone in it). Gives the code.
export async function openRoom(net, { fresh = false } = {}) {
  const old = localStorage.getItem(MINE);
  if (old && !fresh) { const made = await net.get(room(old) + '/made'); if (made && net.now() - made < KEEP) return old; }
  if (old) await net.set(room(old), null);
  for (let tries = 0; tries < 40; tries++) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), n => LETTERS[n % LETTERS.length]).join(''), now = net.now();
    const took = await net.change(room(code), r => (r && r.made && now - r.made < STALE ? undefined : { made: now }));
    if (took.done) { localStorage.setItem(MINE, code); return code; }
  }
  throw new Error('no free room code');
}

// The room as the lobby shows it, now and at every change: fn({ open, players }), players in the order they came, each
// { id, name, color, at, here, points }; open is false once the room is gone. Its four parts are watched each for
// itself (not the whole room: a game's pins and stage are not the lobby's to hear of), and fn is first called when
// all four have been heard of. Gives the function that ends the watching.
export function watchRoom(net, code, fn, fail) {
  const parts = ['made', 'players', 'here', 'points'], got = {};
  const tell = () => {
    if (parts.some(k => !(k in got))) return;
    if (!got.made) return fn({ open: false, players: [] });
    const players = Object.entries(got.players || {}).map(([id, p]) => ({ id, name: p.name, color: p.color, at: p.at, here: !!(got.here && got.here[id]), points: (got.points && got.points[id]) || 0 }));
    fn({ open: true, players: players.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)) });
  };
  const ends = parts.map(k => net.watch(`${room(code)}/${k}`, v => { got[k] = v; tell(); }, fail));
  return () => { for (const end of ends) end(); };
}

// The TV takes a player out: the seat, its color and its points are free again.
export const removePlayer = (net, code, id) => net.update(room(code), { ['players/' + id]: null, ['here/' + id]: null, ['points/' + id]: null });

// A phone's light on the TV: on now, off when the phone drops off the line.
const light = (net, code, id) => Promise.all([net.whenGone(`${room(code)}/here/${id}`, null), net.set(`${room(code)}/here/${id}`, true)]);

// A phone takes its seat, or changes the name or the color of the one it has. A promise: 'ok', or why not: 'closed'
// (no such room), 'full' (fifteen others are seated), 'name' (empty, or another player's), 'color' (another
// player's). Its light is on before the seat is there, so the TV never shows a new player as away.
export async function enter(net, code, id, name, color) {
  name = tidy(name);
  if (!name) return 'name';
  if (!(color >= 0 && color < SEATS)) return 'color';
  if (!(await net.get(room(code) + '/made'))) return 'closed';
  await light(net, code, id);
  const now = net.now();
  let why;
  // (The keeper may first hand over nothing, before it has looked: then the seat is written, refused, and this runs
  // again on what is there. So a refusal here is always one the keeper has seen.)
  const took = await net.change(room(code) + '/players', all => {
    all = all || {};
    const others = Object.keys(all).filter(k => k !== id).map(k => all[k]);
    why = !all[id] && others.length >= SEATS ? 'full' : others.some(p => same(p.name, name)) ? 'name' : others.some(p => p.color === color) ? 'color' : 'ok';
    return why === 'ok' ? { ...all, [id]: { name, color, at: all[id] ? all[id].at : now } } : undefined;
  });
  return took.done ? 'ok' : why;
}

// A seated phone keeps its light: on again whenever its line comes back after a drop. Gives the function that ends it.
export function attend(net, code, id) {
  return net.online(up => { if (up) light(net, code, id); });
}
