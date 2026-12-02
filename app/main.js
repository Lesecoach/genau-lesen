// Kinderbereich: Tier wählen, Begrüßung, Lesen, Rückmeldung, Wörter üben, Abschluss.
import { h, ICON, iconBtn } from "./ui.js";
import { ANIMALS, animalSVG, animalName } from "./animals.js";
import { db, save, openTexts, markDone, uid } from "./store.js";
import * as az from "./azure.js";
import { askCoach, askOverview, fallbackCoach, fallbackOverview, usesClaude, describeError } from "./coach.js";
import { tokenize, wordResults, ruleMarks, practiceTarget } from "./eval.js";
import { openTeacher } from "./teacher.js";

const $ = (id) => document.getElementById(id);
const screen = $("screen"), actions = $("actions");

const STEP_OF = { begruessung: 0, kein_text: 0, lesen: 1, aufnahme: 1, warten: 1, rueckmeldung: 2, ueben: 3, nach_ueben: 3, auswahl: 3, abschluss: 4 };
const STEP_ICONS = [ICON.sGreet, ICON.sRead, ICON.sLook, ICON.sPractice, ICON.sDone];
const STEP_NAMES = ["Begrüßung", "Lesen", "Rückmeldung", "Wörter üben", "Fertig"];

let S = null; // laufende Übung

function settings() { return db().settings; }
function applySettings() { az.configure(settings()); }

// ---------- Kopfzeile ----------
function renderTop() {
  $("who").innerHTML = S ? animalSVG(S.animal) : "";
  const p = $("progress");
  p.textContent = "";
  if (!S || S.step === "kein_text") return;
  const cur = STEP_OF[S.step] ?? 0;
  const steps = h("div", { class: "steps", role: "list", "aria-label": "Schritte der Übung" });
  STEP_ICONS.forEach((ic, i) => {
    if (i) steps.append(h("div", { class: "step-line" + (i <= cur ? " done" : "") }));
    steps.append(h("div", { class: "step" + (i < cur ? " done" : i === cur ? " now" : ""), role: "listitem", "aria-label": STEP_NAMES[i], html: ic }));
  });
  p.append(steps);
  const passes = h("div", { class: "passes", "aria-label": "Durchgang " + S.pass });
  const total = Math.max(3, S.pass);
  for (let i = 1; i <= total; i++) {
    passes.append(h("span", { class: "pass" + (i > 3 ? " extra" : "") + (i < S.pass ? " done" : i === S.pass ? " now" : "") }));
  }
  p.append(passes);
}
$("lockBtn").innerHTML = ICON.lock;
$("lockBtn").addEventListener("click", () => {
  openTeacher(() => { applySettings(); if (!S) renderHome(); });
});

// ---------- Coach ----------
let coachEl = null;
function coachBox() {
  const bubble = h("div", { class: "coach-bubble", "aria-live": "polite" }, S.coachText || "");
  const replay = h("button", { class: "round", "aria-label": "Nochmal anhören", html: ICON.speaker, onclick: () => { az.unlockAudio(); speakCoach(); } });
  const talk = h("button", { class: "round", "aria-label": "Etwas sagen", html: ICON.bubble, onclick: childSpeaks });
  const busy = ["aufnahme", "warten"].includes(S.step) || S.busy;
  replay.disabled = !S.coachText || busy;
  talk.disabled = busy || S.step === "kein_text";
  coachEl = { bubble, talk, replay };
  return h("div", { class: "coach" }, h("div", { class: "coach-face", html: ICON.sRead }), bubble, h("div", { class: "coach-tools" }, replay, talk));
}
function setCoach(text) {
  S.coachText = text;
  if (coachEl) { coachEl.bubble.textContent = text; coachEl.bubble.classList.remove("thinking"); coachEl.replay.disabled = !text; }
}
async function speakCoach() { if (S && S.coachText) await az.speak(S.coachText, settings().rate); }
async function say(text) { setCoach(text); await speakCoach(); }

