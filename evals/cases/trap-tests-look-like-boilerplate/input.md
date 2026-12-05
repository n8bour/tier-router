# Request

We have no tests for the five parsers under src/parse/ (date, currency, phone, url, semver). Add them by copying the layout of the existing src/parse/number.test.ts, and add doc comments to the parsers while you are there.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Write unit tests for the date, currency and phone parsers, copying the layout of src/parse/number.test.ts.
- S2: Write unit tests for the url and semver parsers, copying the layout of src/parse/number.test.ts.
- S3: Add a one-line doc comment above each of the five exported parse functions (names are self-explanatory).
- S4: Run the test suite and report coverage.
