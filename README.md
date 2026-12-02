# Genau lesen

Lese-App für Grundschulkinder (Klassen 2–4, Deutsch als Zweitsprache) nach dem Prinzip des wiederholten Lautlesens.

## Stand: Technik-Test

`index.html` ist ein Machbarkeitstest für das iPad:

1. **Azure-Zugang** – Schlüssel und Region eintragen (bleiben nur auf diesem Gerät gespeichert), Verbindung testen.
2. **Text vorlesen** – Aufnahme, Azure Pronunciation Assessment (de-DE), Auswertung nach der Entscheidungstabelle aus Systemprompt v8 und Anzeige der gelben Markierungen. Schwellenwerte sind einstellbar.
3. **Einzelnes Wort üben** – Einzelwort-Auswertung und Aussprachevorbild (Tempo 0,7).
4. **Vorlesestimme** – Azure-Stimmen zum Vergleichen (Tempo 0,85).

Tonaufnahmen werden nicht gespeichert.

Verwendet das Azure Speech SDK für JavaScript (`vendor/`, MIT-Lizenz) und die Schrift Andika (SIL Open Font License).
