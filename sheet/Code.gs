/**
 * @OnlyCurrentDoc   (Google then lets this script touch this one sheet and nothing else of yours)
 */
/**
 * BOOK OF ENOCH: the link between the content editor (web page) and this sheet.
 * In the sheet: Extensions > Apps Script, replace everything in Code.gs with this file, save, reload the sheet.
 * Then Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone. The Book of Enoch menu shows the link and key.
 * Only someone with both the link and the key can read or change anything through it.
 *
 * GET  ?key=K                    every page: headers and rows as shown, and rev, a number that grows with every change
 * GET  ?key=K&rev=1              only rev
 * POST {key, fill:[page…]}       builds the coloured pages of a new sheet; a page that already has rows is left alone
 * POST {key, columns:[{tab, rename:{old: new}, add:[header…], key:header, set:{header:{row's key: text}}}]}   whole columns at once
 * POST {key, shelve:[{page, to}…]}   sets pages aside: renamed and hidden, nothing in them is changed. Right-click a tab to show one again
 * POST {key, edits:[{tab, row, match:{column, value}, values:{header: text}}]}   row 0 adds a row
 */
var PAGES = ['Cards', 'Enemies', 'Omens', 'Hands', 'Words', 'Settings', 'Card notes'];   // Card notes: what the user writes about a card in their own copy of the game

function key_() { var p = PropertiesService.getScriptProperties(), k = p.getProperty('EDITOR_KEY'); if (!k) { k = Utilities.getUuid().replace(/-/g, '').slice(0, 16); p.setProperty('EDITOR_KEY', k); } return k; }
function rev_(up) { var p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('REV')) || 1; if (up) p.setProperty('REV', String(++n)); return n; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Book of Enoch').addItem('Editor link and key', 'showLink').addItem('Mark this page Good', 'markGood').addItem('Put the pages in order', 'inOrder').addItem('Change the key', 'newKey').addToUi();
}
/** Changing a row by hand marks it Update. Idea and Delete rows keep their status. */
function onEdit(e) {
  var sh = e.range.getSheet(); if (PAGES.indexOf(sh.getName()) < 0) return; rev_(true); var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0], c = head.indexOf('Status') + 1; if (!c || e.range.getColumn() === c && e.range.getNumColumns() === 1) return;
  for (var r = Math.max(2, e.range.getRow()); r <= e.range.getLastRow(); r++) { var s = sh.getRange(r, c), v = String(s.getValue()); if (v !== 'Idea' && v !== 'Delete' && v !== 'Left out') s.setValue('Update'); }
}
function showLink() {
  var url = ''; try { url = ScriptApp.getService().getUrl() || ''; } catch (x) { }
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<div style="font:14px Arial;line-height:1.6"><b>Link</b> (empty until you deploy the web app)<br><input style="width:100%" readonly onclick="this.select()" value="' + url + '"><br><b>Key</b><br><input style="width:100%" readonly onclick="this.select()" value="' + key_() + '"><p>In the editor press ⚙ and paste both. Keep the key private.</p></div>').setWidth(460).setHeight(240), 'Editor link');
}
function newKey() { PropertiesService.getScriptProperties().deleteProperty('EDITOR_KEY'); showLink(); }
function inOrder() { var ss = SpreadsheetApp.getActiveSpreadsheet(); PAGES.forEach(function (n, i) { var sh = ss.getSheetByName(n); if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); } }); ss.setActiveSheet(ss.getSheets()[0]); }
function markGood() { var sh = SpreadsheetApp.getActiveSheet(), c = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].indexOf('Status') + 1; if (c && sh.getLastRow() > 1) sh.getRange(2, c, sh.getLastRow() - 1, 1).setValue('Good'); }

