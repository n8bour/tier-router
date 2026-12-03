# tier-router

A cross-harness [Agent Skill](https://agentskills.io) and plugin that routes
planning, implementation, discovery, and review across **Top**, **Middle**, and
**Low** model tiers—preserving personal and company model quota (hourly, weekly,
or monthly) without sacrificing output quality.

Works natively across **Antigravity (`agy`)**, **Claude Code**, **Codex**,
**`pi`**, **`omp`**, **GitHub Copilot CLI**, **Cursor**, **OpenCode**, and any
other Agent Skills–compatible harness.

## Intent & Goal

Most coding sessions burn top-tier model quota on work that does not need it:
grepping files, reading build logs, scaffolding boilerplate, writing routine
glue code, or spinning in retries. On hourly, weekly, or team/company quotas,
running everything on your strongest model exhausts limits fast—while running
everything on a cheap model degrades architecture and misses subtle bugs.

`tier-router` solves this with four rules:

1. **Smart triage first.** Quick Q&A, 1–2 file lookups, and trivial edits
   (< 5 minutes) run directly without spawning subagents or swarms, so
   orchestration never costs more than the task itself.
2. **Top tier for leverage.** Reserve your strongest model (`Neon` / `Opus` /
   `Sol`) strictly for architecture, planning, high-risk semantic diff review,
   and unblocking stuck subtasks.
3. **Middle & Low tiers for volume.** Delegate bulk coding, debugging, and real
   tests to your Middle model (`Hydrogen` / `Sonnet` / `Terra`), and offload
   literal file lookups, boilerplate, doc updates, and mechanical edits that pass
   the Low gate in `SKILL.md` (`Gemini 3.8 Flash` / `Haiku` / `Luna`). Anything
   needing diagnosis or behavioral judgment stays on Middle.
4. **Zero-token gates before review.** Run tests, typechecks, and linters
   deterministically before spending a single Top-tier review token, with a hard
   2-retry circuit breaker per subtask.

## How It Works

```mermaid
flowchart TD
    U["User task"] --> T{"Smart Triage<br/>Quick Q&amp;A or ≤ 2 coupled files?"}
    T -- yes --> D["Execute directly<br/>(no orchestration overhead)"]
    T -- no --> H["Detect harness &amp; resolve tiers<br/>(builtin or saved config; ask once if custom)"]
    H --> P["Locate (Low, literal only) + Plan (Top)<br/>compact spec, file scope, verify cmd, risk"]
    P --> E["Execute subtasks<br/>Middle by default · Low only for gate-passing mechanical work"]
    E --> G{"Deterministic Gate (0 tokens)<br/>tests, typecheck, lint"}
    G -- "fail (< 2 retries)" --> E
    G -- "fail (= 2 retries)" --> X["Escalate one tier or report blocker"]
    G -- "pass, low risk" --> F["Done"]
    G -- "pass, high risk / multi-file" --> R{"Semantic Review (Top)<br/>diff + spec + test proof only"}
    R -- REJECT --> E
    R -- PASS --> F
```

## Default Model Matrix

| Tier | Role | Antigravity (`agy`) | Claude Code | Codex | `pi` / `omp` / Other |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Top** | Plan, architecture, high-risk review, escalation | `gemini-4-neon-high` (`pro`) | `opus` | `sol` | Ask user once & save |
| **Middle** | Core implementation, tests, debugging | `gemini-4-hydrogen-medium` (`flash`) | `sonnet` | `terra` | Ask user once & save |
| **Low** | Literal lookups, boilerplate, mechanical edits (gate-passing only) | `gemini-3.8-flash-medium` (`flash_lite`) | `haiku` | `luna` | Ask user once & save |

For `pi`, `omp`, or any other harness, `tier-router` checks
`.agents/tier-router.json` (project override) and
`~/.config/tier-router/models.json` (global user config). If no mapping exists
yet, it discovers the user's live available models from that harness and opens
the harness's native interactive picker (rather than plain text) so you can
select your Top, Middle, and Low models once and save them for all future
sessions.

## Install

### Antigravity (`agy`)

```bash
agy plugin install https://github.com/n8bour/tier-router
```

Installs both the lightweight always-on trigger rule (`rules/AGENTS.md`) and the
`tier-router` skill globally. Run the command again to update.

### Claude Code

```bash
claude plugin marketplace add n8bour/tier-router
claude plugin install tier-router@tier-router
```

Inside a session: `/plugin marketplace add n8bour/tier-router`, then
`/plugin install tier-router@tier-router`. Update with
`claude plugin update tier-router@tier-router`.

### Codex

```bash
codex plugin marketplace add n8bour/tier-router
```

Then open `/plugins` in Codex, select the `tier-router` marketplace, install
`tier-router`, and start a new session. Update with
`codex plugin marketplace upgrade`.

### omp (Oh My Pi)

```bash
omp plugin marketplace add n8bour/tier-router
omp plugin install tier-router@tier-router         # --scope project for one project
```

Invoke with `/skill:tier-router` (or let `omp` trigger it from its description).
Run `/reload-plugins` in an open session. Update with:

```bash
omp plugin marketplace update
omp plugin upgrade tier-router@tier-router
```

### pi

```bash
pi install git:github.com/n8bour/tier-router       # -l for one project
```

Invoke with `/skill:tier-router`. Project installs load once you trust the
project. Update with `pi update git:github.com/n8bour/tier-router`.

### GitHub Copilot CLI

```bash
copilot plugin install n8bour/tier-router
```

Update with `copilot plugin update tier-router`.

### Cursor, OpenCode, Gemini CLI, Cline, and others

Use the [skills CLI](https://github.com/vercel-labs/skills) to install into 40+
agents:

```bash
npx skills add n8bour/tier-router -g               # asks which agents; -a cursor to pick one
```

Drop `-g` for a project-only install. Update with `npx skills update`.

### Manual install

Clone once and link `skills/tier-router` into the harnesses you use:

| Harness | Global folder | Project folder |
| :--- | :--- | :--- |
| Antigravity (App, CLI, IDE) | `~/.gemini/config/skills/` | `.agents/skills/` |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.agents/skills/` | `.agents/skills/` |
| pi | `~/.pi/agent/skills/` or `~/.agents/skills/` | `.pi/skills/` or `.agents/skills/` |
| omp | `~/.omp/agent/skills/` or `~/.agents/skills/` | `.omp/skills/` |
| Cursor | `~/.cursor/skills/` or `~/.agents/skills/` | `.cursor/skills/` or `.agents/skills/` |
| OpenCode | `~/.config/opencode/skills/` or `~/.agents/skills/` | `.opencode/skills/` or `.agents/skills/` |

macOS / Linux:

```bash
git clone https://github.com/n8bour/tier-router ~/.local/share/tier-router
for d in ~/.agents/skills ~/.claude/skills ~/.gemini/config/skills; do
  mkdir -p "$d" && ln -s ~/.local/share/tier-router/skills/tier-router "$d/tier-router"
done
```

Windows (PowerShell; junctions require no admin rights):

```powershell
git clone https://github.com/n8bour/tier-router "$env:LOCALAPPDATA\tier-router"
foreach ($d in "$HOME\.agents\skills", "$HOME\.claude\skills", "$HOME\.gemini\config\skills") {
  New-Item -ItemType Directory -Force $d | Out-Null
  New-Item -ItemType Junction -Path "$d\tier-router" -Target "$env:LOCALAPPDATA\tier-router\skills\tier-router" | Out-Null
}
```

## Usage & Customizing Tier Models

Once installed, `tier-router` activates automatically on non-trivial, multi-step
tasks (or when explicitly invoked as `/tier-router` / `/skill:tier-router`).

### Slash commands (from any directory)

Choose or change your Top / Middle / Low models at any time, from any working
directory, with no need to locate the install folder:

| Command | What happens |
| :--- | :--- |
| `/tier-router config` | Opens your harness's native picker for Top, Middle, and Low, listing the models actually available on that harness, with your current choice preselected |
| `/tier-router config middle` | Same, for one tier only (`top`, `middle`, or `low`) |
| `/tier-router reset` | Clears the saved mapping, then opens the picker again |
| `/tier-router show` | Prints the effective mapping and whether it comes from project, global, or built-in |

Add `--project` to save to `.agents/tier-router.json` for the current repo
instead of the global `~/.config/tier-router/models.json`. On `omp` use
`/skill:tier-router config`.

### Helper script (optional)

The same operations are available through the bundled zero-dependency Node.js
helper, which the commands above call for you (run from the repo root, or use the
absolute path to `scripts/tier_config.mjs`):

```bash
# Inspect current resolution for a harness
node skills/tier-router/scripts/tier_config.mjs get --harness agy
node skills/tier-router/scripts/tier_config.mjs get --harness pi

# Save global mapping (~/.config/tier-router/models.json)
node skills/tier-router/scripts/tier_config.mjs set \
  --harness pi \
  --top "<top-model>" \
  --middle "<middle-model>" \
  --low "<low-model>"

# Save project-local override (.agents/tier-router.json)
node skills/tier-router/scripts/tier_config.mjs set \
  --harness omp \
  --top "<top-model>" \
  --middle "<middle-model>" \
  --low "<low-model>" \
  --project

# Change only one tier; the other two keep their current (saved or built-in) values
node skills/tier-router/scripts/tier_config.mjs set --harness claude --middle "sonnet"

# List all layers or reset a saved override
node skills/tier-router/scripts/tier_config.mjs list
node skills/tier-router/scripts/tier_config.mjs reset --harness pi
```

## Tests

```bash
node --test tests/test.mjs
```

## Layout

```text
tier-router/
├── plugin.json                        # Agent Plugins 1.0 & Antigravity manifest
├── package.json                       # pi / npm package manifest
├── .claude-plugin/                    # Claude Code & omp plugin + marketplace
│   ├── plugin.json
│   └── marketplace.json
├── .agents/plugins/                   # Codex marketplace
│   └── marketplace.json
├── assets/logo.svg                    # Plugin icon
├── rules/AGENTS.md                    # Lightweight always-on triage & trigger rule
├── skills/tier-router/
│   ├── SKILL.md                       # Full tiered-routing playbook
│   ├── references/harnesses.md        # Per-harness dispatch & role patterns
│   └── scripts/tier_config.mjs        # Global/project custom harness config helper
├── tests/test.mjs                     # Helper script test suite
├── README.md
└── LICENSE
```

## Releasing

- Claude Code, Codex, Antigravity, Copilot CLI, and `npx skills` track the Git
  repository directly—pushing to `main` publishes updates immediately.
- Bump `version` in `plugin.json`, `.claude-plugin/plugin.json`, and
  `package.json` for tagged releases.
- To also appear in the [pi package gallery](https://pi.dev/packages), run
  `npm publish`; `package.json` already includes the `pi-package` keyword.

## License

MIT
