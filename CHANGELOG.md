# Changelog

## Unreleased

- Resolve ID-only Slack file metadata with `files.info`, support file-only messages, prefer download URLs, and report unresolved attachments to the user and pi instead of silently dropping them.
- Version aligned on npm's `latest` (0.2.1). npm refused 0.1.7, 0.1.8 and 0.1.9: their tags exist but they were never published.
- The release workflow now bumps from the higher of `package.json` and npm's `latest`, and turns this section into the release notes.
- npm 0.2.0 and 0.2.1 were published from the desk mode branch, which is not merged: desk mode (`pi-mom-desk`, `createDeskBot`) is not in this release.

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

## 0.1.3

- Works with pi 1.6.0.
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
