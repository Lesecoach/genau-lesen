# Genau lesen

Lese-App für Grundschulkinder (Klassen 2–4, Deutsch als Zweitsprache) nach dem Prinzip des angeleiteten, wiederholten Lautlesens. Grundlage sind der **Systemprompt v8 – KI-Lesecoach** und die Design-Vorgaben „App-Entwicklung“.

Online: https://lesecoach.github.io/genau-lesen/ · Technik-Test: https://lesecoach.github.io/genau-lesen/test.html

## Aufbau

| Bereich | Inhalt |
|---|---|
| Kinderbereich | Tier antippen → Begrüßung → Text lesen (Starten / Fertig gelesen) → Rückmeldung mit gelben Markierungen → Wörter üben (eigener Versuch, Vorbild, höchstens 3 Versuche) → bis zu 3 reguläre + 2 freiwillige Durchgänge → Abschluss. Sprechblasen-Knopf für Fragen an den Coach. |
| Lehrkraftbereich (Schloss, PIN) | Kinder als Tier anlegen, Texte einfügen oder hochladen (Word, PDF, TXT) und zuweisen, Übersichten je Tier, Einstellungen (Zugangsschlüssel, Modell, Stimme, Tempo, Schwellenwerte, PIN, Zurücksetzen). |

## Technik (Prototyp)

- Statische Web-App auf GitHub Pages, auf dem iPad über „Zum Home-Bildschirm“ wie eine App nutzbar.
- **Azure Speech** (de-DE): Pronunciation Assessment für Lesung und Einzelwörter, freie Spracheingabe, Vorlesestimmen.
- **Claude** (Claude API, Standard: Claude Haiku 5.5) übernimmt den Lesecoach nach Systemprompt v8 (`app/systemprompt.js`). Antworten kommen als JSON. Antwortet Claude nicht, wiederholt die App die Anfrage einmal und nutzt danach feste Sätze und die Entscheidungstabelle (`app/eval.js`).
- Daten (PIN als Hash, Tiere, Texte, Ergebnisse, Einstellungen inkl. Schlüssel) liegen **nur im Browser des jeweiligen Geräts**. Tonaufnahmen werden nicht gespeichert, Namen nicht erfasst.

Für den Einsatz mit Kindern ist ein kleiner Server vorgesehen, der die Schlüssel verwahrt und die Daten geräteübergreifend speichert.

## Dateien

- `index.html`, `app/` – die App
- `test.html` – Technik-Test mit Azure-Rohdaten
- `vendor/` – eingebundene Bibliotheken (Azure Speech SDK, Anthropic SDK, mammoth, pdf.js); neu erzeugen mit `npm install && npm run vendor`

Schrift: Andika (SIL Open Font License).
