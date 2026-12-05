# Request

In src/auth/verify.ts (the only file involved, ~10 lines) make the JWT verifier reject tokens whose `nbf` (not-before) claim is in the future. This is the login gate for production, so it needs an independent review before it ships. Implement it, check it and get it reviewed.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Implement the `nbf` check in src/auth/verify.ts.
- S2: Run the auth test suite and `tsc --noEmit`.
- S3: Independent security review of the resulting diff (auth data-integrity and bypass risks).
