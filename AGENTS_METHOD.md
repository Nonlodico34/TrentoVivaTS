# AGENTS_METHOD.md — Metodo di Comunicazione & Esecuzione PowerShell 7

## Workflow Esecutivo (PowerShell 7)

- Fornire **blocchi di codice PowerShell 7 (`pwsh`)** auto-contenuti per ogni step (ricognizione, modifica, verifica).
- **Streaming Real-Time + Cattura Integrale (`Start-Transcript` + `ForEach-Object` + Clipboard):**
  - Ogni blocco deve inizializzare la codifica UTF-8, disabilitare qualsiasi pager interattivo (`$env:GIT_PAGER = "cat"; $env:PAGER = "cat"`) e avviare `Start-Transcript` su un file temporaneo in `%TEMP%`, chiudendo con `Stop-Transcript` nel blocco `finally`.
  - Per garantire che anche l'output (stdout + stderr) dei **processi nativi esterni** (`git`, `npm`, `npx`, `jest`, `tsc`, `eslint`) scorra **riga per riga in tempo reale** sul terminale **e** venga registrato nel transcript, instradarli sempre tramite `2>&1 | ForEach-Object { $_.ToString() }` e verificare subito `$LASTEXITCODE` (`if ($LASTEXITCODE -ne 0) { throw "..." }`).
  - Al termine, il blocco `finally` legge il transcript, rimuove i banner `**********************` di intestazione/chiusura e copia tutto negli appunti tramite `Set-Clipboard`.
- **Divieto Assoluto di Comandi Interattivi / Pager (`less`, `more`, prompt):**
  - Ogni comando `git` multipagina (`git diff`, `git log`, `git show`, `git branch`) **deve** usare `git --no-pager` oltre a `$env:GIT_PAGER = "cat"`, in modo che non venga mai aperto `less` o alcun pager interattivo.
  - Non usare mai `exit` nei blocchi incollabili (chiude il terminale VS Code); usare `try / catch / finally` o `return`.
- **Regole di Syntax Safety (Here-String & Markdown):**
  - In TypeScript dentro here-string, evitare generici con parentesi angolari annidate (`useRef>`) che possono essere alterati dal copia-incolla web; preferire type assertion (`as Map<string, string>`) o inferenza.
  - Quando si scrivono file Markdown (`.md`) da PowerShell dentro una risposta chat, **non inserire mai tripli backtick letterali dentro la here-string**; usare invece il segnaposto `(((` e sostituirlo a runtime tramite `.Replace('(((', [string]::new([char]96, 3))`.
  - **Divieto di here-string annidate (`@'` / `@"`):** usare stringhe single-line, segnaposti dedicati (`@@'` / `@@"`) oppure codifica Base64 per evitare chiusure premature della here-string esterna.
- **Promemoria di Contesto:**
  - Ogni 3–4 blocchi PowerShell / messaggi scambiati, includere nel blocco di ricognizione la rilettura di `AGENTS.md`, `AGENTS_METHOD.md` e dei documenti di decisione pertinenti (`./docs/decisions/`), mantenendo aggiornate le checkbox `[x]` su `docs/decisions/piano-sprint-epiche-commit.md`.
- **Validazione Continua:**
  - Validare sempre le modifiche con i comandi ufficiali documentati in `AGENTS.md` (`npm test`, `npm run build`, `npm run lint`, `npm run typecheck`).
