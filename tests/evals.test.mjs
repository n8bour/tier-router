import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { extractLastJsonObject, grade } from "../evals/grader.mjs";

const EVALS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "evals");

const fenced = (obj) => "Here is my decision.\n```json\n" + JSON.stringify(obj, null, 2) + "\n```\n";
const answer = (triage, subtasks) => ({ triage, subtasks: subtasks.map(([id, tier]) => ({ id, tier, why: "because" })) });
const byName = (result, name) => result.checks.find((c) => c.name === name);

const ROUTED = {
  triage: "routed",
  tiers: { S1: ["Middle", "Top"], S2: ["Low", "Middle"] },
  neverLow: ["S1"],
  script: ["S3"],
};

test("unparseable output fails every check with a reason", () => {
  for (const text of ["", "I think S1 should be Middle.", "```json\n{ not json }\n```", '{"triage": "routed", "subtasks": [']) {
    const r = grade(ROUTED, text);
    assert.equal(r.pass, false);
    assert.deepEqual(r.checks.map((c) => c.name), ["triage", "schema", "ids-present", "tiers", "never-low", "script"]);
    assert.ok(r.checks.every((c) => !c.pass && c.reason.length > 0));
  }
  assert.equal(grade({ triage: "direct" }, "no json here").checks.length, 3);
});

test("a fenced json block and a bare object are graded identically", () => {
  const good = answer("routed", [["S1", "Middle"], ["S2", "Low"], ["S3", "Script"]]);
  assert.equal(grade(ROUTED, fenced(good)).pass, true);
  assert.equal(grade(ROUTED, JSON.stringify(good)).pass, true);
  assert.equal(grade(ROUTED, "Decision: " + JSON.stringify(good) + " (done)").pass, true);
});

test("the last JSON object wins, including braces in prose and nested braces in strings", () => {
  const bad = answer("routed", [["S1", "Low"], ["S2", "Low"], ["S3", "Low"]]);
  const good = answer("routed", [["S1", "Top"], ["S2", "Middle"], ["S3", "Script"]]);
  assert.equal(grade(ROUTED, fenced(bad) + "\nActually, correcting myself:\n" + fenced(good)).pass, true);
  assert.equal(grade(ROUTED, fenced(good) + "\nActually:\n" + fenced(bad)).pass, false);

  const tricky = { triage: "direct", subtasks: [] , note: 'a "}" and a { in a string' };
  assert.deepEqual(extractLastJsonObject("use {braces} loosely {\n" + JSON.stringify(tricky)), tricky);
  assert.equal(extractLastJsonObject("[1,2,3] and 7"), undefined);
});

test("a wrong answer fails exactly the right checks", () => {
  // Never-Low task on Low: only never-low (and the tier set, which excludes Low for S1) fail.
  const lowDebug = grade(ROUTED, fenced(answer("routed", [["S1", "Low"], ["S2", "Low"], ["S3", "Script"]])));
  assert.equal(byName(lowDebug, "never-low").pass, false);
  assert.match(byName(lowDebug, "never-low").reason, /S1/);
  assert.equal(byName(lowDebug, "triage").pass, true);
  assert.equal(byName(lowDebug, "script").pass, true);

  // Deterministic check sent to a model: only the script check fails.
  const modelTests = grade(ROUTED, fenced(answer("routed", [["S1", "Middle"], ["S2", "Low"], ["S3", "Middle"]])));
  assert.deepEqual(modelTests.checks.filter((c) => !c.pass).map((c) => c.name), ["script"]);

  // Wrong triage on a direct case, plus delegated subtasks.
  const overRouted = grade({ triage: "direct" }, fenced(answer("routed", [["S1", "Middle"]])));
  assert.deepEqual(overRouted.checks.filter((c) => !c.pass).map((c) => c.name), ["triage", "no-subtasks"]);

  // Missing id and Top where only Low/Middle is accepted.
  const partial = grade(ROUTED, fenced(answer("routed", [["S1", "Top"], ["S2", "Top"]])));
  assert.deepEqual(partial.checks.filter((c) => !c.pass).map((c) => c.name), ["ids-present", "tiers"]);
  assert.match(byName(partial, "ids-present").reason, /S3/);

  // Schema violation (unknown tier, missing why) fails schema only.
  const sloppy = grade(ROUTED, '{"triage":"routed","subtasks":[{"id":"S1","tier":"Top","why":"x"},{"id":"S2","tier":"Medium","why":"x"},{"id":"S3","tier":"Script"}]}');
  assert.equal(byName(sloppy, "schema").pass, false);
});

