# Book of Enoch: content editor

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

Google Sheet ⇄ Apps Script web app (`sheet/Code.gs`) ⇄ this page. Everything saves a moment after you stop typing. The page opens ready to use (`sheet_link.js`), so **anyone with the address can edit the sheet**.

- **Cards:** every card in the game's shops, by Hand, or all in one list. Click one to write. In order of Coin cost; the list holds still while you work.
- **Inspiration:** at the right of an open card, once the private file was chosen in Settings. It stays in that browser.
- **Changed** (a tab on every list): cards that are not in the game as they are written here. An open one can be put back as it is in the game.
- **Enemies, Omens, Hands, Words, Settings:** one list each.
- Status in the sheet: `Good` is as in the game, `Update` changed, `Idea` not for the game yet, `Delete` deleted (Recently Deleted puts it back).

## Files

- `index.html`, `editor.css`, `editor.js` the page; `render.js` how things look.
- `editor_data.js` what the game has now. Made by `Tools/build_editor.mjs`.
- `Pull Editor Into Game.bat` (beside this folder) puts values, prices, Calligraphy and names into the game, and lists what needs new rules.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
