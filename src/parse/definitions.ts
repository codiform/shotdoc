import { type Names, NameTable, type Resolution, unavailableNames } from './names.js';
import { isMap, NAME_RE, NAME_RULE, parseTarget, StepError } from './steps.js';
import type { Target } from './types.js';

const INVALID = 'whose definition is invalid';
const IN_CYCLE = 'which is in a cycle of named targets';

/**
 * Reads `shotdoc.targets`, a mapping of names to targets. Returns the names, each with the target it
 * stands for or the reason it cannot be used, and every problem found, each reported once.
 */
export function readTargets(value: unknown): { names: Names; errors: string[] } {
  if (!isMap(value)) {
    return {
      names: unavailableNames('`shotdoc.targets` is not a mapping of names to targets'),
      errors: ['`shotdoc.targets` must be a mapping of names to targets'],
    };
  }
  return new Definitions(value).read();
}

/** The name where a problem is, and why it cannot be used. */
interface Cause {
  name: string;
  reason: string;
}

/** Thrown through the definitions that form a cycle, until it reaches the one that started it. */
class Cycle extends Error {
  constructor(readonly names: string[]) {
    super('cycle');
  }
}

/** Thrown to a definition that uses a name whose problem has already been reported. */
class Reported extends Error {
  constructor(readonly cause: Cause) {
    super('reported');
  }
}

/**
 * The definitions in one `shotdoc.targets`. Each is parsed with every name in scope, so a definition
 * may use a name defined after it. A name is parsed when first needed and remembered. A name met
 * again while it is still being parsed closes a cycle, which is reported once with every name in it.
 * A definition that uses a name whose problem was already reported fails quietly, so each problem is
 * reported once, and the reason it cannot be used names the name where the problem is. A key that is
 * not a valid name is reported and left out, so it is never mistaken for a name.
 *
 * While definitions are parsed they see the names through `inScope`, whose resolver throws (`Cycle`
 * or `Reported`) instead of returning: that stops the definition being parsed, and everything in
 * between (`parseTarget` and the target parsers it calls) lets anything but a `StepError` through.
 * The names returned by `read()` are settled and never throw.
 */
class Definitions {
  private readonly errors: string[] = [];
  private readonly valid: string[];
  /** Each name parsed so far: its target, or where the problem that stops it being used is. */
  private readonly done = new Map<string, { target: Target } | { cause: Cause }>();
  /** The names being parsed, outermost first. */
  private readonly parsing: string[] = [];
  /** The names as the definitions see them. A name that cannot be used throws, failing its users. */
  private readonly inScope: Names;

  constructor(private readonly raw: Record<string, unknown>) {
    this.valid = Object.keys(raw).filter((name) => {
      if (NAME_RE.test(name)) {
        return true;
      }
      this.errors.push(`\`shotdoc.targets\` has the invalid name \`${name}\`: ${NAME_RULE}`);
      return false;
    });
    this.inScope = new NameTable(this.valid, (name) => this.resolve(name));
  }

  /** Parses every definition. The names returned answer for each, without throwing. */
  read(): { names: Names; errors: string[] } {
    for (const name of this.valid) {
      try {
        this.resolve(name);
      } catch (e) {
        if (!(e instanceof Reported)) {
          throw e;
        }
      }
    }
    const settled = (name: string): Resolution => {
      const r = this.done.get(name)!;
      if ('target' in r) {
        return r;
      }
      const { cause } = r;
      return { invalid: cause.name === name ? cause.reason : `which uses \`${cause.name}\`, ${cause.reason}` };
    };
    return { names: NameTable.of(new Map(this.valid.map((name) => [name, settled(name)]))), errors: this.errors };
  }

  private resolve(name: string): Resolution {
    const known = this.done.get(name);
    if (known) {
      if ('target' in known) {
        return known;
      }
      throw new Reported(known.cause);
    }
    const at = this.parsing.indexOf(name);
    if (at >= 0) {
      throw new Cycle([...this.parsing.slice(at), name]);
    }
    this.parsing.push(name);
    try {
      const target = parseTarget(this.raw[name], `\`shotdoc.targets.${name}\``, this.inScope);
      this.done.set(name, { target });
      return { target };
    } catch (e) {
      throw this.failed(name, e);
    } finally {
      this.parsing.pop();
    }
  }

  /**
   * Records why `name` cannot be used, after `e` stopped its parsing, and reports the problem when it
   * starts here. Returns what to throw on to the definitions that use `name`.
   */
  private failed(name: string, e: unknown): unknown {
    if (e instanceof StepError) {
      this.errors.push(e.message);
      return this.mark(name, { name, reason: INVALID });
    }
    if (e instanceof Cycle) {
      const reported = this.mark(name, { name, reason: IN_CYCLE });
      if (e.names[0] !== name) {
        return e; // the cycle closes further out: keep unwinding to the name that started it
      }
      const cycle = e.names.map((n) => `\`${n}\``).join(' → ');
      this.errors.push(`the named targets in \`shotdoc.targets\` refer to each other in a cycle: ${cycle}`);
      return reported;
    }
    if (e instanceof Reported) {
      return this.mark(name, e.cause);
    }
    return e;
  }

  private mark(name: string, cause: Cause): Reported {
    this.done.set(name, { cause });
    return new Reported(cause);
  }
}