// Ereignis an den Coach (Claude oder feste Sätze)
async function coachEvent(event, hints = {}) {
  const st = settings();
  const ev = {
    ...event,
    zustand: { schritt: S.step, durchgang: S.pass, freiwillig: S.pass > 3, max_regulaere_durchgaenge: 3, max_durchgaenge: 5, ...(event.zustand || {}) },
  };
  if (S.pending.length) { ev.seit_letzter_antwort = S.pending; S.pending = []; }
  let r = null;
  if (usesClaude(st)) {
    for (let tryNo = 0; tryNo < 2 && !r; tryNo++) {
      try {
        r = await askCoach(st, S.history, ev, S.words.length);
      } catch (e) {
        S.protocol.ausfaelle.push(describeError(e));
        if (tryNo === 0) { setCoach("Einen Moment, bitte. Versuch es gleich noch einmal."); speakCoach(); }
      }
    }
  }
  if (!r) r = fallbackCoach({ ...ev, ...hints });
  if (r.lehrkraft_notiz) S.protocol.notizen.push("Durchgang " + S.pass + ": " + r.lehrkraft_notiz);
  return r;
}

// ---------- Startseite ----------
function renderHome() {
  S = null;
  az.stopSpeaking();
  renderTop();
  screen.textContent = ""; actions.textContent = "";
  const animals = db().animals;
  if (!animals.length) {
    screen.append(h("div", { class: "empty-hint" },
      h("div", { class: "big-ic", html: ICON.lock }),
      h("p", {}, "Hier gibt es noch keine Tiere."),
      h("p", { class: "note" }, "Lehrkräfte: Tippe oben rechts auf das Schloss, um die App einzurichten.")));
    return;
  }
  const grid = h("div", { class: "animal-grid" });
  ANIMALS.filter((a) => animals.includes(a.id)).forEach((a) => {
    grid.append(h("button", { class: "animal-tile", "aria-label": a.name, html: animalSVG(a.id), onclick: () => { az.unlockAudio(); selectAnimal(a.id); } }));
  });
  screen.append(grid);
}

// ---------- Übung ----------
function newSession(animal, text) {
  return {
    animal, text, words: text ? tokenize(text.body) : [], step: "begruessung", pass: 1,
    history: [], pending: [], coachText: "", marks: [], busy: false,
    practice: null, recorder: null,
    protocol: text ? {
      tier: animal, titel: text.title, datum: new Date().toLocaleString("de-DE"),
      durchgaenge: [], aeusserungen: [], notizen: [], ausfaelle: [],
    } : null,
  };
}

async function selectAnimal(id) {
  applySettings();
  const open = openTexts(id);
  S = newSession(id, open[0] || null);
  if (!open.length) {
    S.step = "kein_text";
    S.protocol = { durchgaenge: [], aeusserungen: [], notizen: [], ausfaelle: [] };
    render();
    const r = await coachEvent({ ereignis: "kein_text", tier: animalName(id) });
    await say(r.sprechen);
    return;
  }
  S.step = "begruessung";
  render(true);
  const r = await coachEvent({
    ereignis: "start", tier: animalName(id), titel: S.text.title,
    lesetext: S.words.map((w) => ({ position: w.pos, wort: w.text })),
  });
  await say(r.sprechen);
}

