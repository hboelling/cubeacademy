> **V44-Upgrade:** Vor einem V43→V44-Upgrade zuerst [ADMINISTRATION-V44.md](ADMINISTRATION-V44.md) beachten. Die neuen Rechte, TOTP-Konfiguration, Backup-v2 und additive Wettbewerb-Migration sind verbindlich.

# Cube Academy V43 – Installation und Betrieb

## Server über Git aktualisieren (ab V44.1)

Der Server holt neue Versionen selbst aus dem Git-Branch `main`. Dateien nicht von Hand auf den Server kopieren.

1. Änderungen committen und nach GitHub übertragen.
2. Auf dem Server als root `cube-update` ausführen. Vorher ansehen: `cube-update --status`. Nur bauen und prüfen: `cube-update --nur-bauen`.

`deploy/update-from-git.sh` baut abgeschottet ohne Zugriff auf Zugangsdaten, prüft Build, Datenbank und Mailserver mit dem Dienstkonto, erstellt eine Sicherung und schaltet erst dann um. Bis dahin läuft die alte Version. Startet die neue nicht, wird die vorherige wieder eingeschaltet. Jede Version liegt unter `/opt/cube-academy/releases/<Version>-<Commit>`.

Einmalig einrichten: `/usr/local/sbin/cube-update` mit dem Inhalt `#!/bin/sh` und `exec bash /opt/cube-academy/current/deploy/update-from-git.sh "$@"`. Vorausgesetzt werden git, corepack, python3 und `/usr/local/sbin/cube-backup`.

## Nachtlauf: Sicherung und Löschungen

`cube-backup.timer` startet täglich um 3:15 Uhr (Europe/Berlin) `deploy/backup.sh --mit-loeschungen`. Die App steht dabei einige Sekunden. Erst wenn die Sicherung erstellt und geprüft ist, werden endgültig gelöscht: Konten mit Löschantrag samt Einladung (bis zu 20 je Nacht), Sitzungen 7 Tage nach Ablauf und Registrierungen, die 7 Tage lang nicht bestätigt wurden. Schlägt eine Löschung fehl, laufen die übrigen weiter, die App startet trotzdem, und der Dienst meldet einen Fehler (`systemctl status cube-backup`, `journalctl -u cube-backup`). `cube-backup` ohne Zusatz sichert nur; so ruft es auch `cube-update` auf.

Einmalig einrichten: `/usr/local/sbin/cube-backup` mit dem Inhalt `#!/bin/sh` und `exec bash /opt/cube-academy/current/deploy/backup.sh "$@"`, `deploy/cube-backup.service` und `deploy/cube-backup.timer` nach `/etc/systemd/system` kopieren, `BACKUP_KEY` nur in `/etc/cube-academy/backup.env` (0600). Die Fristen lassen sich mit `PRIVACY_UNCONFIRMED_DAYS` und `PRIVACY_EXPIRED_SESSION_DAYS` ändern; dann auch datenschutz.html anpassen.

Ändert eine Version die Datenbank-Templates, zusätzlich `scripts/init-db.mjs` mit temporären Bootstrap-Zugangsdaten ausführen (ADMINISTRATION-V44.md). Das macht `cube-update` absichtlich nicht.

## Upgrade von V42 (Closed Beta)

Keine neue Collection und keine Template-Migration: das optionale Feedback wird additiv in `playerProgress.profile.beta` gespeichert. Bestehende Konten und Lernstände bleiben erhalten. Für die echte geschlossene Testphase **bewusst** `BETA_MODE=closed`, `BETA_INVITE_KEY` und `BETA_ALLOWED_EMAILS` setzen, vorhandene Beta-Admins in die Liste aufnehmen. Offener Modus bleibt aus Kompatibilitätsgründen möglich. Kein echter Backend-Zugang in der statischen Vorschau. Ablauf, Startwächter, Einladungserzeugung und Datenschutz im [Beta-Betriebshandbuch](BETA-RUNBOOK.md).

## Upgrade von V41 (V42 Produktionsbetrieb)

