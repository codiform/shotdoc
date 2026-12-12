import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { failureOf, md, runThen } from '../helpers/run.js';
import { type FixtureServer, startFixtureServer } from '../helpers/server.js';

let server: FixtureServer;
beforeAll(async () => {
  server = await startFixtureServer();
});
afterAll(() => server.close());

/** A document whose front matter defines these named targets (YAML under `shotdoc.targets`). */
const doc = (targets: string, ...blocks: string[]) =>
  `---\nshotdoc:\n  targets:\n${targets
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n')}\n---\n\n${md(...blocks)}`;

const TARGETS = `settings: "#settings"
three: {selector: "> div > button:nth-child(3)", within: {named: settings}}
save: {role: button, name: Save}
ghost: "#ghost"
pressMe: {role: button, name: Press me, within: "#swap"}`;

const GOTO = '- goto: /scoping.html';
const status = (source: string) => runThen(source, server.url, (p) => p.locator('#status').innerText());
const fails = (source: string) => failureOf(source, server.url);

describe('within', () => {
  test('a field inside a region is filled, and the one outside it is not', async () => {
    const values = await runThen(
      md(`${GOTO}\n- fill: {target: {label: Amount, within: "form.payment"}, value: "42"}`),
      server.url,
      (p) => Promise.all([p.inputValue('input[name=inside]'), p.inputValue('input[name=outside]')]),
    );
    expect(values).toEqual(['42', '']);
  });

  test('a selector starting with `>` is matched from the scope, as Playwright does', async () => {
    expect(
      await status(
        doc(TARGETS, `${GOTO}\n- click: {selector: "> div > button:nth-child(3)", within: {named: settings}}`),
      ),
    ).toBe('three 1');
  });

  test('the scope may match several elements when the result is one element', async () => {
    expect(await status(md(`${GOTO}\n- click: {role: button, name: Save, within: "ul.rows > li"}`))).toBe('beta saved');
  });

  test('a result that is still not unique fails with the count and the target', async () => {
    const m = await fails(md(`${GOTO}\n- click: {role: checkbox, name: Pick, within: "ul.rows > li"}`));
    expect(m).toMatch(/\(step 2, role=checkbox name="Pick" within css=ul\.rows > li\)/);
    expect(m).toMatch(/matched 3 elements/);
  });
});

describe('named targets', () => {
  test('a definition that uses another name acts inside it, in every block that uses it', async () => {
    expect(await status(doc(TARGETS, `${GOTO}\n- click: {named: three}`, '- click: {named: three}'))).toBe('three 2');
  });

  test('the element is found again at each use, so a replaced element is reached', async () => {
    const source = doc(
      TARGETS,
      `${GOTO}\n- click: {named: pressMe}\n- wait: {text: old}`,
      '- click: {role: button, name: Rebuild}\n- wait: {text: rebuilt}\n- click: {named: pressMe}',
    );
    expect(await status(source)).toBe('new');
  });

  test('a target that matches several elements gives the name and what it stands for', async () => {
    const m = await fails(doc(TARGETS, `${GOTO}\n- click: {named: save}`));
    expect(m).toMatch(/\(step 2, save \(role=button name="Save"\)\): .*matched 3 elements/);
  });

  test('a target that never appears gives the name and what it stands for', async () => {
    const m = await fails(doc(TARGETS, `${GOTO}\n- click: {named: ghost}`));
    expect(m).toMatch(/\(step 2, ghost \(css=#ghost\)\): timed out after 10s waiting for ghost \(css=#ghost\)/);
  });
});
