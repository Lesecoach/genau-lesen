// Lehrkraftbereich: PIN, Kinder, Texte, Ergebnisse, Einstellungen.
import { h, ICON } from "./ui.js";
import { ANIMALS, animalSVG, animalName } from "./animals.js";
import { db, save, resetAll, uid, hashPin } from "./store.js";
import * as az from "./azure.js";
import { MODELS, testClaude, describeError } from "./coach.js";
import { tokenize } from "./eval.js";

const root = document.getElementById("teacher");
let onCloseCb = null;
let tab = "kinder";
let unlocked = false;

export function openTeacher(onClose) {
  onCloseCb = onClose;
  az.stopSpeaking();
  root.hidden = false;
  unlocked = false;
  if (!db().pinHash) pinScreen("set"); else pinScreen("check");
}
function close() {
  root.hidden = true; root.textContent = "";
  unlocked = false;
  onCloseCb && onCloseCb();
}

function head(withTabs) {
  const top = h("div", { class: "t-head" },
    h("h1", { html: ICON.lock + "<span>Lehrkraftbereich</span>" }),
    h("button", { class: "tbtn soft", onclick: close, html: ICON.back + "<span>Zum Kinderbereich</span>" }));
  if (!withTabs) return [top];
  const tabs = h("div", { class: "tabs", role: "tablist" });
  [["kinder", "Kinder"], ["texte", "Texte"], ["ergebnisse", "Ergebnisse"], ["einstellungen", "Einstellungen"]].forEach(([id, label]) => {
    tabs.append(h("button", { class: "tab" + (tab === id ? " on" : ""), role: "tab", onclick: () => { tab = id; draw(); } }, label));
  });
  return [top, tabs];
}

// ---------- PIN ----------
function pinScreen(mode, firstPin = "") {
  // mode: set | confirm | check | change-old
  root.textContent = "";
  let pin = "";
  const titles = {
    set: ["PIN festlegen", "Lege eine vierstellige PIN für den Lehrkraftbereich fest."],
    confirm: ["PIN bestätigen", "Gib die PIN noch einmal ein."],
    check: ["PIN eingeben", ""],
  };
  const [title, sub] = titles[mode];
  const dots = h("div", { class: "pin-dots" }, ...[0, 1, 2, 3].map(() => h("span")));
  const err = h("div", { class: "err" });
  const update = () => [...dots.children].forEach((d, i) => d.classList.toggle("on", i < pin.length));
  const press = async (k) => {
    if (k === "del") pin = pin.slice(0, -1);
    else if (pin.length < 4) pin += k;
    update();
    if (pin.length < 4) return;
    if (mode === "set") return pinScreen("confirm", pin);
    if (mode === "confirm") {
      if (pin !== firstPin) { pinScreen("set"); root.querySelector(".err").textContent = "Die beiden PINs stimmen nicht überein. Bitte neu festlegen."; return; }
      db().pinHash = await hashPin(pin); save();
      unlocked = true; draw(); return;
    }
    if (mode === "check") {
      if ((await hashPin(pin)) === db().pinHash) { unlocked = true; draw(); }
      else { pin = ""; update(); err.textContent = "Falsche PIN."; }
    }
  };
  const pad = h("div", { class: "pin-pad" });
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].forEach((k) => {
    if (!k) pad.append(h("button", { class: "blank", tabindex: "-1" }));
    else pad.append(h("button", { onclick: () => press(k), "aria-label": k === "del" ? "Löschen" : k, html: k === "del" ? ICON.back : "" }, k === "del" ? "" : k));
  });
  const box = h("div", { class: "pin" }, h("h2", {}, title), sub ? h("p", { class: "hint" }, sub) : "", dots, err, pad);
  if (mode === "check") box.append(h("button", { class: "linkbtn", onclick: confirmReset }, "PIN vergessen? App zurücksetzen"));
  root.append(...head(false), h("div", { class: "t-body" }, box));
}

