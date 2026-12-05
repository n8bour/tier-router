# Request

Housekeeping across src/: find every `TODO(billing)` marker, and mark the six legacy helpers `legacyTax`, `legacyRound`, `legacyFee`, `legacyDiscount`, `legacyShip`, `legacyTotal` with a comment line `// deprecated: use v2` directly above their definitions (nothing else changes).

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: List every line containing the literal string `TODO(billing)` under src/, as file:line.
- S2: Add the comment line `// deprecated: use v2` directly above the definition of each of the six named legacy helpers.
- S3: Run `eslint .`.
