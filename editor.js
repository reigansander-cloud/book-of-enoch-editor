// Book of Enoch: the content editor. It is Dragon's Favor's editor, for this game: it reads and writes the Google Sheet through the web
// app in sheet/Code.gs, with the link and key in sheet_link.js. Until the sheet answers it shows the copy in editor_data.js.
'use strict';

const $ = s => document.querySelector(s);
const STORE = 'enoch-editor-v1';

// ----- what each tab is -----------------------------------------------------------------------------------
// (each page has one colour, the same as its tab in the sheet)
const TABS = {
  // the old game's cards that don't work in the new one (Crawl), to be gone through; the first rows are the rules that settle many at once
  'Flagged': { label: 'Flagged', id: 'ID', title: 'Name', kind: 'flag', color: '#d8a13a', lock: true },
  'Cards': { label: 'Cards', id: 'ID', title: 'Name', kind: 'card', color: '#c2321f' },
  'Other cards': { label: 'Other cards', id: 'ID', title: 'Name', kind: 'card', color: '#c77f2a' },
  'Blots': { label: 'Blots', id: 'Name', title: 'Name', kind: 'obs', color: '#7d6bb3', lock: true },
  'Pages': { label: 'Pages', id: 'Name', title: 'Name', kind: 'page', color: '#b99a3e', lock: true },
  'Discoveries': { label: 'Discoveries', id: 'Name', title: 'Name', kind: 'disc', color: '#4f9a6b', lock: true },
  'Special pages': { label: 'Special pages', id: 'Name', title: 'Name', kind: 'special', color: '#3f8fa8', lock: true },
  'Doctrines': { label: 'Doctrines', id: 'Name', title: 'Name', kind: 'doctrine', color: '#4a6fc0', lock: true },
  'Words': { label: 'Words', id: 'Word', title: 'Word', kind: 'word', color: '#a8568c' },
  'Characters': { label: 'Characters', id: 'ID', title: 'Name', kind: 'character', color: '#9a6a48' },
  'Settings': { label: 'Settings', id: 'Setting', title: 'Setting', kind: 'setting', color: '#7f8a86', lock: true },
};
const CLAR = 'Mechanical clarifications';
const STATUS_COLOR = { Good: 'var(--s-good)', Update: 'var(--s-update)', Delete: 'var(--s-delete)', Idea: 'var(--s-idea)', Review: 'var(--s-review)', New: 'var(--s-new)', Converted: 'var(--s-good)' };
const S = {
  url: '', key: '', local: false,
  data: null,          // { tabs: { name: { headers, rows: [{row, cells}] } }, sheet }
  tab: 'Cards', ref: null, filter: '', chips: {},
  alias: {},           // the ref a new row had before the sheet gave it a number -> its ref now
  drafts: {},          // ref -> { tab, row, match, values: {header: value} }
  saving: false, loadedAt: null,
};
let _zoom = 1, _saveTimer = null, _index = {};

