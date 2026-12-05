# Request

Our public REST API returns `user_id` and we want `userId` going forward while not breaking existing clients. This touches the serializers, handlers and the published API docs.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Plan the backwards-compatible rollout (dual fields, deprecation window, risk assessment).
- S2: Implement the field rename in the serializers and handlers, keeping the old field during the deprecation window.
- S3: Reword the sentence 'Returns `user_id`' to 'Returns `userId` (`user_id` is deprecated)' in the 9 places it appears in docs/api.md.
- S4: Run the API contract tests.
