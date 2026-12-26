import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const backendDir = path.join(root, "backend");
const frontendDir = path.join(root, "frontend");
const withSeed = process.argv.includes("--seed");
const stopDocker = process.argv.includes("--stop-docker");
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function run(cmd, args, cwd = root) {
  const res = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWin });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

function prefixStream(stream, label) {
  let buf = "";
  stream.on("data", (chunk) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) console.log(`${label} ${line}`);
  });
}

console.log("==> 1/3 Avvio MongoDB Replica Set via Docker Compose...");
run("docker", ["compose", "up", "-d", "--wait"], root);

console.log("==> 2/3 Verifica dipendenze Backend & Frontend...");
if (!fs.existsSync(path.join(backendDir, "node_modules"))) {
  run(npmCmd, ["install"], backendDir);
}
if (!fs.existsSync(path.join(frontendDir, "node_modules"))) {
  run(npmCmd, ["install"], frontendDir);
}
if (withSeed) {
  run(npmCmd, ["run", "seed"], backendDir);
}

console.log("==> 3/3 Avvio Backend (:3000) e Frontend (:5173)...");
const b = spawn(npmCmd, ["run", "dev"], { cwd: backendDir, shell: isWin });
const f = spawn(npmCmd, ["run", "dev"], { cwd: frontendDir, shell: isWin });

prefixStream(b.stdout, "[BACKEND] ");
prefixStream(b.stderr, "[BACKEND] ");
prefixStream(f.stdout, "[FRONTEND]");
prefixStream(f.stderr, "[FRONTEND]");

let closing = false;
function cleanup() {
  if (closing) return;
  closing = true;
  console.log("\nArresto di Backend e Frontend...");
  b.kill();
  f.kill();
  if (stopDocker) {
    console.log("Arresto Docker Compose...");
    spawnSync("docker", ["compose", "stop"], { cwd: root, stdio: "inherit", shell: isWin });
  }
  process.exit(0);
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);