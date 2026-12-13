## MODIFIED Requirements

### Requirement: Targets
A step that refers to a page element SHALL accept a target written as a selector string, or as a mapping with exactly one of `selector`, `role` (with optional `name`), `text`, `label`, or `named`, plus optional `within`. A selector, bare or under `selector`, SHALL use Playwright's selector syntax, including CSS extensions such as `:has-text()` and `>>` chaining. A bare string SHALL always be a selector. A target SHALL resolve to exactly one element when the step runs.

#### Scenario: Role target
- **WHEN** a click step's target is `{role: button, name: Save}` and one such button exists
- **THEN** that button is clicked

#### Scenario: Selector mapping
- **WHEN** a click step's target is `{selector: "#save"}`
- **THEN** it behaves exactly as the target `"#save"`

#### Scenario: Target matches several elements
- **WHEN** a target matches more than one element
- **THEN** the step fails and the message states the number of matches and the target

#### Scenario: Scoping one of several identical elements
- **WHEN** three rows each hold a checkbox with the same name and a click step's target is a selector that picks the checkbox in the row containing a given text
- **THEN** only that row's checkbox is clicked

#### Scenario: Invalid target shape
- **WHEN** a target mapping has none of `selector`, `role`, `text`, `label`, or `named`
- **THEN** validation fails before launching a browser

#### Scenario: More than one kind of target
- **WHEN** a target mapping has two of `selector`, `role`, `text`, `label`, and `named`, such as `{named: row, selector: ":has-text('X')"}`
- **THEN** validation fails before launching a browser and the message says a target takes exactly one of them

### Requirement: Document front matter
A source document MAY begin with a YAML front-matter block: a line of exactly `---` as the first line of the file, closed by a line of `---` or `...`. shotdoc SHALL read only the `shotdoc` key, which SHALL be a mapping whose only known keys are `defaults` and `targets`; other front-matter keys SHALL be ignored. Front matter that is not valid YAML, or a `shotdoc` that is not a mapping, or an unknown key under it, SHALL fail validation.

#### Scenario: No front matter
- **WHEN** a document does not start with `---`
- **THEN** it is parsed as before, with no defaults and no named targets

#### Scenario: Other keys ignored
- **WHEN** the front matter has `title: Guide` and a valid `shotdoc` key
- **THEN** validation succeeds and `title` plays no part

#### Scenario: Invalid YAML
- **WHEN** the front matter is not valid YAML
- **THEN** validation fails before launching a browser and the message says the front matter is invalid

#### Scenario: Unknown shotdoc key
- **WHEN** the front matter has `shotdoc: {defalts: {}}`
- **THEN** validation fails and the message names the key and lists the known keys

#### Scenario: Rule later in the document
- **WHEN** a line of `---` appears after the first line and the document has no front matter
- **THEN** it is an ordinary thematic break and no front matter is read

#### Scenario: Block line numbers
- **WHEN** a shotdoc block follows a five-line front-matter block
- **THEN** errors in that block report its line in the whole file, front matter included

## ADDED Requirements

### Requirement: Named target definitions
`shotdoc.targets` SHALL be a mapping from names to targets, each in any form a target accepts. A name SHALL contain only letters, digits, hyphens, and underscores. The names SHALL be available to every block in the document. A key that is not a valid name, or a value that is not a valid target, SHALL fail validation before a browser is launched, naming the key.

#### Scenario: Names defined
- **WHEN** the front matter has `shotdoc: {targets: {settings: "div.app > section", email: {label: Email}}}`
- **THEN** validation succeeds

#### Scenario: Not a mapping
- **WHEN** `shotdoc.targets` is a list or a string
- **THEN** validation fails before launching a browser and the message says it must be a mapping of names to targets

#### Scenario: Invalid name
- **WHEN** `shotdoc.targets` has a key `save button`
- **THEN** validation fails and the message names the key and states which characters are allowed

