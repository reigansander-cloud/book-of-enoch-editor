// Book of Enoch: previews drawn like the game (Game/Enoch.Godot/Scripts/CardNode.cs, Look.cs and Table.cs). The card in its charcoal
// frame with its badge, the pop-up beside it with the four signs in place of their words, and a page of the book.
'use strict';

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ----- the words the game puts a sign for (Look.Signs) -----
const SIGNS = [
  [/\b[Ii]nk\b/g, 'ink'], [/\bR(evelation|EVELATION)\b/g, 'revelation'],
  [/\b([Ss]crap(e|es|ed|ing)|[Dd]efac(e|es|ed|ing|ement|ements)|[Mm]ar(s|red|ring)?)\b/g, 'mar'], [/\b([Ii]lluminat(e|es|ed|ing)|illumination)\b/g, 'illuminate'],
  [/\bCoins?\b/g, 'coin'], [/\bEdge\b/g, 'prowess'], [/\bCalligraphy\b/g, 'calligraphy'], [/\bMist\b/g, 'mist'], [/\bDuration\b/g, 'duration'], [/\bRenewal\b/g, 'vitality'],
  // what a card or a blot has been given
  [/\bRot(s|ted)?\b/g, 'st_poison'], [/(?<!\bThe )\bFading\b/g, 'st_fading'], [/\b[Rr]edact(s|ed|ing)?\b/g, 'st_suppress'], [/\bCipher\b/g, 'st_spying'], [/\bGold Leaf\b/g, 'st_bounty'], [/\bTear\b/g, 'st_rupture'], [/\bIsolated\b/g, 'st_isolated'], [/\bBleeds?\b/g, 'st_wound'], [/\bSand\b/g, 'st_sand'],
  [/\bResonance\b/g, 'st_power'], [/\bSparks?\b/g, 'st_charge'], [/\bPatience\b/g, 'st_patience'], [/\bCitations?\b/g, 'st_accolade'], [/\bFlurry\b/g, 'st_frenzy'], [/\bReverence\b/g, 'st_worship'],
  // CardSmith's own icons, for the words that have one there
  [/\b(Invoke[ds]?|Exhaust(ed)?)\b/g, 'cs_exhaust'], [/\bInscribed\b/g, 'impact'], [/\bUpon Erasure\b/g, 'aftershock'], [/\bPlay this when\b/g, 'interrupt'], [/\b([Rr]ead(y|ied)|[Uu]nexhaust)\b/g, 'ready'],
];
function signed(s) {
  let h = String(s).replace(/\brevelation\b/g, 'page');
  SIGNS.forEach(([re, n], i) => { h = h.replace(re, w => `\u0001${String.fromCharCode(0xE000 + i)}${w}\u0002`); });
  return esc(h).replace(/\u0001([\uE000-\uE0FF])([^\u0002]*)\u0002/g, (_, i, w) => { const n = SIGNS[i.charCodeAt(0) - 0xE000][1]; return `<img class="sign" src="art/ui/${n}.webp" alt="${w}" title="${w}">${n === 'interrupt' ? ' When' : ''}`; });
}

/** The rules on a card (Look.Rules): keywords in bold, room between abilities, and a word that has an icon in CardSmith is that icon. */
function rulesHtml(s) {
  const keys = records('Words').map(r => val(r, 'Word')).filter(w => w && !/^(Coins?|Ink)$/.test(w)).sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const re = new RegExp("\\bThe [A-Z][\\w’'-]*(?: (?:(?:of|the|and|in|from|beneath|behind) )*[A-Z][\\w’'-]*)*|\\b(" + (keys || '\u0000') + ')\\b', 'g');
  const t = String(s).replace(/\b(Fee|Commission) (\d+)\b(?! Coin)/g, '$1 $2 Coins').replace(re, (m, k) => k ? '\u0003' + m + '\u0004' : m).replace(/\u0004:/g, ':\u0004');
  return signed(t).replace(/\u0003/g, '<b class="key">').replace(/\u0004/g, '</b>').split(/\n+/).map(x => `<div class="ab">${x}</div>`).join('');
}
/** A keyword for the list of meanings: its sign, if it has one, and the word. */
const GIVEN = { Varnished: 'st_plated', Permanent: 'st_deathless', Rooted: 'st_rooted', Hallowed: 'st_praying', Counter: 'st_counter', Spin: 'st_spin', Hush: 'st_hush', Uncounted: 'st_uncounted', Locked: 'st_locked' };
function keyHtml(w) { const icon = GIVEN[w] ? GIVEN[w] : /^(Fee|Commission)$/.test(w) ? 'coin' : (SIGNS.find(([re]) => new RegExp(re.source).test(w)) || [])[1]; return (icon ? `<img class="sign" src="art/ui/${icon}.webp" alt=""> ` : '') + esc(w); }