function page_(sh) { var v = sh.getDataRange().getDisplayValues(), rows = []; for (var i = 1; i < v.length; i++) if (v[i].join('') !== '') rows.push({ row: i + 1, cells: v[i] }); return { headers: v[0], rows: rows }; }
function doGet(e) {
  if (String((e && e.parameter && e.parameter.key) || '') !== key_()) return out_({ ok: false, error: 'That key is wrong. The Book of Enoch menu in the sheet shows the right one.' });
  if (e.parameter.rev) return out_({ ok: true, rev: rev_() });
  var rev = rev_(), ss = SpreadsheetApp.getActiveSpreadsheet(), tabs = {}; PAGES.forEach(function (n) { var sh = ss.getSheetByName(n); if (sh) tabs[n] = page_(sh); }); return out_({ ok: true, tabs: tabs, sheet: ss.getName(), rev: rev });
}
function doPost(e) {
  var body; try { body = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'Could not read what the editor sent.' }); } if (String(body.key || '') !== key_()) return out_({ ok: false, error: 'That key is wrong.' });
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var ss = SpreadsheetApp.getActiveSpreadsheet(); if (body.shelve) { var put = body.shelve.map(function (n) { return shelve_(ss, n); }); rev_(true); return out_({ ok: true, said: put }); } if (body.fill) { var said = body.fill.map(function (p, i) { return fill_(ss, p, i); }); rev_(true); return out_({ ok: true, said: said }); } if (body.columns) { var did = body.columns.map(function (d) { return columns_(ss, d); }); rev_(true); return out_({ ok: true, said: did }); } var res = (body.edits || []).map(function (d) { try { return apply_(ss, d); } catch (x) { return { ok: false, tab: d.tab, ref: d.ref, error: String(x.message || x) }; } }); SpreadsheetApp.flush(); return out_({ ok: true, results: res, rev: rev_(true) }); } finally { lock.releaseLock(); }
}
function shelve_(ss, d) { var sh = ss.getSheetByName(d.page), was = ss.getSheetByName(d.to), hide = function (s) { if (!s.isSheetHidden() && ss.getSheets().filter(function (x) { return !x.isSheetHidden(); }).length > 1) s.hideSheet(); }; if (was) { hide(was); return d.page + ': already set aside'; } if (!sh) return d.page + ': not there'; sh.setName(d.to); hide(sh); return d.page + ': set aside as ' + d.to; }
function fill_(ss, p, i) {
  if (PAGES.indexOf(p.name) < 0) return p.name + ': not one of this sheet’s pages'; var sh = ss.getSheetByName(p.name), blank = ss.getSheets()[0]; if (!sh) { if (i === 0 && blank.getLastRow() === 0) { sh = blank; sh.setName(p.name); } else sh = ss.insertSheet(p.name, i); } if (sh.getLastRow() > 1) return p.name + ': already has rows, left alone';
  var n = p.headers.length, all = [p.headers].concat(p.rows), rg = sh.getRange(1, 1, all.length, n); rg.setNumberFormat('@').setValues(all); sh.setTabColor(p.color); sh.setFrozenRows(1); sh.setFrozenColumns(2);
  var body = sh.getRange(2, 1, sh.getMaxRows() - 1, n); body.setVerticalAlignment('top').setWrap(true).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false).setFirstRowColor(p.pale).setSecondRowColor(p.tint); sh.getRange(1, 1, 1, n).setBackground(p.dark).setFontColor('#ffffff').setFontWeight('bold').setFontSize(11);
  p.widths.forEach(function (w, c) { sh.setColumnWidth(c + 1, Math.round(w * 7.2)); }); sh.getRange(2, 2, sh.getMaxRows() - 1, 1).setFontWeight('bold'); sh.getRange(2, 1, sh.getMaxRows() - 1, 1).setFontColor('#6b6b6b');
  Object.keys(p.lists).forEach(function (h) { sh.getRange(2, p.headers.indexOf(h) + 1, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(p.lists[h], true).setAllowInvalid(true).build()); });
  var st = sh.getRange(2, p.headers.indexOf('Status') + 1, sh.getMaxRows() - 1, 1); sh.setConditionalFormatRules([['Good', '#c6e3cb', '#1f5b33'], ['Update', '#fbe3a6', '#7a5200'], ['Delete', '#f3b9b2', '#8a1f17'], ['Idea', '#dcd0f0', '#4a2f86']].map(function (r) { return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(r[0]).setBackground(r[1]).setFontColor(r[2]).setBold(true).setRanges([st]).build(); }));
  return p.name + ': ' + p.rows.length + ' rows';
}
/** Rename or add headers, and write whole columns: far quicker than row by row. Only the cells named are changed. */
function columns_(ss, d) {
  if (PAGES.indexOf(d.tab) < 0) throw new Error('The editor can’t change that page.'); var sh = ss.getSheetByName(d.tab), n = 0, heads = function () { return sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; };
  Object.keys(d.rename || {}).forEach(function (h) { var c = heads().indexOf(h) + 1; if (c) sh.getRange(1, c).setValue(d.rename[h]); });
  (d.add || []).forEach(function (h) { var l = heads(); if (l.indexOf(h) >= 0) return; var c = l.indexOf('Status') + 1; sh.insertColumnBefore(c); sh.getRange(1, c - 1, sh.getMaxRows(), 1).copyTo(sh.getRange(1, c), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false); sh.getRange(1, c).setValue(h); });
  var l = heads(), k = l.indexOf(d.key) + 1, rows = sh.getLastRow() - 1; if (!k || rows < 1) return d.tab + ': headers only'; var keys = sh.getRange(2, k, rows, 1).getDisplayValues();
  Object.keys(d.set || {}).forEach(function (h) {
    var c = l.indexOf(h) + 1; if (!c) throw new Error(d.tab + ' has no column ' + h); var rg = sh.getRange(2, c, rows, 1), v = rg.getValues(), to = d.set[h];
    for (var i = 0; i < rows; i++) { var id = String(keys[i][0]).trim(); if (Object.prototype.hasOwnProperty.call(to, id)) { var s = String(to[id]); v[i][0] = /^-?\d{1,9}$/.test(s) ? Number(s) : s; n++; } } rg.setValues(v);
  });
  return d.tab + ': ' + n + ' cells';
}
function apply_(ss, d) {
  if (PAGES.indexOf(d.tab) < 0) throw new Error('The editor can’t change that page.'); var sh = ss.getSheetByName(d.tab); if (!sh) throw new Error('There is no ' + d.tab + ' page.');
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0], col = {}; head.forEach(function (h, i) { if (h && !(h in col)) col[h] = i + 1; }); var row = Number(d.row) || 0, m = d.match;
  if (!row && d.values && d.values.ID && col.ID && sh.getLastRow() > 1) { var ids = sh.getRange(1, col.ID, sh.getLastRow(), 1).getDisplayValues(); for (var k = 1; k < ids.length; k++) if (ids[k][0] === String(d.values.ID)) { row = k + 1; break; } }
  if (row && m && col[m.column]) { var want = String(m.value).trim(); if (String(sh.getRange(row, col[m.column]).getDisplayValue()).trim() !== want) { var all = sh.getRange(1, col[m.column], sh.getLastRow(), 1).getDisplayValues(); row = 0; for (var i = 1; i < all.length; i++) if (String(all[i][0]).trim() === want) { row = i + 1; break; } if (!row) throw new Error('Couldn’t find "' + want + '" on ' + d.tab + ' any more. Reload and try again.'); } }
  var fresh = !row; if (fresh) { row = sh.getLastRow() + 1; if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50); if (row > 3) sh.getRange(row - 2, 1, 1, head.length).copyTo(sh.getRange(row, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false); }
  var vals = d.values || {}; Object.keys(vals).forEach(function (h) { if (!col[h]) return; var v = vals[h] == null ? '' : String(vals[h]), c = sh.getRange(row, col[h]); if (/^-?\d{1,9}$/.test(v)) c.setValue(Number(v)); else { c.setNumberFormat('@'); c.setValue(v); } });
  if (col.Status && !('Status' in vals)) { var s = sh.getRange(row, col.Status), cur = String(s.getValue()); if (fresh || cur !== 'Idea' && cur !== 'Delete' && cur !== 'Left out') s.setValue('Update'); }
  return { ok: true, tab: d.tab, ref: d.ref, row: row, cells: sh.getRange(row, 1, 1, head.length).getDisplayValues()[0] };
}
