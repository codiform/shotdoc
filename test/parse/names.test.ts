import { describe, expect, test } from 'vitest';
import { CONFIG_NAMES, NameTable, NO_NAMES, type Resolution, unavailableNames } from '../../src/parse/names.js';
import { describeTarget, type Target } from '../../src/parse/types.js';

const settings: Target = { kind: 'css', selector: 'div.app > section' };
const named = (name: string, target: Target): Target => ({ kind: 'named', name, target });

describe('describeTarget', () => {
  test('a named target gives its name and what it stands for, with inner names by name', () => {
    const save = named('save', {
      kind: 'role',
      role: 'button',
      name: 'Save',
      within: named('settings', settings),
    });
    expect(describeTarget(save)).toBe('save (role=button name="Save" within settings)');
  });

  test('a name that stands for another name is expanded one level only', () => {
    expect(describeTarget(named('outer', named('inner', settings)))).toBe('outer (inner)');
  });

  test('within is described after the target, and a named target keeps its own within outside', () => {
    expect(describeTarget({ kind: 'label', label: 'Amount', within: { kind: 'css', selector: 'form.payment' } })).toBe(
      'label="Amount" within css=form.payment',
    );
    expect(describeTarget({ ...named('row', { kind: 'css', selector: 'li' }), within: named('list', settings) })).toBe(
      'row (css=li) within list',
    );
  });

  test('targets without names or scope are described as before', () => {
    expect(describeTarget({ kind: 'css', selector: '#save' })).toBe('css=#save');
    expect(describeTarget({ kind: 'role', role: 'button' })).toBe('role=button');
  });
});

describe('NameTable', () => {
  const parent = NameTable.of(new Map([['shared', { target: settings }]]));
  const own = NameTable.of(
    new Map<string, Resolution>([
      ['email', { target: { kind: 'label', label: 'Email' } }],
      ['broken', { invalid: 'whose definition is invalid' }],
    ]),
    parent,
  );

  test('resolves a name, and misses one that is not defined', () => {
    expect(own.resolve('email')).toEqual({ target: { kind: 'label', label: 'Email' } });
    expect(own.resolve('nope')).toBeUndefined();
    expect(own.has('nope')).toBe(false);
  });

  test('delegates to its parent, and its own definition wins', () => {
    expect(own.resolve('shared')).toEqual({ target: settings });
    const shadow = NameTable.of(new Map([['shared', { target: { kind: 'text', text: 'x' } as Target }]]), parent);
    expect(shadow.resolve('shared')).toEqual({ target: { kind: 'text', text: 'x' } });
  });

  test('a name that cannot be used is defined and gives its reason', () => {
    expect(own.has('broken')).toBe(true);
    expect(own.resolve('broken')).toEqual({ invalid: 'whose definition is invalid' });
  });

  test('has() never resolves, and resolve asks only about its own names', () => {
    const asked: string[] = [];
    const lazy = new NameTable(['a'], (name) => {
      asked.push(name);
      return { target: settings };
    });
    expect(lazy.has('a')).toBe(true);
    expect(asked).toEqual([]);
    expect(lazy.resolve('b')).toBeUndefined();
    expect(lazy.resolve('a')).toEqual({ target: settings });
    expect(asked).toEqual(['a']);
  });

  test('lists every name, its own and its parent’s', () => {
    expect(own.list().sort()).toEqual(['broken', 'email', 'shared']);
  });

  test('the empty table defines nothing; unavailable names define nothing and resolve every name to the reason', () => {
    expect(NO_NAMES.list()).toEqual([]);
    expect(NO_NAMES.resolve('x')).toBeUndefined();
    expect(CONFIG_NAMES.has('x')).toBe(false);
    expect(CONFIG_NAMES.resolve('x')).toEqual({ unavailable: expect.stringMatching(/configuration file/) });
    expect(unavailableNames('because').resolve('anything')).toEqual({ unavailable: 'because' });
  });

  test('a table layered over unavailable names keeps the restriction for names it does not define', () => {
    const layered = NameTable.of(new Map([['own', { target: settings }]]), CONFIG_NAMES);
    expect(layered.resolve('own')).toEqual({ target: settings });
    expect(layered.resolve('other')).toEqual({ unavailable: expect.stringMatching(/configuration file/) });
  });
});
