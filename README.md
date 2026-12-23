# Book of Enoch: content editor

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

The same editor as Dragon's Favor's, for this game: Google Sheet ⇄ Apps Script web app (`sheet/Code.gs`) ⇄ this page. Edits save a moment after you stop typing and mark the row **Update**. Changes made in the sheet show up here by themselves. The page opens ready to use (`sheet_link.js`), so **anyone with the address can edit the sheet**.

- **List:** search and filter. **Form:** every column, with builders for tags, starting decks, a page's spaces, and pictures. **Preview:** drawn as the game draws it.
- **Mechanical clarifications** say how the game plays a row. *Your clarification* is for your own words on it, and is never shown in the game.
- **Status:** Good, Update, Idea (left out of the game), Delete.

## Into the game

Run `Pull Sheet Into Game.bat` in the game's folder. Numbers, names, words, pages, decks and pictures come straight in. A new or reworded ability has to be built: the pull lists those.

## Files

- `index.html`, `editor.css`, `editor.js` the page; `render.js` the previews; `clarify.js` the clarifications.
- `editor_data.js` what the game does with each row, and a copy of the content to show while the sheet loads. Made by `Tools/build_editor.mjs`, with `art/`. Run it again and push after a pull.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
