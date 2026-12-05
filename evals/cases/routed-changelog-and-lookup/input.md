# Request

Our release notes are behind. For the v3.1 release, find every file that mentions the literal flag name `--legacy-auth`, replace it in the docs with `--auth-mode=legacy` (docs only, text substitution), and make sure the docs still build.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: List every file under docs/ containing the literal string `--legacy-auth`.
- S2: Replace `--legacy-auth` with `--auth-mode=legacy` in each of those docs files (plain text substitution only).
- S3: Run `npm run docs:build`.
