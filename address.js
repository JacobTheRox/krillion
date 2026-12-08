// How the game talks to you: duzen (du), siezen (Sie) or ihrzen (ihr).
//
// Every page shows three small buttons at the top left.  Pressing one stores the choice in the browser
// and swaps the pronouns in every message.  The table below is the "constant" that is inserted into the
// messages (like {} in a Python f-string): strings.js writes  `${a.Nom} ...`  and gets du, Sie or ihr.
//
//   a.nom  a.Nom      nominative      du / Du      Sie / Sie      Ihr / Ihr
//   a.acc  a.Acc      accusative      dich / Dich  Sie / Sie      Euch / Euch
//   a.dat  a.Dat      dative          dir / Dir    Ihnen / Ihnen  Euch / Euch
//   a.poss("e")  a.Poss("e")          the possessive with its ending, declined:
//        poss("") dein / Ihr / Euer      poss("e") deine / Ihre / Eure      poss("en") deinen / Ihren / Euren
//        poss("em") deinem / Ihrem / Eurem     poss("er") deiner / Ihrer / Eurer     poss("es") deines / Ihres / Eures
//   a.pick(duText, sieText, ihrText)  the text written out for each form (verbs, imperatives, ...)
//
// "ihrzen" is the formal Ihr (the polite address of a few regions of Germany, as Sie is elsewhere), so, like
// Sie, all of its forms are capitalised everywhere: Ihr, Euch, Euer, Eure ...  Only du has a lower-case form
// (for the middle of a sentence) and a capitalised one (for its start).

export const FORMS = ["du", "sie", "ihr"];
export const FORM_LABELS = { du: "duzen", sie: "siezen", ihr: "ihrzen" };
export const DEFAULT_FORM = "du";
export const STORAGE_KEY = "krillion.address";

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const RAW = {
  du:  { nom: "du",  acc: "dich", dat: "dir",    stem: "dein", base: "dein" },
  sie: { nom: "Sie", acc: "Sie",  dat: "Ihnen",  stem: "Ihr",  base: "Ihr" },
  ihr: { nom: "Ihr", acc: "Euch", dat: "Euch",   stem: "Eur",  base: "Euer" },
};

function make(id) {
  const raw = RAW[id];
  const poss = (ending = "") => (ending === "" ? raw.base : raw.stem + ending);
  return {
    id,
    nom: raw.nom, Nom: capital(raw.nom),
    acc: raw.acc, Acc: capital(raw.acc),
    dat: raw.dat, Dat: capital(raw.dat),
    poss,
    Poss: (ending = "") => capital(poss(ending)),
    pick: (du, sie, ihr) => (id === "du" ? du : id === "sie" ? sie : ihr),
  };
}

export const ADDRESS = Object.fromEntries(FORMS.map((id) => [id, make(id)]));

export const isForm = (value) => FORMS.includes(value);

export function readForm(storage) {
  try {
    const stored = storage && storage.getItem(STORAGE_KEY);
    return isForm(stored) ? stored : DEFAULT_FORM;
  } catch { return DEFAULT_FORM; }
}

export function saveForm(storage, id) {
  try { if (storage) storage.setItem(STORAGE_KEY, id); } catch { /* private mode: the choice just is not remembered */ }
}

/** The three buttons.  Returns { el, set(id) }; onChange(id) is called when one is pressed. */
export function addressSwitch(doc, { current, onChange }) {
  const buttons = {};
  const el = doc.createElement("div");
  el.className = "address-switch";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Anrede");
  const paint = (id) => {
    for (const form of FORMS) {
      buttons[form].className = "addr" + (form === id ? " active" : "");
      buttons[form].setAttribute("aria-pressed", form === id ? "true" : "false");
    }
  };
  for (const form of FORMS) {
    const button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.textContent = FORM_LABELS[form];
    button.addEventListener("click", () => onChange(form));
    buttons[form] = button;
    el.appendChild(button);
  }
  paint(current);
  return { el, set: paint };
}

/** For the plain pages (changelog, credits): a bar at the top of the page holding the three buttons. */
export function mountAddressBar(doc, storage, onChange = () => {}) {
  const bar = doc.createElement("div");
  bar.className = "top-bar";
  const switcher = addressSwitch(doc, {
    current: readForm(storage),
    onChange: (id) => { saveForm(storage, id); switcher.set(id); onChange(id); },
  });
  bar.appendChild(switcher.el);
  doc.body.insertBefore(bar, doc.body.firstChild);
  return switcher;
}