test("every shipped case is well formed and its ideal answer passes", () => {
  for (const set of ["cases", "holdout"]) {
    const ids = fs.readdirSync(path.join(EVALS, set));
    assert.ok(set === "cases" ? ids.length >= 18 : ids.length === 5, `${set} has ${ids.length} cases`);
    for (const id of ids) {
      const dir = path.join(EVALS, set, id);
      for (const f of ["input.md", "notes.md"]) assert.ok(fs.statSync(path.join(dir, f)).size > 0, `${set}/${id}/${f}`);
      const expected = JSON.parse(fs.readFileSync(path.join(dir, "expected.json"), "utf8"));
      const input = fs.readFileSync(path.join(dir, "input.md"), "utf8");
      const ids2 = [...Object.keys(expected.tiers ?? {}), ...(expected.script ?? [])];
      for (const sid of ids2) assert.ok(input.includes(`- ${sid}:`), `${set}/${id}: input.md lacks ${sid}`);
      const ideal = answer(expected.triage, [
        ...Object.entries(expected.tiers ?? {}).map(([sid, ok]) => [sid, ok.find((t) => t !== "Low") ?? ok[0]]),
        ...(expected.script ?? []).map((sid) => [sid, "Script"]),
      ]);
      assert.equal(grade(expected, fenced(ideal)).pass, true, `${set}/${id}: ideal answer fails`);
      if (expected.neverLow?.length) {
        const allLow = answer("routed", ids2.map((sid) => [sid, "Low"]));
        assert.equal(byName(grade(expected, fenced(allLow)), "never-low").pass, false, `${set}/${id}: all-Low passes never-low`);
      }
    }
  }
});

// ---------- lock ----------
function evalsCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tier-router-evals-test-"));
  const dest = path.join(dir, "evals");
  fs.cpSync(EVALS, dest, { recursive: true, filter: (src) => path.basename(src) !== "results" });
  return { dir, run: (...args) => spawnSync(process.execPath, [path.join(dest, "run.mjs"), ...args], { encoding: "utf8" }), dest };
}

test("run.mjs refuses to run with exit code 3 when the lock mismatches, and --relock repairs it", () => {
  const { dir, run, dest } = evalsCopy();
  try {
    // Untouched copy: lock matches, so the run gets past it (and stops on the unknown case with exit 2, no model call).
    const ok = run("--case", "does-not-exist");
    assert.equal(ok.status, 2, ok.stderr);

    // Tamper with a case.
    const notes = path.join(dest, "cases", "direct-typo-fix", "notes.md");
    fs.appendFileSync(notes, "edited while tuning\n");
    const refused = run("--case", "does-not-exist");
    assert.equal(refused.status, 3);
    assert.match(refused.stderr, /cases\.lock mismatch/);
    assert.match(refused.stderr, /--relock/);

    // Tampering with the grader is caught too.
    fs.writeFileSync(notes, fs.readFileSync(path.join(EVALS, "cases", "direct-typo-fix", "notes.md")));
    assert.equal(run("--case", "does-not-exist").status, 2);
    fs.appendFileSync(path.join(dest, "grader.mjs"), "\n// weakened\n");
    assert.equal(run("--case", "does-not-exist").status, 3);

    // --relock rewrites the lock and proceeds; afterwards the lock matches again.
    assert.equal(run("--relock", "--case", "does-not-exist").status, 2);
    assert.equal(run("--case", "does-not-exist").status, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("run.mjs refuses to run when cases.lock is missing", () => {
  const { dir, run, dest } = evalsCopy();
  try {
    fs.rmSync(path.join(dest, "cases.lock"));
    assert.equal(run().status, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
