/**
 * An element on the page. Any kind may have `within`: the element is then looked for only inside the
 * elements `within` matches. A `named` target keeps its name, for messages, next to the target the
 * name stands for, which was resolved when the document was validated.
 */
export type Target = (
  | { kind: 'css'; selector: string }
  | { kind: 'role'; role: string; name?: string }
  | { kind: 'text'; text: string }
  | { kind: 'label'; label: string }
  | { kind: 'named'; name: string; target: Target }
) & { within?: Target };

export type WaitCondition =
  | { kind: 'visible'; target: Target }
  | { kind: 'hidden'; target: Target }
  | { kind: 'text'; text: string }
  | { kind: 'network' }
  | { kind: 'ms'; ms: number };

export const ANNOTATION_KINDS = ['highlight', 'arrow', 'badge'] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];
export const ARROW_SIDES = ['left', 'right', 'top', 'bottom'] as const;
export type ArrowSide = (typeof ARROW_SIDES)[number];

export const TRIM_SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type TrimSide = (typeof TRIM_SIDES)[number];
/** How far one side moves inward: CSS pixels, or a percentage of the target's width or height. */
export type TrimAmount = { px: number } | { percent: number };
export type Trim = Partial<Record<TrimSide, TrimAmount>>;

/** Something drawn over one element in one screenshot. `from` is only meaningful for an arrow. */
export interface Annotation {
  kind: AnnotationKind;
  target: Target;
  color?: string;
  from?: ArrowSide;
}

/** Effects a document declares once for every screenshot in it (its front matter's `shotdoc.defaults`). */
export interface Defaults {
  hide: Target[];
  mask: Target[];
  maskColor?: string;
}

export const NO_DEFAULTS: Defaults = { hide: [], mask: [] };

interface Base {
  /** 1-based position within the block. */
  n: number;
}

export type Step =
  | (Base & { kind: 'goto'; url: string })
  | (Base & { kind: 'click'; target: Target })
  | (Base & { kind: 'dblclick'; target: Target })
  | (Base & { kind: 'hover'; target: Target })
  | (Base & { kind: 'unhover' })
  | (Base & { kind: 'fill'; target: Target; value: string })
  | (Base & { kind: 'press'; key: string; target?: Target })
  | (Base & { kind: 'wait'; condition: WaitCondition })
  | (Base & {
      kind: 'screenshot';
      name: string;
      target?: Target;
      include: Target[];
      /** Cut from the target's area only, before included elements and annotations are added. */
      trim?: Trim;
      /** Elements made invisible, keeping their space, for this capture only. */
      hide: Target[];
      /** Elements covered by a solid block for this capture only. */
      mask: Target[];
      maskColor?: string;
      /** Drawn over the page for this capture only, in order. */
      annotate: Annotation[];
      /** The document's defaults that apply to this screenshot: empty when it opted out with `defaults: false`. */
      defaults: Defaults;
      padding?: number;
      alt?: string;
    });

export interface Block {
  /** 1-based line of the opening fence. */
  line: number;
  /** 0-based first line of the block in the source. */
  startLine: number;
  /** 0-based line after the closing fence. */
  endLine: number;
  steps: Step[];
}

/**
 * Describes a target for messages. A name is expanded to what it stands for only at the top level:
 * names inside that expansion, and in `within`, are shown by name.
 */
export function describeTarget(t: Target, expand = true): string {
  const own = describeKind(t, expand);
  return t.within ? `${own} within ${describeTarget(t.within, false)}` : own;
}

function describeKind(t: Target, expand: boolean): string {
  switch (t.kind) {
    case 'css':
      return `css=${t.selector}`;
    case 'role':
      return t.name !== undefined ? `role=${t.role} name="${t.name}"` : `role=${t.role}`;
    case 'text':
      return `text="${t.text}"`;
    case 'label':
      return `label="${t.label}"`;
    case 'named':
      return expand ? `${t.name} (${describeTarget(t.target, false)})` : t.name;
  }
}