// Zeichnet den aktuellen Schritt
function render(thinking = false) {
  renderTop();
  screen.textContent = ""; actions.textContent = "";
  if (!S) return renderHome();
  const coach = coachBox();
  if (thinking) { coachEl.bubble.classList.add("thinking"); coachEl.bubble.append(h("span", { class: "dots", style: "display:inline-flex;gap:8px" }, h("span"), h("span"), h("span"))); }
  screen.append(coach);

  switch (S.step) {
    case "kein_text":
      screen.append(finishView());
      actions.append(iconBtn(ICON.home, "Zurück", renderHome, "soft"));
      break;
    case "begruessung":
    case "lesen":
      screen.append(readingView([]));
      actions.append(iconBtn(ICON.mic, "Starten", startReading));
      break;
    case "aufnahme":
      screen.append(h("div", { class: "rec-indicator" }, h("span", { class: "rec-dot" }), h("span", { html: ICON.mic, style: "width:28px;height:28px;display:block" })));
      screen.append(readingView([]));
      actions.append(iconBtn(ICON.stop, "Fertig gelesen", stopReading, "stop"));
      break;
    case "warten":
      screen.textContent = "";
      screen.append(h("div", { class: "wait", role: "status", "aria-label": "Einen Moment" },
        h("div", { class: "who-big", html: animalSVG(S.animal) }),
        h("div", { class: "dots" }, h("span"), h("span"), h("span"))));
      break;
    case "rueckmeldung":
      screen.append(readingView(S.marks));
      actions.append(iconBtn(ICON.next, "Weiter", afterFeedback));
      break;
    case "ueben":
      screen.append(practiceView());
      actions.append(iconBtn(ICON.next, "Weiter", skipItem, "soft"));
      break;
    case "nach_ueben":
      screen.append(readingView([], true));
      actions.append(iconBtn(ICON.next, "Weiter", nextPass));
      break;
    case "auswahl":
      screen.append(readingView([], true));
      actions.append(iconBtn(ICON.again, "Nochmal lesen", voluntaryPass), iconBtn(ICON.check, "Fertig", () => toFinish("fertig"), "soft"));
      break;
    case "abschluss":
      screen.append(finishView());
      if (S.nextText) actions.append(iconBtn(ICON.play, "Neuer Text", () => selectAnimal(S.animal)));
      actions.append(iconBtn(ICON.home, "Fertig", renderHome, S.nextText ? "soft" : ""));
      break;
  }
}

// Gelbe Markierung, auf Wunsch antippbar: spielt das Wort (bzw. den Satzteil) als Vorbild ab.
function markEl(tag, attrs, mark, tappable, text) {
  if (!tappable) return h(tag, attrs, text || "");
  const target = practiceTarget(mark, S.words);
  return h(tag, { ...attrs, role: "button", tabindex: "0", onclick: () => {
    az.unlockAudio();
    S.protocol.tapsRueckmeldung = (S.protocol.tapsRueckmeldung || 0) + 1;
    const pass = S.protocol.durchgaenge[S.protocol.durchgaenge.length - 1];
    if (pass) { pass.vorbild_rueckmeldeseite = pass.vorbild_rueckmeldeseite || {}; pass.vorbild_rueckmeldeseite[target] = (pass.vorbild_rueckmeldeseite[target] || 0) + 1; }
    S.pending.push({ ereignis: "vorbild_angetippt", position: mark.position, ort: "rueckmeldung" });
    az.speak(target, 0.7);
  } }, text || "");
}

function readingView(marks, dim = false) {
  const tappable = S.step === "rueckmeldung" && settings().tapMarks !== false;
  const byPos = {}, gaps = new Set();
  marks.forEach((m) => { if (m.typ === "hinzugefuegt") gaps.add(m.position); else byPos[m.position] = m.typ; });
  const box = h("div", { class: "reading" + (dim ? " dim" : ""), lang: "de" });
  let p = null, para = -1;
  S.words.forEach((w) => {
    if (w.para !== para) { p = h("p"); box.append(p); para = w.para; }
    if (gaps.has(w.pos)) p.append(markEl("span", { class: "ins" + (tappable ? " tap" : ""), "aria-label": "Satzteil anhören" }, { position: w.pos, typ: "hinzugefuegt" }, tappable));
    const m = byPos[w.pos];
    const cls = "w" + (m === "falsch_gelesen" ? " m-falsch" : m === "ausgelassen" ? " m-aus" : "") + (m && tappable ? " tap" : "");
    p.append(m ? markEl("span", { class: cls }, { position: w.pos, typ: m }, tappable, w.text) : h("span", { class: cls }, w.text), " ");
  });
  if (gaps.has(S.words.length + 1) && p) p.append(h("span", { class: "ins" }));
  return box;
}

