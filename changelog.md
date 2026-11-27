# Änderungsprotokoll / Changelog

All the changes to **Einer von Einer Krillion**, newest first.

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
