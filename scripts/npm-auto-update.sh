#!/usr/bin/env bash
# Installed by install-npm-auto-update.sh. Never source the bot .env.
# Health means the same active MainPID for 15 seconds, NOT end-to-end Slack health.
# Releases are retained for rollback; disk retention and Node upgrades are operator tasks.
# npm audit is a registry advisory gate, not a guarantee of package trust.
set -euo pipefail
umask 077
state=$HOME/.local/share/pi-mom-slack-npm-updates
exec 9>"$state/lock"
flock -n 9 || exit 0
{
  IFS= read -r app
  IFS= read -r unit
  IFS= read -r cli
  IFS= read -r node
  IFS= read -r baseline
  IFS= read -r PATH
} < "$state/config"
export PATH
unitdir=$HOME/.config/systemd/user
# Refuse legacy-updater coexistence on every run, not only installation.
if systemctl --user is-enabled --quiet pi-mom-slack-update.timer ||
   systemctl --user is-active --quiet pi-mom-slack-update.timer ||
   [[ -e $unitdir/$unit.d/90-auto-update.conf || -e $unitdir/pi-mom-slack.service.d/90-auto-update.conf ]]; then
  echo 'Conflicting Git updater configuration.' >&2; exit 1
fi
if [[ -d $HOME/.local/share/pi-mom-slack-updates ]]; then
  exec 8>"$HOME/.local/share/pi-mom-slack-updates/lock"
  flock -n 8 || exit 0
fi
[[ $(systemctl --user show "$unit" -p WorkingDirectory --value) == "$app" ]]
systemctl --user is-active --quiet "$unit"
# Resolve exactly once; all remaining operations use this exact automatic resolution.
version=$(npm view pi-mom-slack@latest version --json | "$node" -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{let v=JSON.parse(s);if(Array.isArray(v)&&v.length===1)v=v[0];if(typeof v!=="string"||!/^\d+\.\d+\.\d+$/.test(v))process.exit(1);console.log(v)})')
previous=$baseline
[[ ! -f $state/current ]] || previous=$(<"$state/current")
"$node" - "$version" "$previous" <<'JS'
const [a,b]=process.argv.slice(2);
if (![a,b].every(v=>/^\d+\.\d+\.\d+$/.test(v))) process.exit(1);
const x=a.split('.').map(BigInt), y=b.split('.').map(BigInt);
for(let i=0;i<3;i++){if(x[i]>y[i])break;if(x[i]<y[i]){console.error('Refusing version regression');process.exit(1)}}
JS
[[ ! -f $state/current || $version != "$previous" ]] || exit 0
mkdir -p "$state/releases"
release=$(mktemp -d "$state/releases/$version.XXXXXXXX")
# Preparation failures (including interrupted installs/imports) leave no retry debris.
trap 'rm -rf -- "$release"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# No app files or credentials are copied into the isolated installation.
(
  cd "$release"
  printf '{"private":true}\n' > package.json
  npm install --omit=dev --ignore-scripts --engine-strict --no-audit --no-fund --save-exact "pi-mom-slack@$version"
  npm audit --omit=dev --audit-level=high
  "$node" --input-type=module - "$version" <<'JS'
import {readFileSync,statSync,realpathSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,sep,join} from 'node:path';
// Read metadata along npm's lookup paths without requiring a package.json export
// or a CommonJS entry point. pi exposes its API for ESM imports only.
function metadata(req,name){
 for(const base of req.resolve.paths(name)??[]){
  const file=join(base,name,'package.json');
  if(!existsSync(file))continue;
  const pkg=JSON.parse(readFileSync(file,'utf8'));
  if(pkg.name!==name)throw Error('Unexpected package metadata: '+name);
  return {file,pkg};
 }
 throw Error('Missing package metadata: '+name);
}
const require=createRequire(resolve('package.json'));
const file=require.resolve('pi-mom-slack/package.json');
const p=JSON.parse(readFileSync(file,'utf8'));
if(p.version!==process.argv[2])throw Error('Installed version mismatch');
const local=createRequire(file);
const agentName='@earendil-works/pi-coding-agent';
const {file:agentFile,pkg:agent}=metadata(local,agentName);
const agentRequire=createRequire(agentFile);
const exact=/^\d+\.\d+\.\d+$/;
if(!exact.test(p.dependencies[agentName])||agent.version!==p.dependencies[agentName])
 throw Error('coding-agent dependency mismatch');
for(const name of ['@earendil-works/pi-ai','typebox']){
 const expected=agent.dependencies[name];
 const actual=metadata(agentRequire,name).pkg.version;
 const appActual=metadata(local,name).pkg.version;
 if(!exact.test(expected)||actual!==expected||appActual!==expected||p.dependencies[name]!==expected)
  throw Error('Upstream dependency mismatch: '+name);
}
const root=resolve(file,'..');
for(const name of ['pi-mom-slack','pi-mom-desk']){
 const target=realpathSync(resolve(root,p.bin[name]));
 if(!target.startsWith(root+sep)||!statSync(target).isFile())throw Error('Missing/unsafe binary');
}
await import('pi-mom-slack');
JS
)
# No ready marker is reused: every candidate is freshly installed and audited.
drop=$unitdir/$unit.d/90-npm-auto-update.conf
mkdir -p "$(dirname "$drop")"
had_drop=false
if [[ -f $drop ]]; then cp "$drop" "$release/previous-override"; had_drop=true; fi
switching=false
rollback() {
  rc=$?
  trap - EXIT INT TERM
  if $switching; then
    echo 'Update failed; restoring previous service override.' >&2
    if $had_drop; then
      cp "$release/previous-override" "$drop.tmp" && mv "$drop.tmp" "$drop"
    else
      rm -f "$drop"
    fi
    systemctl --user daemon-reload || true
    systemctl --user reset-failed "$unit" || true
    systemctl --user restart "$unit" || true
    # The restored override references a previous retained release, not this candidate.
    rm -rf -- "$release"
  fi
  exit "$rc"
}
trap rollback EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
entry=cli.js
[[ $cli != pi-mom-desk ]] || entry=desk-cli.js
switching=true
printf '[Service]\nWorkingDirectory=%s\nEnvironment=PI_SLACK_ENV_FILE=%s/.env\nExecStart=\nExecStart=%s %s/node_modules/pi-mom-slack/dist/%s\n' "$app" "$app" "$node" "$release" "$entry" > "$drop.tmp"
mv "$drop.tmp" "$drop"
systemctl --user daemon-reload
systemctl --user reset-failed "$unit" || true
systemctl --user restart "$unit"
pid=$(systemctl --user show "$unit" -p MainPID --value)
[[ $pid =~ ^[1-9][0-9]*$ ]] || exit 1
for ((i=0;i<15;i++)); do
  sleep 1
  systemctl --user is-active --quiet "$unit" || exit 1
  [[ $(systemctl --user show "$unit" -p MainPID --value) == "$pid" ]] || exit 1
done
printf '%s\n' "$version" > "$state/current.tmp"
mv "$state/current.tmp" "$state/current"
switching=false
echo "Activated npm pi-mom-slack@$version"
