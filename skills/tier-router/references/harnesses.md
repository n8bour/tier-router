# Harness Reference & Dispatch Matrix

Detailed model tier mappings and dispatch commands for every supported agent harness.

---

## 1. Canonical Tier Defaults

| Harness | Top (Plan / Review) | Middle (Main Work) | Low (Tiny / Mechanical) |
| :--- | :--- | :--- | :--- |
| **Antigravity (`agy`)** | `gemini-4-neon-high` (or `gemini-4-neon-medium`) / `pro` | `gemini-4-hydrogen-medium` (or `gemini-4-hydrogen-high`) / `flash` | `gemini-3.8-flash-medium` (or `gemini-3.8-flash-low`) / `flash_lite` |
| **Claude Code (`claude`)** | `opus` | `sonnet` | `haiku` |
| **Codex (`codex`)** | `sol` | `terra` | `luna` |
| **`pi`** | Configured via user prompt (`~/.config/tier-router/models.json`) | Configured via user prompt | Configured via user prompt |
| **`omp` (Oh My Pi)** | Configured via user prompt (maps well to `Advisor` role) | Configured via user prompt (maps well to `Driver` role) | Configured via user prompt (maps well to fast subagents) |
| **Other / Unknown** | Ask user once & save | Ask user once & save | Ask user once & save |

> Always verify live model identifiers with the harness's model-listing command when available (e.g., `agy models`, `swarm(action:"models", all:true)`, `/model`).

---

## 2. Per-Harness Dispatch Patterns

### Antigravity (`agy`)

1. **`invoke_subagent` (single focused delegation):**
   - `Model="pro"` -> Top (plan, architecture, semantic diff audit)
   - `Model="flash"` -> Middle (feature coding, unit tests, bug fixes)
   - `Model="flash_lite"` -> Low (codebase grep, log summarization, boilerplate)
2. **`run_workflow` (scripted fan-out / pipeline):**
   - `agent(..., model="pro" | "flash" | "flash_lite")`
3. **`swarm` (parallel `share` worktrees + exact model IDs):**
   - Call `swarm(action:"models", all:true)` before spawning.
   - Pin workers to exact IDs:
     - Top Verifier: `gemini-4-neon-high`, `workspace: "inherit"`
     - Middle Worker: `gemini-4-hydrogen-medium` (or `gemini-4-hydrogen-high`), `workspace: "share"`
     - Low Helper: `gemini-3.8-flash-medium` (or `gemini-3.8-flash-low`)
4. **Headless escalation (`agy -p`):**
   - Escalate planning or final review from a Middle session:
     ```bash
     agy -p --model gemini-4-neon-high --mode plan "<planning prompt>"
     ```
   - Offload a small mechanical task from a Top session:
     ```bash
     agy -p --model gemini-3.8-flash-low "<focused task prompt>"
     ```

### Claude Code (`claude`)

1. **Built-in `Agent` / `Task` tool:**
   - Pass `model: "opus"` for planning/review subagents.
   - Pass `model: "sonnet"` for implementation workers.
   - Pass `model: "haiku"` for file search, log extraction, and tiny edits.
2. **Headless CLI:**
   ```bash
   claude -p --model opus "<planning or review prompt>"
   claude -p --model sonnet "<implementation contract>"
   claude -p --model haiku "<discovery or boilerplate prompt>"
   ```

### Codex (`codex`)

1. **Subagent / Headless execution:**
   ```bash
   codex exec -m sol "<planning or review prompt>"
   codex exec -m terra "<implementation contract>"
   codex exec -m luna "<discovery or boilerplate prompt>"
   ```
   If the workspace or Codex CLI uses different provider-qualified model IDs, check configured models or ask the user and save an override under `"codex"` in `~/.config/tier-router/models.json`.

### `pi` (`@earendil-works/pi-coding-agent`)

- **Installation:** `pi` reads `./skills` from `package.json` (`"pi": { "skills": ["./skills"] }`) or `~/.pi/agent/skills/tier-router`.
- **Model selection:** Because `pi` supports 15+ providers and user-configured models, check `node <skill_dir>/scripts/tier_config.mjs get --harness pi` first.
- If unconfigured, ask the user which configured `pi` models they want for **Top**, **Middle**, and **Low**, then save them via `tier_config.mjs set --harness pi ...`.
- When running sub-invocations or switching roles in `pi`, use the saved model IDs (or `/model` / `Ctrl+L` when operating interactively).

### `omp` (Oh My Pi)

- **Discovery:** `omp` automatically discovers `AGENTS.md` and standard `SKILL.md` directories.
- **Role alignment:** Map the resolved tiers directly to `omp` roles:
  - **Top** -> `Advisor` role (planning, architecture critique, high-risk review)
  - **Middle** -> `Driver` / default role (coding, editing, testing)
  - **Low** -> Fast subagent / background discovery & boilerplate
- If `~/.config/tier-router/models.json` has no `omp` entry, ask the user once to confirm their **Top / Middle / Low** models (or confirm `omp`'s configured Advisor/Driver/Fast models) and persist them.

---

## 3. Asking the User for Unconfigured Harnesses

When running on `pi`, `omp`, or an unknown harness with no saved mapping, ask one concise question:

> "To optimize quota on `<harness>`, which models should `tier-router` use for each tier?
> 1. **Top** (planning, architecture, final review)
> 2. **Middle** (core implementation, tests, debugging)
> 3. **Low** (file discovery, boilerplate, tiny edits)"

Then immediately persist the answer:

```bash
node <skill_dir>/scripts/tier_config.mjs set \
  --harness "<harness>" \
  --top "<top_model>" \
  --middle "<middle_model>" \
  --low "<low_model>"
```

Use `--project` instead of global storage if the user wants repository-specific overrides in `.agents/tier-router.json`.
