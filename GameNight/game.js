// Game Night's games as the TV and the phones agree on them. The TV runs a game (host.js) and writes what everyone is
// to show into the room's tree; a phone shows it (play.js) and writes its own pin, nothing else.
//
//   rooms/KXRT/stage           nothing: the lobby. In a game:
//     kind                     'places' (the place's name is given) or 'stories' (a story about it)
//     n, i, tag                how many places the game has, which one this is (from 0), "Medium ×2"
//     phase                    'ask' (the phones set their pins), 'told' (the place and everyone's pins), 'board' (the
//                              points so far), 'end' (the game's last board)
//     ends                     in 'ask': when the guessing is over, by the keeper's clock (ms)
//     ask                      what the phones may know of the place: { name }, or { id, title, text }
//     who/<id>                 { name, color }: the players of this game (who came later waits in the lobby)
//     told                     from 'told' on: { answer { lat, lng, name }, res/<id> { lat, lng, km, base, mult, pts } }
//                              (res of a player without a pin: { pts: 0 })
//     totals/<id>              the game's points so far
//   rooms/KXRT/pins/<i>/<id>   a phone's pin on place i: { lat, lng, locked }
//
// A game has 1 to MOST places. They go from easy to hard as MapTap's five of a day do (×1 ×1 ×2 ×3 ×3), and a game of
// more than five starts from easy again after every fifth.
export const KINDS = { places: { name: 'Places', secs: 45 }, stories: { name: 'Stories', secs: 90 } };   // secs: the time to set the pin
export const MOST = 20;
export const stagePath = code => `rooms/${code}/stage`;
export const pinsPath = (code, i) => `rooms/${code}/pins/${i}`;

export const kmText = d => (d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en-US')) + ' km';
export const num = n => Math.round(n).toLocaleString('en-US');
// A player's result as it follows their name on the globe: "1,240 km · 81".
export const note = r => `${kmText(r.km)} · ${num(r.pts)}`;
// And as the player reads their own: "1,240 km · 27 × 3 = 81".
export const own = r => (Number.isFinite(r.km) ? `${kmText(r.km)} · ${r.mult > 1 ? `${r.base} × ${r.mult} = ` : ''}${num(r.pts)}` : 'No pin · 0');

// The board of a stage: its players by their points so far, the most first (equal points: equal rank, by name), each
// { id, name, color, plus (this place's points; null before the first is told), total, rank }.
export function board(stage) {
  const res = stage.told && stage.told.res || null, totals = stage.totals || {};
  const rows = Object.entries(stage.who || {}).map(([id, p]) => ({ id, name: p.name, color: p.color, plus: res ? (res[id] && res[id].pts) || 0 : null, total: totals[id] || 0 }));
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  rows.forEach((r, k) => { r.rank = k && rows[k - 1].total === r.total ? rows[k - 1].rank : k + 1; });
  return rows;
}
