import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const backendDir = path.join(root, "backend");
const withSeed = process.argv.includes("--seed");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function run(cmd, args, cwd = root) {
  const res = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWin });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

console.log("=== [TrentoViva] Avvio Database (MongoDB rs0) + Backend Dev ===");

const envFile = path.join(root, ".env");
const envExample = path.join(root, ".env.example");
if (!fs.existsSync(envFile) && fs.existsSync(envExample)) {
  fs.copyFileSync(envExample, envFile);
  console.log("[INFO] Creato .env da .env.example");
}

console.log("[1/3] Avvio MongoDB via Docker Compose...");
run("docker", ["compose", "up", "-d", "--wait", "mongodb"], root);

if (!fs.existsSync(path.join(backendDir, "node_modules"))) {
  console.log("[INFO] Installazione dipendenze backend...");
  run(npmCmd, ["install"], backendDir);
}

if (withSeed) {
  console.log("[INFO] Esecuzione seed deterministico...");
  run(npmCmd, ["run", "seed"], backendDir);
}

console.log("[2/3] Avvio Backend API (http://localhost:3000 | Swagger: /api-docs)...");
const child = spawn(npmCmd, ["run", "dev"], { cwd: backendDir, stdio: "inherit", shell: isWin });
child.on("exit", (code) => process.exit(code ?? 0));