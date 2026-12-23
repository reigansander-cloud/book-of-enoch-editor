// Book of Enoch: previews drawn like the game (Game/Enoch.Godot/Scripts/CardNode.cs, Look.cs and Table.cs). The card in its charcoal
// frame with its badge, the pop-up beside it with the four signs in place of their words, and a page of the book.
'use strict';

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ----- the words the game puts a sign for (Look.Signs) -----
const SIGNS = [
  [/\b[Ii]nk\b/g, 'ink'], [/\bR(evelation|EVELATION)\b/g, 'revelation'],
  [/\b([Ww]eaken(s|ed|ing)?|[Dd]efac(e|es|ed|ing|ement|ements)|[Mm]ar(s|red|ring)?)\b/g, 'mar'], [/\b([Ii]lluminat(e|es|ed|ing)|illumination)\b/g, 'illuminate'],
];
function signed(s) {
  let h = String(s).replace(/\brevelation\b/g, 'page');
  SIGNS.forEach(([re, n], i) => { h = h.replace(re, w => `\u0001${i}${w}\u0002`); });
  return esc(h).replace(/\u0001(\d)([^\u0002]*)\u0002/g, (_, i, w) => `<img class="sign" src="art/ui/${SIGNS[i][1]}.webp" alt="${w}" title="${w}">`);
}

