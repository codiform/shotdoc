# browser-install Specification

## Purpose

Defines how a user installs the browser shotdoc drives, so that it always matches the Playwright version shotdoc itself uses, and what shotdoc reports when the browser it needs is not there.

## Requirements

### Requirement: Install command
`shotdoc install` SHALL install the browser that this copy of shotdoc needs, using the Playwright it loads, whatever directory it is run from. It SHALL accept further arguments and pass them to Playwright's installer unchanged, except `--config`, which it reads itself. It SHALL exit with the installer's status, and with a non-zero status when the installer cannot be run. It SHALL work without a document or configuration file.

#### Scenario: Installs for this shotdoc
- **WHEN** `shotdoc install` is run in a directory that has its own, different Playwright
- **THEN** the browser installed is the one this shotdoc's Playwright expects, not the one the other Playwright expects

#### Scenario: Arguments are passed on
- **WHEN** `shotdoc install --dry-run chromium` is run
- **THEN** it lists what would be installed and where, downloads nothing, and exits with status 0

#### Scenario: Failure is reported
- **WHEN** the installer exits non-zero
- **THEN** `shotdoc install` exits non-zero too

#### Scenario: --config is not passed on
- **WHEN** `shotdoc install --config docs/shotdoc.config.yaml --dry-run` is run
- **THEN** the installer receives `--dry-run` and neither `--config` nor the file path

### Requirement: Missing browser message
When the browser needed to build or log in is one that Playwright installs (`chromium`, `firefox` or `webkit`) and it is not installed, shotdoc SHALL stop with an error that says the browser is missing, names the location where it looked and the Playwright version it expects, says that a browser installed by a different Playwright version does not count, and gives the command that installs it by name: `shotdoc install <name>`, for Chromium too, so that the command does not depend on which configuration `shotdoc install` would find where it is run. It SHALL not write any output.

#### Scenario: Browser missing
- **WHEN** `shotdoc build` is run and the browser is not installed
- **THEN** it exits non-zero, writes no output, and the error names the missing location, the Playwright version, and `shotdoc install chromium`

#### Scenario: Configured browser missing
- **WHEN** the configuration has `browser: firefox`, Firefox is not installed, and `shotdoc build` is run
- **THEN** it exits non-zero, writes no output, and the error gives the command `shotdoc install firefox`

#### Scenario: Other launch failures unchanged
- **WHEN** the browser is installed but cannot start for another reason
- **THEN** the error reports the reason as before and does not tell the user to install the browser

### Requirement: Install follows the configuration
When no browser is named, `shotdoc install` SHALL install the browser the configuration chooses. The configuration SHALL be the file given with `--config`, otherwise `shotdoc.config.yaml` in the working directory, otherwise none, which means Chromium. A browser named on the command line SHALL be installed whatever the configuration says. A configuration that is missing or not valid SHALL fail before the installer runs.

#### Scenario: Configured browser is installed
- **WHEN** `shotdoc.config.yaml` in the working directory has `browser: firefox` and `shotdoc install` is run
- **THEN** Firefox is installed and Chromium is not

#### Scenario: Configuration named with --config
- **WHEN** `shotdoc install --config docs/shotdoc.config.yaml` is run and that file has `browser: webkit`
- **THEN** WebKit is installed

#### Scenario: No configuration
- **WHEN** `shotdoc install` is run where there is no `shotdoc.config.yaml`
- **THEN** Chromium is installed, as before

#### Scenario: A named browser wins
- **WHEN** the configuration has `browser: firefox` and `shotdoc install webkit` is run
- **THEN** WebKit is installed and Firefox is not

#### Scenario: Configuration file not found
- **WHEN** `shotdoc install --config missing.yaml` is run
- **THEN** it exits non-zero, names the path, and installs nothing

### Requirement: Nothing to install for a browser the user manages
When no browser is named and the configuration chooses a Chrome or Edge release, or gives `browser.executablePath`, `shotdoc install` SHALL NOT run the installer. It SHALL say that the configured browser is not one shotdoc installs, name it, and exit with status 0.

#### Scenario: Configured for installed Chrome
- **WHEN** the configuration has `browser: chrome` and `shotdoc install` is run
- **THEN** nothing is downloaded, the output says Google Chrome is not installed by shotdoc, and the exit status is 0

#### Scenario: Configured with an executable path
- **WHEN** the configuration has `browser.executablePath` and `shotdoc install` is run
- **THEN** nothing is downloaded and the output names the path
