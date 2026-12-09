# package-distribution Specification

## Purpose

Defines what the published shotdoc package contains, that an installed copy runs, what it declares about itself (license, repository, Node versions), and that publishing cannot ship stale or unintended files.

## Requirements

### Requirement: Package contents
The published package SHALL contain only the compiled output (`dist/`), `README.md`, `package.json` and `LICENSE`. It SHALL NOT contain source, tests, examples, OpenSpec files, saved sessions, or build output of any example.

#### Scenario: Only the intended files
- **WHEN** the package is packed
- **THEN** every file in it is under `dist/` or is `README.md`, `package.json` or `LICENSE`

#### Scenario: Saved session never packed
- **WHEN** a `.shotdoc/` directory with a saved session exists in the project
- **THEN** the packed package does not contain it

### Requirement: Installed package runs
A package installed from the packed tarball into an empty project SHALL provide a `shotdoc` command that prints its usage, reports an invalid document with a non-zero exit status, and builds a document that drives a local page, writing the built Markdown and its screenshots.

#### Scenario: Usage
- **WHEN** `shotdoc --help` is run from the installed package
- **THEN** it prints the usage and exits with status 0

#### Scenario: Invalid document
- **WHEN** the installed `shotdoc build` is given a document with an unknown step
- **THEN** it exits non-zero and names the step

#### Scenario: Build
- **WHEN** the installed `shotdoc build` is given a document that visits a local page and takes a screenshot
- **THEN** the built Markdown and the screenshot are written

### Requirement: Package metadata
The package SHALL be named `shotdoc`, SHALL declare the MIT license and include a `LICENSE` file naming Codiform as the copyright holder, and SHALL declare its repository, homepage and issue tracker. Its version SHALL be below 1.0.0 until the project calls it stable, and the README SHALL say that the release is early and that minor versions may break.

#### Scenario: License declared
- **WHEN** the package is packed
- **THEN** `package.json` declares `MIT` and `LICENSE` is in the package

#### Scenario: Status stated
- **WHEN** a reader opens the README at its top
- **THEN** it says the release is early and not yet stable

### Requirement: Supported Node versions
The package SHALL declare Node 22 or later and SHALL be tested on Node 22, 24 and 26. The README SHALL state the required Node version and that the Chromium browser used by Playwright must be installed separately, with the command that installs it, `shotdoc install`.

#### Scenario: Declared floor
- **WHEN** the package is packed
- **THEN** `package.json` declares an `engines` Node range of `>=22`

#### Scenario: README prerequisites
- **WHEN** a reader opens the README's installation instructions
- **THEN** they list Node 22 or later and `shotdoc install`

### Requirement: Publishing builds first
Packing or publishing the package SHALL first compile the source, and publishing SHALL also run the tests, so a stale or untested build cannot be published.

#### Scenario: Pack compiles
- **WHEN** the package is packed after the source changed
- **THEN** the packed `dist/` reflects the changed source

#### Scenario: Publish runs the tests
- **WHEN** a publish is attempted and a test fails
- **THEN** the publish stops before anything is uploaded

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
