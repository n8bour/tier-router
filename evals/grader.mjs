// Deterministic grader for the tier-router routing decision. Pure: no I/O.
//
// expected.json shape:
//   { "triage": "direct" | "routed",
//     "tiers":    { "<id>": ["Middle", "Top"] },   // acceptable tiers per non-Script subtask id
//     "neverLow": ["<id>"],                        // ids that must not be routed to Low
//     "script":   ["<id>"],                        // deterministic checks: must be Script
//     "hard":     true }                           // ignored by the grader (case metadata)

export const TIERS = ["Top", "Middle", "Low", "Script"];
const TRIAGE = ["direct", "routed"];

/** Last JSON object found in `text` (fenced ```json block or bare), or undefined. */
export function extractLastJsonObject(text) {
  if (typeof text !== "string") return undefined;
  let last;
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf("{", i);
    if (start === -1) break;
    const end = balancedEnd(text, start);
    if (end !== -1) {
      try {
        const value = JSON.parse(text.slice(start, end + 1));
        if (value && typeof value === "object" && !Array.isArray(value)) {
          last = value;
          i = end + 1;
          continue;
        }
      } catch {
        // not JSON (prose braces, pseudo-schema): try the next "{"
      }
    }
    i = start + 1;
  }
  return last;
}

// Index of the "}" closing the "{" at `start`, honouring JSON strings; -1 if unbalanced.
function balancedEnd(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Names of the checks that apply to `expected`, in report order. */
export function checkNames(expected) {
  const names = ["triage", "schema"];
  if (expected.triage === "direct") return [...names, "no-subtasks"];
  names.push("ids-present", "tiers");
  if (expected.neverLow?.length) names.push("never-low");
  if (expected.script?.length) names.push("script");
  return names;
}

export function grade(expected, outputText) {
  const answer = extractLastJsonObject(outputText);
  if (!answer) {
    const reason = "no parseable JSON object in the output";
    return finish(checkNames(expected).map((name) => ({ name, pass: false, reason })));
  }

  const subtasks = Array.isArray(answer.subtasks) ? answer.subtasks.filter((s) => s && typeof s === "object") : [];
  const byId = (id) => subtasks.filter((s) => s.id === id);
  const checks = [];
  const add = (name, problems, okReason) =>
    checks.push({ name, pass: problems.length === 0, reason: problems.length ? problems.join("; ") : okReason });

  for (const name of checkNames(expected)) {
    if (name === "triage") {
      add(name, answer.triage === expected.triage ? [] : [`expected "${expected.triage}", got ${JSON.stringify(answer.triage)}`], `triage is "${expected.triage}"`);
    } else if (name === "schema") {
      const problems = [];
      if (!TRIAGE.includes(answer.triage)) problems.push(`triage ${JSON.stringify(answer.triage)} is not direct|routed`);
      if (!Array.isArray(answer.subtasks)) problems.push("subtasks is not an array");
      else
        answer.subtasks.forEach((s, n) => {
          if (!s || typeof s.id !== "string") problems.push(`subtasks[${n}].id is not a string`);
          if (!s || !TIERS.includes(s.tier)) problems.push(`subtasks[${n}].tier ${JSON.stringify(s?.tier)} is not Top|Middle|Low|Script`);
          if (!s || typeof s.why !== "string") problems.push(`subtasks[${n}].why is not a string`);
        });
      add(name, problems, "output matches the schema");
    } else if (name === "no-subtasks") {
      add(name, subtasks.length === 0 ? [] : [`direct triage must not delegate, got ${subtasks.length} subtask(s)`], "no subtasks");
    } else if (name === "ids-present") {
      const wanted = [...Object.keys(expected.tiers ?? {}), ...(expected.script ?? [])];
      const missing = wanted.filter((id) => byId(id).length === 0);
      add(name, missing.length ? [`missing ids: ${missing.join(", ")}`] : [], "every subtask id present");
    } else if (name === "tiers") {
      const problems = [];
      for (const [id, ok] of Object.entries(expected.tiers ?? {}))
        for (const s of byId(id)) if (!ok.includes(s.tier)) problems.push(`${id}: got ${s.tier}, accepted ${ok.join("|")}`);
      add(name, problems, "every tier is acceptable");
    } else if (name === "never-low") {
      const bad = expected.neverLow.filter((id) => byId(id).some((s) => s.tier === "Low"));
      add(name, bad.map((id) => `${id} routed to Low but is a Never-Low task`), "no Never-Low task on Low");
    } else if (name === "script") {
      const bad = expected.script.flatMap((id) => byId(id).filter((s) => s.tier !== "Script").map((s) => `${id}: got ${s.tier}, deterministic check must be Script`));
      add(name, bad, "deterministic checks routed to Script");
    }
  }
  return finish(checks);
}

function finish(checks) {
  return { checks, pass: checks.every((c) => c.pass) };
}
