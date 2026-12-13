import { describe, expect, test, vi } from 'vitest';
import type { ShotdocErrors } from '../../src/errors.js';
import { parseDocument } from '../../src/parse/document.js';
import { FENCE } from '../helpers/fence.js';

const base = { baseUrl: 'https://example.test' };

test('parses all blocks', () => {
  const blocks = parseDocument(
    '```shotdoc\n- goto: /\n```\n\ntext\n\n```shotdoc\n- screenshot: {name: a}\n```\n',
    'a.md',
    base,
  );
  expect(blocks.map((b) => b.line)).toEqual([1, 7]);
});

function errorsOf(src: string): string[] {
  try {
    parseDocument(src, 'a.md', base);
  } catch (e) {
    return (e as ShotdocErrors).errors.map((x) => x.message);
  }
  return [];
}

test('reports problems from different blocks together', () => {
  const m = errorsOf('```shotdoc\n- swipe: x\n```\n\n```shotdoc state=fresh\n- goto: /\n```\n');
  expect(m).toHaveLength(2);
  expect(m[0]).toMatch(/a\.md:1 \(step 1\).*swipe/);
  expect(m[1]).toMatch(/a\.md:5.*state=fresh/);
});

test('duplicate screenshot names across blocks name both lines', () => {
  const m = errorsOf('```shotdoc\n- screenshot: {name: x}\n```\n\n```shotdoc\n- screenshot: {name: x}\n```\n');
  expect(m).toHaveLength(1);
  expect(m[0]).toMatch(/a\.md:5 \(step 1\).*`x`.*line 1/);
});

