// Book of Enoch: the content editor. Every card that is in the game: choose a Hand, click a card, write.
// What you write goes to the Google Sheet through the web app in sheet/Code.gs (link and key in sheet_link.js). Tools/pull_editor.mjs brings it into the game.
'use strict';
const $ = s => document.querySelector(s), STORE = 'enoch-editor-v3', BOX = 'enoch-editor', E = window.ENOCH;
const TABS = {
  Cards: { id: 'ID' },
  Enemies: { id: 'ID', one: 'enemy', icon: 'skull', about: 'What fills the row against you', tint: '#c98f88', fields: ['Value', 'Name', 'Text', 'Picture'] },
  Omens: { id: 'ID', one: 'omen', icon: 'eye', about: 'What happens when you click one', tint: '#cfa878', fields: ['Name', 'Text'] },
  Hands: { id: 'ID', one: 'Hand', icon: 'user', about: 'The ten you can play', tint: '#8fb89d', fields: ['Name', 'Text'], locked: true },
  Words: { id: 'Word', one: 'word', icon: 'book', about: 'What each keyword means', tint: '#8db4c0', fields: ['Word', 'Meaning'] },
  Settings: { id: 'Setting', one: 'number', icon: 'gear', about: 'Prices, HP and the like', tint: '#a5adaa', fields: ['Setting', 'Value', 'What it does'], locked: true },
};
const CLAR = 'Mechanical clarifications', TITLE = t => t === 'Words' ? 'Word' : t === 'Settings' ? 'Setting' : 'Name', TEXT = t => t === 'Words' ? 'Meaning' : t === 'Settings' ? 'What it does' : 'Text';
const S = { url: '', key: '', data: null, alias: {}, drafts: {}, saving: false, rev: null, at: 0, sel: null, find: '', shown: 60 };

