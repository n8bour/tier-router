---
name: tier-router
description: >-
  Route coding, planning, research, and review subtasks across Top, Middle, and
  Low model tiers to maximize quota efficiency without losing output quality.
  Activate automatically on non-trivial or multi-step tasks (planning, feature
  implementation, multi-file refactors, debugging, code review, or parallel
  subtasks) across AGY, Claude Code, Codex, pi, omp, and custom harnesses.
  Also handles the explicit commands `/tier-router config`, `/tier-router
  reset`, and `/tier-router show` to (re)choose the Top/Middle/Low models from
  the harness's live model list.
---

# Tiered Model Router (`tier-router`)

Preserve user/company model quota (hourly, weekly, monthly) by reserving **Top**
models strictly for high-leverage planning and semantic review while delegating
most execution to **Middle** models and tiny/mechanical steps to **Low** models
and **zero-token** scripts.

Read [references/harnesses.md](./references/harnesses.md) for per-harness CLI
flags, `pi` / `omp` integration details, and headless invocation patterns.

---

## Commands · `/tier-router config | reset | show`

If the user invoked the skill with one of these arguments (`/tier-router config`,
`/skill:tier-router config`, or asked in plain words to change, switch, or reset
the tier models), run **only** the command below. Skip Step 0 and the pipeline.

| Command | Effect |
| :--- | :--- |
| `config` (alias `reconfigure`) | Pop up the model picker for all three tiers, populated from the harness's live models |
| `config top` / `middle` / `low` | Same, but only that tier is asked; the other two keep their value |
| `reset` | Delete the saved mapping, then run `config` so the user picks again (built-in defaults apply if they cancel) |
| `show` | Print the effective mapping and its source (`project` / `global` / `builtin`) |

Append `--project` to any of them to target `.agents/tier-router.json` in the
current workspace instead of the global `~/.config/tier-router/models.json`.

**Running the script from anywhere.** `<skill_dir>` is the absolute directory of
this `SKILL.md` (shown when the skill was loaded). Always call the helper by its
absolute path, e.g. `node "<skill_dir>/scripts/tier_config.mjs" ...`. NEVER ask
the user to `cd` into the install folder. The global config is cwd-independent;
for `--project`, add `--project-dir "<workspace root>"` if the cwd is not it.

### `config` flow

1. **Detect the harness** (`agy`, `claude`, `codex`, `omp`, `pi`, or the custom name).
2. **Read the current mapping:**
   ```bash
   node "<skill_dir>/scripts/tier_config.mjs" get --harness <harness>
   ```
   Exit code 2 means nothing is configured yet; there is no current value to preselect.
