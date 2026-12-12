import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import { type BrowserName, type Config, PLAYWRIGHT_BROWSERS } from '../../src/config.js';
import { parseDocument } from '../../src/parse/document.js';
import { startLoggedIn } from '../../src/run/login.js';
import { runDocument } from '../../src/run/run.js';
import { Session } from '../../src/run/session.js';
import type { Shot } from '../../src/run/steps.js';
import { runBlock } from '../../src/run/steps.js';
import { FENCE } from './fence.js';

/**
 * The browser the suite runs in: Chromium, or the Playwright browser named by `SHOTDOC_TEST_BROWSER`. The
 * variable exists only for these tests; shotdoc itself reads the browser from the configuration.
 */
function suiteBrowser(): BrowserName {
  const name = process.env.SHOTDOC_TEST_BROWSER || 'chromium';
  if (!(PLAYWRIGHT_BROWSERS as readonly string[]).includes(name)) {
    throw new Error(`SHOTDOC_TEST_BROWSER must be one of ${PLAYWRIGHT_BROWSERS.join(', ')}: got ${name}`);
  }
  return name as BrowserName;
}

/**
 * The text of a configuration file for tests that build through one: the base URL, and the suite's browser
 * when it is not the default. `rest` is further YAML lines.
 */
export function testConfigYaml(baseUrl: string, rest = ''): string {
  const browser = suiteBrowser();
  return `baseUrl: ${baseUrl}\n${browser === 'chromium' ? '' : `browser: ${browser}\n`}${rest}`;
}

export function testConfig(baseUrl: string, over: Partial<Config> = {}): Config {
  return {
    baseUrl,
    outDir: join(tmpdir(), 'shotdoc-unused'),
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    browser: { name: suiteBrowser() },
    ...over,
  };
}

/** Wraps steps (YAML) in shotdoc fences, one block per entry. */
export const md = (...blocks: string[]) =>
  blocks.map((b) => `${FENCE}shotdoc\n${b.trim()}\n${FENCE}\n`).join('\ntext\n\n');

/** Parses and runs a Markdown document against a base URL; always cleans its stage dir. */
export async function runMd(
  source: string,
  baseUrl: string,
  over: Partial<Config> = {},
): Promise<{ shots: Map<number, Shot[]>; read: <T>(fn: (stageDir: string) => Promise<T> | T) => Promise<T> }> {
  const config = testConfig(baseUrl, over);
  const blocks = parseDocument(source, 'doc.md', { baseUrl: config.baseUrl });
  const stageDir = mkdtempSync(join(tmpdir(), 'shotdoc-test-'));
  try {
    const shots = await runDocument(blocks, { config, file: 'doc.md', stageDir });
    return { shots, read: async (fn) => fn(stageDir) };
  } finally {
    // Images are read by the caller through `read` only when needed; clean on next tick.
    setTimeout(() => rmSync(stageDir, { recursive: true, force: true }), 5000).unref();
  }
}

/** Runs a Markdown document that is expected to fail, and returns the failure's message. */
export async function failureOf(source: string, baseUrl: string, over: Partial<Config> = {}): Promise<string> {
  try {
    await runMd(source, baseUrl, over);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected the build to fail');
}

/**
 * Runs a Markdown document's blocks in one session, then lets the test look at the live page
 * before the browser closes. Use this to assert on page state; use `runMd`/`shoot` for images.
 */
export async function runThen<T>(
  source: string,
  baseUrl: string,
  inspect: (page: Page) => Promise<T>,
  over: Partial<Config> = {},
): Promise<T> {
  const config = testConfig(baseUrl, over);
  const blocks = parseDocument(source, 'doc.md', { baseUrl: config.baseUrl });
  const stageDir = mkdtempSync(join(tmpdir(), 'shotdoc-then-'));
  try {
    const session = config.auth ? await startLoggedIn({ ...config, auth: config.auth }) : await Session.start(config);
    try {
      for (const block of blocks) {
        await runBlock(block, { session, file: 'doc.md', stageDir });
      }
      return await inspect(session.page);
    } finally {
      await session.close();
    }
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

/**
 * Runs a Markdown document's blocks in one session and returns how long each block took, in
 * milliseconds. Launching the browser is not counted, so a block's time is that of its own steps.
 */
export async function timeBlocks(source: string, baseUrl: string, over: Partial<Config> = {}): Promise<number[]> {
  const config = testConfig(baseUrl, over);
  const blocks = parseDocument(source, 'doc.md', { baseUrl: config.baseUrl });
  const stageDir = mkdtempSync(join(tmpdir(), 'shotdoc-time-'));
  try {
    const session = config.auth ? await startLoggedIn({ ...config, auth: config.auth }) : await Session.start(config);
    try {
      const times: number[] = [];
      for (const block of blocks) {
        const started = performance.now();
        await runBlock(block, { session, file: 'doc.md', stageDir });
        times.push(performance.now() - started);
      }
      return times;
    } finally {
      await session.close();
    }
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}
