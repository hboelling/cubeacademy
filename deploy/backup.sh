#!/usr/bin/env bash
# Verschluesselte Sicherung von Cube Academy. Haelt die App kurz an und startet sie
# in jedem Fall wieder, sofern sie vorher lief. Alte Sicherungen werden nur nach Erfolg entfernt.
#   cube-backup                     nur sichern
#   cube-backup --mit-loeschungen   danach beantragte Kontoloeschungen, abgelaufene Sitzungen und
#                                   nie bestaetigte Registrierungen endgueltig entfernen (Nachtlauf)
set -euo pipefail
umask 077

env_file=/etc/cube-academy/app.env
key_env=${CUBE_BACKUP_ENV:-/etc/cube-academy/backup.env}
dir=/var/backups/cube-academy
keep_days=14
was_active=no

start_app() { [[ $was_active == yes ]] || return 0; was_active=no; systemctl start cube-academy.service; }

main() {
  [[ $# -eq 0 || ( $# -eq 1 && $1 == --mit-loeschungen ) ]] || { echo "Aufruf: cube-backup [--mit-loeschungen]"; exit 1; }
  local file restart ok cleanup=ok
  exec 9>/run/lock/cube-academy-activation.lock
  flock -w 60 9 || { echo "Eine Release-Aktivierung laeuft, Sicherung abgebrochen"; exit 1; }
  systemctl is-active --quiet cube-academy.service && was_active=yes
  trap start_app EXIT
  cd /opt/cube-academy/current
  systemctl stop cube-academy.service
  file="$dir/academy-$(date -u +%Y%m%d-%H%M%S).cba"
  /usr/bin/node --env-file="$env_file" --env-file="$key_env" scripts/backup.mjs create "$file" --offline-confirmed
  # Nur nach gelungener Sicherung und bei angehaltener App. Ein Fehler hier darf den Neustart nicht verhindern.
  if [[ ${1:-} == --mit-loeschungen ]]; then
    timeout 240 /usr/bin/node --env-file="$env_file" scripts/privacy-maintenance.mjs --apply --offline-confirmed --cleanup-expired || cleanup=fehler
  fi
  restart=$was_active
  start_app
  if [[ $restart == yes ]]; then
    ok=no
    for _ in $(seq 1 45); do
      curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:3000/readyz >/dev/null 2>&1 && { ok=yes; break; }
      sleep 1
    done
    [[ $ok == yes ]] || { echo "Sicherung erstellt, aber die App ist nicht bereit"; exit 1; }
  fi
  find "$dir" -maxdepth 1 -type f -name 'academy-*.cba' -mtime +"$keep_days" -delete
  echo "Sicherung fertig: $file ($(stat -c %s "$file") Bytes), vorhanden: $(find "$dir" -maxdepth 1 -name 'academy-*.cba' | wc -l)"
  [[ $cleanup == ok ]] || { echo "Die Loeschungen sind nicht vollstaendig gelaufen. Naechster Versuch in der kommenden Nacht."; exit 1; }
}
main "$@"
exit