// ----- the card's text as the player reads it (CardDef.Says) -----
const REWORDS = [
  [/\bInk gain (\d+)\b/g, 'Gain $1 Ink'], [/\bblot with (\d+) or less value\b/g, 'blot at −$1 or closer to 0'], [/\bblot with (\d+) or more value\b/g, 'blot at −$1 or lower'],
  [/\bhighest-(?:value|strength) blot\b/g, 'blot furthest below 0'], [/\blowest-(?:value|strength) blot\b/g, 'blot closest to 0'],
  [/\bSet a blot's value to (\d+)/g, 'Bring a blot to −$1'], [/\bFading equal to its base value\b/g, 'Fading equal to how far below 0 it began'],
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
function edgeOf(id) { if (id === 'D-0001' || id === 'D-0191') return '#15100e'; let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h = (h ^ (h >>> 15)) >>> 0; return '#' + EDGES[h % EDGES.length]; }

/** What lies on a card: each icon beside its number, along the foot, over a deep shadow. */
function footHtml(l) { return l.length ? `<div class="shade"></div><div class="foot${l.length > 1 ? ' many' : ''}">${l.map(([i, n]) => `<span><img class="${i}" src="art/ui/${i}.webp" alt="${i}">${esc(n)}</span>`).join('')}</div>` : ''; }

/** c = { id, name, value, ink, pic, vision, square } */
function cardEl(c) {
  const el = document.createElement('div'), sq = !!c.square, W = sq ? 180 : 200, st = picStyle(c.id, c.pic);
  el.className = 'ecard' + (sq ? ' square' : '');
  // (on the page the picture is cut to a square: the middle, a little above centre)
  const inner = sq && +c.pic ? `<div class="pic" style="position:absolute;left:0;width:100%;height:150%;top:-17%;${st}"></div>` : `<div class="pic" style="position:absolute;inset:0;${st}"></div>`;
  let h = `<div class="face">${st ? inner : ''}</div><div class="edge" style="border-color:${edgeOf(c.id)}${c.id === 'D-0001' || c.id === 'D-0191' ? '' : ';border-width:9px'}"></div>${st ? '' : `<div class="words">${esc(c.name || '(no name)')}</div>`}`;
  const cost = (x, y, s) => `<div class="num" style="left:${x}px;top:${y}px;font-size:${s}px">${esc(c.ink)}<img src="art/ui/ink.webp" alt="Ink"></div>`;
  if (c.vision) { const w = sq ? 110 : 130, bh = w * 256 / 379; h += `<img class="badge v" src="art/ui/badge_vision.webp" alt="">` + cost(-9 + w * .5, -12 + bh * .30, 32); }
  else {
    const w = sq ? 92 : 112, bh = w * 256 / 195, n = String(c.value).replace('-', '−');
    h += `<img class="badge" src="art/ui/badge_inscription.webp" alt=""><div class="num" style="left:${-10 + w * .503}px;top:${-13 + bh * .352}px;font-size:${w * (n.length === 1 ? .52 : n.length === 2 ? .42 : .31)}px">${esc(n)}</div>` + cost(-10 + w * .5, -13 + bh * .645, w * .25);
  }
  if (/(^|\n)(\w[^\n:]*: )?Invoke\b/.test(c.text || '') || +c.prowess) h += '<div class="tok" style="top:14px"><img src="art/ui/exhaust.webp" alt="It can be Invoked"></div>';
  h += footHtml([+c.prowess ? ['prowess', c.prowess] : 0, +c.armor ? ['calligraphy', c.armor] : 0, +c.lasts ? ['duration', c.lasts] : 0].filter(Boolean));
  el.innerHTML = h; return el;
}
function obsEl(o) {
  const el = document.createElement('div'); el.className = 'ecard square obs'; const n = Math.abs(+o.strength || 0);
  el.innerHTML = `<div class="face"><div class="pic" style="position:absolute;inset:0;${ownPic(o.name)}"></div></div><div class="band" style="font-size:${o.name.length > 15 ? 16 : 19}px">${esc(o.name || '(no name)')}</div><div class="edge"></div>${footHtml([['mar', n]])}`;
  return el;
}

/** Draw an element of a known size at another size. */
function scaled(el, w, h, zoom) { const box = document.createElement('div'); box.style.cssText = `width:${w * zoom}px;height:${h * zoom}px;flex:none`; el.style.transform = `scale(${zoom})`; box.appendChild(el); return box; }

/** The pop-up, laid out as in the game (Tip.cs). t = { name, under, value, ink, armor, text, words: [[word, meaning]] } */
function tipEl(t) {
  const el = document.createElement('div'); el.className = 'tips'; const small = [+t.armor ? `<div class="w">${signed('Calligraphy')} ${esc(t.armor)}</div>` : '', ...(t.words || []).slice(0, 7).map(([w, m]) => `<div class="w"><b>${keyHtml(w)}</b>${signed(m)}</div>`)].join('');
  el.innerHTML = `<div class="tip"><div class="top">${t.value != null ? `<div class="rev">${esc(String(t.value).replace('-', '−'))}</div>` : ''}<div><h3>${esc(t.name || '(no name)')}</h3><div class="hand-of">${esc(t.under || '')}</div></div></div><div class="say">${rulesHtml(t.text || 'No effect.')}</div>${t.ink != null ? `<div class="cost">${esc(t.ink)}<img src="art/ui/ink.webp" alt="Ink"></div>` : ''}</div>` + (small ? `<div class="tip small">${small}</div>` : '');
  return el;
}
function tileEl(t) { const el = document.createElement('div'); el.className = 'tile'; el.innerHTML = `${t.big != null ? `<div class="big">${esc(t.big)}</div>` : ''}<h3>${esc(t.name || '(no name)')}</h3><div class="kind">${esc(t.kind || '')}</div><div>${signed(t.text || '')}</div>`; return el; }

// ----- a page's spaces, read the way the game reads them (Importer.Encounter) -----
const CELLS = [1, 2, 3, 4, 5].flatMap(r => ['A', 'B', 'C', 'D', 'E'].map(c => c + r));
function readSpaces(text) {
  const out = {}, bad = [];
  String(text).split(/;|(?<=[\d.])\s*,\s*(?=[A-Z][a-z])/).map(x => x.trim()).filter(Boolean).forEach(part => {
    let cells = part.match(/\b[A-E][1-5]\b/g) || []; if (!cells.length) cells = /^corner/i.test(part) ? ['A1', 'E1', 'A5', 'E5'] : ['B2', 'C2', 'D2', 'B3', 'C3', 'D3', 'B4', 'C4', 'D4'];
    const what = part.replace(/\b[A-E][1-5]\b|2×2/g, ''), gain = /\+(\d+) Ink/.exec(what), mult = /×([\d.]+)/.exec(what), flat = /([+−-])(\d+)/.exec(what);
    cells.forEach(c => { const o = out[c] = out[c] || {}; if (what.includes('sealed')) o.sealed = true; else if (what.includes('strike')) o.strike = true; else if (what.includes('marked')) o.marked = true; else if (what.includes('discovery')) o.discovery = true; else if (gain) o.gain = gain[1]; else if (mult) o.mult = mult[1]; else if (flat) o.flat = (flat[1] === '+' ? '+' : '−') + flat[2]; else bad.push(part); });
  });
  return { out, bad: [...new Set(bad)] };
}
function readObs(text) { const out = {}; String(text).split(';').map(x => x.trim()).filter(Boolean).forEach(p => { const m = /^([A-E][1-5]) (.+)$/.exec(p); if (m) out[m[1]] = m[2]; }); return out; }

function bookEl(p) {
  const el = document.createElement('div'); el.className = 'book'; const slug = p.name.toLowerCase().replace(/ /g, '_'), target = +p.target || 1, low = Math.min(0, p.low || 0, ...p.thresholds), at = v => Math.max(0, Math.min(100, (v - low) / (target - low) * 100));
  el.innerHTML = `<div class="nth">${p.stages.length ? 'Page ' + p.stages.map(esc).join(' or ') + ' of the run' : 'Not in the run'}</div><h3>${esc(p.name)}</h3><img class="wing" src="art/ui/rule_wing.webp" alt=""><div class="rule">${signed(p.rule)}</div>
    <div class="goal"><img src="art/ui/laurel_l.webp" alt=""><span><b>${String(p.low || 0).replace('-', '−')}</b>/${esc(p.target)}</span><img src="art/ui/laurel_r.webp" alt=""></div><div class="bar"></div><div class="ticks">${p.thresholds.map(t => `<span style="left:${at(t)}%"><em>${String(t).replace('-', '−')}</em></span>`).join('')}</div>
    <img class="plate" src="art/pages/${encodeURIComponent(slug)}.webp" alt="" onerror="this.remove()">`;
  return el;
}
function gridEl(spaces, obs, strength, ink) {
  const el = document.createElement('div'); el.className = 'grid4'; if (ink != null) el.innerHTML = `<div class="pool"><img src="art/ui/ink.webp" alt="Ink">${esc(ink)}</div>`;
  CELLS.forEach(c => {
    const s = spaces[c] || {}, d = document.createElement('div'); d.className = 'c' + (s.sealed ? ' sealed' : ''); d.title = c;
    d.innerHTML = `<div>${[s.mult ? '×' + esc(s.mult) : '', s.strike ? '<img class="strike" src="art/ui/d3_3.webp" alt=""><small>Strike</small>' : '', s.gain ? `<span class="gain">+${esc(s.gain)}<img src="art/ui/ink.webp" alt="Ink"></span>` : '', s.flat ? `<small>${esc(s.flat.slice(1))} ${s.flat[0] === '+' ? 'dearer' : 'cheaper'}</small>` : '', s.discovery ? '<small>discovery</small>' : '', s.marked ? '<small>marked</small>' : '', s.sealed ? '<small>sealed</small>' : ''].join('')}</div>`;
    if (obs[c]) { const o = document.createElement('div'); o.className = 'o'; o.appendChild(obsEl({ name: obs[c], strength: strength(obs[c]) })); d.appendChild(o); }
    el.appendChild(d);
  });
  return el;
}