// ----- the card's text as the player reads it (CardDef.Says) -----
const REWORDS = [
  [/\bInk gain (\d+)\b/g, 'Gain $1 Ink'], [/\bobstruction with (\d+) or less value\b/g, 'obstruction at −$1 or closer to 0'], [/\bobstruction with (\d+) or more value\b/g, 'obstruction at −$1 or lower'],
  [/\bhighest-(?:value|strength) obstruction\b/g, 'obstruction furthest below 0'], [/\blowest-(?:value|strength) obstruction\b/g, 'obstruction closest to 0'],
  [/\bSet an obstruction's value to (\d+)/g, 'Bring an obstruction to −$1'], [/\bFading equal to its base value\b/g, 'Fading equal to how far below 0 it began'],
  [/\billuminate this by its remaining strength\b/g, 'illuminate this by as much as it was below 0'],
];
function says(text, vision) {
  let t = REWORDS.reduce((s, [a, b]) => s.replace(a, b), String(text));
  if (vision) t = t.replace(/\b(Inscribed|Invoke): *([\s\S])/g, (_, a, b) => b.toUpperCase()).replace(/([Ii])lluminate this\b/g, '$1lluminate an inscription');
  return t;
}

// ----- pictures: number N is a cell of a packed sheet, large for the preview and small for lists -----
function bigPic(n) { const s = Math.floor((n - 1) / 25) + 1, k = (n - 1) % 25; return `background-image:url(art/sheets/s${String(s).padStart(3, '0')}.webp);background-size:500% 500%;background-position:${k % 5 * 25}% ${Math.floor(k / 5) * 25}%`; }
function smallPic(n) { const s = Math.floor((n - 1) / 25) - 1, k = (n - 1) % 25, p = s % 20, x = p % 5 * 5 + k % 5, y = Math.floor(p / 5) * 5 + Math.floor(k / 5); return `background-image:url(art/thumbs/t${Math.floor(s / 20)}.webp);background-size:2500% 2000%;background-position:${x / 24 * 100}% ${y / 19 * 100}%`; }
function ownPic(key) { return `background-image:url(&quot;art/special/${encodeURIComponent(String(key).replace(/[’']/g, '').replace(/ /g, '_'))}.webp&quot;);background-size:cover;background-position:50% 34%`; }
/** The style that shows a card's picture; '' if it has none. pic: a number, 'own' or ''. */
function picStyle(id, pic, small) { return +pic >= 26 && +pic <= 2850 ? (small ? smallPic : bigPic)(+pic) : pic === 'own' ? ownPic(id) : ''; }

// ----- the line round a card: its own dark colour, the same as in the game (Look.Edge); the plain tablet's is black -----
const EDGES = ['6e1423', '14406b', '1d5230', '4b2270', '0f5a5e', '7a2452', '2c2f7d', '4a5a1a', '7d2f14', '35506b', '5a1f3f', '0f4a3c'];
function edgeOf(id) { if (id === 'D-0001') return '#15100e'; let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h = (h ^ (h >>> 15)) >>> 0; return '#' + EDGES[h % EDGES.length]; }

/** c = { id, name, value, ink, pic, vision, square } */
function cardEl(c) {
  const el = document.createElement('div'), sq = !!c.square, W = sq ? 180 : 200, st = picStyle(c.id, c.pic);
  el.className = 'ecard' + (sq ? ' square' : '');
  // (on the page the picture is cut to a square: the middle, a little above centre)
  const inner = sq && +c.pic ? `<div class="pic" style="position:absolute;left:0;width:100%;height:150%;top:-17%;${st}"></div>` : `<div class="pic" style="position:absolute;inset:0;${st}"></div>`;
  let h = `<div class="face">${st ? inner : ''}</div><div class="edge" style="border-color:${edgeOf(c.id)}${c.id === 'D-0001' ? '' : ';border-width:9px'}"></div>${st ? '' : `<div class="words">${esc(c.name || '(no name)')}</div>`}`;
  const cost = (x, y, s) => `<div class="num" style="left:${x}px;top:${y}px;font-size:${s}px">${esc(c.ink)}<img src="art/ui/ink.webp" alt="Ink"></div>`;
  if (c.vision) { const w = sq ? 110 : 130, bh = w * 256 / 379; h += `<img class="badge v" src="art/ui/badge_vision.webp" alt="">` + cost(-9 + w * .5, -12 + bh * .30, 32); }
  else {
    const w = sq ? 92 : 112, bh = w * 256 / 195, n = String(c.value).replace('-', '−');
    h += `<img class="badge" src="art/ui/badge_inscription.webp" alt=""><div class="num" style="left:${-10 + w * .503}px;top:${-13 + bh * .352}px;font-size:${w * (n.length === 1 ? .52 : n.length === 2 ? .42 : .31)}px">${esc(n)}</div>` + cost(-10 + w * .5, -13 + bh * .645, w * .25);
  }
  if (+c.armor && !sq) h = h.replace('<div class="edge"', `<div class="strip">Calligraphy ${esc(c.armor)}</div><div class="edge"`);
  el.innerHTML = h; return el;
}
function obsEl(o) {
  const el = document.createElement('div'); el.className = 'ecard square obs'; const n = Math.abs(+o.strength || 0);
  el.innerHTML = `<div class="face"><div class="pic" style="position:absolute;inset:0;${ownPic(o.name)}"></div></div><div class="band" style="font-size:${o.name.length > 15 ? 16 : 19}px">${esc(o.name || '(no name)')}</div><div class="edge"></div><img class="token" src="art/ui/mar.webp" alt=""><div class="num" style="left:${n > 9 ? 116 : 108}px;top:112px;font-size:58px">−${n}</div>`;
  return el;
}

/** Draw an element of a known size at another size. */
function scaled(el, w, h, zoom) { const box = document.createElement('div'); box.style.cssText = `width:${w * zoom}px;height:${h * zoom}px;flex:none`; el.style.transform = `scale(${zoom})`; box.appendChild(el); return box; }

/** The pop-up, laid out as in the game (Tip.cs). t = { name, under, value, ink, armor, text, words: [[word, meaning]] } */
function tipEl(t) {
  const el = document.createElement('div'); el.className = 'tips'; const small = [+t.armor ? `<div class="w">Calligraphy ${esc(t.armor)}</div>` : '', ...(t.words || []).slice(0, 7).map(([w, m]) => `<div class="w"><b>${signed(w)}</b>${signed(m)}</div>`)].join('');
  el.innerHTML = `<div class="tip"><div class="top">${t.value != null ? `<div class="rev">${esc(String(t.value).replace('-', '−'))}</div>` : ''}<div><h3>${esc(t.name || '(no name)')}</h3><div class="hand-of">${esc(t.under || '')}</div></div></div><div class="say">${signed(t.text || 'No effect.')}</div>${t.ink != null ? `<div class="cost">${esc(t.ink)}<img src="art/ui/ink.webp" alt="Ink"></div>` : ''}</div>` + (small ? `<div class="tip small">${small}</div>` : '');
  return el;
}
function tileEl(t) { const el = document.createElement('div'); el.className = 'tile'; el.innerHTML = `${t.big != null ? `<div class="big">${esc(t.big)}</div>` : ''}<h3>${esc(t.name || '(no name)')}</h3><div class="kind">${esc(t.kind || '')}</div><div>${signed(t.text || '')}</div>`; return el; }

// ----- a page's spaces, read the way the game reads them (Importer.Encounter) -----
const CELLS = [1, 2, 3, 4].flatMap(r => ['A', 'B', 'C', 'D'].map(c => c + r));
function readSpaces(text) {
  const out = {}, bad = [];
  String(text).split(/;|(?<=[\d.])\s*,\s*(?=[A-Z][a-z])/).map(x => x.trim()).filter(Boolean).forEach(part => {
    let cells = part.match(/\b[A-D][1-4]\b/g) || []; if (!cells.length) cells = /^corner/i.test(part) ? ['A1', 'D1', 'A4', 'D4'] : ['B2', 'C2', 'B3', 'C3'];
    const what = part.replace(/\b[A-D][1-4]\b|2×2/g, ''), gain = /\+(\d+) Ink/.exec(what), mult = /×([\d.]+)/.exec(what), flat = /([+−-])(\d+)/.exec(what);
    cells.forEach(c => { const o = out[c] = out[c] || {}; if (what.includes('sealed')) o.sealed = true; else if (what.includes('discovery')) o.discovery = true; else if (gain) o.gain = gain[1]; else if (mult) o.mult = mult[1]; else if (flat) o.flat = (flat[1] === '+' ? '+' : '−') + flat[2]; else bad.push(part); });
  });
  return { out, bad: [...new Set(bad)] };
}
function readObs(text) { const out = {}; String(text).split(';').map(x => x.trim()).filter(Boolean).forEach(p => { const m = /^([A-D][1-4]) (.+)$/.exec(p); if (m) out[m[1]] = m[2]; }); return out; }

function bookEl(p) {
  const el = document.createElement('div'); el.className = 'book'; const slug = p.name.toLowerCase().replace(/ /g, '_'), target = +p.target || 1;
  el.innerHTML = `<div class="nth">${p.stages.length ? 'Page ' + p.stages.map(esc).join(' or ') + ' of the run' : 'Not in the run'}</div><h3>${esc(p.name)}</h3><img class="wing" src="art/ui/rule_wing.webp" alt=""><div class="rule">${signed(p.rule)}</div>
    <div class="goal"><img src="art/ui/laurel_l.webp" alt=""><span><b>0</b>/${esc(p.target)}</span><img src="art/ui/laurel_r.webp" alt=""></div><div class="bar"></div><div class="ticks">${p.thresholds.map(t => `<span style="left:${Math.min(100, t / target * 100)}%"><em>${t}</em></span>`).join('')}</div>
    <img class="plate" src="art/pages/${encodeURIComponent(slug)}.webp" alt="" onerror="this.remove()">`;
  return el;
}
function gridEl(spaces, obs, strength, ink) {
  const el = document.createElement('div'); el.className = 'grid4'; if (ink != null) el.innerHTML = `<div class="pool"><img src="art/ui/ink.webp" alt="Ink">${esc(ink)}</div>`;
  CELLS.forEach(c => {
    const s = spaces[c] || {}, d = document.createElement('div'); d.className = 'c' + (s.sealed ? ' sealed' : ''); d.title = c;
    d.innerHTML = `<div>${[s.mult ? '×' + esc(s.mult) : '', s.gain ? `<span class="gain">+${esc(s.gain)}<img src="art/ui/ink.webp" alt="Ink"></span>` : '', s.flat ? `<small>${esc(s.flat.slice(1))} ${s.flat[0] === '+' ? 'dearer' : 'cheaper'}</small>` : '', s.discovery ? '<small>discovery</small>' : '', s.sealed ? '<small>sealed</small>' : ''].join('')}</div>`;
    if (obs[c]) { const o = document.createElement('div'); o.className = 'o'; o.appendChild(obsEl({ name: obs[c], strength: strength(obs[c]) })); d.appendChild(o); }
    el.appendChild(d);
  });
  return el;
}
