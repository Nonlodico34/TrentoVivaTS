# Specifica Tecnica — Epica 2.2: Google OAuth2 & RBAC Middleware

- **Riferimenti:** `RF-01`, `UC-01`, `RNF-02`, `RNF-05`, `oas3.yaml`
- **Endpoint & Middleware coperti:**
  - `POST /api/v1/auth/google` — Verifica ID token Google e rilascio sessione JWT Trento Viva
  - `authenticateJwt` — Estrazione e verifica `Authorization: Bearer <accessToken>`
  - `optionalJwt` — Estrazione opzionale del Bearer token senza bloccare richieste anonime
  - `requireRole(...allowedRoles)` — Guardia RBAC con supporto a ruoli cumulabili (`req.authUser.roles`)

---

## 1. Flusso `POST /api/v1/auth/google`

- **Request Body (`GoogleAuthRequest`):**
  - `idToken`: string (obbligatorio; ID token Google OAuth2)
  - `role`: `UserRole` opzionale (applicato solo al primo provisioning se non istituzionale)
  - `roles`: `UserRole[]` opzionale (applicato solo al primo provisioning; `ADMIN` e `PUBLIC_ENTITY` -> `403 FORBIDDEN`)
- **Comportamento:**
  1. Verifica la validità dell'ID token Google (`sub`, `email`, `email_verified`, `name`, `picture`, `aud`).
  2. Se esiste già un utente attivo con lo stesso `googleId` o la stessa `email`, collega `googleId` se assente e rilascia `AuthSessionResponse` (`200 OK`) preservando i ruoli esistenti dell'account (es. `ADMIN` già presente a DB non viene sovrascritto).
  3. Se l'utente non esiste, crea il nuovo account con ruolo base `CITIZEN` (più eventuali ruoli operativi consentiti richiesti) e rilascia `AuthSessionResponse` (`200 OK`).
  4. Se il token Google non è valido o l'utente è anonimizzato -> `401 UNAUTHORIZED`.

## 2. Middleware RBAC e Protezione Catalogo Locali

- `authenticateJwt` verifica il Bearer `accessToken` e popola `req.authUser = { userId, email, role, roles, isSimulated: false }`.
- `requireRole(...roles)` verifica che almeno uno dei ruoli presenti in `req.authUser.roles` rientri tra quelli ammessi; in caso contrario restituisce `403 FORBIDDEN`.
- Sul catalogo locali sfitti (`GET /api/v1/spaces`, `GET /api/v1/spaces/:id`), `optionalJwt` + `requireCreatorCatalogAccess` autentica l'utente via JWT reale (`CREATOR`), mantenendo il fallback header `X-Dev-Role` esclusivamente quando `NODE_ENV !== "production"` per compatibilità con i test di sviluppo dello Sprint 1.