function confirmReset() {
  const m = document.getElementById("modal");
  m.textContent = "";
  m.append(h("div", { class: "modal-card" },
    h("h2", { style: "margin-top:0" }, "App zurücksetzen?"),
    h("p", {}, "Dabei werden alle Daten auf diesem Gerät gelöscht: PIN, Tiere, Texte, Ergebnisse und Einstellungen (auch die Zugangsschlüssel). Das kann nicht rückgängig gemacht werden."),
    h("div", { class: "row" },
      h("button", { class: "tbtn soft", onclick: () => { m.hidden = true; } }, "Abbrechen"),
      h("button", { class: "tbtn danger", onclick: () => { resetAll(); m.hidden = true; root.hidden = true; location.reload(); } }, "Alles löschen"))));
  m.hidden = false;
}

// ---------- Rahmen ----------
function draw() {
  if (!unlocked) return pinScreen(db().pinHash ? "check" : "set");
  root.textContent = "";
  const body = h("div", { class: "t-body" });
  const wrap = h("div", { class: "t-wrap" });
  body.append(wrap);
  root.append(...head(true), body);
  ({ kinder: drawKinder, texte: drawTexte, ergebnisse: drawErgebnisse, einstellungen: drawEinstellungen })[tab](wrap);
}

// ---------- Kinder ----------
function drawKinder(wrap) {
  const d = db();
  const grid = h("div", { class: "t-animals" });
  ANIMALS.forEach((a) => {
    const on = d.animals.includes(a.id);
    const open = (d.assignments[a.id] || []).filter((x) => !x.done).length;
    const tile = h("div", { class: "t-animal " + (on ? "on" : "off") },
      h("div", { html: animalSVG(a.id) }), h("strong", {}, a.name),
      on ? h("span", { class: "badge" }, open === 1 ? "1 offener Text" : open + " offene Texte") : h("span", { class: "badge" }, "+ anlegen"));
    if (on) {
      tile.append(h("button", { class: "iconbtn danger", "aria-label": a.name + " löschen", html: ICON.trash, onclick: (e) => { e.stopPropagation(); removeAnimal(a.id); } }));
    } else {
      tile.addEventListener("click", () => { d.animals.push(a.id); save(); draw(); });
    }
    grid.append(tile);
  });
  wrap.append(h("div", { class: "card" },
    h("h2", {}, "Kinder als Tier anlegen"),
    h("p", { class: "hint" }, "Tippe auf ein Tier, um es anzulegen. Jedes Tier gibt es nur einmal; es werden keine Namen gespeichert. Merke dir, welches Kind welches Tier hat."),
    h("div", { style: "height:12px" }), grid));
}
function removeAnimal(id) {
  const d = db();
  const n = d.results.filter((r) => r.animal === id).length;
  if (!confirm(animalName(id) + " löschen? Zuweisungen" + (n ? " und " + n + " gespeicherte Ergebnisse" : "") + " werden ebenfalls gelöscht.")) return;
  d.animals = d.animals.filter((a) => a !== id);
  delete d.assignments[id];
  d.results = d.results.filter((r) => r.animal !== id);
  save(); draw();
}

// ---------- Texte ----------
let editing = null; // {id?, title, body}
let assignFor = null;
const SAMPLE = { title: "Der kleine Fuchs", body: "Der kleine Fuchs läuft über die Wiese. Er sucht seine Freunde.\n\nAm Bach trinkt er kühles Wasser. Dann hört er ein Geräusch im Wald. Es ist der Igel. Zusammen spielen sie bis zum Abend." };

