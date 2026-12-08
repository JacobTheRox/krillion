// All the words the game shows.  Player-facing messages are in German (it is a practice game);
// the host's controls are in English so that setting up is easy.
//
// Every message that speaks to the player exists in three versions: duzen (du), siezen (Sie) and ihrzen (ihr).
// buildStrings(a) takes the pronoun table from address.js and returns the whole set for one of them.  Short
// pronouns are inserted as constants (`${a.Nom}`, `${a.poss("e")}`); where the verb changes as well (bist /
// sind / seid, gib / geben Sie / gebt), the three versions are written out with pick(du, sie, ihr).
import { ADDRESS, DEFAULT_FORM } from "./address.js";

export function buildStrings(a) {
  const pick = a.pick;
  return {
    appName: "Einer von Einer Krillion",
    join: {
      title: "Spiel beitreten",
      code: "Raumcode",
      name: `${a.Poss()} Name`,
      button: "Beitreten",
      host: "Ein Spiel leiten",
      checking: "Einen Moment…",
      needCode: pick("Bitte gib den vierstelligen Code ein.", "Bitte geben Sie den vierstelligen Code ein.", "Bitte gebt den vierstelligen Code ein."),
      needName: pick("Bitte gib einen Namen ein.", "Bitte geben Sie einen Namen ein.", "Bitte gebt einen Namen ein."),
    },
    errors: {
      no_such_room: pick("Diesen Raum gibt es nicht. Prüfe den Code.", "Diesen Raum gibt es nicht. Prüfen Sie den Code.", "Diesen Raum gibt es nicht. Prüft den Code."),
      blocked: (s) => {
        const minutes = Math.max(1, Math.ceil(s / 60));
        return pick(`Zu viele Versuche. Bitte warte etwa ${minutes} Minuten.`, `Zu viele Versuche. Bitte warten Sie etwa ${minutes} Minuten.`, `Zu viele Versuche. Bitte wartet etwa ${minutes} Minuten.`);
      },
      locked: "Der Raum ist gesperrt.",
      started: pick("Das Spiel läuft schon. Du kannst nicht mehr beitreten.", "Das Spiel läuft schon. Sie können nicht mehr beitreten.", "Das Spiel läuft schon. Ihr könnt nicht mehr beitreten."),
      full: "Der Raum ist voll.",
      name_required: pick("Bitte gib einen Namen ein.", "Bitte geben Sie einen Namen ein.", "Bitte gebt einen Namen ein."),
      bad_host_key: "Dieser Moderator-Schlüssel stimmt nicht.",
      server_error: pick("Der Server hatte ein Problem. Versuche es gleich noch einmal.", "Der Server hatte ein Problem. Versuchen Sie es gleich noch einmal.", "Der Server hatte ein Problem. Versucht es gleich noch einmal."),
      network: (base) => pick(
        `Keine Verbindung zum Server (${base}). Prüfe dein WLAN und die Adresse in config.js.`,
        `Keine Verbindung zum Server (${base}). Prüfen Sie Ihr WLAN und die Adresse in config.js.`,
        `Keine Verbindung zum Server (${base}). Prüft Euer WLAN und die Adresse in config.js.`),
      no_lists: pick(
        "Keine Liste passt zu diesen Einstellungen (Schwierigkeit?). Hast du die Bibliothek hochgeladen?",
        "Keine Liste passt zu diesen Einstellungen (Schwierigkeit?). Haben Sie die Bibliothek hochgeladen?",
        "Keine Liste passt zu diesen Einstellungen (Schwierigkeit?). Habt Ihr die Bibliothek hochgeladen?"),
      no_players: "Es spielt noch niemand mit.",
      kicked: pick("Du wurdest aus dem Raum entfernt.", "Sie wurden aus dem Raum entfernt.", "Ihr wurdet aus dem Raum entfernt."),
      room_closed: "Der Host hat den Raum geschlossen.",
      not_playing: pick(
        "Du bist Moderator: Öffne einen zweiten Tab, wenn du mitspielen willst.",
        "Sie sind Moderator: Öffnen Sie einen zweiten Tab, wenn Sie mitspielen wollen.",
        "Ihr seid Moderator: Öffnet Ihr einen zweiten Tab, wenn Ihr mitspielen wollt."),
      library_unavailable: "Die Wortbibliothek ist gerade nicht erreichbar.",
      too_early: pick("Noch nicht! Warte auf den Start.", "Noch nicht! Warten Sie auf den Start.", "Noch nicht! Wartet auf den Start."),
      too_late: "Zu spät.",
      not_your_turn: pick("Du bist gerade nicht dran.", "Sie sind gerade nicht dran.", "Ihr seid gerade nicht dran."),
      closed: "Diese Runde ist schon vorbei.",
    },
    host: {
      title: "Ein Spiel leiten",
      key: "Moderator-Schlüssel",
      create: "Raum erstellen",
      back: "Zurück",
      note: pick(
        "Dieser Tab zeigt das Spiel auf einen Blick. Du selbst spielst nicht mit; willst du mitspielen, tritt in einem zweiten Tab als normaler Spieler bei.",
        "Dieser Tab zeigt das Spiel auf einen Blick. Sie selbst spielen nicht mit; wollen Sie mitspielen, treten Sie in einem zweiten Tab als normaler Spieler bei.",
        "Dieser Tab zeigt das Spiel auf einen Blick. Ihr selbst spielt nicht mit; wollt Ihr mitspielen, tretet in einem zweiten Tab als normale Spieler bei."),
    },
    lobby: {
      code: "Raumcode",
      share: "Weitersagen oder diesen Link teilen",
      players: "Spieler",
      waiting: "Warte auf den Start…",
      start: "Spiel starten",
      lock: "Raum sperren",
      unlock: "Raum entsperren",
      close: "Raum schließen",
      closeSure: "Wirklich schließen? Nochmal klicken",
      hostHint: pick(
        "Du bist der Host: Du steuerst das Spiel, spielst aber nicht mit.",
        "Sie sind der Host: Sie steuern das Spiel, spielen aber nicht mit.",
        "Ihr seid der Host: Ihr steuert das Spiel, spielt aber nicht mit."),
      playerHint: "Der Host stellt das Spiel ein. Gleich geht's los!",
      kick: "Entfernen",
      leave: "Verlassen",
      lists: (n, total) => `${n} von ${total} Listen passen zu den Einstellungen`,
      noLists: "Noch keine Bibliothek auf dem Server. Lade sie im Library Manager hoch.",
      host: "Host",
    },
    mode: { maxdepth: "Sei Am Tiefsten!", alternator: "Heiße Kartoffel", many: "So Viele Wie Möglich" },
    modeHelp: {
      maxdepth: pick(
        "Alle bekommen dieselbe Kategorie und haben eine Antwort. Je seltener das Wort, desto tiefer tauchst du.",
        "Alle bekommen dieselbe Kategorie und haben eine Antwort. Je seltener das Wort, desto tiefer tauchen Sie.",
        "Alle bekommen dieselbe Kategorie und haben eine Antwort. Je seltener das Wort, desto tiefer taucht Ihr."),
      alternator: pick(
        "Ihr seid abwechselnd dran. Jedes neue Wort lässt dich sinken, ein Fehler holt dich zurück an die Oberfläche. Ein Wort, das schon jemand benutzt hat, kostet nichts.",
        "Sie sind abwechselnd dran. Jedes neue Wort lässt Sie sinken, ein Fehler holt Sie zurück an die Oberfläche. Ein Wort, das schon jemand benutzt hat, kostet nichts.",
        "Ihr seid abwechselnd dran. Jedes neue Wort lässt Euch sinken, ein Fehler holt Euch zurück an die Oberfläche. Ein Wort, das schon jemand benutzt hat, kostet nichts."),
      many: pick(
        "Nenne in der Zeit so viele Wörter einer Liste wie möglich. Jedes Wort bringt Tiefe, aber jedes nur einmal.",
        "Nennen Sie in der Zeit so viele Wörter einer Liste wie möglich. Jedes Wort bringt Tiefe, aber jedes nur einmal.",
        "Nennt in der Zeit so viele Wörter einer Liste wie möglich. Jedes Wort bringt Tiefe, aber jedes nur einmal."),
      manyForms: pick(
        "Nenne alle Formen eines Wortes. Seltene Formen bringen mehr Tiefe.",
        "Nennen Sie alle Formen eines Wortes. Seltene Formen bringen mehr Tiefe.",
        "Nennt alle Formen eines Wortes. Seltene Formen bringen mehr Tiefe."),
      crazy: "Verrückter Modus: Punkte gibt es erst am Ende. Wörter, die mehrere genannt haben, platzen!",
    },
    hint: {
      maxdepth: "Eine Antwort pro Runde. Je seltener das Wort, desto tiefer!",
      alternator: "Abwechselnd dran. Falsches Wort: zurück an die Oberfläche. Schon Genanntes kostet nichts.",
      many: pick(
        "Nenne so viele wie möglich! Jedes Wort zählt nur einmal.",
        "Nennen Sie so viele wie möglich! Jedes Wort zählt nur einmal.",
        "Nennt so viele wie möglich! Jedes Wort zählt nur einmal."),
      manyForms: pick("Nenne alle Formen dieses Wortes!", "Nennen Sie alle Formen dieses Wortes!", "Nennt alle Formen dieses Wortes!"),
      crazy: "Verrückt: Punkte erst am Ende. Doppelte Wörter platzen!",
    },
    round: {
      round: (i, n) => `Runde ${i} von ${n}`,
      getReady: "Gleich geht's los",
      go: "Los!",
      timeLeft: "Zeit",
      placeholder: `${a.Poss()} Wort…`,
      send: "Senden",
      yourTurn: pick("Du bist dran!", "Sie sind dran!", "Ihr seid dran!"),
      turnOf: (name) => `${name} ist dran`,
      wait: pick("Warte, bis du dran bist…", "Warten Sie, bis Sie dran sind…", "Wartet, bis Ihr dran seid…"),
      answered: "Antwort abgegeben",
      spectating: pick("Du schaust zu.", "Sie schauen zu.", "Ihr schaut zu."),
      results: "Ergebnis der Runde",
      skip: "Weiter",
      metres: (n) => `${n.toLocaleString("de-DE")} m`,
      count: (n) => `${n} ${n === 1 ? "Wort" : "Wörter"}`,
      hidden: pick(
        `${a.Poss("e")} Wörter siehst du am Ende`,
        `${a.Poss("e")} Wörter sehen Sie am Ende`,
        `${a.Poss("e")} Wörter seht Ihr am Ende`),
      others: "Die anderen",
      popped: "doppelt genannt: platzt!",
      kept: "bleibt",
      onTurn: (name) => `Am Zug: ${name}`,
      standings: "Zwischenstand",
      reasons: {
        time: "Die Zeit ist um.", depth: "Die Zieltiefe ist erreicht.", maxtime: "Die Höchstzeit ist erreicht.",
        exhausted: "Alle Wörter der Liste sind verbraucht.", players: "Es sind keine Spieler mehr da.",
      },
    },
    feedback: {
      valid: (display, gain) => `✓ ${display}  +${gain} m`,
      corrected: (display) => `Gemeint war: ${display}`,
      unknown: "Leider ist die Verwendung dieses Wortes noch nicht verfügbar.",
      offcategory: "✗ Passt nicht zur Kategorie.",
      repeat: pick("Schon verwendet – probier ein anderes Wort.", "Schon verwendet – probieren Sie ein anderes Wort.", "Schon verwendet – probiert ein anderes Wort."),
      repeatMany: pick("Das hattest du schon.", "Das hatten Sie schon.", "Das hattet Ihr schon."),
      counted: (display, n) => `✓ ${display}  (${n})`,
      nearmiss: pick("Fast richtig – prüfe die Schreibweise.", "Fast richtig – prüfen Sie die Schreibweise.", "Fast richtig – prüft die Schreibweise."),
      timeout: "⏱ Zeit abgelaufen.",
      none: "keine Antwort",
      skipped: "übersprungen",
    },
    final: {
      title: "Endstand",
      again: "Zurück zur Lobby",
      end: "Spiel beenden",
      thanks: "Danke fürs Spielen!",
      drumroll: "Und der Endstand lautet…",
      winner: "Gewinner",
    },
    audio: {
      group: "Musik und Ton",
      pause: "Musik anhalten",
      resume: "Musik fortsetzen",
      mute: "Ton aus",
      unmute: "Ton an",
      skip: "Nächster Titel",
    },
    links: { changelog: "Änderungen", credits: "Credits" },
    diag: {
      localhost: pick(
        "In config.js steht noch eine Adresse auf deinem eigenen Computer (localhost). Trage dort die Adresse deines Servers ein, speichere die Datei und lade die Seite neu (Strg+F5).",
        "In config.js steht noch eine Adresse auf Ihrem eigenen Computer (localhost). Tragen Sie dort die Adresse Ihres Servers ein, speichern Sie die Datei und laden Sie die Seite neu (Strg+F5).",
        "In config.js steht noch eine Adresse auf Eurem eigenen Computer (localhost). Tragt dort die Adresse Eures Servers ein, speichert die Datei und ladet die Seite neu (Strg+F5)."),
      unreachable: (base, origin) => {
        const reasons = (offline) => `Mögliche Gründe: Die Adresse in config.js stimmt nicht; diese Webseite (${origin}) fehlt in ALLOWED_ORIGINS des Servers (wrangler.toml, danach "npx wrangler deploy"); oder ${offline}.`;
        return `Diese Seite erreicht den Server nicht: ${base}. ` + reasons(pick("du bist offline", "Sie sind offline", "Ihr seid offline"));
      },
    },
    conn: { connecting: "Verbinde…", offline: "Verbindung unterbrochen – ich versuche es wieder…", online: "Online" },
  };
}

/** The strings for one form of address: "du", "sie" or "ihr". */
export const stringsFor = (form) => buildStrings(ADDRESS[form] || ADDRESS[DEFAULT_FORM]);

/** The default set (duzen), for code that does not care about the choice. */
export const T = stringsFor(DEFAULT_FORM);

export const SETTINGS_LABELS = {
  mode: "Mode",
  manySeconds: "Seconds per round",
  manyKind: "Spiel mit",
  crazy: pick("Krassmode (Wörter werden platzen und punktlos werden, wenn sie von viele genutzt werden)",
  rounds: "Runde",
  maxPlayers: "Max players",
  difficultyMin: "Liste mit Schweirigkeiten von",
  difficultyMax: "bis zu",
  promptSeconds: "Sekunde pro Hinweis",
  turnSeconds: "Sekunde pro Spielzug",
  endKind: "Das Spiel endet, wenn",
  endSeconds: "Zeitbeschränkung (Sekunde)",
  endDepth: "Tiefenschwelle (Meter)",
  maxSeconds: "Sicherheitsbeschränkung (Sekunde)",
  strictness: "Rechtsschreiben",
  alternatorOnlyEligible: "Heiße Kartoffel: nur Liste, die als fertig kennzeichnet werden",
};
