// Spracherkennung (Azure Speech) und Sprachausgabe (Web Speech API, optional Azure-Stimmen).
const SDK = () => window.SpeechSDK;
let cfg = { key: "", region: "westeurope", voice: "web:auto" };

export function configure({ azureKey, azureRegion, voice }) {
  cfg = { key: (azureKey || "").trim(), region: azureRegion || "westeurope", voice: voice || "web:auto" };
}
export const isConfigured = () => !!(SDK() && cfg.key);

function speechConfig() {
  if (!SDK()) throw new Error("sdk_missing");
  if (!cfg.key) throw new Error("no_key");
  const c = SDK().SpeechConfig.fromSubscription(cfg.key, cfg.region);
  c.speechRecognitionLanguage = "de-DE";
  return c;
}

export function explain(err) {
  const s = String((err && (err.message || err.errorDetails)) || err || "");
  if (s === "no_key") return "Für die Spracherkennung fehlt der Azure-Schlüssel (Lehrkraftbereich → Einstellungen).";
  if (s === "sdk_missing") return "Das Azure-Sprachpaket konnte nicht geladen werden.";
  if (/401|Unauthorized|authentication|invalid subscription|1006/i.test(s)) return "Azure lehnt den Zugang ab – Schlüssel oder Region prüfen.";
  if (/NotAllowed|Permission|denied/i.test(s)) return "mic_denied";
  if (/network|websocket|Unable to contact|offline/i.test(s)) return "Keine Verbindung zu Azure.";
  return s || "Unbekannter Fehler";
}

// ---------- Freischalten im Tipp-Moment (iPad) ----------
let ctx = null;
let current = null; // laufende Azure-Wiedergabe
let speechUnlocked = false;
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* ohne Audio weiter */ }
  // iOS gibt die Web Speech API erst nach einer Ausgabe während eines Tippens frei
  try {
    if (!speechUnlocked && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0; u.lang = "de-DE";
      speechSynthesis.speak(u);
      speechUnlocked = true;
    }
  } catch { /* egal */ }
}

let speakToken = 0;
export function stopSpeaking() {
  speakToken++;
  if (current) { try { current.stop(); } catch {} current = null; }
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {}
}

// ---------- Web Speech API (Standard) ----------
let voices = [];
function loadVoices() {
  try { voices = (window.speechSynthesis && speechSynthesis.getVoices()) || []; } catch { voices = []; }
  return voices;
}
if (window.speechSynthesis) {
  loadVoices();
  try { speechSynthesis.addEventListener("voiceschanged", loadVoices); } catch { speechSynthesis.onvoiceschanged = loadVoices; }
}
// Deutsche Gerätestimmen (für die Auswahl im Lehrkraftbereich)
export function deviceVoices() {
  return loadVoices().filter((v) => v.lang && v.lang.toLowerCase().replace("_", "-").startsWith("de"));
}
function pickVoice() {
  const de = deviceVoices();
  if (!de.length) return null;
  if (cfg.voice.startsWith("web:") && cfg.voice !== "web:auto") {
    const name = cfg.voice.slice(4);
    const v = de.find((x) => x.name === name);
    if (v) return v;
  }
  const deDE = de.filter((v) => /de[-_]DE/i.test(v.lang));
  const pool = deDE.length ? deDE : de;
  return pool.find((v) => /premium|enhanced|erweitert|natural/i.test(v.name)) || pool.find((v) => /anna|helena|petra|katja/i.test(v.name)) || pool[0];
}

function webSpeech(text, rate) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { resolve(); return; }
    const token = speakToken;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE"; u.rate = rate; u.pitch = 1;
    const v = pickVoice();
    if (v) u.voice = v;
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
    // Sicherheitsnetz: auf manchen Geräten kommt „onend“ nicht an
    const t = setTimeout(finish, 2500 + (text.length * 95) / rate);
    u.onend = finish; u.onerror = finish;
    try { speechSynthesis.cancel(); } catch {}
    if (token !== speakToken) { finish(); return; }
    speechSynthesis.speak(u);
  });
}

