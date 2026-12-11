// Game Night's line between the devices. The TV and the phones read and write one small tree of notes ("rooms/KXRT/
// players/…"), and whoever watches a place in it is told at once when it changes. The tree is kept by Firebase's
// Realtime Database (the project below, on its free plan; its rules let a room be read and written by whoever knows
// its four-letter code, and nothing else). This is the only file that knows about Firebase: Google's two scripts are
// loaded here, from Google, and the rest of Game Night sees only the eight functions below, so another keeper of the
// tree is another body for them.
//
//   const net = await connect();
//   net.now()                   the keeper's clock, in ms (the devices' own clocks differ)
//   net.get(path)               a promise: what is there now (null: nothing)
//   net.watch(path, fn, fail)   fn(value) now and at every change (fail(error): the keeper refused); gives the
//                               function that ends the watching
//   net.set(path, value)        writes it (null: removes it)
//   net.update(path, values)    several places under the path in one go: { 'players/p1': null, 'here/p1': null }
//   net.change(path, fn)        fn(value) gives what the place becomes, or undefined to leave it; it is written only
//                               if nobody wrote there meanwhile, else fn runs again on the newer value (so two phones
//                               can never both take one seat). A promise: { done, value }
//   net.whenGone(path, value)   what the place becomes when this device drops off the line
//   net.online(fn)              fn(true / false) now and whenever the line comes up or goes down; gives its end
//
// Paths are "a/b/c". A page opened with ?local in its address talks to net-local.js instead: the tree in the
// browser's own storage, shared by the tabs of one browser, with nothing leaving the computer (for trying things out).
const CONFIG = {
  apiKey: 'AIzaSyDphrE5YJF-YOv6zRviRAZEVTGq13mwSVU',
  authDomain: 'geonight-fc87b.firebaseapp.com',
  databaseURL: 'https://geonight-fc87b-default-rtdb.firebaseio.com',
  projectId: 'geonight-fc87b',
  storageBucket: 'geonight-fc87b.firebasestorage.app',
  messagingSenderId: '466255618771',
  appId: '1:466255618771:web:20673b8959b95a8432aa26',
};
const SCRIPTS = 'https://www.gstatic.com/firebasejs/13.4.0/';

export const LOCAL = new URLSearchParams(location.search).has('local');

export async function connect() {
  if (LOCAL) return (await import('./net-local.js')).connect();
  const [{ initializeApp }, F] = await Promise.all([import(SCRIPTS + 'firebase-app.js'), import(SCRIPTS + 'firebase-database.js')]);
  const db = F.getDatabase(initializeApp(CONFIG)), at = path => F.ref(db, path);
  let ahead = 0;   // the keeper's clock minus this device's
  F.onValue(at('.info/serverTimeOffset'), s => { ahead = s.val() || 0; });
  return {
    now: () => Date.now() + ahead,
    get: async path => (await F.get(at(path))).val(),
    watch: (path, fn, fail) => F.onValue(at(path), s => fn(s.val()), fail),
    set: (path, value) => F.set(at(path), value),
    update: (path, values) => F.update(at(path), values),
    // (applyLocally false: the watchers of the place hear of the change once the keeper has taken it, not of a try
    // the keeper then refuses, which would show a phone its seat for a moment and take it away again)
    change: async (path, fn) => { const r = await F.runTransaction(at(path), fn, { applyLocally: false }); return { done: r.committed, value: r.snapshot.val() }; },
    whenGone: (path, value) => F.onDisconnect(at(path)).set(value),
    online: fn => F.onValue(at('.info/connected'), s => fn(!!s.val())),
  };
}
