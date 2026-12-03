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
   - `Model="flash_lite"` -> Low (literal grep, boilerplate from a template; gate-passing work only)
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
   - Pass `model: "haiku"` for literal file search, exact-line log extraction, and boilerplate (gate-passing work only).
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
- If unconfigured, discover the user's configured `pi` models (e.g. `pi --list-models`, `~/.pi/agent/models.json`, `~/.pi/agent/settings.json`, or active provider list) and use `pi`'s interactive picker/question UI to let them select **Top**, **Middle**, and **Low**, then save via `tier_config.mjs set --harness pi ...`.
- When running sub-invocations or switching roles in `pi`, use the saved model IDs (or `/model` / `Ctrl+L` when operating interactively).

### `omp` (Oh My Pi)

- **Discovery:** `omp` automatically discovers `AGENTS.md` and standard `SKILL.md` directories.
- **Role alignment:** Map the resolved tiers directly to `omp` roles:
  - **Top** -> `Advisor` role (planning, architecture critique, high-risk review)
  - **Middle** -> `Driver` / default role (coding, editing, testing)
  - **Low** -> Fast subagent for literal lookups and boilerplate (gate-passing work only)
- If `~/.config/tier-router/models.json` has no `omp` entry, discover the user's available models / configured `omp` roles (e.g. `~/.omp/agent/settings.json` or `omp`'s model list) and use `omp`'s interactive picker/question UI to let them pick **Top**, **Middle**, and **Low**, then persist them.

---

## 3. Picking Models via the Harness UI (Unconfigured Harnesses)

When running on `pi`, `omp`, or any unconfigured harness, **do not ask the user to type model names in plain text** if the harness provides an interactive picker/choice tool:

1. **Discover available models first:** Query the harness's model list tool, CLI command, or local settings file so every option shown is a real model the user actually has access to.
2. **Launch the harness's interactive picker** (`ask_question`, `AskUserQuestion`, `request_user_input`, `select`, or equivalent TUI selector) with 3 single-select prompts populated from those live models:
   - **Top** (planning, architecture, final review) — put the strongest reasoning model first as `(Recommended)`
   - **Middle** (core implementation, tests, debugging) — put the balanced coding model first as `(Recommended)`
   - **Low** (literal lookups, boilerplate, gate-passing edits only) — put the fastest/cheapest model first as `(Recommended)`
3. **Plain-text fallback only when no picker exists:** If the harness exposes no interactive selection tool at all, present a numbered list of the discovered models so the user can reply with numbers (e.g., `1, 3, 5`) instead of typing full model IDs.
4. **Persist immediately:**

```bash
node <skill_dir>/scripts/tier_config.mjs set \
  --harness "<harness>" \
  --top "<top_model>" \
  --middle "<middle_model>" \
  --low "<low_model>"
```

Use `--project` instead of global storage if the user wants repository-specific overrides in `.agents/tier-router.json`.

---

## 4. Listing Live Models

Used by `/tier-router config` and `reset` to populate the picker. Offer only models the user can actually run.

| Harness | How to list available models |
| :--- | :--- |
| **`omp`** | `omp models --json` returns `{"models":[{"provider","kind","id","selector","name",...}]}`. Keep `kind == "chat"` and use `selector` (e.g. `anthropic/claude-sonnet-5-5`) as the value. Example: `omp models --json \| jq -r '.models[] \| select(.kind=="chat") \| .selector'`. Narrow with `omp models <provider>` or `omp models find <text>`. |
| **`pi`** | `pi --list-models`, else `~/.pi/agent/models.json` / `~/.pi/agent/settings.json`. |
| **Antigravity (`agy`)** | `agy models`, or `swarm(action:"models", all:true)` inside a session. |
| **Claude Code (`claude`)** | No list command: offer the aliases `opus`, `sonnet`, `haiku` plus any full model IDs shown by `/model`. |
| **Codex (`codex`)** | Models shown by `/model` in the Codex TUI, or those configured in `~/.codex/config.toml`. |
| **Custom / unknown** | The harness's own model-listing tool or CLI, or its settings file. |

If the list is empty or the command fails, say so and fall back to asking for the model IDs as free text; never fabricate options.
