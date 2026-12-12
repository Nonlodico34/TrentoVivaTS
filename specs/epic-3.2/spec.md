# Specifica Tecnica — Epica 3.2: Validazione Admin & Notifiche In-App

## 1. Modello Dati `Notification` (`notifications`)
- `_id`: `ObjectId`
- `recipientUserId`: `ObjectId` (ref `User`, indicizzato `{ recipientUserId: 1, isRead: 1, createdAt: -1 }`)
- `type`: `"SPACE_SUBMITTED" | "SPACE_APPROVED" | "SPACE_REJECTED" | "SYSTEM"`
- `title`: `string` (es. `"Nuovo locale da validare"`, `"Locale approvato e pubblicato"`, `"Locale rifiutato in fase di validazione"`)
- `message`: `string` (include titolo locale e, se rifiutato, `rejectionReason`)
- `relatedEntityType`: `"SPACE" | "BOOKING" | "USER"`
- `relatedEntityId`: `ObjectId` (opzionale)
- `isRead`: `boolean` (default `false`)
- `readAt`: `Date` (opzionale)
- `createdAt`, `updatedAt`: timestamp Mongoose

## 2. Endpoint REST Back-Office Validazione (`ADMIN`)
Tutti gli endpoint `/api/v1/admin/spaces/*` richiedono `authenticateJwt` + `requireRole(UserRole.ADMIN)`.

### 2.1 `GET /api/v1/admin/spaces/pending`
- Restituisce `{ data: AdminPendingSpaceDto[] }` contenente tutti i locali non eliminati (`isDeleted: { $ne: true }`) con `status === "PENDING_VALIDATION"`, ordinati per `updatedAt ASC` (coda FIFO di revisione).
- Ogni elemento include tutti i campi del locale, i metadati del Proprietario (`landlord: { id, fullName, email, phone, vatOrTaxCode }`) e l'elenco completo `media` comprensivo di `PHOTO`, `FLOORPLAN` e `TECHNICAL_DOC`.

### 2.2 `GET /api/v1/admin/spaces/:id`
- Restituisce il dettaglio completo di un singolo locale (qualsiasi stato, purché non `isDeleted`) con dati del Proprietario e allegati completi, per consentire all'Admin di ispezionare anche gli allegati tramite `GET /api/v1/spaces/:id/media/:mediaId/download`.

### 2.3 `POST /api/v1/admin/spaces/:id/approve`
- **Precondizione:** il locale esiste, non è eliminato e ha `status === "PENDING_VALIDATION"` (altrimenti `409 CONFLICT`).
- **Effetti:**
  1. Aggiorna `status = "FREE"`, `validatedBy = adminUserId`, `validatedAt = new Date()`, `rejectionReason = undefined`.
  2. Crea una `Notification` (`type: "SPACE_APPROVED"`) indirizzata a `space.landlordId`.
- **Risposta:** `200 OK` con il DTO aggiornato del locale.

### 2.4 `POST /api/v1/admin/spaces/:id/reject`
- **Body JSON:** `{ "rejectionReason": "string (min 5, max 500 caratteri)" }` (obbligatoria, altrimenti `400 VALIDATION_ERROR`).
- **Precondizione:** il locale esiste, non è eliminato e ha `status === "PENDING_VALIDATION"` (altrimenti `409 CONFLICT`).
- **Effetti:**
  1. Aggiorna `status = "REJECTED"`, `rejectionReason = body.rejectionReason.trim()`, `validatedBy = adminUserId`, `validatedAt = new Date()`.
  2. Crea una `Notification` (`type: "SPACE_REJECTED"`) indirizzata a `space.landlordId` con il testo della motivazione.
- **Risposta:** `200 OK` con il DTO aggiornato del locale.

## 3. Trigger Notifica alla Creazione Locale (`POST /api/v1/landlord/spaces`)
- Quando un Proprietario crea un locale in stato `PENDING_VALIDATION`, il sistema crea una notifica `SPACE_SUBMITTED` per ogni utente attivo con ruolo `ADMIN`.

## 4. Endpoint REST Notifiche Utente (`/api/v1/notifications`)
Richiedono `authenticateJwt` (qualsiasi ruolo autenticato legge esclusivamente le proprie notifiche):
- `GET /api/v1/notifications`: restituisce `{ data: NotificationDto[], unreadCount: number }` ordinate per `createdAt DESC`.
- `PATCH /api/v1/notifications/:id/read`: marca come letta la singola notifica del chiamante (`403 FORBIDDEN` se appartiene a un altro utente, `404 NOT_FOUND` se inesistente).
- `PATCH /api/v1/notifications/read-all`: marca come lette tutte le notifiche non lette dell'utente autenticato.
