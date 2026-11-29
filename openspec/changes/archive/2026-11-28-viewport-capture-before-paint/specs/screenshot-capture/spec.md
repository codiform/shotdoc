# Spec Delta

## MODIFIED Requirements

### Requirement: Capture waits for readiness
A screenshot SHALL NOT be taken until its target and every included element are visible and have stopped moving. A screenshot without a target SHALL NOT be taken until the page has been drawn. Authors MAY use the wait step to wait for other conditions, such as changed text.

#### Scenario: Element still animating in
- **WHEN** the target slides into place when the page loads
- **THEN** the screenshot shows it in its final position

#### Scenario: Target never becomes visible
- **WHEN** the target stays hidden for the whole timeout
- **THEN** the step fails and names the target

#### Scenario: Viewport screenshot straight after loading a page
- **WHEN** a screenshot without a target is the first step after a `goto`, and the page has not been drawn yet
- **THEN** the capture waits for the page to be drawn and the image is written

#### Scenario: Page is never drawn
- **WHEN** a screenshot without a target is taken and the page draws nothing for the whole timeout
- **THEN** the step fails and the message says the page was not drawn
