# Closed Beta – Betreiberhandbuch V43
## Ziel und Abnahme
Der Lernnachweis ist das Ziel, nicht Spielzeit, XP oder Rang. Vorgeschlagene Kohorte: 15–25 freiwillige erwachsene Anfänger, möglichst unterschiedliche Vorerfahrung und Geräte. Das ist eine Planungsgröße, keine gemessene Nutzung. 
1. Einwilligungs-/Datenschutzhinweise und Gerätecheck vor der Teilnahme klären. Staging nach V42 abnehmen. Einen unvertrauten 3×3 und Zugang bereitstellen.
2. Startseite → Beta-Lernpfad. Vorwissenstest **vor** weiterem Lernen; sechs Fragen/Drehaufgaben mit verzögerter Rückmeldung. Gezielt Fehler erklären, trainieren, alternative Aufgaben als Nachtest prüfen. Keine externen Hilfsmittel während Vor-/Nachtest und unabhängigen Löseversuchen. Freiwillige Lernstatistik separat freigeben.
3. Das Ziel ist ein neu gemischter digitaler Würfel ohne interne Hilfe. Vollständigen, neuen Zustand selbstständig lösen; Beendigung ohne Lösung nicht als Erfolg zählen. Feedback zu Verständlichkeit, größtem Hindernis und gewünschter Verbesserung ist jederzeit separat möglich. Keine XP für diese Angaben. 
4. Vorschlag nach 7–14 Tagen: unabhängige Lösung eines unbekannt gemischten **echten** Würfels beobachten und separat nach vereinbarten Datenschutzregeln dokumentieren; die digitale Anwendung prüft keine externen Hilfsmittel und bescheinigt keinen realen physischen Löseerfolg.
5. Regelmäßig Blocker priorisieren: P0 Sicherheits-/Datenverlustfehler sofort Beta stoppen; P1 kein Lernfortschritt oder blockierte Anmeldung; P2 Verständlichkeit/UX; P3 Komfort. Nutzerberichte über vereinbarten Supportweg ohne Passwörter, Codes, Fotos oder personenbezogene Inhalte. Akzeptanzkriterien und Regressionstests je Fix festlegen.
6. Erst nach dokumentierter Lern- und technischer Abnahme V44 vorbereiten. Keine Mindestquote nachträglich erfinden. Vor Beginn gemeinsam Lernziel, Messdauer, Umgang mit Abbrüchen und Entscheidung über Go-live festlegen.

## Installation 
Datenbank wie bisher zentral (`cubeacademy` bzw. isolierte zentrale Staging-DB). Kein Tenant, Redis oder neue Abhängigkeit. V42-Deployment und Rechte siehe OPERATIONS-V42.md. Vor Upgrade verschlüsseltes Backup/Restore testen. `npm ci --omit=dev --ignore-scripts` genügt für das mitgebaute dist; `npm ci && npm run verify` für Entwicklung. 

Geschützte Runtime-Konfiguration (Beispieladressen **ersetzen**, keine produktiven Secrets in Git oder Release):
```dotenv
APP_MODE=production
BETA_MODE=closed
BETA_INVITE_KEY=
BETA_ALLOWED_EMAILS=admin@example.invalid,anfanger@example.invalid
PILOT_ADMIN_EMAILS=admin@example.invalid
PILOT_COHORT_EMAILS=anfanger@example.invalid
```
Den separaten Schlüssel z.B. mit `openssl rand -hex 32` auf dem vertrauenswürdigen Server erzeugen, sicher in die Konfiguration eintragen und nicht anzeigen, archivieren oder versenden. Die Allowlist enthält alle zugelassenen Konten inklusive Admins (max. 100); Pilot-Cohort enthält nur die festgelegten Tester, nicht sämtliche zugelassenen Konten. Keine Mitgliedschaft allein durch Clientdaten. Vorhandene bestätigte Konten auf der Liste dürfen sich ohne neuen Registrierungscode anmelden. Entfernte Konten können sich nicht mehr anmelden oder vorhandene Sessions verwenden. Nur einmal freigegebene Liste und gleicher Schlüssel in allen Prozessen; Prozesslokale Limiter aus V42 sind kein verteiltes Rate-Limit, daher zunächst einzelne Node-Instanz.

```bash
npm run preflight -- --require-production --require-beta
npm start -- --require-production --require-beta
npm run smoke -- https://IHRE-BETA-DOMAIN --require-beta
```
Bei systemd-Installation aus V42 im geschützten lokalen Service-Override die bestehenden ExecStartPre- und ExecStart-Befehle um `--require-beta` ergänzen (vorhandene Befehle gemäß systemd-Override-Regeln zuerst leeren). Der Modus `open` bleibt für Entwicklung und spätere freigegebene öffentliche Registrierung möglich; **ohne expliziten geschlossenen Modus ist es keine geschlossene Beta**. Für strikt nichtöffentliche Bereitstellung zusätzlich die gesamte Staging-Domain inklusive Assets auf VPN/Reverse-Proxy-Zugriff beschränken; die ausgelieferten Browser-Assets sind andernfalls öffentlich abrufbar, die UI-Sperre ist keine Schutzgrenze für JavaScript-Code. Alle kontobezogenen APIs bleiben serverseitig getrennt geschützt. Zieldomain nicht öffentlich bewerben; im Closed-Modus signalisiert der Node-Server zusätzlich `X-Robots-Tag: noindex, nofollow` (keine Zugriffssperre).