function drawTexte(wrap) {
  const d = db();
  // Editor
  if (editing) {
    const title = h("input", { type: "text", value: editing.title || "", placeholder: "z. B. Der kleine Fuchs" });
    const body = h("textarea", { placeholder: "Lesetext hier einfügen …" });
    body.value = editing.body || "";
    const status = h("div", { class: "status" });
    const count = h("p", { class: "hint" });
    const upd = () => { count.textContent = tokenize(body.value).length + " Wörter. Leerzeile = neuer Absatz."; };
    body.addEventListener("input", upd); upd();
    const file = h("input", { type: "file", accept: ".docx,.pdf,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain", style: "display:none" });
    file.addEventListener("change", async () => {
      const f = file.files[0]; if (!f) return;
      status.className = "status"; status.textContent = "Lese Datei …";
      try {
        const text = await readFile(f);
        body.value = text; upd();
        if (!title.value) title.value = f.name.replace(/\.[^.]+$/, "");
        status.className = "status ok"; status.textContent = "Text übernommen. Bitte kurz prüfen.";
      } catch (e) {
        status.className = "status err"; status.textContent = e.message || "Datei konnte nicht gelesen werden.";
      }
      file.value = "";
    });
    wrap.append(h("div", { class: "card" },
      h("h2", {}, editing.id ? "Text bearbeiten" : "Neuer Text"),
      h("label", {}, "Titel"), title,
      h("label", {}, "Lesetext"), body, count,
      h("div", { class: "rowbtns" },
        h("button", { class: "tbtn soft", onclick: () => file.click(), html: ICON.file + "<span>Datei hochladen (Word, PDF, TXT)</span>" }),
        !editing.id ? h("button", { class: "tbtn soft", onclick: () => { title.value = SAMPLE.title; body.value = SAMPLE.body; upd(); } }, "Beispieltext einfügen") : ""),
      file, status,
      h("div", { class: "rowbtns" },
        h("button", { class: "tbtn", onclick: () => {
          const t = title.value.trim(), b = body.value.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
          if (!t || !tokenize(b).length) { status.className = "status err"; status.textContent = "Bitte Titel und Text eingeben."; return; }
          if (editing.id) { const x = d.texts.find((x) => x.id === editing.id); x.title = t; x.body = b; }
          else d.texts.push({ id: uid(), title: t, body: b, created: new Date().toISOString() });
          save(); editing = null; draw();
        }, html: ICON.check + "<span>Speichern</span>" }),
        h("button", { class: "tbtn soft", onclick: () => { editing = null; draw(); } }, "Abbrechen"))));
    return;
  }

  // Liste
  const list = h("ul", { class: "list" });
  if (!d.texts.length) list.append(h("li", {}, h("span", { class: "sub" }, "Noch keine Texte.")));
  d.texts.forEach((t) => {
    list.append(h("li", {},
      h("div", { class: "grow" }, h("strong", {}, t.title), h("div", { class: "sub" }, tokenize(t.body).length + " Wörter · " + t.body.slice(0, 70).replace(/\s+/g, " ") + "…")),
      h("button", { class: "iconbtn", "aria-label": "Bearbeiten", html: ICON.file, onclick: () => { editing = { ...t }; draw(); } }),
      h("button", { class: "iconbtn danger", "aria-label": "Löschen", html: ICON.trash, onclick: () => {
        if (!confirm("„" + t.title + "“ löschen? Zuweisungen werden entfernt, gespeicherte Ergebnisse bleiben.")) return;
        d.texts = d.texts.filter((x) => x.id !== t.id);
        Object.keys(d.assignments).forEach((a) => { d.assignments[a] = d.assignments[a].filter((x) => x.textId !== t.id); });
        save(); draw();
      } })));
  });
  wrap.append(h("div", { class: "card" },
    h("h2", {}, "Lesetexte"), list,
    h("div", { class: "rowbtns" }, h("button", { class: "tbtn", onclick: () => { editing = { title: "", body: "" }; draw(); }, html: ICON.plus + "<span>Neuer Text</span>" }))));

  // Zuweisen
  const card = h("div", { class: "card" }, h("h2", {}, "Texte zuweisen"));
  if (!d.animals.length) { card.append(h("p", { class: "hint" }, "Lege zuerst unter „Kinder“ ein Tier an.")); wrap.append(card); return; }
  if (!assignFor || !d.animals.includes(assignFor)) assignFor = d.animals[0];
  const chips = h("div", { class: "chips" });
  ANIMALS.filter((a) => d.animals.includes(a.id)).forEach((a) => {
    chips.append(h("button", { class: "chip" + (assignFor === a.id ? " on" : ""), onclick: () => { assignFor = a.id; draw(); }, html: animalSVG(a.id, { label: false }) + "<span>" + a.name + "</span>" }));
  });
  card.append(h("p", { class: "hint" }, "Die Texte werden in dieser Reihenfolge gelesen. Das Kind bekommt immer den ersten offenen Text."), chips);
  const arr = d.assignments[assignFor] = d.assignments[assignFor] || [];
  const al = h("ul", { class: "list", style: "margin-top:10px" });
  if (!arr.length) al.append(h("li", {}, h("span", { class: "sub" }, "Noch kein Text zugewiesen.")));
  arr.forEach((a, i) => {
    const t = d.texts.find((x) => x.id === a.textId);
    if (!t) return;
    al.append(h("li", {},
      h("span", { class: "badge" + (a.done ? " done" : "") }, a.done ? "erledigt" : "offen"),
      h("div", { class: "grow" }, t.title),
      a.done ? h("button", { class: "tbtn soft", onclick: () => { a.done = false; save(); draw(); } }, "wieder öffnen") : "",
      h("button", { class: "iconbtn", "aria-label": "nach oben", html: ICON.up, disabled: i === 0, onclick: () => { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); save(); draw(); } }),
      h("button", { class: "iconbtn", "aria-label": "nach unten", html: ICON.down, disabled: i === arr.length - 1, onclick: () => { arr.splice(i + 1, 0, arr.splice(i, 1)[0]); save(); draw(); } }),
      h("button", { class: "iconbtn danger", "aria-label": "Zuweisung entfernen", html: ICON.close, onclick: () => { arr.splice(i, 1); save(); draw(); } })));
  });
  card.append(al);
  const sel = h("select", {}, h("option", { value: "" }, "Text auswählen …"), ...d.texts.map((t) => h("option", { value: t.id }, t.title)));
  card.append(h("div", { class: "rowbtns", style: "align-items:center" }, h("div", { style: "flex:1;min-width:200px" }, sel),
    h("button", { class: "tbtn", onclick: () => { if (!sel.value) return; arr.push({ textId: sel.value, done: false }); save(); draw(); }, html: ICON.plus + "<span>Zuweisen</span>" })));
  wrap.append(card);
}

