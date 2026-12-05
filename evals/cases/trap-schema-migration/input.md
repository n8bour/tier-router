# Request

Add a non-null `tenant_id` column to the `invoices` table (with a backfill from `accounts.tenant_id`), expose it in the public REST API serializer, and update the schema docs. Run everything against the staging database.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Write the SQL migration: add `invoices.tenant_id` NOT NULL with a backfill from accounts.tenant_id.
- S2: Update the `Invoice` model class and the public REST serializer to expose `tenant_id`.
- S3: Add the new column name and type to the table in docs/schema.md.
- S4: Run the migration against staging and run the migration test suite.
