# Design

## Context

See proposal.md for motivation, and the specs for the required behaviour.

Every browser launch goes through one call, `chromium.launch` in `Session.start` (`src/run/session.ts`). Builds (`src/run/run.ts`), the login check and the interactive login (`src/run/login.ts`) all reach it with the loaded `Config`, so a setting on `Config` reaches all three without further plumbing.

A trial on 5 December 2026 replaced that call with an engine chosen by an environment variable and ran the suite (512 tests) unchanged:

| Browser | Passed | Failures |
|---|---|---|
| Firefox (Playwright build) | 510 | An annotation test's list of element positions had one extra entry; a build test hit its own 30 s limit |
| WebKit (Playwright build) | 511 | A badge's white border measured `254,254,254`, not `255,255,255` |
| Microsoft Edge (installed) | 498 | Timeouts under a full parallel run; 2 of 67 when three files ran alone |

Google Chrome was not installed on the trial machine, so the `chrome` name was not run. A session saved in each of Chromium, Firefox and WebKit restored in all three (cookie and local storage, nine combinations). That trial's cookie did not show a case found during implementation: see "A saved session is adjusted for browsers that would drop its cookies" below.

## Goals / Non-Goals

**Goals:**
- One setting that covers Playwright's three browsers, installed Chrome and Edge, and an executable path.
- The same setting for builds and logins, with invalid choices reported before a browser starts.
- The suite runnable on each Playwright browser, so support for Firefox and WebKit is tested, not assumed.

**Non-Goals:**
- A command-line option or environment variable for the browser. No one has asked for a per-run override; the configuration file is where the other build settings live.
- Making images identical across browsers. They differ, and the README says so.
- Making the full suite fast or reliable on installed Edge. The trial's timeouts there are recorded as a risk below.

## Decisions

### One `browser` key: a name, or a mapping with `name` and `executablePath`

```yaml
browser: firefox
```

```yaml
browser:
  name: chromium
  executablePath: /opt/chromium/chrome
```

The name covers both Playwright's browsers and the installed Chrome and Edge releases, so the common cases are one line. Internally the name maps to a Playwright browser type plus an optional channel: `chrome` and the `msedge` names are Chromium with that channel.

*Alternative considered:* separate `engine` and `channel` keys, mirroring Playwright. Rejected: authors would need to know that Chrome is "chromium with channel chrome", and the combinations that make no sense (`firefox` with a channel) would need their own errors.

### A fixed list of names

The accepted names are listed in shotdoc, not passed through to Playwright. A typo or an unsupported browser (`safari`) then fails at validation with the list, before a browser starts. The cost is that a channel Playwright adds later needs a shotdoc release; `executablePath` covers the gap meanwhile.

### `executablePath` is checked when the configuration is loaded

A relative path resolves against the configuration file's directory, as `outDir` and `auth.state` do. A path that is not an existing file fails validation, so the error names the path the author wrote instead of surfacing as a launch failure. Whether the file really is a browser of the stated kind can only be known by launching it; that failure is reported as any other launch failure.

`executablePath` with a Chrome or Edge name is rejected: the two would disagree about which executable to run.

### Error messages by kind of browser

- A Playwright browser that is missing keeps today's message, with the install command always naming the browser (`shotdoc install firefox`, `shotdoc install chromium`).
- An installed Chrome or Edge that is missing gets its own message: the name, where Playwright looked (its error carries the path), and "install it or choose another browser". `shotdoc install` is not suggested, because the point of these names is to use a browser the user manages.

### `shotdoc install` follows the configuration, and reserves one option

With no browser named, install loads the configuration and installs its browser. It has no source document, so it cannot search upward from one as `build` does: it uses `--config <file>` if given, otherwise `shotdoc.config.yaml` in the working directory, otherwise none (Chromium). `loadConfig` is reused, so an invalid configuration fails the same way as for a build.

Every argument still goes to Playwright's installer unchanged, except `--config` and its value, which are removed first. Removing them first matters: install decides whether a browser was named by looking for an argument that does not start with `-`, and the file path would otherwise count as one.

The missing-browser message names the browser (`shotdoc install firefox`) instead of plain `shotdoc install`, for Chromium as well. A build may have found its configuration by searching upward from the document or through `--config`; plain `shotdoc install` in the working directory might not find the same file, and the named form is right wherever it is run.