3. **Discover the live models** with the harness's own listing command (table in
   [references/harnesses.md](./references/harnesses.md#4-listing-live-models)).
   Use only chat-capable models the user can actually run; never invent IDs.
   If a saved ID is not in the live list, say so and do not preselect it.
4. **Show the native interactive picker** (`ask`, `ask_question`,
   `AskUserQuestion`, `request_user_input`, or equivalent), NOT plain text:
   - One single-select control per tier being configured (**Top**, **Middle**,
     **Low**), every option a live model. Use a dropdown/`select` when the list is
     long.
   - Preselect the current value; for an unconfigured tier preselect the best fit
     (strongest reasoning for Top, balanced coder for Middle, fastest/cheapest for Low).
   - Fall back to a numbered list only if the harness has no picker tool.
   - If the user cancels, change nothing.
5. **Save only what changed** (omitted tiers keep their current value):
   ```bash
   node "<skill_dir>/scripts/tier_config.mjs" set --harness <harness> [--top <m>] [--middle <m>] [--low <m>] [--project]
   ```
6. **Confirm** by running `get` again and reporting the new Top/Middle/Low and the source.

### `reset` flow

1. Run `node "<skill_dir>/scripts/tier_config.mjs" reset --harness <harness> [--project]`.
2. Run the `config` flow above so the user can pick again right away. For `agy`,
   `claude`, and `codex` the built-in defaults apply if they cancel; for `pi`,
   `omp`, and custom harnesses the next routed task asks again.

### `show` flow

Run `get --harness <harness>` and `list`, and report the effective mapping, its
`source`, and any project override that shadows the global value.

---

## Step 0 · Smart Triage (Avoid Orchestration Waste)

Before routing or spawning workers, check scope:

- **Direct execution (no delegation):** Quick questions, reading 1–2 files, or a
  trivial single-file edit (< 5 minutes, <= 2 coupled files). Spawning multiple
  agents for a 10-second task burns more quota than answering directly.
- **Tiered routing (use this skill):** Any task involving planning + multi-file
  implementation, parallel subtasks, complex debugging, unfamiliar codebase
  exploration, or high-risk changes requiring independent review.

---

## Step 1 · Detect Harness & Resolve Tier Models

Identify the active harness and resolve the three tiers (**Top**, **Middle**,
**Low**):

| Tier | Role | AGY (Exact ID / Subagent Tier) | Claude Code | Codex | Other (`pi`, `omp`, custom) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Top** | Plan, architecture, high-risk review, escalation | `gemini-4-neon-high` (or `medium`) / `pro` | `opus` | `sol` | Saved config or **ask user** |
| **Middle** | Core coding, tests, debugging, multi-file edits | `gemini-4-hydrogen-medium` (or `high`) / `flash` | `sonnet` | `terra` | Saved config or **ask user** |
| **Low** | Literal lookups, boilerplate, mechanical edits (gate-passing only; default is Middle) | `gemini-3.8-flash-medium` (or `low`) / `flash_lite` | `haiku` | `luna` | Saved config or **ask user** |

### Custom Harness Resolution (`pi`, `omp`, or Unknown Harness)

1. Check for a saved mapping using the helper script (or read the JSON files directly):
   ```bash
   node <skill_dir>/scripts/tier_config.mjs get --harness <harness_name>
   ```
   Lookup order: `.agents/tier-router.json` (project override) -> `~/.config/tier-router/models.json` (global user config).
2. If no mapping exists for `<harness_name>`:
   - **Discover the user's live available models first** from the active harness (e.g., harness model-listing tool/CLI or local settings such as `~/.pi/agent/models.json` / `settings.json`, `~/.omp/agent/settings.json`, `agy models`, etc. — see [references/harnesses.md](./references/harnesses.md)). Never invent unavailable model IDs.
   - **Use the harness's native interactive picker / choice UI** (e.g., `ask_question`, `AskUserQuestion`, `request_user_input`, `select`, or equivalent TUI picker) — **not plain text** — to present three single-select pickers (**Top**, **Middle**, **Low**) populated with the user's actual available models (putting the best-fit recommendation first for each tier). Only fall back to a numbered list if the harness has no interactive picker tool.
   - Persist their choices immediately so future sessions never prompt again:
     ```bash
     node <skill_dir>/scripts/tier_config.mjs set --harness <harness_name> --top <model> --middle <model> --low <model>
     ```

### Reconfiguring Saved Models

To change, switch, or reset the saved models at any time, follow
[Commands · `/tier-router config | reset | show`](#commands--tier-router-config--reset--show).
Also run the `config` flow when a saved model no longer appears in the live model
list.

---

## Step 2 · Classify Subtasks by Tier

| Work Type | Tier | Why |
| :--- | :--- | :--- |
| Requirement alignment, architecture, DAG/ticket split, risk assessment | **Top** | One bad plan wastes 10x worker quota downstream |
| Semantic diff review, edge-case audit, security/auth/data-integrity check | **Top** | Catches subtle bugs before merge |
| Unblocking a subtask stuck after 2 Middle attempts | **Top** | Targeted rescue instead of blind retries |
| Multi-file feature code, API/UI wiring, unit & integration tests, bug fixes | **Middle** | High code-quality-per-quota ratio for bulk execution |
| Behavioral discovery ("how/where does X work"), root-causing from logs/errors, summaries that feed a decision, config with runtime effect, any single-file code change needing judgment | **Middle** | Wrong answers here silently corrupt the plan; a rerun costs more than the Low savings |
| Literal lookups (find files/symbols/usages by name or pattern), extracting exact lines from logs, boilerplate from an existing template, mechanical renames, docstrings/comments, version bumps | **Low** | Fast, cheap, keeps Top/Middle context clean |
| `git diff`, test suite, typecheck, lint, build, format check | **0-Token Script** | Deterministic pass/fail costs zero model quota |

### Default Is Middle · Low Eligibility Gate

**Middle is the default execution tier.** Low is an *opt-in downgrade*, not the
starting point. Route a subtask to Low **only if every check below is true**;
if any is false or unclear, use Middle:

1. **Fully specified:** the prompt states exactly what to find or write (names,
   patterns, template, target paths). The worker makes no design, diagnosis, or
   prioritization choices.
2. **Mechanical:** the change is copy/pattern-shaped (rename, boilerplate,
   docstring, literal search) and needs no reasoning about runtime behavior.
3. **Cheaply checkable:** a script or a glance verifies the result (tests,
   typecheck, grep, diff of a few lines).
4. **Low blast radius:** a wrong result is caught before it is acted on; it
   does not feed a plan, a root-cause claim, or a review verdict unchecked.

**Never Low**, regardless of size: debugging or root-cause analysis, writing or
fixing tests, logic changes (even one line), cross-file behavior questions,
public API / schema / auth / data changes, ambiguous or underspecified requests,
and summarizing code the next step will rely on.

**Tie-break:** "Would a wrong answer here force a Middle rerun?" → yes or
unsure means Middle. Saving a Low call is never worth a Middle redo.

---

## Step 3 · Execute & Route by Harness

### Current-Session Role Alignment

Adapt to whatever model the main session is already running on:

- **Session is Top** (`Neon` / `Opus` / `Sol`): Act strictly as **Planner + Orchestrator + Reviewer**. Delegate literal lookups (per the Low gate) to **Low**, and all investigation, coding, and testing to **Middle**.
- **Session is Middle** (`Hydrogen` / `Sonnet` / `Terra`): Perform standard implementation and investigation yourself (or parallelize with **Middle** workers). Offload only gate-passing mechanical work (literal search, boilerplate, renames) to **Low**, and **escalate Planning (if complex) and Final Review (if high-risk/multi-file) up to Top**.
- **Session is Low** (`Flash` / `Haiku` / `Luna`): Handle tiny tasks directly; escalate multi-file or architectural work up to **Middle**/**Top**.

### Antigravity (AGY) Routing Mechanics

Choose the lightest mechanism that fits the task:

1. **Single or sequential delegation (`invoke_subagent`) / Scripted fan-out (`run_workflow`):**
   - Pass `Model="pro"` for **Top**, `Model="flash"` for **Middle** (default), `Model="flash_lite"` for **Low** (gate-passing work only).
   - Ideal for isolated bug fixes and behavioral research (`Middle`), literal file/symbol lookups (`Low`), or focused diff review (`Top`).
2. **Parallel multi-file work or exact model pinning (`swarm`):**
   - **This skill explicitly authorizes calling the `swarm` tool** when a task has 2+ parallelizable workstreams or requires exact model pinning (`Neon` vs `Hydrogen` vs `Flash`).
   - Run `swarm(action:"models", all:true)` first to verify exact model names, then pin:
     - **Top / Verifier**: `gemini-4-neon-high` (or `gemini-4-neon-medium`), `workspace: "inherit"`
     - **Middle / Implementer**: `gemini-4-hydrogen-medium` (or `gemini-4-hydrogen-high`), `workspace: "share"`
     - **Low / Helper**: `gemini-3.8-flash-medium` (or `gemini-3.8-flash-low`)
3. **Exact-model headless escalation (`agy -p`):**
   - When outside `/swarm` and you need a specific model ID (e.g., running a `gemini-4-neon-high` plan/audit from a `Hydrogen` session, or offloading a `gemini-3.8-flash-low` task from a `Neon` session):
     ```bash
     agy -p --model gemini-4-neon-high "<focused prompt with diff/spec>"
     agy -p --model gemini-3.8-flash-low "<focused literal-lookup or boilerplate prompt>"
     ```
   - See [references/harnesses.md](./references/harnesses.md) for Claude Code (`Agent` tool / `claude -p`), Codex (`codex exec -m`), `pi`, and `omp` commands.

---

## Step 4 · Standard 4-Stage Pipeline

For any non-trivial task, follow this loop:

1. **Locate (Low, literal only) + Plan (Top):**
   - If the codebase area is unfamiliar, run a **Low** subagent only for exact file/symbol lookups that pass the gate; anything requiring understanding of how code behaves goes to **Middle** (saves Top context tokens).
   - Use **Top** to produce a concise plan: goal, non-goals, disjoint file ownership (if parallel), exact verification command, and risk level (`low` | `high`).
2. **Execute (Middle; Low only if the gate passes):**
   - Give each worker **only** its task contract, target file paths, and verification command—never dump the entire conversation history.
   - Require a concise structured return (`status`, `changed_files`, `verify_output`, `blocker`).
3. **Deterministic Gate (0 Tokens):**
   - Run the proving tests, typecheck, and linter **before** any Top review.
   - If checks fail, send only the exact error tail back to **Middle**. Low may fix trivial lint/syntax errors only when the error names the exact line and fix.
4. **Semantic Review (Top, High-Risk or Multi-File Only):**
   - For `risk: low` single-concern edits where deterministic tests give full coverage, skip LLM review and finish.
   - For `risk: high` or multi-file changes, pass **only** the plan/spec + `git diff` + test result to **Top** for a `PASS` / `REJECT` audit.

---

## Step 5 · Quota-Protection Guardrails

- **Max 2 retries per subtask:** Never let a cheap model spin in a retry loop (2 failed attempts cost more than 1 escalation). Any Low attempt that hits ambiguity escalates to Middle immediately, without retrying on Low. After 2 failures on Middle -> escalate once to Top or stop and report the blocker.
- **Minimal context:** Never copy full transcripts or unrelated files into worker prompts.
- **Zero-token checks first:** Scripts catch syntax, types, scope leaks, and failing assertions for free.
- **Verify exact model IDs:** Before pinning in a new environment, run the harness model list (`agy models`, `swarm(action:"models", all:true)`, etc.) rather than guessing unavailable IDs.
- **Pre-route check:** Before assigning a subtask, apply the Low gate in Step 2. If it is unclear, assign Middle. Routing a task down and then escalating it costs more than routing it to Middle once.

---

## Mistakes to avoid

- 2026-12-03: Log/error mining, file summaries, codebase discovery, and simple config edits were routed to Low, and the diagnoses and summaries that fed the plan came back wrong. Default every subtask to Middle and use Low only after all four gate checks pass, because a wrong Low answer forces a Middle rerun that costs more than the Low call saved.
- 2026-12-03: A Low attempt that hit ambiguity was retried on Low (the old rule allowed 2 failures on Low before escalating). Escalate a Low subtask to Middle on its first ambiguity and never retry it on Low, because two failed Low attempts plus the escalation cost more than routing it to Middle once.
- 2026-11-30: Reconfiguring tier models assumed the user was inside the plugin install folder, and the user asked for `/tier-router config` to work from anywhere. Call the helper by its absolute path under `<skill_dir>` and never ask the user to `cd`, because the install lives in a version-keyed plugin cache the user never works in.
- 2026-11-29: Unconfigured harnesses (`pi`, `omp`) were asked for Top/Middle/Low model IDs as plain text. Discover the live model list and present it in the harness's native picker, never invent IDs, because typed IDs can name models the user cannot run.
