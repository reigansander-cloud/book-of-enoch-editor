// Book of Enoch: the content editor for the new game. Laid out like CardSmith's folder pages: choose what to work on, then whose cards, then write.
// What you write goes to the Google Sheet through the web app in sheet/Code.gs (link and key in sheet_link.js). The cards you are rewriting are
// private: they come from a file that is not part of this site, kept in your own browser.
'use strict';
const $ = s => document.querySelector(s), STORE = 'enoch-editor-v2', BOX = 'enoch-editor', E = window.ENOCH;
const TABS = {
  Cards: { id: 'ID' },
  Enemies: { id: 'ID', one: 'enemy', icon: 'skull', about: 'What fills the row against you', tint: '#c98f88', fields: ['Value', 'Name', 'Text', 'Picture'] },
  Omens: { id: 'ID', one: 'omen', icon: 'eye', about: 'What happens when you click one', tint: '#cfa878', fields: ['Name', 'Text'] },
  Characters: { id: 'ID', one: 'character', icon: 'user', about: 'Who you can play', tint: '#8fb89d', fields: ['Name', 'Text'] },
  Words: { id: 'Word', one: 'word', icon: 'book', about: 'What each keyword means', tint: '#8db4c0', fields: ['Word', 'Meaning'] },
  Settings: { id: 'Setting', one: 'number', icon: 'gear', about: 'Prices, HP and the like', tint: '#a5adaa', fields: ['Setting', 'Value', 'What it does'], locked: true },
};
const CLAR = 'Mechanical clarifications', TITLE = t => t === 'Words' ? 'Word' : t === 'Settings' ? 'Setting' : 'Name', TEXT = t => t === 'Words' ? 'Meaning' : t === 'Settings' ? 'What it does' : 'Text';
const S = { url: '', key: '', data: null, alias: {}, drafts: {}, saving: false, rev: null, at: 0, sel: null, find: '', todo: false, shown: 60 };

// ----- keeping things in this browser -----------------------------------------------------------------------
function loadStore() { let st = {}; try { st = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { /* first visit */ } const L = window.SHEET_LINK || {}; S.url = st.url || L.url || ''; S.key = st.key || L.key || ''; S.drafts = st.drafts || {}; }
function saveStore() { const L = window.SHEET_LINK || {}, o = { drafts: S.drafts }; if (S.url !== L.url) o.url = S.url; if (S.key !== L.key) o.key = S.key; try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { toast('This browser is full, so unsaved words may be lost if you close the page.', true); } }
async function keep(name, v) { try { await (await caches.open(BOX)).put(name, new Response(JSON.stringify(v))); } catch (e) { /* private window */ } }
async function kept(name) { try { const r = await (await caches.open(BOX)).match(name); return r ? await r.json() : null; } catch (e) { return null; } }

// ----- the sheet's rows, with what is typed but not yet saved on top ----------------------------------------
function snapshot() { const tabs = {}; for (const n in TABS) { const p = E.snapshot[n]; tabs[n] = { headers: p.headers, rows: p.rows.map((c, i) => ({ row: i + 2, cells: [...c] })) }; } return { tabs }; }
const tabData = t => (S.data && S.data.tabs[t]) || { headers: [], rows: [] };
const now = ref => { while (S.alias[ref]) ref = S.alias[ref]; return ref; };
const IDLE = new Set(['ID', 'From', 'Character', 'Kind', 'Status', 'Picture']);
// A new version starts as the old card. A part that is still as it was isn't copied to the sheet: its cell says SAME, and the words come from the private file.
const SAME = '(as the old card)';
function oldWords(f) {
  if (!f) return {}; const e = f.face, sign = u => ' ' + (OLD?.signs?.[/\/d\/([^\]/?]+)/.exec(u)?.[1]] || '?') + ' ', plain = s => String(s || '').replace(/\[icon:([^\]]*)\]/g, (_, u) => sign(u)).replace(/\[\/?(?:b|i|u)\]|\[color:[^\]]*\]|\[\/color\]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ([:.,;!)])/g, '$1').replace(/\( /g, '(').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { Name: String(e.name || '').trim(), Type: [SORT(f) === 'Alteration' ? 'Alteration' : '', String(e.subtype || '').trim()].filter(Boolean).join(' - '), Coins: String(OLD?.coins?.[f.id] ?? ''), Text: plain(e.ability) + (e.bonus_mode === 'ability' && e.bonus_ability ? '\n' + plain(e.bonus_ability) : ''), Value: GUESS(f) === 'Vision' ? '' : String(e.influence ?? '') };
}
function rec(tab, ref, row, base) {
  const d = S.drafts[ref], cur = d ? { ...base, ...d.values } : base, f = tab === 'Cards' && BYID.get(cur.From), was = d?.old || {}, blank = f ? { Kind: GUESS(f), Character: f.who } : null;
  const own = k => k in was ? String(d.values[k]).trim() !== String(was[k]).trim() : blank && k in blank ? d.values[k] !== blank[k] : !IDLE.has(k) && String(d.values[k]).trim() !== '';
  return { tab, ref, row, base, cur, dirty: !!d && Object.keys(d.values).some(k => String(d.values[k]) !== String(base[k] ?? '')) && (row > 0 || /^(Left out|Good)$/.test(cur.Status) || Object.keys(d.values).some(own)) };
}
function baseOf(t, r) { const b = {}; t.headers.forEach((h, i) => { if (h) b[h] = r.cells[i] ?? ''; }); if (b.From && Object.values(b).includes(SAME)) { const o = oldWords(BYID.get(b.From)); for (const h in b) if (b[h] === SAME && h in o) b[h] = o[h]; } return b; }
function records(tab) { const t = tabData(tab), l = t.rows.map(r => rec(tab, tab + '#' + r.row, r.row, baseOf(t, r))); for (const ref in S.drafts) if (S.drafts[ref].tab === tab && !S.drafts[ref].row) l.push(rec(tab, ref, 0, {})); return l; }
function record(ref) { ref = now(ref); const d = S.drafts[ref], tab = ref.split('#')[0], t = tabData(tab), row = d ? d.row : +ref.split('#')[1], r = row ? t.rows.find(x => x.row === row) : null; return r ? rec(tab, ref, row, baseOf(t, r)) : d ? rec(tab, ref, 0, {}) : null; }
const val = (r, h) => String(r.cur[h] ?? '');
function setVal(ref, h, v) {
  ref = now(ref); const r = record(ref); if (!r) return; const id = TABS[r.tab].id;
  (S.drafts[ref] ||= { tab: r.tab, row: r.row, match: { column: id, value: r.base[id] ?? '' }, values: {} }).values[h] = v; if (r.row && h !== 'Status' && r.tab !== 'Cards' && !('Status' in S.drafts[ref].values) && r.base.Status === 'Good') { S.drafts[ref].values.Status = 'Update'; const s = document.querySelector('.edit .left select'); if (s) s.value = 'Update'; }
  saveStore(); hud(); later();
}
let _new = 0; const newId = p => p + '-' + Date.now().toString(36).toUpperCase() + (_new++).toString(36).toUpperCase();
function addRow(tab, values, old) { const ref = tab + '#new' + newId('x'); S.drafts[ref] = { tab, row: 0, match: null, values, ...(old ? { old } : {}) }; saveStore(); return ref; }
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
    const j = await api(); if (!j.tabs.Cards || !j.tabs.Cards.headers.includes('From')) throw new Error('The sheet has not been set up for this editor yet.');
    S.data = { tabs: j.tabs }; S.rev = j.rev; S.at = Date.now(); _words = null; rebind(); keep('sheet-v2', S.data); conn('ok', 'Saved'); if (!typing()) render(true);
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
    const j = await api({ edits: edits.map(e => { const c = record(e.ref).cur, o = e.tab === 'Cards' && c.From ? S.drafts[e.ref].old || oldWords(BYID.get(c.From)) : {}, values = { ...e.values }; for (const h in values) if (h in o && h !== 'Coins' && String(values[h]) !== '' && String(values[h]) === String(o[h])) values[h] = SAME; if (e.tab === 'Cards' && c.Status === 'Good') values.Status = 'Good'; return { ...e, values }; }) }); for (const res of j.results) {
      if (!res.ok) { bad = res.error; continue; } const t = tabData(res.tab), had = t.rows.find(r => r.row === res.row); if (had) had.cells = res.cells; else t.rows.push({ row: res.row, cells: res.cells });
      const to = res.tab + '#' + res.row, d = S.drafts[res.ref], sent = edits.find(e => e.ref === res.ref).values; delete S.drafts[res.ref];
      for (const h in d.values) if (!(h in sent) || String(d.values[h]) === String(sent[h])) delete d.values[h]; if (Object.keys(d.values).length) { const id = TABS[res.tab].id; S.drafts[to] = { ...d, row: res.row, match: { column: id, value: res.cells[t.headers.indexOf(id)] } }; }
      if (to !== res.ref) { S.alias[res.ref] = to; if (S.sel?.ref === res.ref) S.sel.ref = to; }
    }
    if (j.rev) S.rev = j.rev; saveStore(); keep('sheet-v2', S.data); if (bad) throw new Error(bad); conn('ok', 'Saved');
  } catch (e) { conn('bad', 'Not saved yet'); toast(/fetch/i.test(e.message) ? 'Can’t reach the sheet. What you wrote is kept here, and saved when it can be.' : e.message, true); clearTimeout(_timer); _timer = setTimeout(save, 15000); }
  finally { S.saving = false; hud(); if (dirty().length && !bad && $('#conn')?.className === 'ok') later(); }
}
let _conn = ['busy', 'Loading']; function conn(c, t) { _conn = [c, t]; hud(); }
function hud() { const c = $('#conn'); if (!c) return; const n = dirty().length; c.className = _conn[0]; c.textContent = _conn[0] === 'ok' && n ? 'Writing' : _conn[1]; }
const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest('#page'); };
let _tt; function toast(m, bad, undo) { const t = $('#toast'); t.textContent = m; if (undo) { const b = el('button', '', 'Undo'); b.onclick = () => { t.className = ''; undo(); }; t.append(b); } t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(_tt); _tt = setTimeout(() => { t.className = ''; }, undo ? 8000 : 4200); }

