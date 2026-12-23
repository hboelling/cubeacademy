# Cube Academy V44 – Administration Center

Version: 44.1.0 · Stand: 23.12.2026

## 1. Betreiberfunktionen

Unter /admin (alternativ /admin.html; Link in der Fußzeile) befindet sich die separate responsive Betreiberoberfläche. Keine eigene Admin-Login-Datenbank, keine Standard-Accounts und keine Tenant-Struktur. Anmeldung erfolgt zunächst über die normale Academy mit einem **selbst registrierten und E-Mail-bestätigten** Konto. Danach ist ein zweiter Faktor für den Admin-Bereich erforderlich.

| Rolle (serverseitige Zuordnung) | Rechte |
|---|---|
| Betrieb (ADMIN_OPERATOR_EMAILS) | Alle Admin-Funktionen; Systemmonitor, Konten, Lernstatistik, Wettbewerb, Audit und Registrierung |
| Konten (ACCOUNT_ADMIN_EMAILS) | Exakte Mail-Suche, kontenübergreifende paginierte Liste, Sperre/Freigabe, einzelne Konten vollständig abmelden, Testpersonen einladen und Zugang entziehen |
| Lernen (PILOT_ADMIN_EMAILS) | Gruppierte, freiwillig freigegebene und kleingruppengeschützte Pilot-Lernstatistik |
| Reguläre Spieler | Keine Admin-API |

Die bestehenden V43-Admin-API-Pfade für Konten und Pilotbericht werden deaktiviert, sobald V44-Admin aktiviert ist, um eine Umgehung der MFA zu verhindern. Die alte Kontoverwaltungs-/Pilot-Admin-UI wird dann nicht mehr als adminberechtigt angezeigt. Die normalen Konto- und Datenschutzfunktionen bleiben erhalten. Produktionskonfiguration mit konfigurierten Admins, aber ausgeschalteter oder unvollständiger MFA wird abgelehnt. Rollen werden über kontrollierte Serverkonfiguration vergeben, nicht über die Oberfläche. Das verhindert Self-Elevation und versehentliche Sperren aller Betreiber. Betreiber- und Admin-Konten sind gegen Sperrung, Freigabe und expliziten Sitzungswiderruf durch Admins geschützt; betroffene Personen können weiterhin eigene Konten und Sitzungen verwalten.

## 2. Installation / Upgrade V43 → V44

Voraussetzungen und vollständiger Linux/Nginx/systemd-Ablauf siehe DEPLOYMENT.md, OPERATIONS-V42.md und BETA-RUNBOOK.md bzw. separate Hetzner-Installationsanleitung V43. Dieses Dokument ergänzt und **übersteuert** V43 bezüglich Rollen, Dienstkonto, Template-Upgrade, Sicherung und Admin-Zugang.

