// Book of Enoch: how a card looks. A card and its pop-up as the game draws them (Crawl.Godot/Scripts/CardNode.cs, Tip.cs).
'use strict';
function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const SVG = (d, n = 14) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>', copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  grid: '<rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/>', skull: '<path d="m12.5 17-.5-1-.5 1h1z"/><path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="12" r="1"/>', eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>', undo: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', x: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>', sheet: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
};
I.check = '<path d="M20 6 9 17l-5-5"/>';
const icon = (k, n) => SVG(I[k], n);

// ----- the game's side -----
const SIGNS = { Scrape: 'scrape', Deface: 'deface', Illuminate: 'illuminate', Coins: 'coin', Calligraphy: 'calligraphy', Duration: 'deal', 'Each refill': 'deal', Invoke: 'cs_exhaust', Inscribed: 'impact', 'Upon Erasure': 'aftershock', Contrail: 'ready', Redact: 'redact', Clear: 'clear', Sketch: 'sketch', Vision: 'vision' };
/** A card's text: the keywords bold, on a line each. */
function rulesHtml(s) {
  const keys = wordList().map(w => w[0]).filter(Boolean).sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const t = keys ? String(s).replace(new RegExp('\\b(' + keys + ')\\b', 'g'), '\u0003$1\u0004') : String(s);
  return esc(t).replace(/\u0003/g, '<b>').replace(/\u0004/g, '</b>').split(/\n+/).map(x => `<div class="ab">${x}</div>`).join('');
}
function signOf(w) { return SIGNS[w] ? `<img class="sign" src="art/signs/${SIGNS[w]}.webp" alt=""> ` : ''; }
const DOES = [[/[Gg]ain (\d+) Coins?/, 'coin'], [/[Ss]crape [\w ]+? by (\d+)/, 'scrape'], [/[Ii]lluminate [\w ]+? by (\d+)/, 'illuminate'], [/(\d+) Calligraphy/, 'calligraphy'], [/[Rr]edact/, 'redact'], [/\b[Cc]lear\b/, 'clear'], [/\b[Ss]ketch\b/, 'sketch']];
/** The white signs along a card's foot. */
function signsOf(c) {
  const t = c.text || '', l = []; if (c.vision) { DOES.forEach(([re, i]) => { const m = re.exec(t); if (m) l.push([m.index, i, m[1] || '']); }); return l.sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => [x[1], x[2]]); }
  if (/\bInscribed\b/.test(t)) l.push(['impact', '']); if (/\bUpon Erasure\b/.test(t)) l.push(['aftershock', '']); if (/\bEach refill\b/i.test(t)) l.push(['deal', '']); if (/\bContrail\b/.test(t)) l.push(['ready', '']); const fee = /\bFee (\d+)/.exec(t); if (fee) l.push(['coin', fee[1]]); else if (/\bInvoke\b/.test(t) || +c.edge) l.push(['cs_exhaust', '']); if (+c.calligraphy) l.push(['calligraphy', c.calligraphy]); return l;
}
/** c = { name, value, text, vision, foe, pic (css), signs, duration } */
function cardEl(c) {
  const el = document.createElement('div'), s = c.signs || signsOf(c); el.className = 'ecard' + (c.foe ? ' foe' : '');
  el.innerHTML = `${c.pic ? `<div class="pic" style="${c.pic}"></div>` : `<div class="words">${esc(c.name || '')}</div>`}${s.length ? `<div class="shade"></div><div class="foot${s.length > 3 ? ' many' : ''}">${s.map(([i, n]) => `<span><img src="art/signs/${esc(i)}.webp" alt="" onerror="this.remove()">${esc(n)}</span>`).join('')}</div>` : ''}<div class="rim"></div>${c.vision || c.value == null ? '' : `<div class="n">${esc(c.value === '' ? 0 : c.value)}</div>`}${+c.duration ? `<div class="mark"><img src="art/signs/deal.webp" alt="">${esc(c.duration)}</div>` : ''}`;
  return el;
}
function scaled(el, zoom) { const box = document.createElement('div'); box.className = 'scaled'; box.style.cssText = `width:${200 * zoom}px;height:${300 * zoom}px;margin:0 auto`; el.style.transform = `scale(${zoom})`; box.appendChild(el); return box; }
function tipEl(t) {
  const el = document.createElement('div'), used = wordList().filter(([w]) => w && new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t.text || '')).slice(0, 8); el.className = 'tip';
  el.innerHTML = `<h5>${esc(t.name || '(no name)')}</h5><div class="under">${esc(t.under || '')}</div>${rulesHtml(t.text || 'No effect.')}${used.map(([w, m]) => `<div class="w"><b>${signOf(w)}${esc(w)}</b>${esc(m)}</div>`).join('')}`; return el;
}