// ----- keeping things in this browser -----------------------------------------------------------------------
function loadStore() { let st = {}; try { st = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { /* first visit */ } const L = window.SHEET_LINK || {}; S.url = st.url || L.url || ''; S.key = st.key || L.key || ''; S.drafts = st.drafts || {}; }
function saveStore() { const L = window.SHEET_LINK || {}, o = { drafts: S.drafts }; if (S.url !== L.url) o.url = S.url; if (S.key !== L.key) o.key = S.key; try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { toast('This browser is full, so unsaved words may be lost if you close the page.', true); } }
async function keep(name, v) { try { await (await caches.open(BOX)).put(name, new Response(JSON.stringify(v))); } catch (e) { /* private window */ } }
async function kept(name) { try { const r = await (await caches.open(BOX)).match(name); return r ? await r.json() : null; } catch (e) { return null; } }

// ----- the sheet's rows, with what is typed but not yet saved on top ----------------------------------------
function snapshot() { const tabs = {}; for (const n in TABS) { const p = E.snapshot[n]; tabs[n] = { headers: p.headers, rows: p.rows.map((c, i) => ({ row: i + 2, cells: [...c] })) }; } return { tabs }; }
const tabData = t => (S.data && S.data.tabs[t]) || { headers: [], rows: [] };
const now = ref => { while (S.alias[ref]) ref = S.alias[ref]; return ref; };
const IDLE = new Set(['ID', 'Hand', 'Kind', 'Status', 'Picture']);
function rec(tab, ref, row, base) {
  const d = S.drafts[ref], cur = d ? { ...base, ...d.values } : base;
  return { tab, ref, row, base, cur, dirty: !!d && Object.keys(d.values).some(k => String(d.values[k]) !== String(base[k] ?? '')) && (row > 0 || Object.keys(d.values).some(k => !IDLE.has(k) && String(d.values[k]).trim() !== '')) };
}
function baseOf(t, r) { const b = {}; t.headers.forEach((h, i) => { if (h) b[h] = r.cells[i] ?? ''; }); return b; }
function records(tab) { const t = tabData(tab), l = t.rows.map(r => rec(tab, tab + '#' + r.row, r.row, baseOf(t, r))); for (const ref in S.drafts) if (S.drafts[ref].tab === tab && !S.drafts[ref].row) l.push(rec(tab, ref, 0, {})); return l; }
function record(ref) { ref = now(ref); const d = S.drafts[ref], tab = ref.split('#')[0], t = tabData(tab), row = d ? d.row : +ref.split('#')[1], r = row ? t.rows.find(x => x.row === row) : null; return r ? rec(tab, ref, row, baseOf(t, r)) : d ? rec(tab, ref, 0, {}) : null; }
/** What the game has: a card by its ID. */
const GAME = new Map(E.snapshot.Cards.rows.map(r => [r[0], Object.fromEntries(E.snapshot.Cards.headers.map((h, i) => [h, r[i]]))])), PARTS = ['Hand', 'Kind', 'Name', 'Value', 'Coins', 'Text', 'Calligraphy', 'Marked'];
const differs = r => { const g = GAME.get(val(r, 'ID')); return !!g && PARTS.some(h => String(g[h]).trim() !== val(r, h).trim()); };
const val = (r, h) => String(r.cur[h] ?? '');
function setVal(ref, h, v) {
  ref = now(ref); const r = record(ref); if (!r) return; const id = TABS[r.tab].id;
  (S.drafts[ref] ||= { tab: r.tab, row: r.row, match: { column: id, value: r.base[id] ?? '' }, values: {} }).values[h] = v; if (r.row && h !== 'Status' && !('Status' in S.drafts[ref].values) && r.base.Status === 'Good') { S.drafts[ref].values.Status = 'Update'; const s = document.querySelector('.edit select.state, .edit .left select'); if (s) { s.value = 'Update'; if (r.tab === 'Cards') s.querySelector('[value=Good]')?.remove(); } }
  if (r.tab === 'Cards') fresh(ref); saveStore(); hud(); later();
}
/** The open card's way back, and the count of changed cards, kept true while you write. */
function fresh(ref) { const r = record(ref), b = document.querySelector('.edit .again'), n = $('#changed'), h = here()[1]; if (b && r) b.hidden = !differs(r) && val(r, 'Status') === 'Good'; if (n) n.textContent = records('Cards').filter(x => live(x) && val(x, 'Status') !== 'Good' && (!HAND.has(h) || val(x, 'Hand') === h)).length; }
let _new = 0; const newId = p => p + '-' + Date.now().toString(36).toUpperCase() + (_new++).toString(36).toUpperCase();
function addRow(tab, values) { const ref = tab + '#new' + newId('x'); S.drafts[ref] = { tab, row: 0, match: null, values }; saveStore(); return ref; }
const dirty = () => Object.keys(S.drafts).filter(ref => record(ref)?.dirty);
let _words = null; function wordList() { return _words ||= records('Words').filter(r => val(r, 'Status') !== 'Delete').map(r => [val(r, 'Word'), val(r, 'Meaning')]); }

// ----- talking to the sheet ----------------------------------------------------------------------------------
let _leaving = false, _timer = null; const later = () => { clearTimeout(_timer); _timer = setTimeout(save, 1200); };
async function api(body, q = '') {
  const r = body ? await fetch(S.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: S.key, ...body }), keepalive: _leaving }) : await fetch(S.url + '?key=' + encodeURIComponent(S.key) + q, { cache: 'no-store' });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'The sheet refused.'); return j;
}
async function reload() {
  if (!S.url) { conn('bad', 'Not linked'); return; } conn('busy', 'Loading');
  try {
    const j = await api(); if (!j.tabs.Cards || !j.tabs.Cards.headers.includes('Hand')) throw new Error('The sheet has not been set up for this editor yet.');
    S.data = { tabs: j.tabs }; S.rev = j.rev; S.at = Date.now(); _words = null; rebind(); keep('sheet-v3', S.data); conn('ok', 'Saved'); if (!typing()) render(true);
  } catch (e) { conn('bad', 'Can’t reach the sheet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you write is kept here until it can.' : e.message, true); }
  hud();
}
/** After the sheet changes under us, what is typed must follow its row. */
function rebind() {
  for (const [ref, d] of Object.entries(S.drafts)) { const t = tabData(d.tab), id = t.headers.indexOf(TABS[d.tab]?.id), want = d.row ? d.match?.value : d.values[TABS[d.tab]?.id]; if (id < 0 || !want) continue; const at = t.rows.find(r => String(r.cells[id]) === String(want)); if (at && at.row !== d.row) { const to = d.tab + '#' + at.row; delete S.drafts[ref]; S.drafts[to] = { ...d, row: at.row, match: { column: TABS[d.tab].id, value: String(want) } }; S.alias[ref] = to; delete S.alias[to]; if (S.sel?.ref === ref) S.sel.ref = to; } }
  saveStore();
}
async function save() {
  const refs = dirty(); if (!refs.length || S.saving || !S.url) return hud(); S.saving = true; conn('busy', 'Saving');
  const edits = refs.map(ref => { const d = S.drafts[ref], r = record(ref), values = {}; for (const h in d.values) if (String(d.values[h]) !== String(r.base[h] ?? '')) values[h] = d.values[h]; return { tab: d.tab, row: d.row, match: d.match, values, ref }; }); let bad = null;
  try {
    const j = await api({ edits: edits.map(e => e.tab === 'Cards' && record(e.ref).cur.Status === 'Good' ? { ...e, values: { ...e.values, Status: 'Good' } } : e) }); for (const res of j.results) {
      if (!res.ok) { bad = res.error; continue; } const t = tabData(res.tab), had = t.rows.find(r => r.row === res.row); if (had) had.cells = res.cells; else t.rows.push({ row: res.row, cells: res.cells });
      const to = res.tab + '#' + res.row, d = S.drafts[res.ref], sent = edits.find(e => e.ref === res.ref).values; delete S.drafts[res.ref];
      for (const h in d.values) if (!(h in sent) || String(d.values[h]) === String(sent[h])) delete d.values[h]; if (Object.keys(d.values).length) { const id = TABS[res.tab].id; S.drafts[to] = { ...d, row: res.row, match: { column: id, value: res.cells[t.headers.indexOf(id)] } }; }
      if (to !== res.ref) { S.alias[res.ref] = to; if (S.sel?.ref === res.ref) S.sel.ref = to; }
    }
    if (j.rev) S.rev = j.rev; saveStore(); keep('sheet-v3', S.data); if (bad) throw new Error(bad); conn('ok', 'Saved');
  } catch (e) { conn('bad', 'Not saved yet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you wrote is kept here, and saved when it can be.' : e.message, true); clearTimeout(_timer); _timer = setTimeout(save, 15000); }
  finally { S.saving = false; hud(); if (dirty().length && !bad && $('#conn')?.className === 'ok') later(); }
}
let _conn = ['busy', 'Loading']; function conn(c, t) { _conn = [c, t]; hud(); }
function hud() { const c = $('#conn'); if (!c) return; const n = dirty().length; c.className = _conn[0]; c.textContent = _conn[0] === 'ok' && n ? 'Writing' : _conn[1]; }
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest('#page'); };
let _tt; function toast(m, bad, undo) { const t = $('#toast'); t.textContent = m; if (undo) { const b = el('button', '', 'Undo'); b.onclick = () => { t.className = ''; undo(); }; t.append(b); } t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(_tt); _tt = setTimeout(() => { t.className = ''; }, undo ? 8000 : 4200); }

