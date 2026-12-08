# browser-selection Specification

## Purpose

Defines which browser shotdoc launches for builds and logins, how a project names that browser in its configuration, and what shotdoc reports when the choice is invalid or the browser is not there.

## Requirements

### Requirement: Browser setting
The configuration file MAY contain `browser`: either a browser name, or a mapping with `name` and `executablePath`, both optional. Without `browser`, or without a name, the name SHALL be `chromium`.

#### Scenario: No browser setting
- **WHEN** the configuration has no `browser` key
- **THEN** the build uses Chromium, as it did before this setting existed

#### Scenario: Name given directly
- **WHEN** the configuration has `browser: firefox`
- **THEN** the setting is accepted and means the same as `browser: {name: firefox}`

### Requirement: Browser names
A browser name SHALL be one of `chromium`, `firefox`, `webkit`, `chrome`, `chrome-beta`, `chrome-dev`, `chrome-canary`, `msedge`, `msedge-beta`, `msedge-dev` or `msedge-canary`. Any other name, an unknown key in the `browser` mapping, or a malformed value SHALL fail validation before any browser is launched, and the message for a name SHALL list the names.

#### Scenario: Unknown name
- **WHEN** the configuration has `browser: safari`
- **THEN** the build fails before launching a browser, names `safari`, and lists the names it accepts

#### Scenario: Unknown key in the mapping
- **WHEN** the configuration has `browser: {name: firefox, channel: beta}`
- **THEN** the build fails before launching a browser and names the key `channel`

### Requirement: Builds and logins use the configured browser
`shotdoc build` and `shotdoc login` SHALL launch the configured browser. `chromium`, `firefox` and `webkit` SHALL be the builds that Playwright installs. The other names SHALL be the Google Chrome or Microsoft Edge release of that name already installed on the machine.

#### Scenario: Build with Firefox
- **WHEN** the configuration has `browser: firefox` and a document takes a screenshot
- **THEN** the page is loaded in Firefox and the image is written as for any build

#### Scenario: Build with WebKit
- **WHEN** the configuration has `browser: webkit` and a document takes a screenshot
- **THEN** the page is loaded in WebKit and the image is written as for any build

#### Scenario: Build with an installed browser
- **WHEN** the configuration has `browser: chrome` and Google Chrome is installed
- **THEN** the build runs in that Google Chrome, and no browser download is needed

#### Scenario: Login uses the same setting
- **WHEN** the configuration has `browser: firefox` and `shotdoc login` is run
- **THEN** the visible browser that opens is Firefox

### Requirement: Browser executable by path
When `browser.executablePath` is given, shotdoc SHALL launch that file as a browser of the kind `name` says. A relative path SHALL resolve against the directory holding the configuration file. A path that is not an existing file SHALL fail validation before any browser is launched, naming the path. `executablePath` together with a Chrome or Edge name SHALL fail validation, because such a name already says which executable to use.

#### Scenario: Chromium at a given path
- **WHEN** the configuration has `browser: {executablePath: /opt/chromium/chrome}` and that file is a Chromium browser
- **THEN** the build runs in that browser

#### Scenario: Path that does not exist
- **WHEN** `browser.executablePath` names a file that does not exist
- **THEN** the build fails before launching a browser and the message names the path

#### Scenario: Path with an installed-browser name
- **WHEN** the configuration has `browser: {name: chrome, executablePath: /some/path}`
- **THEN** the build fails before launching a browser and says to use `executablePath` with `chromium`, `firefox` or `webkit`

### Requirement: Installed browser not found
When the configured browser is a Chrome or Edge release and it is not installed, shotdoc SHALL stop with an error that names the browser and the location where it looked, and says to install that browser or choose another in the configuration. It SHALL NOT tell the user to run `shotdoc install`, and SHALL NOT write any output.

#### Scenario: Chrome not installed
- **WHEN** the configuration has `browser: chrome`, Google Chrome is not installed, and `shotdoc build` is run
- **THEN** it exits non-zero, writes no output, and the error names `chrome` and the location it looked in

### Requirement: Saved login does not depend on the browser
A session saved by `shotdoc login` SHALL be accepted by a build whichever browser is configured for that build, including a browser other than the one the login used.

#### Scenario: Login in one browser, build in another
- **WHEN** a login is saved with `browser: chromium`, the configuration is changed to `browser: firefox`, and a build is run
- **THEN** the login check passes and the build's screenshots show the logged-in pages