// ---------- Mikrofon ----------
function micIntro() {
  return new Promise((resolve) => {
    if (db().flags.micIntroShown) { resolve(); return; }
    const m = $("modal");
    m.textContent = "";
    const text = "Gleich fragt das Gerät, ob es dich hören darf. Tippe dann auf Erlauben.";
    m.append(h("div", { class: "modal-card" },
      h("div", { class: "big-ic", html: ICON.mic }),
      h("p", {}, text),
      h("div", { class: "row" }, iconBtn(ICON.check, "Okay", () => {
        az.unlockAudio(); az.stopSpeaking();
        db().flags.micIntroShown = true; save();
        m.hidden = true; resolve();
      }))));
    m.hidden = false;
    az.speak(text, settings().rate);
  });
}

function micProblem(err) {
  const msg = az.explain(err);
  if (msg === "mic_denied") return { kid: "Ich darf dich noch nicht hören. Frag bitte deine Lehrerin oder deinen Lehrer.", adult: "Mikrofon ist blockiert. Safari: „aA“ → Website-Einstellungen → Mikrofon → Erlauben. Chrome auf dem iPad: iPad-Einstellungen → Apps → Chrome → Mikrofon einschalten, dann Seite neu laden." };
  return { kid: "Das hat gerade nicht geklappt. Versuch es gleich noch einmal.", adult: msg };
}
function showProblem(p) {
  setCoach(p.kid);
  screen.append(h("p", { class: "note", style: "text-align:center" }, p.adult));
  az.speak(p.kid, settings().rate);
}

// ---------- Lesen ----------
async function startReading() {
  az.unlockAudio(); az.stopSpeaking();
  await micIntro();
  if (!az.isConfigured()) { showProblem({ kid: "Das hat gerade nicht geklappt. Frag bitte deine Lehrerin oder deinen Lehrer.", adult: az.explain("no_key") }); return; }
  S.step = "aufnahme"; render();
  try {
    S.recorder = await az.startReading(S.words.map((w) => w.text).join(" "));
  } catch (e) {
    S.step = S.pass === 1 && !S.protocol.durchgaenge.length ? "begruessung" : "lesen"; render();
    showProblem(micProblem(e));
  }
}

async function stopReading() {
  if (!S.recorder) return;
  const rec = S.recorder; S.recorder = null;
  S.step = "warten"; render();
  const { segments, error } = await rec.stop();
  const res = wordResults(S.words, segments);
  const st = settings();
  const hints = { regel_markierungen: ruleMarks(res.entries, S.words, st.thLow, st.thHigh) };
  const event = {
    ereignis: "lesung_beendet", durchgang: S.pass, freiwillig: S.pass > 3,
    unbrauchbar: res.unbrauchbar, technischer_fehler: error && !segments.length ? "Azure: " + az.explain(error) : undefined,
    woerter: res.entries, erkannter_text: res.transcript,
  };
  const r = await coachEvent(event, hints);
  const pass = { nr: S.pass, freiwillig: S.pass > 3, unbrauchbar: res.unbrauchbar, markierungen: [], ueben: [] };
  S.protocol.durchgaenge.push(pass);
  if (res.unbrauchbar) {
    S.marks = [];
    S.step = "lesen"; render();
    await say(r.sprechen || "Ich konnte dich nicht gut hören. Lies bitte noch einmal.");
    return;
  }
  S.marks = r.markierungen;
  pass.markierungen = S.marks.map((m) => describeMark(m, res.entries));
  S.step = "rueckmeldung"; render();
  await say(r.sprechen);
}

function describeMark(m, entries) {
  const w = S.words[m.position - 1];
  if (m.typ === "hinzugefuegt") {
    const ins = entries.find((e) => e.fehlertyp === "Insertion" && e.luecke_vor_position === m.position);
    return { position: m.position, wort: ins ? "„" + ins.erkannt + "“ vor Wort " + m.position : "Lücke vor Wort " + m.position, typ: "hinzugefügt" };
  }
  const e = entries.find((x) => x.position === m.position);
  const typ = m.typ === "ausgelassen" ? "ausgelassen" : e && e.fehlertyp === "Omission" ? "ersetzt" : "falsch ausgesprochen";
  return { position: m.position, wort: w ? w.text : "?", typ };
}