Siehe das vollständige [V42-Betriebshandbuch](OPERATIONS-V42.md). V42 verlangt in Produktion ein separates eingeschränktes Runtime-Konto. V41-Servicekonten können Administratoren sein: neues Konto per Produktions-Bootstrap bereitstellen, altes Konto kontrolliert absichern, Bootstrap-Secrets aus Laufzeit entfernen. Bestehende Migration 1.1 bleibt unverändert. Nginx und systemd wurden auf versionierte releases/current-Verzeichnisse umgestellt. Keine automatische Rückstufung. Alle tatsächlichen Infrastrukturprüfungen in Staging durchführen.


## Upgrade von V40 (V41-Template-Migration erforderlich)

1. Zentrale Datenbank und Konfiguration sichern; sämtliche alten App-Writer stoppen. Neues Release in einem eigenen Ordner entpacken und sichere .env übernehmen.
2. `npm ci --omit=dev`; mit temporär bereitgestellten Bootstrap-Zugangsdaten `npm run db:init` ausführen. Nur das exakt bekannte V40-players-Template 1.0 wird additiv auf 1.1 migriert. Abweichende Templates werden abgelehnt. Bootstrap-Zugang anschließend wieder entfernen. Keine neuen Collections/Tenants.
3. Optional `ACCOUNT_ADMIN_EMAILS` mit exakt freigegebenen E-Mail-Adressen konfigurieren (getrennt von Pilot-Admin). `npm run preflight` ausführen. Mit frischer Instanz starten; `npm run smoke -- https://<Zieldomain> --require-account`, echte Kontofunktionen und SMTP testen. Kein Parallelbetrieb mit V40 (alte Ranglisten respektieren die neue Sichtbarkeit nicht).
4. Regelmäßig `npm run privacy:maintenance` als Dry-run prüfen. Vor endgültiger Bereinigung alle App-Writer stoppen, DB-Konsistenz/Replikation sicherstellen. Mit `npm run privacy:maintenance -- --apply --offline-confirmed` jeweils bis zu 20 Löschanforderungen abarbeiten. Wiederholen, bis kein offener Batch mehr vorhanden. Optional `--cleanup-expired` nur nach freigegebenen Fristen ergänzen. Wiederanlauf und Support-Dokumentation beachten.
5. Vor Go-live reale CAS-Löschung und $elemMatch-Suche, Backup-/Log-/Mail-Aufbewahrung, Löschprozesse und Datenschutzhinweise prüfen; Staging und Produktivdaten strikt trennen.


## Upgrade von V39.0.1

V40 ergänzt ausschließlich das versionierte, additive Profilfeld `playerProgress.profile.experience`. Zentrale objyDB, Auth und SMTP-Konfiguration unverändert übernehmen; kein Tenant, keine neue Collection und keine DB-Migration. Datenbank und Konfiguration sichern, neues Release-Verzeichnis, `npm ci --omit=dev`, Preflight und Dienstwechsel. Bei Downgrade vorher Daten sichern, da ältere Sanitizer das Feld verwerfen können. Vor Freigabe die [Go-live Checkliste](GO-LIVE-CHECKLIST.md) abarbeiten.

## Patch V39.0.1

Wie bisher Backup, neues Release-Verzeichnis, vorhandene Konfiguration, `npm ci --omit=dev`, Preflight und Smoke-Test. Keine Datenbankmigration. Die beiden rechtlichen Seiten sind öffentlich ohne Anmeldung erreichbar; prüfen Sie /impressum.html und /datenschutz.html auch hinter dem produktiven Proxy. Die konkreten Angaben zur app-spezifischen Datenverarbeitung sind vor Öffnung des öffentlichen Kontobetriebs juristisch abzustimmen (siehe RELEASE-NOTES-V39.0.1.md).

## Upgrade von V38

Zentrale objyDB und Konfiguration vor dem Austausch sichern. Neues Paket in getrenntem Release-Verzeichnis entpacken; bisherige sichere .env übernehmen, `npm ci --omit=dev`, Dienst beim Wechsel stoppen, `npm run preflight` ausführen und neu starten. Anschließend `npm run smoke -- https://deine-domain --require-account`. V39 ergänzt `playerProgress.profile.autonomyTraining` (Version 1); bestehende Profile erhalten beim Lesen einen leeren V39-Bereich. Kein Schemawechsel, kein Tenant, kein weiterer Bootstrap-Lauf bei V38. Nicht parallel unterschiedliche Server-/Frontend-Versionen betreiben. Vor Downgrade V39-Daten sichern, da ältere Sanitizer das Feld verwerfen können. Echte objyDB/SMTP separat prüfen.

