#!/usr/bin/env bash
# Bringt den Server auf den Stand des Git-Branches: holen, bauen, pruefen, sichern, umschalten.
# Bis zum Umschalten laeuft die bisherige Version unveraendert weiter.
#   cube-update               aktualisieren
#   cube-update --nur-bauen   nur holen, bauen und pruefen, nichts umschalten
#   cube-update --status      laufenden Stand und Stand im Git anzeigen
set -euo pipefail

repo_url=${CUBE_REPO:-https://github.com/hboelling/cubeacademy.git}
branch=${CUBE_BRANCH:-main}
base=/opt/cube-academy
mirror=$base/repo.git
cache=/var/cache/private/cube-build
env_file=/etc/cube-academy/app.env
# Feste npm-Version mit Pruefsumme, geladen ueber das mit Node installierte corepack.
npm_spec=npm@10.9.4+sha512.3a7506f37e85c1ba1021baad79f0cd9724748131f321fc117c4dc3ba235ec01be7327584a41d15117c01945560aa9373220628fcc1e1dddd877a5fe9b336a900

say() { printf '%s\n' "$*"; }
stop() { printf 'ABBRUCH: %s\n' "$*" >&2; exit 1; }
revision_of() { cat "$1/REVISION" 2>/dev/null || echo unbekannt; }

# Holt Pakete und baut ohne Root-Rechte, ohne Zugriff auf Zugangsdaten und Sicherungen.
# Installationsskripte fremder Pakete werden nicht ausgefuehrt.
build() {
  rm -rf -- "$cache"
  git --git-dir="$mirror" archive "$1" | systemd-run --quiet --pipe --wait --collect \
    -p DynamicUser=yes -p CacheDirectory=cube-build -p CacheDirectoryMode=0700 \
    -p WorkingDirectory=/var/cache/cube-build -p ExecPaths=/var/cache/cube-build -p ProtectSystem=strict -p ProtectHome=yes \
    -p NoNewPrivileges=yes -p PrivateDevices=yes -p InaccessiblePaths=/etc/cube-academy \
    -p InaccessiblePaths=/var/backups -p MemoryMax=650M -p Nice=10 -p RuntimeMaxSec=900 \
    -E HOME=/var/cache/cube-build -E COREPACK_HOME=/var/cache/cube-build/corepack \
    -E COREPACK_ENABLE_DOWNLOAD_PROMPT=0 -E NPM_SPEC="$npm_spec" \
    /bin/bash -euo pipefail -c '
      mkdir src prod
      # GNU tar braucht openat2, das DynamicUser sperrt. Python kommt ohne aus.
      python3 -I -c "import sys,tarfile; tarfile.open(fileobj=sys.stdin.buffer,mode=\"r|\").extractall(\"src\",filter=\"data\")"
      cp src/package.json src/package-lock.json prod/
      run() { corepack "$NPM_SPEC" "$@"; }
      (cd src && run ci --ignore-scripts --no-audit --no-fund && run run build)
      (cd prod && run ci --omit=dev --ignore-scripts --no-audit --no-fund)'
}

# Prueft als Dienstkonto mit der echten Konfiguration: Build, Datenbank und Mailserver.
check() {
  local args=(--require-production)
  systemctl cat cube-academy.service | grep -q -- '--require-beta' && args+=(--require-beta)
  systemd-run --quiet --pipe --wait --collect -p User=cubeacademy -p Group=cubeacademy \
    -p WorkingDirectory="$1" -p EnvironmentFile="$env_file" -p ProtectSystem=strict -p ProtectHome=yes \
    -p NoNewPrivileges=yes -E APP_MODE=production -E HOST=127.0.0.1 -E PORT=3000 \
    /usr/bin/node scripts/preflight.mjs "${args[@]}"
}

smoke() {
  local origin args=(--require-account)
  origin=$(sed -n 's/^APP_PUBLIC_URL=//p' "$env_file" | tr -d "\"'" | tail -n 1)
  systemctl cat cube-academy.service | grep -q -- '--require-beta' && args+=(--require-beta)
  (cd "$base/current" && runuser -u cubeacademy -- /usr/bin/node scripts/smoke.mjs "$origin" "${args[@]}")
}

main() {
  [[ $EUID -eq 0 ]] || stop "Bitte als root ausfuehren"
  local mode=${1:-}
  [[ $# -le 1 && ( -z $mode || $mode == --nur-bauen || $mode == --status ) ]] || stop "Aufruf: cube-update [--nur-bauen|--status]"
  exec 8>/run/lock/cube-academy-update.lock
  flock -n 8 || stop "Es laeuft schon eine Aktualisierung"
  umask 022

  [[ -d $mirror ]] || git init --quiet --bare "$mirror"
  git --git-dir="$mirror" fetch --quiet --force --no-tags "$repo_url" "refs/heads/$branch:refs/heads/$branch" || stop "Git ist nicht erreichbar"
  local sha old version release log
  sha=$(git --git-dir="$mirror" rev-parse "refs/heads/$branch")
  old=$(readlink -f "$base/current" || true)
  version=$(git --git-dir="$mirror" show "$sha:package.json" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).version')
  [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "Ungueltige Version in package.json"
  say "Laeuft:  $(basename "$old") (Git-Stand $(revision_of "$old" | cut -c1-12))"
  say "Im Git:  $version (Git-Stand ${sha:0:12}, $(git --git-dir="$mirror" log -1 --format=%cd --date=format:'%d.%m.%Y %H:%M' "$sha"))"
  [[ $mode == --status ]] && exit 0
  if [[ $(revision_of "$old") == "$sha" ]]; then say "Der Server ist schon aktuell."; exit 0; fi

  release=$base/releases/$version-${sha:0:12}
  if [[ ! -f $release/REVISION ]]; then
    say "Baue die neue Version ..."
    log=$(mktemp)
    if ! build "$sha" >"$log" 2>&1; then tail -n 40 "$log" >&2; rm -f -- "$log"; rm -rf -- "$cache"; stop "Der Build ist fehlgeschlagen, es laeuft weiter die alte Version"; fi
    rm -f -- "$log"
    rm -rf -- "$release"; mkdir -p "$release"
    git --git-dir="$mirror" archive "$sha" | tar -x --no-same-owner -C "$release"
    rm -rf -- "$release/dist" "$release/node_modules"
    cp -R -- "$cache/src/dist" "$release/dist"
    cp -R -- "$cache/prod/node_modules" "$release/node_modules"
    rm -rf -- "$cache"
    chown -R -h root:root "$release"; chmod -R u=rwX,go=rX "$release"
    # Zuletzt geschrieben: Ein abgebrochener Build gilt nie als fertig.
    printf '%s\n' "$sha" >"$release/REVISION"
  fi
  say "Pruefe Build, Datenbank und Mailserver ..."
  check "$release" >/dev/null || stop "Die Pruefung ist fehlgeschlagen, es laeuft weiter die alte Version"
  if [[ $mode == --nur-bauen ]]; then say "Fertig gebaut und geprueft: $release (nicht umgeschaltet)"; exit 0; fi

  say "Sichere die Daten ..."
  /usr/local/sbin/cube-backup || stop "Die Sicherung ist fehlgeschlagen, es laeuft weiter die alte Version"
  say "Schalte um ..."
  if ! bash "$release/deploy/activate-release.sh" "$release" --backup-confirmed; then
    # Die neue Version war nie bereit. Die Nutzer sollen nicht vor einer stehenden Seite sitzen.
    [[ -n $old && $old != "$release" ]] || stop "Die neue Version startet nicht, es gibt keine vorherige"
    say "Die neue Version startet nicht, ich gehe zurueck auf $(basename "$old") ..."
    # Mehrere Fehlstarts sperren sonst auch den Start der alten Version (StartLimitBurst).
    systemctl reset-failed cube-academy.service || true
    bash "$old/deploy/activate-release.sh" "$old" --backup-confirmed || stop "Auch die vorherige Version startet nicht. Protokoll: journalctl -u cube-academy"
    stop "Zurueck auf der vorherigen Version. Protokoll: journalctl -u cube-academy"
  fi
  smoke >/dev/null || stop "Umgeschaltet, aber die Pruefung von aussen ist fehlgeschlagen"
  say "FERTIG: Version $version (Git-Stand ${sha:0:12}) laeuft."
}
main "$@"
exit
