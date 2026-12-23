# V44.0.0 – Administration Center

**Aktuelles Betreiberhandbuch:** [ADMINISTRATION-V44.md](ADMINISTRATION-V44.md). Die neue Administration ist unter /admin verfügbar. Bei einem Upgrade von V43 sind die neuen objyDB-Collections, ein separates eingeschränktes V44-Runtime-Konto und konfigurierte TOTP-Schlüssel zu beachten. Die V43-Hetzner-Anleitung bleibt für den allgemeinen Serveraufbau gültig; V44-Regeln haben Vorrang.

[Release Notes V44](RELEASE-NOTES-V44.md) · [Testbericht V44](TEST-REPORT-V44.md)

---

# Cube Academy 43.0 – Closed Beta

**V43:** [Beta-Betrieb](BETA-RUNBOOK.md) · [Release Notes](RELEASE-NOTES-V43.md) · [Security Review](SECURITY-REVIEW-V43.md)

**V42:** [Release Notes](RELEASE-NOTES-V42.md) · [Betriebshandbuch](OPERATIONS-V42.md) · [Security Review](SECURITY-REVIEW-V42.md)

**V41:** [Account & Privacy](RELEASE-NOTES-V41.md) · [Security Review](SECURITY-REVIEW-V41.md) · [Betrieb](DEPLOYMENT.md)

**V40:** [Product Experience](RELEASE-NOTES-V40.md) · [Go-live Checkliste](GO-LIVE-CHECKLIST.md)

**V39.0.1:** [Impressum und Datenschutz](RELEASE-NOTES-V39.0.1.md) ·  [Installations- und Betriebsanleitung](DEPLOYMENT.md) · [Release Notes](RELEASE-NOTES.md)
Deutschsprachige, selbst hostbare Node.js-Anwendung mit Vue 3, interaktivem
Three.js-3D-Würfel (Canvas-Fallback), acht Lektionen mit je acht bis zwölf geometrisch verifizierten
Varianten (Rotationen sowie gültige Wiederholungen und Umkehrfolgen), Lerncoach, animierten Hinweisen, freiem
Spiel, eigenständigen Übungen, Abschlussprüfung, XP, Level, Serien und Abzeichen.
Der Coach erklärt jeden geführten Zug anhand des realen Würfelzustands: markierter Stein, aktuelle und nächste Position, Zielkriterium, Vorbereitung späterer Züge und temporär verschobene Zielsteine. Vorher-/Nachher-Netze und 3D-Markierung zeigen denselben physischen Stein. Die Zielstein-Zählung bezieht sich auf das aktuelle Lernziel, nicht auf die Anzahl richtiger Sticker. Im freien Spiel erklärt der Coach die berechnete Zugfolge, jedoch keine garantierte kürzeste Lösung oder universelle Anfängermethode.

Der Browser-Solver arbeitet zustandsbasiert in einem Web Worker (Two-Phase).
Die geführten Lektionen sind kuratierte Lernaufgaben, kein universeller
Schicht-für-Schicht-Tutor für beliebige Eingabewürfel.


## V39 – Adaptives Training zur vollständigen Selbstständigkeit

Siehe [V39 Release Notes](RELEASE-NOTES.md). Drei getrennte Unterstützungsstufen pro Anfängerziel, eine begrenzte Historie eigenständiger Lösungen, mathematisch geprüfte optionale Hilfen, Empfehlungen aus V37/V38, vollständige Selbsttests ohne Coach und zwei Abzeichen. Neue Fortschrittsdaten werden additiv in der vorhandenen zentralen objyDB gespeichert. Im Gastmodus bleiben sie lokal. Keine neuen Collections oder Laufzeitabhängigkeiten.

## V38 – Intelligenter Lösungsdialog

* Zustandsbasierter sokratischer Coach in deutscher Sprache: zuerst nächstes Teilziel der Anfängermethode identifizieren, dann einen tatsächlich noch fehlenden Zielstein auswählen. Mehrere fachlich gültige Steinantworten werden akzeptiert. Der Coach zeigt Fehlerrückmeldungen statt sofort den nächsten Zug vorzugeben.
* Kurze Technikdialoge aus dem bewährten V34-Katalog für alle sieben Teilziele, oder vollständiger 20-Drehungen-Mischwürfel. Der Server wählt die legale Ausgangsstellung; keine frei eingesandten Cube-States. Neue Technikaufgabe bevorzugt eine andere Stellung als die noch gespeicherten Dialoge.
* Vor dem Drehen eine eigene Folge von 1–12 legalen Ebenendrehungen planen. Zwei getrennte Fragen: tatsächlicher Zielplatz des gewählten Steins nach der Folge und Veränderung der Anzahl korrekter Zielsteine. Antwort auf Positionsfrage wird erst nach der Wirkungsfrage ausgewertet. Das Planen verändert den echten Würfel nicht.
* Auswertung gegen den real berechneten Endzustand, markierter Stein, Vorher-/Nachher-Netze und Steinweg je Drehung. Geprüfte Erklärung des ersten Zugs aus der tatsächlichen Folge, erkennbare Zielgewinne, verlorene und zwischenzeitlich wiederhergestellte Teilziele. Der Spieler entscheidet anschließend, ob der Plan am 3D-Würfel animiert ausgeführt oder verworfen wird. Jede legale Lösung ist zulässig; kurzfristige Verluste sind nicht automatisch Fehler.
* Zwei abgestufte, optional anforderbare Hilfen: zustandsbezogene Denkhilfe, danach geprüfter Teilplan aus dem vorhandenen Beginner-Worker. Die Hilfe wird gespeichert, bevor der Worker startet. Der Teilplan wird nur angezeigt, wenn er gegen den echten Zustand und das Ziel verifiziert wurde. Nach Abweichungen wird neu berechnet. Kein LLM, keine zusätzlichen externen Dienste.
* Adaptive Rückmeldungen zu Position, Zielwirkung, Steinwahl, fehlenden früheren Zielen und Rückkehr in frühere Zustände. Empfehlung zuerst aus bisherigen Dialogfehlern bzw. Hilfen, sonst aus einem fälligen persönlichen V37-Anfängerziel. V37-Daten werden nicht verändert.
* Kompetenzprofil auf Basis abgeschlossener Dialogrunden, zwei Abzeichen im noch gespeicherten Verlauf. Nur ein tatsächlich ausgeführter, verändernder und im selben Dialog erstmals geprüfter Plan mit beiden richtigen Vorhersagen, erster richtiger Ziel-/Steinwahl und ohne Hilfe gilt als eigenständiger Nachweis. Verwerfen, unveränderte Endzustände und wiederholte Simulationen ergeben keinen neuen Nachweis. Keine zusätzlichen XP.
* Aktiver Dialog einschließlich festgelegter Pläne und Antworten bleibt nach Neuladen und Neustart erhalten; noch nicht festgelegte lokale Entwürfe sind bewusst flüchtig. 480 ausgeführte Züge, maximal 100 Runden und 640 Ereignisse pro Dialog, ein aktiver Dialog und acht vorherige beendete Dialoge. Erfolgreiche Technikübung endet am Teilziel, Vollwürfel ausschließlich bei SOLVED.

**objyDB**
Additiv `playerProgress.profile.solutionDialog` (Version 1) innerhalb der bestehenden zentralen Collection. Keine Tenants oder neue Collection; bestehende CAS-Revision/Action-ID, Authentifizierung und Origin-Prüfung. POST `/api/v1/game/solution-dialog`. Aktionen: start (mode practice + goal oder mode full), goal/piece/position/effect (runId, choice), plan (runId, moves), apply/discard/hint/stop (runId). Das Replay kontrolliert Phasen, Ausgangsbild, Ziel, Zuordnung der Antworten, Ergebnis und Grenzen. Die statische Vorschau speichert nur lokal.


## V37 – Intelligentes Fehler- und Wiederholungstraining

* Persönliche Aufgaben aus abgeschlossenen bzw. ausgewerteten V35-Abschnitten und gespeicherten V36-Fällen. Erkannte Befunde: Ziel nicht erreicht, am Zwischenstand verlorene Ziele, mathematisch vereinfachbare Zugfolge, genutzte Hilfe oder nicht eigenständige V36-Wiederholung. Keine Wertung zwischenzeitlich verschobener Steine als Fehler.
* Pro Route und Teilziel ein stabiler Lernplan (maximal zwölf persönliche Fähigkeiten), beim ersten Start aus dem eigenen Profil übernommen. Weitere beobachtete Fähigkeiten erscheinen automatisch; einmal übernommene Originalstellungen bleiben als Vergleich erhalten.
* Zwei Phasen: Originalstellung ohne Drehhilfe lösen, danach eine andere legale Stellung mit demselben Ziel und möglichst ähnlichen erfüllten Teilzielen. Alle bereits erfüllten Ziele des jeweiligen Startbildes müssen am Ende wiederhergestellt werden. Jede gültige Zugfolge ist zulässig.
* Neue Variante aus dem verifizierten V34-Katalog: Startbilder aus den verfügbaren V35/V36-Quellen, V34-gesehen-Listen und V37-Stellungen werden ausgeschlossen. Wenn keine neue Variante übrig ist, ausdrücklich bekannte Wiederholungsstellung ohne neuen Transfernachweis. Keine Behauptung, außerhalb der App unbekannte Zustände oder externe Hilfen erkennen zu können.
* Nur ein eigenständiges Paar mit frischer Variante erhöht den Wiederholungsabstand (1, 3, 7, 14, 30 Tage; danach maximal 30 Tage). Hilfe, Abbruch, Zuglimit oder bekannte Variante setzen auf einen Tag zurück. Bei mindestens 30 Tagen Überfälligkeit beginnt die nächste bestätigte Serie wieder mit einem Tag; bei langer Pause zwischen den beiden Teilversuchen ebenfalls. Fristen in 24-Stunden-Intervallen, Anzeige in lokaler Zeitzone.
* Eine aktive Stellung bleibt beim Neuladen und nach Neustart erhalten. Lernplan, Fälligkeitsanzeige, zwei Abzeichen auf Basis der gespeicherten Zyklen, animierter 3D-Würfel, Würfelnetz, deutsche Zielerklärung, optionaler verifizierter Drehhinweis. Keine zusätzlichen XP und keine pauschale Kompetenzanrechnung.
* Beispieltraining ohne persönliche Beobachtungen möglich; es zählt nicht zu persönlichen Nachweisen.
* Sechs letzte Zyklen je Fähigkeit, maximal 480 legale Drehungen und ein Hilfe-Ereignis je Versuch. Ein aktiver Versuch je Profil. Intervall/Rolling badges werden aus gespeicherten Zyklen abgeleitet, keine unbegrenzte Lebenszeitstatistik.

**objyDB**
Additiv `playerProgress.profile.reviewTraining` Version 1 in vorhandener zentraler Collection. Kein Tenant, kein Schemawechsel, keine neue Runtime-Abhängigkeit. POST `/api/v1/game/review-training`: start mit key; turn mit runId und move; hint oder stop mit runId. Server bestimmt Ausgangsbild, Ziel, Variantenwahl, Fälligkeit, tatsächlichen Zustand und Ergebnis. Authentifizierung, Origin-Prüfung, Revisionskontrolle, Action-ID und CAS wie bisher.


## V36 – Persönliche Lösungsanalyse

- Über Lernreise, Weitere Modi oder Lösungsnavigator. Liest bestätigte V35-Navigator-Zugprotokolle auch aus laufenden Versuchen. Gesamter Verlauf und einzelne Bewegungsabschnitte lassen sich am 3D-Würfel abspielen, pausieren und schrittweise betrachten. Nur echte Züge werden als Spielzustand ausgewertet; vorherige Vergleichssimulationen zählen als Hilfe, nicht als Drehung.
- Bereits ausdrücklich bewertete, gelöste oder beendete Abschnitte mit mindestens einem Zug werden analysiert. Priorisierung nach nicht erreichtem Ziel, am Ende verlorenen Teilzielen, entfernbarem Weg und genutzter Hilfe. Keine pauschale Fehlerwertung für zwischenzeitlich offene Ebenen.
- Schleifen zu exakt identischen 54-Facelet-Zuständen entfernen und aufeinanderfolgende gleichseitige Drehungen kombinieren; die vereinfachte Folge wird gegen den ursprünglichen Endzustand geprüft. Ist das Ziel im Original nicht erreicht, ist die vereinfachte Folge keine Lösung. Optional wird ein tatsächlich validierter Zielweg im Browser-Worker berechnet; er verwendet die Anfängermethode, wird am ersten erfolgreichen Zielzustand abgeschnitten und ist nicht garantiert optimal.
- Aus dem gewählten Originalabschnitt entsteht per Klick eine eigene Wiederholungsstellung mit exakt gleichem Startbild und Ziel. Alle vorher erfüllten Ziele müssen am Ende erneut erfüllt sein. Jede legale Lösung ist zulässig. Keine Eingabe beliebiger Startzustände über die API.
- Optionaler geprüfter grafischer Zughinweis mit deutscher Erklärung, neu berechnet bei Abweichung. Erfolgreiche Wiederholung ohne Drehhilfe im Versuch gilt als Verbesserung, wenn das Original noch offen war, die Zugzahl geringer ist oder das Original mit Unterstützung bei mindestens gleich guter Zugzahl gelöst wurde. Vorherige Review-Hilfen sind zulässig; dies ist keine unabhängige Prüfung oder externer Hilfsmittel-Nachweis.
- Kompetenzprofil nach Lösungsroute und Teilziel, Wochenverlauf bis zu acht beobachteten Kalenderwochen (UTC, Montag), 12 zuletzt erstellte eigene Stellungen mit je sechs beendeten Versuchen, max. 480 Drehungen pro Versuch. Zwei Abzeichen für eine bzw. zwei verschiedene verbesserte Startstellungen. Zwei überprüfbare Nachweise bleiben separat erhalten. Keine zusätzlichen XP und keine pauschale Anrechnung auf andere Module.
- Übungen bleiben verfügbar, wenn die ursprüngliche Navigator-Historie durch spätere Läufe rotiert. Ein aktiver Wiederholungsversuch bleibt beim Neuladen erhalten. Die statische Vorschau speichert lokal; das Node-Release nutzt bei Anmeldung die zentrale objyDB.