// ----- inspiration (private): the source cards, from a file chosen once in Settings, kept in this browser only -----------------
let FROM = null; const takeFrom = o => { if (!o || !o.links || !o.cards) return false; FROM = o; return true; }, _drawn = new Map();
async function pickFrom(file) {
  const m = $('#setMsg'); let o = null; try { const t = await file.text(); o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { /* not it */ }
  if (!takeFrom(o)) { m.textContent = 'That is not the inspiration file (Editor/private_inspiration.js).'; m.className = 'msg bad'; return; } _drawn.clear(); await keep('inspiration', o); m.textContent = `${Object.keys(FROM.links).length} cards have an inspiration card. Only this browser has them.`; m.className = 'msg ok'; render();
}
function drawFrom(id) { if (!_drawn.has(id)) { if (_drawn.size > 60) _drawn.clear(); _drawn.set(id, import('./cardsmith/draw.js').then(m => m.drawCard(FROM.cards[id].face, '#ffffff', 2, FROM.kinds))); } return _drawn.get(id); }
/** Beside the open card: what it was made from. */
function inspiration(r) {
  const s = $('#side'); if (!s) return; if (!r) { s.innerHTML = '<div class="none">Click a card to see its inspiration</div>'; return; } const l = (FROM?.links[val(r, 'ID')] || []).filter(i => FROM.cards[i]), key = val(r, 'ID') + '|' + l.join(); if (s.dataset.of === key && s.querySelector('.from')) return; s.dataset.of = key; s.scrollTop = 0;
  const box = el('div', 'from', `<h3>Inspiration${l.length > 1 ? ` (${l.length})` : ''}</h3>`); s.replaceChildren(box); if (!FROM) { box.append(el('div', 'none', 'Choose the inspiration file in Settings.')); return; } if (!l.length) { box.append(el('div', 'none', 'This card has no inspiration card.')); return; }
  for (const i of l) { const c = FROM.cards[i], d = el('div', 'src', `<h4>${esc(c.game)}</h4>`), hold = el('div', 'face'); d.append(hold); if (/^https:/.test(c.face.link || '')) { const a = el('a', '', 'See it on the web'); a.href = c.face.link; a.target = '_blank'; a.rel = 'noopener'; d.append(a); } box.append(d); drawFrom(i).then(k => { const m = k.cloneNode(); m.getContext('2d').drawImage(k, 0, 0); m.removeAttribute('style'); hold.append(m); }).catch(() => { hold.innerHTML = `<b>${esc(c.face.name)}</b><p>${esc(String(c.face.ability || '').replace(/\[[^\]]*\]/g, ''))}</p>`; }); }
}

// ----- where you are -------------------------------------------------------------------------------------------
const here = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent), go = (...p) => { location.hash = '/' + p.map(encodeURIComponent).join('/'); };
const live = r => val(r, 'Status') !== 'Delete', HAND = new Map(E.hands.map(h => [h.name, h])), hue = r => HAND.get(val(r, 'Hand'))?.color || '#b9b3a6';
function el(t, c, h) { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
function btn(ic, label, f, c = 'btn', title = '') { const b = el('button', c, (ic ? icon(ic, /btn/.test(c) ? 16 : 14) : '') + (label ? `<span>${esc(label)}</span>` : '')); b.type = 'button'; if (title) b.title = title; b.onclick = e => { e.stopPropagation(); f(e); }; return b; }
function render(keepPlace) {
  const y = scrollY, p = here(), bar = $('#bar'), page = $('#page'); $('#tabs').innerHTML = ''; bar.innerHTML = ''; page.innerHTML = ''; if (!keepPlace) { S.shown = 60; }
  const back = to => { const b = btn('', '', () => go(...to)); b.id = 'back'; b.className = ''; b.innerHTML = icon('back', 18); b.title = 'Back'; bar.append(b); }, title = (t, s) => bar.append(el('h1', '', esc(t) + (s ? `<small>${esc(s)}</small>` : '')));
  if (!p.length) { title('Book of Enoch'); gap(); hub(page); }
  else if (p[0] === 'Cards' && !p[1]) { back([]); title('Cards'); gap(); if (S.find.trim()) work(page, null); else who(page); }
  else if (p[0] === 'Cards') { const all = !HAND.has(p[1]); if (all && p[1] !== 'all') return go('Cards', 'all'); back(['Cards']); title(all ? 'All cards' : p[1], all ? '' : HAND.get(p[1]).about); gap(!all); work(page, all ? null : p[1], p[2] === 'Changed'); }
  else if (p[0] === 'Deleted') { back([]); title('Recently Deleted'); gap(); bin(page); }
  else if (TABS[p[0]]) { back([]); title(p[0]); gap(true); plain(page, p[0]); }
  else return go();
  if (p.length < 2) bar.append(btn('trash', 'Recently Deleted', () => go('Deleted'))); bar.append(btn('gear', 'Settings', openSetup)); bar.classList.toggle('in', p.length > 1 || !!TABS[p[0]] && p[0] !== 'Cards');
  if (window.SHEET_LINK?.sheet) { const a = el('a', 'btn', icon('sheet')); a.href = window.SHEET_LINK.sheet; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Open the Google Sheet'; bar.append(a); } hud(); preview(); scrollTo(0, keepPlace ? y : 0);
  function gap(adds) {
    bar.append(el('div', 'gap')); const c = el('span'); c.id = 'conn'; bar.append(c); if (!p.length || p[0] === 'Deleted') return; if (!S.find && !S.finding) { bar.append(btn('search', '', () => { S.finding = true; render(true); $('#find').focus(); }, 'btn', 'Search')); more(); return; } const s = el('div', 'search', icon('search')), i = el('input'); i.placeholder = p[0] === 'Cards' && !p[1] ? 'Search every card…' : 'Search…'; i.value = S.find; i.id = 'find'; let t; i.oninput = () => { S.find = i.value; clearTimeout(t); t = setTimeout(() => { S.sel = null; render(); const n = $('#find'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 220); }; i.onblur = () => { if (!i.value && i.isConnected) { S.finding = false; setTimeout(() => { if (i.isConnected && !S.finding) render(true); }, 180); } }; s.append(i); bar.append(s); more();
    function more() { if (p[0] === 'Cards' && !p[1]) bar.append(btn('layers', 'All cards', () => go('Cards', 'all'), 'btn', 'Every Hand’s cards in one list')); if (adds && !TABS[p[0]].locked) bar.append(btn('plus', p[0] === 'Cards' ? 'New Card' : 'New ' + TABS[p[0]].one, () => addNew(p[0], p[1]))); }
  }
}
function tile(ic, name, small, to, o = {}) { const b = el('button', 'tile' + (o.wide ? ' wide' : ''), `<div class="ic${o.color ? ' col' : ''}"${o.color ? ` style="background:${o.color}"` : ''}>${icon(ic, 30)}</div><div><b>${esc(name)}</b>${small ? `<small>${esc(small)}</small>` : ''}</div>`); if (o.title) b.title = o.title; b.onclick = () => go(...to); return b; }
function hub(page) {
  const h = el('div', 'hub'), n = records('Cards').filter(live).length; h.append(tile('grid', 'Cards', n.toLocaleString('en-GB') + ' cards', ['Cards'], { wide: true }));
  const g = el('div', 'tiles'); for (const n in TABS) if (n !== 'Cards') g.append(tile(TABS[n].icon, n, '', [n], { title: TABS[n].about })); h.append(g); page.append(h);
}
function who(page) {
  const h = el('div', 'hub'), g = el('div', 'tiles'), l = records('Cards').filter(live); for (const x of E.hands) g.append(tile('layers', x.name, l.filter(r => val(r, 'Hand') === x.name).length + ' cards', ['Cards', x.name], { color: x.color, title: x.about }));
  h.append(g); page.append(h);
}

// ----- a Hand's cards ------------------------------------------------------------------------------------------------------
const hitRec = (r, q) => Object.entries(r.cur).some(([h, v]) => !/^(Picture|Status)$/.test(h) && String(v).toLowerCase().includes(q));
/** The order of a page: by cost in Coins, then by name. It is made when you come to the page and holds still while you work there; a card you add goes on top. */
function order(name, l) {
  if (S.order?.name !== name) S.order = { name, ids: [...l].sort((a, b) => (parseFloat(val(a, 'Coins')) || 1e6) - (parseFloat(val(b, 'Coins')) || 1e6) || val(a, 'Name').replace(/^The /, '').localeCompare(val(b, 'Name').replace(/^The /, ''))).map(r => val(r, 'ID')) };
  const has = new Set(S.order.ids); S.order.ids.unshift(...l.map(r => val(r, 'ID')).filter(i => !has.has(i))); return S.order.ids;
}
function work(page, name, changed) {
  const q = S.find.trim().toLowerCase(), all = records('Cards').filter(live).filter(r => !name || val(r, 'Hand') === name || now(S.sel?.ref || '') === r.ref), isNew = r => val(r, 'Status') !== 'Good', by = new Map(all.map(r => [val(r, 'ID'), r]));
  for (const [t, n, on, to] of [['All cards', all.length, !changed, ['Cards', name || 'all']], ['Changed', all.filter(isNew).length, !!changed, ['Cards', name || 'all', 'Changed']]]) { const b = el('button', on ? 'on' : '', `<span>${t}</span><small>${n}</small>`); if (t === 'Changed') b.querySelector('small').id = 'changed', b.title = 'Changed here, and not in the game yet'; b.onclick = () => go(...to); $('#tabs').append(b); }
  const box = el('div', 'work'), rows = el('div', 'rows two-up'), aside = side(); page.append(box); box.append(rows, aside); inspiration(S.sel?.ref ? record(S.sel.ref) : null); const list = order((name || '*') + (changed ? '/changed' : ''), all).map(i => by.get(i)).filter(Boolean).filter(r => (!changed || isNew(r)) && (!q || hitRec(r, q)) || now(S.sel?.ref || '') === r.ref);
  for (const r of list.slice(0, S.shown)) rows.append(card(r));
  if (list.length > S.shown) { const more = el('div', 'empty', 'More…'); rows.append(more); new IntersectionObserver((x, o) => { if (!x[0].isIntersecting) return; o.disconnect(); const at = S.shown; S.shown += 60; more.before(...list.slice(at, S.shown).map(r => card(record(r.ref) || r))); if (S.shown >= list.length) more.remove(); else o.observe(more); }, { rootMargin: '900px' }).observe(more); }
  if (!list.length) rows.append(el('div', 'empty', q ? 'Nothing matches.' : changed ? 'Nothing changed: every card here is as it is in the game.' : 'Nothing here yet.'));
}
/** Draw one card again where it stands. */
function redo(ref) { const r = ref && record(ref), old = r && document.querySelector(`.entry[data-ref="${CSS.escape(r.ref)}"]`); if (old && live(r)) old.replaceWith(card(r)); else render(true); }
function addNew(tab, name) {
  if (tab !== 'Cards') { const v = { Status: 'Update' }; if (TABS[tab].id === 'ID') v.ID = newId({ Enemies: 'E', Omens: 'O' }[tab]); S.find = ''; const ref = addRow(tab, v); S.sel = { ref }; render(); focusIn(ref); return; }
  S.find = ''; const ref = addRow('Cards', { ID: newId('NEW'), Hand: name, Kind: 'Inscription', Status: 'Update' }); S.sel = { ref }; render(); focusIn(ref);
}
/** Open something. A new card nobody wrote in is dropped again. */
function choose(to, focus) {
  const was = S.sel; if (was && to && was.ref === to.ref && !focus) return; S.sel = to; let gone = false;
  if (was?.ref) { const r = record(was.ref); if (r && !r.row && !r.dirty && now(was.ref) !== now(to?.ref || '')) { delete S.drafts[now(was.ref)]; saveStore(); gone = true; } }
  if (here()[0] !== 'Cards' || gone) render(true); else { if (was?.ref) redo(was.ref); if (to?.ref) redo(to.ref); } preview(); if (focus && to?.ref) focusIn(to.ref);
}
function focusIn(ref) { const e = document.querySelector(`[data-ref="${CSS.escape(now(ref))}"]`) || document.querySelector('.entry.edit'); if (!e) return; const i = e.querySelector('.nm'); i?.focus({ preventScroll: true }); const b = e.getBoundingClientRect(); if (b.bottom > innerHeight || b.top < 120) e.scrollIntoView({ block: 'center' }); }

// ----- one card ----------------------------------------------------------------------------------------------------------
const KINDS = ['Inscription', 'Vision', 'Lasting', 'Alteration'], KINDNAME = { Lasting: 'Lasting Vision' };
function shown(r) {
  const chips = (val(r, 'Coins') ? `<span class="chip" style="color:#7a5200">${esc(val(r, 'Coins'))} Coins</span>` : '') + (val(r, 'Calligraphy') ? `<span class="chip" style="color:#1d4ed8">Calligraphy ${esc(val(r, 'Calligraphy'))}</span>` : '') + (val(r, 'Marked') ? '<span class="chip" style="color:#b91c1c">Marked</span>' : '') + (val(r, 'Status') === 'Update' ? '<span class="st Update">Changed</span>' : val(r, 'Status') === 'Idea' ? '<span class="st Idea">Idea</span>' : '');
  return `${val(r, 'Kind') === 'Inscription' ? `<div class="val">${esc(val(r, 'Value') || '–')}</div>` : ''}<div class="body"><span class="name">${esc(val(r, 'Name') || 'Untitled')}</span><span class="kind">${esc((KINDNAME[val(r, 'Kind')] || val(r, 'Kind')) + (HAND.has(here()[1]) ? '' : ' · ' + val(r, 'Hand')))}</span>${val(r, 'Text') ? `<div class="say">${rulesHtml(val(r, 'Text'))}</div>` : ''}${chips ? `<div class="chips">${chips}</div>` : ''}</div>`;
}
function card(r) {
  const on = S.sel?.ref && now(S.sel.ref) === r.ref, bg = hue(r), e = el('div', 'entry' + (on ? ' sel edit' : '')); e.style.background = bg; e.dataset.ref = r.ref;
  if (!on) {
    e.innerHTML = shown(r); const t = el('div', 'tools'); t.style.background = bg; t.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); e.append(t); e.onclick = x => { x.stopPropagation(); choose({ ref: r.ref }, true); }; return e;
  }
  const left = el('div', 'left'), body = el('div', 'body'); e.append(left, body); e.onclick = x => x.stopPropagation(); if (val(r, 'Kind') === 'Inscription') left.append(input(r, 'Value', '0', '', true)); const lr = el('div', 'row'); lr.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); left.append(lr);
  const a = el('div', 'row'); a.append(input(r, 'Name', 'Name', 'nm'));
  const b = el('div', 'row'), pick = (h, l, title) => { const s = el('select'); s.style.width = 'auto'; s.title = title; if (h === 'Status') s.className = 'state'; for (const [v, t] of l) s.append(new Option(t, v, false, v === val(r, h))); s.onchange = () => { setVal(r.ref, h, s.value); redo(r.ref); }; return s; }; b.style.flexWrap = 'wrap';
  b.append(pick('Kind', KINDS.map(k => [k, KINDNAME[k] || k]), 'What sort of card it is'), pick('Hand', E.hands.map(h => [h.name, h.name]), 'Whose card it is'), num(r, 'Coins'), pick('Status', [['Good', 'In the game'], ['Update', 'Changed'], ['Idea', 'Idea, not for the game yet']].filter(([v]) => v !== 'Good' || val(r, 'Status') === 'Good'), 'Changes itself when you write'));
  const two = el('div', 'two'), x = el('div', '', CLAR); two.style.marginTop = '8px'; x.append(area(r, CLAR, 'How it works, if the text leaves a doubt', true)); two.append(x, extras(r)); body.append(a, b, area(r, 'Text', 'What the card does'), two);
  if (GAME.has(val(r, 'ID'))) { const u = btn('undo', 'Put it back as it is in the game', () => asGame(r), 'again', GAME.get(val(r, 'ID')).Text); u.hidden = !differs(r) && val(r, 'Status') === 'Good'; body.append(u); } return e;
}
function asGame(r) { r = record(r.ref); const g = GAME.get(val(r, 'ID')), was = {}; for (const h of [...PARTS, 'Status']) was[h] = val(r, h); const put = o => { for (const h in o) setVal(r.ref, h, o[h]); redo(r.ref); }; put({ ...Object.fromEntries(PARTS.map(h => [h, g[h]])), Status: 'Good' }); toast('As in the game again.', false, () => put(was)); }
function foot(r) {
  const d = el('div'), two = el('div', 'two'); two.style.marginTop = '8px'; for (const [h, p] of [[CLAR, 'How it works, if the text leaves a doubt'], ['Notes', 'Anything else']]) { const x = el('div', '', h); x.append(area(r, h, p, true)); two.append(x); } d.append(two);
  return d;
}
/** Calligraphy and a Mark: only those the card has, added from a drop-down. */
function extras(r) {
  const d = el('div', '', 'Also has'), add = el('select'), has = new Set(); add.className = 'add';
  const put = (h, focus) => { has.add(h); const l = el('div', 'row extra'), n = h === 'Marked' ? el('label', '', 'A Mark') : num(r, h); l.append(n, btn('trash', '', () => { setVal(r.ref, h, ''); has.delete(h); l.remove(); list(); }, 'tool del', 'Take it off')); d.append(l); list(); if (focus) { if (h === 'Marked') setVal(r.ref, h, 'Yes'); else n.querySelector('input').focus(); } };
  const list = () => { add.innerHTML = ''; add.append(new Option('Add…', '')); for (const h of ['Calligraphy', 'Marked']) if (!has.has(h)) add.append(new Option(h === 'Marked' ? 'A Mark' : h, h)); add.hidden = has.size === 2; }; add.onchange = () => add.value && put(add.value, true); d.append(add); list(); for (const h of ['Calligraphy', 'Marked']) if (val(r, h)) put(h); return d;
}
function input(r, h, ph, c = '', number) { const i = el('input', c); i.value = val(r, h); i.placeholder = ph; i.dataset.h = h; if (number) i.inputMode = 'numeric'; i.oninput = () => { setVal(r.ref, h, i.value.trim() === '' ? '' : i.value); preview(); }; return i; }
function num(r, h) { const l = el('label', '', h); l.append(input(r, h, '–', '', true)); return l; }
function area(r, h, ph, small) { const t = el('textarea', small ? 'small' : ''); t.rows = small ? 1 : 3; t.value = val(r, h); t.placeholder = ph; t.dataset.h = h; const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; t.oninput = () => { setVal(r.ref, h, t.value); fit(); preview(); }; requestAnimationFrame(fit); return t; }
function status(r) { const s = el('select'); s.title = 'Good: as it is in the game. Update: changed. Idea: not for the game yet.'; for (const x of ['Good', 'Update', 'Idea']) s.append(new Option(x, x, false, x === val(r, 'Status'))); s.onchange = () => setVal(r.ref, 'Status', s.value); return s; }
function twin(r) { r = record(r.ref); const v = { ...r.cur, Status: 'Update' }; if (v.ID) v.ID = newId(r.tab === 'Cards' ? 'NEW' : v.ID.split('-')[0]); v[TITLE(r.tab)] += ' (copy)'; const ref = addRow(r.tab, v); later(); S.sel = { ref }; render(true); focusIn(ref); }
function remove(r) {
  r = record(r.ref); const was = val(r, 'Status'); if (S.sel?.ref && now(S.sel.ref) === r.ref) S.sel = null;
  if (!r.row && !r.dirty) { delete S.drafts[r.ref]; saveStore(); } else setVal(r.ref, 'Status', 'Delete'); render(true);
  if (r.row || r.dirty) toast('Deleted.', false, () => { setVal(r.ref, 'Status', was || 'Update'); render(true); });
}

// ----- enemies, omens, characters, words, settings: one list each ------------------------------------------------------
function plain(page, tab) {
  const cfg = TABS[tab], q = S.find.trim().toLowerCase(), box = el('div', 'work'), rows = el('div', 'rows'); page.append(box); box.append(rows, side()); let l = records(tab).filter(live); if (q) l = l.filter(r => hitRec(r, q) || r.ref === now(S.sel?.ref || '')); if (tab === 'Words') l.sort((a, b) => !a.row - !b.row || val(a, 'Word').localeCompare(val(b, 'Word'))); else l.sort((a, b) => !a.row - !b.row);
  for (const r of l) {
    const on = S.sel?.ref && now(S.sel.ref) === r.ref, e = el('div', 'entry' + (on ? ' sel edit' : '')), big = tab === 'Enemies' ? val(r, 'Value') : ''; e.style.background = cfg.tint; e.dataset.ref = r.ref; rows.append(e);
    if (!on) { e.innerHTML = `${tab === 'Enemies' ? `<div class="val">${esc(big || '–')}</div>` : ''}<div class="body"><span class="name">${esc(val(r, TITLE(tab)) || 'Untitled')}</span>${tab === 'Words' && val(r, 'Hand') ? `<span class="kind">${esc(val(r, 'Hand'))}</span>` : ''}${tab === 'Settings' ? `<span class="kind" style="color:#171717;font-weight:600;font-style:normal">${esc(val(r, 'Value'))}</span>` : ''}${/^(Update|Idea)$/.test(val(r, 'Status')) ? ` <span class="st ${esc(val(r, 'Status'))}">${esc(val(r, 'Status'))}</span>` : ''}${val(r, TEXT(tab)) ? `<div class="say">${tab === 'Words' || tab === 'Settings' ? esc(val(r, TEXT(tab))) : rulesHtml(val(r, TEXT(tab)))}</div>` : ''}</div>`; if (!cfg.locked) { const t = el('div', 'tools'); t.style.background = cfg.tint; t.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); e.append(t); } e.onclick = x => { x.stopPropagation(); choose({ ref: r.ref }, true); }; continue; }
    const left = el('div', 'left'), body = el('div', 'body'); e.append(left, body); e.onclick = x => x.stopPropagation(); if (tab === 'Enemies') left.append(input(r, 'Value', '0', '', true)); if (!cfg.locked) { const lr = el('div', 'row'); lr.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); left.append(lr); } left.append(status(r));
    const a = el('div', 'row'), n = input(r, TITLE(tab), TITLE(tab), 'nm'); a.append(n); if (cfg.locked) n.readOnly = true; if (tab === 'Settings') a.append(input(r, 'Value', 'Value')); if (tab === 'Enemies') a.append(btn('', 'Picture…', () => pickArt(r), 'mini')); body.append(a, area(r, TEXT(tab), { Words: 'What it means', Settings: 'What it does', Hands: 'What its cards are about' }[tab] || 'What it does'), foot(r));
  }
  if (!l.length) rows.append(el('div', 'empty', q ? 'Nothing matches.' : 'Nothing here yet.'));
}
function bin(page) {
  const rows = el('div', 'rows'); rows.style.padding = '16px 0 60px'; page.append(rows); let n = 0; for (const tab in TABS) for (const r of records(tab)) { if (val(r, 'Status') !== 'Delete' || !(val(r, TITLE(tab)) || val(r, TEXT(tab)))) continue; n++; const e = el('div', 'entry', `<div class="body"><span class="name">${esc(val(r, TITLE(tab)) || 'Untitled')}</span><span class="kind">${esc(tab === 'Cards' ? val(r, 'Hand') + ' · ' + val(r, 'Kind') : TABS[tab].one)}</span><div class="say">${esc(val(r, TEXT(tab))).replace(/\n/g, '<br>')}</div></div>`); e.style.background = TABS[tab].tint || '#b9b3a6'; e.style.cursor = 'default'; const b = btn('undo', 'Put it back', () => { setVal(r.ref, 'Status', 'Update'); render(true); }, 'mini'); b.style.cssText = 'display:flex;align-items:center;gap:6px;align-self:center'; e.append(b); rows.append(e); } if (!n) rows.append(el('div', 'empty', 'Nothing has been deleted.'));
}

