// Datenhaltung im Browser dieses Geräts (Prototyp ohne Server).
const KEY = "genaulesen.v1";

const DEFAULT = () => ({
  pinHash: "",
  settings: {
    azureKey: "", azureRegion: "westeurope",
    claudeKey: "", model: "claude-haiku-5-5",
    voice: "web:auto", voiceVersion: 2, rate: 0.85,
    thLow: 50, thHigh: 70, tapMarks: true,
  },
  animals: [],          // ["fuchs", ...]
  texts: [],            // [{id, title, body, created}]
  assignments: {},      // {fuchs: [{textId, done}]}
  results: [],          // [{id, animal, textId, title, date, passes, voluntary, overview, protocol}]
  flags: { micIntroShown: false },
});

let data = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT();
    const d = JSON.parse(raw);
    const base = DEFAULT();
    const out = { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) }, flags: { ...base.flags, ...(d.flags || {}) } };
    // Umstellung: Sprachausgabe standardmäßig über die Web Speech API
    if (!(d.settings && d.settings.voiceVersion >= 2)) { out.settings.voice = "web:auto"; out.settings.voiceVersion = 2; }
    return out;
  } catch {
    return DEFAULT();
  }
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export const db = () => data;
export function resetAll() {
  try { localStorage.removeItem(KEY); } catch { /* egal */ }
  data = DEFAULT();
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export async function hashPin(pin) {
  const bytes = new TextEncoder().encode("genau-lesen:" + pin);
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Offene Texte eines Tieres in der zugewiesenen Reihenfolge
export function openTexts(animal) {
  return (data.assignments[animal] || [])
    .filter((a) => !a.done)
    .map((a) => data.texts.find((t) => t.id === a.textId))
    .filter(Boolean);
}
export function markDone(animal, textId) {
  const a = (data.assignments[animal] || []).find((x) => x.textId === textId && !x.done);
  if (a) a.done = true;
  save();
}