**objyDB:** Additiv `playerProgress.profile.solutionAnalysis` (Version 1), POST `/api/v1/game/solution-analysis` mit bestehenden Session-, Revision- und CAS-Prüfungen. Details in Release Notes und Sicherheitsprüfung.

## V35 – Ganzheitlicher Lösungsnavigator

- Vollständige legale 20-Zug-Mischungen, frei gewählte Teilziele in Anfänger- oder CFOP-Zielreihenfolge. Keine vorgegebene Zugfolge, kein Zeitdruck. Ein späteres Ziel darf gewählt werden; Erfolg ist der tatsächliche Würfelzustand.
- Planung, animierte Drehungen, explizite Zwischenbewertung; anhand tatsächlicher Zielmerkmale und kumulativer Teilziele werden Zugewinne und am Ende verlorene Ziele erklärt. Vorübergehend offene Ebenen sind keine automatischen Fehler.
- Eigene Zugfolgen A/B (je 1–32 Drehungen) ab demselben Ausgangsbild vergleichen. Beide Endzustände sind reine Simulationen, kein Eingriff in den Spielzustand und kein automatisches Ausführen. Hilfen und Simulationen werden protokolliert.
- Hinweise auf wiederholte Zustände und direkt aufeinanderfolgende Drehungen derselben Ebene; keine Aussage über mathematisch kürzeste Lösungen. Analyse der abgeschlossenen Teilzielpläne.
- Optionale zweistufige Hilfe je Plan: Denkhilfe, dann grafische Zuganweisung mit Ursache-Wirkungs-Erklärung aus verifizierter Anfänger-Lösung im Worker (auch bei gewähltem CFOP-Pfad als gekennzeichnete sichere Alternative). Kein automatischer Hinweis; Empfehlung anhand V34-Nachweisen und bisherigen Laufdaten. Nach Abschluss wird die Hilfe zurückgesetzt. Bei Abweichung wird neu berechnet.
- Drei neue Abzeichen: erster vollendeter Navigator-Lauf, einmal ohne Hinweise/Simulation, zweimal verschiedene Startbilder ohne Hinweise/Simulation. Keine zusätzlichen XP und keine pauschale Anrechnung auf andere Module.
- Weiterlernen über Lernreise, Transfertraining oder Weitere Modi. Max. 480 Drehungen, 600 Ereignisse, 40 Pläne, 12 Vergleiche, acht archivierte Läufe, separater erster Abschluss und zwei vollständige Nachweise. Die 20 Mischzüge sind keine garantierte Schwierigkeit und keine uniforme Stichprobe aller Zustände.


**objyDB:** Additiv `playerProgress.profile.navigator` (Version 1), POST `/api/v1/game/navigator` mit bestehenden Session-, Revision- und CAS-Prüfungen. Details in Release Notes und Sicherheitsprüfung.

## V34 – Intelligentes Transfertraining

Über Lernreise → „Transfertraining öffnen“, Lernwerkstatt oder Algorithmustraining. 188 verifizierte neue Startaufgaben relativ zu Academy, Methodenvarianten und V33 (Anfängermethode 112, CFOP 76; Überschneidungen zwischen Routen und anderen Modulen möglich). Je nach Lösungsroute erstes offenes Teilziel erkennen, geeignetes Bewegungsmuster wählen, dann mit eigenen legalen Drehungen zum Ziel. Ein falsch ausgewähltes Muster hat einen separat animierbaren Vorher-/Nachher-Vergleich; es ändert nicht den Spielwürfel. Mehrere korrekte Optionen und abweichende legale Wege sind erlaubt. Zielmerkmale und zuvor gelöste Teilziele werden ausgerechnet. Hinweise oder Fehlversuche in einer Phase schließen den unabhängigen Nachweis dieser Aufgabe aus; zwei verschiedene Startbilder bestätigen eine Fähigkeit. Drei Abzeichen, keine zusätzlichen XP. Empfehlung aus V33-Kettennachweisen, Werkstatt und bisherigen versuchten Transferaufgaben. Endliche Aufgabenbank; nach Erschöpfung werden Beispiele wiederholt.

**objyDB:** Zentrale Collection `playerProgress`, additiv `profile.transferTraining` (Version 1). API POST /api/v1/game/transfer-training: kind start/track (beginner | cfop); danach kind goal/runId/choice, pattern/runId/choice, turn/runId/move, hint/runId oder stop/runId; zusätzlich revision/actionId. Authentifizierter Spieler, bestehende CAS-Revision und Action-ID. Server bestimmt Fall und Phase selbst, prüft Antworten und tatsächliche Drehungen; 150 Züge pro Lauf, höchstens eine aktive Aufgabe, feste Kataloggrenzen. Kein neues Tenant-, Collection- oder Runtime-Abhängigkeitsmodell. Gastmodus speichert lokal; Online-API gegen objyDB-HTTP/CAS-Testdoppel, nicht Produktivdatenbank geprüft. Keine beaufsichtigte Prüfung.

## V33 – Intuitives Algorithmustraining

Über Lernreise → „Algorithmustraining öffnen“ oder die adaptive Lernwerkstatt. 15 Beispiele mit 45 Bewegungsgruppen aus Anfänger-, F2L-, OLL- und PLL-Techniken. Animierte Schritte, tatsächliche Steinpositionen und Orientierungen, graphischer Vorher-/Nachher-Vergleich; gleiche und horizontal gedrehte Bewegungsmuster sind verlinkt. Drei Stufen je Gruppe: vollständige Anleitung, nur erster Zug, ohne Anleitung; vollständige Folge erst nach unabhängiger Reproduktion aller Gruppen. Eine abweichende legale Drehung wird ausgeführt und mit der vorgesehenen verglichen. Hilfe oder Fehler reduzieren die Nachweisstufe. Drei Abzeichen, keine zusätzlichen XP oder Kompetenznachweise anderer Module.

**objyDB:** Zentrale Collection `playerProgress`, additiv `profile.algorithmTraining` (Version 1). API POST /api/v1/game/algorithm-training: kind start/caseId/groupIndex (null = ganze Folge); danach kind turn/runId/move, hint/runId oder stop/runId; zusätzlich revision/actionId. Session und CAS bestehender GameService. Server wählt Modus und rekonstruiert ausschließlich aus festen legalen Beispielen und tatsächlichen Zügen den Lernfortschritt. Maximal ein aktiver Lauf, feste 15 Fälle und maximal 48 Züge, tatsächlicher längster Fall 26. Keine neue Collection, kein Tenant, keine neue Runtime-Abhängigkeit. Gastmodus lokal. Die API wurde gegen ein HTTP/CAS-Testdoppel, nicht gegen eine Produktivdatenbank geprüft. Keine Hilfsmittelkontrolle; nicht zur Wettkampf-Zertifizierung.

## V32 – Adaptive Lernwerkstatt

Die Lernreise und „Weitere Modi“ enthalten den neuen Einstieg zur Werkstatt. Die acht vorhandenen Schicht-für-Schicht-Techniken bilden eigenständige Lernpfade. Empfehlungen berücksichtigen tatsächlich gespeicherte Fehler aus Verständnisfragen der Academy, Vorhersagen des Techniklabors, beobachteten Gegendrehungen in geführten Originalzugfolgen und Antworten des Fehlertrainers. Historische Beobachtungen sind Anhaltspunkte für eine gezielte Wiederholung, keine umfassende psychologische Diagnose. Die Werkstatt selbst erfasst falsche Antworten, Erfolge mit/ohne Hilfe und nicht gelöste Versuche bei Erreichen des Zuglimits. Freie alternative legale Drehungen gelten nicht automatisch als Fehler.

- **Verstehen:** Eine passend zum beobachteten Fehlertyp gewählte interaktive Verständnisfrage mit markiertem physischen Stein, vollständigem Würfelnetz und nachvollziehbarem Feedback. Relevante Bewegungsfolgen können nach der Antwort animiert werden. Sechs Kategorien (aktuelle Position, Zielplatz, Vorhersage, Orientierung, Ergebnis, Richtung).
- **Anwenden:** Kurzes Zielbild aus der letzten bis zu drei Drehungen einer legalen Kursvariante. Der tatsächliche Zielzustand entscheidet, nicht die vorgegebene Folge.
- **Selbstständig lösen:** Zwei verschiedene legale Ausgangszustände aus dem vollständigen Variantenkatalog der jeweiligen Technik. Erfolg bedeutet Erreichen des kumulativen Teilziels unabhängig von der Zugfolge.
- **Adaptive Hilfe:** Drei Stufen (keine, Denkhilfe, genaue Anleitung). Eine Fehlantwort oder das Erreichen des Limits erhöht die Hilfe; ein Erfolg mit Hilfe reduziert sie beim nächsten Versuch. Nur ein ohne Hilfe erreichter Erfolg zählt für den nächsten Lernabschnitt. Ein unterstützter oder nicht bestandener Transfer führt zurück zur kurzen Übung und setzt die Transfer-Nachweiskette zurück. Aussteigen/Speichern verzichtet auf eine Fehlerwertung, aber bereits angezeigte Hilfe bleibt für die nächste Aufgabe erhalten. Die genaue Zugfolge ist ein geprüfter Rückweg zum Ausgangszustand mit anschließender Lernfolge, keine optimale Neuplanung beliebiger Würfel.
- **Langzeittraining:** Nach zwei unabhängigen Transfererfolgen erste Wiederholung in einem Tag, danach 3/7/14/30 Tage bei fälliger unabhängiger Wiederholung. Eine freiwillige frühere Wiederholung verschiebt die Frist nicht. Neue beobachtete Fehler aus den genannten Quellen priorisieren den betreffenden Verständnischeck und öffnen die Nachweiskette beim Start erneut. Die Lernlandkarte unterscheidet offen, gefestigt und fällig.
- **Gamification:** Zwei Werkstatt-Abzeichen, keine zusätzlichen XP. Werkstattnachweise sind lokal auf die Werkstatt beschränkt, ersetzen weder Academy-Kompetenzen noch Prüfungs- oder Tagesplan-Nachweise. Bestehende Academy-Freigaben werden respektiert; innerhalb der Werkstatt sind weitere Techniken auch nach bestätigten vorangehenden Werkstatt-Techniken zugänglich.
- **objyDB:** Additives versioniertes Feld `playerProgress.profile.workshop` (version 1) in der bestehenden zentralen DB. `POST /api/v1/game/workshop`: `kind:start` mit optionalem `lesson`; danach `answer` (choice), `turn` (move), `hint`, `stop`, mit runId. Revision und Action-ID wie bisher; Session und CAS. Server wählt Variante, Stufe und Hilfen und bestimmt Erfolg aus der tatsächlichen Antwort bzw. dem rekonstruierten Würfelzustand. Maximal 100 Drehungen pro Übung; maximal ein aktiver Lauf, feste acht Techniken, zwei verschiedene Nachweise pro Technik. Keine neue Collection, kein Tenant, keine neue Runtime-Abhängigkeit.
- Persistenz im Online-Konto bzw. lokal im Gastmodus. Die Aufgaben sind mathematisch geprüfte Lernbeispiele, kein universeller Solver für beliebige reale Würfel. Externe Hilfsmittel können nicht überwacht werden; Gastdaten sind manipulierbar, Online-Lernnachweise sind keine beaufsichtigten Prüfungen.

## V31 – Vom ersten Stein zum eigenen Würfel

Der Anfängerpfad ist direkt auf der Lernreise erreichbar. Neue Spieler beginnen dort ohne Vorwissen; bestehende Spieler behalten alle Module und ihren Tagesplan. Fünf interaktive Aufgaben vermitteln Mittelsteine, Kanten, Ecken, Viertel- und Halbdrehungen. Auswählen am Würfel oder am vollständigen Würfelnetz; falsche Antworten führen zu konkreten Hilfen, nach wiederholten Fehlern zu grafischen Markierungen.