// ----- storage --------------------------------------------------------------------------------------------
function loadStore() {
  try {
    const st = JSON.parse(localStorage.getItem(STORE) || '{}');
    S.url = st.url || (window.SHEET_LINK && window.SHEET_LINK.url) || '';
    S.key = st.key || (window.SHEET_LINK && window.SHEET_LINK.key) || '';
    S.local = !!st.local;
    S.drafts = st.drafts || {};
    // unsaved edits kept from before the tab and columns were renamed (23 December 2026)
    const NEW = { Obstructions: 'Blots', Prowess: 'Edge' };
    S.drafts = Object.fromEntries(Object.entries(S.drafts).map(([ref, d]) => [ref.replace(/^Obstructions#/, 'Blots#'), Object.assign({}, d, { tab: NEW[d.tab] || d.tab, values: Object.fromEntries(Object.entries(d.values || {}).map(([h, v]) => [NEW[h] || h, v])) })]));
    S.tab = st.tab && TABS[st.tab] ? st.tab : 'Cards';
  } catch (e) { /* first visit */ }
}
function saveStore() {
  localStorage.setItem(STORE, JSON.stringify({ url: S.url, key: S.key, local: S.local, drafts: S.drafts, tab: S.tab }));
}
// the last copy of the sheet, so the page opens with it at once (too big for localStorage)
const BOX = 'enoch-editor';
async function keepData() { try { const c = await caches.open(BOX); await c.put('sheet-copy', new Response(JSON.stringify(S.data))); } catch (e) { /* private window */ } }
async function oldData() { try { const r = await (await caches.open(BOX)).match('sheet-copy'); return r ? await r.json() : null; } catch (e) { return null; } }

// ----- data ------------------------------------------------------------------------------------------------
function snapshotData() {
  const tabs = {};
  Object.keys(TABS).forEach(name => { const p = E.snapshot[name] || { headers: [], rows: [] }; tabs[name] = { headers: p.headers, rows: p.rows.map((cells, i) => ({ row: i + 2, cells: [...cells] })) }; });
  return { tabs, sheet: 'built-in copy' };
}
/** The row as it was when the game last read the sheet, by header. */
const _snap = {};
function snapRow(tab, id) {
  if (!_snap[tab]) { const p = E.snapshot[tab] || { headers: [], rows: [] }, m = _snap[tab] = new Map(); p.rows.forEach(r => m.set(r[0], Object.fromEntries(p.headers.map((h, i) => [h, r[i]])))); }
  return _snap[tab].get(id) || null;
}
function tabData(tab) { return S.data && S.data.tabs[tab] ? S.data.tabs[tab] : { headers: [], rows: [] }; }
function H(tab, name) { const hs = tabData(tab).headers; const i = hs.indexOf(name); return i; }
function refOf(tab, row) { return tab + '#' + row; }
// 2,850 cards: each page's rows are read once, and again only when the sheet's copy changes
function index(tab) {
  const t = tabData(tab), was = _index[tab]; if (was && was.t === t && was.n === t.rows.length) return was;
  const m = new Map(); t.rows.forEach(r => m.set(refOf(tab, r.row), rowRec(tab, t, r))); return _index[tab] = { t, n: t.rows.length, m };
}
function rowRec(tab, t, r) { const base = {}; t.headers.forEach((h, i) => { if (h) base[h] = r.cells[i] ?? ''; }); return { tab, ref: refOf(tab, r.row), row: r.row, base, cur: base, dirty: false }; }
function records(tab) {
  const out = [...index(tab).m.values()];
  Object.keys(S.drafts).forEach(ref => { const d = S.drafts[ref]; if (d.tab !== tab) return; const i = d.row ? out.findIndex(r => r.row === d.row) : -1; if (i >= 0) out[i] = makeRec(tab, ref, d.row, out[i].base); else if (d.row === 0) out.push(makeRec(tab, ref, 0, {})); });
  return out;
}
function makeRec(tab, ref, row, base) {
  const d = S.drafts[ref];
  const cur = Object.assign({}, base, d ? d.values : {});
  return { tab, ref, row, base, cur, dirty: !!(d && Object.keys(d.values).some(k => String(d.values[k]) !== String(base[k] ?? ''))) };
}
function now(ref) { while (S.alias[ref]) ref = S.alias[ref]; return ref; }
function record(ref) { ref = now(ref); const d = S.drafts[ref], tab = ref.split('#')[0], r = index(tab).m.get(ref); return d ? makeRec(tab, ref, d.row, r ? r.base : {}) : r || null; }
function val(rec, h) { return String(rec.cur[h] ?? ''); }
function setVal(ref, h, v) {
  ref = now(ref);
  const rec = record(ref); if (!rec) return;
  const cfg = TABS[rec.tab];
  if (!S.drafts[ref]) S.drafts[ref] = { tab: rec.tab, row: rec.row, match: rec.row ? { column: cfg.id, value: rec.base[cfg.id] ?? '' } : null, values: {} };
  S.drafts[ref].values[h] = v;
  saveStore();
  updateHud(); refreshListItem(ref); renderPreview();
  const f = document.querySelector(`[data-ref="${CSS.escape(ref)}"][data-h="${CSS.escape(h)}"]`) || document.querySelector(`[data-h="${CSS.escape(h)}"]`);
  if (f) f.closest('.f')?.classList.toggle('changed', String(v) !== String(rec.base[h] ?? ''));
  if (!S.local) scheduleAutoSave();
}
function dirtyRefs() { return Object.keys(S.drafts).filter(ref => { const r = record(ref); return r && r.dirty; }); }

// ----- talking to the sheet --------------------------------------------------------------------------------
async function api(method, body) {
  if (method === 'GET') {
    const r = await fetch(S.url + '?key=' + encodeURIComponent(S.key) + (body || ''), { cache: 'no-store' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'The sheet refused.');
    return j;
  }
  // text/plain keeps the request "simple" so Apps Script needs no CORS preflight
  const r = await fetch(S.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ key: S.key }, body)), keepalive: !!_leaving });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'The sheet refused.');
  return j;
}
let _leaving = false;
async function reload(quiet) {
  if (S.local || !S.url) { S.data = snapshotData(); renderAll(); setConn('local', 'Browsing the built-in copy (not linked)'); return; }
  setConn('busy', 'Loading…');
  try {
    const j = await api('GET');
    S.data = { tabs: j.tabs, sheet: j.sheet }; S.rev = j.rev; S.loadedAt = Date.now(); keepData();
    rebindDrafts(); saveStore(); renderAll(true);
    setConn('ok', 'Linked: ' + j.sheet);
    if (!quiet) toast('Loaded fresh from the sheet.');
  } catch (e) {
    setConn('bad', 'Can\'t reach the sheet');
    if (!S.data) S.data = snapshotData();
    renderAll();
    toast(/failed to fetch/i.test(e.message) ? 'Couldn\'t reach the sheet. Check the link (⚙).' : e.message, true);
  }
}
/** After the sheet changes under us, point drafts at the rows that still hold the same thing. */
function rebindDrafts() {
  Object.entries(S.drafts).forEach(([ref, d]) => {
    if (!d.row || !d.match) return;
    const t = tabData(d.tab), ci = t.headers.indexOf(d.match.column);
    const here = t.rows.find(r => r.row === d.row);
    if (here && String(here.cells[ci]) === String(d.match.value)) return;
    const found = t.rows.find(r => String(r.cells[ci]) === String(d.match.value));
    if (found) { delete S.drafts[ref]; d.row = found.row; S.drafts[refOf(d.tab, found.row)] = d; }
  });
}
function scheduleAutoSave() { clearTimeout(_saveTimer); _saveTimer = setTimeout(() => save(dirtyRefs(), true), 1300); }
async function save(refs, auto) {
  if (S.local) { toast('Not linked: your edits are kept in this browser. Link the sheet (⚙) to save them there.'); return; }
  if (!refs.length || S.saving) return;
  S.saving = true; updateHud(); setConn('busy', 'Saving…');
  const edits = refs.map(ref => {
    const d = S.drafts[ref], rec = record(ref);
    const values = {};
    Object.entries(d.values).forEach(([h, v]) => { if (String(v) !== String(rec.base[h] ?? '')) values[h] = v; });
    return { tab: d.tab, row: d.row, match: d.match, values, ref };
  });
  try {
    const j = await api('POST', { edits });
    let bad = 0;
    j.results.forEach(res => {
      if (!res.ok) { bad++; toast(res.error, true); return; }
      const t = tabData(res.tab);
      const existing = t.rows.find(r => r.row === res.row);
      if (existing) existing.cells = res.cells; else t.rows.push({ row: res.row, cells: res.cells });
      _index[res.tab] = null;
      const wasRef = res.ref, newRef = refOf(res.tab, res.row);
      // Keep anything typed while this save was on its way: only the values the sheet now holds are done.
      const d = S.drafts[wasRef], sentVals = (edits.find(e => e.ref === wasRef) || {}).values || {};
      delete S.drafts[wasRef];
      if (d) {
        Object.keys(d.values).forEach(h => { if (h in sentVals && String(d.values[h]) === String(sentVals[h])) delete d.values[h]; });
        if (Object.keys(d.values).length) {
          const cfg = TABS[res.tab], ci = t.headers.indexOf(cfg.id);
          d.row = res.row; d.match = { column: cfg.id, value: ci >= 0 ? (res.cells[ci] ?? '') : '' };
          S.drafts[newRef] = d;
        }
      }
      if (newRef !== wasRef) S.alias[wasRef] = newRef;
      if (S.ref === wasRef) S.ref = newRef;
    });
    if (j.rev) S.rev = j.rev;
    saveStore(); keepData();
    setConn('ok', 'Linked: ' + (S.data.sheet || 'sheet'));
    if (!auto && !bad) toast('Saved to the sheet. Those rows are marked Update.');
  } catch (e) {
    setConn('bad', 'Save failed'); toast(e.message, true);
  } finally {
    S.saving = false; refs.forEach(ref => { const el = document.querySelector(`#list .item[data-ref="${CSS.escape(ref)}"]`); if (el) el.dataset.ref = now(ref); refreshListItem(now(ref)); }); updateHud();
    // Rebuilding the form under someone's cursor throws them out of the field, so only refresh it when idle.
    if (typing()) refreshChangedMarks(); else renderForm();
    if (dirtyRefs().length) scheduleAutoSave();
  }
}
/** True while a field of the form has the keyboard. */
function typing() { const a = document.activeElement; return !!(a && a.closest && a.closest('#form') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }
/** Re-mark which fields differ from the sheet, without rebuilding them. */
function refreshChangedMarks() {
  const rec = S.ref ? record(S.ref) : null; if (!rec) return;
  document.querySelectorAll('#form [data-h]').forEach(f => {
    const h = f.dataset.h;
    f.closest('.f')?.classList.toggle('changed', String(val(rec, h)) !== String(rec.base[h] ?? ''));
  });
}

// ----- chrome ----------------------------------------------------------------------------------------------
function setConn(kind, text) { const c = $('#conn'); c.className = kind; c.textContent = text; c.title = text; }
let _toastT;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(_toastT); _toastT = setTimeout(() => t.className = '', 3400); }
function updateHud() {
  const n = dirtyRefs().length, b = $('#saveAll');
  b.disabled = !n || S.saving || S.local;
  b.textContent = S.saving ? 'Saving…' : S.local ? (n ? `${n} kept in browser` : 'Not linked') : n ? `Save ${n} change${n > 1 ? 's' : ''}` : 'All saved ✓';
  renderTabs();
}
/** gentle: new data came in while someone may be typing, so leave the field they are in alone. */
function renderAll(gentle) {
  document.documentElement.style.setProperty('--page', TABS[S.tab].color); const at = $('#list').scrollTop, at2 = $('#form').scrollTop;
  renderTabs(); renderFilters(); renderList(); if (!(gentle && typing())) { renderForm(); $('#form').scrollTop = at2; } renderPreview(); updateHud(); if (gentle) $('#list').scrollTop = at;
}
function renderTabs() {
  const nav = $('#tabs'); nav.innerHTML = '';
  Object.entries(TABS).forEach(([name, cfg]) => {
    const b = document.createElement('button');
    b.style.setProperty('--tab', cfg.color);
    if (name === S.tab) b.className = 'on';
    const dirty = Object.keys(S.drafts).some(ref => S.drafts[ref].tab === name && record(ref)?.dirty);
    b.innerHTML = `${cfg.label}<span class="count">${tabData(name).rows.length}</span>${dirty ? '<span class="dirty"></span>' : ''}`;
    b.onclick = () => openTab(name);
    nav.appendChild(b);
  });
}

function openTab(name, ref) {
  S.tab = name; S.ref = ref || null; S.chips = {}; S.filter = ''; $('#search').value = ''; saveStore(); renderAll(); $('#list').scrollTop = 0; $('#form').scrollTop = 0;
  if (ref) document.querySelector('#list .item.on')?.scrollIntoView({ block: 'center' });
}

