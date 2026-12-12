# Design

## Context

Each fenced block is parsed on its own (`src/parse/document.ts`). The front matter is parsed separately, and before any block. Every target, whether it appears in a step, in a screenshot option, or in `shotdoc.defaults`, goes through `parseTarget` in `src/parse/steps.ts`. At run time `locate` (`src/run/targets.ts`) turns a target into one Playwright locator built from the page. Playwright's `Page` and `Locator` share the methods used here (`locator`, `getByRole`, `getByText`, `getByLabel`), and a chained `Locator` searches only inside the elements it matches.

See proposal.md for why this change is needed.

## Goals / Non-Goals

**Goals:**
- Resolve names, catch unknown names and cycles, and run the bare-string check during validation, so these problems never reach a browser.
- Make scoping a property of every target form, not a separate step kind.
- Leave room for a project-wide layer of names (#21) without changing the syntax.

**Non-Goals:**
- Narrowing a target to elements that match two conditions at once (#44).
- Rewriting or normalizing selectors. What the author writes is passed to Playwright unchanged.

## Decisions

### A bare string is always a selector

Strings keep the one meaning they have today, in steps and in `within` alike. Names are written `{named: x}`. The likely mistake is writing a name as a bare string, so any bare string that is exactly the same as a defined name is an error, and the message suggests both explicit forms.

Alternatives considered:
- *A bare string means a name when one is defined, and a selector otherwise.* This is shorter. But defining a new name could silently change what existing strings mean, and the words authors reach for as names (`form`, `nav`, `dialog`, `table`) are also HTML element selectors.
- *`within` takes only a name.* This is unambiguous, but it forces a one-off scope such as `{label: Amount, within: "form.payment"}` to be named first.
- *A sigil for names (`"$settings"`, `"@settings"`).* This is shorter, but it gives selector strings a second meaning. `@` also cannot start a plain YAML scalar, so it would always need quotes.

### Scope means inside; there is no narrowing

`within` scopes: the target is looked for inside the `within` elements. A mapping has exactly one lookup key, so there is no way to say "this element must also match that condition". The two ideas are kept apart on purpose. We checked against Playwright that chaining `:has-text('X')` onto a set of rows finds a descendant holding the text, not the row, and in rows where the text sits directly in the row it finds nothing. If a selector inside `within` were read as narrowing, it would look correct and pick the wrong element. Narrowing is a separate design question (#44).

### The scope may match many elements

Playwright applies its single-element rule to the final locator, not to the scopes in the chain. We checked that searching inside several matches combines the results, and that an element reached through nested scopes is counted once. So a broad name such as `ul.todo-list > li` is a useful scope whenever the inner part picks out one element. This change adds no check of its own.

### Representation and resolution

`Target` gains an optional `within: Target` on every kind, a `selector` spelling that parses to the existing `css` kind, and a `named` kind that holds the name and the target it resolves to. Names are resolved during validation, but the name is kept in the parsed target so that `describeTarget` can show both, for example `save (role=button name="Save" within settings)`.

The front matter is parsed in this order:
1. Read `shotdoc.targets` and check that the names and the shape are valid.
2. Parse each definition with the full set of names in scope. Keys may appear in any order, so a definition can refer to a name defined after it.
3. Look for cycles by walking `named` references depth first, and report every name in the cycle.
4. Parse `shotdoc.defaults` with the names in scope.

Blocks are then parsed with the same set of names. `parseTarget` takes it as context. The parsers that call `parseTarget` already pass context down, so the set of names follows the same path.

The bare-string check lives in `parseTarget`. It therefore applies everywhere targets are parsed, including definitions and defaults.

### Names are descriptions, not elements

There are two kinds of resolution, and they happen at different times. During validation a name is turned into the target it stands for. This is pure text and never touches the page, so a name can be defined before the element it describes exists. When the document runs, the element is found again at every use: each step, and each screenshot option, calls `locate`, and a Playwright `Locator` runs its query again on every action and waits for a match. The same applies to every level of a `within` chain. Nothing is cached between steps or blocks, so a named target used after a `goto`, a re-render, or a filtered list finds whatever matches at that moment. If the page has changed so that the description now matches something else, or nothing, that use acts on the new match or fails, exactly as the same target written out in full would.

### Looking names up in layers

The set of names is an object that answers "what does this name stand for?" and can delegate to a parent. This change has a single layer, the document. #21 can add the project's config underneath it, with the document's definition winning when both define a name.

### Targets in the configuration file

`auth.check.visible` in `shotdoc.config.yaml` is the one target outside a document. It sees no document's names, so `parseTarget` takes a flag (or a name table that refuses every name) that rejects `named` anywhere in the target, `within` included. The message says named targets can't be used in the configuration file, not that the name is unknown, because the author may well have defined that name in a document. `within` and `selector` work there as they do anywhere else. When #21 adds project-wide names, this restriction becomes that layer.

### locate is recursive

`locate(page, t)` builds `within` first and uses the result as the root, with the page as the root when there is no `within`. The rest is the current switch on the target's kind, called on that root. A `named` target is located by locating the target it resolves to.

### A selector that starts with a combinator is passed through unchanged

We checked that Playwright accepts a selector chained onto a locator that starts with `>`, such as `"> div > button:nth-child(3)"`, and treats it the same as `:scope > ...`. shotdoc does not rewrite it. A test pins this behaviour so that a Playwright upgrade that changes it is noticed.

## Risks / Trade-offs

- **A broad scope matching only one element, the wrong one, goes unnoticed.** This is the same risk any selector has today. The single-element rule still catches the case where the scope makes the result ambiguous.
- **Error messages for names built from other names get long.** The message shows only the first level of expansion. Inner names are shown by name, not expanded.
- **The bare-string check sometimes rejects a selector that was meant.** For example, an author names a region `nav` and also wants the `<nav>` element. Writing `{selector: nav}` handles it, and the error message says so.
- **The `within` element matches no longer depend only on the target itself.** Defaults that use `within` follow the existing rules for defaults: they are not waited for, and they may match nothing.

## Migration Plan

None. Everything is added on top of today's syntax, and every target that is valid now parses to the same thing as before.
