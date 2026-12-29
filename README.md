# Book of Enoch: card queue

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

One card at a time, 900 in all. Left: the card as the game draws it, which follows what you write, with what its words mean underneath. Right: what is written on it, to keep, change or cut. Everything saves a moment after you stop typing. The page opens on the card you are at. `sheet_link.js` holds the link and key, so **anyone with the address can read and edit the sheet**.

- **Thumbs up:** good as is. As soon as you change something it becomes a **check mark:** confirm your changes. Ctrl+Enter does either. **Bin:** mark it to be cut. **Circle arrow:** to the end of the queue. Each goes on to the next card.
- **Curved arrow:** puts the card back to how it was before you changed anything here.
- **Small + beside Hand:** gives the card another Hand ("Greed, Mist" in the sheet). It counts for each of them. **Neutral** stands for every Hand at once, and counts in all of them.
- **Notes:** opens a popup with tabs to write anything in. They are kept on the sheet’s `Words` page; a deleted note is only marked `Delete` there.
- **Top bar:** back, forward (only on a finished card), progress, a new card just before this one, settings.
- **Under the top bar:** how many confirmed cards each Hand has.

## The sheet

The `Cards` page gets a row the first time a card is touched. `Status`: `Good` is kept as is, `Changed` is confirmed with changes (or new), `Delete` is to be cut, `Update` is not finished. `Place` is its place in the queue. Types are Weapon, Armor, Curio, Enchantment and Vision; the last two have no value. Older pages are hidden (the cards before 28 December are on `Cards until 28 December`): right-click a tab to show them.

## Files

- `index.html`, `editor.css`, `editor.js`: the page. `art/cards`, `art/icons`: the pictures and signs. (`cardsmith/`, `art/sheets` and the like belong to the older editor.)
- `queue_data.js`: the cards as they are in the game, in order, their clarifications and the word list. Made by `Tools/build_editor_cards.mjs`, from the game and the card workbook.
- `Tools/pull_editor.mjs` downloads what is written and says how far it is. It changes nothing in the game.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
