# Tasks

## 1. The check

- [x] 1.1 Add `scripts/check-release.mjs` exporting a function that takes a repository directory and returns a list of findings, covering the local conditions: branch is `main`, working tree clean, a tag `v<version>` exists and points at `HEAD`, and `CHANGELOG.md` has `## [<version>] - <date>`; verify with a new `test/release-check.test.ts` that builds a temporary repository for each failing state and for the passing state
- [x] 1.2 Add the remote conditions from one `git ls-remote origin`: `HEAD` is the commit `main` points at on `origin`, and the tag on `origin` points at the same commit (annotated and lightweight tags both handled); an unreachable remote is one finding; verify with tests that use a bare temporary repository as `origin`, covering an unpushed commit, an unpushed tag, a lightweight tag, and an `origin` whose path does not exist
- [x] 1.3 Give each finding the action that corrects it, and report all findings together; verify with a test that arranges three problems at once and asserts all three lines are present
- [x] 1.4 Make the script, when run directly, print the findings and exit 1, or exit 0 silently when there are none; with `npm_config_dry_run=true`, print them as warnings that a real publish would stop for and exit 0; verify with tests that run the script as a process in a temporary repository, with and without the variable

## 2. Wiring and docs

- [x] 2.1 Change `prepublishOnly` in `package.json` to run the check before `npm test`; verify that `npm publish --dry-run` in the real repository prints the check's warnings (the current version's commit is not the tagged one) and still lists the package files, and that `test/package.test.ts` still passes
- [x] 2.2 Rewrite the order of steps in `RELEASING.md`: changelog, `npm version`, optional dry run, push with tags, publish, GitHub release; say what the check requires and what to do when a publish fails after the tag is pushed; verify by reading the steps against the check's five conditions

## 3. Integration

- [x] 3.1 Run `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run smoke:package`; verify all pass
- [x] 3.2 Run `openspec validate guard-publish --strict`; verify it reports the change valid, and walk each scenario in the delta spec to confirm a test covers it

## Workflow follow-up

- The first real use is the 0.2.0 release: note there whether the messages were clear.
- Archive the change after review.
- Close issue #41 when the pull request merges.