## Persönliche Einladungen ausstellen 
1. Freigegebene normalisierte E-Mail-Adresse zur geschützten Allowlist hinzufügen, sofern gewünscht auch zur festen Pilot-Kohorte; Konfiguration prüfen und kontrolliert neu starten.
2. Mit derselben Konfiguration, demselben DB-Namen und demselben Schlüssel wie der Node-Dienst (vertrauenswürdiger Operator, nicht im Browser) ausführen:
```bash
npm run beta:invite -- anfanger@example.invalid 7
```
Der Befehl erzeugt ein signiertes, adress- und DB-gebundenes Token für 1–30 Tage (Standard 7). Nur die Ausgabe privat an genau die vorgesehene Adresse schicken; keine Sammelmails mit Codes, keine Tokens in Links, Supportticket oder Logs. Die Ausgabe ist ein Zugangsschlüssel; lokale Shell-Historie kann die übergebene E-Mail-Adresse enthalten. Keine automatische E-Mail-Einladung im Release. Das Token ist nicht einzeln serverseitig als verbraucht vermerkt: bis Ablauf kann es für dieselbe Adresse erneut verwendet werden, während die eindeutige Konto-ID Doppelkonten verhindert. Eine neue Registrierung muss immer die Mailbestätigung durchlaufen. Der Code allein erzeugt keine Sitzung.
3. Anwendung öffnen → Einladung einlösen → E-Mail + Code + Name + Passwort → Bestätigungslink per SMTP → Anmeldung. Registrierung ohne oder mit falschem Code schlägt fehl. Für bestätigte Alt-Konten: normal anmelden.
4. Zugriff entziehen: Adresse aus Allowlist/Cohort entfernen und neu starten. Für dauerhaften Widerruf zusätzlich beim Account-Admin Sitzungen via Kontosperre/Auth-Version entwerten, bevor die Adresse ggf. erneut zugelassen wird. Bei Schlüsselkompromittierung neuen Schlüssel setzen (alle alten Codes ungültig); bereits bestätigte Konten und erlaubte bestehende Sitzungen werden dadurch **nicht** automatisch widerrufen. Support-/Auskunfts-/Löschanfragen auch für ausgesperrte Personen organisatorisch ermöglichen.

## Datenauswertung
- Lernprofil enthält die bestehende freiwillige Pilot-Freigabe, Vor-/Nachtest, Fehlkonzepte, Übungsversuche und tatsächliche gültige Cube-Drehungen. Kein fiktiver Erfolg; externer Hilfseinsatz nicht technisch kontrollierbar.
- Feedback separat: genau eine neueste Antwort pro Konto, drei feste Auswahlwerte und serverseitiger Speicherzeitpunkt. Keine Freitexte, Telefonnummern, IP-Tracking, Kamera-/Mikrofonmitschnitte oder aufzeichnende Beta-Telemetrie. Feedback kann geändert/entfernt werden; Export und bestehende Kontolöschung berücksichtigen das Feld. Benutzerkonto + Löschung sowie Backup-/Aufbewahrung folgen V41/V42. Nicht mit Anonymität werben.
- Admin: Konto muss auf `PILOT_ADMIN_EMAILS` stehen sowie im Closed-Modus zugelassen sein. Start → Beta-Lernpfad → Lernstatistik → Gruppenbericht abrufen. Feste serverseitige Kohorte, im Closed-Modus nur aktive freigegebene Konten; Pilot-Lernstatistik weiterhin nur freigegebene selbst erklärte Anfänger. Beta-Feedback zählt nur tatsächlich freiwillig gespeicherte Antworten der freigegebenen Kohorte (auch fortgeschrittene Tester). Unter 5 keine Auswertung; einzelne Feedback- und Fehlkonzeptzellen unterdrückt, wenn Zelle oder Komplement weniger als 5 enthält. Kleine Kohorten begrenzen Interpretierbarkeit. Wiederholte Abrufe und Gruppenänderungen können dennoch Rückschlüsse ermöglichen; Gruppe stabil halten, nicht exportieren/veröffentlichen, Ergebnisse zweckgebunden behandeln.
- Gast/ChatGPT-Vorschau: interaktives lokales Spiel, lokales Feedback; keine echten Beta-Accounts, keine zentrale Teilnehmerzahl. Keine echten Personen eingeladen oder Ergebnisse erhoben.
- Vor Testbeginn müssen Verantwortliche konkrete Aufbewahrungs-/Löschfristen, Rechtsgrundlage, Informationspflichten, Hosting/SMTP, Umgang mit Anfragen, Zugriff und Backup-Fristen festlegen. Diese technische Umsetzung ersetzt keine rechtliche Prüfung.

## Prüfplan auf Zielinfrastruktur (noch offen)
Staging mit HTTPS, echter objyDB inklusive nativer CAS-/Rechteprobe und SMTP; Restarts, Backups, Admin-Isolation, falsche/abgelaufene Einladungen, Bestätigungslinks, Entfernen der Allowlist-Adresse mit aktiver Sitzung und Duell-SSE, Export/Löschung, Mehrspieler/Last, Geräte- und Barrierefreiheitscheck. Automatisierte HTTP-Tests nutzen den vorhandenen objyDB-Mock, keine reale Datenbank. Die Online-Vorschau bleibt absichtlich im Gastmodus.