Anschließend wird ein legaler 12-Zug-Mischzustand erzeugt. Die sieben Teilziele des Schicht-für-Schicht-Wegs werden am **selben** Würfel durchlaufen. Der Worker ermittelt die Lösung aus dem aktuellen Zustand; die Folge wird auf alle kumulativen Zielzustände und das tatsächlich gelöste Ergebnis geprüft. Der Coach zeigt die Zielfarbe, Drehrichtung, Zielsteine, Bewegungsursache und vorübergehend geöffnete Ebenen. Eine alternative legale Drehung ist nicht automatisch falsch: Der Coach plant dann neu. Die Vorschau lässt sich ausblenden; nach wiederholten Schleifen oder Rückgängig bietet der Coach stärkere Hilfe an. Farbbeschriftungen, Drehtasten und reduzierbares Tempo helfen auch am kleineren Bildschirm. Die Anzahl der Mischzüge bestimmt nicht zuverlässig den Schwierigkeitsgrad; der Lernweg kann deutlich mehr Züge benötigen und ist keine kürzeste Lösung.

Nach dem ersten vollständig gelösten Würfel wird eine neue, vom ersten Würfel verschiedene legale 20-Zug-Mischung freigeschaltet. In dieser Runde gibt es weder Lösungshinweise noch Rückgängig oder Zeitdruck. Die Academy bleibt zum separaten Üben erreichbar. Maximal 480 Drehaktionen je Versuch; bei Erreichen des Limits darf neu gemischt werden. Zwei Abzeichen markieren den geführten und den eigenständigen vollständigen Erfolg. Es gibt keine zusätzlichen XP und keine pauschale Anrechnung auf Academy-Kompetenzen, Tagespläne oder Wettbewerbe.

**objyDB:** Additives versioniertes Feld `playerProgress.profile.beginner`; keine neue Collection, kein Tenant, keine neue Abhängigkeit. `POST /api/v1/game/beginner` mit Session, Revision, Action-ID und CAS. Intro-Operationen: pick (index), introTurn (move), introUndo, introRetry, next, jeweils taskId. Vollwürfel: start (mode guided/solo), turn (move), undo (nur guided), restart, jeweils bei Folgeschritten mode und runId. Server bestimmt Mischungen und Fortschritt, prüft alle Aktionen und speichert nur den bestätigten Lernstand. Alte Profile werden beim Lesen normalisiert. Der lokale Gastmodus speichert im Browser und ist kein vertrauenswürdiger Wettbewerbsnachweis. Auch der Online-Lernmodus ist keine beaufsichtigte Prüfung: Ein Client erhält die Mischdaten, und externe Lösungswerkzeuge sind nicht kontrollierbar.

## V30 – Persönliche tägliche Lernsteuerung

Die Lernreise zeigt zuerst einen konkreten, erklärten nächsten Schritt und bis zu drei Tagesaufgaben. Empfehlungen leiten sich regelbasiert aus Einstiegstest, freigeschalteten Lektionen, beobachteten Fehlern, fälligen Wiederholungen und offenen bzw. abgeschlossenen Übungen ab. Tagesaufgaben können in beliebiger Reihenfolge begonnen werden; die Spezialtrainer liegen unter „Alle Lernmodule“. Die bestehende Lernlandkarte bleibt zugänglich.

- Neue Spieler starten mit Orientierung, Grundlagen und Steinvorhersage; weiter fortgeschrittene Spieler erhalten passende F2L-, OLL-, PLL- und Selbstständigkeitsaufgaben.
- Tagesziel 1–3 Aufgaben. Der Vorschlag wird beim ersten Aufgabenstart verbindlich gespeichert; danach gilt eine Änderung der Zielanzahl erst ab dem nächsten Plan. Tagesgrenze 00:00 UTC, wie im bestehenden Coach. Keine rückwirkende Anrechnung vor dem Start bzw. nach dem Tageswechsel.
- Die Erfüllung wird aus neuen, exakt passenden Erfolgen des jeweiligen Moduls abgeleitet: richtige Antwort, unabhängige Lösung, Abschluss einer konkreten Lektion bzw. eines passenden Übungslaufs. Einstiegscheck zählt bei vollständiger Bearbeitung, nicht als Kompetenznachweis. Ein bloßer Klick oder ein Start zählt nicht. Bestehende Modul-XP bleiben unverändert.
- Abzeichen „Lernroutine aufgebaut“ nach drei und „Drangeblieben“ nach sieben vollständig abgeschlossenen Plänen. Serie und Verlauf der letzten bis zu 60 archivierten Pläne werden angezeigt (Ansicht der letzten sieben).
- Online speichert die vorhandene CAS-geschützte Änderung des Fortschritts atomar auch den Tagesplan. Gastmodus speichert lokal; dessen Inhalt ist kein vertrauenswürdiger Wettbewerbsnachweis. Neue API: `POST /api/v1/game/planner` mit `kind:prepare` oder `kind:target,target:1|2|3` sowie Revision und Action-ID. Keine Mark-complete-API, keine neue Collection, kein Tenant, kein LLM, keine zusätzliche Abhängigkeit.
- Ein inkompatibler offener Lauf in einem Spezialtrainer wird nicht überschrieben; der Spieler kann ihn beenden. Der Academy-Lauf wird bei explizitem Wechsel einer Übung wie bisher ersetzt, ausgenommen eine laufende Prüfung.

## V18 – Strategischer Lösungscoach

Im Menü **Strategie** und im Lerncoach ist ein freies, zustandsbasiertes Teilzieltraining verfügbar. Wähle eine zufällige 6-, 12- oder 20-Zug-Mischung oder einen beliebigen physisch legalen 54-Sticker-Zustand (Reihenfolge URFDLB, je neun Farbbuchstaben in Zeilenfolge). Der aktuelle Academy-Würfel kann übernommen werden. Die Mischzugzahl ist kein garantierter Schwierigkeitsgrad. Automatisch wird das erste nicht erfüllte Ziel der siebenstufigen Methode gewählt; alternativ sind alle sieben Ziele direkt wählbar. Ziel bereits erfüllt? Wähle ein weiteres Ziel. Nach Erfolg kann der echte erreichte Zustand zum nächsten offenen Ziel fortgeführt werden.

Jeder legale Zug ist erlaubt; es zählt das erste Erreichen des gewählten Ziels einschließlich der vorherigen Schichten, nicht eine bestimmte Musterfolge. Der Coach bietet drei gestufte Hilfen: Zielstein/Position, nächste Ebene, schließlich exakter Zug samt geometrisch hergeleiteter Zielstein-Erklärung und ggf. Wiederherstellung vorübergehend verschobener Steine. Bei Abweichungen wird die restliche Route aus dem neuen Zustand neu berechnet. Berechnung in einem Web Worker mit dem vorhandenen siebenstufigen Solver. Hinweise beginnen in jeder Runde ausgeschaltet; ihre Nutzung kennzeichnet den gesamten Versuch als geführt. Nach geführtem Erfolg empfiehlt der Coach eine Stufe weniger, nach unabhängiger Lösung Stufe 0, bei Schwierigkeiten eine stärkere Hilfe. Keine KI-API und keine zusätzliche Runtime-Abhängigkeit.

Nach Erfolg oder Beenden des Versuchs werden Zustands-Schleifen (exakt gleicher 54-Sticker-Zustand) und anschließend zusammenfassbare benachbarte Züge ermittelt. Beide Kürzungen erhalten den exakten Endzustand, keine globale Optimalitätsgarantie. Temporäre Zielsteinverluste sind keine pauschalen Fehler. Zwei Referenzen (Schicht-für-Schicht und Two-Phase) können aus dem ursprünglichen Zustand berechnet werden. Jede Folge wird beim ersten Erreichen des ausgewählten Teilziels abgeschnitten, bewertet und kann einzeln animiert werden. Two-Phase sucht eine vollständige Lösung, nicht einen speziell optimalen Teilzielweg; daher kann der Schichtweg bei Teilzielen deutlich kürzer sein. Es handelt sich nicht um offiziell gemessene Zeiten oder einen optimalen Solver.

**Gamification:** Erstes unabhängiges Erreichen jedes der sieben Ziele in einer zufälligen Trainingsmischung oder deren Fortsetzung gibt einmalig 30 XP, drei Abzeichen. Importierte Würfelzustände sind freies Üben ohne XP oder Kompetenznachweise. Pro Versuch maximal 300 Züge. Das Kompetenzprofil zeigt unabhängige und geführte Erfolge, nicht bestandene Versuche und nachgewiesene Kürzungen. Vergleichsanimationen ändern weder Spielstand noch XP.

**objyDB:** Zentrale Collection `playerProgress`, additiv `profile.strategy` (version 1, items und active). POST /api/v1/game/strategy verwendet bestehende Authentifizierung, Revision, Action-ID und CAS. Start mit source random/import/continue, goal auto oder Ziel-ID, difficulty 6/12/20 bei random, initial bei import, runId bei continue. Folgeschritte kind turn/hint/stop mit runId und legalem move bei turn. Server erzeugt Trainingsmischung, validiert physische Legalität, berechnet aus initial und history das Ziel unabhängig vom Client und entscheidet XP. Keine neuen Collections, keine Tenants, keine Migration. Alte Profile werden beim Lesen normalisiert. Die Gastvorschau speichert lokal; die Online-API ist mit objyDB-HTTP-Testdoppel, nicht Produktivdatenbank geprüft.

## V17 – Algorithmus-Verständnislabor

Im Hauptmenü **Labor** und im Lerncoach ist das neue Experimentierlabor erreichbar. Sechs kuratierte Beispiele erklären anhand von tatsächlich ausgeführten Zügen, warum Kommutatoren (A B A⁻¹ B⁻¹) und Konjugationen (A B A⁻¹) funktionieren. Zwei frei eingegebene Blöcke erzeugen die konkrete Zugfolge; eine freie Folge mit maximal 48 standardisierten Außenschichtzügen ist ebenfalls möglich. Inverse kehren Reihenfolge und Drehrichtung um; direktes Kürzen fasst nur benachbarte Züge derselben Seite zusammen. Keine Behauptung einer global optimalen Folge. Keine M/E/S-, Breit- oder Rotationsnotation.

Der gelöste Würfel ist der Referenzzustand. Simulation, Einzelschritte, Zeitregler und dreistufiges Animationstempo zeigen jeden legalen Zwischenzustand. Das Netz umrandet alle Sticker eines veränderten Kanten- oder Ecksteins, nicht nur andersfarbige Sticker. Die Liste verfolgt die physische Steinidentität anhand der Farben; Auswahl markiert die aktuelle Position in 3D. Endanalyse unterscheidet verschobene, am Platz gedrehte, unveränderte und zwischenzeitlich veränderte, wiederhergestellte Steine. Platzwechselzyklen beschreiben die Permutation und nicht die Orientierung. Die gesamte 54-Sticker-Konfiguration enthält beides eindeutig; zwei Folgen sind genau dann äquivalent, wenn ihre Wirkung auf den Referenzwürfel identisch ist. HTM und QTM werden separat gezählt; die Analyse bewertet keine echten Fingerbewegungen oder universell kürzesten Algorithmen.

Zwölf Übungen: sechs Vorhersagen des Wirkungsumfangs und sechs Konstruktionen eines vorgegebenen Zustands, davon eine Identitätsaufgabe mit 4-Zug-Kommutator-Struktur. Ein Treffer wird allein durch die gültige Auswahl bzw. den tatsächlichen Zielzustand (und bei der Identitätsübung zusätzlich die geforderte Struktur) bewertet. Richtige Aufgaben verdienen einmalig 10/20 XP und drei Abzeichen können erworben werden. Für Konstruktionen sind andere gültige Wege erlaubt. Empfehlung: offene, dann häufig falsch beantwortete und länger nicht trainierte Aufgaben. Bis zu 24 benannte Algorithmen pro Profil speicherbar. Entwürfe im Experiment werden erst nach ausdrücklichem Speichern persistent; Aufgabenstatus und Antworten bleiben erhalten. Keine beaufsichtigte Prüfung, keine externe Hilfsmittelkontrolle.

**objyDB:** Zentrale Collection `playerProgress`, additiv `profile.lab` (version 1, items, active, library). POST /api/v1/game/lab verwendet die bestehende Authentifizierung, Revision, Action-ID und CAS; kind start/taskId, submit/runId/choice oder sequence, save/name/sequence, delete/id. Der Server validiert den Zielzustand, die Aufgaben-ID und die Eingabelimits, berechnet XP selbst und erzeugt IDs. Keine neue Collection, kein Tenant, keine zusätzliche Runtime-Abhängigkeit. V16-Profile erhalten beim Lesen leere Labordaten. Die reguläre Academy-Runde bleibt unverändert. Die Gastvorschau speichert lokal; die Online-API ist mit dem objyDB-HTTP-Testdoppel geprüft, nicht mit einer Produktivdatenbank.

