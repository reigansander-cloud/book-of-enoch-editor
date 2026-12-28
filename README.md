# Book of Enoch: card queue

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

One card at a time. Left: the card it is inspired by, with its words underneath. Right: the game's own version, filled in, to keep, change or cut. Everything saves a moment after you stop typing. The page opens on the card you are at. `sheet_link.js` holds the link and key, so **anyone with the address can read and edit the sheet**.

- **Thumbs up:** good as is. As soon as you change something it becomes a **check mark:** confirm your changes. Ctrl+Enter does either. **Bin:** mark it to be cut. **Circle arrow:** to the end of the queue. Each goes on to the next card.
- **Curved arrow:** puts the card back to how it was before you changed anything here.
- **Yellow line:** why the card is on the list. Cards that were fine are not on it, and stay in the game.
- **Under the boxes:** what else the card has (Ink, Calligraphy, Edge), the cards it names, and what its words mean. Only to read.
- **Small + beside Hand:** gives the card another Hand ("Greed, Mist" in the sheet). It counts for each of them. **Neutral** stands for every Hand at once, and counts in all of them.
- **Notes:** opens a popup with tabs to write anything in. They are kept on the sheet’s `Words` page; a deleted note is only marked `Delete` there.
- **Top bar:** back, forward (only on a finished card), progress, a new card just before this one, settings.
- **Under the top bar:** how many confirmed cards each Hand has.
- Cards that a card creates are shown small beside it, with their words underneath.
- The inspiration comes from a private file chosen once (Settings), and stays in that browser.

## The sheet

The `Cards` page gets a row the first time a card is touched. `Status`: `Good` is kept as is, `Changed` is confirmed with changes (or new), `Delete` is to be cut, `Update` is not finished. `Place` is its place in the queue. Types are Inscription, Alteration and Vision. Older pages are hidden: right-click a tab to show them.

## Files

- `index.html`, `editor.css`, `editor.js`: the page. `cardsmith/`: draws the inspiration card.
- `queue_data.js`: the cards as they are in the game, their Hands and order, and the word list. Made by `Tools/build_queue.mjs` (Hands: `Tools/give_hands.mjs`), with the private file.
- `Tools/pull_editor.mjs` downloads what is written and says how far it is. It changes nothing in the game.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
