# Foundation-Integration und Single-DB-Architektur (v3.0)

Referenz: SPOO SaaS Foundation 1.1 RC6 REV6 (server/auth.mjs, mail-config,
smtp, db) und bereitgestelltes objyDB-Handbuch objectdb(9).md.
Übernommen: scrypt-Hashformat, Token-Digest und sichere Zufallstoken,
SMTP-TLS- und Mailbox-Validierungskonzept. Bewusst kein Import des
gesamten multi-tenant Foundation-Servers. Cube Academy ist eine
eigenständige Single-DB-Anwendung; nicht mit einem bestehenden
Foundation-Konto oder dessen Passwortdatenbank gekoppelt.

## Komponenten

- server.mjs: HTTP, statischer Build, API-Routing
- backend/objy.mjs: natives fetch, DB-spezifische Auth, HTTP-CAS
- backend/config.mjs: .env, zentrale Origin- und DB-Konfiguration
- backend/templates.mjs: fachliche native Meta-Templates
- scripts/init-db.mjs: explizites idempotentes Provisioning
- backend/auth.mjs: Registrierung, Double-Opt-In, Login, Session, Reset
- backend/game.mjs: autoritativer Zustand, Freischaltung, XP
- backend/mail.mjs: Nodemailer für TLS-SMTP
- src/cube-rules.js, course.js, progress.js: geteilte fachliche Regeln;
  der Backend-Prozess benötigt dafür keine CubeJS-, Vue- oder ThreeJS-Imports.
- src/api-client.js: Browser-Client, keine Datenbank-Anmeldedaten

## API (same origin, JSON)

GET /api/v1/account  (Gast oder eigenes Profil)
POST /api/v1/auth/register, /resend, /confirm, /login,
  /logout, /request-reset, /reset
POST /api/v1/game/start  {mode,practice,difficulty,reset,revision,actionId}
POST /api/v1/game/action  {kind,runId,revision,actionId,...}

Actions: turn (move), undo, hint (enabled), demo, complete.
Nur aktive Session, nur eigenes Profil. Spielstand und Profil werden
gemeinsam aktualisiert. Der Client übermittelt weder Würfelzustand noch XP.
Das actionId schützt die jeweils letzte erfolgreiche Aktion gegen
unmittelbare doppelte Verarbeitung; die Revision verhindert veraltete
Schreibvorgänge. Mit CAS-Headern werden konkurrierende Datenbankzugriffe
abgesichert. Im CAS-Fehlerfall kein ungesichertes Update.
Die Fortschrittsobjekte besitzen root _id/name und camelCase-Properties;
state-Enums sind deutsch. Sitzungen und Spielerprogress referenzieren
die Spieler-ID. Das Datenbankschema wird als Collection-Metadaten angelegt.

## Multiplayer (v6)

Neue Collection duels: ein CAS-Objekt pro Lobby/Match mit zufälligem Einladungscode als ID, zwei Spielerreferenzen innerhalb des JSON-Felds players, gemeinsamer Mischung, serverseitiger Start- und Ablaufzeit, zwei unabhängig validierten Würfelzuständen und Zugzählern, Gewinner-Slot, Revision, state. Keine Personen-E-Mail oder Datenbankidentität geht an Gegner. Zustände: Wartend → Aktiv (mit Countdown) → Beendet; Wartend → Abgebrochen bei Ablauf/Schließen. Gewinner = zuerst atomar gespeicherter gelöster Zustand, nicht Client-Meldung.

POST /api/v1/duel/create {difficulty}; join {code}; turn {code,seq,actionId,move}; leave {code}. GET /api/v1/duel/state?code=... sowie /api/v1/duel/events?code=... (SSE). SSE liest die zentrale DB alle 700 ms, sendet Snapshot bei Änderung und Uhrzeit sonst; prüft Sitzung alle 15 Sekunden, max. 2 Streams/Sitzung und 100 Streams/Prozess, reconnect nach 10 Minuten. Kein separater Realtime-Dienst. Nginx muss Buffering für SSE ausschalten.

## Erweiterungsperspektive (nicht implementiert)

Einzelne Lernrunden könnten künftig in einer separaten Ereignis-Collection
archiviert werden. Ranglisten, Ligen, Gruppenspiele über zwei Spieler hinaus und Match-Archivierung sind weitere Ausbaustufen. Vor öffentlichem Betrieb
sollten Monitoring, Session-Cleanup, Backups, Mail-Outbox, Datenschutz-
Funktionen und produktive Last-/Sicherheitstests ergänzt werden.

## V7: Lernprofil und Lern-Duelle

