#!/usr/bin/env bash
# Explicit operator action. Existing release directory remains intact.
# Requires a reviewed, installed candidate and native DB backup BEFORE activation.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as operator root"; exit 1; }
[[ $# -eq 2 && $2 == --backup-confirmed ]] || { echo "Usage: activate-release.sh /opt/cube-academy/releases/<version> --backup-confirmed"; exit 1; }
base=/opt/cube-academy
candidate=$(realpath -e -- "$1")
[[ "$candidate" == "$base/releases/"* && "$candidate" != "$base/releases/" && -f "$candidate/server.mjs" && -f "$candidate/dist/build-manifest.json" ]] || { echo "Invalid release path"; exit 1; }
[[ -f /etc/cube-academy/app.env ]] || { echo "Missing protected environment file"; exit 1; }
[[ ! -e "$base/current" || -L "$base/current" ]] || { echo "current must be a symlink"; exit 1; }
exec 9>/run/lock/cube-academy-activation.lock
flock -n 9 || { echo "Another activation is running"; exit 1; }
# Candidate is installed and owned by root, not writable by the runtime user.
# Execute its verification as the restricted service account.
(cd "$candidate"; runuser -u cubeacademy -- /usr/bin/node --input-type=module -e 'import {inspectBuild} from "./scripts/preflight.mjs";await inspectBuild("dist");')
old=$(readlink "$base/current" || true)
echo "Previous target: ${old:-none}"
systemctl stop cube-academy.service
temp="$base/.current-$$"
trap 'rm -f -- "$temp"' EXIT
ln -s -- "$candidate" "$temp"
mv -Tf -- "$temp" "$base/current"
systemctl start cube-academy.service
for _ in $(seq 1 45); do
  if curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:3000/healthz >/dev/null &&
     curl --noproxy '*' -fsS --max-time 3 http://127.0.0.1:3000/readyz >/dev/null; then
    echo "Activated; perform HTTPS smoke and account tests before reopening traffic."
    exit 0
  fi
  sleep 1
done
systemctl stop cube-academy.service
echo "Readiness failed; service stopped. No automatic downgrade; review logs and select a compatible release."
exit 1
