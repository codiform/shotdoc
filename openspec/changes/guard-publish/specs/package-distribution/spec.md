# Spec Delta

## ADDED Requirements

### Requirement: Publishing is refused unless the release is in order
Publishing the package SHALL first check the state of the repository, before the tests run, and SHALL stop without uploading anything unless the current branch is `main`, the working tree is clean, `HEAD` is the commit `main` points at on `origin`, the tag `v<version>` for the version in `package.json` points at `HEAD` locally and on `origin`, and `CHANGELOG.md` has a section headed `## [<version>] - <date>`. There SHALL be no option that skips the check.

#### Scenario: Release in order
- **WHEN** a publish is attempted on a clean `main` that matches `origin`, with the version's tag on `HEAD` and on `origin`, and a changelog section for the version
- **THEN** the check passes and the publish goes on to the tests

#### Scenario: Wrong branch
- **WHEN** a publish is attempted on a branch other than `main`
- **THEN** the publish stops before the tests and the message names the current branch and says to publish from `main`

#### Scenario: Uncommitted or untracked files
- **WHEN** a publish is attempted with a modified, staged or untracked file in the working tree
- **THEN** the publish stops and the message says the working tree is not clean

#### Scenario: Commits not on GitHub
- **WHEN** a publish is attempted and `HEAD` is not the commit that `main` points at on `origin`
- **THEN** the publish stops and the message says `main` and `origin` differ

#### Scenario: Version not tagged
- **WHEN** a publish is attempted for version 0.2.0 and there is no tag `v0.2.0`
- **THEN** the publish stops and the message names the missing tag `v0.2.0`

#### Scenario: Tag on another commit
- **WHEN** the tag `v0.2.0` exists but points at a commit other than `HEAD`
- **THEN** the publish stops and the message says the tag is not on the commit being published

#### Scenario: Tag not pushed
- **WHEN** the tag `v0.2.0` points at `HEAD` locally but is not on `origin`
- **THEN** the publish stops and the message says to push the tag

#### Scenario: Changes still under Unreleased
- **WHEN** a publish is attempted for version 0.2.0 and `CHANGELOG.md` has no `## [0.2.0] - <date>` section
- **THEN** the publish stops and the message says the changelog has no section for 0.2.0

### Requirement: A refused publish says everything that is wrong
When the check fails it SHALL exit non-zero and list every condition that does not hold, each with the action that corrects it. When `origin` cannot be reached, the check SHALL fail and say so.

#### Scenario: Every problem is listed
- **WHEN** a publish is attempted on another branch, with an untracked file, and no tag for the version
- **THEN** the message lists all three problems in one run

#### Scenario: Remote unreachable
- **WHEN** a publish is attempted and `origin` cannot be reached
- **THEN** the publish stops and the message says the remote could not be checked

### Requirement: A dry run reports but does not stop
`npm publish --dry-run` SHALL run the same check and print the same findings, marked as warnings that would stop a real publish, and SHALL NOT fail because of them.

#### Scenario: Dry run before the version is tagged
- **WHEN** `npm publish --dry-run` is run on a clean `main` whose version has no tag yet
- **THEN** it warns that the tag is missing, says a real publish would stop, and goes on to list the files that would be published

#### Scenario: Dry run with nothing wrong
- **WHEN** `npm publish --dry-run` is run and every condition holds
- **THEN** it prints no warning from the check
