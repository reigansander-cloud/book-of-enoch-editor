// Book of Enoch: "Mechanical clarifications", a panel on every row saying in plain words how the game plays it. It is built from the
// game's own data (editor_data.js): how an unclear text was read, what kind of card it is, and what each of its keywords means.
'use strict';

const E = window.ENOCH || { effects: {}, why: {}, reads: {}, broken: [], visions: [], stays: [], placed: [], seated: [], offpage: [], specialPages: [], made: [], snapshot: {} };
const SET = {}; ['broken', 'visions', 'stays', 'placed', 'seated', 'offpage', 'made', 'specialPages'].forEach(k => { SET[k] = new Set(E[k]); });

/** The keywords in a text, as the game's pop-up finds them (Glossary.In). */
const EVERYDAY = ['Inscribed', 'Invoke', 'Illuminate', 'Scrape', 'Clear', 'Compose', 'Enduring'];
function wordsIn(text, all) {
  let l = records('Words').map(r => [val(r, 'Word'), val(r, 'Meaning')]).filter(([w]) => w && (all || !EVERYDAY.includes(w)) && new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', w === 'Paired row' || w === 'Ink fee' ? 'i' : '').test(text));
  if (l.some(x => x[0] === 'Sparks')) l = l.filter(x => x[0] !== 'Spark');
  return l;
}
/** A Vision has no Revelation of its own, and something to do. For a card the game doesn't know yet, its numbers decide. */
function isVision(rec) {
  const id = val(rec, 'ID'), was = snapRow('Cards', id) || snapRow('Other cards', id), v = +val(rec, 'Revelation') || 0;
  if (v) return false; if (was && (+was.Revelation || 0) === 0) return SET.visions.has(id);
  return /\w/.test(val(rec, 'Text')) && !/^No (effect|ability)\.$/.test(val(rec, 'Text'));
}
const KIND_RULES = {
  obs: ['It lies on a space and counts below 0. Bringing it to 0, or clearing it, opens the space.', 'It does nothing by itself, and never moves unless a card moves it. A card can move it one space, into an open space.'],
  page: ['Each threshold you reach, and each row or column you fill, draws a card.', 'The page is sealed once it has all the Revelation it needs. Hidden discovery spaces come on top of the ones named here (see Settings).'],
  disc: ['It happens once, when an inscription is placed on its space.', 'Multiplier changes what a card there costs in Ink: ×2 is double. Added is Ink on top of that. Ink it gives comes back to whoever plays there.'],
  special: ['After a page you are offered some of these and take one, or none.'],
  doctrine: ['Once taken, it lasts for the whole run.'],
  word: ['Shown in the pop-up of every card whose text has this word, written with the same capital.'],
};
function clarifyBox(rec) {
  const kind = TABS[rec.tab].kind, items = [], li = (t, cls) => items.push(`<li${cls ? ` class="${cls}"` : ''}>${t}</li>`);
  if (kind === 'card') {
    const id = val(rec, 'ID'), text = val(rec, 'Text');
    if (E.reads[id]) li(`<b>How the game reads it:</b> ${esc(E.reads[id])}`, 'note');
    if (isVision(rec)) {
      li('<b>Vision</b> — it has no Revelation, so nothing can deface it.' + (SET.seated.has(id) ? ' It is a <b>Lasting Vision</b>: it is played onto a space, fills it, and stays until the page ends. It counts toward a full row or column.' : SET.stays.has(id) ? ' It is an <b>Alteration Vision</b>: it is given to a card and stays with it.' : ' It does its work at once and goes to the discard pile. It takes no space.'));
      if (SET.placed.has(id) && !SET.seated.has(id)) li('Its words speak of a place ("this row"), so you choose which space it is read from.');
    } else if (val(rec, 'Role') === 'Inscription') li('<b>Inscription</b> — it is placed on a space and adds its Revelation. At 0 it is discarded.');
    if (SET.offpage.has(id)) li('It can answer from your hand or a pile, without being on the page.');
    if (/\bInvoke\b/.test(text)) li('<b>Invoke</b> — used by choice, once, from the placement after it lands (unless its text says otherwise). The card glows while it is ready, and turns on its side once used.');
    if (/No target:/.test(text)) li('Its fallback happens at most once a page.');
    wordsIn(text, true).filter(([w]) => w !== 'Invoke').forEach(([w, m]) => li(`<b>${esc(w)}</b> — ${esc(m)}`));
    if (+val(rec, 'Edge') > 0 && id.startsWith('C-')) li(`<b>Edge ${esc(val(rec, 'Edge'))}</b> — it may Invoke to scrape a blot in its row or column by that much.`);
    if (+val(rec, 'Calligraphy') > 0) li(`<b>Calligraphy ${esc(val(rec, 'Calligraphy'))}</b> — while all four spaces diagonally next to it are filled (the edge of the page counts as filled), it counts toward the card’s Revelation.`);
    if (+val(rec, 'Lasts') > 0) li(`<b>Lasts ${esc(val(rec, 'Lasts'))}</b> — it leaves the page after that many placements.`);
    if (SET.made.has(id)) li('The rules themselves make this card, so it can\'t be taken out.');
  }
  (KIND_RULES[kind] || []).forEach(t => li(esc(t)));
  if (kind === 'special' && !SET.specialPages.has(val(rec, 'Name'))) li('<b>Not offered yet:</b> its rule isn\'t built.', 'note');
  if (!items.length) return null;
  const d = document.createElement('details'); d.className = 'clarify'; d.open = clarifyBox.open !== false; d.ontoggle = () => { clarifyBox.open = d.open; };
  d.innerHTML = `<summary>Mechanical clarifications</summary><ul>${items.join('')}</ul>`; return d;
}
