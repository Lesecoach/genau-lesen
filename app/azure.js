// Azure Speech: Aufnahme mit Ausspracheauswertung, freie Spracheingabe, Sprachausgabe.
const SDK = () => window.SpeechSDK;
let cfg = { key: "", region: "westeurope", voice: "de-DE-KatjaNeural" };

export function configure({ azureKey, azureRegion, voice }) {
  cfg = { key: (azureKey || "").trim(), region: azureRegion || "westeurope", voice: voice || "de-DE-KatjaNeural" };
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

// ---------- Audio (iPad: Wiedergabe im Tipp-Moment freischalten) ----------
let ctx = null;
let current = null; // laufende Wiedergabe
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* ohne Audio weiter */ }
}
export function stopSpeaking() {
  if (current) { try { current.stop(); } catch {} current = null; }
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {}
}
function playBuffer(arrayBuffer) {
  return new Promise((resolve, reject) => {
    if (!ctx) unlockAudio();
    const pr = ctx.decodeAudioData(arrayBuffer.slice(0), (buf) => {
      stopSpeaking();
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(ctx.destination);
      src.onended = () => { if (current === src) current = null; resolve(); };
      current = src; src.start(0);
    }, (e) => reject(e || new Error("decode")));
    if (pr && pr.catch) pr.catch(() => {});
  });
}
const escXml = (s) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));

const cache = new Map(); // gleiche Sätze nicht neu erzeugen
function synth(text, rate) {
  const k = cfg.voice + "|" + rate + "|" + text;
  if (cache.has(k)) return Promise.resolve(cache.get(k));
  return new Promise((resolve, reject) => {
    let c;
    try { c = speechConfig(); } catch (e) { reject(e); return; }
    c.speechSynthesisOutputFormat = SDK().SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3;
    const s = new (SDK().SpeechSynthesizer)(c, null);
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="de-DE"><voice name="${cfg.voice}"><prosody rate="${rate}">${escXml(text)}</prosody></voice></speak>`;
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

function webSpeech(text, rate) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE"; u.rate = rate;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith("de"));
    if (v) u.voice = v;
    u.onend = resolve; u.onerror = resolve;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  });
}

// Verbindungstest: Azure-Sprachausgabe ohne Rückfall auf die Gerätestimme.
export async function testConnection(text) {
  const audio = await synth(text, 0.85);
  await playBuffer(audio);
}

// Spricht Text; fällt auf die Gerätestimme zurück, wenn Azure nicht geht.
export async function speak(text, rate = 0.85) {
  if (!text) return;
  try {
    const audio = await synth(text, rate);
    await playBuffer(audio);
  } catch {
    await webSpeech(text, rate);
  }
}

// ---------- Aufnahme ----------
function recognizer(referenceText, { pronunciation = true } = {}) {
  const c = speechConfig();
  c.setProperty(SDK().PropertyId.Speech_SegmentationSilenceTimeoutMs, "1500");
  c.setProperty(SDK().PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "8000");
  const r = new (SDK().SpeechRecognizer)(c, SDK().AudioConfig.fromDefaultMicrophoneInput());
  if (pronunciation) {
    const pa = new (SDK().PronunciationAssessmentConfig)(referenceText,
      SDK().PronunciationAssessmentGradingSystem.HundredMark,
      SDK().PronunciationAssessmentGranularity.Phoneme, true);
    pa.applyTo(r);
  }
  return r;
}
const jsonOf = (result) => JSON.parse(result.properties.getProperty(SDK().PropertyId.SpeechServiceResponse_JsonResult) || "{}");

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
        cancel: () => { try { r.stopContinuousRecognitionAsync(() => r.close(), () => r.close()); } catch {} },
      });
    }, (err) => { try { r.close(); } catch {} reject(new Error(String(err))); });
  });
}

// Ein Wort / Satzteil: stoppt selbst bei einer Pause.
export function readOnce(referenceText, { pronunciation = true } = {}) {
  return new Promise((resolve, reject) => {
    let r;
    try { r = recognizer(referenceText, { pronunciation }); } catch (e) { reject(e); return; }
    r.recognizeOnceAsync((result) => {
      try { r.close(); } catch {}
      if (result.reason === SDK().ResultReason.RecognizedSpeech) {
        resolve({ segments: [jsonOf(result)], text: result.text || "" });
      } else if (result.reason === SDK().ResultReason.Canceled) {
        const d = SDK().CancellationDetails.fromResult(result);
        if (d.reason === SDK().CancellationReason.Error) reject(new Error(d.errorDetails || "Fehler"));
        else resolve({ segments: [], text: "" });
      } else {
        resolve({ segments: [], text: "" }); // nichts gehört
      }
    }, (err) => { try { r.close(); } catch {} reject(new Error(String(err))); });
  });
}

export const listenFree = () => readOnce("", { pronunciation: false });
