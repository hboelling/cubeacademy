## V44 – zusätzliche Admin-Abnahme vor Going-live

- [ ] Native Collections, CAS, Template 1.1 und neues begrenztes V44-Servicekonto in Staging geprüft.
- [ ] /admin mit echten bestätigten Betreiberkonten und TOTP auf Zielinfrastruktur getestet; normale Spieler/alte Admin-APIs ohne Rechte.
- [ ] TOTP-Seeds im Vault, unabhängiger Audit-Key, Clock/NTP, Verlust-/Rotationsprozess.
- [ ] Sperre/Sitzungswiderruf, Registrierungspause, Wettbewerbsanmeldung sowie Audit-Fehlerfälle und Restore getestet.
- [ ] Datenschutz-Zweck, Audit-Retention und Zugriffe freigegeben; keine produktiven Daten in Vorschau.

# Cube Academy – Go-live Checkliste (Stand V43.0.0)

Ziel: öffentlicher Betrieb erst nach dokumentierter Abnahme. Checkboxen markieren keine Schätzung, sondern tatsächlich belegte Prüfungen. Verantwortliche, Datum, Umgebung und Nachweis bei der jeweiligen Abnahme ergänzen. Keine produktiven Zugangsdaten in diese Datei eintragen.

## Gate A – V40 Product Experience
- [x] Drei Einstiegspfade und klare Rücknavigation zur Startseite.
- [x] Persönliche Empfehlung, tatsächlicher Fortschritt und freiwillige Gast-Lernhistorie getrennt von autoritativen Konto-Nachweisen.
- [x] Tests des bestehenden Lern- und Wettkampfsystems weiterhin bestanden.
- [x] Gastfunktionen im Desktop-Browser geprüft; Feedback erzeugt nur einen freiwilligen Mailentwurf.
- [ ] Neue Teilnehmer ohne Vorwissen: Onboarding vom frischen Browser bis zum ersten selbst gelösten Würfel beobachten.
- [ ] Mobile Abnahme (iOS Safari, Android Chrome, Desktop Chrome/Firefox/Edge, Tastatur, reduzierte Bewegung, Touch-Navigation und 320px Breite); Kamera, Foto und Stimme separat mit funktionierenden Berechtigungen.
- [ ] Auf repräsentativem Gerät/Mobilnetz Ladezeiten und Interaktionslatenz messen. Basis-Bundle bei Bedarf weiter teilen.

## Gate B – Account & Privacy (V41)
- [x] Profil/Konto, Passwortwechsel, Sitzungswiderruf, Export, Löschanforderung und Offline-Bereinigung verknüpfter Spieldaten implementiert; HTTP-Tests mit objyDB-Mock bestanden.
- [ ] Echte Datenbankmigration und Bereinigung auf Staging, Backup-/Log-Löschprozess und verbindliche Bearbeitungsfrist abnehmen.
- [x] Anzeigenamen, Opt-in für Ranglisten und gesondert berechtigte Administratorsperre implementiert.
- [ ] Missbrauchsmeldung über Betreiberkontakt und dokumentierte Supportzuständigkeit, Reaktion, Nachweis und Aufbewahrung verbindlich organisieren.
- [ ] Zweck, Rechtsgrundlage, Empfänger, Hosting, SMTP, Logs/Fristen, ggf. Drittlandübermittlung, Browser-Sprachdienste und Umgang mit minderjährigen Nutzern klären. Finalen Datenschutztext prüfen und freigeben. Kein Tracking ohne separate Entscheidung.
- [ ] Impressum und Datenschutz mit endgültiger Domain und tatsächlicher Betriebskonfiguration prüfen.

