# Decisioni Architetturali — Stack Tecnologico (ADR-001)

- **Stato:** Approvato
- **Progetto:** Trento Viva (`C:\Users\Nonlodico34\Stuff\Coding\JS\TrentoViva`)
- **Riferimenti:** `AGENTS.md`, `D1-2026-V1.4_TrentoViva.md` (RNF-02, RNF-03, RNF-04, RNF-05)

---

## Matrice dello Stack Tecnologico

| Layer / Ambito | Tecnologia Scelta | Ruolo nel Sistema | Tag / Note per Documentazione (D2) |
| :--- | :--- | :--- | :--- |
| **Linguaggio** | **TypeScript** (strict mode) | Tipizzazione statica condivisa tra backend, modelli Mongoose e frontend Vue | `[DA MOTIVARE NEL D2: perché TypeScript invece di JavaScript puro]` |
| **Runtime Backend** | **Node.js** (LTS) | Esecuzione server-side event-driven | Standard di riferimento del corso |
| **Web Framework** | **Express** | Routing RESTful, middleware JWT/RBAC, gestione errori e file upload | Leggero, modulare, compatibile con ecosistema OpenAPI |
| **Database & ODM** | **MongoDB** con **Mongoose** | Persistenza documenti, query geospaziali (`2dsphere`), validazione schema e transazioni ACID | Replica Set richiesto per transazioni multi-documento (RNF-04 double-booking) |
| **Frontend SPA** | **Vue.js** (Vue 3 + Composition API + Vite) | Interfaccia web responsive mobile-first e desktop (RNF-02) | Single Page Application reattiva e modulare |
| **Styling / CSS** | **SCSS** (Sass) | Architettura stili modulare (_variables.scss, _layouts.scss, _components.scss) e design responsive | Riutilizza la struttura visuale e i token della UI progettata nel D1 |
| **Contratto API** | **OpenAPI 3.0 (`oas3.yaml`)** | Specification-Driven Development, documentazione interattiva (Swagger UI) e validazione | Fonte di verità per endpoint, DTO e codici HTTP |
| **Testing** | **Jest** (+ `ts-jest` / `supertest`) | Test unitari, test di integrazione API e test di accettazione TDD (RNF-03) | Runner unico per suite backend/dominio |

---

## Approfondimenti e Vincoli Operativi

### 1. Linguaggio: TypeScript
- **Tag D2:** `TODO(D2): Motivare formalmente nel documento D2 la scelta di TypeScript rispetto a JavaScript vanilla.`
- **Spunti tecnici da riportare nel D2:**
  - Prevenzione a compile-time di errori di tipo su DTO, payload API, stati delle state-machine (`SpaceStatus`, `BookingStatus`) e calcoli finanziari (`split-fee` RF-10).
  - Allineamento diretto tra i contratti definiti in `oas3.yaml`, gli schemi Mongoose e i componenti Vue.js, migliorando la manutenibilità e la testabilità (RNF-03).
  - Refactoring sicuro durante gli sprint iterativi e migliore supporto al workflow assistito da agenti AI.

### 2. Backend: Node.js + Express
- Architettura a livelli (`routes` -> `controllers` -> `services` -> `models/repositories`) per separare la logica di business dal trasporto HTTP (RNF-03).
- Middleware centralizzati per autenticazione JWT, autorizzazione basata sui 5 ruoli (`CITIZEN`, `CREATOR`, `LANDLORD`, `ADMIN`, `PUBLIC_ENTITY`), validazione input e gestione uniforme degli errori (`GlobalErrorHandler`).

### 3. Persistenza: MongoDB con Mongoose
- Modellazione orientata ai documenti con schemi Mongoose tipizzati (`User`, `Space`, `Booking`, `Contract`, `Event`, `Review`).
- **Indici geospaziali (`2dsphere`):** supporto nativo alle query su mappa interattiva di Trento (RF-04, RF-06, RNF-06 `< 2s`).
- **Integrità transazionale (RNF-04):** utilizzo delle sessioni/transazioni ACID di MongoDB (su Replica Set) per impedire il *double booking* sullo stesso locale nelle stesse date (RF-05).

### 4. Frontend & Styling: Vue.js + SCSS
- Sviluppo in **Vue 3** (`<script setup lang="ts">`) con **Vue Router** (guardie di navigazione per ruolo), gestione stato centralizzata (**Pinia**) e build tramite **Vite**.
- Design *responsive* basato su **SCSS** (`_variables.scss`, `_layouts.scss`, `_components.scss`) per coprire sia l'uso in mobilità (Cittadini) sia da desktop (Proprietari, Creatori, Amministratori, Ente Pubblico — RNF-02).

### 5. Contratto & Qualità: OpenAPI + Jest
- **OpenAPI (`oas3.yaml`):** aggiornato prima dell'implementazione di ogni User Story (`intent.md` -> `spec.md` -> `oas3.yaml` -> `plan.md` -> codice) ed esposto tramite Swagger UI per le demo di fine sprint.
- **Jest:** adozione del ciclo TDD (*red -> green -> refactor*); ogni Acceptance Criterion (`AC-*`) delle User Story ha almeno un test automatico dedicato.