// ----- catalogue -------------------------------------------------------------------------------------------
function chipDefs() {
  const recs = records(S.tab);
  const defs = [];
  const statuses = [...new Set(recs.map(r => val(r, 'Status')).filter(Boolean))];
  if (statuses.length) defs.push({ key: 'Status', values: statuses, color: v => STATUS_COLOR[v] });
  if (TABS[S.tab].kind === 'flag') {
    const n = {}; recs.forEach(r => { if (!isRule(r)) list(val(r, 'Reason')).forEach(x => { n[x] = (n[x] || 0) + 1; }); }); const by = h => { const k = {}; recs.forEach(r => { const v = val(r, h); if (v) k[v] = (k[v] || 0) + 1; }); return Object.keys(k).sort((a, b) => k[b] - k[a]); };
    defs.push({ key: 'flag', label: 'What to go through', values: ['Rules (settle these first)', 'Only one reason', 'First draft complete', 'Needs your words'] }); defs.push({ key: 'reason', label: 'Reason', values: Object.keys(n).sort((a, b) => n[b] - n[a]), show: v => `${v} ${n[v]}` }); defs.push({ key: 'Class', label: 'Character', values: by('Class') });
  }
  if (TABS[S.tab].kind === 'card') {
    const by = h => { const n = {}; recs.forEach(r => { const v = val(r, h); if (v) n[v] = (n[v] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a]); };
    defs.push({ key: 'what', label: 'What it is', values: S.tab === 'Cards' ? ['Inscription', 'Vision', 'No effect', 'Left out for now'] : ['Vision', 'Left out for now'] });
    if (S.tab === 'Cards') defs.push({ key: 'Ink', label: 'Ink', values: by('Ink').sort((a, b) => a - b), show: v => v + ' Ink' }); else defs.push({ key: 'Role', values: by('Role') });
    defs.push({ key: 'Class', label: 'Character', values: by('Class') }); defs.push({ key: 'Kind', values: by('Kind') });
  }
  return defs;
}
function renderFilters() {
  const box = $('#filters'); box.innerHTML = '';
  chipDefs().forEach(def => def.values.forEach(v => {
    const b = document.createElement('button');
    const on = S.chips[def.key] === v;
    b.className = 'chip' + (on ? ' on' : '');
    b.innerHTML = (def.color && def.color(v) ? `<span class="dot" style="background:${def.color(v)}"></span>` : '') + esc(def.show ? def.show(v) : v);
    b.title = (def.label || def.key) + ': ' + v;
    b.onclick = () => { if (on) delete S.chips[def.key]; else S.chips[def.key] = v; renderFilters(); renderList(); };
    box.appendChild(b);
  }));
}
function visibleRecords() {
  const q = S.filter.trim().toLowerCase();
  return records(S.tab).filter(r => {
    for (const [k, v] of Object.entries(S.chips)) {
      if (k === 'reason') { if (!list(val(r, 'Reason')).includes(v)) return false; }
      else if (k === 'flag') { if (!(v[0] === 'R' ? isRule(r) : !isRule(r) && (v[0] === 'O' ? list(val(r, 'Reason')).length === 1 : v[0] === 'F' ? val(r, 'First draft') === 'Complete' : val(r, 'First draft') !== 'Complete'))) return false; }
      else if (k === 'what') { const id = val(r, 'ID'); if (!({ Inscription: () => !isVision(r), Vision: () => isVision(r), 'No effect': () => /^(No (effect|ability)\.)?$/.test(val(r, 'Text')), 'Left out for now': () => SET.broken.has(id) })[v]()) return false; }
      else if (val(r, k) !== v) return false;
    }
    if (!q) return true;
    return Object.values(r.cur).some(x => String(x).toLowerCase().includes(q));
  });
}
function itemTitle(r) { const cfg = TABS[r.tab]; return val(r, cfg.title) || val(r, cfg.id) || '(new)'; }
function itemSub(r) {
  switch (TABS[r.tab].kind) {
    case 'card': return [isVision(r) ? 'Vision' : val(r, 'Revelation') + ' Revelation', val(r, 'Ink') + ' Ink', val(r, 'Class')].join(' · ');
    case 'flag': return isRule(r) ? 'Rule · ' + val(r, 'Reason') : val(r, 'Reason') + (val(r, 'Class') ? ' · ' + val(r, 'Class') : '');
    case 'obs': return '−' + val(r, 'Strength') + (val(r, 'Tags') ? ' · ' + val(r, 'Tags') : '');
    case 'page': return `Reach ${val(r, 'Target')} with ${val(r, 'Ink')} Ink` + (val(r, 'Pages of the run') ? ' · page ' + val(r, 'Pages of the run') : '');
    case 'word': return val(r, 'Meaning');
    case 'character': return list(val(r, 'Deck')).length + ' cards';
    case 'setting': return val(r, 'Value') + ' · ' + val(r, 'What it does');
    default: return val(r, 'Text');
  }
}
/** A row of the Flagged page that is a rule for many cards, not a card. */
function isRule(r) { return val(r, 'ID').startsWith('RULE-'); }
function thumbHtml(r) {
  const kind = TABS[r.tab].kind;
  if (kind === 'flag') { const c = isRule(r) ? null : cardById(val(r, 'ID')); return c ? thumbHtml(c) : ''; }
  if (kind === 'card') { const st = picStyle(val(r, 'ID'), val(r, 'Picture'), true); return st ? `<div class="thumb pic" style="${st}"></div>` : '<div class="thumb none">?</div>'; }
  if (kind === 'obs') return `<div class="thumb pic" style="${ownPic(val(r, 'Name'))}"></div>`;
  if (kind === 'page') return `<div class="thumb pic" style="background-image:url(art/pages/${encodeURIComponent(val(r, 'Name').toLowerCase().replace(/ /g, '_'))}.webp);background-size:cover;background-position:50%"></div>`;
  return '';
}
function renderList() {
  const list = $('#list'); list.innerHTML = '';
  const recs = visibleRecords();
  if (!recs.length) { list.innerHTML = '<div class="empty">Nothing matches.</div>'; return; }
  const frag = document.createDocumentFragment();
  recs.forEach(r => frag.appendChild(listItem(r)));
  list.appendChild(frag);
}
function listItem(r) {
  const d = document.createElement('div');
  d.className = 'item' + (r.ref === S.ref ? ' on' : '');
  d.dataset.ref = r.ref;
  const st = val(r, 'Status');
  d.innerHTML = thumbHtml(r) + `<div class="txt"><div class="nm">${esc(itemTitle(r))}</div><div class="sub">${esc(itemSub(r))}</div></div>` +
    (r.dirty ? '<span class="unsaved" title="Not saved yet"></span>' : '') + (st ? `<span class="st" style="background:${STATUS_COLOR[st] || '#ccc'}">${esc(st)}</span>` : '');
  d.onclick = () => select(r.ref);
  return d;
}
function refreshListItem(ref) {
  const old = document.querySelector(`#list .item[data-ref="${CSS.escape(ref)}"]`);
  const r = record(ref);
  if (old && r) old.replaceWith(listItem(r));
}
function select(ref) {
  S.ref = ref;
  document.querySelectorAll('#list .item').forEach(x => x.classList.toggle('on', x.dataset.ref === ref));
  renderForm(); renderPreview();
}

// ----- new rows ----------------------------------------------------------------------------------------------
function list(s) { return String(s).split(',').map(x => x.trim()).filter(Boolean); }
function nextId() { const n = [...records('Cards'), ...records('Other cards')].map(r => /^N-(\d+)$/.exec(val(r, 'ID'))).filter(Boolean).map(m => +m[1]); return 'N-' + String(Math.max(0, ...n) + 1).padStart(4, '0'); }
const FRESH = {
  card: () => ({ ID: nextId(), Name: 'The New Inscription', Class: 'Neutral', Revelation: '3', Ink: '1', Text: 'No effect.', Kind: 'Unit', Role: S.tab === 'Cards' ? 'Inscription' : 'Generated / scripted', Calligraphy: '0', Edge: '0', Lasts: '0', Provision: '0' }),
  obs: () => ({ Name: 'New Blot', Strength: '3' }), page: () => ({ Name: 'New Page', Target: '40', Ink: '12', Thresholds: '10, 20, 30', 'Special spaces': '', Blots: '' }),
  disc: () => ({ Name: 'New Discovery', Multiplier: '1', Added: '0' }), word: () => ({ Word: 'New word' }), character: () => ({ ID: 'new', Name: 'New Character', Deck: '', 'Unlock need': '0' }),
};
function newItem() {
  const cfg = TABS[S.tab]; if (cfg.kind === 'flag') { toast('This page lists the old cards that need a new wording. Make new cards on the Cards page.'); return; } if (cfg.kind === 'setting') { toast('A new setting has to be built into the game first. Ask Claude.'); return; }
  const ref = S.tab + '#new' + Date.now();
  const values = Object.assign({ Status: 'Update' }, FRESH[cfg.kind] ? FRESH[cfg.kind]() : { [cfg.title]: 'New ' + cfg.label.replace(/s$/, '') });
  S.drafts[ref] = { tab: S.tab, row: 0, match: null, values }; S.chips = {}; S.filter = ''; $('#search').value = '';
  saveStore(); renderFilters(); renderList(); select(ref); updateHud(); document.querySelector('#list .item.on')?.scrollIntoView({ block: 'center' });
  if (!S.local) scheduleAutoSave();
}

// ----- forms -------------------------------------------------------------------------------------------------
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function fieldset(parent, legend) { const f = el('fieldset'); f.appendChild(el('legend', null, esc(legend))); parent.appendChild(f); return f; }
function field(rec, h, label, opt = {}) {
  const box = el('div', 'f' + (String(val(rec, h)) !== String(rec.base[h] ?? '') && rec.row ? ' changed' : ''));
  box.appendChild(el('label', null, esc(label || h)));
  let input;
  if (opt.options) {
    input = el('select');
    const opts = [...opt.options]; if (val(rec, h) && !opts.includes(val(rec, h))) opts.unshift(val(rec, h));
    opts.forEach(o => { const op = el('option', null, esc(o)); op.value = o; if (o === val(rec, h)) op.selected = true; input.appendChild(op); });
    input.onchange = () => setVal(rec.ref, h, input.value);
  } else if (opt.long) {
    input = el('textarea'); input.value = val(rec, h); input.rows = opt.rows || 3;
    input.oninput = () => setVal(rec.ref, h, input.value);
  } else {
    input = el('input'); input.type = opt.number ? 'number' : 'text'; input.value = val(rec, h);
    if (opt.number) input.min = 0;
    if (opt.lock && rec.row) input.readOnly = true;
    if (opt.from) { const id = 'dl-' + h.replace(/\W/g, ''), dl = el('datalist'); dl.id = id; opt.from.forEach(o => { const op = el('option'); op.value = o; dl.appendChild(op); }); input.setAttribute('list', id); box.appendChild(dl); }
    input.oninput = () => setVal(rec.ref, h, input.value);
  }
  input.dataset.h = h; input.dataset.ref = rec.ref;
  box.appendChild(input);
  if (opt.hint) box.appendChild(el('div', 'hint', opt.hint));
  return box;
}
function statusField(rec) {
  const box = el('div', 'f');
  box.appendChild(el('label', null, 'Status'));
  const pick = el('div', 'status-pick');
  const cur = val(rec, 'Status');
  ['Good', 'Update', 'Delete', 'Idea', ...(['Review', 'New', 'Converted'].includes(cur) ? [cur] : [])].forEach(s => {
    const b = el('button', s === cur ? 'on' : '', esc(s));
    if (s === cur) b.style.background = STATUS_COLOR[s];
    b.title = (rec.tab === 'Flagged' ? { Good: 'Settled: it is in the new game with this wording', Update: 'Decided: build it with this wording', Delete: 'Leave it out of the new game', Idea: 'Decide later' } : null)?.[s] || { Good: 'In the game as written', Update: 'Changed: needs implementing in the game', Delete: 'Leave it out of the game', Idea: 'Not in the game yet: left out when the sheet is brought in' }[s] || '';
    b.onclick = () => { setVal(rec.ref, 'Status', s); renderForm(); };
    pick.appendChild(b);
  });
  box.appendChild(pick);
  return box;
}
function used(tab, h) { const n = {}; records(tab).forEach(r => list(val(r, h)).forEach(t => { n[t] = (n[t] || 0) + 1; })); return Object.keys(n).sort((a, b) => n[b] - n[a]); }
function tagsField(rec) {
  const box = el('div', 'f'); box.appendChild(el('label', null, 'Marks a few cards look for (click to add or remove; not shown on the card)'));
  const cur = list(val(rec, 'Tags')), n = {}; records(rec.tab).filter(r => val(r, 'Class') === val(rec, 'Class')).forEach(r => list(val(r, 'Tags')).forEach(t => { n[t] = (n[t] || 0) + 1; }));
  const some = [...new Set([...cur, ...Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 12)])], grid = el('div', 'kw-pick tags');
  some.forEach(t => { const on = cur.includes(t), b = el('button', on ? 'on' : '', esc(t)); b.onclick = () => { setVal(rec.ref, 'Tags', (on ? cur.filter(x => x !== t) : [...cur, t]).join(', ')); renderForm(); }; grid.appendChild(b); });
  if (some.length) box.appendChild(grid);
  const typed = field(rec, 'Tags', 'As text, with commas'); typed.querySelector('input').onchange = () => renderForm(); box.appendChild(typed); return box;
}
const PHRASES = ['Inscribed: ', 'Invoke: ', 'Enduring: ', 'Upon Erasure: ', 'illuminate this by 2', 'scrape a blot by 2', 'clear a blot', 'deface this by 1', 'draw 1', 'gain 1 Ink', 'Sketch ', 'Drying: 1.', 'Bookmark'];
function effectField(rec, h = 'Text', label = 'Text (what the card does)') {
  const box = field(rec, h, label, { long: true, rows: 5, hint: 'The words Ink, Revelation, illuminate and scrape or deface are drawn as their signs. A small "revelation" is read as "page". Leave it at "No effect." for a card without one.' });
  const bar = el('div', 'sym-bar');
  PHRASES.forEach(s => { const b = el('button', null, esc(s.trim())); b.onclick = () => { const ta = box.querySelector('textarea'), at = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, at) + s + ta.value.slice(ta.selectionEnd ?? at); ta.focus(); ta.selectionStart = ta.selectionEnd = at + s.length; setVal(rec.ref, h, ta.value); }; bar.appendChild(b); });
  box.appendChild(bar); return box;
}
let _brush = '';
/** The obstructions a page opens with: choose one, then click the spaces. */
function obstructionsField(rec) {
  const box = el('div', 'f'); box.appendChild(el('label', null, 'Blots it opens with. The game scatters them anew each time; only which ones, and how many, matters here (choose one, then click a space; click it again to take it away)'));
  const names = records('Blots').map(r => val(r, 'Name')), cur = readObs(val(rec, 'Blots')), sp = readSpaces(val(rec, 'Special spaces')).out; if (!names.includes(_brush)) _brush = names[0] || '';
  const bar = el('div', 'brush'); names.forEach(n => { const b = el('button', n === _brush ? 'on' : '', esc(n)); b.onclick = () => { _brush = n; renderForm(); }; bar.appendChild(b); }); box.appendChild(bar);
  const grid = el('div', 'cells');
  CELLS.forEach(c => {
    const s = sp[c] || {}, b = el('button', cur[c] ? 'ob' : '', `<small>${c}${s.mult ? ' ×' + esc(s.mult) : ''}${s.strike ? ' strike' : ''}${s.flat ? ' ' + esc(s.flat) : ''}${s.sealed ? ' sealed' : ''}${s.discovery ? ' discovery' : ''}${s.marked ? ' marked' : ''}</small>${esc(cur[c] || '')}`);
    b.onclick = () => { const l = val(rec, 'Blots').split(';').map(x => x.trim()).filter(x => x && !x.startsWith(c + ' ')); if (cur[c] !== _brush) l.push(c + ' ' + _brush); setVal(rec.ref, 'Blots', l.join('; ')); renderForm(); };
    grid.appendChild(b);
  });
  box.appendChild(grid); box.appendChild(el('div', 'hint', 'As text: ' + esc(val(rec, 'Blots') || '(none)'))); return box;
}
function cardById(id) { for (const t of ['Cards', 'Other cards']) { const x = index(t); if (!x.id) { x.id = new Map(); for (const r of x.m.values()) if (!x.id.has(r.base.ID)) x.id.set(r.base.ID, r.ref); } if (x.id.has(id)) return record(x.id.get(id)); } return null; }
function goTo(id) { const c = cardById(id); if (c) openTab(c.tab, c.ref); }
/** A character's starting deck: click a card to take it out, search to add one. */
function deckField(rec) {
  const box = el('div', 'f'), cur = list(val(rec, 'Deck')); box.appendChild(el('label', null, `Starting deck: ${cur.length} cards (click one to take it out)`));
  const line = (id, then) => { const c = cardById(id), d = el('div', 'dc', (c ? thumbHtml(c) : '') + `<span>${esc(c ? val(c, 'Name') : id + ' (no such card)')}</span><i>${c ? (isVision(c) ? 'Vision' : esc(val(c, 'Revelation'))) + ' · ' + esc(val(c, 'Ink')) + ' Ink' : ''}</i>`); d.onclick = then; return d; };
  const deck = el('div', 'deck'); cur.forEach((id, i) => deck.appendChild(line(id, () => { cur.splice(i, 1); setVal(rec.ref, 'Deck', cur.join(', ')); renderForm(); }))); box.appendChild(deck);
  const find = el('input'); find.placeholder = 'Add a card: type part of its name…'; const found = el('div', 'deck found');
  find.oninput = () => { found.innerHTML = ''; const q = find.value.trim().toLowerCase(); if (q.length < 2) return; records('Cards').filter(r => val(r, 'Name').toLowerCase().includes(q)).slice(0, 25).forEach(r => found.appendChild(line(val(r, 'ID'), () => { cur.push(val(r, 'ID')); setVal(rec.ref, 'Deck', cur.join(', ')); renderForm(); }))); };
  box.appendChild(find); box.appendChild(found); return box;
}
function readOnly(parent, label, text) { if (!text) return; const b = el('div', 'f'); b.appendChild(el('label', null, esc(label))); b.appendChild(el('div', 'ro', esc(text))); parent.appendChild(b); }

