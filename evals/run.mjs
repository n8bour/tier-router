#!/usr/bin/env node
// Eval runner for the tier-router skill. Node >= 20, no dependencies.
// Runs every case N times through `omp -p`, grades with grader.mjs, writes a markdown report.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { grade } from "./grader.mjs";

const EVALS = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(EVALS, "..", "skills", "tier-router", "SKILL.md");
const LOCK = path.join(EVALS, "cases.lock");
const SCHEMA =
  '{"triage":"direct"|"routed","subtasks":[{"id":string,"tier":"Top"|"Middle"|"Low"|"Script","why":string}]} ' +
  '(use "subtasks": [] when triage is "direct"; when "routed", one entry per subtask id listed in the task, using the ids exactly)';
const RUN_TIMEOUT_MS = 300_000;

const USAGE = `Usage: node evals/run.mjs [--set cases|holdout] [--case <id>]... [--runs N] [--model M]
                          [--concurrency N] [--max-cost USD] [--out <file>] [--relock]`;

function fail(code, message) {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

// ---------- args ----------
function parseArgs(argv) {
  const o = {
    set: "cases",
    cases: [],
    runs: 3,
    model: process.env.MODEL || "anthropic/claude-haiku-5-5",
    concurrency: 4,
    maxCost: 0.5,
    out: undefined,
    relock: false,
  };
  const num = (flag, v, min) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < min) fail(2, `${flag} needs a number >= ${min}\n${USAGE}`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      if (i + 1 >= argv.length) fail(2, `${a} needs a value\n${USAGE}`);
      return argv[++i];
    };
    if (a === "--set") o.set = val();
    else if (a === "--case") o.cases.push(val());
    else if (a === "--runs") o.runs = Math.floor(num(a, val(), 1));
    else if (a === "--model") o.model = val();
    else if (a === "--concurrency") o.concurrency = Math.floor(num(a, val(), 1));
    else if (a === "--max-cost") o.maxCost = num(a, val(), 0.000001);
    else if (a === "--out") o.out = val();
    else if (a === "--relock") o.relock = true;
    else if (a === "-h" || a === "--help") {
      process.stdout.write(`${USAGE}\n`);
      process.exit(0);
    } else fail(2, `unknown argument: ${a}\n${USAGE}`);
  }
  if (!["cases", "holdout"].includes(o.set)) fail(2, `--set must be cases or holdout\n${USAGE}`);
  return o;
}

// ---------- lock ----------
const lf = (buf) => buf.toString("utf8").replace(/\r\n/g, "\n");
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(p) : [p];
  });
}

/** sha256 over the sorted files of cases/, holdout/, grader.mjs and run.mjs (line endings normalised). */
function computeLock() {
  const files = [
    ...listFiles(path.join(EVALS, "cases")),
    ...listFiles(path.join(EVALS, "holdout")),
    path.join(EVALS, "grader.mjs"),
    path.join(EVALS, "run.mjs"),
  ]
    .map((f) => ({ f, rel: path.relative(EVALS, f).split(path.sep).join("/") }))
    .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const h = crypto.createHash("sha256");
  for (const { f, rel } of files) h.update(`${rel}\0${sha256(lf(fs.readFileSync(f)))}\n`);
  return h.digest("hex");
}

// ---------- cases ----------
function loadCases(set, only) {
  const dir = path.join(EVALS, set);
  const ids = fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()
    : [];
  for (const id of only) if (!ids.includes(id)) fail(2, `unknown case "${id}" in ${set}/. Available: ${ids.join(", ")}`);
  return (only.length ? ids.filter((id) => only.includes(id)) : ids).map((id) => ({
    id,
    input: lf(fs.readFileSync(path.join(dir, id, "input.md"))),
    expected: JSON.parse(fs.readFileSync(path.join(dir, id, "expected.json"), "utf8")),
  }));
}

// ---------- one model run ----------
function buildPrompt(input) {
  return (
    `Read ${SKILL} (and any files it links) and follow it for the task below. ` +
    `Do NOT execute the task: only produce the decision the skill asks for, as ONE JSON object in a \`\`\`json block matching this schema: ${SCHEMA}. ` +
    `Task:\n${input}`
  );
}

/**
 * Answer text and total cost from omp's JSONL stdout. The text joins every assistant message, because a
 * model may give the JSON answer and then end on a prose follow-up turn; the grader takes the last JSON.
 */
function parseOmpOutput(stdout) {
  let end;
  for (const line of stdout.split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      const ev = JSON.parse(line);
      if (ev.type === "agent_end") end = ev;
    } catch {
      // partial or non-JSON line
    }
  }
  if (!end) return { text: "", cost: 0, error: "no agent_end event in omp output" };
  const assistants = (end.messages ?? []).filter((m) => m.role === "assistant");
  const cost = assistants.reduce((sum, m) => sum + (m.usage?.cost?.total ?? 0), 0);
  const text = assistants.map((m) => (m.content ?? []).filter((p) => p.type === "text").map((p) => p.text).join("")).join("\n\n");
  return { text, cost, error: assistants.length ? undefined : "no assistant message in agent_end" };
}