// ---------- Azure-Stimmen (optional) ----------
function playBuffer(arrayBuffer) {
  return new Promise((resolve, reject) => {
    if (!ctx) unlockAudio();
    const pr = ctx.decodeAudioData(arrayBuffer.slice(0), (buf) => {
      if (current) { try { current.stop(); } catch {} }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(ctx.destination);
      src.onended = () => { if (current === src) current = null; resolve(); };
      current = src; src.start(0);
    }, (e) => reject(e || new Error("decode")));
    if (pr && pr.catch) pr.catch(() => {});
  });
}
const escXml = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
const cache = new Map();
function synth(text, rate, voice) {
  const k = voice + "|" + rate + "|" + text;
  if (cache.has(k)) return Promise.resolve(cache.get(k));
  return new Promise((resolve, reject) => {
    let c;
    try { c = speechConfig(); } catch (e) { reject(e); return; }
    c.speechSynthesisOutputFormat = SDK().SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3;
    const s = new (SDK().SpeechSynthesizer)(c, null);
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="de-DE"><voice name="${voice}"><prosody rate="${rate}">${escXml(text)}</prosody></voice></speak>`;
    s.speakSsmlAsync(ssml, (r) => {
      s.close();
      if (r.reason === SDK().ResultReason.SynthesizingAudioCompleted) {
        if (cache.size > 60) cache.delete(cache.keys().next().value);
        cache.set(k, r.audioData);
        resolve(r.audioData);
      } else reject(new Error(r.errorDetails || "tts"));
    }, (e) => { s.close(); reject(e); });
  });
}

// Alle deutschen Azure-Stimmen der eingestellten Region
export function listAzureVoices() {
  return new Promise((resolve, reject) => {
    let c;
    try { c = speechConfig(); } catch (e) { reject(e); return; }
    const s = new (SDK().SpeechSynthesizer)(c, null);
    s.getVoicesAsync("de-DE").then((res) => {
      s.close();
      const list = (res && res.voices) || [];
      if (!list.length) { reject(new Error((res && res.errorDetails) || "Keine Stimmen gefunden")); return; }
      resolve(list.map((v) => ({
        name: v.shortName || v.name,
        label: v.localName || v.displayName || v.shortName,
        female: v.gender === 1, male: v.gender === 2,
        hd: /DragonHD/i.test(v.shortName || v.name),
        multi: /Multilingual/i.test(v.shortName || v.name),
        child: /Gisela/i.test(v.shortName || v.name),
      })));
    }, (e) => { s.close(); reject(e); });
  });
}

// Probehören einer bestimmten Stimme (Azure-Name oder "web:<Name>" / "web:auto")
export async function previewVoice(voice, text, rate = 0.85) {
  stopSpeaking();
  if (voice.startsWith("web:")) {
    const saved = cfg.voice; cfg.voice = voice;
    try { await webSpeech(text, rate); } finally { cfg.voice = saved; }
    return;
  }
  const audio = await synth(text, rate, voice);
  await playBuffer(audio);
}

// Verbindungstest Azure (Spracherkennungs-Zugang über eine kurze Sprachausgabe)
export async function testConnection(text) {
  const audio = await synth(text, 0.85, "de-DE-KatjaNeural");
  await playBuffer(audio);
}

// Spricht Text mit der eingestellten Stimme (Standard: Web Speech API, de-DE).
export async function speak(text, rate = 0.85) {
  if (!text) return;
  stopSpeaking();
  const token = speakToken;
  if (!cfg.voice.startsWith("web:") && isConfigured()) {
    try {
      const audio = await synth(text, rate, cfg.voice);
      if (token !== speakToken) return;
      await playBuffer(audio);
      return;
    } catch { /* Rückfall auf Web Speech */ }
  }
  if (token !== speakToken) return;
  await webSpeech(text, rate);
}

// ---------- Aufnahme ----------
function recognizer(referenceText, { pronunciation = true } = {}) {
  const c = speechConfig();
  c.setProperty(SDK().PropertyId.Speech_SegmentationSilenceTimeoutMs, "1500");
  c.setProperty(SDK().PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "10000");
  const r = new (SDK().SpeechRecognizer)(c, SDK().AudioConfig.fromDefaultMicrophoneInput());
  if (pronunciation && referenceText) {
    const pa = new (SDK().PronunciationAssessmentConfig)(referenceText,
      SDK().PronunciationAssessmentGradingSystem.HundredMark,
      SDK().PronunciationAssessmentGranularity.Phoneme, true);
    pa.applyTo(r);
  }
  return r;
}
const jsonOf = (result) => {
  try { return JSON.parse(result.properties.getProperty(SDK().PropertyId.SpeechServiceResponse_JsonResult) || "{}"); }
  catch { return {}; }
};

// Ganzer Text: läuft, bis stop() aufgerufen wird. Liefert alle Abschnitte.
export function startReading(referenceText) {
  return new Promise((resolve, reject) => {
    let r;
    try { r = recognizer(referenceText); } catch (e) { reject(e); return; }
    const segments = [];
    let error = null;
    r.recognized = (s, e) => { if (e.result.reason === SDK().ResultReason.RecognizedSpeech) segments.push(jsonOf(e.result)); };
    r.canceled = (s, e) => { if (e.reason === SDK().CancellationReason.Error) error = e.errorDetails || "Fehler"; };
    r.startContinuousRecognitionAsync(() => {
      resolve({
        stop: () => new Promise((res) => {
          r.stopContinuousRecognitionAsync(() => { try { r.close(); } catch {} res({ segments, error }); },
            (err) => { try { r.close(); } catch {} res({ segments, error: error || String(err) }); });
        }),
      });
    }, (err) => { try { r.close(); } catch {} reject(new Error(String(err))); });
  });
}

// Einzelnes Wort / Satzteil / freie Äußerung: dieselbe fortlaufende Erkennung wie beim ganzen Text.
// Stoppt kurz nach der ersten erkannten Äußerung, beim Antippen (stop) oder nach maxMs.
export function listenShort(referenceText, { pronunciation = true, maxMs = 12000, afterSpeechMs = 900 } = {}) {
  let r;
  try { r = recognizer(referenceText, { pronunciation }); } catch (e) { return { started: Promise.reject(e), done: Promise.reject(e), stop() {} }; }
  const segments = [];
  const texts = [];
  let error = null, heard = false, stopped = false, timer = null, maxTimer = null;
  let resolveDone;
  const done = new Promise((res) => { resolveDone = res; });
  const stop = () => {
    if (stopped) return; stopped = true;
    clearTimeout(timer); clearTimeout(maxTimer);
    const fin = () => { try { r.close(); } catch {} resolveDone({ segments, text: texts.join(" ").trim(), heard, error }); };
    try { r.stopContinuousRecognitionAsync(fin, fin); } catch { fin(); }
  };
  r.recognizing = () => { heard = true; clearTimeout(timer); };
  r.recognized = (s, e) => {
    if (e.result.reason === SDK().ResultReason.RecognizedSpeech) {
      segments.push(jsonOf(e.result));
      if (e.result.text) texts.push(e.result.text);
      clearTimeout(timer);
      timer = setTimeout(stop, afterSpeechMs);
    }
  };
  r.canceled = (s, e) => { if (e.reason === SDK().CancellationReason.Error) error = e.errorDetails || "Fehler"; stop(); };
  const started = new Promise((res, rej) => {
    r.startContinuousRecognitionAsync(() => { maxTimer = setTimeout(stop, maxMs); res(); },
      (err) => { stopped = true; try { r.close(); } catch {} rej(new Error(String(err))); });
  });
  return { started, done, stop };
}
