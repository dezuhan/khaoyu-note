// Guard the local-only product shape: the released build has no self-hosted service, collaboration
// client, sync, share or presence code. The multi-workspace switcher is a local SQLite feature and
// must stay, so it is explicitly not part of the forbidden set.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const forbiddenDirectories = ["service", "contracts"];

const forbiddenTokens = [
  "self-hosted",
  "BACKEND_ENABLED",
  "sync-store",
  "docker-compose",
  "POSTGRES_URL",
  "REDIS_URL",
  "api/v1/auth",
];

const scanRoots = ["app", "server.mjs", "package.json", "scripts", ".github/workflows"];

const textExtensions = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".html",
  ".css",
  ".yml",
  ".yaml",
  ".md",
  ".rs",
  ".toml",
]);

const failures = [];

for (const directory of forbiddenDirectories) {
  if (fs.existsSync(path.join(root, directory))) {
    failures.push(`forbidden directory still present: ${directory}/`);
  }
}

function walk(absolutePath, relativePath) {
  const stats = fs.statSync(absolutePath);
  if (stats.isDirectory()) {
    for (const entry of fs.readdirSync(absolutePath)) {
      if (entry === "node_modules" || entry === "target" || entry === "dist") continue;
      walk(path.join(absolutePath, entry), path.join(relativePath, entry));
    }
    return;
  }
  if (!textExtensions.has(path.extname(absolutePath))) return;
  const contents = fs.readFileSync(absolutePath, "utf8");
  for (const token of forbiddenTokens) {
    if (contents.toLowerCase().includes(token.toLowerCase())) {
      const line = contents
        .split("\n")
        .findIndex((entry) => entry.toLowerCase().includes(token.toLowerCase()));
      failures.push(`${relativePath}:${line + 1} contains "${token}"`);
    }
  }
}

for (const entry of scanRoots) {
  const absolute = path.join(root, entry);
  if (!fs.existsSync(absolute)) {
    failures.push(`expected local-only surface is missing: ${entry}`);
    continue;
  }
  walk(absolute, entry);
}

if (failures.length) {
  console.error("FAIL  the build is not local-only:");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`PASS  local-only surface (${forbiddenTokens.length} forbidden tokens, no service/ or contracts/)`);
