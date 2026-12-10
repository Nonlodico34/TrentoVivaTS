# Definition of Done — Sprint 0 (Fondamenta & Architettura)

- **Stato:** COMPLETATO (Gate Superato)
- **Data chiusura:** 2026-12-09
- **Epiche completate:** Epica 0.1, Epica 0.2, Epica 0.3

---

## Checklist di Chiusura Sprint 0

| Criterio DoD | Artefatto / Evidenza | Stato |
| :--- | :--- | :---: |
| Struttura monorepo `backend/` e `frontend/` inizializzata | `.gitignore`, `.env.example`, `AGENTS.md`, `docs/decisions/struttura-progetto.md` | [x] |
| Backend Node.js + Express + TypeScript strict + ESLint + Jest | `backend/tsconfig.json`, `backend/eslint.config.mjs`, `backend/jest.config.ts` | [x] |
| Frontend Vue 3 + TypeScript + Pinia + Vue Router + SCSS + proxy API | `frontend/vite.config.ts`, `frontend/src/styles/`, `frontend/src/components/layout/AppShell.vue` | [x] |
| Connessione MongoDB + Mongoose configurata per Replica Set (ACID) | `backend/src/config/database.ts`, `backend/tests/database.test.ts` | [x] |
| Schemi Mongoose tipizzati con indici `2dsphere` e vincoli univoci | `backend/src/models/*.model.ts`, `backend/tests/schemaConstraints.test.ts` | [x] |
| Script di seed deterministico per Trento (utenti, locali, pop-up) | `backend/src/scripts/seed.ts`, `backend/tests/seed.test.ts` | [x] |
| Documentazione architetturale e di dominio (esclusi `RF-07` e `RF-11`) | `docs/requirements.md`, `docs/architecture.md`, `docs/data-model.md` | [x] |
| Contratto OpenAPI 3.0 base e Swagger UI raggiungibile | `oas3.yaml`, `backend/src/config/swagger.ts` (`/api-docs`, `/api-docs.json`) | [x] |
| Validazione input (Zod) e serializzazione uniforme errori (`ErrorResponse`) | `backend/src/middlewares/validateRequest.ts`, `backend/src/middlewares/globalErrorHandler.ts` | [x] |
| Client HTTP tipizzato Vue allineato a `ErrorResponse` e `PaginationMeta` | `frontend/src/types/api.types.ts`, `frontend/src/services/httpClient.ts` | [x] |
| Pipeline CI GitHub Actions per typecheck, lint e test automatici | `.github/workflows/ci.yml`, `.github/pull_request_template.md` | [x] |
| Gate Sprint 0 verificato (`build`, `lint`, `test` e avvio `node dist/server.js`) | 5/5 test suite Jest verdi, build backend e frontend verdi | [x] |
