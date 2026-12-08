// Game Night's reverse mode: the players get a story and find its place. The stories are MapTap's (those of up to
// 175 words whose pictures were fetched, whole), each with the names of its place, the region it lies in, its country and their nationality
// words taken out: a gap says what kind of word is missing, "[country]". They are made by
// tools/builds/game-night-reverse/ into reverse-data/ (clues.json and the stories' pictures), which is on the TV's
// computer only and never pushed: a copy of the site without it has no reverse mode (loadClues fails).
// A round is five clues, one of each position MapTap asked the places at (easy to hard), scored as Easy to Hard
// scores (data/maps/world-places/points.js, loaded by the page with engine/lib/mercator.js and
// data/maps/world/world.js before this file).
//
//   const clues = await loadClues();     every clue: { id, en (the place), pos, lat, lng, cc, ct, title, text, hint,
//                                        told { place, title, text, hint }, pictures [{ src, credit, told }] }
//   drawRound(clues)                     five of them, one of each position, no place twice
//   tag(i)                               "Easy ×1": the i-th clue of a round (0 to 4)
//   score(clue, pin, i)                  a pin { lat, lng } on the i-th clue: { km, base, mult, pts }
//   sent(clue)                           what a phone gets of a clue: its id, title and text, nothing of the answer
//                                        and no pictures (those are on the TV)
//   const view = storyView(element);     a story in the element, which it fills: wide, the text beside the pictures,
//                                        as large as fits without scrolling (a TV); narrow, the pictures in a row
//                                        over the text, which scrolls (a phone)
//   view.show(clue)                      the story as the players get it, with its gaps (a clue or what sent() gave)
//   view.tell(clue)                      the story as it was written, the hidden names marked: after the answer
const RAD = Math.PI / 180, DATA = new URL('./reverse-data/', import.meta.url);

export async function loadClues() {
  const r = await fetch(new URL('clues.json', DATA));
  if (!r.ok) throw new Error('no stories on this copy of the site');
  return (await r.json()).list;
}
export const drawRound = clues => WORLD_PLACES.draw(clues);
export const tag = i => WORLD_PLACES.tag(i);
export const sent = c => ({ id: c.id, title: c.title, text: c.text });

// The distance as the city quizzes measure it, and a pin's point on the world map, where points.js finds its country.
const km = (a, b) => {
  const dl = (b.lat - a.lat) * RAD, dn = (b.lng - a.lng) * RAD;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dn / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
};
const spot = p => ({ x: (((p.lng - WORLD.proj.lng0) % 360 + 360) % 360) * WORLD.proj.k, y: (WORLD.proj.y0 - MERCATOR.my(p.lat)) * WORLD.proj.k });
export function score(clue, pin, i) { const d = km(pin, clue); return { km: d, ...WORLD_PLACES.points(d, spot(pin), clue, i) }; }

// A text as the page shows it: a blank line parts two paragraphs, a gap and a hidden name each in their own element.
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const marked = s => esc(s).replace(/\[(?:city|island|state|country|nationality|language|place)\]/g, '<span class="rv-gap">$&</span>').replace(/⟦([^⟧]*)⟧/g, '<mark>$1</mark>');
const paragraphs = s => s.split('\n\n').map(p => `<p>${marked(p).replace(/\n/g, '<br>')}</p>`).join('');

export function storyView(el) {
  el.classList.add('rv-story');
  el.innerHTML = '<div class="rv-in"><div class="rv-pics"></div><div class="rv-words"><h2 class="rv-title"></h2><div class="rv-text"></div></div></div>';
  const box = el.firstChild, pics = box.children[0], words = box.children[1], title = words.children[0], text = words.children[1];
  let of = null;   // the clue whose pictures are in the element
  // Wide, the words take the largest size at which all of them fit; narrow, their own size, and they scroll.
  function fit() {
    words.style.fontSize = '';
    if (getComputedStyle(box).getPropertyValue('--rv-fit').trim() !== '1') return;
    let lo = 10, hi = Math.max(10, Math.min(words.clientHeight / 9, words.clientWidth / 22));
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2; words.style.fontSize = mid + 'px';
      if (words.scrollHeight > words.clientHeight) hi = mid; else lo = mid;
    }
    words.style.fontSize = lo + 'px';
  }
  function fill(story, clue, told) {
    title.innerHTML = story.title ? marked(story.title) : ''; title.hidden = !story.title;
    text.innerHTML = paragraphs(story.text);
    const list = clue.pictures || [];
    if (of !== clue.id) {
      of = clue.id; pics.textContent = ''; pics.style.setProperty('--rv-cols', list.length > 2 ? 2 : 1);
      for (const p of list) {
        const f = document.createElement('figure'), img = new Image();
        img.alt = ''; img.decoding = 'async'; img.src = new URL(p.src, DATA);
        img.onerror = () => f.remove();
        f.append(img, document.createElement('figcaption')); pics.append(f);
      }
    }
    [...pics.children].forEach((f, n) => { const c = told ? list[n].told : list[n].credit; f.lastChild.innerHTML = c ? marked(c) : ''; f.lastChild.hidden = !c; });
    el.classList.toggle('rv-told', told); box.scrollTop = 0; fit();
  }
  new ResizeObserver(fit).observe(el);
  return { show: clue => fill(clue, clue, false), tell: clue => fill(clue.told, clue, true), fit };
}