// ----- the cards you are rewriting (private) -------------------------------------------------------------------------------
const src = () => OLD?.label || 'Original'; let OLD = null, FACES = []; const BYID = new Map();
function takeOld(o) {
  if (!o || !Array.isArray(o.entries) || !Array.isArray(o.folders)) return false; OLD = o; FACES = []; BYID.clear(); const folder = new Map(o.folders.map(f => [f.id, f]));
  const newest = o.entries.map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.supertype === 'token' && b.supertype === 'token' ? (a.token_type || '').localeCompare(b.token_type || '') : 0) || (a.cost || 0) - (b.cost || 0) || j - i).map(x => x[0]);
  for (const e of newest) {
    const f = folder.get(e.folder_id) || { name: '', color: '' }, base = { set: f.name, color: /^#[0-9a-f]{6}$/i.test(f.color) && f.color !== '#000000' ? f.color : '#fafaf7', who: o.who[f.name] || 'Neutral', type: e.supertype === 'token' ? 'Token' : e.supertype || 'Other' };
    FACES.push({ ...base, id: 'C-' + e.id, face: e }); (e.counterparts || []).filter(Boolean).forEach((c, i) => FACES.push({ ...base, id: 'CF-' + e.id + (i ? '-' + (i + 1) : ''), face: c, side: e.name }));
  }
  // (cards from elsewhere, written the same way)
  const other = new Map((o.more?.folders || []).map(f => [f.id, f])); for (const e of o.more?.entries || []) { const f = other.get(e.folder_id); FACES.push({ set: f.name, color: f.color, who: e.who, type: e.supertype, id: e.id, face: e }); }
  FACES.forEach(f => BYID.set(f.id, f)); return true;
}
/** The newest cards from CardSmith itself: its address is in the private file. */
async function freshOld() {
  if (!OLD?.source?.url) return; try { const j = await (await fetch(OLD.source.url + '?key=' + encodeURIComponent(OLD.source.key), { cache: 'no-store' })).json(); if (!j.ok || !j.entities?.CardEntry?.length) return; const o = { ...OLD, folders: j.entities.Folder.map(f => ({ id: f.id, name: f.name, color: f.color || '' })), entries: j.entities.CardEntry }, same = JSON.stringify(o.entries) === JSON.stringify(OLD.entries); takeOld(o); keep('old-cards', o); if (!same && !typing()) render(true); } catch (e) { /* the kept copy will do */ }
}
async function pickOld(file) {
  const m = $('#setMsg'); let o = null; try { const t = await file.text(); o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { /* not it */ }
  if (!takeOld(o)) { m.textContent = 'That is not the private notes file (Editor/private_cards.js).'; m.className = 'msg bad'; return; } await keep('old-cards', o); m.textContent = `${FACES.length} cards. Only this browser has them.`; m.className = 'msg ok'; render(); freshOld();
}

// ----- where you are -------------------------------------------------------------------------------------------
const here = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent), go = (...p) => { location.hash = '/' + p.map(encodeURIComponent).join('/'); };
const live = r => !/^(Delete|Left out)$/.test(val(r, 'Status'));
/** Your new versions by the card they came from, and the cards you left out. */
function written() { const by = new Map(), out = new Map(), own = []; for (const r of records('Cards')) { const f = val(r, 'From'), s = val(r, 'Status'); if (s === 'Left out') out.set(f, r); else if (s !== 'Delete') { if (f) by.set(f, [...(by.get(f) || []), r]); else own.push(r); } } return { by, out, own }; }
const ready = (id, w) => { const l = w.by.get(id); return !!l && l.every(r => val(r, 'Status') === 'Good'); }, finished = (f, w) => w.out.has(f.id) || ready(f.id, w);
function el(t, c, h) { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
function btn(ic, label, f, c = 'btn', title = '') { const b = el('button', c, (ic ? icon(ic, /btn/.test(c) ? 16 : 14) : '') + (label ? `<span>${esc(label)}</span>` : '')); b.type = 'button'; if (title) b.title = title; b.onclick = e => { e.stopPropagation(); f(e); }; return b; }
function render(keepPlace) {
  const y = scrollY, p = here(), bar = $('#bar'), page = $('#page'); $('#tabs').innerHTML = ''; bar.innerHTML = ''; page.innerHTML = ''; if (!keepPlace) { S.shown = 60; }
  const back = to => { const b = btn('', '', () => go(...to)); b.id = 'back'; b.className = ''; b.innerHTML = icon('back', 18); b.title = 'Back'; bar.append(b); }, title = (t, s) => bar.append(el('h1', '', esc(t) + (s ? `<small>${esc(s)}</small>` : '')));
  if (!p.length) { title('Book of Enoch'); gap(); hub(page); }
  else if (p[0] === 'Cards' && !p[1]) { back([]); title('Cards'); gap(); if (S.find.trim()) work(page, null); else who(page); }
  else if (p[0] === 'Cards') { back(['Cards']); const all = p[1] === '*' || p[1] === 'all'; if (p[1] === '*') title('Completed', 'everyone’s'); else if (all) title('All cards', 'everyone’s'); else title(p[1], setsOf(p[1]).join(', ')); gap(!all); work(page, all ? null : p[1], p[1] === '*' || p[2] === 'Completed'); }
  else if (p[0] === 'Deleted') { back([]); title('Recently Deleted'); gap(); bin(page); }
  else if (TABS[p[0]]) { back([]); title(p[0]); gap(true); plain(page, p[0]); }
  else return go();
  if (p.length < 2) bar.append(btn('trash', 'Recently Deleted', () => go('Deleted'))); bar.append(btn('gear', 'Settings', openSetup)); bar.classList.toggle('in', p.length > 1 || !!TABS[p[0]] && p[0] !== 'Cards');
  if (window.SHEET_LINK?.sheet) { const a = el('a', 'btn', icon('sheet')); a.href = window.SHEET_LINK.sheet; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Open the Google Sheet'; bar.append(a); } hud(); preview(); scrollTo(0, keepPlace ? y : 0);
  function gap(adds) {
    bar.append(el('div', 'gap')); const c = el('span'); c.id = 'conn'; bar.append(c); if (!p.length || p[0] === 'Deleted') return; if (!S.find && !S.finding) { bar.append(btn('search', '', () => { S.finding = true; render(true); $('#find').focus(); }, 'btn', 'Search')); more(); return; } const s = el('div', 'search', icon('search')), i = el('input'); i.placeholder = p[0] === 'Cards' && !p[1] ? 'Search every card…' : 'Search…'; i.value = S.find; i.id = 'find'; let t; i.oninput = () => { S.find = i.value; clearTimeout(t); t = setTimeout(() => { S.sel = null; render(); const n = $('#find'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 220); }; i.onblur = () => { if (!i.value && i.isConnected) { S.finding = false; setTimeout(() => { if (i.isConnected && !S.finding) render(true); }, 180); } }; s.append(i); bar.append(s); more();
    function more() { if (p[0] === 'Cards' && !p[1]) bar.append(btn('layers', 'All cards', () => go('Cards', 'all'), 'btn', 'Every character’s cards in one list'), btn('check', 'Completed', () => go('Cards', '*'), 'btn', 'Every card you have completed')); if (p[0] === 'Cards' && p[1] && p[1] !== '*' && !p[2]) bar.append(btn('', 'Still to write', () => { S.todo = !S.todo; render(); }, 'btn' + (S.todo ? ' on' : ''), 'Show only the cards with no new version yet')); if (adds && !TABS[p[0]].locked) bar.append(btn('plus', p[0] === 'Cards' ? 'New Card' : 'New ' + TABS[p[0]].one, () => addNew(p[0], p[1]))); }
  }
}
function setsOf(w) { return [...new Set(FACES.filter(f => f.who === w).map(f => f.set))].sort(); }
function tile(ic, name, small, to, o = {}) { const b = el('button', 'tile' + (o.wide ? ' wide' : ''), `<div class="ic${o.color ? ' col' : ''}"${o.color ? ` style="background:${o.color}"` : ''}>${icon(ic, 30)}</div><div><b>${esc(name)}</b>${small ? `<small>${esc(small)}</small>` : ''}</div>`); if (o.title) b.title = o.title; b.onclick = () => go(...to); return b; }
function hub(page) {
  const h = el('div', 'hub'), w = written(), done = FACES.filter(f => finished(f, w)).length; h.append(tile('grid', 'Cards', FACES.length ? `${done} of ${FACES.length} done` : 'Write the new version of each one', ['Cards'], { wide: true }));
  const g = el('div', 'tiles'); for (const n in TABS) if (n !== 'Cards') g.append(tile(TABS[n].icon, n, '', [n], { title: TABS[n].about })); h.append(g); page.append(h);
}
function who(page) {
  const h = el('div', 'hub'), g = el('div', 'tiles'), w = written(); if (!OLD) h.append(askFile());
  for (const n of E.characters) { const l = FACES.filter(f => f.who === n), d = l.filter(f => finished(f, w)).length; g.append(tile('layers', n, '', ['Cards', n], { color: n === 'Neutral' ? null : l.find(f => f.set === setsOf(n)[0])?.color, title: l.length ? `${setsOf(n).join(', ')}: ${d} of ${l.length} done` : '' })); }
  h.append(g); page.append(h);
}
function askFile() { const a = el('div', 'ask', '<p>To see the cards you are rewriting, choose your private notes file once: <b>Editor/private_cards.js</b> in the Book of Enoch folder. It stays in this browser.</p>'); a.append(btn('book', 'Choose the file', openSetup, 'btn primary')); return a; }

// ----- a character's cards: the old one on the left, yours on the right ------------------------------------------------
/** What sort of card the old one was, tokens and other sides included. Only what stays on the table with a value of its own is an Inscription. */
const SORT = f => { const e = f.face, s = f.type === 'Token' ? e.token_type || '' : f.side && e.supertype || f.type; return s === 'permanent' ? e.influence ? 'Unit' : '' : s; }, GUESS = f => /^(Unit|Structure|Trait)$/.test(SORT(f)) ? 'Inscription' : 'Vision', norm = s => String(s || '').replace(/\[[^\]]*\]/g, '').toLowerCase();
const hitFace = (f, q) => norm([f.face.name, f.face.subtype, f.face.ability, f.set].join('\n')).includes(q), hitRec = (r, q) => Object.entries(r.cur).some(([h, v]) => !/^(ID|From|Picture|Status)$/.test(h) && norm(v).includes(q));
/** The order of a page: by what the new version costs in Coins, or what the old one would cost where nothing is written yet; the deleted ones last.
    It is made when you come to the page and holds still while you work there; a card you add goes on top. */
function order(name, faces, own, w) {
  if (S.order?.name !== name) { const at = l => { const c = l.map(r => parseFloat(val(r, 'Coins'))).filter(n => !isNaN(n)); return c.length ? Math.min(...c) : 1e6; }, k = [...faces.map((f, i) => [f.id, w.out.has(f.id) ? 1e9 : w.by.has(f.id) ? at(w.by.get(f.id)) : +OLD?.coins?.[f.id] || 1e7, i]), ...own.map((r, i) => [val(r, 'ID'), at([r]), i])]; S.order = { name, ids: k.sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]) }; }
  const has = new Set(S.order.ids); S.order.ids.unshift(...own.map(r => val(r, 'ID')).filter(i => !has.has(i))); S.order.ids.push(...faces.map(f => f.id).filter(i => !has.has(i))); return S.order.ids;
}
function work(page, name, done) {
  const w = written(), q = S.find.trim().toLowerCase(), mine = FACES.filter(f => !name || f.who === name), loose = [...w.own, ...[...w.by].filter(([f]) => !BYID.has(f)).flatMap(x => x[1])].filter(r => !name || (val(r, 'Character') || 'Neutral') === name);
  function drawTabs() { const w = written(), good = mine.filter(f => !w.out.has(f.id) && ready(f.id, w)).length + w.own.filter(r => val(r, 'Status') === 'Good' && (val(r, 'Character') || 'Neutral') === name).length, d = mine.filter(f => finished(f, w)).length; $('#tabs').innerHTML = ''; for (const [t, n, on, to] of [['All cards', mine.length ? `${d} of ${mine.length} done` : loose.length, !done, ['Cards', name]], ['Completed', good, done, ['Cards', name, 'Completed']]]) { const b = el('button', on ? 'on' : '', `<span>${t}</span><small>${n}</small>`); b.onclick = () => go(...to); $('#tabs').append(b); } } work.tabs = name ? drawTabs : null; if (name) drawTabs();
  const box = el('div', 'work three'), rows = el('div', 'rows'); page.append(box); box.append(rows, side()); if (!OLD) rows.append(askFile());
  const own = new Map(loose.map(r => [val(r, 'ID'), r])), global = !name && !done, list = order((name || '*') + (done ? '/done' : ''), mine, loose, w).map(i => own.get(i) || BYID.get(i)).filter(Boolean).filter(x => global || (x.ref ? val(x, 'Status') === 'Good' : !w.out.has(x.id) && ready(x.id, w)) === !!done).filter(x => x.ref ? (done || !S.todo) && (!q || hitRec(x, q)) : (!name || x.who === name) && (!q || hitFace(x, q) || (w.by.get(x.id) || []).some(r => hitRec(r, q))) && (done || !S.todo || !w.by.has(x.id) && !w.out.has(x.id) || S.sel?.from === x.id));
  const row = (x, w) => { if (!x.ref) return pair(x, w); const p = el('div', 'pair'), n = el('div', 'new'); n.append(card(x)); p.append(n); return p; };
  if (list.length) rows.append(el('div', 'pair heads', `<div>${esc(src())}</div><div class="new">New version</div>`)); for (const x of list.slice(0, S.shown)) rows.append(row(x, w));
  if (list.length > S.shown) { const more = el('div', 'empty', 'More…'); rows.append(more); new IntersectionObserver((s, o) => { if (!s[0].isIntersecting) return; o.disconnect(); const at = S.shown; S.shown += 60; const w2 = written(); more.before(...list.slice(at, S.shown).map(x => row(x, w2))); if (S.shown >= list.length) more.remove(); else o.observe(more); }, { rootMargin: '900px' }).observe(more); }
  if (!list.length && OLD) rows.append(el('div', 'empty', q ? 'Nothing matches.' : done ? 'Nothing completed yet. Open a card and press Completed when it is as you want it.' : S.todo ? 'Nothing left to write here.' : 'Nothing here yet. Press New Card to write one.'));
}
const CROSS = '<svg class="cross" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M2 5 98 95M98 5 2 95" vector-effect="non-scaling-stroke"/></svg>';
function pair(f, w) {
  const p = el('div', 'pair' + (w.out.has(f.id) ? ' out' : '')); p.dataset.id = f.id; const a = el('div', 'entry' + (S.sel?.from === f.id ? ' sel' : ''), sourceHtml(f.face)); a.style.background = f.color; if (f.side) a.querySelector('.kind').textContent += ' · other side of ' + f.side; a.onclick = e => { e.stopPropagation(); openBoth(f); };
  const t = el('div', 'tools'); t.style.background = f.color; t.append(w.out.has(f.id) ? btn('undo', '', () => leaveOut(f, false), 'tool', 'Put it back') : btn('trash', '', () => leaveOut(f, true), 'tool del', 'Delete: put an X over it')); a.append(t); if (w.out.has(f.id)) a.insertAdjacentHTML('beforeend', CROSS); p.append(a);
  const n = el('div', 'new'), l = w.out.has(f.id) ? [] : w.by.get(f.id) || []; p.append(n); l.forEach(r => n.append(card(r, f)));
  if (w.out.has(f.id) && !l.length) { const o = el('div', 'outnote', w.by.has(f.id) ? 'Deleted, with its new version' : 'Deleted'); o.append(btn('undo', 'Put it back', () => leaveOut(f, false))); n.append(o); }
  else if (!l.length) { const x = el('div', 'entry asis', shown({ cur: { Kind: GUESS(f), ...oldWords(f) } })); x.style.background = f.color; x.title = 'Still as the old card. Click to change it.'; x.onclick = e => { e.stopPropagation(); openBoth(f); }; n.append(x); if (E.game[f.id]) n.append(btn('', 'Start from the one in the game', () => begin(f, E.game[f.id]), 'again', E.game[f.id].n + '\n' + E.game[f.id].x)); }
  else n.append(btn('plus', 'Another version', () => begin(f), 'again'));
  return p;
}
function redo(from) { const old = from && document.querySelector(`.pair[data-id="${CSS.escape(from)}"]`), f = BYID.get(from); if (old && f) { old.replaceWith(pair(f, written())); work.tabs?.(); } else render(true); }
/** Both sides at once: the old card with its preview, and its new version ready to write (a blank one if there is none yet). */
function openBoth(f) { if (S.sel?.from === f.id) return; const w = written(), l = !w.out.has(f.id) && w.by.get(f.id); if (l) choose({ from: f.id, ref: l[0].ref }, true); else if (w.out.has(f.id)) choose({ from: f.id }); else begin(f); }
function begin(f, g) { const v = { ID: newId('V'), From: f.id, Character: f.who, Kind: g ? g.k : GUESS(f), Status: 'Update' }; if (E.pics[f.id]) v.Picture = E.pics[f.id]; const old = oldWords(f); Object.assign(v, old); if (g) { v.Name = g.n; v.Text = g.x; v.Type = ''; v.Coins = old.Coins || g.c; v.Value = g.k !== 'Vision' ? g.v : ''; } const ref = addRow('Cards', v, old); if (g) later(); choose({ from: f.id, ref }, true); }
function addNew(tab, name) {
  if (tab !== 'Cards') { const v = { Status: 'Update' }; if (TABS[tab].id === 'ID') v.ID = newId({ Enemies: 'E', Omens: 'O', Characters: 'H' }[tab]); S.find = ''; const ref = addRow(tab, v); S.sel = { ref }; render(); focusIn(ref); return; }
  S.find = ''; S.todo = false; const ref = addRow('Cards', { ID: newId('V'), From: '', Character: name || 'Neutral', Kind: 'Inscription', Status: 'Update' }); S.sel = { ref }; const to = '#/' + ['Cards', name].map(encodeURIComponent).join('/'); S.focus = ref; if (location.hash === to) { render(); focusIn(ref); } else location.hash = to;
}
function leaveOut(f, yes) { const w = written(), had = w.out.get(f.id); if (yes && !had) addRow('Cards', { ID: newId('X'), From: f.id, Character: f.who, Status: 'Left out' }); else if (!yes && had) { if (had.row) setVal(had.ref, 'Status', 'Delete'); else delete S.drafts[had.ref]; } if (yes && S.sel?.from === f.id) S.sel = { from: f.id }; saveStore(); hud(); later(); redo(f.id); preview(); if (yes) toast('Deleted.', false, () => leaveOut(f, false)); }
/** Open something. A new version nobody wrote in is dropped again. */
function choose(to, focus) {
  const was = S.sel; if (was && to && was.ref === to.ref && was.from === to.from && !focus) return; S.sel = to; let gone = null;
  if (was?.ref) { const r = record(was.ref); if (r && !r.row && !r.dirty && now(was.ref) !== now(to?.ref || '')) { delete S.drafts[now(was.ref)]; saveStore(); gone = r; } }
  const tab = here()[0]; if (tab !== 'Cards') { render(true); } else { const ids = new Set([was?.from, to?.from].filter(Boolean)); if (gone && !was.from || [was, to].some(x => x && !x.from)) render(true); else ids.forEach(redo); } preview(); if (focus && to?.ref) focusIn(to.ref);
}
function focusIn(ref) { const e = document.querySelector(`[data-ref="${CSS.escape(now(ref))}"]`) || document.querySelector('.entry.edit'); if (!e) return; const i = e.querySelector('.nm'); i?.focus({ preventScroll: true }); const b = e.getBoundingClientRect(); if (b.bottom > innerHeight || b.top < 120) e.scrollIntoView({ block: 'center' }); }

// ----- one of yours --------------------------------------------------------------------------------------------------
function shown(r) {
  const vision = val(r, 'Kind') === 'Vision', chips = [['Edge', '#b91c1c'], ['Calligraphy', '#1d4ed8'], ['Duration', '#7e22ce']].filter(([h]) => val(r, h)).map(([h, c]) => `<span class="chip" style="color:${c}">${h} ${esc(val(r, h))}</span>`).join('') + (val(r, 'Coins') ? `<span class="chip" style="color:#7a5200">${esc(val(r, 'Coins'))} Coins</span>` : '') + (val(r, 'Status') === 'Idea' ? '<span class="st Idea">Idea</span>' : '');
  return `${vision ? '' : `<div class="val">${esc(val(r, 'Value') || '–')}</div>`}<div class="body"><span class="name">${esc(val(r, 'Name') || 'Untitled')}</span><span class="kind">${esc(val(r, 'Kind') + (val(r, 'Type') ? ' - ' + val(r, 'Type') : ''))}</span>${val(r, 'Text') ? `<div class="say">${rulesHtml(val(r, 'Text'))}</div>` : ''}${chips ? `<div class="chips">${chips}</div>` : ''}</div>`;
}
/** Completed: the card (every version of it) leaves the list, for the Completed tab. */
function complete(r, yes) {
  const from = val(record(r.ref), 'From'), l = from && BYID.has(from) ? (written().by.get(from) || []).map(x => x.ref) : [now(r.ref)], was = l.map(x => val(record(x), 'Status')); l.forEach(x => setVal(x, 'Status', yes ? 'Good' : 'Update')); S.sel = null; render(true);
  toast(yes ? 'Completed.' : 'Back in the list.', false, () => { l.forEach((x, i) => setVal(x, 'Status', was[i] || 'Update')); render(true); });
}
function card(r, f) {
  const on = S.sel?.ref && now(S.sel.ref) === r.ref, vision = val(r, 'Kind') === 'Vision', bg = f ? f.color : FACES.find(x => x.who === val(r, 'Character'))?.color || '#b9b3a6'; const e = el('div', 'entry' + (on ? ' sel edit' : '')); e.style.background = bg; e.dataset.ref = r.ref;
  if (!on) {
    e.innerHTML = shown(r);
    const t = el('div', 'tools'); t.style.background = bg; t.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); e.append(t); e.onclick = x => { x.stopPropagation(); choose({ from: val(r, 'From') || undefined, ref: r.ref }, true); }; return e;
  }
  const left = el('div', 'left'), body = el('div', 'body'); e.append(left, body); e.onclick = x => x.stopPropagation(); if (!vision) left.append(input(r, 'Value', '0', '', true)); const lr = el('div', 'row'); lr.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); left.append(lr, status(r));
  const good = val(r, 'Status') === 'Good', end = btn(good ? 'undo' : 'check', good ? 'Put back in the list' : 'Completed', () => complete(r, !good), 'finish' + (good ? ' off' : ''), good ? '' : 'Done with this card: it leaves the list, for the Completed tab');
  const a = el('div', 'row'); a.append(input(r, 'Name', 'Name', 'nm')); const ty = input(r, 'Type', 'Type'); ty.classList.add('ty'); a.append(ty);
  const seg = el('div', 'seg'); for (const k of ['Inscription', 'Vision']) seg.append(btn('', k, () => { setVal(r.ref, 'Kind', k); again(r); }, val(r, 'Kind') === k ? 'on' : '')); const b = el('div', 'row'); b.style.flexWrap = 'wrap'; b.append(seg); const who1 = el('select'); who1.style.width = '120px'; for (const c of E.characters) who1.append(new Option(c, c, false, c === val(r, 'Character'))); who1.title = 'Whose card it is'; who1.onchange = () => { setVal(r.ref, 'Character', who1.value); if (!val(r, 'From')) toast('Moved to ' + who1.value + '.'); }; b.append(who1, num(r, 'Coins'));
  const two = el('div', 'two'), x = el('div', '', CLAR); two.style.marginTop = '8px'; x.append(area(r, CLAR, 'How it works, if the text leaves a doubt', true)); two.append(x, extras(r)); body.append(a, b, area(r, 'Text', 'What the card does'), two, end); return e;
}
function again(r) { const f = val(r, 'From'); if (f && BYID.has(f)) redo(f); else render(true); preview(); }
function foot(r) {
  const d = el('div'), two = el('div', 'two'); two.style.marginTop = '8px'; for (const [h, p] of [[CLAR, 'How it works, if the text leaves a doubt'], ['Notes', 'Anything else']]) { const x = el('div', '', h); x.append(area(r, h, p, true)); two.append(x); } d.append(two);
  return d;
}
/** Edge, Calligraphy and Duration: only those the card has, added from a drop-down. */
function extras(r) {
  const d = el('div', '', 'Also has'), add = el('select'), has = new Set(); add.className = 'add'; const put = (h, focus) => { has.add(h); const l = el('div', 'row extra'), n = num(r, h); l.append(n, btn('trash', '', () => { setVal(r.ref, h, ''); has.delete(h); l.remove(); list(); }, 'tool del', 'Take it off')); d.append(l); list(); if (focus) n.querySelector('input').focus(); };
  const list = () => { add.innerHTML = ''; add.append(new Option('Add…', '')); for (const h of ['Edge', 'Calligraphy', 'Duration']) if (!has.has(h)) add.append(new Option(h, h)); add.hidden = has.size === 3; }; add.onchange = () => add.value && put(add.value, true); d.append(add); list(); for (const h of ['Edge', 'Calligraphy', 'Duration']) if (val(r, h)) put(h); return d;
}
function input(r, h, ph, c = '', number) { const i = el('input', c); i.value = val(r, h); i.placeholder = ph; i.dataset.h = h; if (number) i.inputMode = 'numeric'; i.oninput = () => { setVal(r.ref, h, i.value.trim() === '' ? '' : i.value); preview(); }; return i; }
function num(r, h) { const l = el('label', '', h); l.append(input(r, h, '–', '', true)); return l; }
function area(r, h, ph, small) { const t = el('textarea', small ? 'small' : ''); t.rows = small ? 1 : 3; t.value = val(r, h); t.placeholder = ph; t.dataset.h = h; const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; t.oninput = () => { setVal(r.ref, h, t.value); fit(); preview(); }; requestAnimationFrame(fit); return t; }
function status(r) { const s = el('select'); s.title = r.tab === 'Cards' ? 'Idea: not for the game yet.' : 'Good: as it should be. Update: changed. Idea: not for the game yet.'; if (r.tab === 'Cards' && val(r, 'Status') === 'Good') s.hidden = true; for (const x of r.tab === 'Cards' ? ['Update', 'Idea'] : ['Good', 'Update', 'Idea']) s.append(new Option(x, x, false, x === val(r, 'Status'))); s.onchange = () => setVal(r.ref, 'Status', s.value); return s; }
function twin(r) { r = record(r.ref); const v = { ...r.cur, Status: 'Update' }; if (v.ID) v.ID = newId(v.ID.split('-')[0] || 'V'); const id = TABS[r.tab].id; if (id !== 'ID') v[id] += ' (copy)'; const of = r.tab === 'Cards' && BYID.get(v.From), ref = addRow(r.tab, v, of ? oldWords(of) : null); later(); if (r.tab === 'Cards') choose({ from: val(r, 'From') || undefined, ref }, true); else { S.sel = { ref }; render(true); focusIn(ref); } }
function remove(r) {
  r = record(r.ref); const from = val(r, 'From'), was = val(r, 'Status'); if (S.sel?.ref && now(S.sel.ref) === r.ref) S.sel = from ? { from } : null;
  if (!r.row && !r.dirty) { delete S.drafts[r.ref]; saveStore(); } else setVal(r.ref, 'Status', 'Delete'); const show = () => { if (r.tab === 'Cards' && from && BYID.has(from)) redo(from); else render(true); preview(); }; show();
  if (r.row || r.dirty) toast('Deleted.', false, () => { setVal(r.ref, 'Status', was || 'Update'); show(); });
}

