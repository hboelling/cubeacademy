# V21 – Praxistest mit echten Anfängern

## Ziel
Herausfinden, ob Anfänger die Grundprinzipien verstehen, auf andere Würfelzustände übertragen und einen vollständig gemischten Würfel ohne interne Hilfe lösen. V21 stellt die Testinstrumente bereit, führt aber noch keine Studie mit echten Teilnehmenden durch.

## Ablauf des Pilotprojekts
1. Auf einer Staging-Installation mit echter objyDB und SMTP zuerst V20-Betriebschecks (DEPLOYMENT.md) durchführen. Ein eigenes bestätigtes Administratorkonto anlegen. Nur freiwillige, einwilligende Testpersonen einladen; Nutzung der Academy ist auch ohne Statistikfreigabe möglich.
2. Testgruppe vorab festlegen, beispielsweise 15–25 tatsächliche Anfänger als **Planungsgröße**, keine vorhandenen Teilnahmen. Per Selbstauskunft kennzeichnen, ob noch nie ohne Hilfe gelöst. Einmalige Testinstruktion: Vortest vor weiterer Übung, keine externen Hilfen in Vor-/Nachtest und unabhängigen Löseversuch. Keine Beaufsichtigung durch Software.
3. In der Lernreise „Praxistest beginnen“. Sechs Vorwissensaufgaben (vier Auswahlfragen, zwei echte Einzelzug-Aufgaben) mit verzögerter Rückmeldung. Für jedes falsch beantwortete Konzept wird eine andere Übungsaufgabe angeboten, mit konkreter Erklärung und bis zu 20 Fehlversuchen. Nach dem Maximum kann die Lernphase fortgesetzt werden; kein Kompetenznachweis allein aus dem Übungsabschluss.
4. Teilnehmer lernen beliebig lange in der vorhandenen Academy. Die Anzahl selbstständig bestandener Techniken wird beim Start und beim Abschluss des Nachtests gespeichert. Keine fiktiven Trainingsminuten. Nachtest startet ausdrücklich nach der Übungsphase; sechs alternative Aufgaben prüfen dieselben Konzepte. Der anschließende neue, mit 20 Zügen gemischte Würfel hat keine Hilfen, kein Zeitlimit, höchstens 2.000 Züge; ein abgebrochener Versuch zählt nicht als gelöst. Keine zusätzliche XP. Das Abbrechen oder Löschen beendet nicht die normale Academy.
5. Regelmäßig im Administratorbericht prüfen: Anteil abgeschlossener Paarvergleiche, mittlere Punktzahl in Vor-/Nachtest derselben Teilnehmer, Fehlkonzepte, erneut falsch beantwortete Konzepte sowie wiederholte Übungsfehler, beendete und gelöste Komplettversuche (sofern Schwellen erreicht). Qualitative Beobachtungen separat mit Einwilligung erheben. Bei wenigen Personen oder unterdrückten Zellen keine Zahlen erraten.
6. Nach einer Lernphase (z. B. 1–2 Wochen, als Vorschlag) separat die freie Lösung mit einem unbekannten realen Würfel beobachten; Kamera-/Mikrofon-Kompatibilität auf Zielgeräten testen. Ein beobachteter Lösungsnachweis ist aussagekräftiger als Selbstauskunft oder Quiz. Kein behaupteter Kausalnachweis: Vorwissen, Vorübung, externe Hilfen, Selektions- und Wiederholungseffekte bleiben mögliche Einflüsse.

## Administrator einrichten
In geschützter .env auf dem Node-Server:
```dotenv
PILOT_ADMIN_EMAILS=admin@example.invalid
PILOT_COHORT_EMAILS=person1@example.invalid,person2@example.invalid
```
Beispieladressen durch echte, bestätigte Konten ersetzen; maximal 10 Administratoren, 100 Teilnehmeradressen. Nach Änderung Dienst neu starten. Die vorhandene Kontenanmeldung und Sitzungsprüfung bleiben verbindlich; GET /api/v1/pilot/report ist ausschließlich für diese Administratoren zugänglich (vier Abrufe pro Minute und Admin-Prozess). Benutzer können keine Administratorrolle oder fremde Teilnehmerlisten anfordern. Die Liste ist bewusst fest, um flexible kleine Filter und Vollscans der DB zu vermeiden. Diese einfache Allowlist ist kein umfassendes RBAC-System. Im angemeldeten Admin-Konto Praxistest öffnen und „Gruppenbericht abrufen“.

Der Bericht enthält nur freigegebene Anfänger der konfigurierten Gruppe. Mindestens fünf Teilnahmen sind erforderlich; gepaarte Kennwerte brauchen mindestens fünf vollständige Paare. Bei Fehler-/Lösezählungen wird zusätzlich jede Zelle unterdrückt, wenn sie oder ihre Komplementgruppe weniger als fünf Personen umfasst. Dadurch sind insbesondere kleine Testgruppen oft nicht detailliert auswertbar. Der Bericht ist aggregiert und enthält keine IDs, Namen, E-Mails, einzelnen Antworten oder einzelnen Zugfolgen. Durch wiederholte Abrufe und Veränderungen der Gruppe kann trotzdem ein Rückschlussrisiko verbleiben; deshalb keine Zusage vollständiger Anonymität. Admins müssen die Gruppe konstant halten und Berichte nur für den Lernzweck nutzen.

## Datenverantwortung
Praxistest-Daten bleiben im bestehenden Kontoprofil; Share ist standardmäßig false, separate Checkbox jederzeit widerrufbar. Ein Reset löscht den aktuellen Versuch samt Freigabe im laufenden Datenbestand; vorhandene Backups folgen dem separaten betrieblichen Aufbewahrungsplan. Kein automatischer Zeitablauf im Release; vor dem echten Pilotbetrieb den Zweck, Aufbewahrungszeitraum, Datenschutzinformation, Verantwortlichkeit und Löschprozess festlegen. Gastdaten bleiben lokal und werden nicht zur Statistik gezählt. Keine Rohvideos, Tonaufnahmen oder versteckte Telemetrie.

## Abnahme auf eigener Infrastruktur
Live-objyDB, SMTP, E-Mail-Bestätigung, mehrere Sitzungen, CAS-Konflikte, Neustart, Zugriffskontrolle, Freigabe/Widerruf, 5er-Schwelle und abgeschlossene Lösung in Staging testen. Die automatisierten Tests verwenden den bestehenden objyDB-HTTP-Mock, keine Produktionsdatenbank. Statische ChatGPT-Vorschau ohne Backend zeigt den individuellen Test, nicht den echten Admin-Gruppenbericht. Prüfe V20-Hinweise zu CSP, Backups, Sicherheitsprüfung und Betrieb weiterhin.
