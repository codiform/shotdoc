# Tasks

## 1. Configuration

- [x] 1.1 Add `browser` to `Config` and `loadConfig` in `src/config.ts`: a name or a mapping with `name` and `executablePath`, default `{ name: 'chromium' }`, the fixed list of names, a relative path resolved against the configuration file's directory; verify with new cases in `test/config.test.ts` for the default, the string form, the mapping form and path resolution
- [x] 1.2 Reject an unknown name (listing the names), an unknown key in the mapping, a malformed value, a path that is not an existing file, and `executablePath` with a Chrome or Edge name; verify each message with a case in `test/config.test.ts`
- [x] 1.3 Give `testConfig` in `test/helpers/run.ts` the default browser so every existing caller still type-checks; verify `npm run typecheck` passes and the existing suite still passes on Chromium
- [x] 1.4 Document `browser` in the README's configuration section, with the list of names and one `executablePath` example; verify `test/readme.test.ts` still passes

## 2. Launching the configured browser

- [x] 2.1 Make `Session.start` in `src/run/session.ts` launch the configured browser: the Playwright browser type for the name, the channel for Chrome and Edge names, and `executablePath` when given; verify with a new `test/run/browser.test.ts` that builds one screenshot in Firefox and one in WebKit, and one through `executablePath` set to Playwright's own Chromium executable
- [x] 2.2 Name the browser in the missing-browser message's install command (`shotdoc install` for Chromium, `shotdoc install <name>` otherwise); verify by extending the existing missing-browser test with a Firefox case
- [x] 2.3 Add the message for an installed Chrome or Edge that is not found (name, where it looked, install it or choose another; no `shotdoc install`); verify with a test that feeds the launch error through the message function, and with a `chrome` build test that runs only when Google Chrome is installed
- [x] 2.4 Confirm `shotdoc login` follows the setting: verify with a test in `test/login/` that runs the login flow headless with `browser: firefox` and saves a session
- [x] 2.5 Add the cross-browser login test: save a session with Chromium, build with Firefox against the login fixture, and verify the check passes and the screenshot shows the logged-in view
- [x] 2.6 Add a "Browsers" section to the README: the three kinds of choice, that `shotdoc install <name>` installs a Playwright browser, that images differ between browsers so a project should keep to one, and that installed Chrome and Edge update on their own; verify the section's configuration examples load with `loadConfig` in `test/readme.test.ts`
- [x] 2.7 Restore a saved cookie that is `SameSite=None` and not `Secure` as `Lax` when the build browser is Chromium, Chrome or Edge, leaving the saved file as it is; verify by adding WebKit-to-Chromium and Firefox-to-Chromium to the cross-browser login test

## 3. Install follows the configuration

- [x] 3.1 Make `shotdoc install` take `--config <file>` and `--config=<file>` out of its arguments before deciding whether a browser was named and before passing the rest on; verify with tests in `test/cli.test.ts` using `--dry-run` that `--config` and its value do not reach the installer and that a missing file exits non-zero naming the path
- [x] 3.2 With no browser named, load the configuration (`--config`, otherwise `shotdoc.config.yaml` in the working directory, otherwise none) and install its browser; verify with `--dry-run` tests for a configured `firefox`, for no configuration (Chromium), and for a named browser overriding the configuration
- [x] 3.3 When the configured browser is a Chrome or Edge release or has `executablePath`, run no installer, print that it is not one shotdoc installs, and exit 0; verify with a test for each
- [x] 3.4 Update the usage text in `src/cli.ts` and the README's install paragraph for `--config` and the configured browser; verify `test/readme.test.ts` passes and `shotdoc --help` shows the new usage line

## 4. The suite on every Playwright browser

- [x] 4.1 Make `testConfig` read `SHOTDOC_TEST_BROWSER` as the browser name; verify `SHOTDOC_TEST_BROWSER=firefox npm test` launches Firefox (the run's failures, if any, are the known ones from design.md)
- [x] 4.2 Trace the Firefox annotation failure ("drawing moves no element, adds no scroll and takes no pointer events") to the extra entry and fix the code or the test accordingly; verify the test passes on Firefox and still passes on Chromium, and record which it was in the commit message
- [x] 4.3 Measure "previous output survives a failed rebuild" on Firefox and fix its time limit or the cause of the delay; verify it passes on Firefox three times in a row
- [x] 4.4 Resolve the WebKit badge-border difference (`254` against `255`); verify the test passes on WebKit and still fails on Chromium when the border colour is deliberately changed
- [x] 4.5 Run the full suite on Firefox and on WebKit; verify both report no failures

## 5. CI and contributor docs

- [x] 5.1 Install Firefox and WebKit as well as Chromium in the existing CI job, and add a job that runs `npm test` with `SHOTDOC_TEST_BROWSER` set to `firefox` and to `webkit` on one Node version; verify the workflow file parses (`gh workflow view` after push, or an action linter if one is available) and note in the pull request that the new job's first run is the real check
- [x] 5.2 Update `CONTRIBUTING.md`: the browsers the tests need and how to run the suite on another browser; verify the install command in it runs as written with `--dry-run`

## 6. Integration

- [x] 6.1 Run `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run smoke:package`; verify all pass
- [x] 6.2 Run `openspec validate choose-browser`; verify it reports the change valid, and walk each scenario in the three delta specs to confirm a test or a recorded manual check covers it

## Workflow follow-up

- Check the Firefox and WebKit CI job on the pull request, since it cannot be run locally in the same environment.
- Archive the change after review.
- Close issue #31 when the pull request merges.