// ----- enemies, omens, characters, words, settings: one list each ------------------------------------------------------
function plain(page, tab) {
  const cfg = TABS[tab], q = S.find.trim().toLowerCase(), box = el('div', 'work'), rows = el('div', 'rows'); page.append(box); box.append(rows, side()); let l = records(tab).filter(live); if (q) l = l.filter(r => hitRec(r, q) || r.ref === now(S.sel?.ref || '')); if (tab === 'Words') l.sort((a, b) => !a.row - !b.row || val(a, 'Word').localeCompare(val(b, 'Word'))); else l.sort((a, b) => !a.row - !b.row);
  for (const r of l) {
    const on = S.sel?.ref && now(S.sel.ref) === r.ref, e = el('div', 'entry' + (on ? ' sel edit' : '')), big = tab === 'Enemies' ? val(r, 'Value') : ''; e.style.background = cfg.tint; e.dataset.ref = r.ref; rows.append(e);
    if (!on) { e.innerHTML = `${tab === 'Enemies' ? `<div class="val">${esc(big || '–')}</div>` : ''}<div class="body"><span class="name">${esc(val(r, TITLE(tab)) || 'Untitled')}</span>${tab === 'Settings' ? `<span class="kind" style="color:#171717;font-weight:600;font-style:normal">${esc(val(r, 'Value'))}</span>` : ''}${/^(Update|Idea)$/.test(val(r, 'Status')) ? ` <span class="st ${esc(val(r, 'Status'))}">${esc(val(r, 'Status'))}</span>` : ''}${val(r, TEXT(tab)) ? `<div class="say">${tab === 'Words' || tab === 'Settings' ? esc(val(r, TEXT(tab))) : rulesHtml(val(r, TEXT(tab)))}</div>` : ''}</div>`; if (!cfg.locked) { const t = el('div', 'tools'); t.style.background = cfg.tint; t.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); e.append(t); } e.onclick = x => { x.stopPropagation(); choose({ ref: r.ref }, true); }; continue; }
    const left = el('div', 'left'), body = el('div', 'body'); e.append(left, body); e.onclick = x => x.stopPropagation(); if (tab === 'Enemies') left.append(input(r, 'Value', '0', '', true)); if (!cfg.locked) { const lr = el('div', 'row'); lr.append(btn('copy', '', () => twin(r), 'tool', 'Duplicate'), btn('trash', '', () => remove(r), 'tool del', 'Delete')); left.append(lr); } left.append(status(r));
    const a = el('div', 'row'), n = input(r, TITLE(tab), TITLE(tab), 'nm'); a.append(n); if (cfg.locked) n.readOnly = true; if (tab === 'Settings') a.append(input(r, 'Value', 'Value')); if (tab === 'Enemies') a.append(btn('', 'Picture…', () => pickArt(r), 'mini')); body.append(a, area(r, TEXT(tab), { Words: 'What it means', Settings: 'What it does', Characters: 'What their cards are about' }[tab] || 'What it does'), foot(r));
  }
  if (!l.length) rows.append(el('div', 'empty', q ? 'Nothing matches.' : 'Nothing here yet.'));
}
function bin(page) {
  const rows = el('div', 'rows'); rows.style.padding = '16px 0 60px'; page.append(rows); let n = 0; for (const tab in TABS) for (const r of records(tab)) { if (val(r, 'Status') !== 'Delete' || !(val(r, TITLE(tab)) || val(r, TEXT(tab)))) continue; n++; const e = el('div', 'entry', `<div class="body"><span class="name">${esc(val(r, TITLE(tab)) || 'Untitled')}</span><span class="kind">${esc(tab === 'Cards' ? val(r, 'Character') + ' · ' + val(r, 'Kind') : TABS[tab].one)}</span><div class="say">${esc(val(r, TEXT(tab))).replace(/\n/g, '<br>')}</div></div>`); e.style.background = TABS[tab].tint || '#b9b3a6'; e.style.cursor = 'default'; const b = btn('undo', 'Put it back', () => { setVal(r.ref, 'Status', 'Update'); render(true); }, 'mini'); b.style.cssText = 'display:flex;align-items:center;gap:6px;align-self:center'; e.append(b); rows.append(e); } if (!n) rows.append(el('div', 'empty', 'Nothing has been deleted.'));
}