## V16 – Speedcubing Academy

In der Navigation **Speedcubing** stehen 25 mathematisch verifizierte, ausgewählte CFOP-Fälle bereit: 4 Cross, 8 F2L, 7 OLL und 6 PLL. Die festen Academy-Mittelfarben bleiben Weiß oben und Gelb unten, deshalb sind übliche Algorithmen der letzten Ebene auf diese Orientierung transformiert. Es handelt sich nicht um den vollständigen 41-/57-/21-Fälle-Katalog. Jeder Fall startet mit dem inversen Beispielalgorithmus; die jeweils vorausgehenden Lernziele sind bei F2L, OLL und PLL erfüllt. Geführte Einzelschritte, automatische 3D-Animation, Würfelnetz, Zugnotation, wiederkehrende Bewegungsblöcke und Hinweise zur Fingertechnik können in drei Tempi trainiert werden. Bei Abweichungen zeigt der Coach einen reversiblen Weg zurück zum Beispielweg; gültige Alternativen werden akzeptiert. Die Fingertechnik wird erläutert, aber nicht kameraüberwacht.

Im unabhängigen Test entscheidet ausschließlich der echte erreichte Zielzustand, nicht der Musteralgorithmus. Nachträglich eingeschaltete Hinweise markieren den gesamten Versuch als geführt. Ein erfolgreicher unabhängiger Fall bringt einmalig 20 XP, ein unabhängiger Komplettlauf einmalig 50 XP. Trainierte Fälle, Abbrüche, Hinweise, nicht bestandene Tests, Abweichungen (keine automatische Fehlerwertung), persönliche Bestzeit und beste Zugzahl (HTM: Halbzug zählt als ein Zug) werden getrennt erfasst. Fallzeiten beginnen beim Start inklusive Überlegen. Der freie Komplettlauf startet mit 20 legalen Mischzügen und misst ab erster Drehung; die vier kumulativen Zwischenzeiten zeigen das erstmalige Erreichen des jeweiligen CFOP-Ziels. Andere Lösungsmethoden sind erlaubt; dies sind keine offiziellen Wettkampfzeiten. Drei neue Abzeichen und eine regelbasierte Empfehlung anhand von Hilfen, nicht bestandenen und noch offenen Fällen.

**objyDB:** Additives versioniertes JSON `playerProgress.profile.speed` in der zentralen Collection. POST /api/v1/game/speed mit kind start/turn/hint/stop und revision/actionId, bei Folgeschritten runId. Die serverseitige CAS-Verarbeitung bestimmt Mischzustand, Zeit, Ergebnis, Bestwerte und XP. V15-Profile werden beim Lesen normalisiert; keine neue Collection, kein Tenant, keine zusätzliche Runtime-Abhängigkeit. Die reguläre Academy-Runde bleibt unverändert. Gastvorschau ohne Backend speichert lokal; die Online-API wurde mit objyDB-HTTP-Testdoppel getestet. Keine produktive objyDB-Instanz verbunden.

## V15 – Intuitives Würfelverständnis

Der neue **Denkmodus** ist in der Hauptnavigation, der Academy und im Lerncoach erreichbar. Die 30 vorbereiteten Aufgaben stammen aus legalen Würfelzuständen; alle 18 Drehungen sind in den 18 Vorhersageaufgaben vertreten. Ein echter physischer Kanten- oder Eckstein wird anhand seines Farbsatzes gefunden und im 3D-Würfel und Würfelnetz markiert. Der Spieler sagt voraus, an welcher Position er nach der Drehung landet. Auch der Fall, dass der Stein außerhalb der gedrehten Ebene liegt und unverändert bleibt, wird abgefragt. Nach der Antwort wird die Drehung animiert, die tatsächliche Position und Orientierung erläutert und der Vorher-/Nachher-Zustand verglichen.

Bei den 12 Planaufgaben erstellt der Spieler vor der Simulation eine eigene Zugfolge (je nach Aufgabe bis maximal 6 oder 12 Züge). Die Aufgaben reichen vom ganzen einfach verdrehten Würfel zum weißen Kreuz und den ersten zwei Ebenen. Das System prüft mit den bestehenden exakten Zielprädikaten den Endzustand, nicht die Übereinstimmung mit einem Muster. Jede gültige Folge innerhalb des Limits, die das Ziel erreicht, gilt als richtig. Ein anderer effektiver Pfad als der Beispielweg gilt als alternative Lösung; Zyklen zurück zu einem bereits erreichten Zustand und direkt kürzbare Züge zählen dafür nicht. Dies ist keine Garantie für einen mathematisch optimalen Weg oder einzigartigen Algorithmus. Die Animation zeigt die tatsächlichen Zwischenzustände und gewonnene, vorübergehend verschobene sowie wiederhergestellte Zielsteine. Nach der Wertung können Züge einzeln abgespielt oder frei ausprobiert werden, ohne zusätzliche XP oder Änderungen am abgeschlossenen Ergebnis. Die Aufgaben sind bewusst begrenzt und kein universeller Planungscoach für beliebige Eingabewürfel.

Adaptiv bedeutet: Noch nicht bestandene Aufgaben werden bevorzugt, danach weniger häufig und länger nicht trainierte Aufgaben. Drei wählbare Schwierigkeitsstufen beschränken die Auswahl (Stufe 3 ist Plantraining). Das Kompetenzprofil zeigt richtige Vorhersagen, erfolgreiche Planaufgaben, alternative Lösungen und daraus erworbene XP. Eine richtige Vorhersage bringt 5 XP und ein richtiger Plan 15 XP, jeweils einmal pro Aufgaben-ID. Drei neue Abzeichen. Das V14-Langzeitprofil bleibt getrennt; Denkaufgaben ersetzen keine regulären Lehrgangs- oder Prüfungsnachweise.

**objyDB:** Zentrale Collection `playerProgress`, additiv `profile.intuition` (version 1, items und active). POST /api/v1/game/intuition mit kind start/answer/plan, revision und actionId; Server bestimmt Aufgabe und Run-ID, validiert Antwort/Sequenz und berechnet Ergebnis und XP unabhängig vom Client. Bestehende CAS-Mutation, Kontobindung und Konflikterkennung werden wiederverwendet. V14-Profile erhalten beim Lesen leere neue Daten, keine neue Collection oder Tenant-Struktur. Der bisherige Academy-Spielstand wird nicht überschrieben. Gastmodus speichert lokal; Entwürfe und Experimentierzustände sind nicht persistiert, die aktive Aufgabe und abgegebene Antwort/Plan dagegen schon. Die statische Vorschau hat kein echtes objyDB-Backend. Die Anbindung ist mit einem lokalen objyDB-HTTP-Testdoppel geprüft, nicht mit einer produktiven Datenbank.

## V14 – Intelligentes Langzeittraining

Im Menü **Lerncoach** stehen 32 Teilkompetenzen zur Verfügung: Position, Zielplatz, Drehung und Anwendung je Technik. Der Coach priorisiert offene Wissenslücken, fällige Wiederholungen und anschließend neue Lernschritte. Erst eine richtige, fällige Wiederholung mit einer anderen Aufgabenvariante verlängert das Intervall (1, 3, 7, 14, 30, 60 Tage). Eine vorzeitige richtige Wiederholung verlängert es nicht. Falsche oder übersprungene Antworten setzen die Stufe zurück, geführte Würfelübungen planen eine Wiederholung für den nächsten Tag. Automatik-Demonstrationen zählen nicht. Als gefestigt gilt Stufe 3 oder höher, solange die nächste Wiederholung noch nicht fällig ist. Die 14-Tage-Ansicht zeigt echte Ergebnisse nach UTC. Die Intervalle sind eine regelbasierte Produktentscheidung, keine medizinisch oder wissenschaftlich validierte individuelle Gedächtnisprognose.

Die **Probeprüfung** ist jederzeit verfügbar; die reguläre **Abschlussprüfung** wird nach acht selbstständig gelösten Techniken freigeschaltet (bestehende Kursfreigabe). Beide verwenden jeweils einen frisch gemischten, lösbaren Würfel mit 20 Zügen. Hinweise, Lösungsautomatik, Rückgängig, Zielsteinanalyse und Lösungsfolgen sind im Prüfungsmodus gesperrt. Kein Zeitlimit. Nur die offizielle bestandene Prüfung erhält das V14-Abzeichen; die bestehenden einmaligen 200 XP für den Abschluss bleiben kompatibel. Ein früherer Abschluss bleibt erhalten, wird aber nicht automatisch als V14-Prüfung anerkannt. Das Programm kann externe Hilfsmittel nicht kontrollieren; keine beaufsichtigte Prüfung.

**objyDB:** Erweiterung des bestehenden Profils in der zentralen Collection playerProgress um longTerm (version: 1, items, days, exam). Server validiert Quizantworten, Würfelzüge und Zielzustand; Updates über bestehende CAS-Logik. V13-Profile werden beim Lesen normalisiert und beim nächsten Schreibvorgang erweitert. Keine neue Collection, keine Tenant-Struktur. Alte Wissensziele werden zur Überprüfung fällig, frühere Aktivitäten erzeugen keine rückdatierten Wiederholungen. Die Vorschau läuft lokal als Gast; Online-Integrationen sind mit dem objyDB-HTTP-Testdoppel geprüft, nicht mit einer produktiven Datenbank.

## V13 – Sprachgesteuerter Lerncoach

Im Menü **Echter Würfel** einen echten Würfel erfassen oder Beispielwürfel laden, Lösungsanleitung berechnen und den **AR-Lerncoach** bzw. die **AR-Simulation** starten. Im eingebetteten Sprachcoach Sprachausgabe einschalten, bei Bedarf Mikrofon starten und beim echten Würfel Kamera aktivieren. Beide Geräte benötigen eine ausdrückliche Browserfreigabe; Mikrofon wird nie automatisch beim Laden gestartet. Die Sprachausgabe verwendet die browserseitige SpeechSynthesis-Schnittstelle mit de-DE und bevorzugt eine verfügbare deutsche Stimme. Die optionale Spracherkennung verwendet SpeechRecognition bzw. webkitSpeechRecognition, sofern vorhanden. Während der Ansage pausiert der Erkenner; anschließend wird er mit kurzer Verzögerung wieder aktiviert. Fehler oder verweigerte Berechtigungen stoppen die Spracherkennung ohne Endlosschleife. Beim Verlassen des Modus werden Mikrofon, laufende Sprachausgabe und Kamera beendet.

**Befehle:** Weiter/Prüfen startet die bestehende Mehrflächenprüfung (im eindeutig beschrifteten Beispielmodus simuliert er einen richtigen Zug); Wiederholen liest den aktuellen Schritt bzw. die geforderte Kontrollfläche; Warum erklärt das tatsächliche Lernziel oder den erforderlichen Gegenzug; Mehr Hilfe erhöht die AR-Hilfestufe; Pause bricht eine laufende, noch nicht bestätigte Prüfung ab; Stopp deaktiviert die Sprachfunktionen und bricht eine noch nicht bestätigte Prüfung ab. Ein Sprachbefehl verändert niemals direkt den echten Würfelzustand. Die erfolgreiche V11-Prüfung bleibt Bedingung für Fortschritt. Der Coach sagt die geforderten Mittelfarben, Korrekturen und nächste Lernschritte automatisch an; die Erfassung wartet während Ansagen. Ohne Sprache funktionieren Befehle über das gleiche Textfeld und die bisherigen Bedienelemente. Sprachtempo langsam/normal/schnell und automatische Lernzielerklärung lassen sich einstellen und speichern.

**Datenschutz und Grenzen:** Browserunterstützung, installierte Stimmen, Mikrofon und HTTPS/localhost sind Voraussetzungen für echte Sprache. Je nach Browser kann dessen Sprachdienst Audio extern verarbeiten; Cube Academy selbst überträgt oder speichert keine Audioaufnahmen, Transkripte oder Mikrofonberechtigungen in objyDB. Keine Zusage für Offline-Spracherkennung. Testabdeckung umfasst Befehlsparser, simulierte Speech-API-Ereignisse, Mikrofon-/TTS-Koordination, Berechtigungsfehler, Textbefehle in der interaktiven Vorschau und objyDB-Testserver; keine physische Mikrofon- oder Lautsprecherprüfung. In der Cloud-Vorschau konnte der Browser keine Sprachausgabe bereitstellen; der Textmodus und die Fehlerbehandlung wurden erfolgreich getestet.

**objyDB:** Bestehendes session.voice-JSON mit version, rate und autoExplain. POST /api/v1/physical/voice nimmt voice, revision und actionId entgegen, validiert die Einstellungen serverseitig und aktualisiert sie per CAS, ohne den Cursor zu ändern. Die Einstellungen bleiben beim Neu-Erstellen einer Lösung im gleichen Konto erhalten. Gastmodus persistiert lokal. V12-Pläne ohne voice sind kompatibel, keine neue Collection oder Migration. Node-Server erlaubt Mikrofon ausschließlich für eigene Origin (Permissions-Policy). Upgrade: .env und DB sichern, neues Paket entpacken, bestehende .env übernehmen, npm ci --omit=dev und Node neu starten. Falls Nginx einen eigenen Permissions-Policy-Header setzt, microphone=(self) erlauben.

