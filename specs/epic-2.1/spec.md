# Specifica Tecnica — Epica 2.1: Autenticazione Credenziali (`/api/v1/auth/*`)

- **Riferimenti:** `RF-01`, `RF-02`, `UC-01`, `RNF-05`, `docs/data-model.md`, `oas3.yaml`
- **Endpoint coperti:**
  - `POST /api/v1/auth/register` — Registrazione nuovo utente con ruoli autoassegnabili/cumulabili
  - `POST /api/v1/auth/login` — Autenticazione email + password e rilascio token JWT
  - `POST /api/v1/auth/refresh` — Rinnovo `accessToken` tramite `refreshToken` valido
  - `POST /api/v1/auth/forgot-password` — Generazione token monouso di reset password
  - `POST /api/v1/auth/reset-password` — Impostazione nuova password tramite token monouso

---

## 1. Modello Utente e Ruoli Cumulabili

- Ogni documento `User` mantiene:
  - `role`: `UserRole` (ruolo primario attivo, retrocompatibile con contratti esistenti);
  - `roles`: `UserRole[]` (insieme deduplicato dei ruoli assegnati all'utente; include sempre `role` e, per utenti standard, `CITIZEN`).
- Ruoli ammessi in `POST /api/v1/auth/register`: `CITIZEN`, `CREATOR`, `LANDLORD`.
- Se nel payload viene richiesto `ADMIN` o `PUBLIC_ENTITY` -> `403 FORBIDDEN` (`ErrorCode.FORBIDDEN`).
- Se non viene specificato alcun ruolo -> assegnato `role = CITIZEN`, `roles = ["CITIZEN"]`.
- Se vengono richiesti più ruoli operativi (es. `roles: ["CREATOR", "LANDLORD"]`), l'array salvato contiene `["CITIZEN", "CREATOR", "LANDLORD"]` e `role` assume il ruolo operativo principale (primo ruolo operativo indicato, es. `CREATOR`).

---

## 2. Specifiche Endpoint

### 2.1 `POST /api/v1/auth/register`

- **Request Body (`RegisterRequest`):**
  - `email`: string (email valida, normalizzata lowercase + trim, univoca)
  - `password`: string (min 8 caratteri, almeno 1 maiuscola, 1 minuscola e 1 numero)
  - `fullName`: string (2..120 caratteri, trim)
  - `role`: `UserRole` opzionale (default `CITIZEN`)
  - `roles`: `UserRole[]` opzionale (per attivazione cumulativa `CREATOR` + `LANDLORD`)
  - `phone`: string opzionale
  - `organizationName`: string opzionale (max 150 caratteri)
  - `vatOrTaxCode`: string opzionale (uppercase, trim)
  - `preferredCategories`: `string[]` opzionale
- **Risposte:**
  - `201 Created` -> `AuthSessionResponse` (`user`, `accessToken`, `refreshToken`, `expiresIn`)
  - `400 VALIDATION_ERROR` -> campi mancanti, email malformata o password debole
  - `403 FORBIDDEN` -> tentativo di autoassegnazione `ADMIN` o `PUBLIC_ENTITY`
  - `409 CONFLICT` -> email già registrata nel sistema

### 2.2 `POST /api/v1/auth/login`

- **Request Body (`LoginRequest`):**
  - `email`: string (email valida, lowercase + trim)
  - `password`: string (non vuoto)
- **Regole di dominio:**
  - Cerca l'utente per `email` includendo `passwordHash`.
  - Se l'utente non esiste, è anonimizzato (`isAnonymized === true`), non ha `passwordHash` o la password non corrisponde -> `401 UNAUTHORIZED` (`Credenziali non valide`).
- **Risposte:**
  - `200 OK` -> `AuthSessionResponse` (`user`, `accessToken`, `refreshToken`, `expiresIn`)
  - `400 VALIDATION_ERROR` -> input non valido
  - `401 UNAUTHORIZED` -> credenziali errate

### 2.3 `POST /api/v1/auth/refresh`

- **Request Body (`RefreshTokenRequest`):**
  - `refreshToken`: string (non vuoto)
- **Regole di dominio:**
  - Verifica firma e scadenza del `refreshToken` (`tokenType === "refresh"`).
  - Verifica che l'utente esista ancora e non sia anonimizzato (`isAnonymized === false`).
- **Risposte:**
  - `200 OK` -> `AuthSessionResponse` con nuovi `accessToken` e `refreshToken`
  - `401 UNAUTHORIZED` -> token mancante, scaduto, manomesso o utente non più attivo

### 2.4 `POST /api/v1/auth/forgot-password`

- **Request Body (`ForgotPasswordRequest`):**
  - `email`: string (email valida)
- **Regole di dominio:**
  - Se esiste un utente attivo con tale email, genera un token casuale (32 byte hex), salva `passwordResetTokenHash` (SHA-256) e `passwordResetExpiresAt` (`now + 30 minuti`).
  - In ambiente `test` / `development` può esporre `resetTokenPreview` per facilitare i test automatizzati e la demo locale; in `production` non espone mai il token.
  - Restituisce sempre `202 Accepted` indipendentemente dall'esistenza dell'email (prevenzione user enumeration).

### 2.5 `POST /api/v1/auth/reset-password`

- **Request Body (`ResetPasswordRequest`):**
  - `token`: string (non vuoto)
  - `newPassword`: string (min 8 caratteri, almeno 1 maiuscola, 1 minuscola e 1 numero)
- **Regole di dominio:**
  - Calcola SHA-256 di `token` e cerca l'utente con `passwordResetTokenHash` corrispondente e `passwordResetExpiresAt > now` e `isAnonymized: false`.
  - Aggiorna `passwordHash` e rimuove (`$unset`) `passwordResetTokenHash` e `passwordResetExpiresAt` (token strettamente monouso).
- **Risposte:**
  - `200 OK` -> `{ message: "Password aggiornata con successo" }`
  - `400 VALIDATION_ERROR` -> nuova password non conforme o token non valido/scaduto
