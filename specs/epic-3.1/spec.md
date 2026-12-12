# Specifica Tecnica — Epica 3.1: CRUD Locali Proprietario, Upload Riservato & Calendario

- **Riferimenti:** `RF-03`, `UC-03`, `US-02` (`AC-US02-01..03`), `MU-Fig.2`, `docs/data-model.md`, `oas3.yaml`
- **Sicurezza e RBAC:** Tutti gli endpoint sotto `/api/v1/landlord/spaces` richiedono `authenticateJwt` + `requireRole(UserRole.LANDLORD)`. Ogni operazione su `:id` verifica che `space.landlordId === req.user.userId` (altrimenti `403 FORBIDDEN`) e che il locale non sia eliminato logicamente (`isDeleted !== true`, altrimenti `404 SPACE_NOT_FOUND`).

---

## 1. Endpoints CRUD Locali Proprietario

### 1.1 `GET /api/v1/landlord/spaces`
- Restituisce l'elenco dei locali attivi (`isDeleted: false`) del Proprietario autenticato, ordinati per `createdAt` decrescente.
- Include `status`, `rejectionReason` (se `REJECTED`), `media` completi (`PHOTO`, `FLOORPLAN`, `TECHNICAL_DOC`), `unavailablePeriods` e `bookedRanges`.

### 1.2 `POST /api/v1/landlord/spaces` (`AC-US02-01`, `AC-US02-03`)
- **Input JSON:** `title`, `description`, `category`, `address`, `district` (default `"Centro Storico"`), `location` (`{ type: "Point", coordinates: [longitude, latitude] }`), `areaSqm` (`>= 5`), `dailyRateEur` (`>= 1`), `amenities` (`string[]` opzionale), `unavailablePeriods` (`{ startDate, endDate, reason? }[]` opzionale).
- **Regole di dominio:**
  - Forza sempre `status = SpaceStatus.PENDING_VALIDATION` indipendentemente dal payload.
  - Il locale creato non è restituito da `GET /api/v1/spaces` finché non viene approvato dall'Amministratore (`FREE`).
  - Restituisce `201 Created` con `LandlordSpaceDetail`.

### 1.3 `GET /api/v1/landlord/spaces/:id`
- Restituisce il dettaglio completo del locale del Proprietario autenticato (`200 OK`), inclusi documenti tecnici e motivazione di eventuale rifiuto.

### 1.4 `PATCH /api/v1/landlord/spaces/:id` (`UC-03` Estensione 1)
- Aggiorna parzialmente i campi descrittivi, geografici, economici o le dotazioni del locale.
- **Transizione di stato:**
  - Se lo stato attuale è `REJECTED`, lo stato torna automaticamente a `PENDING_VALIDATION` e `rejectionReason` viene rimosso (`undefined`) per consentire una nuova validazione Admin.
  - Se lo stato attuale è `FREE` o `PENDING_VALIDATION` o `SUSPENDED`, mantiene lo stato corrente (salvo diversa azione esplicita).

### 1.5 `PATCH /api/v1/landlord/spaces/:id/suspend` & `PATCH /api/v1/landlord/spaces/:id/reactivate` (`UC-03` Estensione 2)
- `suspend`: consentito solo se `status === "FREE"` -> imposta `status = "SUSPENDED"` (altrimenti `409 CONFLICT`). Nasconde il locale dal catalogo Creatori senza annullare o alterare eventuali prenotazioni `CONFIRMED` o `ACTIVE` esistenti.
- `reactivate`: consentito solo se `status === "SUSPENDED"` -> imposta `status = "FREE"` (altrimenti `409 CONFLICT`).

### 1.6 `DELETE /api/v1/landlord/spaces/:id` (`UC-03` Estensione 3)
- Verifica l'assenza di prenotazioni `CONFIRMED` o `ACTIVE` sul locale con `endDate >= oggi` (UTC). Se presenti, blocca l'operazione con `409 CONFLICT` (`SPACE_HAS_ACTIVE_BOOKINGS`).
- Altrimenti esegue **eliminazione logica (soft-delete)**: imposta `isDeleted = true`, `deletedAt = now`, `status = SpaceStatus.SUSPENDED` e restituisce `200 OK` con `{ message: "Locale eliminato con successo" }`.

---

## 2. Upload Allegati & Accesso Riservato ai Documenti Tecnici (`AC-US02-02`)

### 2.1 `POST /api/v1/landlord/spaces/:id/media`
- Accetta `multipart/form-data` con campo file `file` e campo testuale `kind` (`PHOTO` | `FLOORPLAN` | `TECHNICAL_DOC`) + `caption` opzionale.
- **Validazione file:**
  - Dimensione massima singolo file: `2 MB` (`2 * 1024 * 1024` byte) -> altrimenti `400 VALIDATION_ERROR`.
  - Limite quantitativo: massimo `5` file per ciascuna tipologia (`PHOTO`, `FLOORPLAN`, `TECHNICAL_DOC`) -> altrimenti `400 VALIDATION_ERROR`.
  - Tipi MIME ed estensioni consentite:
    - `PHOTO`: `image/jpeg`, `image/png`, `image/webp` (`.jpg`, `.jpeg`, `.png`, `.webp`).
    - `FLOORPLAN`: `image/jpeg`, `image/png`, `image/webp`, `application/pdf` (`.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`).
    - `TECHNICAL_DOC`: `application/pdf` (`.pdf`).
- Salva fisicamente il file su disco in `uploads/spaces/<spaceId>/<uuid>.<ext>` e registra i metadati nel subdocumento `media` di `Space` (con `_id` univoco per ciascun allegato).

### 2.2 `GET /api/v1/spaces/:id/media/:mediaId/download` (Controllo Accesso Riservato)
- Per gli allegati di tipo `TECHNICAL_DOC` e `FLOORPLAN` (in particolare PDF tecnici):
  - Richiede `authenticateJwt`.
  - Accesso consentito **esclusivamente** se `req.user.roles` include `ADMIN` oppure se `req.user.userId === space.landlordId.toString()`.
  - Qualsiasi altro utente (`CREATOR`, `CITIZEN`, `PUBLIC_ENTITY` o altro `LANDLORD`) riceve `403 FORBIDDEN`.
- Nel catalogo pubblico per i Creatori (`GET /api/v1/spaces` e `GET /api/v1/spaces/:id`), gli elementi con `kind === "TECHNICAL_DOC"` vengono sempre filtrati dalla risposta.

### 2.3 `DELETE /api/v1/landlord/spaces/:id/media/:mediaId`
- Rimuove l'allegato dall'array `media` del locale e cancella il corrispondente file fisico su disco (`200 OK`).

---

## 3. Finestre di Indisponibilità Manuale a Calendario

### 3.1 `PUT /api/v1/landlord/spaces/:id/unavailable-periods`
- Sostituisce l'elenco `unavailablePeriods` del locale con un array validato di `{ startDate, endDate, reason? }`.
- Valida che per ogni finestra `startDate <= endDate` (`400 VALIDATION_ERROR`).
- Verifica che nessuna finestra si sovrapponga a prenotazioni già `CONFIRMED` o `ACTIVE` sul locale (`409 CONFLICT`, `DOUBLE_BOOKING` / `CONFLICT`), preservando gli affitti già confermati.
