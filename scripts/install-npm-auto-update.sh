#!/usr/bin/env bash
# Optional Linux user-systemd updater. Run as the bot user, never root.
# Usage: install-npm-auto-update.sh APP [UNIT [pi-mom-slack|pi-mom-desk]]
# Polls npm latest every two minutes. No bot .env is sourced or copied.
# Requires an existing active service and Node >=22.19. Enable user linger separately.
set -euo pipefail
umask 077
[[ $# -ge 1 && $# -le 3 && $EUID != 0 ]] || { echo "Usage (as bot user): $0 APP [UNIT [pi-mom-slack|pi-mom-desk]]" >&2; exit 1; }
for cmd in node npm realpath flock systemctl; do command -v "$cmd" >/dev/null; done
app=$(realpath "$1")
unit=${2:-pi-mom-slack.service}
cli=${3:-pi-mom-slack}
[[ $unit =~ ^[A-Za-z0-9_-]+\.service$ ]]
[[ $cli == pi-mom-slack || $cli == pi-mom-desk ]]
node=$(realpath "$(command -v node)")
for path in "$app" "$HOME" "$node" "$PATH"; do
  [[ $path =~ ^[A-Za-z0-9_./:+-]+$ ]] || { echo 'Paths must not contain whitespace, percent signs or quoting characters.' >&2; exit 1; }
done
"$node" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||a===22&&b>=19?0:1)'
[[ -f $app/.env ]]
state=$HOME/.local/share/pi-mom-slack-npm-updates
unitdir=$HOME/.config/systemd/user
mkdir -p "$state" "$unitdir"
exec 9>"$state/lock"
flock -n 9 || { echo 'Updater is running.' >&2; exit 1; }
# Serialize with the legacy updater, including an already running invocation.
mkdir -p "$HOME/.local/share/pi-mom-slack-updates"
exec 8>"$HOME/.local/share/pi-mom-slack-updates/lock"
flock -n 8 || { echo 'Git updater is running.' >&2; exit 1; }
if systemctl --user is-enabled --quiet pi-mom-slack-update.timer ||
   systemctl --user is-active --quiet pi-mom-slack-update.timer ||
   [[ -e $unitdir/$unit.d/90-auto-update.conf || -e $unitdir/pi-mom-slack.service.d/90-auto-update.conf ]]; then
  echo 'Disable the Git updater timer and remove its override before installing.' >&2; exit 1
fi
systemctl --user is-active --quiet "$unit"
[[ $(systemctl --user show "$unit" -p WorkingDirectory --value) == "$app" ]] || { echo 'Service WorkingDirectory must match APP.' >&2; exit 1; }
# Establish a regression floor from the existing app on first installation.
# Reinstallation must not discard the floor or the healthy current marker.
if [[ ! -f $state/config ]]; then
  baseline=$("$node" -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).version' "$app/package.json")
  [[ $baseline =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
else
  { IFS= read -r old_app; IFS= read -r old_unit; IFS= read -r old_cli; IFS= read -r _old_node; IFS= read -r baseline; } < "$state/config"
  [[ $old_app == "$app" && $old_unit == "$unit" && $old_cli == "$cli" ]] || { echo 'Existing updater targets a different app/unit/CLI.' >&2; exit 1; }
fi
install -m 700 "$(dirname "$0")/npm-auto-update.sh" "$state/npm-auto-update.sh"
printf '%s\n' "$app" "$unit" "$cli" "$node" "$baseline" "$PATH" > "$state/config.tmp"
mv "$state/config.tmp" "$state/config"
cat > "$unitdir/pi-mom-slack-npm-update.service" <<UNIT
[Unit]
Description=Stage and validate pi-mom-slack from npm latest
[Service]
Type=oneshot
ExecStart=/bin/bash $state/npm-auto-update.sh
TimeoutStartSec=30min
UNIT
cat > "$unitdir/pi-mom-slack-npm-update.timer" <<'UNIT'
[Unit]
Description=Automatically follow pi-mom-slack npm latest
[Timer]
OnBootSec=2min
OnUnitInactiveSec=2min
[Install]
WantedBy=timers.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now pi-mom-slack-npm-update.timer
echo 'Installed automatic npm latest checks. Logs: journalctl --user -u pi-mom-slack-npm-update'
