## ADDED Requirements

### Requirement: Login check target forms
The `visible` check target MAY use `selector` and `within`. It SHALL NOT use `named` at any depth, because named targets are defined in a document's front matter, which the configuration file cannot see.

#### Scenario: Scoped check target
- **WHEN** `check.visible` is `{role: heading, name: Secure Area, within: "#content"}`
- **THEN** validation succeeds

#### Scenario: Named check target
- **WHEN** `check.visible` is `{named: welcome}`, or has `within: {named: main}`
- **THEN** validation fails before launching a browser and the message says named targets cannot be used in the configuration file
