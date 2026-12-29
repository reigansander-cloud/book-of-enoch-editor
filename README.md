# Book of Enoch: card editor

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

Every card in the game, by Hand. Everything saves a moment after you stop typing.

- **Start page:** a tile for each Hand, and one for all cards. The search looks through every card.
- **A Hand:** its cards by Gold cost. Click one to write in it; beside the list stands the card as the game draws it. **Changed** shows only what differs from the game.
- **New Hand:** the last tile of the start page: a name and a color. It is kept on the sheet’s `Hands` page. The pencil at the top of its page changes it (its cards go along) or, once it has no cards, deletes it. The game’s own Hands can’t be changed here.
- **An open card:** back to how it is in the game, delete (undo, or put it back from the bin on the start page), close (Esc). It saves by itself.
- **Small + beside Hand:** gives the card another Hand ("Greed, Blood" in the sheet). **Neutral** stands for every Hand at once.
- **Notes:** a popup with tabs to write anything in, kept on the sheet’s `Words` page; a deleted note is only marked `Delete` there.

## The sheet

The `Cards` page gets a row the first time a card is touched. `Status`: `Good` is kept as is, `Changed` is confirmed with changes (or new), `Delete` is to be cut, `Update` is not finished. `Place` is its place in the list. Types are Weapon, Armor, Curio, Enchantment and Vision; the last two have no value. Older pages are hidden (the cards before 28 December are on `Cards until 28 December`): right-click a tab to show them.

## Files

- `index.html`, `editor.css`, `editor.js`: the page. `art/cards`, `art/icons`: the pictures and signs. (`cardsmith/`, `art/sheets` and the like belong to the older editor.)
- `queue_data.js`: the cards as they are in the game, in order, their clarifications and the word list. Made by `Tools/build_editor_cards.mjs`, from the game and the card workbook.
- `Tools/pull_editor.mjs` downloads what is written and says how far it is. It changes nothing in the game.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
