// Draws a card the way CardSmith does: folderEntryCanvas.js and folderPreview.js are CardSmith's own files, unchanged but for one import.
import { renderFolderEntryToCanvas } from './folderEntryCanvas.js';
const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://fonts.googleapis.com/css2?family=Albert+Sans:wght@300;400;500;600;700&display=swap';
const ready = Promise.all([
  new Promise(r => { link.onload = link.onerror = r; document.head.appendChild(link); }),
  new FontFace('CaesarDressing', `url(${new URL('./CaesarDressing-Regular.ttf', import.meta.url)})`).load().then(f => document.fonts.add(f)),
]);
// CardSmith's shared card kinds
const KINDS = Object.entries({ token: 'permanent', Income: 'income', Battlefield: 'battlefield', Condition: 'instant', Alteration: 'modifier', Moment: 'instant', Structure: 'permanent', Unit: 'permanent' }).map(([name, template_type]) => ({ name, template_type }));
export async function drawCard(card, color, scale = 2, kinds = []) { await ready; return renderFolderEntryToCanvas(card, scale, [...KINDS, ...(kinds || [])], /^#0{6}$/.test(color || '') ? '#fafaf7' : color); }