## V12 – Augmented-Reality-Lerncoach

Im Menü **Echter Würfel** einen Beispielwürfel laden oder einen echten Würfel erfassen und die Anleitung berechnen. **AR-Simulation starten** bzw. **AR-Lerncoach starten** wählen. Im echten Modus Kamera aktivieren und die angeforderte Mittelfarbe frontal zeigen. Der lokale Bildalgorithmus sucht eine 3×3-Farbfläche mit dunklen Fugen innerhalb eines begrenzten zentralen Bildbereichs. Er vergleicht neun Sticker mit der erwarteten Würfelseite (90°-Bildrotationen erlaubt). Bei passender Ansicht werden Position und Größe des Pfeils fortlaufend an die erkannte Fläche angepasst. Ohne Treffer ist der Pfeil ausgeblendet. Die Pfeile animieren 90° im oder gegen den Uhrzeigersinn bzw. 180°. Kein Spiegeln der Videoansicht; die Richtung bezieht sich auf den frontalen Blick auf die gewählte Mittelfarbe.

Die adaptive Hilfestufe wird anhand aufeinanderfolgender bestätigter Züge ermittelt: 0–2 vollständig geführt (Pfeil, Winkel, Hervorhebung und Text); 3–5 reduzierte Hilfe (Pfeil); ab 6 selbstständig (Notation ohne Pfeil). Mehr Hilfe kann vor einem Zug jederzeit lokal hinzugefügt werden. Bei Fehlern und manuellen Schritten wird die Serie zurückgesetzt; bei notwendiger Korrektur immer volle Hilfe. Der bestehende serverseitige V11-Zugcheck bleibt die Entscheidungsinstanz. Pfeilregistrierung ist keine Zugbestätigung, die Prüfung erfolgt weiterhin erst nach einem Einzelzug über mehrere angeforderte Seiten. Demo zeigt virtuelle Farben und animierte Pfeile, keine Live-Hardware.

Grenzen: 2D-AR auf annähernd frontalen, achsenparallel ausgerichteten Würfelseiten mit dunklen Fugen; keine freie räumliche 6DoF-Pose, kein Tracking verdeckter Steine oder Hände. Bei Schräglage, Spiegelung, unzureichendem Kontrast oder einem Würfel ohne dunkle Fugen kann der Pfeil ausbleiben. Die bisherige manuelle Lösung und Rasterprüfung bleiben verfügbar. Bildverarbeitung lokal, keine Bildübertragung. Tests mit synthetischen Farbflächen (Position, Größe, Bildrotation um 90°), Logiktests und spielbare Browser-Simulation, keine Hardwarekamera-Verifikation.

objyDB: vorhandenes JSON session.live.ar enthält version, streak, bestStreak. Serverseitig aus akzeptierten Beobachtungen abgeleitet und über dieselbe CAS-Revision gespeichert. Alte V11-Sessions ohne ar sind kompatibel, beginnen bei voller Hilfe; neue Pläne beginnen eine neue Serie. Gastmodus lokal. Keine neue Collection, keine Migration von V11, keine neuen Laufzeitabhängigkeiten. Upgrade: .env und DB sichern, neues Paket entpacken, bestehende .env übernehmen, npm ci --omit=dev, Node neu starten. Für Kamera HTTPS bzw. localhost verwenden.

## V11 – einzelne echte Drehungen prüfen und verstehen

Im Menü **Echter Würfel** nach der Erfassung und Lösungsberechnung **Live-Kontrolle starten** wählen. Kamera aktivieren, genau einen angezeigten Zug durchführen, anschließend **Drehung prüfen** drücken. Die geforderten Seiten einzeln frontal ins Raster halten. Vier gleichartige, ausreichend sichere Bilder über mindestens 450 ms werden als eine Beobachtung angenommen. Die Erkennung vergleicht Seiten (unabhängig von ihrer Rotation im Bild) mit dem letzten bestätigten Zustand und allen 18 möglichen äußeren Einzelzügen. Ein Zug muss eindeutig sein und mindestens zwei tatsächlich veränderte Ansichten aufweisen. Keine Veränderung, unklare Farben, widersprüchliche Beobachtungen und mehrdeutige Kandidaten schalten den Lernstand nicht weiter.

Der Coach unterscheidet falsche Ebene, Richtung und Winkel. Er zeigt den Gegenzug an und sperrt die manuelle Bestätigung, bis die Umkehrung erkannt oder eine neue vollständige Erfassung vorgenommen wurde. Bei einem weiteren erkannten Fehler während der Korrektur ist eine Neuerfassung erforderlich. Die ursprüngliche Drehung wird danach erneut geübt. Der Beispielwürfel hat eine ausdrücklich gekennzeichnete Kamera-Simulation mit richtigen und falschen Zügen, ohne Hardwarezugriff.

Technische Grenze: Dies ist eine interaktive Live-Bildprüfung nach jedem Einzelzug, keine durchgehende 3D-Pose- oder Handbewegungsverfolgung. Mehrere ungeprüfte Züge können bei Teilansichten einem Einzelzug ähneln; dann neu erfassen. Nicht alle Stickerkombinationen oder Beleuchtungen sind eindeutig. Die Kamera sendet ausschließlich erkannte Farbflächen, niemals Fotos oder Videodaten. Die Erkennung wurde mit synthetischen Farbflächen und der Simulation getestet, nicht mit einer realen Kamera.

objyDB: POST /api/v1/physical/check akzeptiert cursor, revision, actionId und observations (maximal sechs unterschiedliche Seiten, je face und stickers). Der Server berechnet unabhängig den erkannten Zug und schreibt mit CAS in die vorhandene Session. Der additive JSON-Bereich live enthält verified, mistakes, recovered, pending und last. Kein neues Template, keine Migration von V10, keine XP für Kamerazüge. Gastmodus speichert die Angaben lokal. Upgrade V10 → V11: Backup von .env und DB, neues Paket entpacken, .env übernehmen, npm ci --omit=dev, Node neu starten. HTTPS für Kamerazugriff erforderlich.

## V10 – realen 3×3-Würfel erfassen und lösen

Im Menü **Echter Würfel** stehen Kamera, lokales Foto, manuelle Eingabe und ein tatsächlich gemischter Beispielwürfel zur Verfügung. Voraussetzung ist das übliche Farbschema Weiß oben, Grün vorne, Rot rechts, gegenüber Gelb, Blau, Orange. Für jede Seite die angezeigte obere Randfarbe beachten; gegenüberliegende oder gespiegelt angeordnete Sonderfarbschemata werden nicht automatisch kalibriert. Die Kamera verwendet `getUserMedia` (HTTPS oder localhost) und startet erst nach Klick. Würfelseite frontal an das Raster halten, neun Sticker werden in kleinen Median-Farbpatches analysiert. HSV-Klassifikation schlägt Farben vor, unsichere Stellen bleiben Fragezeichen; Schatten, Glanz, schlechte Beleuchtung und rote/orange Sticker können zu Fehlklassifikationen führen. Fotos werden nur im Browser verarbeitet, nicht gespeichert oder übertragen. Mit Farbpalette und 90°-Rotation jedes Feld korrigieren. Immer Mitte, Orientierung und Farben mit dem echten Würfel vergleichen.

**Validierung:** neun Felder je Farbe, feste Mitten, einmalige zwölf Kanten und acht Ecken einschließlich ihrer geordneten Farbkombinationen, Kantendrehung modulo 2, Eckendrehung modulo 3 sowie übereinstimmende Permutationsparität. Ungültige Zustände werden vor der Berechnung gesperrt.

**Lösungsalgorithmus:** separater Browser-Worker berechnet für jeden der sieben aufeinander aufbauenden Zustände eine Lösung per Rückwärts-Breitensuche auf der jeweiligen Steinprojektion. Kein bloßer inverser Mischungsverlauf und kein Two-Phase-Solver im physischen Modus. Die vollständigen Projektionsräume haben 190080, 136080, 26880, 192, 24, 324 und 27 Zustände. Erlaubte Teilfolgen bewahren jeweils am Ende das vorherige Ziel; die letzten Schritte können vorübergehend gelöste Steine verschieben. Jeder Zug und jedes Phasenende werden mit derselben geometrischen Würfellogik überprüft. Die Anleitung zeigt Farbe, Drehrichtung, Zielsteine, Vorher-/Nachher-Netze und Erklärungen, animierte 3D-Drehung sowie den Fortschritt. Nicht die kürzeste Zugfolge; Teilfolgen können länger sein als bei Speedcubing. Ohne V11-Live-Kontrolle bestätigt der Spieler die Züge selbst; bei Abweichungen kann der echte Würfel erneut erfasst werden. Vor Zurückgehen den angegebenen Gegenzug am echten Würfel ausführen.

**objyDB:** neue Collection `physicalSessions`, ein Datensatz je Konto. Enthält den gültigen Anfangszustand, geprüfte Teilfolgen, Cursor, Revision, Action-ID und Zeitstempel. API: GET `/api/v1/physical`, POST `/api/v1/physical/start` (initial, phases, revision, actionId), POST `/api/v1/physical/step` (direction ±1, cursor, revision, actionId). Authentifizierung, CAS, serverseitige vollständige Lösungsvalidierung und Schutz gegen doppelte Schritte; keine Lern-XP oder Wettbewerbspunkte für bestätigte physische Drehungen. Ein neu berechneter Plan ersetzt den zuletzt gespeicherten Plan desselben Kontos. Gastmodus speichert nur den letzten Plan und Erfassungsentwurf in localStorage.

Upgrade V9 auf V10: Datenbank und .env sichern, neues Paket entpacken, bestehende .env übernehmen, `npm ci --omit=dev` und mit bisherigen Bootstrap-Admin-Zugangsdaten `npm run db:init` ausführen. Dadurch wird ausschließlich die neue Collection ergänzt; danach Bootstrap-Zugangsdaten entfernen und Node/Nginx wie bisher neu starten. Kamera über HTTPS bereitstellen (localhost ist für lokale Tests erlaubt). Browser- oder eingebettete Preview-Berechtigungen können Kamera verhindern; Foto, Beispielwürfel und manuelle Eingabe bleiben nutzbar.

Geprüft: synthetische Farbpatches, unmögliche Zustände, Vergleich der Orientierungs- und Permutationsdaten mit cubejs, vollständige Projektionsräume, hunderte zufällige Mischungen, API-Persistenz und CAS gegen HTTP-Nachbildung. Reale Kameraoptik und eine produktive objyDB-Instanz müssen im Zielbetrieb geprüft werden.

## V9 – persönlicher Lerncoach

Im Menü **Lerncoach** zeigt das Dashboard einen individuellen Lernpfad mit konkreten Trainings, Lernziel des Tages, Fehleranalyse, Kompetenzen und fünf neuen Abzeichen. Der regelbasierte Coach (kein externes KI-Modell) priorisiert tatsächlich falsch beantwortete Verständnisfragen, fällige Wiederholungen, angeforderte Hilfen und noch nicht nachgewiesene Techniken. Er startet direkt die passende 3D-Lektion oder den Verständnis-/Übungsmodus. Eine offene Wissenslücke erfordert eine richtige Antwort zu demselben Konzept in einer anderen Würfelvariante; Überspringen wird getrennt erfasst. Eine kurzfristig verschlechterte Würfelposition wird nicht als Fehler gewertet. Hinweise und Rücknahmen bleiben neutrale Lernsignale.

Tagesziel: eine richtig beantwortete Verständnisfrage und ein manuell erreichtes Würfel-Lernziel (Hinweise erlaubt, keine Automatik). Ein Tagesziel zählt einmal pro UTC-Kalendertag. Abzeichen: Aus Fehlern gelernt, Ich kann das selbst, Wissen bleibt, Lernroutine, Selbstständiger Würfellöser. Letzteres setzt alle acht evidenzbasierten Kompetenzen und die bestandene Abschlussprüfung voraus. Bestehende XP und Abzeichen bleiben unverändert; die neuen Abzeichen bringen keine farmbaren XP.

Datenhaltung: `playerProgress.profile.coach` (Schema version 1) enthält Konzeptstatistik, offene/überwundene Wissenslücken, Hilfe- und Wiederholungsnachweise sowie bis zu 366 Tagesdatensätze und den kumulierten Ziel-Tagezähler. Der Server leitet Daten aus validierten Spielaktionen ab; CAS, Revision und Action-ID der vorhandenen `GameService`-Transaktion verhindern doppelte Wertung. Es gibt keinen separaten Schreibendpunkt für Analysewerte oder Abzeichen. Altprofile werden beim Lesen ergänzt; alte aggregierte Quizfehler werden nicht nachträglich einzelnen Konzepten zugeschrieben. Im Gastmodus nutzt derselbe Reducer localStorage, ohne Konten- oder Gerätesynchronisierung.

