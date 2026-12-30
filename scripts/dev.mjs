import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const backendDir = path.join(root, "backend");
const frontendDir = path.join(root, "frontend");
const backendEnvPath = path.join(backendDir, ".env");
const withSeed = process.argv.includes("--seed");
const stopDocker = process.argv.includes("--stop-docker");
const skipStripe = process.argv.includes("--no-stripe") || process.env.DISABLE_STRIPE_LISTEN === "1";
const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function run(cmd, args, cwd = root) {
  const res = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: isWin });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

function readEnvValue(filePath, key) {
  if (!fs.existsSync(filePath)) return "";
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    if (line.slice(0, eqIdx).trim() !== key) continue;
    return line
      .slice(eqIdx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return "";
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

function startStripeWebhookListener(backendPort) {
  return new Promise((resolve) => {
    if (skipStripe) {
      console.log("[STRIPE]   Avvio automatico disabilitato (--no-stripe).");
      resolve({ proc: null, webhookSecret: "" });
      return;
    }

    const secretKey = process.env.STRIPE_SECRET_KEY || readEnvValue(backendEnvPath, "STRIPE_SECRET_KEY");
    if (!secretKey) {
      console.log("[STRIPE]   STRIPE_SECRET_KEY non configurata in backend/.env: salto stripe listen.");
      resolve({ proc: null, webhookSecret: "" });
      return;
    }
    if (secretKey.startsWith("sk_live_")) {
      console.log("[STRIPE]   Rilevata chiave sk_live_: stripe listen automatico disabilitato per sicurezza.");
      resolve({ proc: null, webhookSecret: "" });
      return;
    }

    const versionCheck = spawnSync("stripe", ["--version"], { stdio: "ignore", shell: false });
    if (versionCheck.error || versionCheck.status !== 0) {
      console.log("[STRIPE]   Stripe CLI non trovata nel PATH: salto stripe listen (installa con winget/brew).");
      resolve({ proc: null, webhookSecret: "" });
      return;
    }

    const forwardUrl = `http://localhost:${backendPort}/api/v1/payments/webhook`;
    console.log(`==> 3/4 Avvio Stripe CLI webhook listener -> ${forwardUrl}...`);

    const proc = spawn("stripe", ["listen", "--forward-to", forwardUrl], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false
    });

    let settled = false;
    let detectedSecret = "";
    const finish = (procRef, secret) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ proc: procRef, webhookSecret: secret });
    };

    const timer = setTimeout(() => {
      console.log("[STRIPE]   Timeout attesa whsec_ da stripe listen: avvio comunque backend e frontend.");
      finish(proc, detectedSecret);
    }, 10000);

    const handleStream = (stream) => {
      let buf = "";
      stream.on("data", (chunk) => {
        const text = chunk.toString();
        buf += text;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() ?? "";
        for (const line of lines) {
          console.log(`[STRIPE]   ${line}`);
          const match = line.match(/(whsec_[A-Za-z0-9_]+)/);
          if (match && !detectedSecret) {
            detectedSecret = match[1];
            const masked =
              detectedSecret.length > 10
                ? `${detectedSecret.slice(0, 8)}...${detectedSecret.slice(-4)}`
                : "whsec_***";
            console.log(`[STRIPE]   Webhook signing secret iniettato al backend (${masked}).`);
            finish(proc, detectedSecret);
          }
        }
      });
    };

    handleStream(proc.stdout);
    handleStream(proc.stderr);

    proc.on("error", (err) => {
      console.log(`[STRIPE]   Impossibile avviare stripe listen: ${err.message}`);
      finish(null, "");
    });

    proc.on("exit", (code) => {
      if (!settled) {
        console.log(
          `[STRIPE]   stripe listen terminato (codice ${code}). Esegui "stripe login" per attivare i webhook locali.`
        );
        finish(null, "");
      }
    });
  });
}

async function main() {
  console.log("==> 1/4 Avvio MongoDB Replica Set via Docker Compose...");
  run("docker", ["compose", "up", "-d", "--wait"], root);

  console.log("==> 2/4 Verifica dipendenze Backend & Frontend...");
  if (!fs.existsSync(path.join(backendDir, "node_modules"))) {
    run(npmCmd, ["install"], backendDir);
  }
  if (!fs.existsSync(path.join(frontendDir, "node_modules"))) {
    run(npmCmd, ["install"], frontendDir);
  }
  if (withSeed) {
    run(npmCmd, ["run", "seed"], backendDir);
  }

  const backendPort = process.env.PORT || readEnvValue(backendEnvPath, "PORT") || "3000";
  const { proc: stripeProc, webhookSecret } = await startStripeWebhookListener(backendPort);

  console.log(`==> 4/4 Avvio Backend (:${backendPort}) e Frontend (:5173)...`);
  const backendEnv = { ...process.env };
  if (webhookSecret) {
    backendEnv.STRIPE_WEBHOOK_SECRET = webhookSecret;
  }

  const b = spawn(npmCmd, ["run", "dev"], { cwd: backendDir, env: backendEnv, shell: isWin });
  const f = spawn(npmCmd, ["run", "dev", "--", "--host"], { cwd: frontendDir, shell: isWin });

  prefixStream(b.stdout, "[BACKEND] ");
  prefixStream(b.stderr, "[BACKEND] ");
  prefixStream(f.stdout, "[FRONTEND]");
  prefixStream(f.stderr, "[FRONTEND]");

  let closing = false;
  function cleanup() {
    if (closing) return;
    closing = true;
    console.log("\nArresto di Backend, Frontend e Stripe listener...");
    b.kill();
    f.kill();
    if (stripeProc && !stripeProc.killed) {
      stripeProc.kill();
    }
    if (stopDocker) {
      console.log("Arresto Docker Compose...");
      spawnSync("docker", ["compose", "stop"], { cwd: root, stdio: "inherit", shell: isWin });
    }
    process.exit(0);
  }

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
}

main().catch((err) => {
  console.error("Errore avvio ambiente dev:", err);
  process.exit(1);
});
