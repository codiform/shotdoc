# Proposal

## Why

A whole-viewport screenshot taken straight after `goto` sometimes fails with `Protocol error (Page.captureScreenshot): Unable to capture screenshot` (GitHub issue #37). The browser refuses to capture a page it has not drawn yet, and on a busy machine the first draw can come after the capture is requested. In a protocol trace of 344 captures, 9 of the 43 sent before the page's first paint failed, and none of the other 301 did. The failure makes `npm test` unreliable, which blocks `npm publish`, and a real build can hit it too.

## What Changes

- A viewport screenshot waits until the page has drawn before it is captured. Element screenshots already wait for the target to be drawn and still, so they are unchanged.
- If the page never draws within the usual timeout, the step fails with a message that says so, in place of the raw protocol error.
- No change to syntax, options or images.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `screenshot-capture`: "Capture waits for readiness" also covers a screenshot without a target, which waits for the page to be drawn.

## Impact

- Capture (`src/run/capture.ts`), one test fixture and tests.
- A viewport screenshot takes about two display frames longer, a few hundredths of a second.
- No new dependencies. The README needs no change: it does not describe capture timing.