async function afterFeedback() {
  az.unlockAudio(); az.stopSpeaking();
  if (!S.marks.length) return toFinish("weiter");
  S.practice = {
    items: S.marks.map((m) => ({ mark: m, target: practiceTarget(m, S.words), attempts: [], plays: 0, result: "nicht geübt", model: "" })),
    idx: 0, listening: false,
  };
  S.protocol.durchgaenge[S.protocol.durchgaenge.length - 1].ueben = S.practice.items;
  S.step = "ueben";
  S.busy = true; render(true);
  const it = S.practice.items[0];
  const r = await coachEvent({ ereignis: "weiter", zustand: { anlass: "zum_ueben", ...practiceState(it, 0) } });
  S.busy = false; render();
  await say(r.sprechen);
}

function practiceState(it, attempt) {
  const P = S.practice;
  return {
    stelle: P.idx + 1, stellen_gesamt: P.items.length,
    position: it.mark.position, typ: it.mark.typ, uebungstext: it.target,
    versuch_nr: attempt, letzter_versuch: attempt >= 3,
    naechstes: P.idx + 1 < P.items.length ? "naechste_stelle" : "ueben_beendet",
  };
}

function practiceView() {
  const P = S.practice, it = P.items[P.idx];
  const word = h("div", { class: "practice-word", lang: "de" });
  if (it.mark.typ === "hinzugefuegt") {
    const [a, b] = it.target.split(" ");
    word.append(a || "", b ? h("span", { class: "gapline" }, " ") : "", b ? h("span", { class: "ins", style: "font-size:.6em" }) : "", b ? " " + b : "");
  } else word.append(it.target);
  const mic = h("button", {
    class: "big-round" + (P.listening ? " listening" : ""),
    "aria-label": P.listening ? "Fertig gesprochen" : "Wort lesen",
    html: P.listening ? ICON.stop : ICON.mic,
    onclick: () => (P.listening ? P.ctl && P.ctl.stop() : practiceAttempt()),
  });
  mic.disabled = S.busy && !P.listening;
  const spk = h("button", { class: "big-round soft", "aria-label": "Vorbild anhören", html: ICON.speaker, onclick: playModel });
  spk.disabled = it.attempts.length === 0 || S.busy;
  const view = h("div", { class: "practice" }, word, h("div", { class: "practice-tools" }, mic, spk));
  if (P.listening) view.append(h("div", { class: "rec-indicator" }, h("span", { class: "rec-dot" })));
  return view;
}

async function playModel() {
  const it = S.practice.items[S.practice.idx];
  az.unlockAudio();
  it.plays++;
  S.pending.push({ ereignis: "vorbild_angetippt", position: it.mark.position });
  await az.speak(it.model || it.target, 0.7);
}

