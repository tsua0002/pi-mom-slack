#!/usr/bin/env bash
# Offline integration tests using fake npm/systemd, real Node, and isolated HOME.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME=$tmp/home
mkdir -p "$HOME" "$tmp/bin" "$tmp/app"
export TEST_APP=$tmp/app TEST_LOG=$tmp/log TEST_PID=$tmp/pid TEST_LATEST=0.2.3
export TEST_AUDIT=0 TEST_RESTART=0 TEST_NPM12=1
node=$(command -v node)
cat > "$tmp/bin/npm" <<'SH'
#!/usr/bin/env bash
set -eu
echo "$*" >> "$TEST_LOG"
case $1 in
 view)
 if [[ $TEST_NPM12 == 1 ]]; then printf '["%s"]\n' "$TEST_LATEST"; else printf '"%s"\n' "$TEST_LATEST"; fi ;;
 audit) exit "$TEST_AUDIT" ;;
 install)
 mkdir -p node_modules/pi-mom-slack/dist
 printf '{"name":"pi-mom-slack","version":"%s","type":"module","exports":{".":"./dist/index.js","./package.json":"./package.json"},"dependencies":{"@earendil-works/pi-ai":"1.9.9","@earendil-works/pi-coding-agent":"1.10.0","typebox":"1.3.27"},"bin":{"pi-mom-slack":"dist/cli.js","pi-mom-desk":"dist/desk-cli.js"}}' "$TEST_LATEST" > node_modules/pi-mom-slack/package.json
 touch node_modules/pi-mom-slack/dist/{index,cli,desk-cli}.js
 for name in pi-ai pi-coding-agent; do
   mkdir -p "node_modules/@earendil-works/$name"
   if [[ $name == pi-coding-agent ]]; then
     printf '{"name":"@earendil-works/pi-coding-agent","version":"1.10.0","exports":{".":"./index.js"},"dependencies":{"@earendil-works/pi-ai":"1.9.9","typebox":"1.3.27"}}' > "node_modules/@earendil-works/$name/package.json"
   else
     printf '{"name":"@earendil-works/pi-ai","version":"1.9.9","exports":{".":"./index.js"}}' > "node_modules/@earendil-works/$name/package.json"
   fi
   touch "node_modules/@earendil-works/$name/index.js"
 done
 mkdir -p node_modules/typebox
 printf '{"name":"typebox","version":"1.3.27","exports":{".":"./index.js"}}' > node_modules/typebox/package.json
 touch node_modules/typebox/index.js
 ;;
 *) exit 99 ;;
esac
SH
cat > "$tmp/bin/systemctl" <<'SH'
#!/usr/bin/env bash
set -eu
echo "$*" >> "$TEST_LOG"
shift
case $1 in
 is-enabled) exit 1 ;;
 is-active) [[ ${*: -1} != pi-mom-slack-update.timer ]] ;;
 show)
 case $* in
 *WorkingDirectory*) echo "$TEST_APP" ;;
 *MainPID*) n=$(<"$TEST_PID"); echo "$n"; if [[ $TEST_RESTART == 1 ]]; then echo $((n+1)) > "$TEST_PID"; fi ;;
 esac ;;
esac
SH
# Mock locks as well as time for portable offline execution; not a concurrency test.
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/flock"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/sleep"
chmod +x "$tmp/bin/"*
export PATH=$tmp/bin:$PATH
state=$HOME/.local/share/pi-mom-slack-npm-updates
mkdir -p "$state"
printf '%s\n' "$TEST_APP" pi-mom-slack.service pi-mom-slack "$node" 0.2.2 "$PATH" > "$state/config"
echo 123 > "$TEST_PID"
# A malicious .env must never be sourced.
printf 'touch "%s/pwned"\n' "$tmp" > "$TEST_APP/.env"
bash "$root/scripts/npm-auto-update.sh"
[[ $(<"$state/current") == 0.2.3 && ! -e $tmp/pwned ]]
drop=$HOME/.config/systemd/user/pi-mom-slack.service.d/90-npm-auto-update.conf
cp "$drop" "$tmp/good"
grep -q "WorkingDirectory=$TEST_APP" "$drop"
grep -q "PI_SLACK_ENV_FILE=$TEST_APP/.env" "$drop"
grep -q 'ExecStart=/' "$drop"
grep -q -- '--omit=dev --audit-level=high' "$TEST_LOG"
# No-op latest still resolves only once and does not install (npm 11 format).
export TEST_NPM12=0
: > "$TEST_LOG"
bash "$root/scripts/npm-auto-update.sh"
[[ $(grep -c '^view ' "$TEST_LOG") == 1 ]]
if grep -q '^install ' "$TEST_LOG"; then exit 1; fi
# Audit rejection leaves override and marker untouched.
export TEST_LATEST=0.2.4 TEST_AUDIT=1
if bash "$root/scripts/npm-auto-update.sh"; then exit 1; fi
cmp "$drop" "$tmp/good"
[[ $(<"$state/current") == 0.2.3 ]]
[[ $(find "$state/releases" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ') == 1 ]]
# A restarting process triggers rollback, even when systemd says active.
export TEST_AUDIT=0 TEST_RESTART=1
if bash "$root/scripts/npm-auto-update.sh"; then exit 1; fi
cmp "$drop" "$tmp/good"
[[ $(<"$state/current") == 0.2.3 ]]
[[ $(find "$state/releases" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ') == 1 ]]
# Regression is refused before installation.
export TEST_LATEST=0.2.2 TEST_RESTART=0
: > "$TEST_LOG"
if bash "$root/scripts/npm-auto-update.sh"; then exit 1; fi
if grep -q '^install ' "$TEST_LOG"; then exit 1; fi
# Git override conflict refuses even a registry query.
mkdir -p "$(dirname "$drop")"
touch "$(dirname "$drop")/90-auto-update.conf"
: > "$TEST_LOG"
if bash "$root/scripts/npm-auto-update.sh"; then exit 1; fi
if grep -q '^view ' "$TEST_LOG"; then exit 1; fi
echo 'Offline npm updater tests passed.'
