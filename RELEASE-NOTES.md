# V40 – Product Experience

Siehe [Release Notes V40](RELEASE-NOTES-V40.md) und [Go-live Checkliste](GO-LIVE-CHECKLIST.md).

# Cube Academy V39.0.0 – Adaptives Training zur vollständigen Selbstständigkeit

## Lernkonzept
- Neuer Modus in Lernreise, weiteren Spielmodi und im V38-Lösungsdialog. Pro kumulativem Anfängerziel (weißes Kreuz, weiße Ecken, mittlere Ebene, gelbes Kreuz, gelbe Kanten, gelbe Ecken, vollständige Lösung) getrennte Unterstützungsstufen.
- **Erklärt:** Zielbeschreibung, fachliche Begründung und aktuelle Zielmerkmale. **Reduziert:** nur Zielbeschreibung. **Ohne Coach:** nur Name des Lernziels. Kein automatischer Lösungsvorschlag. Eine ohne angeforderte Hilfe gelöste Übung reduziert die Unterstützung um eine Stufe; bei Hilfe, Abbruch oder Limit erhöht sie sich wieder um eine Stufe (höchstens Erklärt).
- Zwei unterschiedliche Startstellungen ohne Coach und ohne angeforderte Hilfe im aktuellen ununterbrochenen Nachweisverlauf bestätigen eine Technik. Unterstützte Versuche, Abbruch oder Limit unterbrechen diesen Nachweis. Keine XP für diese Versuche. Wiederholte identische Zustände erhöhen den Nachweis nicht.
- Zustandsbezogene Übungsvarianten aus dem bestehenden Transferkatalog. Bevorzugt noch nicht im verfügbaren V34/V37/V38/V39-Verlauf gesehene Stellungen, dann andere als im jüngsten V39-Verlauf. Die begrenzten Kataloge erlauben später bekannte Wiederholungen; keine Garantie absolut unbekannter Fälle.
- Nach wiederholtem Zustand oder ab 20 Drehungen bietet der Coach freiwillige Hilfe an. Diese Beobachtung ist kein Fehlernachweis und löst keine automatische Abwertung aus. Denkhilfe und danach konkret berechnete Drehhilfe müssen bewusst angefordert werden. Die Hilfe bleibt im Versuch gespeichert. Workerroute wird gegen echte Würfelzustände geprüft, Abweichungen werden neu berechnet. Bereits gelöste Bereiche dürfen innerhalb einer Zugfolge vorübergehend geöffnet werden; das tatsächliche Ziel und anfänglich erfüllte Merkmale müssen am Ende stimmen.
- Nach beendetem unvollständigem Volltest das noch offene kumulative Ziel als Übungsansatz; sonst Empfehlung aus zuletzt benötigter Hilfe/Abbruch; ansonsten beobachtete V38-Dialogfehler und fällige V37-Wiederholung für noch nicht trainierte Techniken, danach das nächste nicht bestätigte Ziel. Bestehende Daten werden nicht als V39-Nachweis übernommen und bleiben unverändert.
- Vollständiger Selbsttest jederzeit möglich, neuer legaler 20-Züge-Mischwürfel, keine Teilzielanzeige, kein Coach, keine Rückgängig-Funktion. Ausschließlich ein vollständig gelöster Zustand zählt. Zwei unterschiedliche vollständige Mischwürfel im gespeicherten Volltest-Verlauf bestätigen das zweite Abzeichen. Der Versuch ist ohne Zeitdruck, begrenzt auf 480 ausgeführte Drehungen.
- Technikversuche maximal 160 Drehungen und zwei Hilfen. Je sechs abgeschlossene Versuche pro Technik und sechs Volltests, ein aktiver Versuch, zwei rollierende Abzeichen. Aktive Übungen, Unterbrechungen und Nachweise über Neuladen und Serverneustart hinweg gespeichert. Kein freies LLM, keine zusätzlichen Bibliotheken, keine externe Hilfe-Kontrolle.

## objyDB
Additiv `playerProgress.profile.autonomyTraining` (Version 1) innerhalb der bestehenden zentralen Collection. Kein Tenant und keine neue Collection. POST `/api/v1/game/autonomy-training`: start (scope), turn (runId, move), hint/stop (runId), jeweils revision und actionId. Server bestimmt Startstellung, Unterstützungsstufe, Zeit, Ergebnis und Nachweise über legale Replay-Drehungen. Bestehende Session-, Origin-, Rate-Limit- und CAS-Prüfungen. Statische Vorschau ohne Backend speichert ausschließlich lokal im Browser.

## Grenzen
Die abgestuften Hilfen gelten für die sieben Ziele der Anfängermethode, nicht für fortgeschrittene CFOP-Einzelalgorithmen. Volltest-Erfolge belegen beobachtete App-Aktionen, keine sichere Übertragung auf reale Würfel. Externe Hilfsmittel sind nicht kontrollierbar, der Gaststand kann lokal manipuliert werden. Rollierende Nachweise können bei Hilfe, Abbruch oder Verdrängung aus dem begrenzten Verlauf entfallen. Kein produktiver objyDB-/SMTP-Test, keine externe Penetrationsprüfung, kein aktueller CVE-Scan.

## Release-Prüfung
Siehe SECURITY-REVIEW-V39.md.