## Upgrade von V35

Sicherung der zentralen DB und Konfiguration vor dem Austausch, separaten Release-Ordner verwenden, Dienst beim Wechsel stoppen, Preflight und Smoke-Test durchführen. V36 ergänzt `playerProgress.profile.solutionAnalysis` (Version 1) additiv, ohne Schemawechsel, neue Collection oder Tenant. Alte Profile werden beim Lesen normalisiert. Kein Parallelbetrieb mit älteren Versionen; vor Downgrade neue Analysedaten sichern, da ältere Sanitizer das Feld verwerfen können. Echte objyDB/SMTP separat prüfen.

## Upgrade von V34

Vor dem Austausch DB und Konfiguration sichern, separaten Release-Ordner verwenden, Dienst beim Wechsel stoppen, Preflight und Smoke-Test durchführen. V35 ergänzt `playerProgress.profile.navigator` (Version 1) additiv, ohne Schemawechsel, neue Collection oder Tenant. Alte Profile werden beim Lesen normalisiert. Kein Parallelbetrieb mit älteren Versionen; vor Downgrade Navigator-Daten sichern, da ältere Sanitizer das Feld verwerfen können. Echte objyDB/SMTP separat prüfen.

## Upgrade von V33

Zentrale objyDB und Konfiguration vor dem Austausch sichern. Neues Release in einem separaten Verzeichnis installieren; Dienst beim Wechsel stoppen, vorhandene Konfiguration beibehalten, Preflight und Smoke-Test durchführen. V34 ergänzt `playerProgress.profile.transferTraining` (Version 1) additiv. Bei alten Profilen wird ein leerer Transferstand beim Lesen ergänzt. Keine neue Collection, kein Tenant, kein Schemawechsel. Vor Downgrade auf V33 Transferstände sichern, da V33-Sanitizer dieses Feld beim Schreiben verwerfen können. Echte objyDB- und SMTP-Konfiguration separat abnehmen.

## Upgrade von V30

Zentrale objyDB und Konfiguration vor dem Austausch sichern; neuen Build in getrenntem Release-Verzeichnis vorbereiten. Node-Dienst beim Wechsel stoppen. V31 ergänzt `playerProgress.profile.beginner` (Version 1) additiv; bisherige Lernstände bleiben erhalten, alte Profile werden beim Lesen normalisiert. Keine neue Collection, kein Tenant, keine Schema-Migration. Bestehende sichere objyDB- und SMTP-Konfiguration übernehmen, Preflight und Smoke-Test ausführen. Beim Downgrade auf V30 können neuere Anfängerpfad-Daten durch ältere Sanitizer überschrieben werden; vor Schreibzugriff sichern. Produktionsbetrieb mit realer objyDB separat abnehmen.

## Upgrade von V29

Vor dem Austausch des Release die zentrale objyDB sichern und den Node-Dienst stoppen. V30 ergänzt `playerProgress.profile.planner` (Version 1) additiv; alte Profile erhalten beim Lesen einen leeren Plan und übernehmen die bisherige Tagesziel-Präferenz. Die vorhandenen Collections und deren Berechtigungen bleiben unverändert. Kein gesonderter Datenbank-Migrationslauf nötig. Nicht parallel unterschiedliche Server-/Frontend-Versionen betreiben. Ein Downgrade auf V29 kann die neuen Plandaten bei späteren Profiländerungen verwerfen; Backup vorhalten.

## Lokal (Windows/Linux/macOS)
Node.js 22.12+ (oder kompatible Version laut package.json) und npm installieren.
ZIP entpacken, im Projektordner:
```bash
npm ci
npm run verify
npm start
```
Browser: http://127.0.0.1:3000. Ohne objyDB bleibt der lokale Gastmodus verfügbar. Der vorgefertigte Build erlaubt alternativ `npm ci --omit=dev` und `npm run preflight` vor `npm start`.

