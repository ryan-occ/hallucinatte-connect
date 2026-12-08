// Fails if the repository looks like it holds a real secret. Run: npm run scan
// `npm run scan -- --history` also scans every line ever added in any commit (CI does both).
// Hallucinatte keys and tokens (hca_, hco_, hcr_, hcz_) are allowed only as the mock key; short
// placeholders like hca_... do not match. Provider keys, private keys and passworded URLs are never allowed.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" }).split("\0").filter(Boolean);
const ALLOWED = new Set(["hca_mock_not_a_real_key_0000000000"]);
const RULES = [
  ["Hallucinatte key or token", /\bhc[aorz]_[A-Za-z0-9_]{16,}\b/g],
  ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/g],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g],
  ["Stripe secret or restricted key", /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}\b/g],
  ["Stripe webhook secret", /\bwhsec_[A-Za-z0-9]{20,}\b/g],
  ["Anthropic or OpenAI key", /\bsk-(ant-)?[A-Za-z0-9_-]{24,}\b/g],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g],
  ["Resend key", /\bre_[A-Za-z0-9]{20,}\b/g],
  ["JSON Web Token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ["URL with a password", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"'`]+:[^\s@/"'`]{3,}@[^\s"'`]+/gi],
];

let found = 0;
function scan(where, text) {
  for (const [label, re] of RULES) {
    for (const m of text.matchAll(re)) {
      if (ALLOWED.has(m[0])) continue;
      const line = text.slice(0, m.index).split("\n").length;
      console.error(`${where}:${line}: possible ${label}`);
      found++;
    }
  }
}

for (const f of files) {
  let text;
  try { text = readFileSync(f, "utf8"); } catch { continue; }
  scan(f, text);
}

const history = process.argv.includes("--history");
let commits = 0;
if (history) {
  let hasCommits = true;
  try { execFileSync("git", ["rev-parse", "--verify", "HEAD"], { stdio: "ignore" }); } catch { hasCommits = false; }
  if (hasCommits) {
    const log = execFileSync("git", ["log", "--all", "-p", "--no-color", "--format=commit %H"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
    commits = (log.match(/^commit [0-9a-f]{40}$/gm) ?? []).length;
    // A secret removed later is still in history; its addition shows up here as an added line.
    scan("git history", log.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n"));
  }
}

if (found) { console.error(`\n${found} possible secret(s). Remove them, rotate anything real, and never commit keys.`); process.exit(1); }
console.log(`Secret scan clean: ${files.length} files${history ? ` and ${commits} commit(s)` : ""} checked.`);