1. Geplantes Wartungsfenster; Schreibprozesse stoppen, vorhandene Konfiguration und native Sicherung der zentralen DB geschützt sichern. Restore auf getrenntem Ziel testen.
2. V44 in neuen unveränderlichen Release-Ordner entpacken, nicht in V43 überschreiben. Als Deployment-Operator npm ci --omit=dev --ignore-scripts ausführen. dist enthält den fertigen Produktions-Build. Keine Entwicklungsvariablen oder Preview-Builds auf der Zielinstanz.
3. Neue Admin-Parameter unten in der **externen** root-only app.env einrichten. V43 Admin-Listen müssen vollständig erfasst werden.
4. Bestehende objyDB beibehalten, denselben zentralen fachlichen DB-Namen verwenden. Für V44 ein **neues dediziertes Runtime-Servicekonto** mit eigenem Passwort wählen, weil sich die native Collection-Berechtigungsliste erweitert. Das V43-Servicekonto wird nicht automatisch privilegiert. Vor dem endgültigen Wechsel bestehende Dienste prüfen, alte Zugangsdaten kontrolliert widerrufen, nicht unkoordinierte Rechteänderungen an anderen SPOO-Anwendungen.
5. Mit temporärer Bootstrap-Admin-Datei einmalig die vorhandene V44 DB-Initialisierung ausführen. Sie legt nur fehlende Collections an und akzeptiert die bekannte additive competitionEvents-Migration (1.0 → 1.1); unbekannte Template-Abweichungen führen zum Abbruch. Alle neuen Runtime-Rechte werden kontrolliert. **Keine globalen Bootstrap-Credentials im systemd-Dienst hinterlegen.**
6. Auf separater Staging-DB native CAS- und Suchprobe, vollständigen Preflight inkl. SMTP und erweiterten Admin-Schema-Proben ausführen. Erst danach Release aktivieren.
7. systemd-Unit: --require-production behalten. Bei Closed Beta zusätzlich --require-beta, bei ausdrücklich freigegebenem offenem Modus dieses Flag entfernen. Nginx proxyt /admin und /admin.html wie andere normale URLs. HTTPS und Loopback-Bindung wie zuvor. Kein öffentlich erreichbarer Node-Port. Optional zusätzlich VPN oder authentifiziertes Gateway nur für /admin und /api/v1/admin/ (keine Ersetzung der App-RBAC).
8. Start, lokale und HTTPS-Smoke-Prüfung, danach reale Konto-/MFA- und Wettbewerb-Abnahme. Kein Go-live bei Fehlern.

### 2.1 Konfiguration

In /etc/cube-academy/app.env (nur Beispiele; echte Werte in eurer Secret-Verwaltung):

```dotenv
APP_MODE=production
APP_PUBLIC_URL=https://cube.example.com
OBJYDB_DATABASE=cubeacademy
OBJYDB_SERVICE_USER=cubeacademy-v44-runtime
OBJYDB_SERVICE_PASSWORD="HIER_NEUES_RUNTIME_SECRET"

# Weitere bestehende objyDB-, SMTP- und Betriebsparameter unverändert prüfen.
ADMIN_CENTER_ENABLED=true
ADMIN_OPERATOR_EMAILS=admin@example.com
ACCOUNT_ADMIN_EMAILS=support@example.com
PILOT_ADMIN_EMAILS=lernen@example.com
# Je eindeutiger E-Mail genau ein eigener geheimer Seed. Keine Leerzeichen zwischen Entries.
ADMIN_TOTP_SECRETS=admin@example.com=SEED1,support@example.com=SEED2,lernen@example.com=SEED3
ADMIN_AUDIT_KEY=HIER_64_HEX_ZEICHEN
# Closed Beta:
# BETA_MODE=closed
# BETA_ALLOWED_EMAILS=admin@example.com,support@example.com,lernen@example.com,tester@example.com
# Für freigegebene öffentliche Registrierung:
# BETA_MODE=open
```

Die Seeds oben sind **ungültige Platzhalter**. Jede betreuende Person braucht einen eigenen zufälligen 160-Bit TOTP-Secret (Base32, 32 Zeichen, A–Z / 2–7), auch bei mehreren Rollen pro Person nur einmal pro E-Mail. Im privaten interaktiven Terminal: npm run admin:totp. Die Ausgabe vertraulich in die Secret-Verwaltung übertragen; in der Authenticator-App manuell als zeitbasierten Schlüssel (6 Ziffern, 30 Sekunden, SHA-1) eintragen. Kein Screenshot, Ticket, Git oder Chat mit Seed; weder Seed noch Audit-Key gelangen in die Browserantworten. Keine Standardwerte. Audit-Key unabhängig erzeugen: openssl rand -hex 32. Systemzeit via NTP synchron halten.

Bei einem einzigen Betreiber genügt ADMIN_OPERATOR_EMAILS mit seiner Adresse und ein Seed; weitere Listen können leer bleiben. Hat der Betreiber schon ein bestätigtes V43-Konto, nutzt er es unverändert. Im Closed-Beta-Modus muss jede Admin-Adresse zusätzlich zugelassen sein und ein noch nicht vorhandenes Konto mit dem regulären Invite-/E-Mail-Bestätigungsverfahren anlegen. Erst dann Registrierungspause aktivieren.

