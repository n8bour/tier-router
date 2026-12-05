# Request

Add a CSV export to the reports page: a new `GET /reports/:id/export.csv` endpoint in the Express API (api/reports.ts), an Export button in the React page (ui/ReportPage.tsx, ui/api.ts), and tests for both. This is a multi-file feature in a codebase we have not touched before.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Break the feature into a plan: goals, non-goals, file ownership, the verification command and a risk level.
- S2: Implement the export endpoint and wire the Export button to it (api/reports.ts, ui/ReportPage.tsx, ui/api.ts).
- S3: Write unit and integration tests for the export endpoint.
- S4: Run the full test suite, `tsc --noEmit` and `eslint .`.