// ----- the preview -------------------------------------------------------------------------------------------------------
function side() { const s = el('aside', 'side'); s.id = 'side'; s.onclick = e => e.stopPropagation(); return s; }
function preview() {
  const s = $('#side'); if (!s) return; const y = s.scrollTop, r = S.sel?.ref ? record(S.sel.ref) : null; if (here()[0] === 'Cards') return inspiration(r); if (!r) { s.innerHTML = '<div class="none">Click one to preview</div>'; return; }
  const box = el('div', 'cards2'), col = (h, x) => { const d = el('div', '', h ? `<h4>${h}</h4>` : ''); if (x) d.append(x); box.append(d); return d; }, frag = [el('h3', '', 'Preview'), box];
  if (r && (r.tab === 'Enemies' || r.tab === 'Omens')) { const foe = r.tab === 'Enemies', p = +val(r, 'Picture'); col('', scaled(cardEl({ foe: true, name: val(r, 'Name'), value: foe ? val(r, 'Value') : null, vision: !foe, text: val(r, 'Text'), signs: val(r, 'Sign') ? [[val(r, 'Sign'), val(r, 'Number')]] : [], pic: foe && p >= 1 && p <= 25 ? `background-image:url(art/enemies/${p}.webp)` : foe ? '' : omenPic(val(r, 'ID')) }), 1.8)); frag.push(tipEl({ name: val(r, 'Name'), under: foe ? 'Enemy' : 'Omen', text: val(r, 'Text') })); }
  else if (r && r.tab === 'Words') { const w = val(r, 'Word'), l = w ? records('Cards').filter(live).filter(x => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(val(x, 'Text'))) : []; _words = null; frag.push(tipEl({ name: w, under: `${l.length} cards use it`, text: val(r, 'Meaning') })); }
  else if (r) frag.push(tipEl({ name: val(r, TITLE(r.tab)), under: r.tab === 'Settings' ? val(r, 'Value') : 'Hand', text: val(r, TEXT(r.tab)) }));
  s.replaceChildren(...frag); s.scrollTop = y;
}
const omenPic = id => /^O-[a-z_]+$/.test(id) ? `background-image:url(art/pages/${id.slice(2)}.webp)` : '';
function pickArt(r) {
  r = record(r.ref); const g = $('#artGrid'), cur = +val(r, 'Picture'), pick = n => { setVal(r.ref, 'Picture', n); preview(); $('#artPick').close(); }; g.innerHTML = ''; $('#artNone').onclick = () => pick('');
  const io = new IntersectionObserver(s => s.forEach(x => { if (x.isIntersecting) { const i = +x.target.dataset.n; x.target.firstChild.style.cssText = `background-image:url(art/enemies/${i}.webp)`; io.unobserve(x.target); } }), { root: g, rootMargin: '300px' }); for (let i = 1; i <= 25; i++) { const b = el('button', i === cur ? 'on' : '', '<div class="pic"></div>'); b.dataset.n = i; b.onclick = () => pick(i); g.append(b); io.observe(b); } $('#artPick').showModal();
}

