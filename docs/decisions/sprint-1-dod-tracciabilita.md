# Verifica Definition of Done (DoD) & Matrice di Tracciabilità — Sprint 1

**Stato Sprint 1:** COMPLETATO (17/17 commit atomici verificati)
- **Epica 1.1 — Catalogo Locali Commerciali Sfitti:** 5/5 commit completati
- **Epica 1.2 — Catalogo Pubblico Eventi & Pop-Up Store Attivi:** 4/4 commit completati
- **Epica 1.3 — Mappa Interattiva di Trento & Viste Esplorazione:** 8/8 commit completati

---

## 1. Matrice di Tracciabilità Requisiti -> API -> UI -> Test

| Requisito / Story | Descrizione Sintetica | Endpoint API (`oas3.yaml`) | Componenti / Viste UI (`frontend/`) | Suite di Verifica (`backend/tests/`) |
|---|---|---|---|---|
| **RF-04** | Ricerca e filtraggio locali commerciali sfitti (`FREE`) con blocco visibilità Guest | `GET /api/v1/spaces`, `GET /api/v1/spaces/{id}` | `ExploreFilterBar.vue`, `SpaceDetailPage.vue` | `spacesCatalog.test.ts`, `e2eExplore.test.ts` |
| **RF-06 / US-01** | Esplorazione pubblica mappa e catalogo eventi/pop-up attivi senza login (`GUEST`) | `GET /api/v1/events`, `GET /api/v1/events/{id}` | `TrentoMap.vue`, `ExploreMapPage.vue`, `ExploreListPage.vue`, `EventDetailPage.vue` | `eventsCatalog.test.ts`, `e2eExplore.test.ts` |
| **AC-US01-02** | Anteprima punto selezionato sulla mappa in sovrimpressione al click sul pin | `GET /api/v1/events`, `GET /api/v1/spaces` | `TrentoMap.vue`, `MapPreviewCard.vue` | `e2eExplore.test.ts` |
| **AC-US01-03** | Filtro rapido eventi attivi nella giornata odierna (`todayOnly=true`) | `GET /api/v1/events?todayOnly=true` | `ExploreFilterBar.vue`, `explore.store.ts` | `eventsCatalog.test.ts`, `e2eExplore.test.ts` |
| **US-07** | Consultazione scheda dettaglio locale (foto, metratura, tariffa, calendario) | `GET /api/v1/spaces/{id}` | `SpaceDetailPage.vue` | `spacesCatalog.test.ts`, `e2eExplore.test.ts` |
| **RNF-02** | Controllo accessi RBAC (accesso ai locali sfitti negato ai Guest con `403 FORBIDDEN`) | `GET /api/v1/spaces*` | `explore.store.ts`, `SpaceDetailPage.vue` | `spacesCatalog.test.ts`, `e2eExplore.test.ts` |
| **RNF-06** | Prestazioni risposte geospaziali mappa (< 250 ms server-side, `AbortController`) | Header `X-Response-Time-Ms` | `explore.store.ts`, `ExploreMapPage.vue` | `e2eExplore.test.ts` |

---

## 2. Esclusioni di Scope Rispettate

- **RF-07 / UC-06 / US-04 (Gamification):** Nessun riferimento in specifiche, API, DB o UI.
- **RF-11 / UC-08 (Reportistica TARI/IMU):** Nessun riferimento in specifiche, API, DB o UI.

---

## 3. Gate Tecnici Verificati per Chiusura Sprint 1

- [x] `backend`: `npm test` (`8/8` suite Jest, `35/35` test verdi con MongoDB Replica Set in-memory).
- [x] `backend`: `npm run build` (`tsc -p tsconfig.json` strict senza errori) e `npm run lint` (`eslint src tests` pulito).
- [x] `backend`: Swagger UI `/api-docs/` e specifica `/api-docs.json` allineate a `oas3.yaml`.
- [x] `frontend`: `npm run typecheck` (`vue-tsc -b`) e `npm run build` (`vite build`) senza errori.
