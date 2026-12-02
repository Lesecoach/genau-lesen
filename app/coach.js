// Claude als Lesecoach (Claude API direkt aus dem Browser, Schlüssel nur auf diesem Gerät).
import Anthropic from "../vendor/anthropic-sdk.mjs";
import { SYSTEMPROMPT_V8, technischeErgaenzung, COACH_SCHEMA, UEBERSICHT_SCHEMA } from "./systemprompt.js";
import { animalName } from "./animals.js";

export const MODELS = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 – schnell (empfohlen)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 – langsamer" },
  { id: "ohne", label: "Ohne Claude – feste Sätze (nur zum Testen der Technik)" },
];

let client = null, clientKey = "";
function getClient(key) {
  if (!client || clientKey !== key) {
    client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 0, timeout: 30000 });
    clientKey = key;
  }
  return client;
}

export const usesClaude = (s) => s.model !== "ohne" && !!(s.claudeKey || "").trim();

async function call(settings, messages, schema, maxTokens) {
  const c = getClient(settings.claudeKey.trim());
  const params = {
    model: settings.model,
    max_tokens: maxTokens,
    system: [{ type: "text", text: SYSTEMPROMPT_V8 + technischeErgaenzung(settings), cache_control: { type: "ephemeral" } }],
    messages,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
  };
  let res;
  if (settings.model === "claude-haiku-5-5") {
    res = await c.messages.create(params);
  } else {
    // Sonnet/Opus: Ausweichmodell bei Ablehnung durch Sicherheitsfilter
    res = await c.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  }
  if (res.stop_reason === "refusal") throw new Error("refusal");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

export async function testClaude(settings) {
  const c = getClient(settings.claudeKey.trim());
  await c.messages.create({ model: settings.model, max_tokens: 50, output_config: { effort: "low" }, messages: [{ role: "user", content: "Antworte nur mit: ok" }] });
}

export function describeError(e) {
  if (e instanceof Anthropic.AuthenticationError) return "Claude lehnt den Schlüssel ab.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Der Claude-Schlüssel hat keine Berechtigung für dieses Modell.";
  if (e instanceof Anthropic.NotFoundError) return "Das gewählte Claude-Modell ist nicht verfügbar.";
  if (e instanceof Anthropic.RateLimitError) return "Nutzungslimit erreicht – kurz warten.";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Claude hat zu lange gebraucht.";
  if (e instanceof Anthropic.APIConnectionError) return "Keine Verbindung zu Claude.";
  if (e instanceof Anthropic.APIError) return "Claude-Fehler " + (e.status || "") + ": " + (e.message || "");
  if (e instanceof SyntaxError) return "Claude hat nicht im JSON-Format geantwortet.";
  return String((e && e.message) || e);
}

// Prüft die Antwort und bringt sie in eine sichere Form.
function sanitize(r, nWords) {
  const s = (v) => (typeof v === "string" ? v : "");
  const marks = Array.isArray(r.markierungen) ? r.markierungen : [];
  const seen = new Set();
  return {
    schritt: s(r.schritt),
    sprechen: s(r.sprechen).trim(),
    markierungen: marks.filter((m) => m && Number.isInteger(m.position) && ["falsch_gelesen", "ausgelassen", "hinzugefuegt"].includes(m.typ))
      .filter((m) => m.position >= 1 && m.position <= (m.typ === "hinzugefuegt" ? nWords + 1 : nWords))
      .filter((m) => { const k = m.position + m.typ; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => a.position - b.position),
    aktuelles_wort: Number.isInteger(r.aktuelles_wort) ? r.aktuelles_wort : 0,
    vorbild: s(r.vorbild).trim(),
    lehrkraft_notiz: s(r.lehrkraft_notiz).trim(),
    versuch_gelungen: ["ja", "nein"].includes(r.versuch_gelungen) ? r.versuch_gelungen : "",
  };
}

// Eine Coach-Anfrage. history: bisheriger Verlauf [{role, content}] (wird ergänzt).
export async function askCoach(settings, history, event, nWords) {
  const messages = [...history, { role: "user", content: JSON.stringify(event) }];
  const raw = await call(settings, messages, COACH_SCHEMA, 1500);
  const r = sanitize(raw, nWords);
  history.push({ role: "user", content: JSON.stringify(event) }, { role: "assistant", content: JSON.stringify(raw) });
  return r;
}

export async function askOverview(settings, history, protocol) {
  const event = {
    ereignis: "uebersicht_erstellen",
    protokoll: protocol,
    antwortformat: 'Antworte nur mit {"uebersicht": "..."}. Die Übersicht ist reiner Text (keine Tabellen, kein Markdown außer Zeilen, die mit "- " beginnen) mit den Rubriken aus Abschnitt 9: zuerst „Über alle Durchgänge“, dann je Durchgang „Durchgang N“. Nutze deine lehrkraft_notiz-Einträge aus dem Verlauf und das Protokoll der App. Keine Prozentwerte, Punkte oder Gesamtbewertungen. Schließe mit dem Hinweis, dass die Markierungen Hinweise der Spracherkennung sind und keine Diagnose.',
  };
  const messages = [...history, { role: "user", content: JSON.stringify(event) }];
  const r = await call(settings, messages, UEBERSICHT_SCHEMA, 4000);
  return typeof r.uebersicht === "string" ? r.uebersicht.trim() : "";
}

// ---------- Feste Sätze, wenn Claude nicht genutzt wird oder nicht antwortet ----------
export function fallbackCoach(event) {
  const z = event.zustand || {};
  const base = { schritt: "lesen", sprechen: "", markierungen: [], aktuelles_wort: 0, vorbild: "", lehrkraft_notiz: "", versuch_gelungen: "" };
  switch (event.ereignis) {
    case "kein_text":
      return { ...base, schritt: "begruessung", sprechen: "Für dich gibt es gerade keinen Text. Frag deine Lehrerin oder deinen Lehrer." };
    case "start":
      return { ...base, schritt: "begruessung", sprechen: "Hallo, ich bin dein Lesecoach. Lies mir den Text laut vor. Danach üben wir Wörter, die noch schwierig sind. Tippe auf Starten, wenn du bereit bist." };
    case "lesung_beendet":
      if (event.unbrauchbar) return { ...base, schritt: "lesen", sprechen: "Ich konnte dich nicht gut hören. Lies bitte noch einmal.", lehrkraft_notiz: "Unbrauchbare Aufnahme in Durchgang " + event.durchgang };
      if (event.regel_markierungen && event.regel_markierungen.length)
        return { ...base, schritt: "rueckmeldung", markierungen: event.regel_markierungen, sprechen: "Schau dir die gelben Stellen an. Die üben wir jetzt." };
      return { ...base, schritt: "rueckmeldung", sprechen: "Toll, du hast alle Wörter genau gelesen." };
    case "wort_versuch":
      if (event.regel_gelungen) return { ...base, schritt: "woerter_ueben", versuch_gelungen: "ja", sprechen: z.naechstes === "naechste_stelle" ? "Genau, jetzt hast du das Wort richtig gelesen. Hier kommt das nächste." : "Genau, jetzt hast du das Wort richtig gelesen." };
      if (z.letzter_versuch) return { ...base, schritt: "woerter_ueben", versuch_gelungen: "nein", sprechen: "Das üben wir ein anderes Mal. Weiter geht’s." };
      return { ...base, schritt: "woerter_ueben", versuch_gelungen: "nein", vorbild: z.uebungstext || "", sprechen: "Hör gut zu und sprich es nach." };
    case "weiter":
      if (z.anlass === "wort_uebersprungen") return { ...base, schritt: "woerter_ueben", sprechen: "Hier kommt das nächste Wort. Lies es selbst." };
      if (z.anlass === "zum_ueben") return { ...base, schritt: "woerter_ueben", sprechen: "Lies das Wort selbst. Tippe dazu auf das Mikrofon." };
      if (z.anlass === "ueben_beendet") {
        if (z.naechstes === "auswahl") return { ...base, schritt: "woerter_ueben", sprechen: "Du kannst den Text noch einmal lesen oder fertig sein. Was möchtest du?" };
        if (z.naechstes === "abschluss") return { ...base, schritt: "abschluss", sprechen: "Du hast fleißig geübt. Jetzt bist du fertig!" };
        return { ...base, schritt: "woerter_ueben", sprechen: "Du hast schon viele Wörter geübt. Jetzt liest du den ganzen Text noch einmal. Tippe auf Weiter." };
      }
      if (z.anlass === "zum_lesen") return { ...base, schritt: "lesen", sprechen: "Lies den Text noch einmal ganz vor." };
      return { ...base, schritt: "abschluss", sprechen: "Super, du hast genau gelesen. Jetzt bist du fertig!" };
    case "nochmal_lesen":
      return { ...base, schritt: "lesen", sprechen: "Lies den Text noch einmal ganz vor." };
    case "fertig":
      return { ...base, schritt: "abschluss", sprechen: "Du hast mehrere Durchgänge gelesen. Jetzt bist du fertig!" };
    case "kind_sagt":
      if (!event.transkript) return { ...base, schritt: z.schritt || "lesen", sprechen: "Ich habe dich nicht verstanden. Sag es bitte noch einmal." };
      return { ...base, schritt: z.schritt || "lesen", sprechen: "Das kannst du nachher deine Lehrerin oder deinen Lehrer fragen.", lehrkraft_notiz: "Äußerung des Kindes: " + event.transkript };
    default:
      return base;
  }
}

// Übersicht ohne Claude, direkt aus dem Protokoll der App.
export function fallbackOverview(p) {
  const L = [];
  L.push("Über alle Durchgänge");
  L.push("- Tier: " + animalName(p.tier));
  L.push("- Text: " + p.titel);
  L.push("- Datum: " + p.datum);
  L.push("- Durchgänge: " + p.durchgaenge.filter((d) => !d.unbrauchbar).length + " (davon freiwillig: " + p.durchgaenge.filter((d) => d.freiwillig && !d.unbrauchbar).length + ")");
  const unb = p.durchgaenge.filter((d) => d.unbrauchbar).length;
  L.push("- Unbrauchbare Aufnahmen: " + unb);
  const count = {};
  p.durchgaenge.forEach((d) => (d.markierungen || []).forEach((m) => { const k = m.wort + " (Pos. " + m.position + ")"; count[k] = (count[k] || 0) + 1; }));
  const multi = Object.keys(count).filter((k) => count[k] > 1);
  L.push("- In mehreren Durchgängen markiert: " + (multi.join(", ") || "keine"));
  const last = [...p.durchgaenge].reverse().find((d) => !d.unbrauchbar);
  L.push("- Im letzten gelesenen Durchgang noch markiert: " + ((last && last.markierungen.map((m) => m.wort + " (Pos. " + m.position + ")").join(", ")) || "keine"));
  L.push("- Äußerungen des Kindes: " + (p.aeusserungen.length ? p.aeusserungen.map((a) => "„" + (a || "unverständlich") + "“").join(", ") : "keine"));
  p.durchgaenge.forEach((d) => {
    L.push("");
    L.push("Durchgang " + d.nr + (d.freiwillig ? " (freiwillig)" : "") + (d.unbrauchbar ? " – unbrauchbare Aufnahme, zählt nicht" : ""));
    if (d.unbrauchbar) return;
    L.push("- Markierte Stellen: " + (d.markierungen.map((m) => m.wort + " (Pos. " + m.position + ", " + m.typ + ")").join(", ") || "keine"));
    (d.ueben || []).forEach((u) => {
      const f = (u.aufnahmen_ohne_verwertbare_aeusserung || []).length;
      L.push("- Wörter üben – " + u.uebungstext + ": " + u.ergebnis + "; Vorbild abgespielt: " + u.vorbild_abgespielt + "×" + (f ? "; Aufnahmen ohne verwertbare Äußerung (nicht als Versuch gezählt): " + f : ""));
    });
    const vr = d.vorbild_rueckmeldeseite || {};
    if (Object.keys(vr).length) L.push("- Auf der Rückmeldeseite angehört: " + Object.keys(vr).map((k) => k + " " + vr[k] + "×").join(", "));
  });
  if (p.notizen.length) { L.push(""); L.push("Notizen des Lesecoachs"); p.notizen.forEach((n) => L.push("- " + n)); }
  L.push("");
  L.push("Hinweis: Die Markierungen sind Hinweise der Spracherkennung und keine Diagnose.");
  return L.join("\n");
}
