# Proposal

## Why

shotdoc always launches the Chromium that Playwright downloads. A project cannot build with Firefox or WebKit, and a machine that already has Chrome or Edge must still download another browser (issue #31). Playwright drives all of these, and a trial run of the test suite on Firefox and WebKit passed all but three of 512 tests, so nothing in shotdoc needs Chromium.

## What Changes

- A `browser` setting in `shotdoc.config.yaml` chooses what `shotdoc build` and `shotdoc login` launch:
  - one of Playwright's own browsers: `chromium` (the default, as today), `firefox` or `webkit`;
  - a browser already installed on the machine: `chrome`, `msedge`, or one of their beta, dev and canary releases;
  - any browser executable, by path, with `executablePath`.
- An unknown browser name, a missing executable, or a path combined with an installed-browser name fails before any browser is launched.
- The missing-browser message names the configured browser and the exact install command for it (`shotdoc install firefox`). For a browser the user installs themself (`chrome`, `msedge`), it says where shotdoc looked and does not suggest `shotdoc install`.
- `shotdoc install` with no browser named installs the configured browser. It reads `--config <file>`, otherwise `shotdoc.config.yaml` in the current directory, and still installs Chromium when there is no configuration. Its other arguments go to Playwright's installer as before. When the configured browser is one the user manages (`chrome`, `msedge`, an executable path), it installs nothing and says so.
- A saved login keeps working when the configured browser changes: a session saved with one browser is accepted by a build that uses another.
- The README says that images differ between browsers, so a project should choose one and keep it.
- The test suite can be run against any of the three Playwright browsers, and CI does so.

Not in this change: a command-line option or environment variable for the browser, and changing the default browser.

## Capabilities

### New Capabilities
- `browser-selection`: which browser shotdoc launches for builds and logins, how it is named in the configuration, and what happens when the choice is invalid or the browser is absent.

### Modified Capabilities
- `doc-build`: the "Minimal configuration" requirement lists the new `browser` key.
- `browser-install`: the "Missing browser message" requirement names the configured browser in the install command it gives; the "Install command" requirement reserves `--config`; new requirements make `shotdoc install` follow the configuration.

## Impact

- Code: `src/config.ts` (new key), `src/run/session.ts` (launch and its error messages), `src/install.ts` and `src/cli.ts` (install reads the configuration; usage text). `src/login.ts`, `src/run/login.ts` and `src/run/run.ts` already start the browser through `Session.start` with the configuration, so they follow without change.
- Tests: a new cross-browser test file; three existing tests that failed on Firefox or WebKit in the trial are investigated and corrected; a test-only environment variable selects the browser for the whole suite.
- CI: installs Firefox and WebKit as well as Chromium, and gains a job that runs the suite on each.
- Docs: `README.md` (configuration and a browser section), `CONTRIBUTING.md` (browsers needed for the tests).
- No new dependencies: `playwright` already includes all three browser drivers.
- Compatibility: no change for existing projects, which have no `browser` key and keep Chromium.
