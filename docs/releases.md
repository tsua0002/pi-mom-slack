# Releases and recovery

## Production channel

Servers follow npm's `latest` channel automatically. Operators do not maintain a package version on each server. A deployment resolves `latest` once, stages that exact artifact, validates it, and only then switches the running service. Resolving once avoids installing a different release if the channel changes during deployment.

Do not use `npm update -g` against the files of a running bot as a deployment transaction. Use isolated release directories and keep the last working installation. The optional npm updater implements this for Linux user systemd services; it is separate from the Git-branch updater.

## Publishing

1. Merge changes into `main`, retaining aligned, exact pi dependency versions and the matching typebox version.
2. Select a version above npm's current `latest` and all previously published versions. Never move or reuse an existing release tag.
3. Run `npm ci`, `npm run check`, `npm test`, `npm run build`, and `npm audit --audit-level=high`. High/critical advisories block publication, including development dependencies in the repository. Low/moderate advisories inherited from official pi are accepted by default and remain visible in audit output; do not suppress them or fork/override pi to remove the warnings. Findings in our own code or independently selected dependencies must be reviewed and fixed.
4. Run `npm pack --json > /tmp/pi-mom-pack.json`, `node scripts/check-package.mjs /tmp/pi-mom-pack.json` and `node scripts/check-install.mjs /tmp/pi-mom-pack.json`. The latter performs a networked installation in a temporary consumer project, audits production dependencies with `--audit-level=high`, checks `npm ls`, imports the API and runs both CLIs without Slack credentials. It intentionally runs outside the offline unit tests. Publish this exact tested tarball, not a second independently packed artifact.
5. Push the reviewed commit to `main`, then create and push its matching `vX.Y.Z` tag. The release workflow publishes using npm trusted publishing and `--tag latest`.
6. Confirm `npm view pi-mom-slack dist-tags --json`, the published pi dependencies, and a fresh production installation before declaring recovery complete.

A failed workflow is not a successful release. Retry its failed jobs only after reviewing the failure. Do not solve version ordering errors by explicitly promoting an older release over a newer healthy one.

## Incident: 0.2.0 and 0.2.1

These versions were tagged on the desk feature branch with pi 1.5.2, while `main` had newer pi dependencies. npm's `latest` moved to 0.2.1. Later automated 0.1.x publications failed because npm would not implicitly move `latest` backwards. The Actions log for run `49024099266` confirms that error for 0.1.9.

The recovery release, 0.2.3, combines the desk and attachment changes with `main`'s pi 1.10.0. The 0.2.2 tag was not published: its checks caught a changed npm 12 JSON format before publication. CI, updater and publishing jobs now use tested npm 11.19.1, and JSON readers also support npm 12. pi continues to follow the registry's official `latest`.

After confirming the replacement is published and installable, an npm maintainer can deprecate the affected versions:

```sh
npm deprecate 'pi-mom-slack@>=0.2.0 <0.2.3' 'Outdated pi dependencies. Update to pi-mom-slack@latest (>=0.2.3).'
```

This changes registry metadata and requires explicit maintainer authorization. Deprecation does not update installed servers. Avoid moving `latest` to 0.1.6 as a routine fix: that removes desk functionality and still contains older dependencies.

## Remaining dependency advisories

At validation time, the published pi 1.10.0 pins minimatch 11.0.9 and semver 7.8.5. npm reports low/moderate advisories for these, including inherited findings on parent packages. No high or critical production advisories were reported for the candidate. The remaining low/moderate upstream findings are accepted under the release policy and do not block publication. This is not a zero-vulnerability claim or a guarantee of security. Keep the advisories visible and follow the official pi `latest` for fixes.

The fixes are minimatch >=11.0.10 within 11.x (11.0.19 was checked) and semver 7.8.6. Upstream `main` already pins minimatch 11.0.13, but that fix is not in the published 1.10.0 package; semver is still 7.8.5. The semver upgrade was reported in [upstream issue #13277](https://github.com/earendil-works/pi/issues/13277), automatically closed under the contributor policy, not resolved in the published package. An upstream release containing both fixes is the preferred resolution. Verify the registry again before making release decisions.

Experiments in temporary directories confirmed that root overrides do not fix consumers, and bundling corrected dependencies creates a much larger artifact with an invalid dependency tree under `npm ls` because upstream still declares the old exact pins. Neither experiment was adopted. A maintained fork would require an explicit maintenance and publishing decision; it must not be silently substituted for upstream pi.

Do not run `npm audit fix --force`: npm proposes downgrading pi, which would undo the alignment. Root `overrides` in a published library are not a reliable fix for consumers' installations. Prefer an upstream pi release with corrected pins and rerun the production install audit. Development-only fixes in this repository's lockfile do not repair consumers' production dependencies.

## Repository protections

Workflow checks prevent mistakes but are not a protection against someone authorized to rewrite the workflow. Protect `main` and release tags with GitHub rulesets, restrict tag creation, and review workflow changes. Consider a protected publishing environment with reviewers, then configure the matching environment in npm's trusted publisher. These settings live outside the repository and must be applied by a repository/npm administrator.

Automatic process-health rollback is not an end-to-end Slack/model check. Also monitor startup errors, successful Slack connections and real thread responses. Rolling back code does not roll back persistent state; back up the bot's data directory before upgrades that migrate state.