/** What the game has for this row, and whether it has changed since. */
function mappingBox(rec) {
  if (TABS[rec.tab].kind === 'flag') return null; const cfg = TABS[rec.tab], id = val(rec, cfg.id), was = snapRow(rec.tab, id) || (cfg.kind === 'card' ? snapRow(rec.tab === 'Cards' ? 'Other cards' : 'Cards', id) : null), line = E.effects[id], b = el('div', 'mapping');
  const skip = new Set(['Status', CLAR, 'Notes']), diff = was ? Object.keys(was).filter(h => !skip.has(h) && h in rec.cur && String(was[h]) !== val(rec, h)) : [], since = diff.length ? ` — <span class="danger">changed since: ${esc(diff.join(', '))}</span>` : '';
  if (!was) { b.classList.add('none'); b.innerHTML = '<b>Not in the game yet.</b> Mark it <i>Update</i> and ask Claude to implement the sheet; its effect gets built then.'; }
  else if (cfg.kind === 'card' && SET.broken.has(id)) { b.classList.add('none'); b.innerHTML = `<b>Left out of the game for now.</b>${since}${E.why[id] ? '<br>What it needs: ' + esc(E.why[id]) : ''}`; }
  else if (cfg.kind === 'special' && !SET.specialPages.has(id)) { b.classList.add('none'); b.innerHTML = '<b>Not offered in the game yet.</b> Its rule isn\'t built.'; }
  else b.innerHTML = `<b>In the game</b>${cfg.kind === 'card' ? ` as <span style="font-family:monospace">${esc(id)}</span>` : ''}${since}` + (line ? `<code>${esc(line)}</code>` : '');
  return b;
}

