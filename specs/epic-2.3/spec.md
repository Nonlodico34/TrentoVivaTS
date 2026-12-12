# Specifica Tecnica — Epica 2.3: Profilo Utente, Ruoli Cumulabili & GDPR

- **Riferimenti:** `RF-02`, `RNF-05`, `docs/data-model.md`, `oas3.yaml`
- **Endpoint coperti:**
  - `GET /api/v1/users/me` — Profilo completo dell'utente autenticato
  - `PATCH /api/v1/users/me` — Aggiornamento anagrafica, contatti, dati fiscali/startup e acquisizione ruoli operativi (`CREATOR`, `LANDLORD`)
  - `DELETE /api/v1/users/me` — Cancellazione account / Diritto all'oblio GDPR con anonimizzazione
  - `GET /api/v1/users/:id/public` — Profilo pubblico minimale (*Privacy by Design*)

---

## 1. Consultazione e Aggiornamento Profilo (`GET` / `PATCH /api/v1/users/me`)

- Richiede `authenticateJwt`.
- Campi aggiornabili tramite `PATCH /api/v1/users/me`:
  - `fullName`, `phone`, `avatarUrl`, `bio`, `organizationName`, `vatOrTaxCode`, `preferredCategories`
  - `addRoles`: `UserRole[]` opzionale per acquisire successivamente alla registrazione il ruolo `CREATOR` e/o `LANDLORD`.
- **Vincoli di dominio:**
  - Se `addRoles` contiene `ADMIN` o `PUBLIC_ENTITY` -> `403 FORBIDDEN`.
  - L'attivazione di `LANDLORD` richiede la presenza (nel payload o già salvati nel profilo) di `phone` e `vatOrTaxCode`; in mancanza -> `400 VALIDATION_ERROR`.
  - L'attivazione di `CREATOR` richiede la presenza (nel payload o già salvati nel profilo) di `organizationName` o `vatOrTaxCode`; in mancanza -> `400 VALIDATION_ERROR`.
  - Quando viene attivato il primo ruolo operativo su un account `CITIZEN`, `role` si aggiorna al nuovo ruolo operativo mentre `roles` conserva tutti i ruoli cumulati (`CITIZEN`, `CREATOR`, `LANDLORD`).

## 2. Diritto all'Oblio GDPR (`DELETE /api/v1/users/me`)

- Richiede `authenticateJwt`.
- Se l'utente ha prenotazioni `CONFIRMED` ancora in corso o future (`endDate >= now`), la cancellazione viene bloccata con `409 CONFLICT` fino a conclusione/annullamento dei vincoli contrattuali attivi.
- Altrimenti esegue l'**anonimizzazione irreversibile** del documento `User` (mantenendo `_id` per integrità referenziale su `Booking`, `Contract`, `Review` storici):
  - `email`: `deleted_<userId>@anonymized.trentoviva.local`
  - `fullName`: `"Utente Anonimizzato"`
  - `$unset` di `passwordHash`, `googleId`, `phone`, `avatarUrl`, `bio`, `organizationName`, `vatOrTaxCode`, `passwordResetTokenHash`, `passwordResetExpiresAt`
  - `preferredCategories: []`, `favoriteEventIds: []`
  - `isAnonymized: true`, `anonymizedAt: <now>`
- Restituisce `200 OK` con `{ message: "Account eliminato e dati personali anonimizzati secondo GDPR" }`. I token JWT precedentemente emessi risultano immediatamente invalidati (`401 UNAUTHORIZED`).

## 3. Profilo Pubblico Minimale (`GET /api/v1/users/:id/public`)

- Accessibile pubblicamente senza esporre dati sensibili (*Privacy by Design*, `RNF-05`).
- Non espone MAI `email`, `phone`, `vatOrTaxCode`, `favoriteEventIds`, `preferredCategories`.
- Espone esclusivamente: `id`, `displayName` (`organizationName || fullName`), `role`, `roles`, `avatarUrl`, `bio`, `organizationName`, `averageRating`, `reviewsCount`, `isAnonymized`, `memberSince`.