Upgrade V8 auf V9: Datenbank und .env sichern, neues Paket entpacken, bestehende .env übernehmen, `npm ci --omit=dev` ausführen und Node-Prozess neu starten. Keine neuen Collections, keine Schemaänderung und keine neue Infrastruktur nötig. V8-Wettbewerbe bleiben erhalten. Bei einem Upgrade von älteren Versionen die jeweiligen Bootstrap-Schritte beachten.

Grenzen: Das Modell ist eine nachvollziehbare Lernempfehlung, keine psychologische Diagnose. Abzeichen belegen validierte Aufgaben und Antworten, aber verhindern nicht externe Hilfe oder Client-Automation. Die kuratierten Übungen ersetzen weiterhin keine universelle Anfängermethode für jeden beliebigen Würfelzustand. Die HTTP-Integration wird gegen die objyDB-Nachbildung geprüft; produktive objyDB-Verbindung bleibt vor dem Rollout zu testen.

## V8 – Wettkampf & Ligen

Im Menü **Wettkampf** stehen Ranglisten, Wochenligen (Bronze, Silber, Gold, Meister), eine tägliche Herausforderung, ein wöchentlicher Drei-Runden-Cup und persönliche Allzeit-Rekorde zur Verfügung. Die privaten Live-Duelle und der Lerncoach bleiben erhalten. Keine Wertung für private/abgesprochene Duelle; Lern-XP und Wettbewerbspunkte sind getrennt.

### Wettbewerbsregeln

- Jeden UTC-Tag eine identische serverseitig gemischte 5-Züge-Aufgabe, ein Wertungsversuch pro angemeldetem Spieler. Neue Aufgabe um 00:00 UTC. In der UI werden Zeiten in Europe/Berlin angezeigt.
- Wochen-Cup Montag 00:00 UTC bis zum nächsten Montag 00:00 UTC: drei identische Runden pro Spieler mit 5, 12 und 25 Mischzügen. Die Gesamtzeit aus tatsächlich vollständig gelösten Runden entscheidet. Runden können nacheinander separat gestartet werden; Pausen zählen nicht. Kein KO-Turnier und kein direktes Matchmaking, sondern ein asynchrones Zeitturnier.
- 3 Sekunden Countdown pro Runde, maximal 20 Minuten je Runde, begrenzt durch das Wettbewerbsende. Kein Undo, kein Neustart, keine Lösungshinweise. Die App akzeptiert nur legale Zugsequenzen und prüft den realen Zustand auf vollständige Lösung. Der Server misst, nicht der Client. Zeit beinhaltet Netzwerk- und Bedienlatenz. Externe Solver/Automation und Mehrfachkonten sind nicht vollständig verhinderbar.
- Ranking über Zeit, dann Zugzahl; identische Werte teilen den Rang. 100 LP pro Tagesabschluss, 300 LP pro vollständigem Cup; Platz 1/2/3 erhält zusätzlich 50/30/10 LP (Cup dreifach). Ligapunkte werden aus den kanonischen Ergebnissen abgeleitet und können sich bis zum Ende ändern. Liga-Rang basiert auf Punkten, Zahl der abgeschlossenen Cups, dann summierter Zeit. Bronze ab 0, Silber ab 200, Gold ab 400, Meister ab 700 Punkten; neue Liga-Wertung jeden Montag. Die vorherige Woche samt Cup ist einsehbar.
- Ranglisten und Liga-Filter zeigen bis zu 50 Plätze plus den eigenen Platz. Persönliche Rekorde: beste Zeit und geringste Zugzahl separat pro Wettbewerbstyp, über Wettbewerbswochen hinweg. Anzeige der Ergebnisse etwa alle 15 Sekunden; Bewertung nach jedem servergeprüften Zug. Kein Backend im statischen Vorschaumodus: drei ausdrücklich fiktive Vergleichszeiten, kürzere Demo-Mischungen (3 bzw. 3/4/5), eigener lokaler Spielstand, Reset nur für Demo. Echte Nutzer erscheinen ausschließlich nach Anmeldung am selbst gehosteten Node-Server.
- Die Events sind auf 200 Teilnehmende je Veranstaltung begrenzt. Die CAS-Objekte speichern aktuelle Rundenzustände; dieses MVP ist nicht als belastungsgetestete Großveranstaltungsplattform ausgelegt. Historische Veranstaltungen bleiben erhalten; für produktive Nutzung Aufbewahrung, Moderation der Anzeigenamen, Datenschutz und Lasttests ergänzen.

### Upgrade V7 auf V8

Datenbank und .env sichern, neues Paket entpacken, bestehende .env übernehmen, npm ci --omit=dev und mit den vorhandenen Bootstrap-Admin-Zugangsdaten npm run db:init ausführen. Die Collections **competitionEvents** und **competitionRecords** werden zusätzlich in der zentralen DB eingerichtet. Kein Tenant und kein Redis. Vorhandene Templates und Lernprofile bleiben unverändert. Bootstrap-Zugangsdaten anschließend wieder entfernen und Node/Nginx wie bisher starten.

competitionEvents hält einen CAS-gesicherten Datensatz je Kalendertag bzw. Cup, inklusive der zufälligen Anfangsfacelets, Teilnehmer, geprüften Rundenzustände und Ergebnisse. Die Ligawertung wird auf Anfrage aus den Events der Woche berechnet. competitionRecords hält pro Spieler die Allzeit-Bestwerte und offene Ergebnispointer. Ein Pointer wird **vor** der ersten Runde gespeichert; eine unterbrochene Rekordaktualisierung wird beim nächsten Abruf aus dem kanonischen Event repariert. Keine ungesicherte doppelte Punktbuchung über mehrere Collections. Alte Events werden über einen unveränderlichen Zeitraumschlüssel abgelegt. API-Zugriff erfordert Anmeldung; in Ranglisten wird nur der Anzeigename (kein E-Mail-/DB-Schlüssel) ausgegeben.

### API

- GET /api/v1/competition/overview?previous=1 (optional: Vorwoche)
- GET /api/v1/competition/event?kind=daily|tournament&eventId=...
- POST /api/v1/competition/start mit kind, eventId, round (nullbasierter Index)
- POST /api/v1/competition/turn mit kind, eventId, round, seq, move, actionId
- POST /api/v1/competition/leave mit kind und eventId

Serverzeiten, Punkte, Rang und Lösung sind nicht vom Client vorgebbar. Ein Schritt wird vom Server nur unter gültigem Rundenindex und Zugzähler angenommen; CAS verhindert verloren gegangene parallele Schritte. Die Tests verwenden die HTTP-Nachbildung des dokumentierten objyDB-Vertrags; eine produktive objyDB-Instanz ist nicht getestet.

## V7 – adaptives Lernen und Kompetenzprofil

- Das Kompetenzprofil speichert pro Technik fünf evidenzbasierte Stufen, Wissensziele, verschiedene selbstständig gelöste Varianten, Starts, Drehungen, Rückgängig, Hinweisaufrufe und richtige / falsche bzw. ausgelassene Quizantworten. Die ursprünglichen Level, XP, Freischaltungen und v6-Spielstände bleiben kompatibel.
- „Beherrschen“ im neuen Profil setzt alle drei Wissensziele und mindestens zwei verschiedene ohne Hilfe gelöste Startzustände voraus. Einmalig weitere 50 XP je Technik, bis zu 400 XP. Die alten 70 XP für erstmals selbstständiges Lösen bleiben erhalten. Die ursprüngliche Abschlussprüfung bleibt zur Wahrung alter Freischaltungen zugänglich, der adaptive Pfad empfiehlt sie erst nach Kompetenznachweis aller acht Techniken.
- Adaptive Empfehlungen priorisieren fällige Wiederholungen, fehlende Wissensziele und bisher nicht selbstständig gelöste Varianten. Die Wiederholungsintervalle nach unabhängigen Erfolgen sind 1, 3, 7, 14 und 30 Tage. Der Algorithmus-Trainer lässt die Folge ausblenden und üben; kein Kompetenznachweis durch geführtes Auswendiglernen.
- Zustandsdiagnose erkennt erreichte und vorübergehend verlorene Teilziele anhand physischer Kanten und Ecken. Eine Verschlechterung ist nicht automatisch ein Fehler. Alternative korrekt erreichte Lernziele werden akzeptiert. In der Abschlussprüfung erscheinen keine Zugdiagnosen. Im unabhängigen Modus gibt es nur Teilziel-Rückmeldung, keinen vorgeschlagenen Zug.
- Gezielte Lern-Duelle für sieben Techniken (weißes Kreuz bis letzte Ecken) sind als reale private 1:1-Runden bzw. lokale Bot-Demo verfügbar. Zielprüfung und Siegerehrung nutzen das gewählte Teilziel. Die gemeinsame Lernmischung wird im Duell nicht als rückwärts lösbare Zugfolge angezeigt. Keine Kompetenz-XP aus Duellen.
- V7 speichert Kompetenzdaten im bestehenden `playerProgress.profile`-JSON und Lern-Duellmetadaten im bestehenden `duels.scramble`-JSON. Es sind keine neuen Collections und keine Template-Migration von v6 nötig. Ältere v3–v5-Versionen müssen weiterhin die v6-Duell-Collection per `npm run db:init` einrichten. Datenbank und .env vor dem Update sichern; Node-Prozess neu starten. Alle Profiloperationen bleiben CAS-gesichert. Die Testdatenbank ist eine HTTP-Nachbildung, kein produktiver objyDB-Cluster.
- Die Übungen sind didaktisch konstruierte Zustände, keine umfassende Schicht-für-Schicht-Lösung für jeden beliebigen Würfel; der allgemeine Solver bleibt im freien Spiel verfügbar.

## Verständnismodus

In jeder der acht Lektionen steht neben Lernen und Selbst üben der Modus Verstehen bereit. Eine Rotationsvariante stellt drei Fragen vor dem geführten Anwenden: Position erkennen, Zielplatz bestimmen, Drehung vorhersagen. Eine falsche Antwort oder Überspringen zeigt die Erklärung; in einer späteren Runde kann das Wissensziel erneut versucht werden. Je Wissensziel gibt es einmalig 10 XP, insgesamt bis zu 240 zusätzliche XP. Das Quiz zählt nicht als selbstständiges Lösen. Gastprofile und bestehende Onlineprofile werden ohne Datenbankmigration ergänzt (JSON-Felder profile und run). Die API prüft Fragen, Antwort und XP serverseitig, auch bei konkurrierenden Zugriffen. In der ChatGPT-Webvorschau wird nur der Gastmodus angeboten.

## Multiplayer – Cube Arena

Zwei angemeldete Spieler können ein privates Duell über einen achtstelligen Einladungscode starten. Beide erhalten serverseitig dieselbe Mischung (5, 12 oder 25 Züge) und dieselbe Startzeit mit fünf Sekunden Countdown. Die Gegneransicht zeigt die tatsächlichen sechs Seiten, korrekte physische Steine (0–20), Züge, Zeit und Sieger live über Server-Sent Events (SSE, serverseitig Abfrage alle 700 ms). Die Zeitmessung und Prüfung jedes Zugs geschehen auf dem Server. Der erste vom Server erfolgreich per CAS gespeicherte gelöste Zustand gewinnt. Der andere Spieler kann noch fertig lösen. Es gibt keine Hinweise oder Rückgängig im Duell. Externe Solver oder jede Form von Client-Automation lassen sich technisch nicht vollständig ausschließen. Wettbewerbe vergeben zunächst keine Lern-XP.

**Upgrade von v3–v5:** Sichere Datenbank und .env, entpacke v6, führe mit den Bootstrap-Zugangsdaten erneut `npm run db:init` aus. Eine zusätzliche Collection `duels` wird in derselben zentralen Datenbank eingerichtet. Bestehende Benutzerdaten und Fortschritte bleiben erhalten; die bisherigen Templates bleiben unverändert. Entferne anschließend wie gehabt die globalen Bootstrap-Zugangsdaten. Übernimm die ergänzte Nginx-Location für SSE ohne Proxy-Buffering, prüfe nginx -t und starte den Node.js-Server neu.

