# Tasks

## 1. Capture

- [ ] 1.1 In `src/run/capture.ts`, wait for two animation frames, with the usual timeout, immediately before a viewport capture (after effects are applied), failing with a message that says the page was not drawn; verify with `npm run typecheck`
- [ ] 1.2 Add a fixture that counts animation frames and a test in `test/run/capture.test.ts` showing a viewport screenshot straight after `goto` lets at least two frames pass and writes the image; confirm the test fails without 1.1
- [ ] 1.3 Add a test, using a fixture in which animation frames never run, that a viewport screenshot fails after the timeout with the "not drawn" message and writes no image

## 2. Checks

- [ ] 2.1 Run `npm run format`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run smoke:package` and verify all pass
- [ ] 2.2 Run the stress recipe from issue #37 (the two test files in three processes at once) for at least 8 rounds and verify there are no "Unable to capture screenshot" errors
