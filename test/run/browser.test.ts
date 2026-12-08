import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { chromium } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { Auth, BrowserChoice } from '../../src/config.js';
import { runLogin } from '../../src/run/login.js';
import { launchFailureMessage } from '../../src/run/session.js';
import { type AuthServer, startAuthServer } from '../helpers/auth-server.js';
import { md, runThen, testConfig } from '../helpers/run.js';
import { type FixtureServer, startFixtureServer } from '../helpers/server.js';
import { shoot } from '../helpers/shot.js';

let server: FixtureServer;
let authServer: AuthServer;
let dir: string;
beforeAll(async () => {
  server = await startFixtureServer();
  authServer = await startAuthServer();
});
afterAll(async () => {
  await server.close();
  await authServer.close();
});
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'shotdoc-browser-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const STEPS = '- goto: /index.html\n- screenshot: {name: home}';
/** What the page's own browser says it is: Playwright's name for it, and its user agent. */
const identity = async (page: Page) => ({
  engine: page.context().browser()?.browserType().name(),
  agent: await page.evaluate(() => navigator.userAgent),
});
const build = async (browser: BrowserChoice) => {
  const images = await shoot(server.url, STEPS, { browser });
  const who = await runThen(md('- goto: /index.html'), server.url, identity, { browser });
  return { image: images.home, ...who };
};

/**
 * Whether an installed Chrome or Edge release is on this machine. Only Playwright's "not found" error means
 * absent: any other launch failure is thrown, so a browser that is installed but broken fails the test
 * instead of skipping it.
 */
async function installed(channel: string): Promise<boolean> {
  try {
    await (await chromium.launch({ channel })).close();
    return true;
  } catch (e) {
    if (/is not found at /.test(String((e as Error).message))) {
      return false;
    }
    throw e;
  }
}

test('without a browser of its own, a test runs in the one SHOTDOC_TEST_BROWSER names', async () => {
  const who = await runThen(md('- goto: /index.html'), server.url, identity);
  expect(who.engine).toBe(process.env.SHOTDOC_TEST_BROWSER || 'chromium');
});

describe('the configured browser is the one launched', () => {
  test('firefox', async () => {
    const r = await build({ name: 'firefox' });
    expect(r.engine).toBe('firefox');
    expect(r.agent).toContain('Firefox/');
    expect(r.image?.width).toBe(2560);
  });

  test('webkit', async () => {
    const r = await build({ name: 'webkit' });
    expect(r.engine).toBe('webkit');
    expect(r.agent).toContain('AppleWebKit/');
    expect(r.agent).not.toContain('Chrome/');
    expect(r.image?.width).toBe(2560);
  });

  test('chromium', async () => {
    const r = await build({ name: 'chromium' });
    expect(r.engine).toBe('chromium');
    expect(r.agent).toContain('Chrome/');
  });

  test('an executable path is launched as the named browser', async () => {
    const r = await build({ name: 'chromium', executablePath: chromium.executablePath() });
    expect(r.engine).toBe('chromium');
    expect(r.image?.width).toBe(2560);
  });

  test('an executable path that is not a browser fails as a launch failure, with no install advice', async () => {
    const notABrowser = join(dir, 'not-a-browser');
    writeFileSync(notABrowser, '');
    const err = await shoot(server.url, STEPS, { browser: { name: 'chromium', executablePath: notABrowser } }).catch(
      (e) => e,
    );
    expect(err.message).toMatch(/could not launch the browser/);
    expect(err.message).not.toContain('shotdoc install');
  });

  test('chrome is the installed Google Chrome, where there is one', async (ctx) => {
    if (!(await installed('chrome'))) {
      ctx.skip();
    }
    const r = await build({ name: 'chrome' });
    expect(r.engine).toBe('chromium');
    expect(r.agent).toContain('Chrome/');
    expect(r.image?.width).toBe(2560);
  });
});

