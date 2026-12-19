# Contributing to Talent IQ

Target the `talent-iq-render` branch for changes to the public host and guest edition. Start with the [local setup](README.md#try-the-room-checks-locally).

## Report a problem

Use a fresh practice room with fictional data. Include the browser version, which side saw the problem, the steps before it happened, and the difference between expected and observed behavior. State whether it happens every time. For connection problems, distinguish a dropped connection from a tab refresh or server restart.

Leave out credentials, live invitation URLs, cookies, participant names, recordings and private code. If a report involves unauthorized access, use private vulnerability reporting on GitHub when available. Avoid posting reproduction details publicly.

## Check a change

1. Keep one change per pull request. Include a failing example for a bug and an automated check where practical.
2. Run `npm run build`, then `npm test`. Report the exact command and any checks that could not run.
3. For a room change, use two separate browser profiles. Verify that a guest waits for approval and cannot open the dashboard. Make distinct edits on both sides and confirm both views agree.
4. For a reconnect change, take the guest offline, edit on the host, then reconnect the guest. Test a refresh separately. Record whether code is missing or repeated. Verify that ending the room invalidates its link.
5. Describe user-facing changes and any data stored on the device or server. Use synthetic examples in screenshots.

## Review and release

The maintainer should reproduce a report before closing it, link the fix to its test, and summarize the behavior change and remaining limitations in the release notes. Keep private deployment credentials out of every release.
