// TDD-lite tests for the code-review one-liner entry.
// One test per kit requirement: gate (1-280 chars, UTF-8, not only whitespace),
// single line, determinism (two runs byte-identical), stdlib-only (no imports
// outside node:*). Run: node test.mjs  (expects main.ts beside it)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = new URL(".", import.meta.url).pathname;
const mainTs = join(dir, "main.ts");

let failures = 0;
function check(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
  if (!ok) failures++;
}

function runOnce() {
  const out = mkdtempSync(join(tmpdir(), "code-review-test-"));
  execFileSync("node", [mainTs], {
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
    stdio: "pipe",
  });
  const bytes = readFileSync(join(out, "entry.txt"));
  rmSync(out, { recursive: true, force: true });
  return bytes;
}

// 1. main.ts exists and runs (exit 0)
let first;
try {
  first = runOnce();
  check("main.ts runs, exit 0", true);
} catch (e) {
  check("main.ts runs, exit 0", false, String(e.message).split("\n")[0]);
  console.log(`${failures} failure(s)`);
  process.exit(1);
}

// 2. Gate: UTF-8, 1-280 characters, not only whitespace
const text = first.toString("utf8");
check("UTF-8 decodes", Buffer.from(text, "utf8").equals(first));
check("1-280 chars", text.length >= 1 && text.length <= 280, `${text.length} chars`);
check("not only whitespace", text.trim().length > 0);

// 3. Single line, no trailing newline
check("single line", !text.slice(0, -1).includes("\n") && !text.includes("\r"), JSON.stringify(text));
check("no trailing newline", !text.endsWith("\n"));

// 4. Determinism: second run byte-identical
const second = runOnce();
check("deterministic (two runs byte-identical)", first.equals(second));

// 5. Stdlib-only: every import is node:* or a relative path
const src = readFileSync(mainTs, "utf8");
const imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
const nonStd = imports.filter((i) => !i.startsWith("node:") && !i.startsWith("."));
check("stdlib-only imports", nonStd.length === 0, imports.join(", ") || "(no imports)");

// 6. The line is a code-review sentence (reviewer voice, concrete detail)
check(
  "names a concrete review detail",
  /test|linter|production database/i.test(text),
  text,
);

console.log(failures === 0 ? "ALL TESTS GREEN" : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
