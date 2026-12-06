# Changelog

## 0.2.1

- Run `prepare` → `build` so GitHub installs ship a usable `dist/` for desk consumers.

## 0.2.0

- Desk mode (`npx pi-mom-desk` / `createDeskBot`): named agent (`PI_SLACK_AGENT_NAME`), shared `AGENT.md` + MEMORY with lexical **smart_insert** (hard size cap), `memory_search` / `memory_update`.
- Cross-desk in one Slack thread: accept peer bot mentions, `thread_read`, `ask_peer` with an anti-loop guard (`PI_SLACK_PEER_BOT_USER_ID`).
- Prune inactive `threads/` workspaces at desk startup (`PI_SLACK_PRUNE_THREAD_DAYS`, default 14).
- Keep product-specific deploy and AGENT.md out of this package.

## 0.1.3

- Resolve ID-only Slack file metadata with `files.info`, support file-only messages, prefer download URLs, and report unresolved attachments to the user and pi instead of silently dropping them.
- Show provider errors and empty model responses as failed runs in Slack instead of empty successful replies.
- Add `configsFromEnv()` and multi-bot CLI profiles via `PI_SLACK_WORKSPACES`, with isolated data directories and separate Slack apps.
- Allow all users with `PI_SLACK_ALLOWED_USERS=*`, including restart recovery, without sending DMs to the wildcard.
- Add opt-in Git branch auto-updates with pre-deployment checks, a systemd timer and process-health rollback.

## 0.1.2

- Works with pi 1.5.2.

## 0.1.1

- First release published from GitHub Actions (npm trusted publishing).

## 0.1.0

- First release: one pi session per Slack thread, mentions, direct messages and thread follow-ups, attachments, `slack_upload` tool, reactions, `!stop`, `!status`, `!model`, `!help`, resume after restart.
