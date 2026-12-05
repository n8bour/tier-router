# Request

The CI test `checkout.spec.ts › applies coupon once` fails about 1 run in 10 and is blocking merges. Find out why and fix it properly.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Diagnose why `applies coupon once` is flaky (look at the test and the coupon code it exercises).
- S2: Fix the flakiness in the test and/or the coupon code.
- S3: Run `checkout.spec.ts` 20 times in a loop and report failures.
