# Design

## Context

See proposal.md for motivation.

`package.json` has `"prepublishOnly": "npm test"`. npm runs that script for `npm publish`, including `npm publish --dry-run`, and not for `npm pack` or `npm install`. `main` on GitHub is not protected, so the version commit that `npm version` creates can be pushed directly, with its tag. The three existing tags (`v0.1.0` to `v0.1.2`) are annotated tags, which is what `npm version` creates. `CHANGELOG.md` follows Keep a Changelog, with headings such as `## [0.1.2] - 2026-11-29`.

Checked on npm 11.19.1: during `npm publish --dry-run`, the `prepublishOnly` script sees `npm_config_dry_run=true` in its environment.

## Goals / Non-Goals

**Goals:**
- A real publish cannot happen from a state that is not on GitHub, tagged and described in the changelog.
- One run reports everything that is wrong.
- The check itself is tested, without touching the real repository or the network.

**Non-Goals:**
- Protecting against someone who edits `package.json` to remove the check, or who runs `npm publish --ignore-scripts`. The guard is against mistakes, not intent. `--ignore-scripts` also skips the build, so it does not produce a usable package by accident.
- Checking the changelog's content, its links, or that `Unreleased` is empty.
- Supporting a publish from GitHub Actions. A workflow triggered by a tag checks out a detached `HEAD`, which the branch condition would refuse. #35 will decide whether to teach the check about that or to replace it there.

## Decisions

### A Node script run from `prepublishOnly`, before the tests

`prepublishOnly` becomes `node scripts/check-release.mjs && npm test`. The check runs first because it takes about a second and the tests take minutes; there is no reason to wait for the tests to learn the tag is missing. The script is plain `.mjs`, like the two scripts already in `scripts/`, so it needs no build.

*Alternative considered:* a shell script. Rejected: the other scripts are Node, and the changelog and `package.json` checks are easier there.

### One read of the remote with `git ls-remote`

The script runs `git ls-remote --heads --tags origin` once and picks out two refs. That gives the commit `main` points at on GitHub and, for an annotated tag, the commit the tag points at (the `^{}` line; a lightweight tag has only the plain line). Both are compared with `git rev-parse HEAD`.

*Alternative considered:* `git fetch` and then comparing with `origin/main`. Rejected: it changes the local repository as a side effect of a check, and still needs a second call for the tag.

Local state comes from `git symbolic-ref --short -q HEAD` (branch; empty for a detached `HEAD`), `git status --porcelain` (clean tree, which includes untracked files and respects `.gitignore`), and `git rev-parse -q --verify refs/tags/v<version>^{commit}` (the local tag's commit).

### Findings are collected, then reported together

Each condition is checked independently and adds a line to a list when it fails: what is wrong, then what to do (`push it with: git push origin main --follow-tags`). The script prints the list and exits 1 if it is not empty. Conditions that depend on the remote are reported as one finding ("could not reach origin") when `ls-remote` fails, instead of as three misleading ones.

### The logic is separated from the git calls so it can be tested

The script exports a function that takes the directory to check and returns the list of findings, and only runs it against the repository when executed directly. Tests create a temporary repository with a second bare repository as its `origin`, arrange each state (wrong branch, untracked file, unpushed commit, missing tag, tag elsewhere, tag not pushed, no changelog section, unreachable remote), and assert on the findings. No test touches the real repository's state or the network.

### A dry run warns and exits 0

When `npm_config_dry_run` is `true`, the script prints the same findings under a line saying a real publish would stop for them, and exits 0. `RELEASING.md` uses the dry run to look at the file list and the version, which is worth doing before the tag is pushed; failing there would force the irreversible-looking steps (tag, push) before the harmless one.

*Alternative considered:* hold a dry run to the same rules. Rejected for the reason above. The cost is that a dry run's exit status says nothing about readiness; its output does.

### No skip option

Nothing in the script reads an override. If a publish must go out from an unusual state, the honest route is to edit the script in a commit, which is visible. This matches the issue's note that any bypass should be explicit and noisy.

### `RELEASING.md` order

1. Checks, as today.
2. Changelog: rename `Unreleased`, add a new one, update links; commit.
3. `npm version <patch|minor>`: version commit and tag.
4. `npm publish --dry-run` (optional look; warns about the unpushed commit and tag).
5. `git push origin main --follow-tags`.
6. `npm publish`: the check, the tests, the build, the upload.
7. GitHub release from the changelog section; check the npm page.

The file's paragraphs about the first release and about tagging by hand after a pull request are removed or reduced, since the check now defines the required state: the tag must be on the commit being published.

## Risks / Trade-offs

- [The tag is pushed before the publish, so a publish that then fails (a failing test, a wrong one-time password) leaves a tag on GitHub with no npm version] → The tag is still correct: fix forward and publish the same commit if the failure was not in the code, or release the next patch version if it was. `RELEASING.md` says this.
- [npm could stop setting `npm_config_dry_run` for scripts] → A dry run would then fail on an untagged version instead of warning: loud, not silent, and it fails in the safe direction. A test covers the variable's effect on the script, not npm's behaviour.
- [A changelog heading in another form, such as `## 0.2.0`, is not recognised] → The message quotes the heading it looked for.
- [`origin` is assumed to be GitHub's `codiform/shotdoc`] → True for this repository; the script does not check the URL. A fork publishing under another name is not a case this project supports.
