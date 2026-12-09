# Trento Viva

Piattaforma web e mobile per la rigenerazione urbana del centro storico di Trento tramite affitti temporanei brevi (1–30 giorni) di locali sfitti, gestione contratti/pagamenti e mappa interattiva degli eventi e pop-up store.

## Stack Tecnologico

- **Linguaggio:** TypeScript (strict)
- **Backend:** Node.js + Express
- **Database:** MongoDB con Mongoose
- **Frontend:** Vue.js 3 (Vite, Pinia, Vue Router) + SCSS
- **Contratto API:** OpenAPI 3.0 (`oas3.yaml`)
- **Testing:** Jest

## Struttura del Repository

```text
TrentoViva/
├── backend/          # API REST Express + Mongoose + Jest
├── frontend/         # SPA Vue.js 3 + TypeScript + SCSS
├── specs/            # Specifiche per epica e User Story (intent.md, spec.md, plan.md)
├── docs/
│   ├── decisions/    # ADR, stack tecnologico e piano sprint/epiche/commit
│   └── deliverables/ # Documento di requisiti D1
├── .env.example      # Variabili d'ambiente di riferimento
└── AGENTS.md         # Contesto e regole operative del repository
```

## Avvio Rapido (dopo setup Sprint 0)

1. Copia `.env.example` in `.env` e configura le variabili locali.
2. Avvia backend e frontend secondo i comandi documentati in `AGENTS.md`.