// ----- the preview -------------------------------------------------------------------------------------------------------
function side() { const s = el('aside', 'side'); s.id = 'side'; s.onclick = e => e.stopPropagation(); return s; }
const drawn = new Map(); async function drawFace(f) { const k = f.id + JSON.stringify(f.face); if (!drawn.has(k)) { if (drawn.size > 60) drawn.clear(); drawn.set(k, import('./cardsmith/draw.js').then(m => m.drawCard(f.face, '#ffffff', 2, OLD.kinds))); } return drawn.get(k); }
function preview() {
  const s = $('#side'); if (!s) return; const y = s.scrollTop, r = S.sel?.ref ? record(S.sel.ref) : null, f = BYID.get(S.sel?.from || (r && val(r, 'From'))), tab = here()[0]; if (!r && !f || tab === 'Cards' && !f) { s.innerHTML = '<div class="none">Click a card to preview</div>'; return; }
  const box = el('div', 'cards2'), col = (h, x) => { const d = el('div', '', h ? `<h4>${h}</h4>` : ''); if (x) d.append(x); box.append(d); return d; }, frag = [el('h3', '', 'Preview'), box]; const old1 = () => { if (!f) return; const old = $('#side .face'), d = col(''); d.classList.add('face'); d.dataset.id = f.id; if (written().out.has(f.id)) d.insertAdjacentHTML('beforeend', CROSS); if (old?.dataset.id === f.id && old.querySelector('canvas')) d.append(old.querySelector('canvas')); else drawFace(f).then(c => { if (d.isConnected) { const m = c.cloneNode(); m.getContext('2d').drawImage(c, 0, 0); m.removeAttribute('style'); d.append(m); } }).catch(() => { /* its words are in the list */ }); }; if (tab === 'Cards') { old1(); s.replaceChildren(...frag); return; }
  if (r && (r.tab === 'Enemies' || r.tab === 'Omens')) { const foe = r.tab === 'Enemies', p = +val(r, 'Picture'); col('', scaled(cardEl({ foe: true, name: val(r, 'Name'), value: foe ? val(r, 'Value') : null, vision: !foe, text: val(r, 'Text'), signs: val(r, 'Sign') ? [[val(r, 'Sign'), val(r, 'Number')]] : [], pic: foe && p >= 1 && p <= 25 ? `background-image:url(art/enemies/${p}.webp)` : foe ? '' : omenPic(val(r, 'ID')) }), 1.8)); frag.push(tipEl({ name: val(r, 'Name'), under: foe ? 'Enemy' : 'Omen', text: val(r, 'Text') })); }
  else if (r && r.tab === 'Words') { const w = val(r, 'Word'), l = w ? records('Cards').filter(live).filter(x => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(val(x, 'Text'))) : []; _words = null; frag.push(tipEl({ name: w, under: `${l.length} of your new cards use it`, text: val(r, 'Meaning') })); }
  else if (r) frag.push(tipEl({ name: val(r, TITLE(r.tab)), under: r.tab === 'Settings' ? val(r, 'Value') : 'Character', text: val(r, TEXT(r.tab)) }));
  s.replaceChildren(...frag); s.scrollTop = y;
}
const omenPic = id => /^O-[a-z_]+$/.test(id) ? `background-image:url(art/pages/${id.slice(2)}.webp)` : '';
function pickArt(r) {
  r = record(r.ref); const g = $('#artGrid'), foe = r.tab === 'Enemies', cur = +val(r, 'Picture'), used = new Set(foe ? [] : records('Cards').filter(live).map(x => +val(x, 'Picture'))), all = foe ? [...Array(25).keys()].map(i => i + 1) : [...Array(2825).keys()].map(i => i + 26).sort((a, b) => used.has(a) - used.has(b) || a - b), pick = n => { setVal(r.ref, 'Picture', n); preview(); $('#artPick').close(); }; g.innerHTML = ''; $('#artNone').onclick = () => pick('');
  const io = new IntersectionObserver(s => s.forEach(x => { if (x.isIntersecting) { const i = +x.target.dataset.n; x.target.firstChild.style.cssText = foe ? `background-image:url(art/enemies/${i}.webp)` : smallPic(i); io.unobserve(x.target); } }), { root: g, rootMargin: '300px' }); for (const i of all) { const b = el('button', i === cur ? 'on' : '', '<div class="pic"></div>'); b.dataset.n = i; b.onclick = () => pick(i); g.append(b); io.observe(b); } $('#artPick').showModal();
}