- Lobby ist 15 Minuten gültig, Duell maximal 30 Minuten ab Start. Die Codes sind zufällig generiert, Zugriff setzt Anmeldung und Mitgliedschaft voraus.
- Nach Verbindungsabbruch kann ein Spieler per Code wieder beitreten; der Spielstand bleibt in objyDB. Die aktuelle Runde läuft zeitlich weiter. Der Browser speichert den letzten Code in sessionStorage.
- Alle Änderungen an einem Duell-Objekt sind CAS-geschützt, auch bei mehreren App-Instanzen. Der individuelle Zugzähler verhindert Doppelverarbeitung und überholte Züge. SSE synchronisiert snapshots mit der zentralen DB, ohne Redis/WebSocket-Server.
- Die Vorschau im ChatGPT-Hosting und der lokale Gastmodus erlauben ein transparent als Demo gekennzeichnetes Duell gegen einen Trainingsbot; dies ist keine echte Mehrspieler-Verbindung. Für ein reales Netzwerk-Duell ist der Node.js-Server mit objyDB, SMTP und zwei angemeldeten Spielern erforderlich.
- Beim Schließen der Seite bleibt das Duell gültig; eine explizite Aufgabe beendet es. Alte Duell-Datensätze benötigen für den öffentlichen Betrieb eine Aufbewahrungs-/Bereinigungsregelung. Live-Tests wurden gegen die dokumentierte HTTP-Nachbildung durchgeführt; ein Lasttest und Test gegen die produktive objyDB stehen aus.

## 1. Lokal sofort spielen – ohne Datenbank

ZIP entpacken, in den Ordner Cube-Academy-Node wechseln, Node.js 22.12+
oder 24 installieren und `npm start` ausführen. Öffne
http://127.0.0.1:3000. Der fertige Frontend-Build liegt in dist.
Ohne objyDB-Konfiguration läuft die Anwendung weiterhin als Gast im Browser
mit lokalem Lernfortschritt; keine Installation von Paketen nötig.

## 2. Konten und zentrale objyDB aktivieren

Voraussetzung ist eine erreichbare objyDB-Instanz mit HTTP-API und CAS
(`cluster.writeMode: "primary"` auf allen Knoten, gemäß objyDB-Handbuch).
Für produktive Nutzung HTTPS für Anwendung und Datenbankverbindung bzw.
einen geschützten internen Netzpfad zur Datenbank vorsehen.

Linux:
```bash
npm ci --omit=dev
cp .env.example .env
chmod 600 .env
# .env lokal im Editor befüllen
npm run db:init
npm run smtp:check
# Bootstrap-Zugangsdaten aus .env entfernen
npm start
```

Windows PowerShell:
```powershell
npm ci --omit=dev
Copy-Item .env.example .env
notepad .env
npm run db:init
npm run smtp:check
# Bootstrap-Zugangsdaten aus .env entfernen
npm start
```

Die Werte in .env niemals veröffentlichen oder im Browser ablegen:

| Einstellung | Bedeutung |
|---|---|
| OBJYDB_URL | objyDB-Basis-URL ohne /api, z.B. https://db.example.org |
| OBJYDB_DATABASE | Standard: cubeacademy |
| OBJYDB_SERVICE_USER / PASSWORD | Gewählter oder bereits eingerichteter dedizierter DB-Admin der Academy-Datenbank |
| OBJYDB_BOOTSTRAP_USER / PASSWORD | Globaler objyDB-Admin ausschließlich zur einmaligen Einrichtung |
| APP_PUBLIC_URL | Exakte öffentliche Origin ohne Slash, z.B. https://cube.example.org (HTTP nur localhost) |
| SMTP_HOST / PORT / SECURE | SMTP-Server, Port 587/465; false = STARTTLS verpflichtend, true = TLS |
| SMTP_USER / SMTP_PASS / EMAIL_FROM | Versandkonto und freigeschaltete Absenderadresse |
| HOST / PORT | Standard 127.0.0.1:3000 |
| TRUST_LOCAL_PROXY | Nur beim lokalen Nginx mit überschriebenem X-Real-IP auf true |

DB-Init authentifiziert den Bootstrap-Admin, legt genau eine zentrale
Anwendungsdatenbank samt erstem Service-Admin an (wenn noch nicht vorhanden),
richtet vier fachliche Collections mit nativen Meta-Templates ein und testet
Service-Login, CAS sowie Ablehnung einer doppelten ID. Bestehende Daten bleiben
erhalten; bei abweichenden Templates wird abgebrochen, nicht überschrieben.
Bei einer bereits vorhandenen DB muss das Servicekonto schon existieren.
Anschließend benötigt der Server keinen globalen Admin mehr. Konten der
Spieler werden nicht als objyDB-Datenbanknutzer angelegt.

SMTP-Check prüft Verbindung und Authentifizierung, nicht die tatsächliche
Zustellung. Registrierung versendet einen Bestätigungslink (24 Stunden).
Passwort-Reset links verfallen nach 30 Minuten. Bei fehlgeschlagenem Versand
kann ein neuer Link angefordert werden. Es gibt noch keine persistente
Mail-Outbox.

## 3. Daten und Verhalten

| Collection | Inhalt |
|---|---|
| users | objyDB-internes Servicekonto |
| academyConfig | Schema-Version |
| players | Anzeige-Name, normalisierte E-Mail, Passwort-Hash, Bestätigungs-/Reset-Hash, state, authVersion |
| sessions | Gehashte Sitzungstoken, Spielerreferenz, Ablauf, state |
| playerProgress | Ein Objekt pro Spieler: Lernprofil, aktuell aktive/letzte Runde, Revision |

Der angemeldete Spieler kann auf einem weiteren Gerät dieselbe Runde
fortsetzen. Gäste behalten lokal getrennte Profile; keine automatische
Übernahme von Gast-XP. Der Server erzeugt Online-Übungen, prüft alle
Würfelzüge, Lernziele, Freischaltungen, XP und Abzeichen. Er verwendet
objyDB CAS für atomare Änderungen und Revisionen zur Erkennung von
konkurrierenden Änderungen; Konflikte laden den aktuellen Serverzustand
nach. Browser-Requests können keine fremden Spieler-IDs zur Auswahl
des Profils verwenden. Es gibt noch keine öffentliche Rangliste. Das neue Live-Duell ist separat vom Lernprofil. Es ist möglich, externe Solver zu nutzen;
die Logik stellt keinen vollständigen Wettbewerbsschutz dar.

Authentifizierung folgt den relevanten Foundation-Konzepten: native
scrypt-Hashes, zufällige gehashte Tokens, E-Mail-Bestätigung,
Passwort-Reset, serverseitig widerrufbare 7-Tage-Sessions,
HttpOnly/SameSite=Strict-Cookie (Secure bei HTTPS), Origin-Kontrolle,
begrenzte Requests. Kein Tenant und kein Redis. Ratenbegrenzung derzeit
pro Node-Prozess. Ablaufdaten werden geprüft; ein regelmäßiger
Bereinigungsjob für alte Sessions ist noch nicht enthalten.
Detaillierte Dokumentation: FOUNDATION-INTEGRATION.md.

## 4. Linux / Hetzner mit Nginx