describe('launch failure messages', () => {
  const PLAYWRIGHT_MISSING =
    "browserType.launch: Executable doesn't exist at /cache/ms-playwright/firefox-1/firefox/firefox\nmore";
  const CHROME_MISSING =
    'browserType.launch: Chromium distribution \'chrome\' is not found at /opt/google/chrome/chrome\nRun "npx playwright install chrome"';

  test('a missing Playwright browser names its install command', () => {
    const firefox = launchFailureMessage(PLAYWRIGHT_MISSING, { name: 'firefox' });
    expect(firefox).toContain('looked for /cache/ms-playwright/firefox-1/firefox/firefox');
    expect(firefox).toMatch(/Install the matching browser with: shotdoc install firefox$/);
    expect(launchFailureMessage(PLAYWRIGHT_MISSING, { name: 'webkit' })).toMatch(/shotdoc install webkit$/);
    expect(launchFailureMessage(PLAYWRIGHT_MISSING, { name: 'chromium' })).toMatch(/with: shotdoc install chromium$/);
  });

  test('a missing installed browser names it and where it looked, and does not suggest shotdoc install', () => {
    const message = launchFailureMessage(CHROME_MISSING, { name: 'chrome' });
    expect(message).toContain('`chrome` is not installed on this machine');
    expect(message).toContain('looked for /opt/google/chrome/chrome');
    expect(message).toContain('Install that browser, or choose another with `browser`');
    expect(message).not.toContain('shotdoc install');
    expect(message).not.toContain('npx playwright');
  });

  test('any other failure is reported as before', () => {
    const message = launchFailureMessage('browserType.launch: Target closed\nlog', { name: 'firefox' });
    expect(message).toBe('could not launch the browser: browserType.launch: Target closed');
  });

  test('an installed browser that is absent fails with that message', async (ctx) => {
    if (await installed('chrome-beta')) {
      ctx.skip();
    }
    const err = await shoot(server.url, STEPS, { browser: { name: 'chrome-beta' } }).catch((e) => e);
    expect(err.message).toContain('`chrome-beta` is not installed on this machine (looked for ');
    expect(err.message).not.toContain('shotdoc install');
  });
});

describe('a saved login does not depend on the browser', () => {
  const auth = (): Auth => ({
    url: `${authServer.url}/login`,
    check: {
      url: `${authServer.url}/secure`,
      condition: { kind: 'visible', target: { kind: 'css', selector: 'h1:has-text("Secure Area")' } },
    },
    state: join(dir, '.shotdoc', 'auth.json'),
    configName: 'shotdoc.config.yaml',
  });
  const logIn = async (page: Page) => {
    await page.getByLabel('Username').fill('someone');
    await page.getByLabel('Password').fill('not-a-real-password');
    await page.getByRole('button', { name: 'Login' }).click();
    await page.waitForURL('**/secure');
  };

  test.each([
    ['chromium', 'firefox'],
    ['firefox', 'webkit'],
    // Firefox and WebKit save a cookie with no SameSite attribute as `None`, which Chromium would drop.
    ['webkit', 'chromium'],
    ['firefox', 'chromium'],
  ] as const)('a login saved with %s is accepted by a build with %s', async (saver, builder) => {
    const a = auth();
    await runLogin(
      { ...testConfig(authServer.url, { browser: { name: saver } }), auth: a },
      { headless: true, ready: logIn },
    );
    const savedText = readFileSync(a.state, 'utf8');
    const over = { auth: a, browser: { name: builder } };
    // The login check runs before any block: reaching the page at all means it passed.
    const seen = await runThen(
      md('- goto: /secure'),
      authServer.url,
      async (page) => ({ heading: await page.locator('h1').innerText(), ...(await identity(page)) }),
      over,
    );
    expect(seen.engine).toBe(builder);
    expect(seen.heading).toBe('Secure Area');
    const images = await shoot(authServer.url, '- goto: /secure\n- screenshot: {name: s}', over);
    expect(images.s?.width).toBe(2560);
    // The saved file is the browser's own: making it restorable must not rewrite it.
    expect(readFileSync(a.state, 'utf8')).toBe(savedText);
  });
});
