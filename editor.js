// Book of Enoch: the card queue. One card at a time: as the game draws it on the left, what is written on it on the right, to keep, change or cut.
// What you write goes to the Google Sheet through the web app in sheet/Code.gs (link and key in sheet_link.js). A card gets its row there the first time you touch it.
'use strict';
const $ = s => document.querySelector(s), STORE = 'enoch-queue-v3', BOX = 'enoch-editor', Q = window.QUEUE, CLAR = 'Mechanical clarifications', FIELDS = ['Name', 'Value', 'Cost', 'Text', CLAR], VALUED = new Set(['Weapon', 'Armor', 'Curio']); // (an Enchantment and a Vision have no value)
// the Hands while the cards are being written (the user's working names; the game's names come later): name, color, color of the words on it
const HANDS = [['Savage', '#2f9e4f', '#fff'], ['Blood', '#c9303c', '#fff'], ['Echo', '#2748a8', '#fff'], ['Grave', '#7d43bd', '#fff'], ['Greed', '#f6dc2e', '#0c0c10'], ['Pride', '#b07a35', '#fff'], ['Growth', '#a5e887', '#0c0c10'], ['Motion', '#f28a26', '#0c0c10'], ['Neutral', '#8f939c', '#0c0c10']], ALL = 'Neutral'; // Neutral stands for every Hand at once, so it is never beside another
const S = { url: '', key: '', headers: [], rows: new Map(), drafts: {}, saving: false, rev: null, at: null, after: {}, touched: false };
const SVG = (d, n = 20) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = { back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', next: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', keep: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>', yes: '<path d="M20 6 9 17l-5-5"/>', no: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  later: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>', revert: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>' };
function el(t, c, text) { const e = document.createElement(t); if (c) e.className = c; if (text != null) e.textContent = text; return e; }

// ----- the cards: the queue as it begins, the sheet's rows on top, and what isn't saved yet on top of that ---------------------
const BASE = new Map(Q.cards.map(([id, h, k, Name, Value, Cost, Text, clar], i) => [id, { ID: id, Hand: Q.hands[h], Kind: Q.kinds[k], Name, Value, Cost, Text, [CLAR]: clar, Place: String(i + 1), Status: '' }]));
const END = '(?:s|d|ed|ped|ing|es)?', ANY = w => w.replace(/^(Fresh|In|Adjacent|Damaged)/, m => '[' + m[0] + m[0].toLowerCase() + ']' + m.slice(1)), WORDS = Q.words.filter(w => !Q.everyday.includes(w[0])).map(([w, t]) => [w, new RegExp('(?<![\\w’])' + ANY(w) + END + '(?![\\w’])', 'g'), t]);
/** Is it still the game's own card, in the Hand it was given? */
const asIs = c => { const b = BASE.get(c.ID); return !!b && [...FIELDS, 'Kind'].every(h => String(c[h] ?? '').trim() === b[h].trim()) && handsOf(c).join() === handsOf(b).join(); };
const YES = s => s === 'Good' || s === 'Changed'; // Good: kept as it was. Changed: confirmed with something changed, or new
const card = id => { const c = { ...BASE.get(id), ...S.rows.get(id)?.v, ...S.drafts[id] }; if (!(parseFloat(c.Place) > 0)) c.Place = BASE.get(id)?.Place || '999999'; c.Hand = handsOf(c).join(', '); return c; };
const done = c => YES(c.Status) || c.Status === 'Delete', isNew = id => !BASE.has(id), blank = c => !FIELDS.some(h => String(c[h] ?? '').trim());
/** What still has to be filled in before a card can be confirmed. Only a Weapon, Armor or Curio has a value. */
const lacking = c => [...(VALUED.has(c.Kind) ? ['Value'] : []), 'Cost', 'Kind', 'Hand'].filter(h => !String(c[h] ?? '').trim()).map(h => h === 'Kind' ? 'Type' : h);
const lock = () => { const b = $('#acts .yes'); if (!b || !S.at) return; const c = card(S.at), same = asIs(c), l = same ? [] : lacking(c), t = $('#mine .take'); if (b.dataset.same !== String(same)) { b.dataset.same = same; b.classList.toggle('keep', same); b.innerHTML = SVG(ICON[same ? 'keep' : 'yes'], 28); } b.disabled = l.length > 0; b.title = l.length ? 'Still needed: ' + l.join(', ') : same ? 'Good as is (Ctrl+Enter)' : 'Confirm your changes (Ctrl+Enter)'; b.setAttribute('aria-label', b.title); if (t) t.disabled = same; };
/** The value from 1 to 10 that the fewest confirmed cards have; the highest of them on a tie. Shown dim in an empty value box. */
function leastUsed(cards) { const n = Array(11).fill(0); for (const c of cards) { const v = Number(String(c.Value ?? '').trim() || NaN); if (YES(c.Status) && VALUED.has(c.Kind) && v >= 1 && v <= 10 && v % 1 === 0) n[v]++; } let best = 10; for (let v = 9; v >= 1; v--) if (n[v] < n[best]) best = v; return best; }
const hint = () => { const i = $('#mine .value'); if (i) i.placeholder = !VALUED.has(card(S.at)?.Kind) ? '' : leastUsed(all().filter(x => x.done).map(x => card(x.id))); };
let _all = null; const stale = () => { _all = null; }, seen = new Set(); // seen: finished since the page was opened, so the back button still reaches them
/** Every card there was to go through, finished or not, in the queue's order. */
function all() { return _all ||= [...new Set([...BASE.keys(), ...S.rows.keys(), ...Object.keys(S.drafts)])].map((id, i) => { const c = card(id); return { id, at: parseFloat(c.Place), i, done: done(c) }; }).sort((a, b) => a.at - b.at || a.i - b.i); }
/** What the queue shows: only what is left. */
const order = () => all().filter(x => !x.done || x.id === S.at || seen.has(x.id));
const front = () => order().find(x => !x.done)?.id ?? null, spot = id => order().findIndex(x => x.id === id);
function set(id, values) { const d = S.drafts[id] ||= {}; if (!S.rows.has(id)) Object.assign(d, { ...BASE.get(id), Status: 'Update' }, { ...d }); Object.assign(d, values); if (!('Status' in values) && YES(card(id).Status)) d.Status = asIs(card(id)) ? 'Good' : 'Changed'; if ('Place' in values || 'Status' in values) stale(); S.touched = true; keepDrafts(); hud(); if (id === S.at) left(); later(); }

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
    const was = S.at, first = was === front(); rows(t); notesFrom(j.tabs.Words); S.rev = j.rev; keep('queue-v3', table()); conn('ok', 'Saved'); if (!S.touched || !was) show(first || !was ? front() : was); else hud();
  } catch (e) { conn('bad', 'Can’t reach the sheet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you write is kept here until it can.' : e.message, true); }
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
  const c = $('#conn'), l = all(), n = l.filter(x => x.done).length, gone = l.filter(x => card(x.id).Status === 'Delete').length; c.className = _conn[0]; c.textContent = _conn[0] === 'ok' && (dirty().length || notesDirty().length) ? 'Writing' : _conn[1]; $('#nconn').textContent = c.textContent;
  $('#count').innerHTML = `${(l.length - n).toLocaleString('en-GB')} <small>left</small>`; $('#count').title = $('#track').title = `${(n - gone).toLocaleString('en-GB')} confirmed, ${gone.toLocaleString('en-GB')} marked delete, ${(l.length - n).toLocaleString('en-GB')} to go`; $('#fill').style.width = n / l.length * 100 + '%'; if (n) $('#fill').style.minWidth = '4px';
  const use = {}; for (const x of l) { const q = card(x.id); if (YES(q.Status)) for (const h of q.Hand === ALL ? HANDS.map(h => h[0]) : q.Hand ? handsOf(q) : ['']) use[h] = (use[h] || 0) + 1; } const box = $('#hands'); if (box) for (const s of box.children) { const k = use[s.dataset.hand] || 0; s.lastChild.textContent = k.toLocaleString('en-GB'); if (!s.dataset.hand) s.hidden = !k; }
  lock(); hint(); const i = S.at ? spot(S.at) : order().length; $('#back').disabled = i <= 0; $('#next').hidden = !S.at || S.at === front();
}
let _tt; function toast(m, bad, undo) { const t = $('#toast'); t.replaceChildren(el('span', '', m)); if (undo) { const b = el('button', '', 'Undo'); b.type = 'button'; b.onclick = () => { t.className = ''; undo(); }; t.append(b); } t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(_tt); _tt = setTimeout(() => { t.className = ''; }, undo ? 8000 : 4200); }

