import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { type BrowserChoice, CONFIG_FILE, findConfig, isInstalledBrowser, loadConfig } from './config.js';
import { ShotdocError } from './errors.js';

const require = createRequire(import.meta.url);

/**
 * The Playwright this copy of shotdoc loads: its version, and the installer it ships. Resolved from
 * shotdoc's own location, not the current directory, so it is the copy that will later launch the browser.
 */
export function playwrightInfo(): { version: string; installer: string } {
  const pkgPath = require.resolve('playwright/package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string; bin?: string | Record<string, string> };
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.playwright;
  if (!bin) {
    throw new ShotdocError(`could not find the installer that comes with Playwright ${pkg.version}`);
  }
  return { version: pkg.version, installer: join(dirname(pkgPath), bin) };
}

/** Splits `--config <file>` (or `--config=<file>`) from the arguments meant for Playwright's installer. */
export function splitInstallArgs(args: string[]): { config?: string; rest: string[] } | string {
  let config: string | undefined;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string;
    if (arg !== '--config' && !arg.startsWith('--config=')) {
      rest.push(arg);
      continue;
    }
    if (config !== undefined) {
      return '--config was given more than once';
    }
    const value = arg === '--config' ? args[++i] : arg.slice('--config='.length);
    // An option in the value's place means the path was left out: taking `--dry-run` as the path would
    // turn a dry run into a real install. A path that does start with `-` can be given as `--config=<file>`.
    if (!value || (arg === '--config' && value.startsWith('-'))) {
      return '--config needs a file path';
    }
    config = value;
  }
  return { ...(config === undefined ? {} : { config }), rest };
}

const INSTALLED_NAMES: Record<string, string> = { chrome: 'Google Chrome', msedge: 'Microsoft Edge' };

/** "Google Chrome Beta" for `chrome-beta`. */
function displayName(name: string): string {
  const [product, release] = name.split('-') as [string, string | undefined];
  const title = INSTALLED_NAMES[product] ?? product;
  return release ? `${title} ${release[0]?.toUpperCase()}${release.slice(1)}` : title;
}

/**
 * The browser `shotdoc install` installs when none is named: the configuration's (the file given with
 * `--config`, otherwise `shotdoc.config.yaml` in the working directory), or Chromium without one. There is no
 * source document here, so unlike a build it does not search parent directories.
 */
function configuredBrowser(cwd: string, explicit: string | undefined): BrowserChoice {
  const inCwd = join(cwd, CONFIG_FILE);
  const file = explicit !== undefined ? findConfig(CONFIG_FILE, cwd, explicit) : existsSync(inCwd) ? inCwd : undefined;
  return loadConfig(file, cwd).browser;
}

/**
 * Runs Playwright's installer (`playwright install ...`) from the Playwright shotdoc itself uses, so the
 * browser installed is the one shotdoc will launch. Arguments go to the installer unchanged. When they name no
 * browser, the configured one is installed (see `configuredBrowser`); a configured Chrome, Edge or executable
 * path is the user's to manage, so nothing is installed. Resolves to the exit status.
 */
export async function install(args: string[], opts: { config?: string; cwd?: string } = {}): Promise<number> {
  const namesBrowser = args.some((a) => !a.startsWith('-'));
  const installerArgs = ['install', ...args];
  if (!namesBrowser) {
    const browser = configuredBrowser(opts.cwd ?? process.cwd(), opts.config);
    if (browser.executablePath !== undefined) {
      console.log(
        `The configured browser is the executable at ${browser.executablePath}, not one shotdoc installs: nothing to do.`,
      );
      return 0;
    }
    if (isInstalledBrowser(browser.name)) {
      console.log(
        `The configured browser, ${displayName(browser.name)} (\`${browser.name}\`), is one you install yourself, not one shotdoc installs: nothing to do.`,
      );
      return 0;
    }
    installerArgs.push(browser.name);
  }
  const { installer } = playwrightInfo();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [installer, ...installerArgs], { stdio: 'inherit' });
    child.on('error', (e) => reject(new ShotdocError(`could not run Playwright's installer: ${e.message}`)));
    child.on('close', (code) => resolve(code ?? 1));
  });
}
