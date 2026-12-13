# Proposal

## Why

In an app with no good hooks for its elements (no `data-testid`, weak roles and labels), targets turn into long structural selectors such as `div.app > div > div:nth-child(2) > section`. The same ones repeat across blocks. YAML anchors only help within one block, because each block is parsed on its own (issue #33). There is also no way to write "this field, inside that region" without repeating the region's whole selector in every target that needs it (issue #12).

## What Changes

- The front matter gains `shotdoc.targets`, a mapping from names to targets. The names are defined once and can be used in every block of the document.
- A new target form, `{named: <name>}`, refers to a defined name. It is accepted everywhere a target is: steps, `hide`, `mask`, `include`, `annotate`, `wait`, `press`, and `shotdoc.defaults`.
- A new target form, `{selector: "..."}`, means the same as a bare selector string. It exists so that a selector can sit in a mapping next to `within`.
- Any target mapping can take an optional `within` key, whose value is any target. The step's element is looked for inside the elements `within` matches. The `within` target may match several elements; only the element the step acts on must be unique.
- Definitions can use other names (`settingsSave: {within: {named: settings}, role: button, name: Save}`).
- A bare string is always a selector, inside `within` too. A bare string that is exactly the same as a defined name fails validation, and the message suggests `{named: ...}` or `{selector: ...}`. This catches the likely mistake without guessing.
- These fail validation before a browser is launched: an unknown name, a cycle among definitions, a bad name, and a definition that is not a valid target.
- Error messages for a named target give the name and what it stands for.
- The README documents named targets and `within`. It also documents YAML anchors for reuse within a block, and gives advice on asking an app's developers for better hooks (the documentation tasks from #33).

Not in this change:
- Narrowing a named target to one of its matches, by combining keys or with a `hasText` filter (#44).
- Project-wide names in `shotdoc.config.yaml`. The lookup is designed so that #21 can add it as a lower layer. Until then, the login check's `visible` target can use `within` and `selector` but not `named`, and saying so gives a clear message rather than "unknown name".
- Defining names inside blocks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `block-language`: the Targets requirement gains the `selector`, `named`, and `within` forms. The Document front matter requirement accepts `targets` as a second key under `shotdoc`. A new requirement covers named-target definitions: their syntax, references between names, and validation.
- `saved-login`: a new requirement, Login check target forms, says the `visible` check target may use `selector` and `within` but not `named`, because names are defined per document.

## Impact

- Code: `src/parse/types.ts` (the `Target` type and `describeTarget`), `src/parse/steps.ts` (`parseTarget` and the parsers that call it, which now need the name table), `src/parse/frontmatter.ts` (reads `shotdoc.targets`), `src/parse/document.ts` (passes the names to each block), and `src/run/targets.ts` (`locate` resolves `within` by chaining from an outer locator).
- Existing documents: unaffected. Every target that is valid today keeps its meaning.
- Docs: `README.md`. The TodoMVC example adopts named targets and `within`, so there is a working document that uses them. The images it produces should not change.
- Config: `src/config.ts` parses `auth.check.visible` with no names and rejects `named` with its own message.
- No new dependencies. Scoping uses Playwright's locator chaining.
- Issue #12: this change provides a `within` form. What is left of #12 is whether scoping to a text match should mean its row or container, and that can be decided there.