// ----- the left half: the card as the game draws it, and what its words mean. It follows what is written on the right -----------------------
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
function left() {
  const s = $('#from'), id = S.at; if (!id) { const d = el('div', 'none', 'Nothing left in the queue.'); s.replaceChildren(d); return; } const c = card(id), valued = VALUED.has(c.Kind), t = String(c.Text || '').trim(), v = String(c.Value ?? '').trim(), d = el('div', 'src'), k = el('div', 'card'), old = s.querySelector('.card img.pic');
  k.style.setProperty('--rim', RIM[c.Kind] || '#fff'); if (!isNew(id)) { const src = 'art/cards/' + id + '.webp', i = old && old.getAttribute('src') === src ? old : el('img', 'pic'); if (i !== old) { i.alt = ''; i.src = src; } k.append(i); } if (valued && v) k.append(el('div', 'num', v)); const f = foot(c); if (f.length) { const r = el('div', 'foot'); for (const [n, much] of f) { r.append(sign(n)); if (much) r.append(el('span', '', much)); } k.append(r); }
  const p = el('div', 'tip'), h = el('div', 'thead'), n = el('div'); if (valued && v) h.append(el('div', 'tnum', v)); n.append(el('div', 'tname', c.Name || 'No name yet'), el('div', 'ttype', [c.Kind, c.Hand].filter(Boolean).join(' · '))); h.append(n); p.append(h, words(t || 'No ability.', el('div', 'ttext'))); if (String(c.Cost ?? '').trim()) { const g = el('div', 'tcost', c.Cost); g.append(sign('coin')); p.append(g); } const both = el('div', 'both'); both.append(k, p); d.append(both);
  const say = el('div', 'aside'); for (const [w, r, m] of WORDS) { r.lastIndex = 0; if (!r.test(t)) continue; const l = el('p'); if (SIGNS[w]) l.append(sign(SIGNS[w], 'in'), ' '); l.append(el('b', '', w + ':'), ' ' + m); say.append(l); } d.append(say); const y = s.scrollTop; s.replaceChildren(d); s.scrollTop = left.at === id ? y : 0; left.at = id;
  const next = order()[spot(id) + 1]?.id; if (next && !isNew(next)) new Image().src = 'art/cards/' + next + '.webp';
}