## Eigener Linux-Server (ein Node-Prozess, Nginx, zentrale objyDB)
1. Node installieren; dedizierten Systembenutzer und Gruppe cubeacademy anlegen. Entpackten Projektordner unter /opt/cube-academy ablegen, für den Dienst lesbar. Keine Root-Ausführung.
2. Im Projektordner `npm ci --omit=dev` ausführen. Für einen eigenen Build vorher vollständiges `npm ci && npm run verify`.
3. .env.example nach .env kopieren. Nur dem Betreiber und Dienstbenutzer Zugriff gewähren (chmod 600; Eigentümer cubeacademy). Werte lokal setzen, nicht in Git oder Tickets veröffentlichen:
   - APP_MODE=production, HOST=127.0.0.1, PORT=3000
   - APP_PUBLIC_URL=https://cube.example.com (eigene Domain)
   - OBJYDB_URL=https://... (oder Loopback), OBJYDB_DATABASE=cubeacademy, OBJYDB_SERVICE_USER und OBJYDB_SERVICE_PASSWORD
   - SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, EMAIL_FROM
   - TRUST_LOCAL_PROXY=true ausschließlich wenn der lokale Nginx-Proxy wie im Beispiel den X-Real-IP Header überschreibt. Keine externe direkte Node-Erreichbarkeit.
4. Einmalig mit den vorgesehenen objyDB-Bootstrap-Zugangsdaten `npm run db:init` ausführen. Vorher Datenbank sichern, bei bestehender Datenbank die vorhandene Konfiguration beibehalten. Das Skript überprüft auch CAS-Konflikte. Danach Bootstrap-Zugangsdaten aus .env entfernen. Der Runtime-Zugang darf nur die notwendigen Collections bearbeiten. Kein Tenant und kein Redis erforderlich.
5. Als Dienstbenutzer im Projektordner `npm run preflight` ausführen. Dieser überprüft Node-Version, Build-Integrität, DB-Konfigurationsobjekt und SMTP-Verbindung (kein Testmailversand). Fehler haben Exit-Code 1 und verhindern beim vorgeschlagenen Dienst den Start.
6. deploy/cube-academy.service nach /etc/systemd/system kopieren. Pfade und Node-Pfad bei Bedarf anpassen. `sudo systemctl daemon-reload`, `sudo systemctl enable --now cube-academy`, `sudo systemctl status cube-academy`.
7. deploy/nginx.conf.example als Site-Konfiguration übernehmen. Alle Beispieldomains sowie Zertifikatspfade ersetzen, gültige TLS-Zertifikate bereitstellen. `sudo nginx -t`, danach Nginx reload. Keine unverschlüsselte öffentliche API; der Port 3000 bleibt ausschließlich lokal erreichbar.
8. `npm run smoke -- https://cube.example.com --require-account`. Prüft HTTP-Startseite, Assets, Liveness, Readiness, Konto-Modus und Security-Header. Registrierung mit eigens angelegtem Testkonto, Empfang der Bestätigung und Passwort-Reset, Speichern und Wiederanmelden, zwei gleichzeitige Duellteilnehmer und echte Kamera/Mikrofon-Nutzung separat manuell abnehmen.