## Gate C – Production Security & Operations (V42)
- [x] Betriebswerkzeuge implementiert: minimale Probes, authentifizierte lokale Metriken, strukturierte Logs, Work-/Verbindungslimits, Graceful Shutdown, getrennte DB-Rechte, Staging-CAS-Check, verschlüsselter logischer Snapshot/Restore und lokale Load-Checks.
- [ ] Native objyDB-Rechte und echte SMTP-/HTTP-End-to-End-Prozesse auf der Zielversion verifizieren; V41-Admin-Servicekonto ersetzen. V42 ist ein Release für Staging-Abnahme, keine öffentliche Freigabe.
- [ ] Betriebsspezifische Nginx-/systemd-/Monitoring-Konfiguration, Backup-/Restore-Test und Alarmzustellung vor Beta aktivieren.
- [ ] Getrennte Staging-Installation mit echter objyDB, SMTP, HTTPS; native CAS- und Protokollannahmen praktisch bestätigen. Single-DB, kein Tenant, kein Redis.
- [ ] Servicekonto der objyDB mit minimalen erforderlichen Rechten, Bootstrap-Zugang anschließend entfernen; HTTPS und lokale Proxy-Grenzen prüfen.
- [ ] Registrierung, Double-Opt-In, Zustellung, Login, Sessionablauf, Reset, parallele Konten, voluntary guest import, Konflikte, Logout und erneute Anmeldung end-to-end.
- [ ] Multi-User-Verhalten: reale gleichzeitige Duelle und Ranglisten, serverseitige Ziele und XP, SSE-Reconnect und Verbindungsabbruch.
- [ ] Belastungstests mit vereinbartem Zielwert und realistischen Daten (auch große Profile und Wettbewerbsobjekte); CPU/RAM, API-Latenz, CAS-Konflikte, SSE/DB-Lesezugriffe dokumentieren. Prozesslokale Rate-Limits und SSE-Grenzen beachten. Kein ungetesteter Mehrinstanzbetrieb.
- [ ] Abhängigkeiten anhand aktueller Sicherheitsdaten prüfen, vollständiger Sicherheitsreview, abgesicherte Header/TLS, Secret-Handling, Eingabeprüfung und Rechteisolierung; Findings beheben oder ausdrücklich bewerten.
- [ ] Monitoring, Alarmierung, Logrotation und Aufbewahrung; Wiederanlauf bei DB-/SMTP-Störungen.
- [ ] Verschlüsseltes Backup für Datenbank und Konfiguration, Restore in getrennte Umgebung, Rollback mit neueren Profildaten testen.
- [ ] `npm run verify`, `npm run preflight`, `npm run smoke -- https://<Zieldomain> --require-account`, danach tatsächliche Mailzustellung prüfen. Keine echte Konfiguration in der Vorschau hinterlegen.

## Gate D – Closed Beta (V43)
- [x] Persönliche zeitbegrenzte, E-Mail-gebundene Einladungen und serverseitige Allowlist für Registrierung, Login und Sitzungen implementiert.
- [x] Beta-Lernpfad und freiwilliges strukturiertes Feedback mit geschützter Gruppenauswertung, Widerruf durch Entfernen, ohne XP; automatisierte Mock-Tests und lokale Browservorschau.
- [ ] Closed-Modus auf Staging erzwingen, `npm run preflight -- --require-production --require-beta` und `npm run smoke -- https://<Zieldomain> --require-beta` erfolgreich; tatsächliche DB/SMTP/HTTPS/Betriebsprüfungen dokumentieren.
- [ ] Einladungen privat an ausgewählte Teilnehmer übergeben, Datenschutz und Beobachtungsplan freigeben. Kein öffentlicher Testlink mit Kontodaten oder Secrets.
- [ ] Freiwillige 15–25 Anfänger als Planungsgröße, tatsächliche Teilnehmer und Einwilligungen dokumentieren. Siehe PILOT.md.
- [ ] Erster echter gelöster Würfel, Transfer auf unbekannte Mischung, Lösung ohne Hilfe, Abbrüche/Fehlkonzepte, qualitative Rückmeldungen.
- [ ] Ergebnisse nur gemäß vereinbartem Datenschutz auswerten. Keine frei erfundenen Erfolge oder Zeiten.
- [ ] Blockierende UX- und technische Fehler beheben.

## Gate E – Release Candidate und öffentliches Produkt (geplant V44)
- [ ] Finaler Release aus geprüftem Quellstand, Prüfsummen, Installation aus ZIP, dokumentierter Verantwortlicher, Rollback.
- [ ] Domain, Marke, eigenständiger Markenauftritt und externe Aussagen prüfen; Startseite/FAQ/Support, suchmaschinenfreundliche Metadaten, Sitemap und später geeignete Indexierung für tatsächliche öffentliche Domain.
- [ ] Freigabe sämtlicher vorheriger Gates durch verantwortliche Betreiber, Tests und Nachweise dokumentiert. Erst dann öffentliche Registrierung und Go-live.