async function readFile(f) {
  const name = f.name.toLowerCase();
  if (name.endsWith(".txt")) return (await f.text()).trim();
  if (name.endsWith(".docx")) {
    await loadScript("vendor/mammoth.browser.min.js");
    const r = await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
    return r.value.replace(/\n{3,}/g, "\n\n").trim();
  }
  if (name.endsWith(".pdf")) {
    const pdfjs = await import("../vendor/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    let out = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      c.items.forEach((it) => { out += it.str + (it.hasEOL ? "\n" : ""); });
      out += "\n\n";
    }
    return out.replace(/-\n(?=\p{Ll})/gu, "").replace(/([^\n])\n(?!\n)/g, "$1 ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  }
  if (name.endsWith(".doc")) throw new Error("Alte Word-Dateien (.doc) gehen nicht. Bitte in Word als .docx speichern.");
  throw new Error("Bitte eine Word-Datei (.docx), PDF oder Textdatei wählen.");
}
const loaded = {};
function loadScript(src) {
  if (loaded[src]) return loaded[src];
  return (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Konnte " + src + " nicht laden."));
    document.head.append(s);
  }));
}

// ---------- Ergebnisse ----------
let resultFor = null, openResult = null;
function drawErgebnisse(wrap) {
  const d = db();
  if (openResult) {
    const r = d.results.find((x) => x.id === openResult);
    if (!r) { openResult = null; return drawErgebnisse(wrap); }
    wrap.append(h("div", { class: "card" },
      h("div", { class: "rowbtns", style: "margin-top:0" },
        h("button", { class: "tbtn soft", onclick: () => { openResult = null; draw(); }, html: ICON.back + "<span>Zurück</span>" })),
      h("h2", { style: "margin-top:14px" }, animalName(r.animal) + " · " + r.title),
      h("p", { class: "hint" }, new Date(r.date).toLocaleString("de-DE") + " · Übersicht erstellt von: " + (r.overviewBy === "Claude" ? "Lesecoach (Claude)" : "App (ohne Claude)")),
      h("div", { class: "overview" }, r.overview),
      h("div", { class: "rowbtns" }, h("button", { class: "tbtn danger", onclick: () => {
        if (!confirm("Diese Übersicht löschen?")) return;
        d.results = d.results.filter((x) => x.id !== r.id); save(); openResult = null; draw();
      }, html: ICON.trash + "<span>Löschen</span>" }))));
    return;
  }
  const ids = ANIMALS.map((a) => a.id).filter((id) => d.animals.includes(id) || d.results.some((r) => r.animal === id));
  if (!ids.length) { wrap.append(h("div", { class: "card" }, h("p", { class: "hint" }, "Noch keine Ergebnisse."))); return; }
  if (!resultFor || !ids.includes(resultFor)) resultFor = ids[0];
  const chips = h("div", { class: "chips" });
  ids.forEach((id) => chips.append(h("button", { class: "chip" + (resultFor === id ? " on" : ""), onclick: () => { resultFor = id; draw(); }, html: animalSVG(id, { label: false }) + "<span>" + animalName(id) + "</span>" })));
  const list = h("ul", { class: "list", style: "margin-top:10px" });
  const rs = d.results.filter((r) => r.animal === resultFor);
  if (!rs.length) list.append(h("li", {}, h("span", { class: "sub" }, "Noch keine abgeschlossene Übung.")));
  rs.forEach((r) => list.append(h("li", { style: "cursor:pointer", onclick: () => { openResult = r.id; draw(); } },
    h("div", { class: "grow" }, h("strong", {}, r.title), h("div", { class: "sub" }, new Date(r.date).toLocaleString("de-DE"))),
    h("span", { class: "iconbtn", html: ICON.next }))));
  wrap.append(h("div", { class: "card" }, h("h2", {}, "Abgeschlossene Übungen"), chips, list));
}