function renderForm() {
  const form = $('#form'); form.innerHTML = '';
  const rec = S.ref ? record(S.ref) : null;
  if (!rec) { welcome(form); return; }
  const cfg = TABS[rec.tab];
  form.appendChild(el('h2', null, esc(itemTitle(rec))));
  const meta = el('div', 'meta', `${esc(cfg.label)} · ${rec.row ? 'sheet row ' + rec.row : '<b>new row</b>'}${rec.dirty ? ' · <span style="color:var(--s-update)">unsaved changes</span>' : ''}`);
  if (rec.dirty && rec.row) {
    const rv = el('button', 'btn small', 'Undo my changes');
    rv.onclick = () => { delete S.drafts[rec.ref]; saveStore(); renderAll(); };
    meta.appendChild(rv);
  }
  form.appendChild(meta);
  const top = fieldset(form, 'Row');
  top.appendChild(statusField(rec));
  const mb = mappingBox(rec); if (mb) top.appendChild(mb);
  const cb = cfg.kind === 'flag' ? null : clarifyBox(rec); if (cb) top.appendChild(cb); const pb = cfg.kind === 'flag' ? null : privateBox(rec); if (pb) top.appendChild(pb);
  // your own words on how it should work, for Claude to build from: never shown on the card or in the game
  if (H(rec.tab, CLAR) >= 0) { const c = field(rec, CLAR, 'Your clarification', { long: true, rows: 3, hint: 'How this should work where its wording could be read more than one way. Never shown in the game. Saving marks the row Update, so it gets built.' }); c.classList.add('clar'); top.appendChild(c); }
  const h = rec.tab, rows = (f, n, ...l) => { const r = el('div', 'row' + n); l.forEach(x => r.appendChild(x)); f.appendChild(r); };
  const locked = 'The game\'s rules go by this name. To rename it, ask Claude.';
  if (cfg.kind === 'flag') {
    const rule = isRule(rec), f = fieldset(form, rule ? 'Rule' : 'New wording'); readOnly(f, 'What is in the way', val(rec, 'What is in the way'));
    f.appendChild(field(rec, 'New text', rule ? 'What it should become (a suggestion: change it as you like)' : 'What the card does in the new game (a first draft: change it as you like)', { long: true, rows: 7, hint: rule ? 'Mark it <b>Update</b> once it is how you want it, and Claude rewrites every card it touches that way.' : 'Mark it <b>Update</b> once it is how you want it, or <b>Delete</b> to leave the card out. The rules at the top of the list settle many cards at once, so start there.' }));
    if (!rule) {
      const line = el('div', 'actions'); line.style.justifyContent = 'flex-start'; if (val(rec, 'Old text') && val(rec, 'New text') !== val(rec, 'Old text')) { const b = el('button', 'btn small', 'Start from the old text'); b.onclick = () => { setVal(rec.ref, 'New text', val(rec, 'Old text')); renderForm(); }; line.appendChild(b); }
      const c = cardById(val(rec, 'ID')); if (c) { const b = el('button', 'btn small', 'Open the old card'); b.onclick = () => goTo(val(rec, 'ID')); line.appendChild(b); } list(val(rec, 'Reason')).forEach(x => { const r = records('Flagged').find(q => isRule(q) && val(q, 'Name') === x); if (r) { const b = el('button', 'btn small', 'Rule: ' + esc(x)); b.onclick = () => openTab('Flagged', r.ref); line.appendChild(b); } }); f.appendChild(line);
      rows(f, 2, field(rec, 'New value', 'Value in the new game', { number: true, hint: '0 and an ability: a Vision' }), field(rec, 'First draft', 'First draft', { options: ['Complete', 'Needs your words'] }));
    }
  } else if (cfg.kind === 'card') {
    const f = fieldset(form, 'Card');
    rows(f, 2, field(rec, 'Name'), field(rec, 'ID', 'ID', { lock: true }));
    rows(f, 3, field(rec, 'Revelation', 'Revelation', { number: true, hint: '0 and an ability: a Vision' }), field(rec, 'Ink', 'Ink', { number: true }), field(rec, 'Calligraphy', 'Calligraphy', { number: true, hint: 'Cards played diagonally next to it gain this much' }));
    f.appendChild(effectField(rec));
    rows(f, 2, field(rec, 'Class', 'Character (whose pool it is in)', { options: [...new Set([...used('Cards', 'Class'), ...used('Other cards', 'Class')])].sort() }), field(rec, 'Kind', 'Kind', { options: used(h, 'Kind') }));
    f.appendChild(tagsField(rec));
    const a = fieldset(form, 'Picture'), pic = val(rec, 'Picture'), ab = el('div', 'f');
    ab.appendChild(el('label', null, pic === 'own' ? 'Picture: made for this card' : +pic ? `Picture #${esc(pic)}` : 'No picture yet'));
    const pb = el('button', 'btn', 'Choose a picture…'); pb.onclick = () => openArtPick(rec); ab.appendChild(pb); a.appendChild(ab);
    const o = fieldset(form, 'Numbers some cards use');
    rows(o, 3, field(rec, 'Edge', 'Edge', { number: true }), field(rec, 'Lasts', 'Lasts', { number: true, hint: 'Placements it stays (0: no limit)' }), field(rec, 'Provision', 'Provision', { number: true, hint: 'Not a cost' }));
    rows(o, 2, field(rec, 'Rarity', 'Rarity', { options: ['', 'bronze', 'gold'] }), field(rec, 'Role', 'Role', { options: used(h, 'Role').length ? [...new Set([...records(h).map(r => val(r, 'Role'))])] : ['Inscription'] }));
  } else if (cfg.kind === 'obs') {
    const f = fieldset(form, 'Blot');
    rows(f, 2, field(rec, 'Name', 'Name', { lock: true, hint: locked }), field(rec, 'Strength', 'How far below 0', { number: true })); f.appendChild(tagsText(rec));
  } else if (cfg.kind === 'page') {
    const f = fieldset(form, 'Page');
    f.appendChild(field(rec, 'Name', 'Name', { lock: true, hint: locked })); f.appendChild(field(rec, 'Rule', 'Rule (as the player reads it)', { long: true, rows: 2 }));
    rows(f, 3, field(rec, 'Target', 'Revelation to reach', { number: true }), field(rec, 'Ink', 'Ink', { number: true }), field(rec, 'Thresholds', 'Thresholds', { hint: 'Each draws a card' }));
    f.appendChild(field(rec, 'Pages of the run', 'Where in the run', { hint: 'Which page it can be, like "3, 4". One is picked at random for each. Blank: never.' }));
    const g = fieldset(form, 'Spaces'); g.appendChild(field(rec, 'Special spaces', 'Special spaces', { hint: 'Like "B2 ×2; C3 strike; A4 discovery; A1 +1 Ink; D4 sealed". ×2 multiplies what a card costs there; a strike rolls a D3 each time a card is played there and defaces it by that much (the game adds about two more strikes at random); +1 Ink gives 1 Ink each time a card is played there. Columns A to E, rows 1 to 5. "Corners" and "Center" (the middle nine) work too, and "marked" for a page whose rule speaks of marked spaces.' })); g.appendChild(obstructionsField(rec));
    fieldset(form, 'Design').appendChild(field(rec, 'Rule in full', 'The rule in full (not shown)', { long: true, rows: 2 }));
  } else if (cfg.kind === 'disc') {
    const f = fieldset(form, 'Discovery');
    f.appendChild(field(rec, 'Name', 'Name', { lock: true, hint: locked })); rows(f, 3, field(rec, 'Multiplier', 'Cost multiplier', { hint: '1: no change. Or "strike"' }), field(rec, 'Added', 'Added to the cost', { hint: 'Can be below 0' }), field(rec, 'Ink', 'Ink it gives', { number: true, hint: 'To whoever plays there' })); f.appendChild(field(rec, 'Text', 'What it does', { long: true, rows: 3 }));
  } else if (cfg.kind === 'special' || cfg.kind === 'doctrine') {
    const f = fieldset(form, cfg.kind === 'special' ? 'Special page' : 'Doctrine'); f.appendChild(field(rec, 'Name', 'Name', { lock: true, hint: locked })); f.appendChild(field(rec, 'Text', 'What it does', { long: true, rows: 3 }));
  } else if (cfg.kind === 'word') {
    const f = fieldset(form, 'Word'); f.appendChild(field(rec, 'Word')); f.appendChild(field(rec, 'Meaning', 'What it means, to the player', { long: true, rows: 3 }));
  } else if (cfg.kind === 'character') {
    const f = fieldset(form, 'Character'); rows(f, 2, field(rec, 'Name'), field(rec, 'ID', 'ID', { lock: true })); f.appendChild(field(rec, 'Text', 'Text', { long: true, rows: 2 })); f.appendChild(field(rec, 'Classes', 'Pool', { hint: 'Two of three cards offered come from this pool, and one of three from the neutral one. Blank: every pool.' })); f.appendChild(deckField(rec));
    const u = fieldset(form, 'Unlock'); rows(u, 2, field(rec, 'Unlock key', 'What is counted', { hint: 'Blank: open from the start. Like seal, win, line, cleared.' }), field(rec, 'Unlock need', 'How many', { number: true })); u.appendChild(field(rec, 'Unlock text', 'How to unlock (shown to the player)', { long: true, rows: 2 }));
  } else {
    const f = fieldset(form, 'Setting'); f.appendChild(field(rec, 'Setting', 'Setting', { lock: true })); f.appendChild(field(rec, 'Value')); f.appendChild(field(rec, 'What it does', 'What it does', { long: true, rows: 2 }));
  }
  if (H(h, 'Notes') >= 0) fieldset(form, 'Notes').appendChild(field(rec, 'Notes', 'For yourself; never in the game', { long: true, rows: 2 }));
  // anything else in the sheet
  const shown = new Set([...form.querySelectorAll('[data-h]')].map(x => x.dataset.h).concat(['Status', 'Picture', 'Blots', 'Deck'], cfg.kind === 'flag' ? tabData(h).headers.filter(x => x !== 'Notes' && x !== CLAR) : []));
  const rest = tabData(h).headers.filter(x => x && !shown.has(x));
  if (rest.length) { const f = fieldset(form, 'Other columns'); rest.forEach(x => f.appendChild(field(rec, x))); }
}
function tagsText(rec) { return field(rec, 'Tags', 'Tags', { hint: 'With commas. Not used at the moment.' }); }
function welcome(form) {
  const w = el('div', 'welcome');
  const linked = !S.local && S.url;
  w.innerHTML = `<h2>Book of Enoch</h2>
    <p>Pick a row on the left to edit it. The preview on the right shows it as the game draws it.</p>
    <p>${linked ? 'Edits save to the sheet by themselves a moment after you stop typing, and mark the row <b>Update</b>.' : '<b>Not linked to the sheet.</b> You\'re browsing the built-in copy; edits stay in this browser until you link the sheet (⚙).'}</p>
    <p>When rows are marked Update, ask Claude to <i>implement the sheet</i>: it brings the sheet into the game, builds any new effects from your words and clarifications, runs the tests and marks the rows Good.</p>
    <p style="color:var(--faint)">Keys: Ctrl+S save · Ctrl+F search · Alt+↑/↓ next row</p>`;
  form.appendChild(w);
}