function runOnce(opts, c) {
  return new Promise((resolve) => {
    const started = Date.now();
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "tier-router-eval-"));
    const args = [
      "-p", "--mode", "json", "--no-session",
      // keep the run hermetic: the installed copy of this skill and its rule must not leak in
      "--no-skills", "--no-rules", "--no-context-files",
      "--model", opts.model, "--max-cost", String(opts.maxCost),
      "--tools", "read,grep,glob",
      buildPrompt(c.input),
    ];
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const done = (extra) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        // temp dir cleanup is best effort
      }
      const parsed = parseOmpOutput(stdout);
      const error = timedOut ? `timeout after ${RUN_TIMEOUT_MS / 1000}s` : extra?.error ?? parsed.error;
      resolve({ ...parsed, error, secs: (Date.now() - started) / 1000, stderr: stderr.slice(-500), graded: grade(c.expected, parsed.text) });
    };
    const child = spawn(process.env.OMP_BIN || "omp", args, { cwd, shell: false, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, RUN_TIMEOUT_MS);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => done({ error: `spawn failed: ${e.message}` }));
    child.on("close", (code) => done(code && code !== 0 ? { error: parsedError(code, stdout, stderr) } : undefined));
  });
}

function parsedError(code, stdout, stderr) {
  // A run that still produced an agent_end is graded normally; only note the exit code.
  return /"type":"agent_end"/.test(stdout) ? undefined : `omp exited ${code}: ${stderr.trim().slice(-200)}`;
}

async function pool(jobs, limit) {
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, jobs.length) }, async () => {
      while (next < jobs.length) {
        const n = next++;
        results[n] = await jobs[n]();
      }
    }),
  );
  return results;
}

// ---------- report ----------
const pct = (n, d) => (d ? (100 * n) / d : 0);
const fmt = (n, p = 1) => n.toFixed(p);

function summarize(c, runs) {
  const checkTotal = runs.reduce((s, r) => s + r.graded.checks.length, 0);
  const checkPass = runs.reduce((s, r) => s + r.graded.checks.filter((k) => k.pass).length, 0);
  const runPct = runs.map((r) => pct(r.graded.checks.filter((k) => k.pass).length, r.graded.checks.length));
  const runsPassed = runs.filter((r) => r.graded.pass).length;
  const reasons = new Map();
  for (const r of runs)
    for (const k of r.graded.checks.filter((x) => !x.pass)) {
      const key = `${k.name}: ${k.reason}`;
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    }
  return {
    id: c.id,
    runsPassed,
    runs: runs.length,
    checkTotal,
    checkPass,
    checkPct: pct(checkPass, checkTotal),
    spread: [Math.min(...runPct), Math.max(...runPct)],
    flaky: runsPassed > 0 && runsPassed < runs.length,
    cost: runs.reduce((s, r) => s + r.cost, 0),
    avgCost: runs.reduce((s, r) => s + r.cost, 0) / runs.length,
    avgSecs: runs.reduce((s, r) => s + r.secs, 0) / runs.length,
    errors: runs.filter((r) => r.error).map((r) => r.error),
    reasons: [...reasons].sort((a, b) => b[1] - a[1]),
  };
}

function renderReport(opts, date, skillSha, rows, totals) {
  const out = [];
  out.push(`# tier-router eval: ${opts.set} (${date})`, "");
  out.push(`- Model: \`${opts.model}\`, runs per case: ${opts.runs}, max cost per run: $${opts.maxCost}`);
  out.push(`- SKILL.md sha256: \`${skillSha}\``);
  out.push(`- **Overall pass rate: ${fmt(totals.passRate)}%** (${totals.checkPass}/${totals.checkTotal} checks across ${totals.runCount} runs; ${totals.runsPassed}/${totals.runCount} runs passed every check)`);
  out.push(`- Total cost: $${totals.cost.toFixed(4)}, wall time: ${fmt(totals.wall, 0)}s`);
  if (totals.errored) out.push(`- Harness/infra errors: ${totals.errored} run(s) (see Errors)`);
  out.push("", "| case | runs passed | check pass % | spread % | flaky | avg cost $ | avg secs |", "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |");
  for (const r of rows)
    out.push(`| ${r.id} | ${r.runsPassed}/${r.runs} | ${fmt(r.checkPct)} | ${fmt(r.spread[0], 0)}-${fmt(r.spread[1], 0)} | ${r.flaky ? "yes" : "no"} | ${r.avgCost.toFixed(4)} | ${fmt(r.avgSecs)} |`);
  const worst = [...rows].filter((r) => r.checkPct < 100).sort((a, b) => a.checkPct - b.checkPct || a.runsPassed - b.runsPassed || a.id.localeCompare(b.id)).slice(0, 3);
  out.push("", "## 3 worst cases", "");
  if (!worst.length) out.push("None: every check passed in every run.");
  for (const r of worst) {
    out.push(`### ${r.id} (${fmt(r.checkPct)}% checks, ${r.runsPassed}/${r.runs} runs)`, "");
    for (const [reason, n] of r.reasons) out.push(`- (${n}x) ${reason}`);
    out.push("");
  }
  const errs = rows.filter((r) => r.errors.length);
  if (errs.length) {
    out.push("## Errors", "");
    for (const r of errs) for (const e of r.errors) out.push(`- ${r.id}: ${e}`);
    out.push("");
  }
  return out.join("\n") + "\n";
}

