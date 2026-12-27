# Book of Enoch: content editor

**Live:** https://reigansander-cloud.github.io/book-of-enoch-editor/

**Sheet:** "Book of Enoch: Content", https://docs.google.com/spreadsheets/d/1_ZZe1wuTrL5pIIkLGX0e3bgVyGp5TAPoJ93rmQeFOIo/edit

For the new game (`Crawl/`). Google Sheet ⇄ Apps Script web app (`sheet/Code.gs`) ⇄ this page. Everything saves a moment after you stop typing. The page opens ready to use (`sheet_link.js`), so **anyone with the address can edit the sheet**.

- **Cards:** choose a character. One list, not split by type: the old card on the left, its preview in the middle, its new version on the right. Clicking either one opens both. Old cards can't be edited; deleting one puts an X over it (Status `Left out` in the sheet) and it can be put back. A card can have several versions. **New Card** makes one that comes from nothing. The list holds still while you work and is put in order of Coin cost when you come back to it: priced, unpriced, still to write, deleted.
- A card with no new version yet shows what it will cost in Coins: the old provision, or 4 and 4 more for each energy (from the private file). Anything that was not a permanent starts as a Vision; one that is given to another card says Alteration.
- Every new version starts as the old card (paler until you change something). Parts left as they were are saved to the sheet as `(as the old card)`: their words stay in the private file.
- **Completed** takes a card, with all its versions, off the list (Status `Good` in the sheet). See them under a character's **Completed** tab, or everyone's from the **Completed** button on the Cards page; one can be put back there.
- **Enemies, Omens, Characters, Words, Settings:** one list each.
- The old cards are private. They come from `private_cards.js`, which is not in this repository: choose it once under Settings, and it stays in that browser.

## Files

- `index.html`, `editor.css`, `editor.js` the page; `render.js` how cards look; `cardsmith/` draws the old ones.
- `editor_data.js` what the game has now, and what to show while the sheet loads. Made by `Tools/build_editor.mjs`.
- After changing `sheet/Code.gs`: paste it into the sheet's Apps Script, then Deploy > Manage deployments > Edit > New version.
- The game does not read this sheet yet: the new versions have to be built into it.
