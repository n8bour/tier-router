#!/usr/bin/env node
/**
 * Manage tiered model mappings for tier-router across agent harnesses.
 *
 * Lookup precedence:
 * 1. Project override: <project-dir>/.agents/tier-router.json
 * 2. Global user config: ~/.config/tier-router/models.json
 * 3. Built-in defaults for known harnesses (agy, claude, codex)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const GLOBAL_CONFIG_PATH = path.join(os.homedir(), ".config", "tier-router", "models.json");
const PROJECT_CONFIG_REL = path.join(".agents", "tier-router.json");

const BUILTIN_DEFAULTS = {
  agy: {
    top: "gemini-4-neon-high",
    middle: "gemini-4-hydrogen-medium",
    low: "gemini-3.8-flash-medium",
    subagent_top: "pro",
    subagent_middle: "flash",
    subagent_low: "flash_lite",
  },
  claude: {
    top: "opus",
    middle: "sonnet",
    low: "haiku",
  },
  codex: {
    top: "sol",
    middle: "terra",
    low: "luna",
  },
};

const HARNESS_ALIASES = {
  antigravity: "agy",
  "agy-cli": "agy",
  "claude-code": "claude",
  claudecode: "claude",
  "openai-codex": "codex",
  "oh-my-pi": "omp",
};

function normalizeHarness(name) {
  const key = String(name).trim().toLowerCase();
  return HARNESS_ALIASES[key] ?? key;
}

function loadJson(filePath) {
  if (!fs.existsSync(filePath)) return {};
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("expected a JSON object");
    }
    return parsed;
  } catch (err) {
    console.error(`Error reading ${filePath}: ${err.message}`);
    process.exit(1);
  }
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function parseCli(argv) {
  const flags = {};
  let command = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!command && !arg.startsWith("-")) {
      command = arg;
      continue;
    }
    if (arg === "--project") {
      flags.project = true;
      continue;
    }
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) {
        console.error(`Missing value for --${key}`);
        process.exit(1);
      }
      flags[key] = next;
      i += 1;
      continue;
    }
    console.error(`Unexpected argument: ${arg}`);
    process.exit(1);
  }
  return { command, flags };
}

function requireFlag(flags, key) {
  if (!flags[key]) {
    console.error(`Missing required flag --${key}`);
    process.exit(1);
  }
  return flags[key];
}

function resolveHarness(harness, projectDir) {
  const key = normalizeHarness(harness);
  const projectCfg = loadJson(path.join(projectDir, PROJECT_CONFIG_REL));
  const globalCfg = loadJson(GLOBAL_CONFIG_PATH);

  for (const [source, cfg] of [
    ["project", projectCfg],
    ["global", globalCfg],
  ]) {
    const harnesses = cfg.harnesses ?? cfg;
    if (harnesses && typeof harnesses === "object" && harnesses[key] && typeof harnesses[key] === "object") {
      return {
        harness: key,
        configured: true,
        source,
        tiers: harnesses[key],
      };
    }
  }

  if (BUILTIN_DEFAULTS[key]) {
    return {
      harness: key,
      configured: true,
      source: "builtin",
      tiers: BUILTIN_DEFAULTS[key],
    };
  }

  return {
    harness: key,
    configured: false,
    source: null,
    tiers: null,
    action: "ask_user_to_pick_top_middle_low",
  };
}

function printHelp() {
  console.log(
    [
      "Usage: node tier_config.mjs [--project-dir <dir>] <command> [options]",
      "",
      "Commands:",
      "  get   --harness <name>                         Resolve Top/Middle/Low models",
      "  set   --harness <name> [--top <m>] [--middle <m>] [--low <m>] [--project]",
      "                                                 Save mapping globally or per-project; omitted tiers keep",
      "                                                 their current value (saved or builtin), so one tier can be",
      "                                                 reconfigured alone. All three are required on first save",
      "                                                 for harnesses with no current mapping.",
      "  list                                           Show builtin, global, and project mappings",
      "  reset --harness <name> [--project]             Remove a saved mapping",
    ].join("\n")
  );
}

const { command, flags } = parseCli(process.argv.slice(2));
if (flags.help || !command) {
  printHelp();
  process.exit(flags.help ? 0 : 1);
}

const projectDir = path.resolve(flags["project-dir"] ?? ".");

if (command === "get") {
  const harness = requireFlag(flags, "harness");
  const result = resolveHarness(harness, projectDir);
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.configured ? 0 : 2);
} else if (command === "set") {
  const harness = normalizeHarness(requireFlag(flags, "harness"));
  const target = flags.project ? path.join(projectDir, PROJECT_CONFIG_REL) : GLOBAL_CONFIG_PATH;
  const cfg = loadJson(target);
  if (!cfg.harnesses || typeof cfg.harnesses !== "object" || Array.isArray(cfg.harnesses)) {
    cfg.harnesses = {};
  }
  const current = resolveHarness(harness, projectDir).tiers ?? {};
  const tiers = {};
  for (const tier of ["top", "middle", "low"]) {
    tiers[tier] = typeof flags[tier] === "string" && flags[tier] ? flags[tier] : current[tier];
    if (!tiers[tier]) {
      console.error(`Missing required flag --${tier} (no current mapping to keep for '${harness}')`);
      process.exit(1);
    }
  }
  cfg.harnesses[harness] = tiers;
  saveJson(target, cfg);
  console.log(
    JSON.stringify(
      {
        saved: true,
        path: target,
        harness,
        tiers: cfg.harnesses[harness],
      },
      null,
      2
    )
  );
} else if (command === "list") {
  const projectPath = path.join(projectDir, PROJECT_CONFIG_REL);
  const projectCfg = loadJson(projectPath);
  const globalCfg = loadJson(GLOBAL_CONFIG_PATH);
  console.log(
    JSON.stringify(
      {
        builtin: BUILTIN_DEFAULTS,
        global_path: GLOBAL_CONFIG_PATH,
        global: globalCfg.harnesses ?? globalCfg,
        project_path: projectPath,
        project: projectCfg.harnesses ?? projectCfg,
      },
      null,
      2
    )
  );
} else if (command === "reset") {
  const harness = normalizeHarness(requireFlag(flags, "harness"));
  const target = flags.project ? path.join(projectDir, PROJECT_CONFIG_REL) : GLOBAL_CONFIG_PATH;
  const cfg = loadJson(target);
  let removed = false;
  if (cfg.harnesses && typeof cfg.harnesses === "object" && Object.hasOwn(cfg.harnesses, harness)) {
    delete cfg.harnesses[harness];
    saveJson(target, cfg);
    removed = true;
  }
  console.log(JSON.stringify({ removed, harness, path: target }, null, 2));
} else {
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}