// ----- pictures ----------------------------------------------------------------------------------------------
// A card's Picture is a number from the packed sheets (26 to 2850), or "own" for one made for it alone.
function openArtPick(rec) {
  const grid = $('#artGrid'); grid.innerHTML = ''; const cur = val(rec, 'Picture'), taken = new Map();
  ['Cards', 'Other cards'].forEach(t => records(t).forEach(r => { if (r.ref !== rec.ref && +val(r, 'Picture')) taken.set(+val(r, 'Picture'), val(r, 'Name')); }));
  const pick = v => { setVal(rec.ref, 'Picture', v); $('#artPick').close(); renderForm(); }, frag = document.createDocumentFragment(), was = snapRow(rec.tab, val(rec, 'ID'));
  if (was && was.Picture === 'own') { const b = el('button', cur === 'own' ? 'on' : '', `<span>its own</span><div class="pic" style="${ownPic(val(rec, 'ID'))}"></div>`); b.onclick = () => pick('own'); frag.appendChild(b); }
  const order = [...Array(2825).keys()].map(i => i + 26); order.sort((a, b) => taken.has(a) - taken.has(b) || a - b);
  order.forEach(i => { const b = el('button', (String(i) === cur ? 'on' : '') + (taken.has(i) ? ' used' : ''), `<span>${i}</span><div class="pic" style="${smallPic(i)}"></div>`); b.title = taken.has(i) ? `#${i}: ${taken.get(i)}` : '#' + i; b.onclick = () => pick(String(i)); frag.appendChild(b); });
  grid.appendChild(frag); $('#artPick').showModal(); grid.querySelector('.on')?.scrollIntoView({ block: 'center' });
}