## Betrieb und Upgrade
- /healthz: Prozess erreichbar; /readyz: DB-Sentinel erreichbar und initialisiert (kurzzeitig gecacht). Gastmodus ohne DB kann im Entwicklungsmodus ready sein. Produktionsbetrieb scheitert ohne vollständige DB-Konfiguration. Der SMTP-Check findet im Start-Preflight statt, nicht bei jedem Readiness-Aufruf.
- Logs: `journalctl -u cube-academy -f`. Keine Zugangsdaten darin aufnehmen; System-, Nginx- und objyDB-Monitoring ergänzen. Rate-Limits und KDF-Parallelität gelten pro Node-Prozess; keine verteilte globale Limitierung. Für mehrere Instanzen sind separate Last-/SSE-/Limit-Tests nötig.
- Regelmäßige, verschlüsselte Sicherungen der zentralen DB und der geschützten .env. Das native Backup-/Restore-Verfahren der tatsächlich installierten objyDB-Version verwenden und Wiederherstellung in getrennter Umgebung testen.
- Vor Upgrade Backup erstellen. V22-Verzeichnis und altes zugehöriges .env geschützt aufbewahren. V23 in separatem Verzeichnis mit vorhandener Konfiguration installieren, Preflight durchführen, Dienst stoppen, Pfad auf V23 umstellen, starten und Smoke-Test wiederholen. Keine neue Collection/Migration in V23. Bei Fehler Dienst stoppen und auf V22-Pfad zurückstellen; DB-Backup nur bei tatsächlichem Datenproblem nach Prüfung wiederherstellen (Risiko seit Backup entstandener Änderungen).
- Keine automatische Öffnung von DB oder SMTP nach außen. OBJYDB_ALLOW_INSECURE_REMOTE nur ausdrücklich in vertrauenswürdigen privaten Netzen, wenn TLS technisch nicht möglich ist.

## Release-Grenzen
Die automatisierte Prüfung verwendet ein isoliertes objyDB-Protokoll-Testdoppel sowie Testmail. Echte objyDB-CAS- und SMTP-Garantien sowie realer Kamera-/Mikrofonbetrieb müssen auf deinem Server separat geprüft werden. Der Release ist kein unabhängiger Penetrationstest oder Sicherheitszertifikat. Seit V24 erzwingt die Content Security Policy externe Skripte und Styles ohne unsafe-eval/unsafe-inline. Keine Lockerung der CSP für eigene Ergänzungen; neue statische Vue-Templates werden beim Build kompiliert. Die Cloud-Vorschau enthält keinen produktiven Account- oder Multiplayer-Backenddienst.

## Praxistest (V21)
Optionale Gruppenstatistik: siehe [PILOT.md](PILOT.md). Kein Schemawechsel; beim Upgrade von V20 die bisherigen Betriebschecks beibehalten.

## Techniklabor (V22)
Das bestehende Profilformat wird additiv um `technique` ergänzt; keine neue Collection oder Datenbank erforderlich. Beim Downgrade können V22-spezifische Felder durch den älteren Profil-Sanitizer entfernt werden. Vor dem Upgrade sichern und vor einem Rollback den Erhalt der neueren Daten prüfen.

## Adaptiver Fehlertrainer (V23)
Beim Upgrade von V22 bleibt `playerProgress` unverändert. `profile.errorTrainer` ist additiv und wird beim nächsten Speichern übernommen. Keine neue DB-Collection. Vor dem Downgrade V23-Lernstände sichern und Wiederherstellung testen, da V22 das neue Feld nicht kennt. Keine neue Abhängigkeit oder Freigabe externer Services. Siehe SECURITY-REVIEW-V23.md.

## V24 Upgrade
V23-Daten und zentrale objyDB-Konfiguration unverändert übernehmen; Backup, getrenntes Release-Verzeichnis, Preflight und Dienstwechsel wie oben. Keine Schemaänderung. Der Produktionsstart prüft jetzt die vollständige dist-Inventarliste sowie SHA-256-Hashes. Beim erneuten Build wird das Manifest automatisch erzeugt. Dist und Manifest als Einheit ausliefern und nur dem Deployment-Prozess Schreibrechte erteilen. Die objyDB-Antwortgrenze beträgt 8 MiB. Rückkehr zu V23 bei Bedarf durch Rückwechsel des Release-Verzeichnisses; keine Datenbankwiederherstellung allein wegen des Code-Rollbacks.

## V25 Upgrade
Der Methodenfortschritt wird additiv in `playerProgress.profile.methods` gespeichert. Keine neue Collection, kein Tenant, kein Schemawechsel; sichere die zentrale Datenbank und führe den bestehenden Preflight/Smoke-Prozess aus. Beim Rückwechsel auf V24 vor dem Speichern der Profile die V25-Daten sichern (ältere Sanitizer kennen das neue Feld nicht). Die V24-CSP bleibt unverändert. Kein neuer externer Dienst.