Dateien nach /opt/cube-academy kopieren, dediziertes nichtprivilegiertes
Systemkonto cubeacademy einrichten, Node-Pfad in
deploy/cube-academy.service anpassen und .env für das Konto lesbar machen.
Systemd-Datei nach /etc/systemd/system/cube-academy.service kopieren.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cube-academy
curl http://127.0.0.1:3000/healthz
```

deploy/nginx.conf.example enthält die Proxy-Einstellungen. DNS, Domain
und HTTPS-Zertifikat lokal konfigurieren. APP_PUBLIC_URL muss der
HTTPS-Origin entsprechen. Nginx muss X-Real-IP selbst setzen; wenn
TRUST_LOCAL_PROXY=true, muss der Node-Port ausschließlich lokal erreichbar
sein. Mit nginx -t prüfen, dann neu laden. Die App ist für den Domain-Root
konzipiert. /healthz prüft die HTTP-Lauffähigkeit; beim Start wird zusätzlich
objyDB geprüft.

## 5. Entwicklung und Prüfung

```bash
npm ci
npm test
npm run build
npm start
```

Der direkte Vite-Devserver dient der lokalen Frontend-Entwicklung;
für volle API-Funktion den Build mit dem Node-Server nutzen.
Die Tests prüfen den Würfel, alle Lernvarianten, Fortschrittsregeln,
den Zwei-Phasen-Solver, den produktiven HTTP-Server sowie Bootstrap,
Authentifizierung, Spielstand, CAS-Konflikte und Session-Persistenz
gegen einen isolierten HTTP-Testserver, der die dokumentierte objyDB-API
nachbildet. Testmail wird abgefangen. Ein tatsächlicher Live-Test
deiner objyDB- und SMTP-Instanzen wurde nicht durchgeführt.
Keine Kundendaten, Zugangsdaten oder node_modules sind im ZIP enthalten.

## V19 – Persönliche Lernreise

Beim Start erscheint die Lernreise. Die Academy und das freie Spiel bleiben direkt erreichbar, zusätzliche Modi sind unter „Weitere Modi“ verfügbar. Der Einstiegstest besteht aus sechs Aufgaben: vier Verständnisfragen und zwei echte Einzelzug-Aufgaben am interaktiven Würfel. Das Ergebnis wird aus den gespeicherten Antworten berechnet; es schaltet keine Lektionen frei und erzeugt keine XP. Wiederholung des Checks lässt den letzten vollständigen Check bestehen, bis ein neuer abgeschlossen ist.

Die Lernlandkarte verbindet die acht vorhandenen Academy-Lektionen, die evidenzbasierten Kompetenzstufen, die strategischen nächsten Schritte und den bestehenden Abschlussprüfungs-Gate. Ein schwacher Grundlagencheck empfiehlt zunächst Grundlagenlernen, dann Verständnis und freie Übung; ein schwacher Lösungslogik-Check empfiehlt das freigeschaltete Kreuz; bestehende Kompetenznachweise werden nicht überschrieben. Das Tagesziel ist zwischen einer und drei Aktivitäten einstellbar. Pro UTC-Tag zählen je Lektion ein Verständnis-Erfolg, ein abgeschlossenes Lernziel und ein beendeter Einstiegstest (jeweils einmal). Keine XP für Testwiederholungen, keine künstliche Freischaltung.

### Persistenz und Schnittstelle

`playerProgress.profile.journey` (JSON, Version 1) enthält `dailyTarget`, `active` (runId als `id`, startedAt, index, answers) und `latest` (letzter kompletter Check inklusive finishedAt). Keine neue Collection, kein Tenant, kein Schemawechsel. Vorhandene V2-Profile werden beim Lesen um sichere Standardwerte ergänzt. Gäste bleiben lokal; Konten speichern dieselben Aktionen serverseitig in der zentralen objyDB über die vorhandene CAS- und Revision-Logik. POST `/api/v1/game/journey` nimmt `kind: start|answer|next|target`, bei Antwort/Fortschritt `runId,index`, bei Antwort `answer`, bei Ziel `target` sowie `revision,actionId` an. Kein clientseitiger Score oder XP wird übernommen. Falsche, doppelte oder veraltete Antworten werden abgewiesen. Bestehende Academy-Runden bleiben durch Check-Aktionen unverändert.

Der Check ist eine kurze Orientierung, kein validierter psychometrischer Test. Die Tagesmission zählt eindeutige Lernaktivitäten, keine gemessenen Trainingsminuten. Browser-Demo: lokal; produktiver Self-Host: objyDB über die bestehende Konfiguration. Automatisierte Tests verwenden den vorhandenen objyDB-Protokoll-Mock.

## V21 – Anfänger-Praxistest und Lernstatistik

Die Lernreise enthält den neuen Praxistest. Selbstauskunft (noch nie ohne Hilfe gelöst), sechs Vorwissensaufgaben ohne unmittelbare Wertungsrückmeldung, sechs gezielte Wiederholungsvarianten (nur bei falscher Vorantwort), frei lange Academy-Übungsphase, sechs anders formulierte Nachtest-Aufgaben zu denselben Konzepten, ein eigener gemischter 3×3-Würfel ohne Hinweise/Automatik/Rückgängig. Drehfehler werden nach Ebene, Winkel und Richtung unterschieden; Vorher-/Nachher-Würfelnetze zeigen reale Stickerzustände. Beim Nachtest und Löseversuch werden keine XP vergeben. Das Profil vergleicht tatsächliche Antworten und die regulären selbstständigen Academy-Techniken vor und nach dem Test. Kein wissenschaftlich validierter Test, keine Aussage über kausale Lernwirksamkeit oder Ausschluss externer Hilfsmittel. Der Vortest verwendet die vorhandenen sechs Einstiegstest-Konzepte und Aufgaben; diese können vorher bekannt sein.

**Persistenz:** Additiver versionierter JSON-Bereich `playerProgress.profile.pilot` (version 1, share, run); serverseitig kontrollierte Reihenfolge und Auswertung, Revision/Action-ID/CAS. `POST /api/v1/game/pilot` mit kind start, answer (phase, index, ggf. attempt, answer), postStart, challenge, turn (index, move), stop (index), share (enabled), reset; runId bei laufenden Aktionen. Der Server erzeugt die 20 legalen Mischzüge und validiert jede Drehung, der erste gelöste Zustand zählt; nach 2.000 Zügen endet der Versuch. Kein neuer Tenant, keine neue Collection/Migration. Pro Profil ein Versuch, bis der Spieler ihn ausdrücklich zurücksetzt. Der Gastmodus speichert lokal; keine Übertragung ins Konto. Kein verdecktes Tracking, keine neuen Laufzeitbibliotheken.

**Administration:** siehe [PILOT.md](PILOT.md). Optionaler feste E-Mail-Allowlist-Administrator und festgelegte Gruppe (max. 100), getrennte freiwillige Freigabe und Widerruf, aggregierte Statistik ohne einzelne Datensätze. Echte Teilnehmende müssen noch eingeladen und getestet werden.

## V22 – Interaktives Techniklabor
Öffne in der Lernreise „Techniklabor öffnen“. Wähle eine der acht Techniken und eine Übungsvariante. Tippe auf einen Würfelstein, ein Feld im Netz oder wähle den Stein über seine Farben. Einzelschritt, Animation und Zeitleiste zeigen Position und Orientierung nach jedem Zug. Experimentiere ab einem Zwischenzustand mit eigenen Drehungen und vergleiche Zielerfüllung und exakte Endzustände. Die laufende Academy-Übung wird nicht verändert.
Im Modus Vorhersage gibt es 24 Aufgaben zu Position, Sticker-Ausrichtung und Endzustand. Die Animation bleibt bis zur Antwort gesperrt. Die erste richtige Antwort je Aufgabe bringt 10 XP, maximal 240 XP; drei Abzeichen. Fehler werden gezählt. Im Account-Modus werden Aufgaben und Antworten über `POST /api/v1/game/technique` mit aktiver Run-ID, Revision und Action-ID gespeichert. Das bestehende zentrale Profil erhält additiv `technique` (Version 1); Gäste bleiben im lokalen Browser. Experimente selbst sind nicht persistent; Vorhersagen sind kein Ersatz für die unabhängige Abschlussprüfung.

## V23 – Adaptiver Fehlertrainer
In der Lernreise „Fehlertrainer öffnen“. Aus Academy-Quizfehlern, Techniklabor-Fehlantworten und neu beobachteten Gegenrichtungen zur originalen geführten Zugfolge werden 48 Übungsbereiche (8 Techniken × 6 Konzepte) abgeleitet. Die Regeln sind nachvollziehbar und benötigen keinen KI-Dienst. 480 geometrisch generierte Aufgabenvarianten stehen zur Verfügung. Freie alternative Lösungswege, Prüfungen, Demos und selbstständiges Üben werden nicht als objektiv falsche Drehungen gewertet.
Die Empfehlung priorisiert offene, wiederholte Fehler. Der Variantenwechsel rotiert durch unterschiedliche gültige Ausgangszustände. Die Lösung wird nach der Antwort erläutert, die richtige Zugfolge kann animiert werden; bei Drehrichtungsaufgaben ist auch die gewählte falsche Drehung abspielbar. Ein Bereich ist nach zwei unterschiedlichen richtigen Varianten ohne Hinweis gefestigt. Weitere Fehler, Hinweise bei beantworteten Aufgaben oder neue Fehlerevidenz setzen den aktuellen Nachweis zurück. Einmalig 10 XP je erstmals gefestigtem Bereich (maximal 480); bereits verdiente XP und historische Abzeichen bleiben erhalten. Dies ist ein Trainingsnachweis, keine unabhängige Abschlussprüfung.
Konto: `POST /api/v1/game/error-trainer` speichert nur validierte Aktionen mit Revision und Action-ID im vorhandenen objektbasierten Profil in der zentralen objyDB. Keine neue Collection, keine Tenants, kein neuer Dienst. Gastmodus: lokaler Browser-Speicher, keine Übertragung von Gast-XP ins Konto. Siehe SECURITY-REVIEW-V23.md.

## V24 – Technische Konsolidierung
Alle V23-Spiel- und Lernfunktionen bleiben unverändert. Strenge CSP, vorcompilierte Vue-Templates, gemeinsame Würfelfactory, bedarfsgesteuerter Renderer/Solver, gehärtete objyDB-Integration und vollständige Produktions-Buildprüfung. Keine DB-Migration. Siehe SECURITY-REVIEW-V24.md.

## V25 – Methoden-Academy
In Lernreise → Lernmethoden öffnen. Zehn Lektionen (40 rotierte Fallvarianten), Layer by Layer, F2L, OLL, PLL, echte simulierte Zugwirkung, geprüfte Vergleichswege, eigenständige Übungen mit Kompetenz-XP und persönlichen Empfehlungen. Feste Orientierung Weiß oben / Gelb unten. Vollständige Anfängermethode weiterhin in der Academy. V25 ist ein Falltrainer, keine vollständige CFOP-Algorithmensammlung und kein allgemeiner CFOP-Solver. Siehe RELEASE-NOTES.md und SECURITY-REVIEW-V25.md.

## V26 – Zustandsbasierte F2L-Engine

Lernreise → F2L-Coach starten. Die Engine erkennt vier Zielpaare auf jedem physisch gültigen 3×3-Zustand (Weiß U, Gelb D). Bei fehlendem weißen Kreuz berechnet ein Web Worker zunächst einen verifizierten Kreuzweg. Danach sucht die Engine für jedes offene Paar unabhängig einen gewichteten Weg über D-Drehungen und Öffnen–Drehen–Schließen-Teilblöcke. Fertige Paare und Kreuz sind an jedem Blockende geschützt; einzelne Zwischenzüge dürfen sie kurz öffnen. Alternative Zielpaare werden nach Zugzahl (HTM) und zusätzlich fertigen Paaren sortiert. Der Vergleich ist keine globale Zugoptimalität oder vollständige CFOP-Fallbibliothek.

Start per Beispiel, Mischung, eigenem Academy-Würfel oder 54-Sticker-Eingabe. Importierte und geführte Versuche werden gespeichert, sind aber nicht für Kompetenz-XP berechtigt. Zwei unterschiedliche serverseitig gemischte Zustände ohne Coach ergeben einmalig 30 XP und das Abzeichen F2L-Navigator. Das Backend bewertet reale Würfelzustände, nicht behauptete Punkte. Externe Hilfe kann nicht ausgeschlossen werden. Keine zusätzliche Infrastruktur.

## V29 – Selbstständiges Lösen

In der Lernreise „Selbstständigkeit trainieren“ öffnen. Ein zusammenhängender neuer Würfel (20 Mischzüge) oder eine gezielte Etappe: Kreuz, F2L, OLL, PLL. Der adaptive Modus bietet vier Hilfestufen (keine, Ziel, Muster, konkreter animierter Zug). Einstieg basiert auf den letzten beobachteten Versuchen je Etappe: nach wiederholten selbstständigen Etappenerfolgen sinkt die Anfangshilfe bis auf null; bei Schwierigkeiten wird sie stärker. Die Spieler entscheiden, ob sie mehr Hilfe anfordern. Simuliere bis zu vier selbst geplante Züge und sage die exakte Zielerreichung voraus. Vorher-/Nachher-Farben beruhen auf dem realen Würfelzustand, die Simulation verändert ihn nicht.

Im unabhängigen Modus sind Hinweise, Vorschauen, Zwischenanalyse und Undo gesperrt. Nach Abschluss, Zuglimit oder Abbruch zeigt die Auswertung erstmalig erreichte kumulative Ziele, Zugaktionen, Rückkehr in bekannte Zustände, Undo, Hilfestufe und Vorhersageergebnisse. Eine kurzzeitig geöffnete Schicht wird nicht als Fehler gewertet. Empfehlungen und Wiederholungen nach 1/3/7 Tagen beruhen auf den letzten bis zu 13 beendeten Versuchen. Zwei unterschiedliche vollständig gelöste Würfel im unabhängigen Modus bringen je 100 XP und zwei Abzeichen; die nachgespielten Nachweise bleiben unabhängig vom rollierenden Verlauf gespeichert. Gezielte Etappen und geführte Komplettlösungen ergeben keine zusätzlichen Kompetenz-XP.

Additives `playerProgress.profile.independence` (version 1, active, records, proofs) in der zentralen DB. API POST /api/v1/game/independence, Session, CAS, Revision, Action-ID, Run-ID, strikte Aktionen. Kein Tenant und keine neue Collection oder Runtime-Abhängigkeit. Die Gastvorschau speichert lokal; die Online-API wurde gegen einen objyDB-HTTP/CAS-Testadapter geprüft. Externe Hilfsmittel können bei einem unbeaufsichtigten digitalen Lernnachweis nicht ausgeschlossen werden. Keine offizielle Wettkampf-Mischung oder psychologische Diagnose.

## V28 – Intelligenter PLL-Coach und durchgängiger CFOP-Lernpfad

PLL erfasst alle 288 legalen Permutationen der orientierten letzten Ebene (21 ungelöste Musterklassen plus reine Ebenenausrichtung). 84 Übungsvarianten, zwei verifizierte Lösungswege, animierte Steinbewegungen und Vorher-/Nachher-Seitenreihen, interaktive Musterfragen, Wiederholungen und 315 mögliche Kompetenz-XP. Die Nummerierung entspricht dem Academy-Katalog, nicht klassischen PLL-Namen.

Über die Lernreise startet der CFOP-Gesamtpfad mit dem F2L-Coach (inklusive Kreuz); abgeschlossene Zustände werden exakt an OLL und PLL weitergegeben, bereits erfüllte Schritte übersprungen. Laufende Übungen werden nicht überschrieben; gespeicherte Ergebnisse können manuell übernommen werden. Es sind separate Phasenversuche, kein gemeinsamer gewerteter Wettkampflauf.

Additives Profil `playerProgress.profile.pll`, POST /api/v1/game/pll mit Session, Revision, Action-ID, Run-ID, strikter serverseitiger Zustandsprüfung. Vorhandene Profile bleiben erhalten; keine neue Collection, kein Tenant, keine neue Runtime-Abhängigkeit. Details: RELEASE-NOTES.md und SECURITY-REVIEW-V28.md.

## V27 – Intelligenter OLL-Coach

Lernreise → OLL-Coach starten. Voraussetzung: Weißes Kreuz und alle vier F2L-Paare sind vollständig korrekt. Weiß bleibt oben, Gelb unten, wie in den anderen Academy-Modi. Der OLL-Coach löst nur die **Orientierung** der letzten Ebene; die unterschiedlichen seitlichen Farben sind Teil der anschließenden PLL-Aufgabe.

### Vollständiger Orientierungsraum
Die Suchlogik erzeugt 216 legal erreichbare Orientierungen anhand der 21 Stickerpositionen der letzten Schicht (Gelbfläche und vier Seitenstreifen). Durch D-Rotation äquivalente Muster erhalten dieselbe kanonische Kennung, insgesamt 57 nicht orientierte Klassen und der orientierte Zustand. 57 Klassen × 4 Startvarianten, auch bei symmetrischen Mustern mit unterschiedlichen Steinpositionen. Die Fälle sind Academy-eigen sortiert, die Nummern sind keine offizielle OLL-Notation.

Zwei verifizierte Pfade: Kanten zuerst, Ecken danach (Two-Look) und eine gewichtete Suche über alle unterstützten Teilfolgen (HTM: halbe Flächendrehung zählt als ein Zug). Rotationen, inverses Sune, Sune und die Kanten-Orientierungsfolge stellen F2L am Ende jedes Blocks wieder her. Der direkte Weg ist zugminimal innerhalb dieser eingeschränkten Teilblockmenge, keine Garantie für kürzeste Einzelzuglösung oder vollständige Sammlung der klassischen 57 einzelnen OLL-Algorithmen. Jede Folge wird auf dem tatsächlichen Würfelzustand geprüft.

### Lerntraining
Der Spieler erkennt die Kantenform (Punkt, Winkel, Linie, Kreuz), zählt die orientierten Ecken und ordnet das vollständige Muster inklusive der gelben Randsticker einem von vier Rotationsmustern zu. Nur korrekte Erkennung und selbstständige Orientierung zählen für zwei unterschiedliche Übungsvarianten je Muster. Je gefestigtem Fall einmalig 10 XP (max. 570), Abzeichen bei 7 bzw. 57 gefestigten Fällen. Geführte oder importierte Übungen bringen keine Kompetenz-XP. Erfolg ohne korrekte Erkennung zählt nur als selbstständige Lösung, nicht als Kompetenznachweis. Ausgewählte Fälle, Wiederholungen und persönliche Zugrekorde bleiben im Profil. Bei selbstständiger richtiger Lösung folgen Wiederholungen nach 1, 3, 7, 14 Tagen; adaptive Auswahl priorisiert fällige Fälle vor neuen Mustern. Keine Zertifizierung externer Hilfefreiheit.

Eigener F2L-Zustand, aktueller Academy-Würfel oder 54-Sticker-Eingabe können als geführte Übung übernommen werden. Bei einer Abweichung innerhalb einer noch geöffneten Teilfolge kann der Spieler per Rückgängig oder eigenen Zügen zunächst F2L wiederherstellen, dann berechnet der Coach neu. Keine Kameraübertragung der 57 Muster erforderlich. Die alte vollständige Academy-Lösung und alle V26-Spielmodi bleiben unverändert verfügbar.
