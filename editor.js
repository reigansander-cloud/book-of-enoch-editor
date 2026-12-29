// Book of Enoch: the content editor. Choose a Hand, click a card, write. Beside it stands the card as the game draws it.
// What you write goes to the Google Sheet through the web app in sheet/Code.gs (link and key in sheet_link.js). A card gets its row there the first time you change it.
'use strict';
const $ = s => document.querySelector(s), STORE = 'enoch-queue-v3', BOX = 'enoch-editor', Q = window.QUEUE, CLAR = 'Mechanical clarifications', FIELDS = ['Name', 'Value', 'Cost', 'Text', CLAR], VALUED = new Set(['Weapon', 'Armor', 'Curio']); // (an Enchantment and a Vision have no value)
// the Hands while the cards are being written (the user's working names; the game's names come later): name, color, color of the words on it
// (a Hand made in the editor is a row of the sheet's Hands page, and comes after these)
const OWN = [['Savage', '#2f9e4f', '#fff'], ['Blood', '#c9303c', '#fff'], ['Echo', '#2748a8', '#fff'], ['Grave', '#7d43bd', '#fff'], ['Greed', '#f6dc2e', '#0c0c10'], ['Pride', '#b07a35', '#fff'], ['Growth', '#a5e887', '#0c0c10'], ['Motion', '#f28a26', '#0c0c10'], ['Neutral', '#8f939c', '#0c0c10']], ALL = 'Neutral', HANDS = [...OWN], COLOR = new Map(OWN.map(h => [h[0], h])); // Neutral stands for every Hand at once, so it is never beside another
const S = { url: '', key: '', headers: [], rows: new Map(), drafts: {}, saving: false, rev: null, at: null, find: '', order: null, touched: false };
const SVG = (d, n = 20) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = { cards: '<rect x="3" y="5" width="11" height="16" rx="2"/><path d="M10 2h8a3 3 0 0 1 3 3v11"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', next: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', keep: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>', yes: '<path d="M20 6 9 17l-5-5"/>', no: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  later: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>', pen: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2 2 22l5.8-1.8Z"/><path d="m15 5 4 4"/>', revert: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>' };
function el(t, c, text) { const e = document.createElement(t); if (c) e.className = c; if (text != null) e.textContent = text; return e; }

// ----- the cards: the queue as it begins, the sheet's rows on top, and what isn't saved yet on top of that ---------------------
const BASE = new Map(Q.cards.map(([id, h, k, Name, Value, Cost, Text, clar], i) => [id, { ID: id, Hand: Q.hands[h], Kind: Q.kinds[k], Name, Value, Cost, Text, [CLAR]: clar, Place: String(i + 1), Status: '' }]));
const END = '(?:s|d|ed|ped|ing|es)?', ANY = w => w.replace(/^(Fresh|In|Adjacent|Damaged)/, m => '[' + m[0] + m[0].toLowerCase() + ']' + m.slice(1)), WORDS = Q.words.filter(w => !Q.everyday.includes(w[0])).map(([w, t]) => [w, new RegExp('(?<![\\w’])' + ANY(w) + END + '(?![\\w’])', 'g'), t]);
/** Is it still the game's own card, in the Hand it was given? */
const asIs = c => { const b = BASE.get(c.ID); return !!b && [...FIELDS, 'Kind'].every(h => String(c[h] ?? '').trim() === b[h].trim()) && handsOf(c).join() === handsOf(b).join(); };
const YES = s => s === 'Good' || s === 'Changed'; // Good: kept as it was. Changed: confirmed with something changed, or new
const card = id => { const c = { ...BASE.get(id), ...S.rows.get(id)?.v, ...S.drafts[id] }; if (!(parseFloat(c.Place) > 0)) c.Place = BASE.get(id)?.Place || '999999'; c.Hand = handsOf(c).join(', '); return c; };
const isNew = id => !BASE.has(id), blank = c => !FIELDS.some(h => String(c[h] ?? '').trim());
/** What still has to be filled in before a card can be confirmed. Only a Weapon, Armor or Curio has a value. */
const lacking = c => [...(VALUED.has(c.Kind) ? ['Value'] : []), 'Cost', 'Kind', 'Hand'].filter(h => !String(c[h] ?? '').trim()).map(h => h === 'Kind' ? 'Type' : h);
/** What the sheet says of it: as it is in the game, changed, or not finished yet. */
const statusOf = c => asIs(c) ? 'Good' : lacking(c).length || !BASE.has(c.ID) && blank(c) ? 'Update' : 'Changed';
/** The value from 1 to 10 that the fewest cards have; the highest of them on a tie. Shown dim in an empty value box. */
function leastUsed(cards) { const n = Array(11).fill(0); for (const c of cards) { const v = Number(String(c.Value ?? '').trim() || NaN); if (VALUED.has(c.Kind) && v >= 1 && v <= 10 && v % 1 === 0) n[v]++; } let best = 10; for (let v = 9; v >= 1; v--) if (n[v] < n[best]) best = v; return best; }
let _all = null; const stale = () => { _all = null; };
function set(id, values) {
  const d = S.drafts[id] ||= {}; if (!S.rows.has(id)) Object.assign(d, { ...BASE.get(id) }, { ...d }); Object.assign(d, values); if (!('Status' in values)) d.Status = statusOf(card(id)); stale(); S.touched = true; keepDrafts(); hud(); later();
  if (id === S.at) { side(); const t = $('.entry.edit .take'); if (t) t.disabled = asIs(card(id)); }
}

// ----- keeping things in this browser ------------------------------------------------------------------------------------------
function loadStore() { let st = {}; try { st = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { /* first visit */ } const L = window.SHEET_LINK || {}; S.url = st.url || L.url || ''; S.key = st.key || L.key || ''; S.drafts = st.drafts || {}; }
function keepDrafts() { const L = window.SHEET_LINK || {}, o = { drafts: S.drafts }; if (S.url !== L.url) o.url = S.url; if (S.key !== L.key) o.key = S.key; try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { toast('This browser is full, so unsaved words may be lost if you close the page.', true); } }
async function keep(name, v) { try { await (await caches.open(BOX)).put(name, new Response(JSON.stringify(v))); } catch (e) { /* private window */ } }
async function kept(name) { try { const r = await (await caches.open(BOX)).match(name); return r ? await r.json() : null; } catch (e) { return null; } }

// ----- talking to the sheet ------------------------------------------------------------------------------------------------------
let _leaving = false, _timer = null; const later = (ms = 1200) => { clearTimeout(_timer); _timer = setTimeout(save, ms); };
// the sheet takes a text that begins with = for a formula: an unseen mark goes before it on the way there, and off again on the way back
const MARK = '\u200B', guard = (k, v) => typeof v === 'string' && v[0] === '=' ? MARK + v : v, bare = (k, v) => typeof v === 'string' && v[0] === MARK ? v.slice(1) : v;
async function api(body, q = '') {
  const r = body ? await fetch(S.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: S.key, ...body }, guard), keepalive: _leaving }) : await fetch(S.url + '?key=' + encodeURIComponent(S.key) + q, { cache: 'no-store' });
  const j = JSON.parse(await r.text(), bare); if (!j.ok) throw new Error(j.error || 'The sheet refused.'); return j;
}
function rows(t) { S.headers = t.headers; S.rows = new Map(t.rows.map(r => { const v = {}; t.headers.forEach((h, i) => { if (h) v[h] = r.cells[i] ?? ''; }); return [v.ID, { row: r.row, v }]; }).filter(x => x[0])); stale(); }
const table = () => ({ headers: S.headers, rows: [...S.rows.values()].map(r => ({ row: r.row, cells: S.headers.map(h => r.v[h] ?? '') })) });
async function reload() {
  if (!S.url) { conn('bad', 'Not linked'); return; } conn('busy', 'Loading');
  try {
    const j = await api(), t = j.tabs.Cards; if (!t || !t.headers.includes('Place')) throw new Error('The sheet has not been set up for this editor yet.');
    handsFrom(j.tabs.Hands); rows(t); notesFrom(j.tabs.Words); S.rev = j.rev; keep('queue-v3', table()); conn('ok', 'Saved'); if (!typing()) render(true); else hud();
  } catch (e) { if (S.rev == null) { S.rev = 0; if (!typing()) render(true); } conn('bad', 'Can’t reach the sheet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you write is kept here until it can.' : e.message, true); }
}
/** What has to go to the sheet. A new card nobody wrote in stays here. */
const dirty = () => Object.keys(S.drafts).filter(id => S.rows.has(id) || !isNew(id) || !blank(card(id)));
async function save() {
  const ids = dirty(); if (!ids.length || S.saving || !S.url) return hud(); S.saving = true; conn('busy', 'Saving'); let bad = null;
  const edits = ids.slice(0, 25).map(id => { const r = S.rows.get(id), c = card(id); return { tab: 'Cards', ref: id, row: r ? r.row : 0, match: { column: 'ID', value: id }, values: { ...S.drafts[id], ID: id, Status: c.Status || 'Update' } }; });
  try {
    const j = await api({ edits }); for (const res of j.results) {
      if (!res.ok) { bad = res.error; continue; } const v = {}; S.headers.forEach((h, i) => { if (h) v[h] = res.cells[i] ?? ''; }); S.rows.set(res.ref, { row: res.row, v });
      const d = S.drafts[res.ref], sent = edits.find(e => e.ref === res.ref).values; for (const h in d) if (h in sent && String(d[h]) === String(sent[h])) delete d[h]; if (!Object.keys(d).length) delete S.drafts[res.ref];
    }
    if (j.rev) S.rev = Math.max(S.rev || 0, j.rev); stale(); keepDrafts(); keep('queue-v3', table()); if (bad) throw new Error(bad); conn('ok', 'Saved');
  } catch (e) { bad = e; conn('bad', 'Not saved yet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you wrote is kept here, and saved when it can be.' : e.message, true); later(15000); }
  finally { S.saving = false; hud(); if (!bad && dirty().length) later(); }
}
let _conn = ['busy', 'Loading']; function conn(c, t) { _conn = [c, t]; hud(); }
function hud() {
  const c = $('#conn'); if (!c) return; c.className = _conn[0]; c.textContent = _conn[0] === 'ok' && (dirty().length || notesDirty().length || handsDirty().length) ? 'Writing' : _conn[1]; $('#nconn').textContent = c.textContent;
  const n = $('#changed'), h = here()[0] || 'All cards'; if (n) n.textContent = cardsNow().filter(x => changed(x) && inHand(x, h)).length;
}
let _tt; function toast(m, bad, undo) { const t = $('#toast'); t.replaceChildren(el('span', '', m)); if (undo) { const b = el('button', '', 'Undo'); b.type = 'button'; b.onclick = () => { t.className = ''; undo(); }; t.append(b); } t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(_tt); _tt = setTimeout(() => { t.className = ''; }, undo ? 8000 : 4200); }

