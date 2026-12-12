# AGENTS.md — Contesto di progetto

## Struttura dei percorsi

- **Nuovo progetto (target di sviluppo):**
  `C:\Users\Nonlodico34\Stuff\Coding\JS\TrentoViva`
  Monorepo **attivo** (`backend/` + `frontend/` + `specs/` + `docs/`): destinazione della migrazione e spazio di sviluppo dell'applicazione TypeScript.

- **Vecchia versione (sorgente della migrazione):**
  `C:\Users\Nonlodico34\Stuff\Coding\Java\TrentoViva`
  Implementazione **in Java, non finita**, da **migrare** verso il nuovo progetto JS.
  Va consultata come riferimento funzionale e di dominio, non come codice da riutilizzare
  direttamente.

## Materiale di riferimento

- **`./AGENTS_METHOD.md`**
  Definisce il **metodo di comunicazione uomo–macchina** per lo sviluppo
  (workflow esecutivo, blocchi PowerShell 7 auto-contenuti, cattura reale
  dell'output, regole su here-string e tripli backtick, validazione con i comandi
  del repository, promemoria di rilettura del contesto). Va considerato vincolante
  per ogni interazione.

- **`./docs/deliverables/D1-2026-V1.6_TrentoViva.md`**
  Documento di Requirements Engineering di riferimento (`D1-V1.6`).

- **`./docs/slides/`**
  Contiene le **slide del corso universitario** da consultare come riferimento
  teorico/istruttivo durante lo sviluppo e la migrazione.

- **`./docs/decisions/`**
  Contiene le **decisioni progettuali** prese durante lo sviluppo, da rispettare
  per non introdurre regressioni o incoerenze.

## Indicazioni operative

- Prima di modificare codice, verificare lo stato del monorepo e
  consultare la vecchia versione Java per capire requisiti di dominio e flussi da migrare.
- Seguire sempre le regole di `./AGENTS_METHOD.md` per formato dei blocchi,
  logging dell'output e verifica delle modifiche.
- Consulare `./docs/slides/` per mantenere il progetto in linea con i requisiti didattici
- Il progetto EasyLib è l'esempio visto in aula durante le lezioni, il nostro progetto è TrentoViva. Non confondere i due progetti: il primo è un esempio, il secondo è il target di sviluppo.
- Consultare spesso la cartella `./docs/decisions/` siccome contiene le decisioni prese con la massima attenzione durante lo sviluppo del progetto, e che vanno rispettate per non introdurre regressioni o incoerenze.

## Vincoli di Scope (MVP / Core)

- **Gamification (RF-07, UC-06, US-04) ESCLUSA per ora:** non includere check-in, QR code premio, punti o badge in nessuna documentazione tecnica, specifica (`intent.md`, `spec.md`), contratto OpenAPI (`oas3.yaml`), schema DB o codice. Di conseguenza, in `RF-12` restano escluse anche la heatmap check-in (`AC-US06-02`) e le metriche di afflusso gamification. Eventuale reintroduzione solo alla fine completa del progetto, se richiesta.
- **Reportistica fiscale / incentivi comunali (RF-11, UC-08) INCLUSA come ricevuta/resoconto annuale per commercialista (730 / TARI-IMU):** implementare la generazione e il download dal profilo del Proprietario (con selezione dell'anno di riferimento) di una ricevuta/resoconto riepilogativo contenente lo storico dei contratti conclusi, i corrispettivi e il numero complessivo di giorni effettivi di riattivazione dei locali, così che il commercialista possa utilizzarla in dichiarazione dei redditi (Modello 730) o per eventuali sgravi comunali TARI/IMU.

## Stack Tecnologico Vincolante (./docs/decisions/stack-tecnologico.md)

- **Linguaggio:** TypeScript (strict) — *nota: motivare nel D2 perché TypeScript e non JS puro*
- **Backend:** Node.js + Express
- **Database:** MongoDB con Mongoose
- **Frontend & Styling:** Vue.js (Vue 3 + Vite) + SCSS
- **Contratto API:** OpenAPI 3 (oas3.yaml)
- **Testing:** Jest

## Comandi Ufficiali del Repository (Build, Lint, Test, Avvio)

### Backend (`./backend`)
- **Installazione dipendenze:** `npm install`
- **Compilazione TypeScript (strict):** `npm run build` (`tsc -p tsconfig.json`)
- **Linting ESLint:** `npm run lint` (`eslint src tests`)
- **Test automatici Jest:** `npm test` (`jest --runInBand`)
- **Seed database demo Trento:** `npm run seed` (`tsx src/scripts/seed.ts`)
- **Avvio sviluppo (hot-reload):** `npm run dev` (`tsx watch src/server.ts`)
- **Avvio produzione (Gate):** `npm start` (`node dist/server.js`, richiede `npm run build`)

### Frontend (`./frontend`)
- **Installazione dipendenze:** `npm install`
- **Type-check Vue + TypeScript:** `npm run typecheck` (`vue-tsc -b`)
- **Build produzione:** `npm run build` (`vue-tsc -b && vite build`)
- **Avvio sviluppo (porta 5173 con proxy verso `:3000`):** `npm run dev`