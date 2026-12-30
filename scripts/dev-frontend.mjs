import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const frontendDir = path.join(process.cwd(), "frontend");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

console.log("=== [TrentoViva] Avvio Frontend Vue 3 + Vite ===");

if (!fs.existsSync(path.join(frontendDir, "node_modules"))) {
  console.log("[INFO] Installazione dipendenze frontend...");
  const res = spawnSync(npmCmd, ["install"], { cwd: frontendDir, stdio: "inherit", shell: isWin });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

console.log("[OK] Frontend disponibile su http://localhost:5173 (proxy /api -> :3000)");
const child = spawn(npmCmd, ["run", "dev", "--", "--host"], { cwd: frontendDir, stdio: "inherit", shell: isWin });
child.on("exit", (code) => process.exit(code ?? 0));