Keine Änderung der nativen Templates von V6. `playerProgress.profile.training` ist eine optionale, bereinigte JSON-Map pro Lektion; Ereignisse werden aus verifizierten Serveraktionen abgeleitet und in derselben CAS-Transaktion persistiert. Alte Profile ohne training werden lesend ergänzt. Die bisherigen Freischaltungen bleiben erhalten; zusätzliche Kompetenz-XP ergeben sich deterministisch aus drei Wissenserfolgen und zwei verschiedenen legalen selbstständigen Varianten. `duels.scramble` bleibt ein JSON-Array bei vollständigen Duellen und ein JSON-Objekt mit lesson und moves bei Lern-Duellen. Der öffentliche View verbirgt die Lern-Duell-Zugfolge. Ein Teilziel wird serverseitig anhand der gleichen geometrischen Kriterien wie in der Academy geprüft. Kein Redis, kein zusätzlicher Dienst, keine Tenants.

## V8: Wettbewerb
Zwei additive native Templates competitionEvents (Zeitfenster, kind, rounds, players, revision) und competitionRecords (player-Referenz, pending, records). Die Bootstrap-Prozedur erzeugt fehlende Collections; kein Schemawechsel bestehender Collections. Die API autorisiert alle Vorgänge als angemeldeter Spieler; die Teilnehmeridentität stammt ausschließlich aus der Session. CAS auf Event-Objekten validiert Rundenzustand, Zeit, Zähler und Lösung. Stabile Event-IDs nach UTC (Tages-/Wochenbeginn). Event-Ledger und vorgängig persistierter Pending-Pointer erlauben Rekord-Reconciliation bei Prozessfehlern. Ranglisten und Ligapunkte werden aus finalisierten Spielerergebnissen gerechnet, keine zusätzliche Queue oder Redis. Private Duelle sind ungewertet; Wettbewerbspunkte getrennt von Lern-XP. MVP-Grenze 200 Teilnehmer pro Event (kein Lasttest eines produktiven Clusters).

## V9: Lerncoach

Kompatible Ergänzung in `playerProgress.profile.coach` (version 1), kein neues Template. `GameService` übernimmt validierte Quizantworten mit serverseitig bestimmtem Wissensschlüssel und Übungsvariante. `learningEvent` verarbeitet dieselben Ereignisse im Gastmodus. Die V9-Zustandsänderung ist Teil der bestehenden CAS-Transaktion mit Revision und Action-ID. Abzeichen und Empfehlung werden aus gespeicherten Nachweisen errechnet, nicht vom Client übertragen. Tagesziele nach UTC; keine zusätzliche Scheduler-Infrastruktur.

## V10: Realer Würfel

Additive Collection `physicalSessions` (ein Objekt pro Konto, `player`-Referenz, `session` JSON, `revision` integer, `lastActionId`, `updatedAt`). CAS-gesicherte separate Session verhindert Konflikte mit Academy- und Wettbewerbsspielständen. API validiert die physische Lösbarkeit, die sieben aufeinander aufbauenden Ziele, Teilfolgen, Cursor und Zugfolge. Keine Bilddaten im Backend. Installation: `npm run db:init` mit bestehenden globalen Bootstrap-Zugangsdaten, danach entfernen.

## V11 – Live-Kontrolle
Die zentrale Collection physicalSessions wird weiterverwendet; kein Tenant, kein neues Template. POST /api/v1/physical/check validiert die Farbflächen und vergleicht sie serverseitig mit dem letzten bestätigten Zustand und allen 18 legalen Einzelzügen. Revision und Action-ID verwenden den bestehenden CAS-Pfad. Session.live hält erkannte Lernzüge, Fehler, bestätigte Korrekturen und ausstehende Abweichungen. Bei ausstehender Korrektur wird /physical/step gesperrt. Keine Fotos, Videos oder XP.

## V12 – AR-Lerncoach
Browserseitige, frontale 2D-Registrierung der erwarteten Stickerfläche und animierter Canvas-Pfeil. Die Registrierung bestätigt keinen Zug. POST /api/v1/physical/check bleibt unverändert, bestimmt zusätzlich session.live.ar (version, streak, bestStreak) serverseitig anhand akzeptierter Drehungen. Fehler/Korrektur/manuelle Bestätigung setzen die Serie zurück. Der CAS-Pfad und die zentrale physicalSessions-Collection bleiben unverändert. Kein Bildmaterial, keine Migration, keine weitere Runtime-Abhängigkeit.

