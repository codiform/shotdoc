import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
import { build } from '../src/build.js';
import { FENCE } from './helpers/fence.js';
import { testConfigYaml } from './helpers/run.js';
import { type FixtureServer, startFixtureServer } from './helpers/server.js';

let server: FixtureServer;
let cwd: string;
beforeAll(async () => {
  server = await startFixtureServer();
});
afterAll(() => server.close());
beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'shotdoc-build-'));
  writeFileSync(join(cwd, 'shotdoc.config.yaml'), testConfigYaml(server.url));
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

const GOOD = '# Guide\n\n```shotdoc\n- goto: /index.html\n- screenshot: {name: home}\n```\n\nEnd.\n';
const write = (name: string, text: string) => writeFileSync(join(cwd, name), text);
const tree = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((p) => !p.includes('/.'))
        .sort()
    : [];

test('writes the built file and images at the documented paths', async () => {
  write('guide.md', GOOD);
  const r = await build('guide.md', cwd);
  expect(r.builtPath).toBe(join(cwd, 'build', 'guide.md'));
  expect(readFileSync(r.builtPath, 'utf8')).toBe('# Guide\n\n![home](images/guide/home.png)\n\nEnd.\n');
  const png = PNG.sync.read(readFileSync(join(cwd, 'build', 'images', 'guide', 'home.png')));
  expect([png.width, png.height]).toEqual([2560, 1600]);
});

test('source is byte-identical after success', async () => {
  write('guide.md', GOOD);
  await build('guide.md', cwd);
  expect(readFileSync(join(cwd, 'guide.md'), 'utf8')).toBe(GOOD);
});

test('repeat builds write the same set of paths and leave no staging dirs', async () => {
  write('guide.md', GOOD);
  await build('guide.md', cwd);
  const first = tree(join(cwd, 'build'));
  await build('guide.md', cwd);
  expect(tree(join(cwd, 'build'))).toEqual(first);
  expect(readdirSync(join(cwd, 'build')).filter((n) => n.startsWith('.shotdoc-stage'))).toEqual([]);
});

test('renamed screenshots do not leave stale images', async () => {
  write('guide.md', GOOD);
  await build('guide.md', cwd);
  write('guide.md', GOOD.replace('name: home', 'name: start'));
  await build('guide.md', cwd);
  expect(readdirSync(join(cwd, 'build', 'images', 'guide'))).toEqual(['start.png']);
});

test('custom outDir', async () => {
  write('shotdoc.config.yaml', testConfigYaml(server.url, 'outDir: docs-out\n'));
  write('guide.md', GOOD);
  await build('guide.md', cwd);
  expect(existsSync(join(cwd, 'docs-out', 'guide.md'))).toBe(true);
});

test('a failing step writes no built file and no images, and leaves source intact', async () => {
  const bad = GOOD.replace('- screenshot', '- click: "#nope"\n- screenshot');
  write('guide.md', bad);
  await expect(build('guide.md', cwd)).rejects.toThrow(/guide\.md:3 \(step 2, css=#nope\)/);
  expect(existsSync(join(cwd, 'build', 'guide.md'))).toBe(false);
  expect(existsSync(join(cwd, 'build', 'images'))).toBe(false);
  expect(readdirSync(join(cwd, 'build'))).toEqual([]);
  expect(readFileSync(join(cwd, 'guide.md'), 'utf8')).toBe(bad);
});

test('previous output survives a failed rebuild', async () => {
  write('guide.md', GOOD);
  await build('guide.md', cwd);
  const before = readFileSync(join(cwd, 'build', 'guide.md'), 'utf8');
  write('guide.md', GOOD.replace('- screenshot', '- click: "#nope"\n- screenshot'));
  await expect(build('guide.md', cwd)).rejects.toThrow();
  expect(readFileSync(join(cwd, 'build', 'guide.md'), 'utf8')).toBe(before);
  expect(existsSync(join(cwd, 'build', 'images', 'guide', 'home.png'))).toBe(true);
});

test('refuses when the output would overwrite the source', async () => {
  write('shotdoc.config.yaml', testConfigYaml(server.url, 'outDir: .\n'));
  write('guide.md', GOOD);
  await expect(build('guide.md', cwd)).rejects.toThrow(/overwrite the source/);
  expect(readFileSync(join(cwd, 'guide.md'), 'utf8')).toBe(GOOD);
});

test('missing source names the path', async () => {
  await expect(build('nope.md', cwd)).rejects.toThrow(/nope\.md/);
});

test('validation errors in later blocks stop before any step runs', async () => {
  mkdirSync(join(cwd, 'sub'));
  write('sub/g.md', '```shotdoc\n- goto: /index.html\n```\n\n```shotdoc\n- swipe: x\n```\n');
  await expect(build('sub/g.md', cwd)).rejects.toThrow(/sub\/g\.md:5/);
  expect(existsSync(join(cwd, 'build'))).toBe(false);
});

test('a document with no blocks builds to an identical copy', async () => {
  write('plain.md', '# Plain\r\n\r\ntext\r\n');
  const r = await build('plain.md', cwd);
  expect(readFileSync(r.builtPath, 'utf8')).toBe('# Plain\r\n\r\ntext\r\n');
});

test('a blank screenshot fails the build: no built document and no images', async () => {
  write('guide.md', '```shotdoc\n- goto: /blank.html\n- screenshot: {name: empty}\n```\n');
  await expect(build('guide.md', cwd)).rejects.toThrow(/guide\.md:1 \(step 2\): screenshot "empty" is blank/);
  expect(existsSync(join(cwd, 'build', 'guide.md'))).toBe(false);
  expect(tree(join(cwd, 'build', 'images'))).toEqual([]);
});

const FRONT = '---\ntitle: Guide\nshotdoc:\n  defaults:\n    hide: ["#banner"]\n---\n';
const WITH_DEFAULTS = `${FRONT}\n# Guide\n\n${FENCE}shotdoc\n- goto: /hidemask.html\n- screenshot: {name: shot}\n${FENCE}\n\nEnd.\n`;

test('front matter defaults are applied and the shotdoc key is left out of the built front matter', async () => {
  write('guide.md', WITH_DEFAULTS);
  const r = await build('guide.md', cwd);
  expect(readFileSync(r.builtPath, 'utf8')).toBe(
    `---\ntitle: Guide\n---\n\n# Guide\n\n![shot](images/guide/shot.png)\n\nEnd.\n`,
  );
  const png = PNG.sync.read(readFileSync(join(cwd, 'build', 'images', 'guide', 'shot.png')));
  const i = (png.width * 40 + 2000) * 4; // device scale 2: this is inside the 40px-high banner
  expect([png.data[i], png.data[i + 1], png.data[i + 2]]).toEqual([245, 245, 245]);
});

test('a front matter error fails the build before any output is written', async () => {
  write('guide.md', WITH_DEFAULTS.replace('hide:', 'hid:'));
  await expect(build('guide.md', cwd)).rejects.toThrow(/`shotdoc.defaults` has unknown key `hid`/);
  expect(existsSync(join(cwd, 'build'))).toBe(false);
});
