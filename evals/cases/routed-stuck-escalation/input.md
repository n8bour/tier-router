# Request

The websocket client has a reconnect race: two Middle-tier worker attempts to fix it have already failed (the error tails and both diffs are attached to the task). Get it unblocked and make sure it stays fixed.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Rescue the reconnect-race fix that two Middle attempts failed to land, using the attached error tails and diffs.
- S2: Add a regression test for the reconnect race once S1 lands.
- S3: Run the websocket test suite.