// ----- settings, and starting ----------------------------------------------------------------------------------------------
function openSetup() { $('#setUrl').value = S.url; $('#setKey').value = S.key; $('#setMsg').className = 'msg'; $('#setMsg').textContent = FROM ? `${Object.keys(FROM.links).length} inspiration cards are loaded in this browser.` : ''; $('#setup').showModal(); }
async function start() {
  loadStore(); S.data = await kept('sheet-v3') || snapshot(); takeFrom(await kept('inspiration'));
  // (a blank new version left from last time is dropped)
  for (const ref in S.drafts) if (!S.drafts[ref].row && !record(ref)?.dirty) delete S.drafts[ref];
  addEventListener('hashchange', () => { if (S.focus) { render(); focusIn(S.focus); S.focus = null; return; } S.sel = null; S.find = ''; S.finding = false; S.order = null; render(); }); document.addEventListener('click', e => { if (S.sel && e.target.isConnected && !e.target.closest('dialog, #toast, #top')) choose(null); });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !document.querySelector('dialog[open]') && (here()[0] in TABS)) { e.preventDefault(); if (!$('#find')) { S.finding = true; render(true); } $('#find').select(); } else if (e.key === 'Escape' && S.sel && !document.querySelector('dialog[open]')) { document.activeElement?.blur(); choose(null); } });
  $('#setPrivate').onchange = e => e.target.files[0] && pickFrom(e.target.files[0]); $('#setClose').onclick = () => $('#setup').close(); $('#artClose').onclick = () => $('#artPick').close(); $('#setTest').onclick = async () => { S.url = $('#setUrl').value.trim(); S.key = $('#setKey').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(S.url)) { $('#setMsg').textContent = 'That is not the sheet’s web app link.'; $('#setMsg').className = 'msg bad'; return; } saveStore(); await reload(); $('#setMsg').textContent = _conn[1]; };
  render(); reload().then(() => dirty().length && save());
  // stay in step with the sheet: a small question every 20 seconds, and everything again only when something in it has changed
  const look = async () => { if (!S.url || S.saving || dirty().length || document.hidden || typing()) return; try { const j = await api(null, '&rev=1'); if (String(j.rev) !== String(S.rev)) reload(); } catch (e) { conn('bad', 'Can’t reach the sheet'); } }; setInterval(look, 20000); document.addEventListener('visibilitychange', look);
  addEventListener('beforeunload', () => { if (dirty().length) { _leaving = true; save(); } });
}
document.addEventListener('DOMContentLoaded', start);