#### Scenario: Invalid definition
- **WHEN** a name's value is not a valid target
- **THEN** validation fails before launching a browser and the message names the name

### Requirement: Referring to a named target
A mapping with `named` SHALL refer to a name defined in `shotdoc.targets` and SHALL behave as the target that name stands for. It SHALL be accepted everywhere a target is, including `hide`, `mask`, `include`, `annotate`, `wait`, `press`, `within`, `shotdoc.defaults`, and other definitions. A name that is not defined SHALL fail validation before a browser is launched.

#### Scenario: Named target in several blocks
- **WHEN** `settings` is defined in the front matter and two different blocks each click `{named: settings}`
- **THEN** both clicks act on the element `settings` stands for

#### Scenario: Named target in screenshot options
- **WHEN** a screenshot has `target: {named: settings}` and `mask: [{named: avatar}]`
- **THEN** validation succeeds and both names are used as their definitions

#### Scenario: Unknown name
- **WHEN** a step's target is `{named: setings}` and no such name is defined
- **THEN** validation fails before launching a browser and the message names the step and the unknown name

#### Scenario: Definition uses another name
- **WHEN** `save` is defined as `{role: button, name: Save, within: {named: settings}}`
- **THEN** a step targeting `{named: save}` acts on the Save button inside `settings`

#### Scenario: Element found again at each use
- **WHEN** a step clicks `{named: save}`, the page then replaces that element with a new one (by re-rendering or by navigating to a page that has one), and a later step clicks `{named: save}` again
- **THEN** the later click acts on the new element

#### Scenario: Cycle among definitions
- **WHEN** `a` is defined as `{named: b}` and `b` as `{selector: li, within: {named: a}}`
- **THEN** validation fails before launching a browser and the message names the names in the cycle

#### Scenario: Message names the target
- **WHEN** a step whose target is `{named: save}` fails because the target matched several elements or never appeared
- **THEN** the message gives the name `save` and what it stands for

### Requirement: Bare string matching a defined name
A bare selector string that is exactly the same as a name defined in `shotdoc.targets` SHALL fail validation before a browser is launched. The message SHALL name the string and suggest `{named: <name>}` to use the name or `{selector: <name>}` to use it as a selector.

#### Scenario: Name written as a bare string
- **WHEN** `settings` is a defined name and a step's target is `settings`
- **THEN** validation fails and the message suggests `{named: settings}` or `{selector: settings}`

#### Scenario: Bare string inside within
- **WHEN** `settings` is a defined name and a target is `{role: button, within: settings}`
- **THEN** validation fails with the same suggestion

#### Scenario: Explicit selector of the same text
- **WHEN** `form` is a defined name and a target is `{selector: form}`
- **THEN** validation succeeds and the target is the selector `form`

### Requirement: Scoping a target with within
A target mapping MAY have `within`, whose value is a target in any form. The target SHALL then match only elements inside the elements the `within` target matches. The `within` target MAY match more than one element; only the resulting element SHALL have to be unique. A `within` value that is not a valid target SHALL fail validation before a browser is launched.

#### Scenario: Field inside a region
- **WHEN** a fill step's target is `{label: Amount, within: "form.payment"}` and the page has an Amount field inside and outside that form
- **THEN** only the field inside `form.payment` is filled

#### Scenario: Selector relative to the region
- **WHEN** a click step's target is `{selector: "> div > button:nth-child(3)", within: {named: settings}}`
- **THEN** the selector is matched from the elements `settings` stands for, and the button is clicked

#### Scenario: Scope matches several elements
- **WHEN** `within` matches several rows and exactly one of them contains a Save button
- **THEN** the step acts on that Save button

#### Scenario: Result still not unique
- **WHEN** `within` matches three rows and each row holds a checkbox matched by the target
- **THEN** the step fails and the message states the number of matches and the target

#### Scenario: Invalid within
- **WHEN** a target has `within: {colour: red}`
- **THEN** validation fails before launching a browser and the message names `within`