test('validation does not touch a browser', async () => {
  const pw = await import('playwright');
  const spy = vi.spyOn(pw.chromium, 'launch');
  errorsOf('```shotdoc\n- swipe: x\n```\n');
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

const FRONT = '---\ntitle: Guide\nshotdoc:\n  defaults:\n    hide: [{text: Demo}]\n    maskColor: "#333"\n---\n\n';
const BLOCK = '```shotdoc\n- screenshot: {name: a}\n```\n';

test('front matter defaults reach every screenshot in every block', () => {
  const blocks = parseDocument(`${FRONT}${BLOCK}\n${BLOCK.replace('name: a', 'name: b')}`, 'a.md', base);
  const shots = blocks.flatMap((b) => b.steps);
  expect(shots).toHaveLength(2);
  for (const s of shots) {
    expect(s).toMatchObject({ defaults: { hide: [{ kind: 'text', text: 'Demo' }], maskColor: '#333' } });
  }
});

test('block lines are counted from the top of the file, front matter included', () => {
  const blocks = parseDocument(`${FRONT}${BLOCK}`, 'a.md', base);
  expect(blocks[0]?.line).toBe(9);
  expect(errorsOf(`${FRONT}${FENCE}shotdoc\n- swipe: x\n${FENCE}\n`)[0]).toMatch(/^a\.md:9 \(step 1\)/);
});

test('a document without front matter parses as before', () => {
  const blocks = parseDocument(BLOCK, 'a.md', base);
  expect(blocks[0]?.steps[0]).toMatchObject({ defaults: { hide: [], mask: [] } });
});

test('a front matter error stops the build, and is reported with block errors', () => {
  const m = errorsOf(`---\nshotdoc: {defalts: {}}\n---\n\n${FENCE}shotdoc\n- swipe: x\n${FENCE}\n`);
  expect(m).toHaveLength(2);
  expect(m[0]).toMatch(/^a\.md: the front matter `shotdoc` has unknown key `defalts`/);
  expect(m[1]).toMatch(/^a\.md:5 \(step 1\).*swipe/);
});

describe('named targets from the front matter', () => {
  const FRONT = '---\nshotdoc:\n  targets:\n    settings: "div.app > section"\n    avatar: img.avatar\n---\n\n';

  test('a name is available to every block', () => {
    const blocks = parseDocument(
      `${FRONT}${FENCE}shotdoc\n- click: {named: settings}\n${FENCE}\n\n${FENCE}shotdoc\n- click: {named: settings}\n${FENCE}\n`,
      'a.md',
      base,
    );
    const named = { kind: 'named', name: 'settings', target: { kind: 'css', selector: 'div.app > section' } };
    expect(blocks.map((b) => b.steps[0])).toEqual([
      { n: 1, kind: 'click', target: named },
      { n: 1, kind: 'click', target: named },
    ]);
  });

  test('a screenshot may use names for its target and mask', () => {
    const [block] = parseDocument(
      `${FRONT}${FENCE}shotdoc\n- screenshot: {name: s, target: {named: settings}, mask: [{named: avatar}]}\n${FENCE}\n`,
      'a.md',
      base,
    );
    expect(block?.steps[0]).toMatchObject({
      target: { kind: 'named', name: 'settings' },
      mask: [{ kind: 'named', name: 'avatar' }],
    });
  });

  test('a bare string equal to a name fails with the suggestion and the block line', () => {
    const m = errorsOf(`${FRONT}${FENCE}shotdoc\n- click: settings\n${FENCE}\n`);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatch(/^a\.md:8 \(step 1\): .*write `\{named: settings\}` .* or `\{selector: settings\}`/);
  });

  test('an unknown name fails validation', () => {
    expect(errorsOf(`${FRONT}${FENCE}shotdoc\n- click: {named: setings}\n${FENCE}\n`)[0]).toMatch(
      /\(step 1\): target refers to `setings`, which is not a named target/,
    );
  });

  test('without front matter a document parses as before, and a name is unknown', () => {
    expect(parseDocument(`${FENCE}shotdoc\n- click: settings\n${FENCE}\n`, 'a.md', base)[0]?.steps[0]).toEqual({
      n: 1,
      kind: 'click',
      target: { kind: 'css', selector: 'settings' },
    });
    expect(errorsOf(`${FENCE}shotdoc\n- click: {named: settings}\n${FENCE}\n`)[0]).toMatch(
      /no named targets are defined/,
    );
  });
});

describe('one mistake in the named targets is reported once, with the cause', () => {
  const doc = (targets: string, steps: string) =>
    `---\nshotdoc:\n  targets: ${targets}\n---\n\n${FENCE}shotdoc\n${steps}\n${FENCE}\n`;

  test('an invalid name is left out, so a selector with the same text is still a selector', () => {
    expect(errorsOf(doc('{"#save": h1}', '- click: "#save"'))).toEqual([
      'a.md: `shotdoc.targets` has the invalid name `#save`: use only letters, digits, hyphens, and underscores',
    ]);
  });

  test('targets that are not a mapping make each use point back at that, not say no names are defined', () => {
    const m = errorsOf(doc('[a, b]', '- click: {named: a}'));
    expect(m).toEqual([
      'a.md: `shotdoc.targets` must be a mapping of names to targets',
      'a.md:6 (step 1): target uses `named: a`, but `shotdoc.targets` is not a mapping of names to targets',
    ]);
  });

  test('a name that uses a broken name says which one, through a chain of names', () => {
    const m = errorsOf(
      doc(
        '{settings: "", save: {role: button, within: {named: settings}}, top: {named: save}}',
        '- click: {named: save}\n- click: {named: top}',
      ),
    );
    expect(m).toHaveLength(3);
    expect(m[0]).toMatch(/`shotdoc\.targets\.settings` must not be empty/);
    expect(m[1]).toBe(
      'a.md:6 (step 1): target refers to the named target `save`, which uses `settings`, whose definition is invalid',
    );
    expect(m[2]).toBe(
      'a.md:6 (step 2): target refers to the named target `top`, which uses `settings`, whose definition is invalid',
    );
  });

  test('a name in a cycle says so', () => {
    expect(errorsOf(doc('{a: {named: b}, b: {named: a}}', '- click: {named: b}'))[1]).toBe(
      'a.md:6 (step 1): target refers to the named target `b`, which is in a cycle of named targets',
    );
  });
});
