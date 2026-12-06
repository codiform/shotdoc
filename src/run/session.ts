import { type Browser, type BrowserContext, type BrowserType, chromium, firefox, type Page, webkit } from 'playwright';
import { type BrowserChoice, type Config, isInstalledBrowser } from '../config.js';
import { ShotdocError } from '../errors.js';
import { playwrightInfo } from '../install.js';

/** Fixed timeout for every waiting action, in milliseconds. */
export const TIMEOUT_MS = 10_000;

type StorageState = NonNullable<Parameters<Browser['newContext']>[0]>['storageState'];

/** One headless browser session: a fresh context, and one page once the first `goto` has run. */
export class Session {
  private pageRef?: Page;

  private constructor(
    readonly browser: Browser,
    readonly context: BrowserContext,
    readonly config: Config,
  ) {
    context.setDefaultTimeout(TIMEOUT_MS);
    context.setDefaultNavigationTimeout(TIMEOUT_MS);
  }

  /**
   * Starts the configured browser with a fresh context: clean, or from a saved session. `headless: false` is for
   * `shotdoc login` only; builds are always headless.
   */
  static async start(config: Config, opts: { storageState?: StorageState; headless?: boolean } = {}): Promise<Session> {
    let browser: Browser;
    try {
      const { type, channel } = launcher(config.browser);
      browser = await type.launch({
        headless: opts.headless ?? true,
        ...(channel === undefined ? {} : { channel }),
        ...(config.browser.executablePath === undefined ? {} : { executablePath: config.browser.executablePath }),
      });
    } catch (e) {
      throw new ShotdocError(launchFailureMessage((e as Error).message, config.browser));
    }
    let context: BrowserContext;
    try {
      context = await browser.newContext({
        viewport: config.viewport,
        deviceScaleFactor: config.deviceScaleFactor,
        locale: 'en-US',
        timezoneId: 'UTC',
        ...(opts.storageState === undefined ? {} : { storageState: opts.storageState }),
      });
    } catch (e) {
      await browser.close().catch(() => {});
      throw e;
    }
    return new Session(browser, context, config);
  }

  /** The open page; fails clearly when no `goto` has run yet. */
  get page(): Page {
    if (!this.pageRef) {
      throw new ShotdocError('no page is open yet: begin the first block with a `goto` step');
    }
    return this.pageRef;
  }

  get hasPage(): boolean {
    return this.pageRef !== undefined;
  }

  async openPage(): Promise<Page> {
    this.pageRef ??= await this.context.newPage();
    return this.pageRef;
  }

  async close(): Promise<void> {
    await this.browser.close();
  }
}

/** The Playwright browser type for a choice, and the channel when it is an installed Chrome or Edge. */
function launcher(browser: BrowserChoice): { type: BrowserType; channel?: string } {
  if (isInstalledBrowser(browser.name)) {
    return { type: chromium, channel: browser.name };
  }
  return { type: browser.name === 'firefox' ? firefox : browser.name === 'webkit' ? webkit : chromium };
}

/** Turns Playwright's launch error into a message the author can act on, by kind of browser. */
export function launchFailureMessage(launchError: string, browser: BrowserChoice): string {
  if (/distribution '.*' is not found/i.test(launchError)) {
    return installedBrowserMissingMessage(launchError, browser);
  }
  if (/Executable doesn't exist/i.test(launchError)) {
    return missingBrowserMessage(launchError, browser);
  }
  return `could not launch the browser: ${launchError.split('\n')[0]}`;
}

/**
 * Explains a missing Chrome or Edge: a browser the user installs, so `shotdoc install` is not the answer.
 */
function installedBrowserMissingMessage(launchError: string, browser: BrowserChoice): string {
  const looked = /is not found at (.+)/i.exec(launchError)?.[1]?.trim();
  return [
    `the configured browser \`${browser.name}\` is not installed on this machine${looked ? ` (looked for ${looked})` : ''}.`,
    'Install that browser, or choose another with `browser` in the configuration.',
  ].join('\n');
}

/**
 * Explains a missing browser: where Playwright looked (its message has the path, revision included), which
 * Playwright shotdoc uses, and why a browser from another version does not count.
 */
function missingBrowserMessage(launchError: string, browser: BrowserChoice): string {
  const looked = /Executable doesn't exist at (.+)/i.exec(launchError)?.[1]?.trim();
  let version: string | undefined;
  try {
    version = playwrightInfo().version;
  } catch {
    // The message is still useful without the version.
  }
  // The browser is named unless it is the default: the command is then right wherever it is run.
  const command = browser.name === 'chromium' ? 'shotdoc install' : `shotdoc install ${browser.name}`;
  return [
    `the browser shotdoc needs is not installed${looked ? ` (looked for ${looked})` : ''}.`,
    `shotdoc uses Playwright${version ? ` ${version}` : ''}, which only runs the browser build it was released with; a browser installed by a different Playwright version does not count.`,
    `Install the matching browser with: ${command}`,
  ].join('\n');
}
