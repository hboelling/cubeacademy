# Testprotokoll V43.0.0 – 23.12.2026
Basis: unverändertes V42.0.0 Release (SHA-256 eb7cba48b6ecba1a0aea2e0d8f3c66450e7dd47edd28d345a56e8bcc667da8ca). Ausführung unter Node v24.24.0.
| Prüfung | Beobachtung |
|---|---|
| npm run verify (finaler Node-Quellstand) | Build erfolgreich, **313/313 Tests bestanden**, 0 Fehler |
| Statische Preview: npm run build + npm test | 242/242 Tests, 0 Fehler |
| npm audit --json + npm audit --omit=dev --json | jeweils 0 zum Prüfzeitpunkt gemeldete Schwachstellen |
| Invite-CLI | Ausgabe mit synthetischer Konfiguration erzeugt, HMAC Gültigkeit unabhängig geprüft, kein Code protokolliert |
| Closed-Mode-Guards | Preflight und Server verweigern offenen Modus bei --require-beta, HTTP-Smoke lehnt offenen Modus ab |
| HTTP-Integration mit objyDB-Mock | Einladung/ungültige Einladung, Bestätigung, alte Sitzung ausgeschlossen, Wiederstart, CAS, Feedback, freiwillige Freigabe, Admin-Aggregat, Export, Löschung des Feedbacks, Entzug |
| Browser (Desktop, statische Vorschau) | Startseite → Beta-Lernpfad, Feedback auswählen/freiwillig lokal speichern; Freies Spiel, 3D-Ebenendrehung und Rückgängig: Zugzahl 2 → 3 → 2 und korrekte Sticker 15 → 13 → 15 |
| Production-Build | Vite erfolgreich; bestehende Warnung: Hauptchunk > 500 kB minifiziert, kein Funktionsfehler |
| Echte objyDB/SMTP/HTTPS/mehrere reale Geräte | Nicht durchgeführt; Staging-Abnahme erforderlich |
| Reale freiwillige Testpersonen | Keine eingeladen; kein empirischer Lernnachweis |
