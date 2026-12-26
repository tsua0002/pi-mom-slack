# Changelog

## 0.2.5

- Works with pi 1.12.0.

## 0.2.4

- Works with pi 1.11.0.

## 0.2.3

- Pin the GitHub Actions npm toolchain to tested npm 11.19.1 while continuing to follow official pi `latest`.
- Support npm 11/12 JSON formats for package checks, release recovery and server updates.
- The 0.2.2 tag was not published: its package checks caught npm 12's changed JSON format before publication.

## 0.2.2

- Restore pi 1.10.0 and its aligned dependencies while retaining desk mode and attachment fixes.
- Restrict releases to main history, reject version regressions and stale pi dependencies, and block high/critical dependency advisories while retaining visibility of accepted low/moderate upstream pi findings.
- Keep automated updates aligned with pi's npm `latest`, validate lockfile metadata and packed CLIs, and retry interrupted publications when pi has not changed.
- Audit a fresh production installation of the tarball and publish that exact artifact. Low/moderate advisories inherited from official pi do not block release.
- Add an optional staged npm `latest` updater for Linux user systemd services, with pre-activation checks and process-health rollback.

## 0.1.9

- Works with pi 1.10.0.

## 0.1.8

- Works with pi 1.9.1.

## 0.1.7

- Works with pi 1.9.0.

## 0.1.6

- Works with pi 1.8.0.

## 0.1.5

- Works with pi 1.7.0.

## 0.1.4

- Works with pi 1.6.1.

## 0.2.1

- Run `prepare` → `build` so GitHub installs ship a usable `dist/` for desk consumers.

## 0.2.0

- Desk mode (`npx pi-mom-desk` / `createDeskBot`): named agent (`PI_SLACK_AGENT_NAME`), shared `AGENT.md` + MEMORY with lexical **smart_insert** (hard size cap), `memory_search` / `memory_update`.
- Cross-desk in one Slack thread: accept peer bot mentions, `thread_read`, `ask_peer` with an anti-loop guard (`PI_SLACK_PEER_BOT_USER_ID`).
- Prune inactive `threads/` workspaces at desk startup (`PI_SLACK_PRUNE_THREAD_DAYS`, default 14).
- Keep product-specific deploy and AGENT.md out of this package.

## 0.1.3

- Works with pi 1.6.0.

## Unreleased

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
