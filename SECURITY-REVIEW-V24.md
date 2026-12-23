# V24 – Security, Clean Code und Performance

## Geltungsbereich
Gezielte Härtung der V23-Codebasis, keine neue Spielfunktion. Kein unabhängiger Penetrationstest oder Sicherheitszertifikat.

| Bereich | Konkrete Änderung |
|---|---|
| CSP | Build-time-Compilation aller statischen Vue-Templates mit AST-Parsing statt Ausführung; dynamische Templates werden abgelehnt. Runtime-only Vue, kein unsafe-eval oder unsafe-inline. Gemeinsame Policy für HTTP und Meta im statischen Build; explizite Verbote für Script-/Style-Attribute. CSSOM-Style-Bindings bleiben nutzbar. |
| Browser | Kamera und Mikrofon bleiben auf den eigenen Origin beschränkt (HTTP-Header). Media/Worker-Blob-URLs bleiben für existierende Funktionen zulässig. frame-ancestors wird ausschließlich über den Node-HTTP-Header durchgesetzt. |
| Build | Exakte Dateiliste und SHA-256-/Längenprüfung, keine Symlinks im Build-Baum, Prüfung beim Produktionsstart. Kein signiertes Manifest: schützt gegen versehentliche Änderungen und nicht gegen einen Angreifer, der Build und Manifest gemeinsam ersetzen kann. Schreibrechte auf dist entsprechend beschränken. |
| objyDB | 8 MiB Maximalgröße für dekomprimierte JSON-Antworten, Abbruch beim Überschreiten, auch bei unbekannter Länge. Malformed JSON und expliziter Auth-Fehler separat behandelt. Token-Refresh bleibt single-flight, verspätete 401-Antworten können den bereits neuen Token nicht ungültig machen. |
| Limits | Limit-Schlüssel für Spiel-, Duell-, Wettbewerb- und physische Lese-/Schreibaktionen an Spieler statt an einzelne Session gekoppelt. Begrenzte Map, Bereinigung erst bei erreichter nächster Ablaufzeit, bei Kapazität erschöpft fail-closed. |
| Clean Code | Gemeinsame createScene-Funktion ersetzt zwölf identische Fallback-Pfade. Runtime-Policy und Build-Inventar jeweils zentral definiert. Keine neue Bibliothek oder Plattformkomponente. |

## Gemessene Größen
Gleiche installierte Node-/Vite-Version, Produktionsbuilds auf derselben Maschine. Bytes gemessen an den Entry-JavaScript-Dateien; gzip mit Node zlib, Stand 22.12.2026.

| Messwert | V23 | V24 | Veränderung |
|---|---:|---:|---:|
| Entry-JS, Bytes | 989892 | 879598 | -11.1 % |
| Entry-JS, gzip, Bytes | 283907 | 244165 | -14.0 % |
| Node-Gaststart bis erste lokale HTTP-HTML-Antwort, Median | 87.15 ms | 85.42 ms | -1.73 ms |

Startzeit: neun abwechselnd ausgeführte frische Node-Prozesse je Version, dynamischer Server-Import, Server-Listen und fetch der HTML-Seite. Bereich V23 77.69–137.14 ms, V24 74.52–151.86 ms. Kein belastbarer Geschwindigkeitseffekt auf die Serverstartzeit, keine Messung der tatsächlichen Browserladezeit. Der Renderer wird erst bei Bedarf erzeugt; der Solver-Worker ebenfalls. Das zentrale JS ist weiterhin größer als 500 kB (Three.js); weiteres Code-Splitting bleibt eine mögliche Optimierung.

## Verifikation
- 139 von 139 Node-Tests. Fünf neue Tests für Template-Compiler, strikte CSP/Bundle, vollständiges Manifest mit manipulierten und zusätzlichen Dateien sowie Symlinks, verspätete 401-Antwort und begrenzte objyDB-Antworten.
- 101 von 101 Tests in der statischen Vorschau.
- Browser unter CSP-Meta: bestehendes Profil geladen, Lernreise, Academy-Grundlagenlektion inklusive animierter Lösung (54/54), freies Spiel mit state-based Solver, animierter Zug, Undo und Fehlertrainer-Animation erfolgreich.
- Preflight im Gastbetrieb positiv. Node-Service, Konto-/CAS-/Wettbewerbs- und Mail-Integration mit objyDB-Protokoll-Testdoppel in den Regressionstests.
- npm audit --omit=dev --offline lieferte null Treffer, aber ohne aktuelle Advisory-Abfrage. Daraus kann kein aktueller CVE-freier Zustand abgeleitet werden.

## Vor Produktivfreigabe
Echte zentrale objyDB mit CAS und Zugang, SMTP, TLS/Nginx und Gerätezugriffe (Kamera/Mikrofon) auf Zielsystem prüfen. Die Online-Vorschau enthält keinen produktiven Account-/Multiplayer-Dienst. CSP in den Zielbrowsern prüfen, insbesondere die nicht in diesem Browserdurchlauf verwendeten Kamera-/AR-/Sprachfunktionen. Keine aktuelle Live-Advisory-Abfrage oder externe Penetrationsprüfung; aktuelle Advisories im Zielbetrieb prüfen. Rate-Limits bleiben pro Node-Prozess; V24 ist wie V23 für Einzelinstanzbetrieb vorgesehen.