## V13 – Sprachcoach
Native Browser-Speech-APIs; keine zusätzliche Backend- oder Runtime-Abhängigkeit. Die Sprachbefehle werden strikt lokal interpretiert und verwenden die V11-Kameraprüfung. POST /api/v1/physical/voice aktualisiert nur session.voice (version:1, rate:0.8|1|1.2, autoExplain:boolean) über vorhandene Authentifizierung und CAS-Revision/Action-ID. Einstellungen werden auf dem eigenen Konto gespeichert und bei neuer Lösung übernommen. Keine Audio-/Transkript-Speicherung, keine Migration. Mikrofon- und Sprachausgabe werden explizit aktiviert; externe Sprachverarbeitung hängt vom gewählten Browser ab.

## V14 – Langzeittraining

`playerProgress.profile.longTerm` bleibt ein versioniertes JSON innerhalb der zentralen Datenbank. Die serverseitige CAS-Mutation wertet gültige Quizantworten sowie eigenständig erreichte Würfelziele aus. Keine zusätzlichen Infrastrukturabhängigkeiten. Die API `game/start` unterstützt `examTrial: true` ausschließlich für mode exam. Die Prüfungsaktionen hint, demo und undo sind serverseitig gesperrt. Die Probeprüfung erzeugt keine XP und keinen regulären Prüfungsnachweis.

## V15 – Denkmodus

`playerProgress.profile.intuition` ist ein versioniertes JSON mit maximal 30 Aufgabenstatistiken und einer aktiven Aufgabe. POST /api/v1/game/intuition verarbeitet start (type, level), answer (runId, choice) oder plan (runId, sequence) mit vorhandener revision/actionId und CAS. Server ermittelt Richtigkeit, XP und alternative Pfade ausschließlich aus der gültigen Aufgaben-ID und legalen Zügen. Keine neuen Collections oder Infrastrukturabhängigkeiten. Die bestehende Academy-Runde bleibt unverändert.


## V16 – Speedcubing

`playerProgress.profile.speed` (version 1) enthält max. 26 Fallstatistiken inklusive Komplettlauf sowie einen aktiven Versuch mit maximal 300 legalen Drehungen. POST /api/v1/game/speed nutzt Authentifizierung, Revision, Action-ID und CAS wie game/intuition. Start: caseId und guided; Folgeschritte: runId, kind turn/hint/stop, bei turn move. Server ermittelt Startzustand, Zeitstempel, Zwischenziele und XP; kein vom Client behauptetes Ergebnis. Daten werden kontogebunden persistiert. Keine Schema-Migration oder weitere Laufzeit-Abhängigkeit.


## V17 – Algorithmus-Labor

`playerProgress.profile.lab` als versioniertes JSON mit 12 Aufgabenstatistiken, einem aktiven Versuch und bis zu 24 benannten Folgen (max. 48 Züge, Name max. 60 Zeichen). POST /api/v1/game/lab akzeptiert start/taskId, submit/runId/choice|sequence, save/name/sequence, delete/id. Authentifizierung, CAS, Revision und Action-ID wie V16. Resultate und einmalige XP aus der serverseitig bestimmten Aufgabe, nicht aus behaupteten Client-Werten. Sammlung und Lernstatus bleiben kontogebunden. Kein weiterer Infrastrukturbedarf, keine Migration.


## V18 – Strategischer Lösungscoach

`playerProgress.profile.strategy` version 1 umfasst sieben begrenzte Teilzielstatistiken und einen aktiven Versuch mit initialen validierten 54 Facelets, Ziel-ID, maximal 300 legalen Drehungen, serverseitig bestimmter Trainingsberechtigung, Hilfestufe und Zeitstempeln. POST /api/v1/game/strategy benutzt dieselbe Authentifizierung/CAS/Revision/Action-ID wie V17. Start mit source random/import/continue; turn/hint/stop an runId gebunden. Ziel, XP und Statistik werden ausschließlich aus legalen Zügen und serverseitig bestimmtem Ausgangszustand errechnet. Solver-Vergleiche laufen im Browser und werden nicht als Kompetenznachweis gespeichert. Keine weitere Infrastruktur oder Migration.

### V19 – Lernreise
`playerProgress.profile.journey`: JSON-Erweiterung mit sicherer Standardmigration, ohne zusätzliche Collection/Indexes. Revision/CAS, Account-Isolation, `actionId` und Authentifizierung über `GameService.change`; POST `/api/v1/game/journey` serverseitig validiert. Der Score ist ausschließlich aus sechs definierten Aufgaben und gültigen Antworten abgeleitet. Lernziel- und Kompetenzfreigaben bleiben beim bestehenden Kurssystem. Tagesmissionen lesen serverseitig erfasste Coach-Ereignisse (UTC) und den letzten abgeschlossenen Einstiegstest. Der Test vergibt keine XP.
