import { type Locator, type Page, errors as pwErrors } from 'playwright';
import { ShotdocError } from '../errors.js';
import { describeTarget, type Target } from '../parse/types.js';
import { TIMEOUT_MS } from './session.js';

/**
 * Builds the locator for a target, from the page or from an outer locator. The element is looked for
 * inside the elements `within` matches, or in the whole root when there is no `within`. A named
 * target is located as the target it stands for, inside the named target's own `within` when it has
 * one. A locator is a query that runs again at every action, so nothing found here is kept between
 * uses.
 */
export function locate(outer: Page | Locator, t: Target): Locator {
  const root = t.within ? locate(outer, t.within) : outer;
  switch (t.kind) {
    case 'css':
      return root.locator(t.selector);
    case 'role':
      return root.getByRole(t.role as Parameters<Page['getByRole']>[0], t.name !== undefined ? { name: t.name } : {});
    case 'text':
      return root.getByText(t.text);
    case 'label':
      return root.getByLabel(t.label);
    case 'named':
      return locate(root, t.target);
  }
}

/** Turns a Playwright failure into a short reason an author can act on. */
export function explain(e: unknown, what: string): ShotdocError {
  if (e instanceof ShotdocError) {
    return e;
  }
  const msg = e instanceof Error ? e.message : String(e);
  const strict = /resolved to (\d+) elements/.exec(msg);
  if (strict) {
    return new ShotdocError(
      `${what} matched ${strict[1]} elements but must match exactly one; make the target more specific`,
    );
  }
  if (e instanceof pwErrors.TimeoutError || /Timeout \d+ms exceeded/.test(msg)) {
    return new ShotdocError(`timed out after ${TIMEOUT_MS / 1000}s waiting for ${what}`);
  }
  // Playwright prefixes its messages with the call name, such as `locator.click: `; drop it.
  return new ShotdocError((msg.split('\n')[0] ?? msg).replace(/^locator\.\w+: /, ''));
}

export { describeTarget };
