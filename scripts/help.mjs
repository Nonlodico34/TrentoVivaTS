const commands = [
  ["npm run dev", "Avvia MongoDB (Docker), backend (:3000) e frontend (:5173) in parallelo"],
  ["npm run dev:seed", "Come dev, ma esegue prima il seed del database demo"],
  ["npm run dev:stop-db", "Come dev, ma ferma Docker Compose quando premi Ctrl+C"],
  ["npm run dev:backend", "Avvia MongoDB (Docker) e backend dev in hot-reload"],
  ["npm run dev:backend:seed", "Come dev:backend, ma esegue prima il seed"],
  ["npm run dev:frontend", "Avvia solo il frontend Vue 3 + Vite (:5173)"],
  ["npm run seed", "Popola MongoDB con i dati demo di Trento Viva"],
  ["npm run build", "Compila backend (TypeScript) e frontend (Vite dist/)"],
  ["npm run build:backend", "Compila solo il backend"],
  ["npm run build:frontend", "Compila solo il frontend"],
  ["npm run lint", "Esegue ESLint sul backend (src + tests)"],
  ["npm run typecheck", "Esegue vue-tsc sul frontend"],
  ["npm test", "Esegue la suite di test Jest del backend"],
  ["npm run help", "Mostra questo elenco di comandi"]
];

console.log("\n=== Trento Viva - Comandi disponibili ===\n");
const pad = Math.max(...commands.map(([cmd]) => cmd.length)) + 2;
for (const [cmd, desc] of commands) {
  console.log(`  ${cmd.padEnd(pad)} ${desc}`);
}
console.log("");