/** A card's Hands, one drop-down each, and a small + for one more. In the sheet they stand as "Greed, Mist". */
const handsOf = c => { const l = String(c.Hand || '').split(',').map(h => h.trim().replace(/^Spells$/, ALL).replace(/^Mist$/, 'Blood')).filter((h, i, l) => HANDS.some(x => x[0] === h) && l.indexOf(h) === i); return l.includes(ALL) ? [ALL] : l; };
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

// ----- the right half: your version ----------------------------------------------------------------------------------------------------
function right() {
  const s = $('#mine'), id = S.at; s.scrollTop = 0; if (!id) { const d = el('div', 'none', 'That is every card. Well done!'); s.replaceChildren(d); return; }
  const c = card(id), w = el('div', 'write'), field = (h, name, tag = 'input', cls = '', ph = '') => { const l = el('label', 'fl'), i = el(tag, cls); l.append(el('span', '', name), i); i.value = c[h] ?? ''; i.placeholder = ph; i.dataset.h = h; i.autocomplete = 'off'; i.oninput = () => set(id, { [h]: i.value }); return l; };
  if (done(c)) w.append(el('div', 'state ' + (YES(c.Status) ? 'Good' : c.Status), YES(c.Status) ? (c.Status === 'Good' ? 'Kept as is. You can still change it.' : 'Confirmed, with your changes. You can still change it.') : 'Marked delete. Confirm it or circle back to keep it.'));
  const a = el('div', 'row'), v = field('Value', 'Value', 'input', 'value'), n = field('Name', 'Name', 'input', 'name', 'Leave empty to have it named later'); n.classList.add('wide'); v.querySelector('input').inputMode = 'numeric'; v.hidden = !VALUED.has(c.Kind); const co = field('Cost', 'Gold cost', 'input', 'cost'); co.querySelector('input').inputMode = 'numeric'; a.append(v, co, n);
  const b = el('div', 'row'), pick = (h, l, name) => { const x = el('label', 'fl'), i = el('select'); for (const [k, t] of l) i.append(new Option(t, k, false, k === c[h])); i.onchange = () => { set(id, { [h]: i.value }); if (h === 'Kind') { v.hidden = !VALUED.has(i.value); hint(); } }; x.append(el('span', '', name), i); return x; };
  b.append(pick('Kind', Q.kinds.map(k => [k, k]), 'Type'), handBox(id));
  const t = el('button', 'take'); t.type = 'button'; t.title = 'Back to how it was before your changes'; t.setAttribute('aria-label', t.title); t.innerHTML = SVG(ICON.revert); t.hidden = isNew(id); t.onclick = () => revert(id); const nb = el('button', 'btn notes', 'Notes'); nb.type = 'button'; nb.onclick = openNotes; b.append(nb, t);
  const x = field('Text', 'What it does', 'textarea', 'text'), y = field(CLAR, CLAR, 'textarea', '', 'How it works, if the text leaves a doubt'); x.classList.add('grow'); y.querySelector('textarea').rows = 5; w.append(a, b, x, y);
  const acts = el('div'); acts.id = 'acts'; for (const [k, title, f] of [['no', 'Delete: mark it to be cut', () => finish('Delete')], ['later', 'Circle back: to the end of the queue', () => finish('')], ['yes', 'Confirm (Ctrl+Enter)', () => finish('Good')]]) { const u = el('button', k); u.type = 'button'; u.title = title; u.setAttribute('aria-label', title); u.innerHTML = SVG(ICON[k], 28); u.onclick = f; acts.append(u); } s.replaceChildren(w, acts); lock(); hint();
}
/** The card as it was before anything was changed here. */
function revert(id) {
  const c = card(id), b = BASE.get(id), keys = [...FIELDS, 'Kind', 'Hand'], was = Object.fromEntries(keys.map(h => [h, c[h] ?? ''])); set(id, Object.fromEntries(keys.map(h => [h, b[h]]))); right(); toast('Back to how it was.', false, () => { set(id, was); if (S.at === id) right(); });
}