### 2.2 Beispielkommandos

Als berechtigter Operator, bereits entpackte und geschützte Version; /usr/bin/node anpassen:

```bash
APP_DIR=/opt/cube-academy/releases/44.0.0
NODE_BIN=/usr/bin/node
sudo sh -c 'cd "$1" && exec "$2" --env-file=/etc/cube-academy/app.env --env-file=/run/cubeacademy-bootstrap.env scripts/init-db.mjs' sh "$APP_DIR" "$NODE_BIN"
sudo rm -f /run/cubeacademy-bootstrap.env
sudo sh -c 'cd "$1" && exec "$2" --env-file=/etc/cube-academy/app.env scripts/preflight.mjs --require-production' sh "$APP_DIR" "$NODE_BIN"
```

Bootstrap-Datei zuvor wie in der Hetzner-Anleitung root-only mit den zwei bestehenden globalen Bootstrap-Credentials bereitstellen, nach Erfolg **oder Fehler** löschen und Vault-Lease widerrufen. Den Preflight zusätzlich mit --require-beta ausführen, wenn die Zielinstanz geschlossen sein muss. Keine laufenden Fremddienste stoppen. Release über dokumentierten Aktivierungs-Helper oder manuellen atomaren Symlink-Wechsel starten (bei abweichendem Node-/Port-Pfad manuell). Danach:

```bash
sudo systemctl status cube-academy.service --no-pager
curl -fsS https://cube.example.com/readyz
sudo -u cubeacademy sh -c 'cd /opt/cube-academy/current && exec "$1" scripts/smoke.mjs "$2" --require-account' sh "$NODE_BIN" https://cube.example.com
```

Bei Closed Beta im letzten Befehl zusätzlich --require-beta innerhalb des quotierten exec-Befehls setzen. Domains ersetzen. Die erweiterte Smoke-Prüfung prüft auch die Admin-Shell und dass ein anonymer API-Aufruf abgewiesen wird.

## 3. Admin-Anmeldung und Sicherheit

1. Regulär als bestätigter Spieler mit administrativer E-Mail anmelden.
2. Fußzeile Administration öffnen, oder /admin navigieren.
3. Aktuelles Passwort und sechsstelligen Authenticator-Code angeben.
4. Die Freigabe gilt maximal 10 Minuten und nur für dieselbe gültige Account-Sitzung. Nach erneuter Anmeldung ist eine erneute MFA-Freigabe erforderlich. Admin-Sperren-Schaltfläche beendet die Freigabe.
5. Bei sicherheitsrelevanten Änderungen (Sperren, Freigeben, Sitzungswiderruf, Wettbewerbsanmeldung, Registrierungspause) erneute Passwortbestätigung. Keine Passwörter in Audit-Protokoll.

Sicherheitsmodell: native Node-Krypto (RFC 6238, HMAC-SHA1 TOTP), aktueller und maximal vorheriger 30-s-Schritt, persistenter CAS-geschützter Replay-Schutz je Admin/Seed; sessiongebundene HMAC-Kennung, kein zusätzlicher Client-Token. Die bestehenden HttpOnly-/Secure-Cookies, serverseitige Sitzungsvalidierung, Origin-Prüfung für POST, CSP, Request-/Body-Limits und Rate-Limiter bleiben aktiv. Passwort-/MFA-Admin-Aktionen teilen sich 6 Anfragen pro Minute und Konto/Prozess (zusätzlich allgemeine Limits); daher Einzelinstanz-Betrieb beibehalten. TOTP ist kein phishing-resistenter Faktor. TOTP-Schlüsselrotation in der root-only Env-Datei und Neustart machen alte Admin-Freigaben ungültig. Bei Verlust des Authenticators den Seed nach Identitätsprüfung durch Betreiber rotieren; keine Notfall-Standardcodes. Neuanmeldung und Passwort-Reset invalidieren alte Sitzungen bzw. MFA-Bindungen. Sicherstellen, dass nur autorisierte, bestätigte E-Mail-Konten als Admin konfiguriert sind.

