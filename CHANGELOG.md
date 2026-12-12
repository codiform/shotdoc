# Changelog

All notable changes to shotdoc are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). While shotdoc is below 1.0, a minor version may change or break things.

## [Unreleased]

### Added

- Named targets: define a target once in the front matter under `shotdoc.targets` and use it in every block with `{named: ...}`, including in a screenshot's `target`, `include`, `hide`, `mask` and `annotate`, and in `shotdoc.defaults`. Definitions may use other names. An unknown name, a cycle among names, or a bare string that is the same as a name fails validation before a browser starts. ([#33](https://github.com/codiform/shotdoc/issues/33))
- `within` on any target mapping looks for the element only inside the elements another target matches, such as `{label: Amount, within: "form.payment"}`. The `within` target may match several elements as long as the result is one. ([#12](https://github.com/codiform/shotdoc/issues/12), in part)
- `{selector: ...}` is a selector written as a mapping, so it can take `within`.
- The login check's `visible` target can use `within`. It cannot use named targets, which belong to a document.

## [0.2.0] - 2026-12-08

Browser selection and installation improvements.

### Added

- A `browser` setting in `shotdoc.config.yaml` chooses the browser for builds and logins: `chromium` (still the default), `firefox` or `webkit`; an installed `chrome` or `msedge`, or one of their beta, dev and canary releases; or any browser executable with `executablePath`. ([#31](https://github.com/codiform/shotdoc/issues/31))
- `shotdoc install` installs the browser the configuration chooses when none is named, and takes `--config <file>`. It installs nothing for Chrome, Edge or an executable path, which you manage yourself.
- A login saved with one browser is accepted by a build that uses another.

### Changed

- The missing-browser message gives the install command for the browser by name, such as `shotdoc install firefox`. A missing Chrome or Edge has its own message, which says where shotdoc looked.

## [0.1.2] - 2026-11-29

### Added

- `trim` on a `screenshot` cuts space off the sides of the target, in CSS pixels or as a percentage. ([#32](https://github.com/codiform/shotdoc/issues/32))

### Fixed

- A screenshot of the whole viewport taken straight after `goto` could fail with `Unable to capture screenshot`. It now waits until the page has drawn. ([#37](https://github.com/codiform/shotdoc/issues/37))

## [0.1.1] - 2026-11-27

### Added

- `shotdoc install` installs the browser with the Playwright that shotdoc itself uses, so the build always matches. Its arguments go to Playwright's installer. ([#30](https://github.com/codiform/shotdoc/issues/30))

### Changed

- The missing-browser message names the Playwright version and the location it looked in, explains that a browser installed by a different Playwright version does not count, and says to run `shotdoc install`.

## [0.1.0] - 2026-11-25

The first release on npm.

### Added

- `shotdoc build <file.md>` runs the fenced `shotdoc` blocks in a Markdown file in one browser session and writes the built Markdown with its screenshots.
- Steps: `goto`, `click`, `dblclick`, `hover`, `unhover`, `fill`, `press`, `wait` and `screenshot`.
- Screenshots of the viewport or of a target, with `include`, `padding` and `alt`. Capture waits for the target to be visible and still, and a blank image fails the build.
- `hide` and `mask` leave elements out of a screenshot.
- `annotate` draws highlights, arrows and numbered badges on a screenshot.
- Defaults for every screenshot in a document, set in its front matter under `shotdoc.defaults`.
- `shotdoc.config.yaml` with `baseUrl`, `outDir`, `viewport` and `deviceScaleFactor`, found from the source file's directory upward or named with `--config`.
- `shotdoc login` saves a login done by hand, for documenting an app behind a login. A build checks the saved login first and exits with status 3 when it is missing or no longer valid.

[Unreleased]: https://github.com/codiform/shotdoc/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/codiform/shotdoc/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/codiform/shotdoc/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/codiform/shotdoc/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/codiform/shotdoc/releases/tag/v0.1.0