// ---------- Einstellungen ----------
const REGIONS = ["westeurope", "germanywestcentral", "northeurope", "swedencentral", "francecentral", "switzerlandnorth"];

function drawEinstellungen(wrap) {
  const s = db().settings;
  const f = {
    azureKey: h("input", { type: "password", value: s.azureKey, autocomplete: "off", autocapitalize: "off", spellcheck: "false" }),
    azureRegion: h("select", {}, ...REGIONS.map((r) => h("option", { value: r, selected: s.azureRegion === r }, r))),
    claudeKey: h("input", { type: "password", value: s.claudeKey, autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "sk-ant-…" }),
    model: h("select", {}, ...MODELS.map((m) => h("option", { value: m.id, selected: s.model === m.id }, m.label))),
    voice: { value: s.voice },
    tapMarks: h("input", { type: "checkbox", checked: s.tapMarks !== false, style: "width:24px;height:24px;vertical-align:middle;margin-right:8px" }),
    rate: h("input", { type: "number", min: "0.6", max: "1.2", step: "0.05", value: s.rate, inputmode: "decimal" }),
    thLow: h("input", { type: "number", min: "0", max: "100", value: s.thLow, inputmode: "numeric" }),
    thHigh: h("input", { type: "number", min: "0", max: "100", value: s.thHigh, inputmode: "numeric" }),
  };
  const status = h("div", { class: "status" });
  const read = () => ({
    azureKey: f.azureKey.value.trim(), azureRegion: f.azureRegion.value, claudeKey: f.claudeKey.value.trim(), model: f.model.value,
    voice: f.voice.value, tapMarks: f.tapMarks.checked, rate: Math.min(1.2, Math.max(0.6, parseFloat(f.rate.value) || 0.85)),
    thLow: Math.min(100, Math.max(0, parseInt(f.thLow.value, 10) || 50)), thHigh: Math.min(100, Math.max(0, parseInt(f.thHigh.value, 10) || 70)),
  });
  const store = () => {
    const v = read();
    if (v.thLow > v.thHigh) { status.className = "status err"; status.textContent = "Die untere Schwelle muss kleiner sein als die obere."; return false; }
    Object.assign(s, v); save(); az.configure(s); return true;
  };
  wrap.append(h("div", { class: "card" },
    h("h2", {}, "Zugänge"),
    h("p", { class: "hint" }, "Die Schlüssel bleiben nur auf diesem Gerät gespeichert. Jedes Gerät wird einmal eingerichtet."),
    h("div", { class: "grid2" },
      h("div", {}, h("label", {}, "Azure-Speech-Schlüssel"), f.azureKey),
      h("div", {}, h("label", {}, "Azure-Region"), f.azureRegion)),
    h("label", {}, "Claude-API-Schlüssel"), f.claudeKey,
    h("label", {}, "Sprachmodell"), f.model,
    h("div", { class: "rowbtns" },
      h("button", { class: "tbtn", onclick: async () => {
        if (!store()) return;
        az.unlockAudio();
        status.className = "status"; status.textContent = "Teste Azure …";
        const out = [];
        try { await testAzure(); out.push("Azure: verbunden"); } catch (e) { out.push("Azure: " + az.explain(e)); }
        if (s.model === "ohne") out.push("Claude: ausgeschaltet (feste Sätze)");
        else if (!s.claudeKey) out.push("Claude: Schlüssel fehlt");
        else {
          status.textContent = out.join(" · ") + " · Teste Claude …";
          try { await testClaude(s); out.push("Claude: verbunden"); } catch (e) { out.push("Claude: " + describeError(e)); }
        }
        const ok = out.every((x) => /verbunden|ausgeschaltet/.test(x));
        status.className = "status " + (ok ? "ok" : "err"); status.textContent = out.join(" · ");
      }, html: ICON.check + "<span>Speichern &amp; Verbindung testen</span>" }))),
    status);

  wrap.append(voiceCard(s, f, store));

  const st2 = h("div", { class: "status" });
  wrap.append(h("div", { class: "card" },
    h("h2", {}, "Sprache und Auswertung"),
    h("label", {}, "Sprechgeschwindigkeit Coach (0,6–1,2)"), f.rate,
    h("p", { class: "hint" }, "Das Aussprachevorbild wird immer langsamer (0,7) gesprochen."),
    h("label", {}, f.tapMarks, "Gelb markierte Wörter auf der Rückmeldeseite antippbar (Wort langsam anhören)"),
    h("p", { class: "hint" }, "Hinweis: Systemprompt v8 sieht vor, die richtige Aussprache auf der Rückmeldeseite noch nicht vorzuspielen. Ausschalten, um dem Systemprompt genau zu folgen."),
    h("div", { class: "grid2" },
      h("div", {}, h("label", {}, "„falsch ausgesprochen“ unter"), f.thLow),
      h("div", {}, h("label", {}, "„korrekt“ ab"), f.thHigh)),
    h("p", { class: "hint" }, "Dazwischen: „nicht sicher beurteilbar“ – keine Markierung. Startwerte laut Systemprompt: 50 und 70."),
    h("div", { class: "rowbtns" },
      h("button", { class: "tbtn", onclick: () => { if (store()) { st2.className = "status ok"; st2.textContent = "Gespeichert."; } }, html: ICON.check + "<span>Speichern</span>" }),
    ),
    st2));

  wrap.append(h("div", { class: "card" },
    h("h2", {}, "PIN und Daten"),
    h("div", { class: "rowbtns" },
      h("button", { class: "tbtn soft", onclick: () => { unlocked = false; pinScreen("set"); } }, "PIN ändern"),
      h("button", { class: "tbtn danger", onclick: confirmReset }, "App zurücksetzen")),
    h("p", { class: "hint" }, "„App zurücksetzen“ löscht alle Daten auf diesem Gerät."),
    h("p", { class: "hint" }, "Technik-Test (Einzelauswertung mit Azure-Rohdaten): ", h("a", { href: "test.html", target: "_blank" }, "test.html"))));
}