## 4. Oberfläche und bewusste Grenzen

- **Übersicht:** Kontozustände mit begrenzter serverseitiger Zählprobe (20, 20+ bei weiteren Ergebnissen, keine erfundenen globalen Counts). Keine Aussage über aktuell online befindliche Personen. Aktuelle Node-Prozessmetriken und kumulative DB-/SMTP-Ergebnisse seit Prozessstart; nicht als aktive SMTP-/DB-Healthprobe oder historisches Monitoring bezeichnen. Aktive DB-/SMTP-Prüfung gemäß Preflight. Keine öffentliche Metrics-Freigabe.
- **Spieler:** native Keyset-Pagination à 20, Filter nach state und exakte E-Mail-Suche. Kein dynamischer vom Browser gelieferter objyDB-Query. Konten sperren/freigeben; abmelden aller Sitzungen mittels authVersion. Keine Änderung fremder Passwörter, Rollen oder unbestätigter Konten per UI. Sperre wirkt auf bestehende Login-/API-/SSE-Prüfung. Bei parallelen Operationen ist eine bereits laufende Anfrage möglicherweise noch in Bearbeitung.
- **Einladungen (ab V44.1):** Testpersonen der geschlossenen Beta per E-Mail einladen, Stand ansehen, Zugang entziehen. Jede Änderung mit Passwortbestätigung und Audit-Eintrag, ohne Neustart. Ablauf und Speicherung siehe BETA-RUNBOOK.md. Rollen werden dadurch nicht vergeben.
- **Lernanalyse:** freiwillig freigegebene feste Pilot-Kohorte, bestehende Datenschutzschwellen. Keine individuelle Überwachung oder Rohdaten-Exportfunktion. Keine erfundenen Lernnachweise.
- **Wettbewerbe:** bestehende automatisch erzeugte Tages- und Wochenveranstaltungen per Typ und Cursor anzeigen; Anmeldung neuer Teilnehmer schließen/öffnen, bestehende Teilnehmer und Ergebnisse bleiben unverändert. Keine nachträgliche Manipulation von Ergebnissen, Scramble oder Zeitnahme. Kein Editor für beliebige Turnierformate.
- **Audit:** pseudonymisierte Admin-Kennung und Zielkennung via unabhängigen HMAC-Key, Aktion, Zeit und state. Keine E-Mail, IP, Passwort, Tokens oder freier Text in den Audit-Einträgen. Beginnen-Eintrag **vor** einer Änderung; CAS-geschützte Erfolgsmeldung erst danach. Bei DB-/Netzfehlern kann der Datensatz Begonnen/Prüfen bleiben. Es gibt keine atomare Transaktion über Audit und Fachobjekt, darum den tatsächlichen Fachzustand überprüfen und nicht blind wiederholen. Audit ist persistent, aber nicht kryptografisch manipulationssicher gegenüber einem kompromittierten Runtime-/DB-Betreiber. Native geschützte Sicherung und betriebliches Retentionskonzept notwendig.
- **Einstellungen:** Registrierung pausieren/freigeben mit CAS-Revision. Es werden nur neue Registrierungsanfragen blockiert, bestehende Bestätigungen, Logins oder Resets bleiben möglich. Bereits begonnene Registrierungsanfragen können noch fertig werden. Beta-Modus, Rollen und Zugangsdaten bleiben serverseitige Deployment-Parameter. Deaktivieren/Entfernen aller Admin-Rollen ist ein kontrollierter Betriebswechsel; ohne aktivierte V44-Administration wird die UI-Registrierungspause nicht ausgewertet. Vor einem solchen Wechsel Registrierung/Zugang extern schützen und Einstellungen prüfen.
- **Datenschutz:** Löschanfragen über Kontozustand, vollständige kontrollierte Offline-Bereinigung wie V41/V42. MFA-Sicherheitsobjekt wird bei Kontolöschung mit entfernt; Audit-Pseudonyme sind nicht anonym. Zwecke, Berechtigte, Aufbewahrung und Löschung durch Betreiber festlegen. Kein automatischer unwiderruflicher Löschknopf oder DB-Backup-Download im Admin-Web. Für sensible Vorgänge bewusst CLI/Offline-Verfahren beibehalten.

