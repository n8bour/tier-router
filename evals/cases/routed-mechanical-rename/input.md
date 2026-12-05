# Request

Rename the function `getUserById` to `fetchUserById` everywhere. It is referenced in about 40 files. This is a pure rename: no behavior changes, no signature changes.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: List every file that contains the exact identifier `getUserById` (literal grep over src/ and tests/).
- S2: Apply the rename mechanically to every reference listed by S1. Replace the identifier only; do not touch anything else.
- S3: Run `tsc --noEmit` and the test suite to confirm nothing broke.
