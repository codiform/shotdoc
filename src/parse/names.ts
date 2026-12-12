import type { Target } from './types.js';

/**
 * What a name stands for: its target; or, for a defined name, why it cannot be used, phrased to
 * follow "refers to the named target `x`," (such as "whose definition is invalid"); or, when no name
 * may be used at all, why not, phrased to follow "uses `named: x`, but".
 */
export type Resolution = { target: Target } | { invalid: string } | { unavailable: string };

/**
 * The named targets a target may refer to with `{named: ...}`. A set of names answers what a name
 * stands for and may delegate to a parent, so a project-wide layer can sit beneath a document's own
 * names.
 */
export interface Names {
  /** What a name stands for, or undefined when it is not defined. */
  resolve(name: string): Resolution | undefined;
  /** Whether the name is defined, even if it cannot be used. Never resolves anything. */
  has(name: string): boolean;
  /** Every defined name, for messages. */
  list(): string[];
}

export class NameTable implements Names {
  private readonly own: ReadonlySet<string>;

  /** `resolveOwn` is asked only about the names in `own`. */
  constructor(
    own: Iterable<string>,
    private readonly resolveOwn: (name: string) => Resolution,
    private readonly parent?: Names,
  ) {
    this.own = new Set(own);
  }

  /** A table of names already resolved. */
  static of(resolutions: ReadonlyMap<string, Resolution>, parent?: Names): NameTable {
    return new NameTable(resolutions.keys(), (name) => resolutions.get(name)!, parent);
  }

  resolve(name: string): Resolution | undefined {
    return this.own.has(name) ? this.resolveOwn(name) : this.parent?.resolve(name);
  }

  has(name: string): boolean {
    return this.own.has(name) || (this.parent?.has(name) ?? false);
  }

  list(): string[] {
    return [...new Set([...this.own, ...(this.parent?.list() ?? [])])];
  }
}

/** No names defined. */
export const NO_NAMES: Names = NameTable.of(new Map());

/** No names defined, and none can be used, for this reason: every name resolves to it. */
export const unavailableNames = (unavailable: string): Names => ({
  resolve: () => ({ unavailable }),
  has: () => false,
  list: () => [],
});

/** For targets in the configuration file, which cannot see any document's names. */
export const CONFIG_NAMES = unavailableNames('named targets cannot be used in the configuration file');