// ----- going through them -----------------------------------------------------------------------------------------------------------------
function show(id) { const was = S.at; S.at = id; if (was && was !== id && isNew(was) && !S.rows.has(was) && blank(card(was))) drop(was); hud(); left(); right(); }
function drop(id) { delete S.drafts[id]; stale(); keepDrafts(); }
function finish(status) {
  const id = S.at; if (!id) return; const c = card(id), l = order(), nx = l[spot(id) + 1]?.id, wasDone = done(c), back = S.after[id]; delete S.after[id];
  if (status === 'Good' && !asIs(c) && lacking(c).length) { toast('Still needed: ' + lacking(c).join(', ') + '.', true); return; }
  if (status === 'Good' && !BASE.has(id) && blank(c)) { toast('Write something first, or circle back to it.', true); $('#mine .text').focus(); return; }
  if (status === '' && !wasDone && l.filter(x => !x.done).length === 1) { toast('This is the last one left.', true); return; }
  if (status !== 'Good' && isNew(id) && !S.rows.has(id) && blank(c)) { drop(id); S.at = null; return show(back || front()); }
  if (status) seen.add(id); else seen.delete(id); set(id, status ? { Status: status === 'Good' && !asIs(c) ? 'Changed' : status } : { Status: 'Update', Place: String(Math.floor(Math.max(...all().map(x => x.at))) + 1) }); later(60); show(back && back !== id && BASE.has(back) | S.rows.has(back) | back in S.drafts ? back : wasDone && nx ? nx : front());
}
function addNew() {
  const id = S.at, l = order(), i = id ? spot(id) : l.length, c = id ? card(id) : null; if (id && isNew(id) && blank(c)) { $('#mine .name').focus(); return; } const lo = l[i - 1]?.at ?? 0, hi = id ? l[i].at : lo + 2, to = 'NEW-' + Date.now().toString(36).toUpperCase();
  S.drafts[to] = { ID: to, Hand: c ? c.Hand : '', Kind: 'Weapon', Place: String((lo + hi) / 2), Status: 'Update' }; if (id) S.after[to] = id; stale(); keepDrafts(); later(60); show(to); $('#mine .name').focus();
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

// ----- settings, and starting -----------------------------------------------------------------------------------------------------------------
function openSetup() { $('#setUrl').value = S.url; $('#setKey').value = S.key; $('#setMsg').className = 'msg'; $('#setMsg').textContent = ''; $('#setup').showModal(); }
async function start() {
  const hb = el('div'); hb.id = 'hands'; hb.title = 'Confirmed cards in each Hand. Neutral cards count in every one.'; for (const [n, bg, fg] of [...HANDS, ['', '', '']]) { const s = el('span', '', n || 'No Hand'); s.dataset.hand = n; s.style.background = bg; s.style.color = fg; s.append(el('b', '', '0')); hb.append(s); } $('#top').append(hb);
  loadStore(); startNotes(); for (const [k, i] of [['back', 'back'], ['next', 'next'], ['new', 'plus'], ['gear', 'gear']]) { $('#' + k).innerHTML = SVG(ICON[i]); $('#' + k).setAttribute('aria-label', $('#' + k).title); }
  $('#back').onclick = () => { const i = S.at ? spot(S.at) : order().length; if (i > 0) show(order()[i - 1].id); }; $('#next').onclick = () => { const n = order()[spot(S.at) + 1]; show(n ? n.id : front()); }; $('#new').onclick = addNew; $('#gear').onclick = openSetup; if (window.SHEET_LINK?.sheet) $('#toSheet').href = window.SHEET_LINK.sheet; else $('#toSheet').hidden = true;
  $('#setClose').onclick = () => $('#setup').close(); $('#setTest').onclick = async () => { S.url = $('#setUrl').value.trim(); S.key = $('#setKey').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(S.url)) { $('#setMsg').textContent = 'That is not the sheet’s web app link.'; $('#setMsg').className = 'msg bad'; return; } keepDrafts(); await reload(); $('#setMsg').textContent = _conn[1]; };
  document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || $('#setup').open) return; if ($('#notes').open) { if (e.key.toLowerCase() === 's') { e.preventDefault(); saveNotes(); } return; } if (e.key === 'Enter') { e.preventDefault(); finish('Good'); } else if (e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
  const [t, nt] = await Promise.all([kept('queue-v3'), kept('notes-v1')]); notesFrom(nt); if (t) rows(t); for (const id in S.drafts) if (isNew(id) && !S.rows.has(id) && blank(card(id))) delete S.drafts[id]; stale(); if (t) show(front()); else hud();
  await reload(); if (!S.at) show(front()); if (dirty().length) save(); if (notesDirty().length) saveNotes();
  // stay in step with the sheet: a small question every 20 seconds, and everything again only when something in it has changed
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ''), look = async () => { if (!S.url || S.saving || dirty().length || N.saving || notesDirty().length || document.hidden || typing()) return; try { const j = await api(null, '&rev=1'); if (String(j.rev) !== String(S.rev)) { S.touched = false; reload(); } else if (_conn[0] === 'bad') conn('ok', 'Saved'); } catch (e) { conn('bad', 'Can’t reach the sheet'); } }; setInterval(look, 20000); document.addEventListener('visibilitychange', look);
  addEventListener('beforeunload', () => { if (dirty().length || notesDirty().length) { _leaving = true; save(); saveNotes(); } });
}
document.addEventListener('DOMContentLoaded', start);
