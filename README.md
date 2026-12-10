# Trento Viva

Piattaforma web e mobile per la rigenerazione urbana del centro storico di Trento tramite affitti temporanei brevi (1–30 giorni) di locali sfitti, gestione contratti/pagamenti e mappa interattiva degli eventi e pop-up store.

## Stack Tecnologico

- **Linguaggio:** TypeScript (strict)
- **Backend:** Node.js + Express (`http://localhost:3000`)
- **Database:** MongoDB con Mongoose (Replica Set per transazioni ACID)
- **Frontend:** Vue.js 3 (Vite, Pinia, Vue Router) + SCSS (`http://localhost:5173`)
- **Contratto API:** OpenAPI 3.0 (`oas3.yaml` — Swagger UI su `http://localhost:3000/api-docs`)
- **Testing:** Jest (`mongodb-memory-server` Replica Set in-memory)

## Struttura del Repository

```text
TrentoViva/
├── .github/          # CI GitHub Actions (typecheck, lint, Jest) e PR template
├── backend/          # API REST Express + Mongoose + Jest
├── frontend/         # SPA Vue.js 3 + TypeScript + SCSS
├── specs/            # Specifiche SDD per epica/US e checklist DoD
├── docs/
│   ├── decisions/    # ADR, stack tecnologico e piano sprint/epiche/commit
│   ├── deliverables/ # Documento di requisiti D1
│   ├── requirements.md
│   ├── architecture.md
│   └── data-model.md
├── oas3.yaml         # Contratto OpenAPI 3.0 (fonte di verità API)
├── .env.example      # Variabili d'ambiente di riferimento
└── AGENTS.md         # Contesto, regole operative e comandi ufficiali
)))

## Avvio Rapido

1. **Configurazione ambiente:** copia `.env.example` in `.env` nella root del repository.
2. **Backend (`./backend`):**
   - `npm install`
   - `npm test` (esegue tutte le suite Jest su Replica Set in-memory senza dipendenze esterne)
   - `npm run seed` (popola il database MongoDB locale con utenti demo, locali sfitti e pop-up a Trento)
   - `npm run dev` (avvia API su `:3000` e Swagger UI su `http://localhost:3000/api-docs`)
3. **Frontend (`./frontend`):**
   - `npm install`
   - `npm run dev` (avvia la SPA Vue su `http://localhost:5173` con proxy `/api` e `/health` verso `:3000`)