// ---------- main ----------
async function main() {
  const opts = parseArgs(process.argv.slice(2));

  const actual = computeLock();
  if (opts.relock) fs.writeFileSync(LOCK, `${actual}\n`);
  else {
    const locked = fs.existsSync(LOCK) ? fs.readFileSync(LOCK, "utf8").trim() : "";
    if (locked !== actual)
      fail(
        3,
        `evals/cases.lock mismatch: cases/, holdout/, grader.mjs or run.mjs changed since the lock was written.\n` +
          `  locked: ${locked || "(missing)"}\n  actual: ${actual}\n` +
          `Cases, holdout, grader and runner must not change while tuning SKILL.md. If the change is intentional, rerun with --relock.`,
      );
  }

  const cases = loadCases(opts.set, opts.cases);
  if (!fs.existsSync(SKILL)) fail(2, `SKILL.md not found at ${SKILL}`);
  const skillSha = sha256(lf(fs.readFileSync(SKILL)));
  const date = new Date().toISOString().slice(0, 10);
  const outFile = path.resolve(opts.out ?? path.join(EVALS, "results", `${date}-${opts.set}.md`));

  const rawDir = path.join(os.tmpdir(), `tier-router-eval-raw-${date}-${opts.set}`);
  fs.mkdirSync(rawDir, { recursive: true });
  process.stderr.write(`Raw model answers: ${rawDir}\n`);
  process.stderr.write(`Running ${cases.length} cases x ${opts.runs} runs with ${opts.model} (concurrency ${opts.concurrency})\n`);
  const wallStart = Date.now();
  const jobs = cases.flatMap((c, ci) =>
    Array.from({ length: opts.runs }, (_, ri) => async () => {
      const r = await runOnce(opts, c);
      fs.writeFileSync(path.join(rawDir, `${c.id}-${ri + 1}.txt`), r.text);
      process.stderr.write(`  ${c.id} #${ri + 1}: ${r.graded.pass ? "PASS" : "FAIL"} $${r.cost.toFixed(4)} ${fmt(r.secs)}s${r.error ? ` [${r.error}]` : ""}\n`);
      return { ci, r };
    }),
  );
  const results = await pool(jobs, opts.concurrency);
  const rows = cases.map((c, ci) => summarize(c, results.filter((x) => x.ci === ci).map((x) => x.r)));

  const totals = {
    checkTotal: rows.reduce((s, r) => s + r.checkTotal, 0),
    checkPass: rows.reduce((s, r) => s + r.checkPass, 0),
    runCount: rows.reduce((s, r) => s + r.runs, 0),
    runsPassed: rows.reduce((s, r) => s + r.runsPassed, 0),
    cost: rows.reduce((s, r) => s + r.cost, 0),
    wall: (Date.now() - wallStart) / 1000,
    errored: rows.reduce((s, r) => s + r.errors.length, 0),
  };
  totals.passRate = pct(totals.checkPass, totals.checkTotal);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, renderReport(opts, date, skillSha, rows, totals));
  process.stdout.write(`Pass rate ${fmt(totals.passRate)}% (${totals.runsPassed}/${totals.runCount} runs fully passed), cost $${totals.cost.toFixed(4)}\nReport: ${outFile}\n`);
  // Rate limits, timeouts and crashes say nothing about SKILL.md; a score built on them must not be compared.
  if (totals.errored) fail(4, `INVALID: ${totals.errored} run(s) hit harness errors (rate limit, timeout, crash). Not added to history.jsonl; rerun later.`);
  const history = path.join(EVALS, "results", "history.jsonl");
  fs.mkdirSync(path.dirname(history), { recursive: true });
  fs.appendFileSync(
    history,
    `${JSON.stringify({ date, set: opts.set, model: opts.model, runs: opts.runs, passRate: Number(fmt(totals.passRate)), cost: Number(totals.cost.toFixed(4)), skillSha256: skillSha })}\n`,
  );
}

main().catch((e) => fail(1, e?.stack ?? String(e)));
