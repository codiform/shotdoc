# Proposal

## Why

shotdoc is published from a developer machine with `npm publish`, and npm cannot undo a publish. Nothing stops a publish from a branch other than `main`, with uncommitted changes, from commits that are not on GitHub, without a version tag, or with the version's changes still under `Unreleased` in the changelog (issue #41). The `v0.1.0` tag was missed this way and had to be added afterwards.

## What Changes

- `npm publish` runs a release check before the tests. It stops the publish, uploading nothing, unless all of these hold:
  - the current branch is `main`;
  - the working tree is clean: nothing modified, staged or untracked;
  - `HEAD` is the commit that `main` on GitHub points at;
  - the tag `v<version>`, for the version in `package.json`, points at `HEAD`, both locally and on GitHub;
  - `CHANGELOG.md` has a dated section for that version.
- A failed check lists every condition that does not hold, each with what to do about it, so one run shows everything left to fix.
- `npm publish --dry-run` runs the same check and prints the same findings, but as warnings: it does not stop. A dry run is for looking at what would be published, which is useful before the version is tagged and pushed.
- There is no option to skip the check.
- `RELEASING.md` changes order: the version commit and its tag are pushed before publishing, not after.

Not in this change: publishing from GitHub Actions (#35), creating the GitHub release, and checking whether the version already exists on npm (npm refuses that itself).

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `package-distribution`: a new requirement that publishing is refused unless the release is on a clean, pushed, tagged `main` with a changelog section. The existing "Publishing builds first" requirement is unchanged.

## Impact

- Code: a new script under `scripts/`, run from `prepublishOnly` in `package.json` ahead of `npm test`. Nothing under `src/` changes, and the published package is unaffected (`scripts/` is not packed).
- Tests: a new test file that runs the check against temporary git repositories.
- Docs: `RELEASING.md`.
- No new dependencies: the check uses `git` and Node's standard library.
- The check contacts GitHub once (to read where `main` and the tag point), so publishing needs network access to the remote, which it needs anyway.