## V26 Upgrade
Sichere die zentrale objyDB vor dem Upgrade. `playerProgress.profile.f2l` wird bei alten Profilen automatisch ergänzt; keine neue Collection oder Migration nötig. Vor einem Downgrade auf V25 die V26-Daten sichern, da ältere Sanitizer das neue Feld verwerfen. Vor Freigabe mit der eigenen objyDB und SMTP-Konfiguration `npm run preflight` sowie `npm run smoke -- https://deine-domain --require-account` kontrollieren.

## V27 Upgrade
Sichere die zentrale objyDB. `playerProgress.profile.oll` wird bei alten Profilen additiv ergänzt. Keine neue Collection, kein Tenant, kein Schemawechsel. Vor Downgrade auf V26 die V27-Daten sichern, da ältere Sanitizer das zusätzliche Profilfeld verwerfen. Nach Rollout `npm run preflight` sowie `npm run smoke -- https://deine-domain --require-account` gegen die eigene Umgebung ausführen.

## Upgrade V27 → V28
Zunächst Backup der zentralen DB und der bestehenden Konfiguration erstellen. Anwendung stoppen, neue Version bereitstellen, bisherige sichere Umgebungsvariablen übernehmen. V28 liest `playerProgress.profile.pll` additiv (bei älteren Profilen zunächst leer) und schreibt über die bestehende CAS-Revision. Keine neue Collection, kein Tenant, keine Schema-Migration erforderlich. `npm run preflight` und HTTP-Smoke vor Freigabe ausführen. Kein Downgrade mit Schreibzugriff ohne Backup: ältere Profile-Sanitizer kennen das neue Feld nicht.

## Upgrade V28 → V29
Sicherung der zentralen DB und der Konfiguration, Dienst stoppen, neue Version bereitstellen. V29 ergänzt das versionierte JSON-Feld `playerProgress.profile.independence` beim Lesen und Schreiben über die bestehende CAS-Revision. Keine neue Collection, kein Tenant, keine zusätzliche Laufzeitabhängigkeit. Preflight und Smoke vor Freigabe. Alte Versionen kennen das Feld nicht und dürfen bei einem Downgrade keine neuen Daten überschreiben; Backup bereithalten. Online-API POST /api/v1/game/independence. Vorhandene objyDB- und SMTP-Konfiguration unverändert übernehmen.

## Upgrade V36 → V37
Bestehende zentrale Datenbank und Konfiguration sichern. Neues Release in einem getrennten Verzeichnis bereitstellen, bisherige Umgebungsvariablen unverändert und sicher übernehmen, `npm ci --omit=dev` und `npm run preflight` ausführen. Kein Tenant, keine neue Collection, keine Migration: `playerProgress.profile.reviewTraining` (Version 1) wird additiv ergänzt. POST /api/v1/game/review-training verwendet bestehende Sitzungen und CAS. Vor Dienstwechsel und nach Neustart Smoke-Test mit eigener objyDB/SMTP und HTTPS (`npm run smoke -- https://deine-domain --require-account`). Vor Downgrade auf V36 die neuen Lernstände sichern; ältere Sanitizer kennen das neue Feld nicht. Die statische Vorschau ist kein Ersatz für die Produktionskonfiguration.

## Upgrade V37 → V38
Zentrale objyDB und Konfiguration vor dem Upgrade sichern. Neues Release in einem getrennten Verzeichnis bereitstellen, bisherige Umgebungsvariablen unverändert und sicher übernehmen, `npm ci --omit=dev` und `npm run preflight` ausführen. Kein Tenant, keine neue Collection, keine Migration: `playerProgress.profile.solutionDialog` (Version 1) wird additiv ergänzt. POST /api/v1/game/solution-dialog nutzt die bestehende Authentifizierung, CAS-Version und Revision. Vor Dienstwechsel und nach Neustart Smoke-Test mit eigener objyDB/SMTP und HTTPS (`npm run smoke -- https://deine-domain --require-account`). Vor Downgrade auf V37 die neuen Daten sichern; ältere Profil-Sanitizer kennen das neue Feld nicht. Die statische Vorschau ist nur lokaler Gastmodus.
