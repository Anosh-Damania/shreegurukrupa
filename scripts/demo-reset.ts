/**
 * Restore the demo catalogue: drops every schema, re-runs migrations and loads the
 * "Sri Gurukripa" saree demo content. Thin wrapper over `scripts/reset.ts --seed`.
 *
 *   npm run db:demo-reset
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsxBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "tsx.cmd" : "tsx");

const res = spawnSync(tsxBin, ["scripts/reset.ts", "--seed"], { cwd: root, stdio: "inherit", env: process.env, shell: process.platform === "win32" });
process.exit(res.status ?? 1);
