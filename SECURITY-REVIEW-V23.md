# V23 – Sicherheits- und Clean-Code-Prüfung

## Geltungsbereich
Gezielte Codeprüfung und automatisierte Regression der V23-Änderungen, keine unabhängige Penetrationsprüfung. Der neue Fehlertrainer bewertet Lernhandlungen, keine psychologischen Eigenschaften. Statistiken bleiben im eigenen Spielerprofil.

| Risiko | Schutz |
|---|---|
| Fremde Profile | Authentifizierte Session; playerProgress wird nach serverseitiger Spieler-ID gelesen und per Eigentümerprüfung geändert. Keine playerId im V23-Request. |
| CSRF | Vor POST exakter Origin-Abgleich mit APP_PUBLIC_URL, Session-Cookie nach bestehender Auth-Architektur. |
| Manipulierte Eingabe | Aktionsspezifische Feld-Allowlist; Aufgabengruppe und Entscheidungen nur aus den bekannten Optionen. Keine akzeptierten Client-Scores, XP, Würfelzustände oder fremden IDs. Aufgabenvariante und Antwortauswertung kommen aus der serverseitigen Geometrie. |
| Wiederholte oder parallele Anfragen | CAS über Profilrevision und Action-ID, Run-ID und genau eine Antwort pro Run. Der Server wertet nur die tatsächlich gespeicherte Aktion. XP werden aus einmalig verdienten Gruppen abgeleitet. |
| Speicher- oder Anfragelast | 16 KiB HTTP-JSON-Body-Limit, bestehende IP-/Session-Limiter sowie V23-Limit pro Spieler (120 Aktionen/Minute, in einem Prozess). Maximal 48 Gruppen, zwei Nachweisvarianten pro Gruppe, eine aktive Aufgabe; feste Katalogschlüssel, begrenzte Zähler. |
| Datenverlust/Migration | Additiv im bestehenden Profil JSON, Sanitizer erhält Altprofile und verwirft unbekannte Gruppen. Backup vor Upgrade. Downgrade kann neue Profilfelder verwerfen. |
| Informationsabfluss | Kein neuer Dienst, keine KI-API, keine Bilder oder sonstige Rohdaten für die Fehleranalyse, keine Secrets im Frontend. Keine neue öffentliche Statistik. |

Die Kernlogik ist gemeinsam für Browser und Backend nutzbar und frei von Datenbank-/DOM-Abhängigkeiten; UI, API und Persistenz getrennt. Bestehende Infrastruktur nutzt die zentrale objyDB und den vorhandenen CAS-Adapter. Tests vergleichen alle Aufgaben mit cubejs, prüfen Migration, ungültige Daten, eindeutige Optionen, XP, Hint-Reihenfolge, Rotation der Varianten und API-Integration mit objyDB-Protokoll-Testdoppel.

## Offene Sicherheits- und Betriebsgrenzen
- Die echte objyDB einschließlich CAS unter Last, die SMTP-Konfiguration, TLS-/Proxy-Konfiguration und Mehrinstanzbetrieb sind beim Self-Hosting zu prüfen. Das Protokoll-Testdoppel ersetzt diese Abnahme nicht.
- Die Vue-Laufzeit verwendet wie in V22 weiterhin `unsafe-eval` in CSP (Runtime-Template-Compiler) und Inline-Styles. Für eine strengere CSP ist ein geplanter Schritt: Templates vorcompilieren und Inline-Styles entfernen; keine Ausweitung der bestehenden CSP in V23.
- Aufgaben/Antwortlogik wird wegen Offline-Gastmodus auch an den Browser ausgeliefert. Deshalb sind Trainer-XP keine fälschungssichere Prüfung oder Wettbewerbswertung; serverseitige Zustandsprüfung verhindert einfache Client-Score-Manipulation, nicht das Nachschlagen der Antwort im Quellcode.
- Rate-Limits sind pro Node-Prozess. Keine zusätzliche Infrastruktur und keine globale verteilte Drosselung. Kein Live-Abgleich gegen eine Schwachstellendatenbank; vor Produktivbetrieb aktuelle Dependency-Advisories prüfen.
- Der Fehlertrainer beobachtet nur ausdrücklich modellierte Signale. Keine Aussage über alle möglichen Fehlhandlungen, keine Bewertung freier Alternativwege und keine empirische Wirksamkeitsstudie.