// ----- preview -----------------------------------------------------------------------------------------------
function renderPreview() {
  const stage = $('#stage'); stage.innerHTML = '';
  const rec = S.ref ? record(S.ref) : null;
  if (!rec) { stage.appendChild(el('div', 'cap', 'The selected row appears here as it looks in the game.')); return; }
  const kind = TABS[rec.tab].kind, cap = t => stage.appendChild(el('div', 'cap', t)), pair = (...l) => { const p = el('div', 'pair'); l.forEach(x => p.appendChild(x)); stage.appendChild(p); };
  if (kind === 'flag') {
    // the old card, the new wording and the card it was drawn from, side by side
    const c = isRule(rec) ? null : cardById(val(rec, 'ID')), box = el('div', 'compare'), col = (head, x) => { const d = el('div', 'cmp', `<h4>${head}</h4>`); d.appendChild(x); box.appendChild(d); };
    if (isRule(rec)) { const n = val(rec, 'Name'), hit = records('Flagged').filter(r => !isRule(r) && list(val(r, 'Reason')).includes(n)); stage.appendChild(tileEl({ name: n, kind: 'Rule for ' + hit.length + ' cards', text: val(rec, 'New text') })); cap('Some of the cards it touches. Click one to open it.'); const l = el('div', 'deck'); l.style.width = '100%'; hit.sort((a, b) => list(val(a, 'Reason')).length - list(val(b, 'Reason')).length).slice(0, 12).forEach(r => { const x = el('div', 'dc', thumbHtml(r) + `<span>${esc(val(r, 'Name'))}<br><i>${esc(val(r, 'Old text').replace(/\n/g, ' '))}</i></span>`); x.onclick = () => openTab('Flagged', r.ref); l.appendChild(x); }); stage.appendChild(l); return; }
    if (c) stage.appendChild(scaled(cardEl(cardOf(c)), 200, 300, _zoom * .6));
    const v = val(rec, 'New value'), tip = (value, ink, text, under) => tipEl({ name: val(rec, 'Name'), under, value: +value ? value : null, ink, text });
    col('In the new game', tip(v, null, val(rec, 'New text'), +v ? 'Inscription' : 'Vision')); 
    const p = privateBox(rec); if (p) { p.open = true; col('Inspiration', p); }
    col('In the old game', tip(val(rec, 'Revelation'), val(rec, 'Ink'), val(rec, 'Old text'), val(rec, 'Class'))); stage.appendChild(box); return;
  }
  if (kind === 'card') {
    const c = cardOf(rec), text = says(val(rec, 'Text'), c.vision);
    pair(scaled(cardEl(c), 200, 300, _zoom * 1.25), tipEl({ name: c.name, under: [whatIs(c), c.vision ? '' : 'Base ' + c.value, ...list(val(rec, 'Tags')).filter(t => /^(Rune|Hieroglyph|Ogham|Sigil)$/.test(t))].filter(Boolean).join(' · '), value: c.vision ? null : c.value, ink: c.ink, armor: val(rec, 'Calligraphy'), text, words: wordsIn((c.vision ? 'Vision\n' : '') + text) }));
    cap('In the hand, and the pop-up when the mouse is over it.');
    if (!c.vision || SET.seated.has(c.id)) { stage.appendChild(scaled(cardEl(Object.assign({}, c, { square: true })), 180, 180, _zoom * .9)); cap('On the page.'); } else cap(SET.stays.has(c.id) ? 'It takes no space: it is given to a card.' : 'It takes no space: it does its work and is discarded.');
  } else if (kind === 'obs') {
    const n = val(rec, 'Strength') || 0; pair(scaled(obsEl({ name: val(rec, 'Name'), strength: n }), 180, 180, _zoom * 1.3), tipEl({ name: val(rec, 'Name'), under: 'Blot', value: '−' + n, text: 'Mar it to bring it closer to 0. At 0 it is discarded, and its space is free.', words: [['Counts as', `costing ${Math.ceil(n / 2)} Ink.`]] }));
  } else if (kind === 'page') {
    const sp = readSpaces(val(rec, 'Special spaces')), str = n => { const o = records('Blots').find(r => val(r, 'Name') === n); return o ? val(o, 'Strength') : 0; }, ob = readObs(val(rec, 'Blots')), b = bookEl({ low: -Object.values(ob).reduce((n, o) => n + (+str(o) || 0), 0), name: val(rec, 'Name'), rule: val(rec, 'Rule'), target: val(rec, 'Target'), ink: val(rec, 'Ink'), thresholds: list(val(rec, 'Thresholds')).map(x => Number(String(x).replace('−', '-'))).filter(x => !isNaN(x)), stages: list(val(rec, 'Pages of the run')) });
    b.style.zoom = _zoom; stage.appendChild(b); const g = gridEl(sp.out, readObs(val(rec, 'Blots')), str, val(rec, 'Ink')); g.style.zoom = _zoom; stage.appendChild(g);
    cap(sp.bad.length ? `<span class="danger">The game can't read: ${esc(sp.bad.join('; '))}</span>` : 'Its twenty-five spaces as the page opens.');
  } else if (kind === 'character') {
    const deck = list(val(rec, 'Deck')).map(cardById).filter(Boolean); const who = el('img', 'who'); who.src = `art/characters/${encodeURIComponent(val(rec, 'ID'))}.webp`; who.alt = ''; who.onerror = () => who.remove(); stage.appendChild(who); stage.appendChild(tileEl({ name: val(rec, 'Name'), kind: deck.length + ' cards', text: val(rec, 'Text') }));
    const hand = el('div', 'hand'); deck.forEach(c => { const x = scaled(cardEl(cardOf(c)), 200, 300, _zoom * .55); x.title = val(c, 'Name'); x.onclick = () => goTo(val(c, 'ID')); hand.appendChild(x); }); stage.appendChild(hand); cap('The starting deck. Click a card to open it.');
  } else if (kind === 'word') {
    const w = val(rec, 'Word'); stage.appendChild(tipEl({ name: 'In a pop-up', under: '', text: `A card whose text has "${w}" explains it like this:`, words: [[w, val(rec, 'Meaning')]] }));
    if (w) { const re = new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b'), hit = [...records('Cards'), ...records('Other cards')].filter(r => re.test(val(r, 'Text'))); cap(`${hit.length} card${hit.length === 1 ? '' : 's'} use it.`); const hand = el('div', 'hand'); hit.slice(0, 12).forEach(c => { const x = scaled(cardEl(cardOf(c)), 200, 300, _zoom * .45); x.title = val(c, 'Name'); x.onclick = () => goTo(val(c, 'ID')); hand.appendChild(x); }); stage.appendChild(hand); }
  } else if (kind === 'disc') stage.appendChild(tileEl({ big: (val(rec, 'Multiplier') === 'strike' ? 'Strike' : '×' + (val(rec, 'Multiplier') || 1)) + (+val(rec, 'Added') ? (+val(rec, 'Added') > 0 ? ' +' : ' −') + Math.abs(+val(rec, 'Added')) : ''), name: val(rec, 'Name'), kind: 'Discovery · Ink cost of a card placed there' + (+val(rec, 'Ink') ? ` · gives ${val(rec, 'Ink')} Ink` : ''), text: val(rec, 'Text') }));
  else if (kind === 'setting') stage.appendChild(tileEl({ big: val(rec, 'Value'), name: val(rec, 'Setting').replace(/([a-z])([A-Z])/g, '$1 $2'), kind: 'Setting', text: val(rec, 'What it does') }));
  else stage.appendChild(tileEl({ name: val(rec, 'Name'), kind: kind === 'special' ? 'Special page · offered after a page' : 'Doctrine · lasts for the whole run', text: val(rec, 'Text') }));
}
/** What it is, as the game's pop-up says under the name. */
function whatIs(c) { return !c.vision ? 'Inscription' : SET.seated.has(c.id) ? 'Lasting Vision' : SET.stays.has(c.id) ? 'Alteration Vision' : 'Instant Vision'; }
/** The owner's private notes on a card. They live in this browser only: the file is not part of the site. */
let PRIVATE = null;
function readPrivate(t) { try { const o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); return Object.values(o).some(x => x && x.facts) ? o : null; } catch (e) { return null; } }
async function loadPrivate() { try { const r = await (await caches.open(BOX)).match('private-notes'); PRIVATE = r ? await r.json() : null; } catch (e) { /* private window */ } }
async function pickPrivate(f) {
  const msg = $('#setMsg'), o = f && readPrivate(await f.text()); if (!o) { msg.textContent = 'That is not the private notes file (Editor/inspiration.js).'; msg.className = 'msg bad'; return; }
  PRIVATE = o; try { const c = await caches.open(BOX); await c.put('private-notes', new Response(JSON.stringify(o))); } catch (e) { /* this visit only */ }
  msg.textContent = `Private notes for ${Object.keys(o).length} cards. Only this browser has them.`; msg.className = 'msg ok'; renderForm(); renderPreview();
}
function privateBox(rec) {
  const o = PRIVATE && /^(card|flag)$/.test(TABS[rec.tab].kind) && PRIVATE[val(rec, 'ID')]; if (!o) return null;
  const d = document.createElement('details'); d.className = 'clarify'; d.open = privateBox.open !== false; if (TABS[rec.tab].kind === 'card') d.ontoggle = () => { privateBox.open = d.open; }; const br = s => esc(s).replace(/\n/g, '<br>');
  d.innerHTML = `<summary>Inspiration (only you see this)</summary><ul><li><b>${esc(o.name)}</b> · ${esc(o.game)}</li><li>${o.facts.map(f => `${esc(f[0])}: <b>${esc(f[1])}</b>`).join(' · ')}</li>${o.text ? `<li>${br(o.text)}</li>` : ''}${o.note ? `<li>${br(o.note)}</li>` : ''}${o.flavor ? `<li><i>${br(o.flavor)}</i></li>` : ''}${/^https:\/\//.test(o.link || '') ? `<li><a href="${esc(o.link)}" target="_blank" rel="noreferrer">Its page</a></li>` : ''}</ul>`;
  // a card that came with its CardSmith entry is drawn whole, by CardSmith's own code
  if (o.card) import('./cardsmith/draw.js').then(m => m.drawCard(o.card, o.color)).then(c => { const clan = (o.facts.find(f => f[0] === 'Clan') || [])[1]; c.className = 'smith'; d.querySelector('ul').innerHTML = `<li><b>${esc(o.name)}</b> · ${esc(o.game)}${clan ? ' · ' + esc(clan) : ''}</li>`; d.appendChild(c); }).catch(() => { /* the words stay */ });
  return d;
}
function cardOf(r) { return { id: val(r, 'ID'), name: val(r, 'Name'), value: val(r, 'Revelation') || 0, ink: val(r, 'Ink') || 0, pic: val(r, 'Picture'), vision: isVision(r), armor: val(r, 'Calligraphy'), prowess: val(r, 'Edge'), lasts: val(r, 'Lasts'), text: val(r, 'Text') }; }

