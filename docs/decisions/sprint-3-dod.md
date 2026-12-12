# Definition of Done — Sprint 3 (Ciclo di Vita dei Locali & Validazione Admin)

- **Stato:** Completato (`18/18` commit atomici verificati in CI locale).
- **Baseline di riferimento:** `D1-2026-V1.6_TrentoViva.md`
- **Data chiusura:** 2026-12-12

## Risultati Consegnati

1. **Epica 3.1 — Inserimento & Gestione Locali (Proprietario) (`6/6`):**
  - Specifica funzionale (`specs/epic-3.1/intent.md`, `specs/epic-3.1/spec.md`) e contratto OpenAPI (`oas3.yaml`).
  - CRUD completo dei locali del Proprietario (`/api/v1/landlord/spaces`) con creazione in stato iniziale `PENDING_VALIDATION`, vincoli di ownership, coordinate GeoJSON, superficie, tariffa giornaliera e dotazioni.
  - Gestione allegati multimediali (`POST/DELETE /api/v1/landlord/spaces/:id/media`) con validazione MIME/estensione/dimensione per `PHOTO`, `FLOORPLAN` e `TECHNICAL_DOC`, e download protetto riservato a Proprietario owner e Admin (`/api/v1/spaces/:id/media/:mediaId/download`).
  - Transizioni di ciclo di vita: sospensione temporanea (`FREE -> SUSPENDED`), riattivazione (`SUSPENDED -> FREE`), rimessa in validazione dopo modifica di un annuncio rifiutato (`REJECTED -> PENDING_VALIDATION`), eliminazione logica bloccata in presenza di prenotazioni confermate attive (`UC-03 Est. 1–4`) e finestre di indisponibilità manuale a calendario (`PUT /api/v1/landlord/spaces/:id/unavailable-periods`).

2. **Epica 3.2 — Back-Office Validazione Tecnica (Amministratore) & Notifiche (`5/5`):**
  - Specifica funzionale (`specs/epic-3.2/intent.md`, `specs/epic-3.2/spec.md`) e test di integrazione (`adminSpacesValidation.test.ts`).
  - Coda di istruttoria tecnica (`GET /api/v1/admin/spaces/pending` e `GET /api/v1/admin/spaces/:id`) con anagrafica completa del Proprietario proponente e accesso ai documenti tecnici riservati.
  - Approvazione (`POST /api/v1/admin/spaces/:id/approve` -> `FREE`) e rifiuto motivato obbligatorio (`POST /api/v1/admin/spaces/:id/reject` con `rejectionReason` -> `REJECTED`).
  - Servizio notifiche persistenti (`GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`) per notificare gli Admin al nuovo inserimento (`SPACE_SUBMITTED`) e il Proprietario all'esito della validazione (`SPACE_APPROVED` / `SPACE_REJECTED` con motivazione).

3. **Epica 3.3 — Dashboard Proprietario, Notifiche & Console Validazione Admin (Frontend) (`7/7`):**
  - Viste Proprietario `LandlordDashboardPage`, `LandlordSpacesPage`, `AddSpacePage` ed `EditSpacePage` con componente `MediaDropzone` drag-and-drop per foto, planimetrie e certificati PDF riservati.
  - Console back-office `AdminSpaceValidationPage` (`/admin/spaces`) con ispezione allegati, download protetto PDF, approvazione e rifiuto motivato.
  - Centro notifiche globale `NotificationCenter` integrato in `AppShell` con badge non lette, marcatura letta singola/massiva e deep-linking contestuale.
  - Componenti UI riutilizzabili `StatusBadge` e `ConfirmModal` per i cambi di stato dei locali.
  - Suite E2E `e2eSpacesLifecycle.test.ts` (`15/15` suite Jest, `60/60` test verdi) e build produzione frontend (`vue-tsc -b && vite build`).
