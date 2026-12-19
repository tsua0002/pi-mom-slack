# pi-mom-slack

Run the [pi coding agent](https://github.com/earendil-works/pi-mono) in Slack. Mention it in a channel or write to it directly: each Slack thread gets its own pi session and its own working directory, kept across restarts.

```sh
npx pi-mom-slack
```

<p align="center"><img src="docs/screenshots/hero.jpg" alt="A request in #demo: 👀, then the thread with the status line, the uploaded primes.txt, the report, and ✅" width="85%"></p>

Inspired by `mom`, the Slack bot removed from pi-mono on 30 April 2026. Its last release, `@mariozechner/pi-mom` 0.70.6, is still on npm but tied to the pre-1.0 pi under the old `@mariozechner` scope. Not affiliated with Earendil.

## What you get

- **One pi session per thread.** Follow-ups in the thread keep the context, even after the bot restarts.
- **Mentions, direct messages, and plain replies** in a thread the bot already answers.
- **Files both ways.** Attachments land in the thread's working directory (images go to the model when it reads them); the agent sends files back with its `slack_upload` tool.
- **Visible progress.** 👀 on your message, a status line updated as tools run, then ✅ or ⚠️.
- **Commands:** `!stop`, `!status`, `!model`, `!help`.
- **Robust by default.** A run cut by a restart resumes on its own (at most twice), a Slack connection that stays down makes the process exit for its supervisor to restart it, the startup message says why the bot restarted, the agent's shell never sees the Slack tokens or other credentials, and a second process on the same app is detected.
- **Your pi, as configured.** Model, credentials and skills come from `~/.pi/agent/`, like `pi` in your terminal.

## Setup (5 minutes)

You need Node.js 22.19 or later, and pi set up on the machine that runs the bot: run `npx @earendil-works/pi-coding-agent` once and log in with `/login` (or set your provider's API key).

### 1. Create the Slack app

**[Create the app from the manifest](https://api.slack.com/apps?new_app=1&manifest_json=%7B%22display_information%22%3A%7B%22name%22%3A%22pi%22%2C%22description%22%3A%22pi%20coding%20agent%20in%20Slack%22%7D%2C%22features%22%3A%7B%22app_home%22%3A%7B%22home_tab_enabled%22%3Afalse%2C%22messages_tab_enabled%22%3Atrue%2C%22messages_tab_read_only_enabled%22%3Afalse%7D%2C%22bot_user%22%3A%7B%22display_name%22%3A%22pi%22%2C%22always_online%22%3Atrue%7D%7D%2C%22oauth_config%22%3A%7B%22scopes%22%3A%7B%22bot%22%3A%5B%22app_mentions%3Aread%22%2C%22chat%3Awrite%22%2C%22channels%3Ahistory%22%2C%22groups%3Ahistory%22%2C%22im%3Ahistory%22%2C%22im%3Aread%22%2C%22im%3Awrite%22%2C%22files%3Aread%22%2C%22files%3Awrite%22%2C%22reactions%3Awrite%22%2C%22users%3Aread%22%5D%7D%7D%2C%22settings%22%3A%7B%22event_subscriptions%22%3A%7B%22bot_events%22%3A%5B%22app_mention%22%2C%22message.channels%22%2C%22message.groups%22%2C%22message.im%22%5D%7D%2C%22interactivity%22%3A%7B%22is_enabled%22%3Afalse%7D%2C%22org_deploy_enabled%22%3Afalse%2C%22socket_mode_enabled%22%3Atrue%2C%22token_rotation_enabled%22%3Afalse%7D%7D)** (opens Slack with everything filled in), pick your workspace, click **Next**, review, and click **Create**.

Or by hand: [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From a manifest** → paste [`manifest.json`](manifest.json).

<p>
  <img src="docs/screenshots/01-pick-workspace.jpg" alt="Create from a manifest: the JSON is already filled in; pick a workspace, then Next" width="49%">
  <img src="docs/screenshots/02-review-app.jpg" alt="Review your app, then Create" width="38%">
</p>

### 2. Get the two tokens

- **App token (`xapp-…`)**: **Basic Information** → **App-Level Tokens** → **Generate Token and Scopes**, any name, scope `connections:write`.
- **Bot token (`xoxb-…`)**: **Install App** → **Install to Workspace** → allow, then copy the **Bot User OAuth Token**.

<details>
<summary>Screenshots</summary>

<img src="docs/screenshots/03-app-level-token.jpg" alt="Generate an app-level token with the connections:write scope" width="70%">

<img src="docs/screenshots/04-install-app.jpg" alt="Install App page" width="70%">

<img src="docs/screenshots/05-allow.jpg" alt="Allow the app in the workspace" width="70%">

<img src="docs/screenshots/06-bot-token.jpg" alt="Bot User OAuth Token, masked" width="70%">

</details>

### 3. Find your Slack member ID

In Slack: your profile → **⋯** → **Copy member ID** (it looks like `U012ABCDEF`). Only the IDs you list can talk to the bot.

<details>
<summary>Screenshot</summary>

<img src="docs/screenshots/09-member-id.jpg" alt="Profile, More, Copy member ID" width="70%">

</details>

### 4. Run it

Create a `.env` file where you run the bot:

```sh
SLACK_APP_TOKEN=xapp-…
SLACK_BOT_TOKEN=xoxb-…
PI_SLACK_ALLOWED_USERS=U012ABCDEF,U034GHIJKL
```

Then:

```sh
npx pi-mom-slack
```

The bot sends you a direct message when it is up. In a channel, invite it with `/invite @pi` (the name you gave the app; the screenshots use `pi-mom-demo`), then mention it: `@pi write a script that…`. In a direct message, just write.

<details>
<summary>Screenshots</summary>

<img src="docs/screenshots/07-invite.jpg" alt="/invite in a channel" width="70%">

<img src="docs/screenshots/08-added-to-channel.jpg" alt="The bot has joined #demo" width="70%">

</details>

<img src="docs/screenshots/10-startup-dm.jpg" alt="Startup message: pi-mom-slack is up. First start." width="70%">

## Using it

| You do | The bot |
|---|---|
| `@pi <request>` in a channel | starts a thread with its own pi session |
| reply in that thread | continues the same session, no mention needed |
| write to it directly | answers in a thread under your message; reply there to continue |
| attach files | saves them in the thread's working directory under `files/` |
| `!stop` | stops the current run |
| `!status` | idle or running (who, for how long), model, working directory |
| `!model` | lists the models you have credentials for |
| `!model sonnet` | switches this thread's model (exact `provider/id` or a unique part of it) |
| `!model default sonnet` | also changes pi's default model |
| `!help` | lists the commands |

<img src="docs/screenshots/12-server-report.jpg" alt="Running on a server: the agent writes a system report, uploads it to the thread and sums it up" width="40%">
<img src="docs/screenshots/11-model.jpg" alt="!model lists the models pi has credentials for" width="40%">

### Files shared in a thread

Files attached to an incoming message are downloaded into that thread's working directory and their paths are passed to pi. File-only messages and Slack snippet files are supported. When Slack sends only a file ID, the bot resolves its metadata with `files.info` (`files:read` required). Lookup or download failures are shown in the thread and passed to pi, rather than silently dropping the file. This does not import older attachments from thread history.

## Configuration

| Variable | Default | |
|---|---|---|
| `SLACK_APP_TOKEN` | required | app-level token, `xapp-…` |
| `SLACK_BOT_TOKEN` | required | bot token, `xoxb-…` |
| `PI_SLACK_ALLOWED_USERS` | required | Slack member IDs, comma separated, or `*` for everyone who can reach the bot |
| `PI_SLACK_DATA_DIR` | `~/.pi/slack` | thread working directories, run markers, state |
| `PI_SLACK_ENV_FILE` | `./.env` | file read for the variables above |
| `PI_SLACK_DEBUG` | | logs the type of each Slack event |
| `PI_SLACK_SOCKET_DOWN_LIMIT_MS` | `180000` | if the Slack connection stays down this long, the process exits so a supervisor restarts it |

### Multiple bots

`configsFromEnv()` returns the base config (if either base token is set), plus profiles listed in `PI_SLACK_WORKSPACES=demo,other`. Without profiles, the existing three required variables are unchanged.

Each profile requires `SLACK_APP_TOKEN_DEMO` and `SLACK_BOT_TOKEN_DEMO`. `PI_SLACK_ALLOWED_USERS_DEMO` overrides the global allowed-users list; otherwise it falls back to `PI_SLACK_ALLOWED_USERS`. An empty list is rejected. Use an explicit `*` to allow all users (this grants shell access).

For example, keep the existing base tokens and add a second app:

```dotenv
PI_SLACK_ALLOWED_USERS=*
PI_SLACK_WORKSPACES=second
SLACK_APP_TOKEN_SECOND=xapp-…
SLACK_BOT_TOKEN_SECOND=xoxb-…
```

The wildcard also covers resumed runs. It never receives startup DMs; add explicit user IDs alongside it to notify administrators (for example `*,U012ABCDEF`). Separate folders are not a security sandbox: these bots share the same host account and pi credentials. Do not expose this setup as a public untrusted demo.

Names contain letters, digits, underscores or hyphens and start with a letter or digit. Variable suffixes are uppercase with hyphens replaced by underscores; duplicate or ambiguous names are rejected. Each bot requires a separate Slack app: duplicate app tokens are rejected.

The base bot keeps `PI_SLACK_DATA_DIR` (default `~/.pi/slack`); profiles use `<base>/workspaces/<name>`. The CLI starts and stops all bots together and records process crashes in every data directory.

Variables already set in the environment win over the file. Everything read from the file, plus any variable whose name looks like a credential (`TOKEN`, `SECRET`, `API_KEY`, `PASSWORD`…), is removed from the environment of the agent's shell. pi itself still reads your provider keys.

The model, thinking level, skills and context files (`AGENTS.md`) come from pi's own configuration. pi extensions are not loaded, since many expect a terminal.

## Running it as a service

Keep **one** process per Slack app: Slack spreads events across connections at random, so a second process with the same tokens silently takes some messages. The bot warns you in a direct message when it sees more than one connection.

On a server you reach over SSH, from the folder that holds your `.env`:

```sh
scripts/deploy-ssh.sh my-server        # sends this commit, builds, copies .env, starts a user systemd service
ssh my-server journalctl --user -u pi-mom-slack -f
```

The server needs Node.js 22.19+, pi logged in, and linger for your user (`sudo loginctl enable-linger $USER`, once), so the service keeps running after you log out. It needs no GitHub access. Run the script again to update.

Or write the user systemd unit yourself, for example:

```ini
# ~/.config/systemd/user/pi-mom-slack.service
[Unit]
Description=pi in Slack
After=network-online.target

[Service]
WorkingDirectory=%h/pi-slack
ExecStart=/usr/bin/env npx --yes pi-mom-slack@latest
Restart=on-failure

[Install]
WantedBy=default.target
```

```sh
systemctl --user enable --now pi-mom-slack
sudo loginctl enable-linger $USER   # keep it running after logout
```

This simple unit resolves `latest` at startup but does not stage updates or roll back failed startups. For unattended servers, use the staged npm updater below to follow `latest` automatically. Under systemd, `npx` must be on the unit's `PATH` (with nvm, set `Environment=PATH=…` to nvm's `bin` folder), or use `scripts/deploy-ssh.sh`, which does it for you.

### Automatic npm `latest` updates (recommended for servers)

For an existing Linux **user systemd** service with an app directory containing `package.json` and `.env`, copy `scripts/install-npm-auto-update.sh` and `scripts/npm-auto-update.sh` onto the server. Run as the bot's service user:

```sh
bash scripts/install-npm-auto-update.sh /home/tota/pi-mom-slack
# Desk service, if applicable:
# bash scripts/install-npm-auto-update.sh /home/tota/my-desk my-desk.service pi-mom-desk
```

This follows npm's `latest` automatically, checking every two minutes. It resolves the channel once per update, installs into an isolated release directory, checks installed pi dependency alignment and both binaries, imports the API, and rejects high/critical production audit findings before switching. There is no version to maintain manually on each server. The updater keeps the app working directory, `.env`, data and service environment; it never sources `.env` as shell code. Node/npm and `flock` must be available, with user linger enabled.

Activation changes only a dedicated systemd drop-in. The same process must remain active for 15 seconds or the updater attempts to restore the previous service configuration. This checks process stability, not an end-to-end Slack/model request. Persistent data is not rolled back; back it up before state migrations. Successful release directories are retained, so monitor disk usage. The installer targets one app/service per Unix user and rejects coexistence with the Git updater. The installer/updater scripts are snapshots; rerun the installer when upgrading them.

```sh
systemctl --user start pi-mom-slack-npm-update.service  # check latest now
journalctl --user -u pi-mom-slack-npm-update -f
systemctl --user disable --now pi-mom-slack-npm-update.timer  # stop checking
```

Stopping the timer leaves the current release running. Stop any running update service before manual intervention. To restore the original service command, remove its `90-npm-auto-update.conf` drop-in, run `systemctl --user daemon-reload`, and restart the bot. Keep the original app installation intact. See [release and recovery notes](docs/releases.md).

### Automatic Git updates (archive deployments)

For an existing **user** `pi-mom-slack.service` installed by `deploy-ssh.sh`, the server does not need a `.git` directory. Run the installer **on the server as the service user**, with Git, Node/npm and `flock` available:

```sh
# us2, logged in as tota; copy both scripts to the server first
bash scripts/install-auto-update.sh https://github.com/tsua0002/pi-mom-slack.git main /home/tota/pi-mom-slack
```

`main` is this repository's current branch (the local clone has no origin/HEAD default-branch reference). For another repository, supply its intended branch explicitly. The installer checks the running service and expects `ExecStart=<node> dist/cli.js`. It captures your current PATH for builds, so select Node 22.19+ before installing. Keep user linger enabled.

The timer polls two minutes after boot/installation and two minutes after each completed check. A nonblocking lock prevents overlapping runs. A bare cache and commit-named releases live under `~/.local/share/pi-mom-slack-updates`. Each new commit must pass `npm ci`, build, type checks and tests before an atomic service drop-in changes `WorkingDirectory`. The existing ExecStart and service environment remain unchanged. Successfully activated commits are not restarted again.

The drop-in sets `PI_SLACK_ENV_FILE` to the absolute existing app `.env` (for the example, `/home/tota/pi-mom-slack/.env`). Neither that file nor existing data is copied or deleted. Default data stays in `~/.pi/slack`; custom `PI_SLACK_DATA_DIR` must be absolute, including in the service environment. Convert relative paths to their **existing** absolute location first. Services with systemd `EnvironmentFile` directives require manual review and are rejected.

If restart fails or the process exits/restarts during the 15-second observation window, the previous drop-in is restored and the previous service restarted. Health means only **the same process remains active**, not Slack connectivity or functional readiness. Failed commits are retried; releases/cache are not pruned. A power loss during switching requires operator review. Rollback does not undo data migrations. Updates execute trusted branch code and npm lifecycle scripts as your user; only enable this for repositories you trust. Restarts can interrupt in-flight work.

```sh
systemctl --user start pi-mom-slack-update.service  # check now
journalctl --user -u pi-mom-slack-update -f
systemctl --user disable --now pi-mom-slack-update.timer  # stop polling
```

Disabling the timer leaves the current release running. To return to the archive deployment, also stop any running update service, remove `~/.config/systemd/user/pi-mom-slack.service.d/90-auto-update.conf`, run `systemctl --user daemon-reload`, then restart `pi-mom-slack`. Keep the original app directory for rollback. Do not run archive deployment and automatic updates concurrently. The updater scripts themselves are installed snapshots; rerun the installer to upgrade them.

## Compared with mom

pi-mom-slack is not a port of mom. It keeps the idea (pi in Slack, one command) and builds on the current pi SDK.

| | mom 0.70.6 | pi-mom-slack |
|---|---|---|
| pi | own tools on pi 0.70 (`@mariozechner`) | pi's SDK and tools, `@earendil-works` 1.x, updated with pi |
| Conversation unit | one context per channel, with the channel log | one pi session per thread |
| Configuration | its own folder (`~/.pi/mom/`) | your pi: model, credentials, skills, `AGENTS.md` |
| Sandbox | Docker mode | runs as the bot's user; use a dedicated user or a container |
| Scheduled events | yes (one-shot, periodic, immediate) | not yet |
| Memory files | `MEMORY.md`, global and per channel | pi's context files |
| Commands | | `!stop`, `!status`, `!model`, `!help` |
| Extending | | `customTools`, `commands`, `hooks` |

## Security

The agent runs pi's tools, `bash` included, as the user running the bot, on that machine. Treat access to the bot like shell access: list only people you would give a shell to, and run it under a dedicated user or in a container if the machine holds anything sensitive. Removing credentials from the agent's shell prevents mistakes, not a determined agent.

## Desk mode

Optional ops-desk profile: a **named identity**, shared **AGENT.md** + **MEMORY** (smart_insert, never a full dump), and optional **peer** talk in the same Slack thread.

```sh
npx pi-mom-desk
```

| Variable | Role |
|---|---|
| `PI_SLACK_AGENT_NAME` | Desk identity string (your choice) |
| `PI_SLACK_PEER_BOT_USER_ID` | Slack user id (`U…`) of another desk bot, if any |
| `PI_SLACK_DATA_DIR` | Holds `AGENT.md`, `memory/`, `threads/` |
| `PI_SLACK_PRUNE_THREAD_DAYS` | Drop inactive thread workspaces older than N days (default `14`, `0` = off) |

Library API: `createDeskBot`, `deskConfigFromEnv`, `smartInsert`, peer tools. Product-specific AGENT.md, manifests and deploy live in your own app repo, not in this package.

**Session model:** one pi session per Slack thread; AGENT.md + MEMORY are shared across threads of that bot, with lexical smart_insert (hard size cap).

**Cross-desk:** peer bot mentions, `thread_read`, `ask_peer` (rate-limited).

## Extending it

The package is also a library. `createSlackBot` takes the same settings as the CLI, plus extension points:

```ts
import { defineTool } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { configFromEnv, createSlackBot } from "pi-mom-slack";

const bot = createSlackBot({
  ...configFromEnv(),              // tokens, allowed users, data dir (or pass them yourself)
  systemNote: "You work for the data team. Answer in English.",
  customTools: (thread) => [       // extra pi tools, built per thread
    defineTool({
      name: "deploy_preview",
      label: "Deploy a preview",
      description: "Deploy the working directory as a preview.",
      parameters: Type.Object({}),
      execute: async () => ({ content: [{ type: "text", text: await deploy(thread.workspace) }], details: {} }),
    }),
  ],
  commands: {                      // !version in a thread
    version: () => "build 42",
  },
  hooks: {
    beforeRun: ({ text, user }) => text,           // return a string to change what the model receives
    afterRun: ({ thread }, result, error) => {},   // after each run, successful or not
    onStart: ({ reason }) => {},                   // once connected
  },
});

await bot.start();
// later: await bot.stop("SIGTERM");
```

`thread` gives `key`, `channel`, `threadTs`, `workspace`, and `post(text)` / `upload(file, name)` for the thread. A complete example: [`examples/custom-bot.ts`](examples/custom-bot.ts).

## Staying current with pi

A daily GitHub Action checks for a new pi release. When the tests pass with it, a new patch version of pi-mom-slack is published; when they fail, pi itself is asked to fix the code and the fix arrives as a pull request reviewed by a human. Releases must belong to `main` history, match their tag, advance npm's `latest` version, and pass tests, package checks and a dependency audit blocking high/critical findings. Low/moderate advisories inherited from official pi are accepted by default and remain visible; we follow upstream fixes rather than forking pi or overriding its pins. Findings in our own code or independently selected dependencies must be reviewed and fixed. CI and releases also install the actual tarball in a fresh consumer project and audit that installation, so root-only overrides cannot hide vulnerable published dependencies. The exact tested tarball is published to `latest`. See [`.github/workflows/release.yml`](.github/workflows/release.yml) and the [release recovery runbook](docs/releases.md). For a fork: set the `OPENROUTER_API_KEY` secret (and optionally a `PI_MODEL` variable, `provider/model`), and configure npm trusted publishing for `release.yml`.

## Development

```sh
npm install
npm test        # no network: Slack is faked, pi runs against a local scripted model
npm run check
npm start       # runs src/cli.ts directly
```

## License

MIT