// ----- the card as the game draws it --------------------------------------------------------------------------------------------
const RIM = { Weapon: '#ff5650', Armor: '#58a6ff', Curio: '#f5c044' }, ICONS = 'art/icons/', sign = (n, c = '') => { const i = el('img', c); i.src = ICONS + n + '.webp'; i.alt = ''; return i; };
// which signs stand along the foot of a card, and which words have a sign: the same lists as in the game (CardNode.cs and Look.cs)
const DOES = [[/\bDamage [^.;]*? by (\d+)/, 'scrape'], [/\bDamage\b/, 'scrape'], [/\bRestore (\d+)/, 'mend'], [/\bRestore\b/, 'mend'], [/\b[Hh]eal (\d+)/, 'heal'], [/\bheal\b/, 'heal'], [/\+(\d+) value/, 'grow'], [/\b[Gg]ains? (\d+) value/, 'grow'], [/\b[Ii]lluminate [^.;]*? by (\d+)/, 'illuminate'], [/\b[Ii]lluminate\b/, 'illuminate'], [/\b[Dd]raw (\d+)/, 'deal'], [/\b[Dd]raw\b/, 'deal'], [/\bPosess\b/, 'swap'], [/\bEvade\b/, 'back'], [/\bUnshelf\b/, 'unshelve'], [/\b[Rr]eturn\b/, 'back'], [/\bCreate\b/, 'sketch'], [/\bReset\b/, 'ready'], [/\bErase\b/, 'clear'], [/\bStash\b/, 'store']];
const WHEN = [[/\b(Before )?Attack:/, 'sword'], [/\b(Before )?Defend:|\bWhen equipped|\bEquipped:|from Defend:|while equipped/, 'shield'], [/\bStashed:/, 'store'], [/\bOn Refill\b/, 'refill'], [/\bDissipate( in the row)?:/, 'aftershock'], [/\b(Row|Hoard|Passive|Row or Hoard):/, 'interrupt']];
function foot(c) {
  const t = String(c.Text || ''); if (!t.trim()) return []; if (c.Kind === 'Vision') { const l = []; for (const [r, s] of DOES) { const m = r.exec(t); if (m && !l.some(x => x[0] === s)) l.push([s, m[1] || '', m.index]); } return l.length ? l.sort((a, b) => a[2] - b[2]).slice(0, 4) : [['vision', '']]; }
  const l = WHEN.filter(([r]) => r.test(t)).map(([, s]) => [s, '']), n = [...t.matchAll(/\bCharge (\d+)/g)].reduce((a, m) => a + +m[1], 0); if (n) l.push(['cs_exhaust', String(n)]); return l.length ? l : [['interrupt', '']];
}
const SIGNS = { Attack: 'sword', Defend: 'shield', Dissipate: 'aftershock', Stashed: 'store', Stash: 'store', Refill: 'refill', Charge: 'cs_exhaust', Damage: 'scrape', Restore: 'mend', Draw: 'deal', Posess: 'swap', Evade: 'back', Unshelf: 'unshelve', Create: 'sketch', Reset: 'ready', Erase: 'clear', Forge: 'gear', Illuminate: 'illuminate' }, HEADS = /\b(Attack|Defend|Dissipate|Stashed|Refill|Charge)\b/;
const KEYS = new RegExp('(?:(?<=^|\\n|\\. |; )[A-Z][^:.;\\n]{2,40}:|(?<=: )(?:Before )?(?:Attack|Defend):|\\b(?:restore|create|draw|erase|evade|unshelf|stash|forge|posess|damage(?= (?:an?|another|it|the|this|every|each|all|up|one|two|both|different)\\b))\\b|\\b(?:' + Q.words.map(w => w[0]).filter(w => !Q.everyday.includes(w)).sort((a, b) => b.length - a.length).join('|') + ')' + END + '\\b)', 'g');
/** A card's text as the game shows it: a sign for each word that has one, the other keywords in bold. */
function words(t, box) {
  const up = s => s[0].toUpperCase() + s.slice(1), put = s => { if (/^[a-z]/.test(s) && SIGNS[up(s)]) return box.append(sign(SIGNS[up(s)], 'in')); const b = el('b'); if (s.endsWith(':')) { for (const p of s.split(HEADS)) b.append(SIGNS[p] ? sign(SIGNS[p], 'in') : p); return box.append(b); } if (s === 'On Refill') { b.textContent = 'On '; return box.append(b, sign('refill', 'in')); } if (SIGNS[s] && s !== 'Stashed') return box.append(sign(SIGNS[s], 'in')); b.textContent = s; box.append(b); };
  let at = 0; for (const m of t.matchAll(KEYS)) { box.append(t.slice(at, m.index)); put(m[0]); at = m.index + m[0].length; } box.append(t.slice(at)); return box;
}