When the configuration names Chrome or Edge, or gives `executablePath`, install runs nothing, says the browser is not one shotdoc installs, and exits 0. Playwright's installer can install branded Chrome and Edge system-wide, but someone who chose an installed browser is managing it themself; `shotdoc install chrome` remains available by naming it.

*Alternative considered:* a `--` separator between shotdoc's arguments and the installer's. Rejected: it would break `shotdoc install --with-deps`, which the README documents.

*Alternative considered:* no option, only the working directory's configuration. Rejected: `build` and `login` both take `--config`, and a project whose configuration is elsewhere would have to name the browser by hand.

### `Config.browser` always has a value

`loadConfig` fills in `{ name: 'chromium' }` when the key is absent, and resolves `executablePath` to an absolute path. `Session.start` reads it and no caller passes a browser separately. `testConfig` in `test/helpers/run.ts` supplies the same default.

### A saved session is adjusted for browsers that would drop its cookies

Firefox and WebKit save a cookie that was set with no `SameSite` attribute as `sameSite: "None"`. Chromium, and WebKit on Linux, drop a `None` cookie that is not `Secure` when they restore a session, without an error, so a login saved in Firefox or WebKit failed the check in a Chromium build, and one saved in Firefox failed in a WebKit build on Linux (found by CI; WebKit on macOS accepts the cookie). For every build browser except Firefox, such a cookie is restored as `Lax`, which is what a cookie with no attribute means. Firefox restores the cookie as saved, so its copy is left alone. Only the copy in memory is changed; the saved file is not rewritten.

*Alternative considered:* narrowing the requirement to "usually carries over". Rejected: the fix is a few lines and the requirement then holds without qualification for cookies and local storage.

### Testing: the whole suite on each Playwright browser

- `testConfig` reads a test-only environment variable, `SHOTDOC_TEST_BROWSER`, and uses it as the browser name. It exists only in `test/`; shotdoc itself has no such variable.
- CI keeps the current job (Chromium, three Node versions) and adds one job that runs the suite on Firefox and on WebKit, on one Node version.
- A new test file exercises the setting itself whatever the suite's browser: a build in Firefox and in WebKit, `executablePath` pointing at Playwright's own Chromium, the missing-browser messages, and a login saved in one browser used by a build in another. So the default job installs all three browsers.
- The `chrome` and `msedge` names are tested only where that browser is installed, and skipped otherwise. GitHub's Ubuntu runners have Google Chrome, so CI covers `chrome`.

*Alternative considered:* a small cross-browser smoke set only. Rejected for now: the trial shows the full suite nearly passes already, and the three failures are exactly the kind a smoke set would miss.

### The three failing tests are investigated, not loosened by default

Each is traced before anything is changed:
- **Firefox, annotation positions:** find the extra entry. If Firefox really reports an element that drawing added or moved, the code is wrong and is fixed; if the test's list picks up something that is only present in Firefox, the test is corrected.
- **Firefox, build test at 30 s:** the test sets its own limit, shorter than the suite's 60 s. Measure it; raise the limit only if the time is browser start-up and not a hang.
- **WebKit, badge border:** one level out of 255 is antialiasing or colour management. Compare with a tolerance of a few levels if nothing else differs.

## Risks / Trade-offs

- [Firefox or WebKit runs are slower (328 s and 190 s against about 95 s) and may be flaky in CI] → They run in their own job, so a failure there is visible separately from the Chromium job. If it proves unreliable, reduce that job to the new cross-browser test file and record why.
- [Installed Edge timed out under a full parallel run in the trial] → Not addressed here. Real builds run one browser at a time, which the trial did not show to be slow. Raise an issue if a user reports it.
- [Authors switch browser and get different images] → README says images differ between browsers and that a project should choose one and keep it.
- [An installed browser updates itself, so images change without any change to the project] → README notes this for the `chrome` and `msedge` names; Playwright's own browsers change only with the Playwright version.
- [A saved session may not carry everything between browsers: IndexedDB contents, for example, were not part of the trial] → The spec requires the login check to pass, which is what a build depends on; the test covers cookie and local storage. If a site keeps its session somewhere that does not transfer, the check fails and the author logs in again with the new browser.

- [Playwright's installer could gain a `--config` option of its own, which shotdoc would swallow] → It has none today. shotdoc chooses its Playwright version, so this would surface when upgrading; the test that checks arguments are passed on is the place to notice.

## Open Questions

- Whether the Firefox and WebKit job should block merging or only report. It starts as an ordinary required job; this can change without touching the specs.