## 5. Native objyDB-Speicherung und Migration

Neue Collections (Root _id/name, Properties camelCase, Zustands-Property state):
- adminSecurity: player-Referenz, letzter verbrauchter TOTP-Step, Secret-Hash, HMAC-Sitzungsbindung, Ablauf.
- adminSettings: Singleton runtime mit registrationPaused und revision. Ab V44.1 zusätzlich betaInvites mit der Liste der Einladungen; das Template wird von npm run db:init additiv von 1.0 auf 1.1 umgestellt. Collections und Rechte des Dienstkontos bleiben gleich.
- adminAudit: eigenständige Ereignisobjekte nach Zeit/UUID, action, actorKey, targetKey, state, createdAt, finishedAt.

Native Berechtigungsliste steigt von 8 Lese-/7 Schreib-Collections auf 11/10. academyConfig bleibt lesbar, users / _global nicht im Runtime-Grant. Die bekannte competitionEvents-Template-Version 1.0 wird additiv auf 1.1 mit registrationClosed umgestellt. Alte Event-Objekte ohne Feld gelten als offen. Bestehende playerProgress-Daten werden nicht migriert oder neu berechnet.

Backup: V44 logisches Backup-Format cube-academy-logical-v2 umfasst zusätzlich adminAudit und adminSettings (verschlüsselt, offline). Alte V42/V43-logical-v1-Backups bleiben für Restore auf isoliertes leeres V44-Ziel lesbar; die darin fehlende Admin-Konfiguration vor Freigabe neu festlegen. Keine Sitzungen, TOTP-Seeds oder adminSecurity-Sessionbindungen im logischen Backup. Native DB-Sicherung, getrennte Env-/Vault-Sicherung und Restore-Probe bleiben Pflicht. Bei Wiederherstellung alle Sitzungen widerrufen und Admin-Seeds rotieren; Registrierungseinstellungen und Audit-Kontinuität verifizieren. Rollback auf V43 ignoriert die V44-Registrierungspause und könnte alte Admin-API ohne MFA erneut öffnen; externe Zugangssperre vor Rollback, keine Gleichzeitigkeit beider Runtime-Versionen auf derselben DB.

## 6. Vorschau und Grenzen der Abnahme

Die veröffentlichte ChatGPT-Site verwendet einen getrennten statischen Preview-Build. Dessen Administration nutzt ausdrücklich fiktive Beispieldaten, keine produktive Anmeldung, kein Persistieren realer Nutzer oder Rechte. Der Produktions-Build enthält das Demo-Modul nicht. Der frei spielbare Würfeltrainer und V43-Lern-/Beta-Inhalte bleiben in der Vorschau erhalten.

Die automatisierten Integrationsprüfungen verwenden einen HTTP-objyDB-Mock, nicht die produktive SPOO-Datenbank oder SMTP. Echte Native-CAS-Garantien, Rechte, TLS, Nginx, Mailzustellung, TOTP-Einrichtung auf Betreibergeräten, Datenschutz und Last sind vor öffentlichem Going-live auf Zielinfrastruktur zu prüfen. Keine echten Konten wurden angelegt und keine produktiven Einstellungen geändert.

Technische Referenz: RFC 6238 (https://www.rfc-editor.org/rfc/rfc6238), RFC 4226 (https://www.rfc-editor.org/rfc/rfc4226).
