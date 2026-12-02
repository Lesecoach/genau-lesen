// Aufbereitung der Azure-Ergebnisse: Wörter des Lesetextes, Abgleich, Ereignisdaten.

export const norm = (s) => s.toLocaleLowerCase("de-DE").replace(/[^\p{L}\p{N}]/gu, "");

// Zerlegt den Text in Wörter (mit Position) und merkt Absätze für die Anzeige.
export function tokenize(text) {
  const words = [];
  const paragraphs = String(text).replace(/\r/g, "").split(/\n\s*\n+/);
  paragraphs.forEach((p, pi) => {
    p.split(/\s+/).filter(Boolean).forEach((t) => {
      const n = norm(t);
      if (n) words.push({ pos: words.length + 1, text: t, norm: n, para: pi });
    });
  });
  return words;
}

// Erkannte Wörter aus den Azure-JSON-Abschnitten (Auslassungen ermitteln wir selbst über alle Abschnitte)
export function recognizedWords(segments) {
  const out = [];
  segments.forEach((seg) => {
    const nb = seg && seg.NBest && seg.NBest[0];
    ((nb && nb.Words) || []).forEach((w) => {
      const pa = w.PronunciationAssessment || {};
      const type = pa.ErrorType || "None";
      if (type === "Omission") return;
      const n = norm(w.Word || "");
      if (!n) return;
      out.push({ word: w.Word, norm: n, acc: typeof pa.AccuracyScore === "number" ? Math.round(pa.AccuracyScore) : null, type });
    });
  });
  return out;
}

// Längste gemeinsame Folge
function align(a, b) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push({ t: "match", i, j }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ t: "del", i }); i++; }
    else { ops.push({ t: "ins", j }); j++; }
  }
  while (i < n) ops.push({ t: "del", i: i++ });
  while (j < m) ops.push({ t: "ins", j: j++ });
  return ops;
}

// Ergebnis pro Wort in Lesereihenfolge, wie es Claude als lesung_beendet bekommt.
export function wordResults(words, segments) {
  const rec = recognizedWords(segments);
  const entries = [];
  let matched = 0;
  let nextPos = 1;
  align(words.map((w) => w.norm), rec.map((r) => r.norm)).forEach((op) => {
    if (op.t === "match") {
      const r = rec[op.j], w = words[op.i];
      matched++;
      entries.push({ position: w.pos, zielwort: w.text, erkannt: r.word, fehlertyp: r.type === "Mispronunciation" ? "Mispronunciation" : "None", accuracy: r.acc });
      nextPos = w.pos + 1;
    } else if (op.t === "del") {
      const w = words[op.i];
      entries.push({ position: w.pos, zielwort: w.text, erkannt: "", fehlertyp: "Omission", accuracy: null });
      nextPos = w.pos + 1;
    } else {
      entries.push({ luecke_vor_position: nextPos, zielwort: "", erkannt: rec[op.j].word, fehlertyp: "Insertion", accuracy: rec[op.j].acc });
    }
  });
  const unbrauchbar = rec.length === 0 || matched < words.length / 2;
  return { entries, unbrauchbar, transcript: segments.map((s) => s.DisplayText || "").join(" ").trim() };
}

// Regelbasierte Auswertung nach der Entscheidungstabelle – nur als Rückfall, wenn Claude nicht erreichbar ist.
export function ruleMarks(entries, words, lo, hi) {
  const byPos = {};
  entries.forEach((e) => { if (e.position) byPos[e.position] = e; });
  const decision = (e) => {
    if (!e || e.fehlertyp === "Omission") return "ausgelassen";
    if (e.accuracy === null) return "unsicher";
    if (e.accuracy >= hi) return "korrekt";
    if (e.accuracy < lo && e.fehlertyp === "Mispronunciation") return "falsch";
    return "unsicher";
  };
  const marks = {};
  words.forEach((w) => {
    const d = decision(byPos[w.pos]);
    if (d === "ausgelassen") marks[w.pos] = "ausgelassen";
    if (d === "falsch") marks[w.pos] = "falsch_gelesen";
  });
  const ins = entries.filter((e) => e.fehlertyp === "Insertion");
  const used = new Set();
  // Selbstkorrektur
  ins.forEach((e, k) => {
    const nxt = words[e.luecke_vor_position - 1];
    if (nxt && decision(byPos[nxt.pos]) === "korrekt" && nxt.norm.startsWith(norm(e.erkannt))) used.add(k);
  });
  // Ersetzung
  Object.keys(marks).forEach((p) => {
    p = +p;
    if (marks[p] !== "ausgelassen") return;
    const k = ins.findIndex((e, idx) => !used.has(idx) && (e.luecke_vor_position === p || e.luecke_vor_position === p + 1));
    if (k >= 0) { used.add(k); marks[p] = "falsch_gelesen"; }
  });
  const out = Object.keys(marks).map((p) => ({ position: +p, typ: marks[p] }));
  ins.forEach((e, k) => { if (!used.has(k)) out.push({ position: e.luecke_vor_position, typ: "hinzugefuegt" }); });
  const seen = new Set();
  return out.filter((m) => { const key = m.position + m.typ; if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => a.position - b.position);
}

// Was beim Wörter-Üben gelesen wird
export function practiceTarget(mark, words) {
  if (mark.typ === "hinzugefuegt") {
    const before = words[mark.position - 2], after = words[mark.position - 1];
    const parts = [before, after].filter(Boolean).map((w) => w.text.replace(/[.,;:!?„“"»«()]/g, ""));
    return parts.join(" ");
  }
  const w = words[mark.position - 1];
  return w ? w.text.replace(/[.,;:!?„“"»«()]/g, "") : "";
}
