import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(
  __dirname,
  "..",
  "skills",
  "tier-router",
  "scripts",
  "tier_config.mjs"
);

function runCli(args, env = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("resolves builtin defaults for agy, claude, and codex", () => {
  const home = makeTempDir("tier-router-home-");
  const proj = makeTempDir("tier-router-proj-");
  try {
    const env = { HOME: home, USERPROFILE: home };

    const agy = runCli(["--project-dir", proj, "get", "--harness", "antigravity"], env);
    assert.equal(agy.status, 0);
    const agyData = JSON.parse(agy.stdout);
    assert.equal(agyData.harness, "agy");
    assert.equal(agyData.source, "builtin");
    assert.equal(agyData.tiers.top, "gemini-4-neon-high");
    assert.equal(agyData.tiers.middle, "gemini-4-hydrogen-medium");
    assert.equal(agyData.tiers.low, "gemini-3.8-flash-medium");

    const claude = runCli(["--project-dir", proj, "get", "--harness", "claude-code"], env);
    assert.equal(claude.status, 0);
    const claudeData = JSON.parse(claude.stdout);
    assert.equal(claudeData.harness, "claude");
    assert.deepEqual(claudeData.tiers, { top: "opus", middle: "sonnet", low: "haiku" });

    const codex = runCli(["--project-dir", proj, "get", "--harness", "codex"], env);
    assert.equal(codex.status, 0);
    const codexData = JSON.parse(codex.stdout);
    assert.equal(codexData.harness, "codex");
    assert.deepEqual(codexData.tiers, { top: "sol", middle: "terra", low: "luna" });
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(proj, { recursive: true, force: true });
  }
});

test("returns exit code 2 and ask_user action for unconfigured pi/omp/custom harnesses", () => {
  const home = makeTempDir("tier-router-home-");
  const proj = makeTempDir("tier-router-proj-");
  try {
    const env = { HOME: home, USERPROFILE: home };

    for (const harness of ["pi", "oh-my-pi", "custom-harness"]) {
      const res = runCli(["--project-dir", proj, "get", "--harness", harness], env);
      assert.equal(res.status, 2);
      const data = JSON.parse(res.stdout);
      assert.equal(data.configured, false);
      assert.equal(data.action, "ask_user_to_pick_top_middle_low");
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(proj, { recursive: true, force: true });
  }
});

test("supports global set, project override precedence, list, and reset", () => {
  const home = makeTempDir("tier-router-home-");
  const proj = makeTempDir("tier-router-proj-");
  try {
    const env = { HOME: home, USERPROFILE: home };

    const setGlobal = runCli(
      [
        "--project-dir",
        proj,
        "set",
        "--harness",
        "pi",
        "--top",
        "global-top",
        "--middle",
        "global-mid",
        "--low",
        "global-low",
      ],
      env
    );
    assert.equal(setGlobal.status, 0);

    const getGlobal = runCli(["--project-dir", proj, "get", "--harness", "pi"], env);
    assert.equal(getGlobal.status, 0);
    assert.equal(JSON.parse(getGlobal.stdout).source, "global");
    assert.equal(JSON.parse(getGlobal.stdout).tiers.top, "global-top");

    const setProj = runCli(
      [
        "--project-dir",
        proj,
        "set",
        "--harness",
        "pi",
        "--top",
        "proj-top",
        "--middle",
        "proj-mid",
        "--low",
        "proj-low",
        "--project",
      ],
      env
    );
    assert.equal(setProj.status, 0);

    const getProj = runCli(["--project-dir", proj, "get", "--harness", "pi"], env);
    assert.equal(getProj.status, 0);
    assert.equal(JSON.parse(getProj.stdout).source, "project");
    assert.equal(JSON.parse(getProj.stdout).tiers.top, "proj-top");

    const listed = runCli(["--project-dir", proj, "list"], env);
    assert.equal(listed.status, 0);
    const listData = JSON.parse(listed.stdout);
    assert.equal(listData.global.pi.top, "global-top");
    assert.equal(listData.project.pi.top, "proj-top");

    const resetProj = runCli(
      ["--project-dir", proj, "reset", "--harness", "pi", "--project"],
      env
    );
    assert.equal(resetProj.status, 0);
    assert.equal(JSON.parse(resetProj.stdout).removed, true);

    const getAfterReset = runCli(["--project-dir", proj, "get", "--harness", "pi"], env);
    assert.equal(getAfterReset.status, 0);
    assert.equal(JSON.parse(getAfterReset.stdout).source, "global");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(proj, { recursive: true, force: true });
  }
});

test("partial set changes one tier and keeps the other inherited tiers", () => {
  const home = makeTempDir("tier-router-home-");
  const proj = makeTempDir("tier-router-proj-");
  try {
    const env = { HOME: home, USERPROFILE: home };

    const partial = runCli(
      ["--project-dir", proj, "set", "--harness", "claude", "--middle", "custom-mid"],
      env
    );
    assert.equal(partial.status, 0);

    const got = runCli(["--project-dir", proj, "get", "--harness", "claude"], env);
    assert.equal(got.status, 0);
    assert.deepEqual(JSON.parse(got.stdout).tiers, {
      top: "opus",
      middle: "custom-mid",
      low: "haiku",
    });

    const missing = runCli(["--project-dir", proj, "set", "--harness", "pi", "--top", "t"], env);
    assert.equal(missing.status, 1);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(proj, { recursive: true, force: true });
  }
});