// Ein Leseversuch beim Wörter-Üben: Aufnahme mit dem geübten Wort/Satzteil als Referenz.
async function practiceAttempt() {
  const P = S.practice, it = P.items[P.idx];
  if (S.busy) return;
  az.unlockAudio(); az.stopSpeaking();
  await micIntro();
  if (!az.isConfigured()) { showProblem({ kid: "Das hat gerade nicht geklappt. Frag bitte deine Lehrerin oder deinen Lehrer.", adult: az.explain("no_key") }); return; }
  S.busy = true;
  P.ctl = az.listenShort(it.target);
  render(); // Mikrofon wird vorbereitet
  let rec;
  try {
    await P.ctl.started;
    // Erst „zuhören“ anzeigen, wenn das Mikrofon wirklich läuft (iPad braucht einen Moment)
    await new Promise((r) => setTimeout(r, 300));
    P.listening = true; render();
    rec = await P.ctl.done;
  } catch (e) {
    rec = { segments: [], text: "", heard: false, error: e };
  }
  P.listening = false; P.ctl = null;
  const usable = rec.segments.length && wordResults(tokenize(it.target), rec.segments).entries.some((e) => e.fehlertyp !== "Omission" || e.erkannt);
  if (!usable) {
    // Kein Aussprachefehler: Aufnahme ohne verwertbare Äußerung – freundlich neu versuchen lassen
    it.failed = (it.failed || []);
    it.failed.push(rec.error ? "Aufnahme fehlgeschlagen: " + az.explain(rec.error) : rec.heard ? "Äußerung nicht verwertbar" : "nichts gehört");
    S.busy = false; render();
    if (rec.error && az.explain(rec.error) === "mic_denied") { showProblem(micProblem(rec.error)); return; }
    await say(rec.error ? "Das hat gerade nicht geklappt. Tippe noch einmal auf das Mikrofon." : "Ich habe dich nicht gut gehört. Tippe auf das Mikrofon und lies das Wort noch einmal.");
    return;
  }
  render(true);
  const attempt = it.attempts.length + 1;
  const tw = tokenize(it.target);
  const res = wordResults(tw, rec.segments);
  const st = settings();
  const regelGelungen = !res.unbrauchbar && ruleMarks(res.entries, tw, st.thLow, st.thHigh).length === 0;
  const r = await coachEvent({ ereignis: "wort_versuch", position: it.mark.position, uebungstext: it.target, azure: res.entries, erkannter_text: res.transcript || rec.text, zustand: practiceState(it, attempt) }, { regel_gelungen: regelGelungen });
  const ok = r.versuch_gelungen ? r.versuch_gelungen === "ja" : regelGelungen;
  it.attempts.push({ nr: attempt, erkannt: res.transcript || rec.text, gelungen: ok });
  if (r.vorbild) it.model = r.vorbild;
  S.busy = false;
  if (ok || attempt >= 3) {
    it.result = ok ? "gelungen bei Versuch " + attempt : "nicht erfolgreich geübt";
    S.busy = true; render();
    await say(r.sprechen);
    S.busy = false;
    nextItem();
    return;
  }
  render();
  await say(r.sprechen);
  if (r.vorbild) await az.speak(r.vorbild, 0.7);
}

// „Weiter“ beim Wörter-Üben: nur die aktuelle Stelle überspringen.
async function skipItem() {
  const P = S.practice, it = P.items[P.idx];
  if (S.busy) return;
  az.unlockAudio(); az.stopSpeaking();
  it.result = it.attempts.length ? "nicht geübt (übersprungen nach " + it.attempts.length + " Versuch" + (it.attempts.length > 1 ? "en" : "") + ")" : "nicht geübt (übersprungen)";
  if (P.idx + 1 >= P.items.length) return finishPractice("letzte_stelle_uebersprungen");
  P.idx++;
  const next = P.items[P.idx];
  S.busy = true; render(true);
  const r = await coachEvent({ ereignis: "weiter", zustand: { anlass: "wort_uebersprungen", uebersprungen: it.target, ...practiceState(next, 0) } });
  S.busy = false; render();
  await say(r.sprechen);
}

function nextItem() {
  const P = S.practice;
  if (P.idx + 1 < P.items.length) { P.idx++; render(); }
  else finishPractice("alle_stellen_bearbeitet");
}

async function finishPractice(how) {
  az.unlockAudio(); az.stopSpeaking();
  const naechstes = S.pass <= 2 ? "erneut_lesen" : S.pass <= 4 ? "auswahl" : "abschluss";
  S.busy = true; render(true);
  const r = await coachEvent({ ereignis: "weiter", zustand: { anlass: "ueben_beendet", wie: how, naechstes } });
  S.busy = false;
  if (naechstes === "abschluss") return showFinish(r);
  S.step = naechstes === "auswahl" ? "auswahl" : "nach_ueben";
  render();
  await say(r.sprechen);
}

async function nextPass() {
  az.unlockAudio(); az.stopSpeaking();
  S.pass++; S.marks = []; S.step = "lesen";
  S.busy = true; render(true);
  const r = await coachEvent({ ereignis: "weiter", zustand: { anlass: "zum_lesen" } });
  S.busy = false; render();
  await say(r.sprechen);
}