// ----- where you are, and the page -----------------------------------------------------------------------------------------------------
const here = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent), go = (...p) => { location.hash = '/' + p.map(encodeURIComponent).join('/'); };
const live = c => c.Status !== 'Delete', changed = c => live(c) && !asIs(c), inHand = (c, h) => h === 'All cards' || handsOf(c).includes(h);
const allIds = () => _all ||= [...new Set([...BASE.keys(), ...S.rows.keys(), ...Object.keys(S.drafts)])], cardsNow = () => allIds().map(card), typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
function ib(icon, title, f, text) { const b = el('button', text ? 'btn ic' : 'ib'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = SVG(ICON[icon], text ? 16 : 20); if (text) b.append(text); b.onclick = f; return b; }
function render(stay) {
  const p = here(), h = p[0], page = $('#page'), y = stay ? page.scrollTop : 0, home = !h && !S.find.trim(); if (h && h !== 'All cards' && h !== 'Deleted' && !COLOR.has(h)) { if (S.rev == null && S.url) { $('#title').textContent = h; return; } return go(); } // (it may be a Hand that the sheet is yet to tell of)
  $('#back').hidden = home; $('#title').textContent = home ? 'Book of Enoch' : h || 'All cards'; $('#new').hidden = h === 'Deleted'; $('#bin').hidden = !!h; $('#pen').hidden = !madeHand(h); page.replaceChildren(); page.classList.toggle('home', home);
  if (home) hub(page); else list(page, h || 'All cards', p[1] === 'Changed'); page.scrollTop = y; hud(); side();
}
function hub(page) {
  const l = cardsNow().filter(live), box = el('div', 'hub'), tile = (name, n, color, ink) => { const b = el('button', 'tile'); b.type = 'button'; const i = el('span', 'sw'); if (color) { i.style.background = color; i.style.color = ink; } i.innerHTML = SVG(ICON.cards, 30); b.append(i, el('b', '', name), el('small', '', n.toLocaleString('en-GB') + ' cards')); b.onclick = () => go(name); return b; };
  const wide = tile('All cards', l.length); wide.classList.add('wide'); const g = el('div', 'tiles'); for (const [n, c, i] of HANDS) g.append(tile(n, l.filter(x => inHand(x, n)).length, c, i)); const add = el('button', 'tile add'), sw = el('span', 'sw'); add.type = 'button'; sw.innerHTML = SVG(ICON.plus, 30); add.append(sw, el('b', '', 'New Hand')); add.onclick = () => openHand(); g.append(add); box.append(wide, g); page.append(box);
}
/** By Gold cost, then by name. The order is made when you come to a page and holds still while you work there; a card you add goes on top. */
function ordered(key, l) {
  if (S.order?.key !== key) S.order = { key, ids: [...l].sort((a, b) => (parseFloat(a.Cost) || 0) - (parseFloat(b.Cost) || 0) || a.Name.localeCompare(b.Name)).map(c => c.ID) };
  const has = new Set(S.order.ids), by = new Map(l.map(c => [c.ID, c])); S.order.ids.unshift(...l.map(c => c.ID).filter(i => !has.has(i))); return S.order.ids.map(i => by.get(i)).filter(Boolean);
}
function list(page, h, only) {
  const gone = h === 'Deleted', q = S.find.trim().toLowerCase(), l = cardsNow().filter(c => gone ? !live(c) && (BASE.has(c.ID) || !blank(c)) : live(c) && inHand(c, h) || c.ID === S.at && live(c)), rows = el('div', 'rows'), box = el('div', 'work'), aside = el('aside'); aside.id = 'side';
  if (!gone) { const t = el('div', 'tabs'); for (const [n, k, on, to] of [['All cards', l.length, !only, [h]], ['Changed', l.filter(changed).length, only, [h, 'Changed']]]) { const b = el('button', on ? 'on' : '', n); b.type = 'button'; const s = el('small', '', String(k)); if (n === 'Changed') { s.id = 'changed'; b.title = 'Changed here, and not in the game yet'; } b.append(s); b.onclick = () => go(...to); t.append(b); } page.append(t); }
  const show = ordered(h + (only ? '/Changed' : ''), l).filter(c => c.ID === S.at || (!only || changed(c)) && (!q || ['Name', 'Text', 'Kind', 'ID', CLAR].some(k => String(c[k] ?? '').toLowerCase().includes(q)))); let at = 0; box.append(rows, aside); page.append(box);
  const more = () => { rows.append(...show.slice(at, at += 60).map(c => entry(c.ID))); if (at >= show.length) return; const m = el('div', 'more', 'More…'); rows.append(m); new IntersectionObserver((x, o) => { if (!x[0].isIntersecting) return; o.disconnect(); m.remove(); more(); }, { root: page, rootMargin: '900px' }).observe(m); }; at = 0; const first = Math.max(60, show.findIndex(c => c.ID === S.at) + 20); rows.append(...show.slice(0, first).map(c => entry(c.ID))); at = first; if (at < show.length) more();
  if (!show.length) rows.append(el('div', 'more', gone ? 'Nothing deleted.' : q ? 'Nothing matches.' : only ? 'Nothing changed: every card here is as it is in the game.' : 'Nothing here yet.'));
}
function entry(id) {
  const c = card(id), on = S.at === id, e = el('div', 'entry' + (on ? ' edit' : '')); e.dataset.id = id; e.style.setProperty('--hue', COLOR.get(handsOf(c)[0])?.[1] || '#555b66'); if (on) { fields(e, id); return e; }
  if (!isNew(id)) { const i = el('img', 'thumb'); i.loading = 'lazy'; i.alt = ''; i.src = 'art/cards/' + id + '.webp'; e.append(i); } const b = el('div', 'body'), t = el('div', 'head'); if (VALUED.has(c.Kind) && String(c.Value ?? '').trim()) { const v = el('span', 'val', c.Value); v.style.color = RIM[c.Kind]; t.append(v); }
  t.append(el('b', '', c.Name || 'No name yet'), el('i', '', c.Kind)); if (live(c) && changed(c)) t.append(el('span', 'mark', isNew(id) ? 'New' : 'Changed')); if (String(c.Cost ?? '').trim()) { const g = el('span', 'gold', c.Cost); g.append(sign('coin')); t.append(g); } b.append(t, words(String(c.Text || '').trim() || 'No ability.', el('div', 'say'))); e.append(b);
  if (!live(c)) { const u = ib('revert', 'Put it back', x => { x.stopPropagation(); set(id, { Status: statusOf(c) }); render(true); }, 'Put it back'); e.append(u); return e; } e.tabIndex = 0; e.onclick = () => open_(id); e.onkeydown = x => { if (x.key === 'Enter' && x.target === e) { x.preventDefault(); open_(id); } }; return e;
}
const redraw = id => { const o = id && document.querySelector(`.entry[data-id="${CSS.escape(id)}"]`); if (!o) return false; if (live(card(id))) o.replaceWith(entry(id)); else o.remove(); return true; };
/** Open one card, or none. */
function open_(id) { const was = S.at; if (was === id) return; S.at = id; if (was && isNew(was) && !S.rows.has(was) && blank(card(was))) { drop(was); document.querySelector(`.entry[data-id="${CSS.escape(was)}"]`)?.remove(); } else redraw(was); redraw(id); side(); hud(); }
/** The card beside the list: as the game draws it, and what its words mean. It follows what you write. */
function side() {
  const s = $('#side'), id = S.at; if (!s) return; if (!id) { s.replaceChildren(el('div', 'none', 'Click a card to open it')); return; } const c = card(id), valued = VALUED.has(c.Kind), t = String(c.Text || '').trim(), v = String(c.Value ?? '').trim(), k = el('div', 'card'), old = s.querySelector('.card img.pic');
  k.style.setProperty('--rim', RIM[c.Kind] || '#fff'); if (!isNew(id)) { const src = 'art/cards/' + id + '.webp', i = old && old.getAttribute('src') === src ? old : el('img', 'pic'); if (i !== old) { i.alt = ''; i.src = src; } k.append(i); } if (valued && v) k.append(el('div', 'num', v)); const f = foot(c); if (f.length) { const r = el('div', 'foot'); for (const [n, much] of f) { r.append(sign(n)); if (much) r.append(el('span', '', much)); } k.append(r); }
  const p = el('div', 'tip'), h = el('div', 'thead'), n = el('div'); if (valued && v) h.append(el('div', 'tnum', v)); n.append(el('div', 'tname', c.Name || 'No name yet'), el('div', 'ttype', [c.Kind, c.Hand].filter(Boolean).join(' · '))); h.append(n); p.append(h, words(t || 'No ability.', el('div', 'ttext'))); if (String(c.Cost ?? '').trim()) { const g = el('div', 'tcost', c.Cost); g.append(sign('coin')); p.append(g); }
  const say = el('div', 'aside'); for (const [w, r, m] of WORDS) { r.lastIndex = 0; if (!r.test(t)) continue; const l = el('p'); if (SIGNS[w]) l.append(sign(SIGNS[w], 'in'), ' '); l.append(el('b', '', w + ':'), ' ' + m); say.append(l); } const y = s.scrollTop; s.replaceChildren(k, p, say); s.scrollTop = side.at === id ? y : 0; side.at = id;
}

/** A card's Hands, one drop-down each, and a small + for one more. In the sheet they stand as "Greed, Mist". */
const handsOf = c => { const l = String(c.Hand || '').split(',').map(h => h.trim()).map(h => COLOR.has(h) ? h : h === 'Spells' ? ALL : h === 'Mist' ? 'Blood' : h).filter((h, i, l) => HANDS.some(x => x[0] === h) && l.indexOf(h) === i); return l.includes(ALL) ? [ALL] : l; };
function handBox(id) {
  const x = el('div', 'fl'), box = el('div', 'handrow'); x.append(el('span', '', 'Hand'), box);
  const draw = l => {
    box.replaceChildren(...l.map((mine, n) => {
      const i = el('select'), h = HANDS.find(h => h[0] === mine); i.setAttribute('aria-label', n ? 'Hand ' + (n + 1) : 'Hand'); const none = new Option(n ? 'None' : 'Choose', ''); none.style.color = '#f1f1f4'; i.append(none);
      for (const [name, bg, fg] of HANDS) if (name === mine || !l.includes(name)) { const o = new Option(name, name, false, name === mine); o.style.background = bg; o.style.color = fg; i.append(o); }
      if (h) { i.style.background = i.style.borderColor = h[1]; i.style.color = h[2]; } i.onchange = () => { const to = i.value === ALL ? [ALL] : l.map((v, k) => k === n ? i.value : v).filter(Boolean); set(id, { Hand: to.join(', ') }); draw(to.length ? to : ['']); box.querySelectorAll('select')[Math.min(n, box.querySelectorAll('select').length - 1)].focus(); }; return i;
    }));
    if (l.every(Boolean) && l[0] !== ALL && l.length < HANDS.length - 1) { const p = el('button', 'plus'); p.type = 'button'; p.title = 'Add another Hand'; p.setAttribute('aria-label', p.title); p.innerHTML = SVG(ICON.plus, 14); p.onclick = () => { draw([...l, '']); [...box.querySelectorAll('select')].at(-1).focus(); }; box.append(p); }
  };
  const now = handsOf(card(id)); draw(now.length ? now : ['']); return x;
}

// ----- an open card -------------------------------------------------------------------------------------------------------------------------
function fields(e, id) {
  const c = card(id), field = (h, name, tag = 'input', cls = '', ph = '') => { const l = el('label', 'fl'), i = el(tag, cls); l.append(el('span', '', name), i); i.value = c[h] ?? ''; i.placeholder = ph; i.dataset.h = h; i.autocomplete = 'off'; const fit = () => { if (tag === 'textarea') { i.style.height = 'auto'; i.style.height = i.scrollHeight + 2 + 'px'; } }; i.oninput = () => { set(id, { [h]: i.value }); fit(); }; if (tag === 'textarea') requestAnimationFrame(fit); return l; };
  const a = el('div', 'row'), v = field('Value', 'Value', 'input', 'value', leastUsed(cardsNow().filter(x => live(x) && x.ID !== id))), co = field('Cost', 'Gold cost', 'input', 'cost'), n = field('Name', 'Name', 'input', 'name', 'Leave empty to have it named later'); n.classList.add('wide'); for (const x of [v, co]) x.querySelector('input').inputMode = 'numeric'; v.hidden = !VALUED.has(c.Kind); a.append(v, co, n);
  const b = el('div', 'row'), x = el('label', 'fl'), i = el('select'); for (const k of Q.kinds) i.append(new Option(k, k, false, k === c.Kind)); i.onchange = () => { set(id, { Kind: i.value }); v.hidden = !VALUED.has(i.value); }; x.append(el('span', '', 'Type'), i); const t = ib('revert', 'Back to how it is in the game', () => revert(id)); t.classList.add('take'); t.hidden = isNew(id); t.disabled = asIs(c); b.append(x, handBox(id), t, ib('no', 'Delete', () => remove(id)), ib('yes', 'Close (Esc)', () => open_(null)));
  e.append(a, b, field('Text', 'What it does', 'textarea', 'text'), field(CLAR, CLAR, 'textarea', '', 'How it works, if the text leaves a doubt'));
}
/** The card as it is in the game. */
function revert(id) { const c = card(id), b = BASE.get(id), keys = [...FIELDS, 'Kind', 'Hand'], was = Object.fromEntries(keys.map(h => [h, c[h] ?? ''])); set(id, Object.fromEntries(keys.map(h => [h, b[h]]))); redraw(id); toast('Back to how it is in the game.', false, () => { set(id, was); redraw(id); }); }
function drop(id) { delete S.drafts[id]; stale(); keepDrafts(); }
function remove(id) { const c = card(id); S.at = null; if (isNew(id) && !S.rows.has(id) && blank(c)) { drop(id); return render(true); } set(id, { Status: 'Delete' }); render(true); toast((c.Name || 'The card') + ' is deleted.', false, () => { set(id, { Status: statusOf(c) }); render(true); }); }
function addNew() {
  const h = here()[0], id = 'NEW-' + Date.now().toString(36).toUpperCase(); if (S.at) open_(null); S.find = $('#find').value = ''; S.drafts[id] = { ID: id, Hand: COLOR.has(h) ? h : '', Kind: 'Weapon', Place: String(Math.floor(Math.max(...cardsNow().map(c => parseFloat(c.Place) || 0).filter(n => n < 999999))) + 1), Status: 'Update' };
  stale(); keepDrafts(); S.at = id; if (h && h !== 'Deleted' && here()[1] !== 'Changed') render(); else { S.keep = true; go(COLOR.has(h) ? h : 'All cards'); if (!h) return; } $('.entry.edit .name')?.focus();
}


// ----- notes: tabs to write anything in. They are rows of the sheet's Words page (ID, Name, Text, Place, Status) -----------------------------
const N = { rows: new Map(), drafts: {}, at: null, saving: false, scroll: {}, timer: null }, NSTORE = 'enoch-notes-v1', NICON = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const note = id => ({ ...N.rows.get(id)?.v, ...N.drafts[id] }), noteIds = () => [...new Set([...N.rows.keys(), ...Object.keys(N.drafts)])].filter(id => note(id).Status !== 'Delete').sort((a, b) => parseFloat(note(a).Place) - parseFloat(note(b).Place));
const notesDirty = () => Object.keys(N.drafts), keepNotes = () => { try { localStorage.setItem(NSTORE, JSON.stringify({ drafts: N.drafts, at: N.at })); } catch (e) { /* the sheet still gets them */ } };
function notesFrom(t) { if (!t || !t.headers.includes('Text') || !t.headers.includes('Place')) return; N.rows = new Map(t.rows.map(r => { const v = {}; t.headers.forEach((h, i) => { if (h) v[h] = r.cells[i] ?? ''; }); return [v.ID, { row: r.row, v }]; }).filter(x => x[0])); keep('notes-v1', t); if ($('#notes').open && !notesDirty().length) drawNote(false); }
function setNote(v) { Object.assign(N.drafts[N.at] ||= N.rows.has(N.at) ? {} : { ID: N.at, Name: '', Text: '', Status: 'Update' }, v); keepNotes(); hud(); notesLater(); }
function notesLater(ms = 1200) { clearTimeout(N.timer); N.timer = setTimeout(saveNotes, ms); }
async function saveNotes() {
  const ids = notesDirty(); if (!ids.length || N.saving || !S.url) return hud(); N.saving = true; let bad = null; const edits = ids.map(id => ({ tab: 'Words', ref: id, row: N.rows.get(id)?.row || 0, match: { column: 'ID', value: id }, values: { Status: 'Update', ...N.drafts[id], ID: id } }));
  try {
    const j = await api({ edits }); for (const r of j.results) { if (!r.ok) { bad = new Error(r.error); continue; } const sent = edits.find(e => e.ref === r.ref).values, d = N.drafts[r.ref]; N.rows.set(r.ref, { row: r.row, v: { ...N.rows.get(r.ref)?.v, ...sent } }); for (const h in d) if (String(d[h]) === String(sent[h])) delete d[h]; if (!Object.keys(d).length) delete N.drafts[r.ref]; }
    if (j.rev) S.rev = Math.max(S.rev || 0, j.rev); keepNotes(); if (bad) throw bad; if (_conn[0] === 'bad') conn('ok', 'Saved');
  } catch (e) { bad = e; conn('bad', 'Not saved yet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. Your notes are kept here, and saved when it can be.' : e.message, true); notesLater(15000); } finally { N.saving = false; hud(); if (!bad && notesDirty().length) notesLater(); }
}
function addNote(name = '') { const l = noteIds(); N.at = 'N-' + Date.now().toString(36).toUpperCase(); setNote({ Name: name, Place: String(Math.max(0, ...l.map(x => parseFloat(note(x).Place) || 0)) + 1) }); }
function drawTabs() { $('#ntabs').replaceChildren(...noteIds().map(id => { const b = el('button', id === N.at ? 'on' : '', note(id).Name || 'Unnamed'); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === N.at); b.onclick = () => { N.scroll[N.at] = $('#ntext').scrollTop; N.at = id; keepNotes(); drawNote(); }; return b; })); $('#ntabs .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
function drawNote(focus = true) { if (!noteIds().includes(N.at)) N.at = noteIds()[0]; if (!N.at) addNote('Notes'); const c = note(N.at), t = $('#ntext'); drawTabs(); $('#nname').value = c.Name ?? ''; t.value = c.Text ?? ''; $('#ndel').className = 'btn'; $('#ndel').textContent = 'Delete'; if (focus) t.focus({ preventScroll: true }); t.scrollTop = N.scroll[N.at] || 0; }
function openNotes() { $('#notes').showModal(); drawNote(); hud(); }
function startNotes() {
  // made here and not in index.html: the browser may still hold an older page for a few minutes after an update
  const box = el('dialog'); box.id = 'notes'; box.setAttribute('aria-label', 'Notes'); box.innerHTML = `<div class="ntop"><div id="ntabs" role="tablist"></div><button class="ib" id="nnew" type="button" title="New note"></button><button class="ib" id="nclose" type="button" title="Close (Esc)"></button></div><div class="nname"><input type="text" id="nname" aria-label="Name of this note" placeholder="Name of this note" autocomplete="off"><span id="nconn"></span><button class="btn" id="ndel" type="button">Delete</button></div><textarea id="ntext" aria-label="Note" placeholder="Write anything here"></textarea>`; document.body.append(box);
  try { const o = JSON.parse(localStorage.getItem(NSTORE) || '{}'); N.drafts = o.drafts || {}; N.at = o.at || null; } catch (e) { /* first visit */ } $('#nnew').innerHTML = SVG(ICON.plus); $('#nclose').innerHTML = SVG(NICON); for (const k of ['nnew', 'nclose']) $('#' + k).setAttribute('aria-label', $('#' + k).title);
  $('#nname').oninput = () => { setNote({ Name: $('#nname').value }); drawTabs(); }; $('#ntext').oninput = () => setNote({ Text: $('#ntext').value }); $('#nnew').onclick = () => { N.scroll[N.at] = $('#ntext').scrollTop; addNote(); drawNote(false); $('#nname').focus(); }; $('#nclose').onclick = () => $('#notes').close(); $('#notes').addEventListener('close', () => { N.scroll[N.at] = $('#ntext').scrollTop; saveNotes(); });
  $('#ndel').onclick = () => { const b = $('#ndel'); if (!b.classList.contains('sure')) { b.className = 'btn sure'; b.textContent = 'Really delete?'; return; } setNote({ Status: 'Delete' }); N.at = null; drawNote(); }; $('#ndel').onblur = () => { $('#ndel').className = 'btn'; $('#ndel').textContent = 'Delete'; };
}

// ----- a new Hand: a name and a color. It is a row of the sheet's Hands page (ID, Name, Color, Place, Status) ----------------------------------
const H = { rows: new Map(), drafts: {}, at: null, saving: false, timer: null, color: '' }, HSTORE = 'enoch-hands-v1', PAINTS = ['#23b5a6', '#e86fa8', '#5cb8f2', '#6a5ae0', '#d9551f', '#8c1f45', '#c4f04a', '#d9c9a3', '#5f6f3a', '#f2f2f5', '#3a3f4b'];
const hand = id => ({ ...H.rows.get(id)?.v, ...H.drafts[id] }), handsDirty = () => Object.keys(H.drafts), madeHand = name => [...new Set([...H.rows.keys(), ...handsDirty()])].find(id => hand(id).Status !== 'Delete' && hand(id).Name === name);
/** Black or white, whichever is easier to read on a color. */
const onIt = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#0c0c10' : '#fff'; };
function handsNow() { const l = [...new Set([...H.rows.keys(), ...handsDirty()])].map(hand).filter(h => h.Status !== 'Delete' && h.Name && !OWN.some(o => o[0] === h.Name)).sort((a, b) => parseFloat(a.Place) - parseFloat(b.Place)).map(h => { const c = /^#[0-9a-f]{6}$/i.test(h.Color) ? h.Color : '#555b66'; return [h.Name, c, onIt(c)]; }); HANDS.splice(0, HANDS.length, ...OWN, ...l); COLOR.clear(); for (const h of HANDS) COLOR.set(h[0], h); stale(); }
function handsFrom(t) { if (t?.headers.includes('Color')) { H.rows = new Map(t.rows.map(r => { const v = {}; t.headers.forEach((h, i) => { if (h) v[h] = r.cells[i] ?? ''; }); return [v.ID, { row: r.row, v }]; }).filter(x => x[0])); keep('hands-v1', t); } handsNow(); }
function setHand(id, v) { Object.assign(H.drafts[id] ||= {}, v); try { localStorage.setItem(HSTORE, JSON.stringify(H.drafts)); } catch (e) { /* the sheet still gets it */ } handsNow(); hud(); saveHands(); }
async function saveHands() {
  const ids = handsDirty(); if (!ids.length || H.saving || !S.url) return hud(); H.saving = true; clearTimeout(H.timer); let bad = null; const edits = ids.map(id => ({ tab: 'Hands', ref: id, row: H.rows.get(id)?.row || 0, match: { column: 'ID', value: id }, values: { Status: 'Changed', ...H.drafts[id], ID: id } }));
  try {
    const j = await api({ edits }); for (const r of j.results) { if (!r.ok) { bad = new Error(r.error); continue; } const sent = edits.find(e => e.ref === r.ref).values, d = H.drafts[r.ref]; H.rows.set(r.ref, { row: r.row, v: { ...H.rows.get(r.ref)?.v, ...sent } }); for (const h in d) if (String(d[h]) === String(sent[h])) delete d[h]; if (!Object.keys(d).length) delete H.drafts[r.ref]; }
    if (j.rev) S.rev = Math.max(S.rev || 0, j.rev); localStorage.setItem(HSTORE, JSON.stringify(H.drafts)); const heads = ['ID', 'Name', 'Color', 'Place', 'Status']; keep('hands-v1', { headers: heads, rows: [...H.rows.values()].map(r => ({ row: r.row, cells: heads.map(h => r.v[h] ?? '') })) }); if (bad) throw bad; if (_conn[0] === 'bad') conn('ok', 'Saved');
  } catch (e) { bad = e; conn('bad', 'Not saved yet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. The Hand is kept here, and saved when it can be.' : e.message, true); H.timer = setTimeout(saveHands, 15000); } finally { H.saving = false; hud(); if (!bad && handsDirty().length) saveHands(); }
}
function startHands() {
  const box = el('dialog'); box.id = 'hand'; box.setAttribute('aria-labelledby', 'htitle'); box.innerHTML = `<form><h3 id="htitle"></h3><div class="hmake"><div><div class="f"><label for="hname">Name</label><input type="text" id="hname" autocomplete="off" maxlength="30"></div><div class="f"><label>Color</label><div id="hpaints"></div></div></div><div class="tile" id="hsee"><span class="sw">${SVG(ICON.cards, 30)}</span><b></b></div></div><div class="msg bad" id="hmsg"></div><div class="actions"><button class="btn" id="hdel" type="button">Delete</button><button class="btn" id="hno" type="button">Cancel</button><button class="btn primary" id="hyes"></button></div></form>`; document.body.append(box);
  try { H.drafts = JSON.parse(localStorage.getItem(HSTORE) || '{}') || {}; } catch (e) { /* first visit */ } $('#hno').onclick = () => box.close(); $('#hname').oninput = () => { $('#hmsg').textContent = ''; seeHand(); }; box.querySelector('form').onsubmit = e => { e.preventDefault(); takeHand(); };
  $('#hdel').onclick = () => { const id = H.at, was = hand(id); box.close(); setHand(id, { Status: 'Delete' }); go(); toast(was.Name + ' is deleted.', false, () => { setHand(id, { Status: 'Changed' }); render(true); }); };
}
function seeHand() { const s = $('#hsee .sw'); s.style.background = H.color; s.style.color = onIt(H.color); $('#hsee b').textContent = $('#hname').value.trim() || 'Name'; for (const b of $('#hpaints').children) { const own = b.tagName === 'LABEL', on = own ? !PAINTS.includes(H.color) : b.dataset.c === H.color; b.classList.toggle('on', on); if (own) { b.style.background = on ? H.color : ''; b.style.color = on ? onIt(H.color) : ''; } else b.setAttribute('aria-pressed', on); } }
/** id: the Hand to change; none: a new one. */
function openHand(id = null) {
  const c = id ? hand(id) : {}, full = id && cardsNow().some(x => live(x) && inHand(x, c.Name)); H.at = id; H.color = c.Color || PAINTS.find(p => !HANDS.some(h => h[1] === p)) || PAINTS[0]; $('#htitle').textContent = id ? 'Change this Hand' : 'New Hand'; $('#hyes').textContent = id ? 'Save' : 'Create'; $('#hname').value = c.Name || ''; $('#hmsg').textContent = ''; $('#hdel').hidden = !id; $('#hdel').disabled = !!full; $('#hdel').title = full ? 'It still has cards. Give them another Hand first.' : '';
  const own = el('label', '', '+'), pick = el('input'); own.title = 'Any other color'; pick.type = 'color'; pick.value = H.color; pick.setAttribute('aria-label', own.title); pick.oninput = () => { H.color = pick.value; seeHand(); }; own.append(pick); $('#hpaints').replaceChildren(...PAINTS.map(p => { const b = el('button'); b.type = 'button'; b.dataset.c = p; b.style.background = p; b.setAttribute('aria-label', p); b.onclick = () => { H.color = p; seeHand(); }; return b; }), own); seeHand(); $('#hand').showModal(); $('#hname').focus();
}
function takeHand() {
  const name = $('#hname').value.trim().replace(/\s+/g, ' '), id = H.at, was = id && hand(id).Name, no = m => { $('#hmsg').textContent = m; $('#hname').focus(); }; if (!name) return no('Give it a name.'); if (name.includes(',')) return no('A comma can’t be in the name.');
  if ([...HANDS.map(h => h[0]).filter(n => n !== was), 'All cards', 'Deleted', 'None'].some(n => n.toLowerCase() === name.toLowerCase())) return no('That name is taken.');
  const mine = was && was !== name ? cardsNow().filter(c => handsOf(c).includes(was)) : []; $('#hand').close();
  if (id) setHand(id, { Name: name, Color: H.color }); else setHand('H-' + Date.now().toString(36).toUpperCase(), { Name: name, Color: H.color, Place: String(Math.max(0, ...[...H.rows.keys(), ...handsDirty()].map(x => parseFloat(hand(x).Place) || 0)) + 1), Status: 'Changed' });
  for (const c of mine) set(c.ID, { Hand: c.Hand.split(', ').map(h => h === was ? name : h).join(', '), Status: c.Status }); // (its cards go by its new name)
  if (name === was) render(true); else go(name);
}

// ----- settings, and starting -----------------------------------------------------------------------------------------------------------------
function openSetup() { $('#setUrl').value = S.url; $('#setKey').value = S.key; $('#setMsg').className = 'msg'; $('#setMsg').textContent = ''; $('#setup').showModal(); }
async function start() {
  // the whole page is made here and not in index.html: the browser may still hold an older page for a few minutes after an update
  $('#top').innerHTML = '<div id="bar"><button class="ib" id="back" type="button" title="Back"></button><h1 id="title"></h1><label id="search"><input id="find" type="search" placeholder="Search" aria-label="Search the cards" autocomplete="off"></label><span id="conn"></span></div>'; $('main').replaceWith(Object.assign(el('main'), { id: 'page' })); const bar = $('#bar');
  bar.append(Object.assign(ib('pen', 'Change this Hand', () => openHand(madeHand(here()[0]))), { id: 'pen' }), Object.assign(ib('no', 'Deleted cards', () => go('Deleted')), { id: 'bin' }), Object.assign(ib('plus', 'New card', addNew, 'New card'), { id: 'new' })); const nb = el('button', 'btn', 'Notes'); nb.type = 'button'; nb.onclick = openNotes; bar.append(nb, ib('gear', 'Settings', openSetup)); $('#search').insertAdjacentHTML('afterbegin', SVG(ICON.search, 16)); $('#back').innerHTML = SVG(ICON.back); $('#back').setAttribute('aria-label', 'Back');
  loadStore(); startNotes(); startHands(); $('#back').onclick = () => { if (S.find) { S.find = $('#find').value = ''; S.order = null; if (!here().length) return render(); } go(); }; let ft; $('#find').oninput = () => { clearTimeout(ft); ft = setTimeout(() => { S.find = $('#find').value; S.at = null; render(); }, 120); };
  addEventListener('hashchange', () => { if (!S.keep) S.at = null; S.order = null; render(); if (S.keep) { S.keep = false; $('.entry.edit .name')?.focus(); } }); if (window.SHEET_LINK?.sheet) $('#toSheet').href = window.SHEET_LINK.sheet; else $('#toSheet').hidden = true;
  $('#setClose').onclick = () => $('#setup').close(); $('#setTest').onclick = async () => { S.url = $('#setUrl').value.trim(); S.key = $('#setKey').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(S.url)) { $('#setMsg').textContent = 'That is not the sheet’s web app link.'; $('#setMsg').className = 'msg bad'; return; } keepDrafts(); await reload(); $('#setMsg').textContent = _conn[1]; };
  document.addEventListener('keydown', e => { if ($('#setup').open || $('#hand').open) return; const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey; if ($('#notes').open) { if (cmd && k === 's') { e.preventDefault(); saveNotes(); } return; } if (cmd && k === 's') { e.preventDefault(); save(); } else if (cmd && k === 'f') { e.preventDefault(); $('#find').select(); } else if (k === 'escape' && S.at) { document.activeElement?.blur(); open_(null); } });
  const [t, nt, ht] = await Promise.all([kept('queue-v3'), kept('notes-v1'), kept('hands-v1')]); handsFrom(ht); notesFrom(nt); if (t) rows(t); for (const id in S.drafts) if (isNew(id) && !S.rows.has(id) && blank(card(id))) delete S.drafts[id]; stale(); render();
  await reload(); if (dirty().length) save(); if (notesDirty().length) saveNotes(); saveHands();
  // stay in step with the sheet: a small question every 20 seconds, and everything again only when something in it has changed
  const look = async () => { if (!S.url || S.saving || dirty().length || N.saving || notesDirty().length || H.saving || handsDirty().length || document.hidden || typing()) return; try { const j = await api(null, '&rev=1'); if (String(j.rev) !== String(S.rev)) { S.touched = false; reload(); } else if (_conn[0] === 'bad') conn('ok', 'Saved'); } catch (e) { conn('bad', 'Can’t reach the sheet'); } }; setInterval(look, 20000); document.addEventListener('visibilitychange', look);
  addEventListener('beforeunload', () => { if (dirty().length || notesDirty().length || handsDirty().length) { _leaving = true; save(); saveNotes(); saveHands(); } });
}
document.addEventListener('DOMContentLoaded', start);