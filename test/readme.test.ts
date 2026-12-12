import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { BROWSER_NAMES, loadConfig } from '../src/config.js';
import { parseDocument } from '../src/parse/document.js';
import { FENCE } from './helpers/fence.js';

const readme = readFileSync(join(import.meta.dirname, '..', 'README.md'), 'utf8');
/** Whole-document examples, front matter and all, fenced with four backticks. */
const DOCUMENT_EXAMPLE = /^````markdown\n([\s\S]*?)^````$/gm;
const documents = [...readme.matchAll(DOCUMENT_EXAMPLE)].map((m) => m[1]!);
const withoutDocuments = readme.replace(DOCUMENT_EXAMPLE, '');

test('every shotdoc example in the README is valid', () => {
  // Each example validates on its own, and all of them together as one document would
  // collide on names, so check individually.
  // Blocks inside a whole-document example (a ````markdown fence) need its front matter: they are checked below.
  const blocks = [...withoutDocuments.matchAll(/^```shotdoc\n([\s\S]*?)^```$/gm)].map((m) => m[1]!);
  expect(blocks.length).toBeGreaterThanOrEqual(4);
  for (const body of blocks) {
    expect(() =>
      parseDocument(`${FENCE}shotdoc\n${body}${FENCE}\n`, 'README.md', { baseUrl: 'http://example.test' }),
    ).not.toThrow();
  }
});

test('the README documents the prerequisite and every configuration key', () => {
  expect(readme).toContain('shotdoc install');
  for (const key of ['baseUrl', 'outDir', 'viewport', 'deviceScaleFactor', 'browser']) {
    expect(readme).toContain(key);
  }
});

test('the README documents the screenshot options for hiding and masking', () => {
  for (const key of ['hide', 'mask', 'maskColor']) {
    expect(readme).toContain(`\`${key}\``);
  }
  expect(readme).toContain('### Hiding and masking');
});

test('the README documents trimming: the sides, both units and what is never cut', () => {
  const section = readme.slice(readme.indexOf('### Screenshots'), readme.indexOf('### Hiding and masking'));
  for (const word of ['`trim`', '`top`', '`right`', '`bottom`', '`left`', 'trim: {right: 60%}', 'percentage']) {
    expect(section).toContain(word);
  }
  expect(section).toContain('Included elements and annotations are always wholly in the image');
  expect(section).toContain('on trimmed sides too');
});

test('the README documents annotations: the option, each kind and the options', () => {
  expect(readme).toContain('### Annotating');
  for (const word of ['`annotate`', '`highlight`', '`arrow`', '`badge`', '`from`', '`color`']) {
    expect(readme).toContain(word);
  }
});

test('the README documents document defaults and opting out', () => {
  expect(readme).toContain('### Defaults for every screenshot');
  for (const word of ['`shotdoc.defaults`', '`defaults: false`', 'front matter', 'leaves out the `shotdoc` key']) {
    expect(readme).toContain(word);
  }
});

test('the README documents the login configuration and command', () => {
  for (const word of ['`auth`', '`shotdoc login`', '`check`', '.shotdoc/auth.json']) {
    expect(readme).toContain(word);
  }
});

test('every step in the steps table links to a heading in the README', () => {
  const headings = new Set(
    [...readme.matchAll(/^#+ (.*)$/gm)].map((m) =>
      m[1]!
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, '')
        .replaceAll(' ', '-'),
    ),
  );
  const table = readme.slice(readme.indexOf('### Steps'), readme.indexOf('### Targets'));
  const rows = [...table.matchAll(/^\| \[`(\w+)`\]\(#([^)]+)\) \|/gm)];
  expect(rows.map((m) => m[1])).toEqual([
    'goto',
    'click',
    'dblclick',
    'hover',
    'unhover',
    'fill',
    'press',
    'wait',
    'screenshot',
  ]);
  for (const [, step, anchor] of rows) {
    expect(headings.has(anchor!), `${step} links to #${anchor}`).toBe(true);
  }
});

test('the README opens with the release status and an Install section with the Node version and browser', () => {
  const top = readme.slice(0, readme.indexOf('## Example'));
  expect(top).toMatch(/Early release/);
  expect(top).toMatch(/not yet stable/);
  expect(top).toContain('## Install');
  expect(top).toContain('Node.js 22 or later');
  expect(top).toContain('npm install --save-dev shotdoc');
  expect(top).toContain('npx shotdoc install');
  expect(top).not.toContain('npx playwright install');
});

test('the README has nothing that only makes sense inside the repository checkout', () => {
  expect(readme).not.toContain('build:examples');
  expect(readme).not.toContain('](openspec/');
});

test('the Browsers section names every browser, and its configuration examples load', () => {
  const section = readme.slice(readme.indexOf('### Browsers'), readme.indexOf('### Base URL and `goto`'));
  for (const name of BROWSER_NAMES) {
    expect(section).toContain(`\`${name}\``);
  }
  for (const word of ['shotdoc install firefox', 'Choose one browser for a project', 'update themselves']) {
    expect(section).toContain(word);
  }
  const examples = [...section.matchAll(/^```yaml\n([\s\S]*?)^```$/gm)].map((m) => m[1]!);
  expect(examples.length).toBe(2);
  const dir = mkdtempSync(join(tmpdir(), 'shotdoc-readme-'));
  try {
    const browsers = examples.map((yaml) => {
      // The example's executable is a path on the reader's machine: stand one in so the rest is checked.
      const exe = join(dir, 'browser');
      writeFileSync(exe, '');
      writeFileSync(join(dir, 'shotdoc.config.yaml'), yaml.replace('/opt/chromium/chrome', exe));
      return loadConfig(join(dir, 'shotdoc.config.yaml'), dir).browser;
    });
    expect(browsers).toEqual([{ name: 'firefox' }, { name: 'chromium', executablePath: join(dir, 'browser') }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every whole-document example in the README is valid, front matter included', () => {
  expect(documents.length).toBeGreaterThanOrEqual(2);
  for (const doc of documents) {
    expect(doc.startsWith('---\n')).toBe(true);
    expect(() => parseDocument(doc, 'README.md', { baseUrl: 'http://example.test' })).not.toThrow();
  }
});

test('the README documents named targets and within', () => {
  for (const word of ['`shotdoc.targets`', '{named: ', '`within`', '{selector: ', '#### Named targets']) {
    expect(readme).toContain(word);
  }
  expect(readme).toContain('YAML anchors');
  expect(readme).toContain('data-testid');
});
