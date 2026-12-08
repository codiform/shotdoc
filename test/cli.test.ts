import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { type AuthServer, startAuthServer } from './helpers/auth-server.js';
import { type FixtureServer, startFixtureServer } from './helpers/server.js';

const root = join(import.meta.dirname, '..');
const cli = join(root, 'dist', 'cli.js');
let server: FixtureServer;
let authServer: AuthServer;
let cwd: string;

beforeAll(async () => {
  execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json'], { cwd: root, stdio: 'pipe' });
  server = await startFixtureServer();
  authServer = await startAuthServer();
});
afterAll(async () => {
  await server.close();
  await authServer.close();
});
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'shotdoc-cli-'));
  writeFileSync(join(cwd, 'shotdoc.config.yaml'), `baseUrl: ${server.url}\n`);
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

function run(
  args: string[],
  env: Record<string, string> = {},
  dir = cwd,
): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    // stdin is closed: a build must never wait for input.
    const p = spawn('node', [cli, ...args], {
      cwd: dir,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code: code ?? -1, out, err }));
  });
}
const write = (n: string, t: string) => writeFileSync(join(cwd, n), t);
const GOOD = '```shotdoc\n- goto: /index.html\n- screenshot: {name: home}\n```\n';

test('success exits zero and writes output', async () => {
  write('g.md', GOOD);
  const r = await run(['build', 'g.md']);
  expect(r.code).toBe(0);
  expect(r.out).toMatch(/Built build\/g\.md \(1 image\)/);
  expect(readFileSync(join(cwd, 'build', 'g.md'), 'utf8')).toBe('![home](images/g/home.png)\n');
});

test('validation failure: non-zero, every error listed, nothing written', async () => {
  write('g.md', '```shotdoc\n- swipe: a\n```\n\n```shotdoc fast\n- goto: /\n```\n');
  const r = await run(['build', 'g.md']);
  expect(r.code).toBe(1);
  expect(r.err).toMatch(/error: g\.md:1 \(step 1\): unsupported step `swipe`/);
  expect(r.err).toMatch(/error: g\.md:5: unknown attribute `fast`/);
  expect(existsSync(join(cwd, 'build'))).toBe(false);
});

test('step failure: non-zero, location in message, no built file', async () => {
  write('g.md', '```shotdoc\n- goto: /missing.html\n```\n');
  const r = await run(['build', 'g.md']);
  expect(r.code).toBe(1);
  expect(r.err).toContain('g.md:1 (step 1');
  expect(r.err).toContain('404');
  expect(existsSync(join(cwd, 'build', 'g.md'))).toBe(false);
});

test('missing source file', async () => {
  const r = await run(['build', 'nope.md']);
  expect(r.code).toBe(1);
  expect(r.err).toContain('nope.md');
});

test('usage errors exit 2', async () => {
  expect((await run([])).code).toBe(2);
  expect((await run(['build'])).code).toBe(2);
  expect((await run(['--help'])).code).toBe(0);
});

