# Design

## Context

See proposal.md for the failure and the evidence. In `capture.ts`, every targeted screenshot goes through `waitUntilReady`, which resolves only after the element's box is unchanged across two consecutive animation frames, so the page has always drawn by then. A screenshot without a target skips that and calls `page.screenshot` at once. Hide, mask and annotation effects are applied before either path.

A side-by-side test of the fix below, in a temporary copy, ran the two most affected test files in 30 processes per version at the same moments: unchanged code had 8 capture errors in 6 processes, and the fixed code had none.

## Goals / Non-Goals

**Goals:** a viewport capture is never requested before the page has drawn; a page that never draws fails clearly.

**Non-Goals:** retrying failed captures; changing how the test suite is run (worker counts, retries); the time limit in the test "a default that matches nothing neither fails nor waits for the timeout", which also fails under very heavy load for an unrelated reason.

## Decisions

**Wait for two animation frames before a viewport capture.** A callback in the second frame runs after the first frame has been produced, which is the same guarantee targeted captures get. Alternatives considered:
- *Retry the capture when it fails.* It hides the cause, depends on matching an error message from the browser, and would also retry failures that are not this one.
- *Wait for the browser's first-paint event.* It is specific to one browser's protocol and is not sent again for later captures on the same page.
- *Limit the test suite's parallelism.* It makes the failure rarer in tests only, and leaves real builds exposed.

**Wait after the effects are applied, immediately before the capture.** The frames then also cover the hiding and annotation drawing that precede it. Every viewport capture waits, not only the first after a `goto`: it costs two frames and avoids tracking page state.

**The wait has the usual timeout.** A page in which frames never run fails after `TIMEOUT_MS` with a shotdoc error saying the page was not drawn, as `waitUntilReady` does for an element that keeps moving.

**Test with a fixture that controls frames.** The failure itself depends on machine load and cannot be reproduced on demand. The tests instead check the wait directly: a fixture that counts animation frames shows that a viewport capture let at least two pass, and a fixture that stops frames from running shows the timeout failure. The load-dependent failure is checked by hand with the recipe in issue #37.

## Risks / Trade-offs

- Two frames after the request is evidence-based, not a documented guarantee from the browser → the stress recipe is run before and after, and the issue stays open to reports.
- A page whose frames are suspended now fails after the timeout where it might have captured before → this only applies to pages that are not being drawn, where the capture is the one that fails today.
- The frame-stopping fixture overrides `requestAnimationFrame`, which other waits in the same step could also use → the fixture is used only for a viewport screenshot with no targets, hides, masks or annotations.
