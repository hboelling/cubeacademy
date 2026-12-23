# Testbericht Cube Academy V44.0.0

Stand: 23.12.2026
Umgebung: Node.js v24.24.0, npm 11.21.3.

Ausgeführt: npm run verify (Produktions-Build einschließlich Build-Manifest, danach Node-Test-Runner mit --test-concurrency=4).

| Ergebnis | Anzahl |
|---|---:|
| Tests | 319 |
| Bestanden | 319 |
| Fehlgeschlagen | 0 |
| Übersprungen | 0 |

Regression: alle 313 Tests aus V43 weitergeführt; erwartete Collection-/Template-Liste des Bootstrap-Tests an die additive V44-Migration angepasst. Sechs neue Tests bzw. Testgruppen:
1. TOTP RFC-Vektoren inklusive Zukunftsschrittgröße, Zeitfenster und Seed-Erzeugung.
2. Admin-Config, RBAC, nicht erlaubter MFA-Downgrade und getrennte Secrets.
3. Neue Wettbewerbsteilnahme blockieren, bereits gestartete Runden nicht löschen.
4. Production-Build enthält Admin-HTML/JS/CSS, keine Demo-Identitäten bzw. Demo-Chunks.
5. Authentifizierte HTTP-Integration mit objyDB-Mock: anonyme/Spieler/rollenfremde Ablehnung, Legacy-API abgewiesen, Origin, Passwort, TOTP-Replay und Sitzung, Keyset-Paging ohne Passwort-Hashes, geschützte Admin-Ziele, Kontosperrung/Freigabe/Sitzungswiderruf, CAS-Registrierungspause und Konkurrenzkonflikt, Wettbewerbsanmeldung, persistentes Audit (auch Prüfen bei Konflikt), verschlüsseltes V44-Backup und MFA-Row-Bereinigung.
6. V43→V44-Upgrade anhand Mock-DB, additive Template-Migration, unveränderte Events, alte Grant-Liste abgelehnt, neuer Serviceuser mit Minimalrechten.

Browser-QA: lokale statische V44-Vorschau geladen, Footer-Link Administration geöffnet, Dashboard visuell geprüft, Einstellungen geöffnet, Demo-Registrierungspause bestätigt, Audit-Eintrag kontrolliert und aktualisiertes Dashboard beobachtet. Private Veröffentlichung vom Hosting-Dienst erfolgreich bestätigt. Der direkte Live-Browser-Aufruf wurde aufgrund der externen Sign-in-Schranke nicht erneut verifiziert. Die Vorschau enthält ausdrücklich nur fiktive Admin-Daten. Das Node.js-Release enthält keine erreichbare Demo-Admin-Funktion.

Build-Hinweis: bestehender großer Academy-JS-Chunk >500 kB; Build erfolgreich. Keine neuen Abhängigkeiten. Keine unabhängige Penetrationsprüfung oder aktueller Online npm-Audit. Native objyDB, echter SMTP, TLS und Last wurden auf Zielserver noch nicht geprüft. Keine echten Konten verändert. Details: SECURITY-REVIEW-V44.md, ADMINISTRATION-V44.md.

Release-Smoke: vollständiges ZIP frisch in ein neues temporäres Verzeichnis entpackt; npm ci --omit=dev --ignore-scripts --offline erfolgreich (eine Laufzeitabhängigkeit), Build-only-Preflight ok, Node-Gastserver gestartet, HTTP-Smoke ok (Health/Readiness, Assets, Security-Header, rechtliche Seiten, /admin, verweigerte anonyme Admin-API, nichtöffentliche Metrics). Diese lokale Prüfung ersetzt keinen Produktions-Preflight mit realer objyDB/SMTP.