test('a missing browser says where it looked, which Playwright, and how to install the right one', async () => {
  write('g.md', GOOD);
  const empty = mkdtempSync(join(tmpdir(), 'shotdoc-nobrowser-'));
  try {
    const r = await run(['build', 'g.md'], { PLAYWRIGHT_BROWSERS_PATH: empty });
    expect(r.code).toBe(1);
    expect(r.err).toContain('is not installed');
    expect(r.err).toContain(`looked for ${empty}`);
    expect(r.err).toMatch(/uses Playwright \d+\.\d+\.\d+/);
    expect(r.err).toContain('a browser installed by a different Playwright version does not count');
    expect(r.err).toMatch(/Install the matching browser with: shotdoc install chromium$/m);
    expect(r.err).not.toContain('npx playwright');
    expect(existsSync(join(cwd, 'build', 'g.md'))).toBe(false);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test('a missing configured browser gives the install command that names it', async () => {
  write('g.md', GOOD);
  write('shotdoc.config.yaml', `baseUrl: ${server.url}\nbrowser: firefox\n`);
  const empty = mkdtempSync(join(tmpdir(), 'shotdoc-nobrowser-'));
  try {
    const r = await run(['build', 'g.md'], { PLAYWRIGHT_BROWSERS_PATH: empty });
    expect(r.code).toBe(1);
    expect(r.err).toContain(`looked for ${empty}`);
    expect(r.err).toMatch(/Install the matching browser with: shotdoc install firefox$/m);
    expect(existsSync(join(cwd, 'build', 'g.md'))).toBe(false);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

describe('configuration discovery and --config', () => {
  const cfg = () => `baseUrl: ${server.url}\n`;
  const nested = () => {
    mkdirSync(join(cwd, 'ex/input'), { recursive: true });
    write('ex/shotdoc.config.yaml', `${cfg()}outDir: output\n`);
    write('ex/input/g.md', GOOD);
  };

  test('from a parent directory, the config above the source is found and output lands beside it', async () => {
    nested();
    const r = await run(['build', 'ex/input/g.md']);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^Using ex\/shotdoc\.config\.yaml$/m);
    expect(r.out).toMatch(/Built ex\/output\/g\.md \(1 image\)/);
    expect(existsSync(join(cwd, 'ex/output/images/g/home.png'))).toBe(true);
    expect(existsSync(join(cwd, 'build'))).toBe(false);
  });

  test('a build with the config in the working directory prints no Using line', async () => {
    write('g.md', GOOD);
    const r = await run(['build', 'g.md']);
    expect(r.code).toBe(0);
    expect(r.out).not.toMatch(/Using/);
  });

  test.each([
    ['--config before the source', ['build', '--config', 'other.yaml', 'ex/input/g.md']],
    ['--config after the source', ['build', 'ex/input/g.md', '--config', 'other.yaml']],
    ['--config=value', ['build', '--config=other.yaml', 'ex/input/g.md']],
  ])('%s overrides a nearer config', async (_name, args) => {
    nested();
    write('other.yaml', `${cfg()}outDir: other-out\n`);
    const r = await run(args);
    expect(r.code).toBe(0);
    expect(existsSync(join(cwd, 'other-out/g.md'))).toBe(true);
    expect(existsSync(join(cwd, 'ex/output'))).toBe(false);
  });

  test('a missing config file fails naming it and writes nothing', async () => {
    write('g.md', GOOD);
    const r = await run(['build', 'g.md', '--config', 'nope.yaml']);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/error: configuration file not found: nope\.yaml/);
    expect(existsSync(join(cwd, 'build'))).toBe(false);
  });

  test.each([
    ['a missing value', ['build', 'g.md', '--config'], /--config needs a file path/],
    ['a repeated option', ['build', 'g.md', '--config', 'a', '--config', 'b'], /more than once/],
    ['an unknown option', ['build', 'g.md', '--out', 'x'], /unknown option --out/],
    ['two sources', ['build', 'g.md', 'h.md'], /only one source file/],
    ['no source', ['build', '--config', 'a.yaml'], /no source file given/],
  ])('%s is a usage error', async (_name, args, message) => {
    const r = await run(args);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(message);
    expect(r.err).toContain('Usage: shotdoc build');
  });
});

describe('login', () => {
  const withAuth = () =>
    write(
      'shotdoc.config.yaml',
      `baseUrl: ${authServer.url}\nauth:\n  url: /login\n  check: {url: /secure, visible: {role: heading, name: Secure Area}}\n`,
    );
  const SECURE = '```shotdoc\n- goto: /secure\n- screenshot: {name: s}\n```\n';

  test('argument errors exit 2', async () => {
    expect((await run(['login', 'a.md', 'b.md'])).code).toBe(2);
    expect((await run(['login', '--colour'])).code).toBe(2);
    expect((await run(['login', '--config'])).code).toBe(2);
  });

  test('with no auth configured it says so', async () => {
    const r = await run(['login']);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/no login is configured/);
  });

  test('without an interactive terminal it fails before opening a browser', async () => {
    withAuth();
    const r = await run(['login']);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/needs an interactive terminal/);
  });

  test('a build with no saved login exits 3, says to log in and writes nothing', async () => {
    withAuth();
    write('g.md', SECURE);
    const r = await run(['build', 'g.md']);
    expect(r.code).toBe(3);
    expect(r.err).toMatch(/no saved login at .*auth\.json\. Run `shotdoc login --config shotdoc\.config\.yaml`/);
    expect(existsSync(join(cwd, 'build', 'g.md'))).toBe(false);
  });

  test('the usage lists the login command', async () => {
    expect((await run(['--help'])).code).toBe(0);
    expect((await run([])).err).toMatch(/shotdoc login/);
  });
});

describe('shotdoc install', () => {
  test('passes its arguments to Playwright: a dry run lists where the browser goes and downloads nothing', async () => {
    const r = await run(['install', '--dry-run', 'chromium']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('Install location');
    expect(r.out).toContain('chromium');
  });

  test('installs Chromium when no browser is named, and only Chromium', async () => {
    const r = await run(['install', '--dry-run']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('chromium');
    expect(r.out).not.toMatch(/firefox|webkit/i);
  });

  test('installs the browser that is named', async () => {
    const r = await run(['install', '--dry-run', 'firefox']);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/firefox/i);
  });

  test('needs no document or configuration file', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'shotdoc-install-'));
    try {
      expect((await run(['install', '--dry-run', 'chromium'], {}, empty)).code).toBe(0);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  test("uses shotdoc's own Playwright, not one in the directory it is run from", async () => {
    const other = mkdtempSync(join(tmpdir(), 'shotdoc-other-playwright-'));
    try {
      // A different Playwright in this directory: if it were used, its installer would exit 42.
      const pkg = join(other, 'node_modules', 'playwright');
      mkdirSync(pkg, { recursive: true });
      writeFileSync(join(pkg, 'package.json'), '{"name":"playwright","version":"0.0.1","bin":{"playwright":"cli.js"}}');
      writeFileSync(join(pkg, 'cli.js'), 'process.exit(42);\n');
      const r = await run(['install', '--dry-run', 'chromium'], {}, other);
      expect(r.code).toBe(0);
      expect(r.out).toContain('Install location');
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });

  describe('follows the configuration', () => {
    const configure = (browser: string, file = 'shotdoc.config.yaml') => {
      mkdirSync(join(cwd, file, '..'), { recursive: true });
      write(file, `browser: ${browser}\n`);
    };

    test('installs the configured browser, and only that one', async () => {
      configure('firefox');
      const r = await run(['install', '--dry-run']);
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/firefox/i);
      expect(r.out).not.toMatch(/chromium|webkit/i);
    });

    test.each([
      ['--config <file>', ['install', '--config', 'docs/shotdoc.config.yaml', '--dry-run']],
      ['--config=<file>', ['install', '--dry-run', '--config=docs/shotdoc.config.yaml']],
    ])('%s names the configuration and is not passed to the installer', async (_name, args) => {
      configure('webkit', 'docs/shotdoc.config.yaml');
      const r = await run(args);
      // The installer rejects options it does not know, so exit 0 shows it never saw --config or the path.
      expect(r.code).toBe(0);
      expect(r.out).toContain('Install location');
      expect(r.out).toMatch(/webkit/i);
      expect(r.out).not.toMatch(/chromium|firefox/i);
      expect(r.out + r.err).not.toContain('shotdoc.config.yaml');
    });

    test('a named browser wins over the configuration', async () => {
      configure('firefox');
      const r = await run(['install', '--dry-run', 'webkit']);
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/webkit/i);
      expect(r.out).not.toMatch(/firefox/i);
    });

    test('a configuration in a parent directory is not used', async () => {
      configure('firefox');
      mkdirSync(join(cwd, 'sub'));
      const r = await run(['install', '--dry-run'], {}, join(cwd, 'sub'));
      expect(r.code).toBe(0);
      expect(r.out).toContain('chromium');
      expect(r.out).not.toMatch(/firefox/i);
    });

    test('a missing --config file fails naming it and installs nothing', async () => {
      const r = await run(['install', '--config', 'missing.yaml', '--dry-run']);
      expect(r.code).toBe(1);
      expect(r.err).toMatch(/error: configuration file not found: missing\.yaml/);
      expect(r.out).not.toContain('Install location');
    });

    test('an invalid configuration fails before the installer runs', async () => {
      configure('safari');
      const r = await run(['install', '--dry-run']);
      expect(r.code).toBe(1);
      expect(r.err).toMatch(/unknown browser `safari`/);
      expect(r.out).not.toContain('Install location');
    });

    test.each([
      ['a missing value', ['install', '--config'], /--config needs a file path/],
      [
        'an option in place of the value',
        ['install', '--config', '--dry-run', 'firefox'],
        /--config needs a file path/,
      ],
      ['a repeated option', ['install', '--config', 'a', '--config', 'b'], /more than once/],
    ])('%s for --config is a usage error', async (_name, args, message) => {
      const r = await run(args);
      expect(r.code).toBe(2);
      expect(r.err).toMatch(message);
    });

    test.each([
      ['chrome', 'Google Chrome (`chrome`)'],
      ['msedge-beta', 'Microsoft Edge Beta (`msedge-beta`)'],
    ])("a configured %s is the user's to manage: nothing is installed", async (name, shown) => {
      configure(name);
      const r = await run(['install']);
      expect(r.code).toBe(0);
      expect(r.out).toContain(shown);
      expect(r.out).toContain('not one shotdoc installs');
      expect(r.out).not.toContain('Install location');
    });

    test('a configured executable path is named, and nothing is installed', async () => {
      write('my-browser', '');
      configure('{executablePath: my-browser}');
      const r = await run(['install']);
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/the executable at .*my-browser, not one shotdoc installs/);
      expect(r.out).not.toContain('Install location');
    });

    test('a browser the user manages can still be installed by naming it', async () => {
      configure('chrome');
      const r = await run(['install', '--dry-run', 'firefox']);
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/firefox/i);
    });
  });

  test('the usage shows --config for install', async () => {
    const r = await run(['--help']);
    expect(r.out).toContain('shotdoc install [--config <file>] [<options>] [<browser>...]');
  });

  test("exits non-zero when Playwright's installer fails", async () => {
    const r = await run(['install', '--no-such-option']);
    expect(r.code).not.toBe(0);
  });
});
