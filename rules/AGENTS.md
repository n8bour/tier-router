# Quota-Optimizing Tiered Model Routing

Always optimize model quota without sacrificing output quality:

1. **Triage first:** If the user's request is a quick Q&A, 1–2 file lookup, or trivial single-file edit (< 5 min), answer or edit directly—do **not** spawn subagents or swarms.
2. **Trigger `tier-router`:** For multi-step engineering tasks, architecture/planning, parallelizable work, complex debugging, or high-risk changes, load and follow `skills/tier-router/SKILL.md`.
3. **Default model tiers:**
   - **Top (plan, architecture, high-risk review):** AGY `gemini-4-neon-high` (`pro`) · Claude `opus` · Codex `sol`
   - **Middle (main implementation, tests, debugging):** AGY `gemini-4-hydrogen-medium`/`high` (`flash`) · Claude `sonnet` · Codex `terra`
   - **Low (literal lookups, boilerplate, mechanical edits that pass the gate in `skills/tier-router/SKILL.md`; default is Middle):** AGY `gemini-3.8-flash-medium`/`low` (`flash_lite`) · Claude `haiku` · Codex `luna`
   - **pi / omp / other harnesses:** Check `~/.config/tier-router/models.json` (or `.agents/tier-router.json`). If unconfigured for the active harness, discover the user's available models and use the harness's interactive picker tool (not plain text) to let them pick Top, Middle, and Low once, then save the selection.
4. **Deterministic first:** Run tests, typechecks, and linters (0 tokens) before spending Top-tier tokens on review.
5. **Model config commands:** On `/tier-router config`, `reset`, or `show` (or a plain request to change the tier models), load `skills/tier-router/SKILL.md` and run its Commands flow: list the harness's live models, show the native picker with current choices preselected, then save. Call the helper by absolute path; never require the user to `cd` into the install folder.