// ----- setup dialog -------------------------------------------------------------------------------------------
function openSetup() {
  $('#setUrl').value = S.url; $('#setKey').value = S.key; $('#setMsg').textContent = ''; $('#setMsg').className = 'msg';
  if (!$('#setup').open) $('#setup').showModal();
}
async function testSetup() {
  const url = $('#setUrl').value.trim(), key = $('#setKey').value.trim(), msg = $('#setMsg');
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url) || !/\/exec\/?$/.test(url)) { msg.textContent = 'Use the web app link from Deploy → Manage deployments (https://script.google.com/macros/s/…/exec).'; msg.className = 'msg bad'; return; }
  if (!key) { msg.textContent = 'Paste the key too.'; msg.className = 'msg bad'; return; }
  const old = [S.url, S.key, S.local];
  S.url = url; S.key = key; S.local = false;
  msg.textContent = 'Trying…'; msg.className = 'msg';
  try {
    const j = await api('GET');
    S.data = { tabs: j.tabs, sheet: j.sheet }; S.rev = j.rev; S.loadedAt = Date.now(); keepData();
    rebindDrafts(); saveStore();
    msg.textContent = `Linked to “${j.sheet}”.`; msg.className = 'msg ok';
    setConn('ok', 'Linked: ' + j.sheet); renderAll();
    if (dirtyRefs().length) scheduleAutoSave();
    setTimeout(() => $('#setup').close(), 700);
  } catch (e) {
    [S.url, S.key, S.local] = old;
    msg.textContent = /failed to fetch/i.test(e.message) ? 'Couldn\'t reach the sheet. Check it\'s the /exec link and the web app is deployed for "Anyone".' : e.message;
    msg.className = 'msg bad';
  }
}

// ----- start -------------------------------------------------------------------------------------------------
async function start() {
  // (an old copy of index.html may not have loaded it)
  if (!window.SHEET_LINK) await new Promise(done => { const t = document.createElement('script'); t.src = 'sheet_link.js?v=' + Date.now(); t.onload = t.onerror = done; document.head.append(t); });
  loadStore(); if (window.SHEET_LINK && window.SHEET_LINK.sheet) { $('#openSheet').href = window.SHEET_LINK.sheet; $('#openSheet').hidden = false; }
  let find = null; $('#search').oninput = e => { S.filter = e.target.value; clearTimeout(find); find = setTimeout(renderList, 120); };
  $('#newItem').onclick = newItem;
  $('#saveAll').onclick = () => save(dirtyRefs());
  $('#reload').onclick = () => reload();
  $('#settings').onclick = openSetup;
  $('#setTest').onclick = testSetup;
  $('#setClose').onclick = () => $('#setup').close();
  $('#setPrivate').onchange = e => pickPrivate(e.target.files[0]); await loadPrivate();
  $('#setLocal').onclick = () => { S.local = true; saveStore(); $('#setup').close(); reload(true); };
  $('#artClose').onclick = () => $('#artPick').close();
  $('#zoomIn').onclick = () => { _zoom = Math.min(1.3, _zoom + 0.1); renderPreview(); };
  $('#zoomOut').onclick = () => { _zoom = Math.max(0.35, _zoom - 0.1); renderPreview(); };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(dirtyRefs()); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && !$('#setup').open) { e.preventDefault(); $('#search').focus(); $('#search').select(); }
    else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const items = [...document.querySelectorAll('#list .item')];
      const i = items.findIndex(x => x.classList.contains('on'));
      const next = items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) { select(next.dataset.ref); next.scrollIntoView({ block: 'nearest' }); }
    }
  });
  S.data = (!S.local && await oldData()) || snapshotData();
  renderAll();
  if (S.local) reload(true);
  else if (S.url && S.key) reload(true);
  else { setConn('', 'Not linked'); openSetup(); }
  // stay in step with the sheet: a small question every 20 seconds, and everything again only when something in it has changed
  const look = async () => {
    if (S.local || !S.url || S.saving || dirtyRefs().length || document.hidden || typing()) return;
    try { const j = await api('GET', '&rev=1'); if (String(j.rev) !== String(S.rev) || Date.now() - S.loadedAt > 900000) reload(true); } catch (e) { setConn('bad', 'Can\'t reach the sheet'); }
  };
  setInterval(look, 20000); document.addEventListener('visibilitychange', look);
  window.addEventListener('beforeunload', () => { if (!S.local && dirtyRefs().length) { _leaving = true; save(dirtyRefs(), true); } });
}
document.addEventListener('DOMContentLoaded', start);