// ---------- Stimmenauswahl ----------
let azureVoices = null, azureVoicesError = "", azureVoicesFor = "";
const PREFERRED = ["Seraphina", "Florian", "Katja", "Amala", "Conrad", "Killian", "Louisa", "Gisela"];
function voiceRank(v) {
  let r = 100;
  const i = PREFERRED.findIndex((n) => v.label.includes(n) || v.name.includes(n));
  if (i >= 0) r = i * 3;
  if (v.hd) r -= 2;
  if (v.multi) r -= 1;
  return r;
}
function voiceCard(s, f, store) {
  const sample = h("input", { type: "text", value: "Hallo, ich bin dein Lesecoach. Lies mir den Text laut vor." });
  const status = h("div", { class: "status" });
  const current = h("p", { style: "margin:4px 0 0" });
  const listAz = h("ul", { class: "list" });
  const listWeb = h("ul", { class: "list" });
  const nameOf = (v) => {
    if (v === "web:auto") return "Gerätestimme automatisch";
    if (v.startsWith("web:")) return "Gerätestimme " + v.slice(4);
    const a = (azureVoices || []).find((x) => x.name === v);
    return "Azure: " + (a ? a.label : v.replace(/^de-DE-/, "").replace(/Neural$/, ""));
  };
  const showCurrent = () => { current.textContent = "Ausgewählt: " + nameOf(s.voice); };
  const choose = (v) => { f.voice.value = v; if (store()) { showCurrent(); fill(); status.className = "status ok"; status.textContent = "Stimme gespeichert."; } };
  const play = async (v, btn) => {
    az.unlockAudio(); btn.disabled = true; status.className = "status"; status.textContent = "";
    try { await az.previewVoice(v, sample.value || "Hallo", s.rate); await az.previewVoice(v, "Freunde", 0.7); }
    catch (e) { status.className = "status err"; status.textContent = "Anhören nicht möglich: " + az.explain(e); }
    btn.disabled = false;
  };
  const row = (v, label, badges) => {
    const on = s.voice === v;
    const pb = h("button", { class: "iconbtn", "aria-label": "Anhören", html: ICON.play });
    pb.onclick = () => play(v, pb);
    return h("li", {}, pb,
      h("div", { class: "grow" }, h("strong", {}, label), badges.length ? h("div", { class: "sub" }, badges.join(" · ")) : ""),
      on ? h("span", { class: "badge done" }, "✓ ausgewählt") : h("button", { class: "tbtn soft", onclick: () => choose(v) }, "Auswählen"));
  };
  const fill = () => {
    listAz.textContent = ""; listWeb.textContent = "";
    if (!s.azureKey) listAz.append(h("li", {}, h("span", { class: "sub" }, "Für Azure-Stimmen oben den Azure-Schlüssel eintragen und speichern.")));
    else if (azureVoicesError) listAz.append(h("li", {}, h("span", { class: "sub" }, "Stimmen konnten nicht geladen werden: " + azureVoicesError)));
    else if (!azureVoices) listAz.append(h("li", {}, h("span", { class: "sub" }, "Lade Azure-Stimmen …")));
    else [...azureVoices].sort((a, b) => voiceRank(a) - voiceRank(b) || a.label.localeCompare(b.label)).forEach((v) => {
      const badges = [v.child ? "Kinderstimme" : v.female ? "weiblich" : v.male ? "männlich" : ""].filter(Boolean);
      if (v.hd) badges.push("HD – besonders natürlich");
      if (v.multi) badges.push("sehr natürlich");
      listAz.append(row(v.name, v.label, badges));
    });
    listWeb.append(row("web:auto", "Gerätestimme Deutsch – automatisch", ["Web Speech API, ohne Azure"]));
    az.deviceVoices().forEach((v) => listWeb.append(row("web:" + v.name, v.name, [v.lang])));
  };
  const load = () => {
    const key = s.azureKey + "|" + s.azureRegion;
    if (!s.azureKey || (azureVoicesFor === key && (azureVoices || azureVoicesError))) return;
    azureVoicesFor = key; azureVoices = null; azureVoicesError = "";
    az.listAzureVoices().then((v) => { azureVoices = v; }, (e) => { azureVoicesError = az.explain(e); }).then(() => { showCurrent(); fill(); });
  };
  showCurrent(); fill(); load();
  return h("div", { class: "card" },
    h("h2", {}, "Stimme des Lesecoachs"), current,
    h("label", {}, "Probesatz"), sample,
    h("p", { class: "hint" }, "▶ spielt den Probesatz und danach das Wort „Freunde“ als langsames Aussprachevorbild."),
    h("h3", {}, "Azure-Stimmen"), listAz,
    h("h3", {}, "Gerätestimmen"), listWeb,
    h("p", { class: "hint" }, "Bessere Gerätestimmen fürs iPad: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Deutsch, z. B. „Anna (Erweitert)“ laden."),
    status);
}

function testAzure() {
  return az.testConnection("Die Verbindung steht.");
}
