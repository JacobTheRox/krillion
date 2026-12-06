# Änderungsprotokoll / Changelog

All the changes to **Einer von Einer Krillion**, newest first.

## Version 1.1.1

**The server no longer burns through Cloudflare's free database allowance**

Version 1.1 stored every spelling of every word as its own database row (with two index rows each) and replaced the whole library on every upload. Uploading a large library once, and playing one game, used millions of row reads and writes, far past the free plan's 5 million reads and 100,000 writes a day, and the server stopped answering. Version 1.1.1 fixes this at the root. Cloudflare counts *rows*, not bytes, so the library is now packed into a few thousand rows:

- **Words** are stored 128 to a row, keyed by their id. A deleted word leaves a gap; the other words keep their ids.
- **An index** maps every spelling to the ids of the words that have it, spread over 4,096 rows. A typed word is folded (lower case, ä to ae, and so on), found in one index row, and only then are the one or two words it points to read. *gewogen* finds both *wiegen* and *wägen* without looking at any other word.
- **Lists made with filters** are sent as their rule (for example "noun, feminine"), plus any words you added or removed by hand. The server checks the rule against the words the index finds, instead of holding or searching a copy of the list. For this the properties (part of speech and the property codes) are now sent to the server too. A list that uses a regular-expression filter, and fixed lists, are sent as their word ids, in one row each.
- A library of 150,000 words with a million spellings is about **5,300 rows** in all, and answering a word reads **one to four rows** whatever the size of the library.

**Library Manager 1.1.1: only changes are uploaded**

- It keeps a copy of what it last sent to the server, and the server's library id. Before uploading it asks the server for its id. If they match, only the rows that differ are sent. Changing one word is about ten rows; uploading an unchanged library sends nothing.
- If they do not match (your first upload with 1.1.1, or the server was changed from another computer), the server's rows are read first (reading is cheap) and kept as the new copy, and then only the differences are sent.
- An interrupted upload, including one stopped by the daily limit, can simply be run again: it carries on from where it stopped. A very large change can therefore be spread over several days.
- The upload report shows how many rows were sent and how many rows Cloudflare says were written.
- New button on the Publish tab: **Remove old server data…** removes the tables that version 1.1 left behind.
- The browser upload page (`admin.html`) works the same way: it reads what the server holds and sends only the differences.

**Server 1.1.1**

- New admin protocol (api 2). The new Library Manager and the new server must be used together; each tells you clearly if the other is too old.
- The library is no longer replaced as a whole on upload, so the server shows an "updating" state while an upload is open. Please still do not upload while a game is being played.
- Starting from empty, your first upload after updating is one-off: see "Upgrading from version 1.1" in `SETUP.md`.

## Version 1.1

**A new name and a new look**
- The game is now called **Einer von Einer Krillion**.
- A complete redesign in a blocky, pixel-art, retro style with a muted sea palette: square cards with hard shadows, chunky buttons, segmented timer bars, stepped animations and little pixel creatures for every player.
- The pixel font is loaded from Google Fonts. If you would rather not, delete those lines from `index.html` and the game uses a monospace font instead.

**Modes**
- **Max-Depth** is now called **Sei Am Tiefsten!**
- **Alternator** is now called **Heiße Kartoffel**.
- **New mode: So Viele Wie Möglich.** Name as many items of a list as you can before the time runs out. Each item scores its depth, but only once per player. It has three variants:
  - *Whole list*: name the items of an ordinary list.
  - *Word forms*: name the forms of one word, such as the forms of *sein*. Each form has its own hand-made difficulty, so *sein*, *bin* and *sind* score least while *seid*, *seien* and *seiet* score most.
  - *Crazy mode*: no points until time is up. Then every player's words appear, and the words that more than one player named pop, leaving only the words nobody else had.

**Heiße Kartoffel**
- A word that has already been used is no longer punished. You are told, it is still your turn, and you can simply try another word.

**Host and players**
- The host is now a dashboard and no longer plays in the same tab. It shows a summary of the game: whose turn it is and how deep everyone is in Heiße Kartoffel, how deep each player is in Sei Am Tiefsten!, and every player's word count in So Viele Wie Möglich. To play as well, join from a second tab as an ordinary player.
- Players can no longer see the settings; only the host can.
- The host can **close the room** at any time, before or during a game. Everyone is told and sent back to the start screen.

**Library Manager 1.1**
- New **word-forms lists**: choose a word, tick which of its forms are legal, and give each form its own score. Existing libraries are upgraded automatically.
- Word-forms lists are included in the upload to the server (from the Library Manager and from the browser upload page).
- The mode names are used in the Library Manager as well.

**Server 1.1**
- Word-form lists and per-form scores, the "close room" command, and settings that are only sent to the host.
- After updating, run `npx wrangler deploy` once more and upload your library again.

## Version 1.0

The first release.
- Two modes, **Max-Depth** and **Alternator**.
- Join with a four-letter code, host settings, lenient and strict spelling (typos and capitals forgiven; `Geraet` counts for `Gerät`, `Gerat` never does).
- Automatic reconnection after a dropped connection, and putting you back into your game after a page refresh.
- The Library Manager for words and lists, with upload to the server, a browser upload page, and a Cloudflare server on the free plan.