// ----- settings, and starting ----------------------------------------------------------------------------------------------
function openSetup() { $('#setUrl').value = S.url; $('#setKey').value = S.key; const m = $('#setMsg'); m.className = 'msg'; m.textContent = OLD ? `${FACES.length} old cards are loaded in this browser.` : ''; $('#setup').showModal(); }
async function start() {
  loadStore(); S.data = await kept('sheet-v2') || snapshot(); takeOld(await kept('old-cards'));
  // (a blank new version left from last time is dropped)
  for (const ref in S.drafts) if (!S.drafts[ref].row && !record(ref)?.dirty) delete S.drafts[ref];
  addEventListener('hashchange', () => { if (S.focus) { render(); focusIn(S.focus); S.focus = null; return; } S.sel = null; S.find = ''; S.finding = false; S.order = null; render(); }); document.addEventListener('click', e => { if (S.sel && e.target.isConnected && !e.target.closest('dialog, #toast, #top')) choose(null); });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !document.querySelector('dialog[open]') && (here()[0] in TABS)) { e.preventDefault(); if (!$('#find')) { S.finding = true; render(true); } $('#find').select(); } else if (e.key === 'Escape' && S.sel && !document.querySelector('dialog[open]')) { document.activeElement?.blur(); choose(null); } });
  $('#setClose').onclick = () => $('#setup').close(); $('#artClose').onclick = () => $('#artPick').close(); $('#setPrivate').onchange = e => e.target.files[0] && pickOld(e.target.files[0]); $('#setTest').onclick = async () => { S.url = $('#setUrl').value.trim(); S.key = $('#setKey').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(S.url)) { $('#setMsg').textContent = 'That is not the sheet’s web app link.'; $('#setMsg').className = 'msg bad'; return; } saveStore(); await reload(); $('#setMsg').textContent = _conn[1]; };
  render(); reload().then(() => dirty().length && save()); freshOld();
  // stay in step with the sheet: a small question every 20 seconds, and everything again only when something in it has changed
  const look = async () => { if (!S.url || S.saving || dirty().length || document.hidden || typing()) return; try { const j = await api(null, '&rev=1'); if (String(j.rev) !== String(S.rev)) reload(); } catch (e) { conn('bad', 'Can’t reach the sheet'); } }; setInterval(look, 20000); document.addEventListener('visibilitychange', look);
  addEventListener('beforeunload', () => { if (dirty().length) { _leaving = true; save(); } });
}
document.addEventListener('DOMContentLoaded', start);
