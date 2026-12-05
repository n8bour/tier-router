# Request

Checkout is exhausting DB connections under load in three services (checkout-api, worker, billing-svc). Raise the connection pool in checkout-api and worker, ship patch releases of all three and run the load test.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: In checkout-api/config/db.yml change `pool.max` from 10 to 50 and `acquireTimeoutMs` from 3000 to 8000.
- S2: In worker/config/db.yml change `pool.max` from 10 to 50 and `acquireTimeoutMs` from 3000 to 8000.
- S3: Bump the patch version in the package.json of all three services (x.y.z -> x.y.z+1).
- S4: Run the load test (`npm run loadtest`).