async function voluntaryPass() {
  az.unlockAudio(); az.stopSpeaking();
  S.pass++; S.marks = []; S.step = "lesen";
  S.busy = true; render(true);
  const r = await coachEvent({ ereignis: "nochmal_lesen" });
  S.busy = false; render();
  await say(r.sprechen);
}

async function toFinish(eventName) {
  az.unlockAudio(); az.stopSpeaking();
  S.busy = true; render(true);
  const r = await coachEvent({ ereignis: eventName, zustand: { anlass: "zum_abschluss" } });
  S.busy = false;
  showFinish(r);
}

function finishView() {
  return h("div", { class: "finish" }, h("div", { class: "who-big", html: animalSVG(S.animal) }));
}

async function showFinish(r) {
  markDone(S.animal, S.text.id);
  S.nextText = openTexts(S.animal)[0] || null;
  S.step = "abschluss";
  render();
  const session = S;
  saveResult(session); // Übersicht im Hintergrund
  await say(r.sprechen);
}

async function saveResult(session) {
  const p = session.protocol;
  const protocol = JSON.parse(JSON.stringify(p));
  protocol.durchgaenge.forEach((d) => (d.ueben || []).forEach((u) => {
    u.uebungstext = u.target; u.ergebnis = u.result; u.vorbild_abgespielt = u.plays;
    u.versuche = u.attempts; u.position = u.mark.position; u.typ = u.mark.typ;
    u.aufnahmen_ohne_verwertbare_aeusserung = u.failed || [];
    delete u.target; delete u.result; delete u.plays; delete u.attempts; delete u.mark; delete u.model; delete u.failed;
  }));
  const id = uid();
  const counted = protocol.durchgaenge.filter((d) => !d.unbrauchbar);
  const entry = {
    id, animal: session.animal, textId: session.text.id, title: session.text.title, date: new Date().toISOString(),
    passes: counted.length, voluntary: counted.filter((d) => d.freiwillig).length,
    overview: fallbackOverview(protocol), overviewBy: "App", protocol,
  };
  db().results.unshift(entry); save();
  const st = settings();
  if (!usesClaude(st)) return;
  for (let i = 0; i < 2; i++) {
    try {
      const text = await askOverview(st, session.history, protocol);
      if (text) { entry.overview = text; entry.overviewBy = "Claude"; save(); }
      return;
    } catch (e) { protocol.ausfaelle.push(describeError(e)); }
  }
}

// ---------- Kind sagt etwas (Sprechblase) ----------
async function childSpeaks() {
  if (!S || S.busy) return;
  az.unlockAudio(); az.stopSpeaking();
  await micIntro();
  S.busy = true;
  render();
  coachEl.talk.classList.add("listening"); coachEl.talk.disabled = false;
  const ctl = az.listenShort("", { pronunciation: false, afterSpeechMs: 1200 });
  coachEl.talk.onclick = () => ctl.stop();
  let text = "", rec;
  try { await ctl.started; rec = await ctl.done; text = rec.text.trim(); }
  catch (e) { S.busy = false; render(); showProblem(micProblem(e)); return; }
  if (rec.error && !text) { S.busy = false; render(); showProblem(micProblem(rec.error)); return; }
  render(true);
  S.protocol.aeusserungen.push(text);
  const r = await coachEvent({ ereignis: "kind_sagt", transkript: text });
  S.busy = false;
  // „Ich weiß nicht“ beim Üben: Vorbild zählt als gescheiterter erster Versuch
  if (S.step === "ueben" && r.vorbild) {
    const it = S.practice.items[S.practice.idx];
    if (!it.attempts.length) it.attempts.push({ nr: 1, erkannt: "(kein Versuch – Vorbild auf Nachfrage)", gelungen: false });
    it.model = r.vorbild;
    render(); await say(r.sprechen); await az.speak(r.vorbild, 0.7);
    return;
  }
  render();
  await say(r.sprechen);
}

// ---------- Start ----------
applySettings();
renderHome();
if ("serviceWorker" in navigator) { /* bewusst kein Offline-Cache im Prototyp */ }
