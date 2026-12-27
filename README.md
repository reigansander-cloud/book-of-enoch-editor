# Book of Enoch: content editor

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

For the new game (`Crawl/`). Google Sheet ⇄ Apps Script web app (`sheet/Code.gs`) ⇄ this page. Everything saves a moment after you stop typing. The page opens ready to use (`sheet_link.js`), so **anyone with the address can edit the sheet**.

- **Cards:** choose a character, then a kind. The old card is on the left; its preview is in the middle, and its new version is on the right. Clicking either one opens both. A card can have several versions, be deleted (see Recently deleted) or be left out. **New card** makes one that comes from nothing.
- **Enemies, Omens, Characters, Words, Settings:** one list each.
- The old cards are private. They come from `private_cards.js`, which is not in this repository: choose it once under Settings, and it stays in that browser.

## Files

- `index.html`, `editor.css`, `editor.js` the page; `render.js` how cards look; `cardsmith/` draws the old ones.
- `editor_data.js` what the game has now, and what to show while the sheet loads. Made by `Tools/build_editor.mjs`.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
- The game does not read this sheet yet: the new versions have to be built into it.
