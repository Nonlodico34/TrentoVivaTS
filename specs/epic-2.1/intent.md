# Intent — Epica 2.1: Registrazione, Hashing Sicuro & Login Credenziali

- **Sprint:** Sprint 2 — Identità, Autenticazione, RBAC & Profilo GDPR
- **Epica:** 2.1 — Registrazione, Hashing Sicuro & Login Credenziali (`RF-01`, `RF-02`, `UC-01`, `RNF-05`)
- **Stato:** Approvato (Fase 1: Specifiche e Contratto OpenAPI)

---

## 1. Obiettivo di Dominio

Consentire ai nuovi utenti di registrarsi su **Trento Viva** scegliendo il proprio profilo operativo (Cittadino, Creatore, Proprietario o entrambi i ruoli operativi cumulabili), autenticarsi in modo sicuro tramite email e password (con emissione di coppia di token JWT `accessToken` + `refreshToken`) e recuperare l'accesso in caso di smarrimento della password tramite token monouso a scadenza.

## 2. Attori e Regole dei Ruoli

- **Visitatore non autenticato (`GUEST`):** Può avviare registrazione, login e richiesta/conferma reset password.
- **Ruoli autoassegnabili in registrazione:**
  - `CITIZEN` (ruolo base di default, sempre incluso o selezionabile);
  - `CREATOR` (richiede opzionalmente `organizationName` e/o `vatOrTaxCode`);
  - `LANDLORD` (richiede opzionalmente `phone` e `vatOrTaxCode`).
  - **Cumulabilità (`CREATOR` + `LANDLORD`):** Un utente può attivare entrambi i ruoli operativi già in fase di registrazione (o successivamente dal profilo in Epica 2.3).
- **Ruoli istituzionali riservati (`ADMIN`, `PUBLIC_ENTITY`):** Non possono mai essere autoassegnati tramite registrazione pubblica; qualsiasi tentativo di inviare `ADMIN` o `PUBLIC_ENTITY` nel payload di registrazione viene respinto con `403 FORBIDDEN`.

## 3. Vincoli di Sicurezza e Conformità (RNF-05)

- **Hashing password:** Le password in chiaro non vengono mai memorizzate né loggate; vengono cifrate tramite `scrypt` / `bcrypt` con salt casuale per utente (`passwordHash` con `select: false` su Mongoose).
- **Token JWT:** Emissione di `accessToken` (breve durata, es. `15m` / `1h`, contenente `sub`, `email`, `role`, `roles`) e `refreshToken` (durata estesa, es. `7d`) per rinnovare la sessione senza reinserire le credenziali.
- **Recupero password anti-enumerazione:** `POST /api/v1/auth/forgot-password` risponde sempre `202 Accepted` con messaggio neutro anche se l'email non è registrata, evitando l'enumerazione degli account. Il token monouso viene salvato solo sotto forma di hash SHA-256 con scadenza (`30 minuti`).

## 4. Perimetro Escluso

- Login social Google OAuth2 e middleware `authenticateJwt` / `requireRole` sulle rotte protette appartengono all'**Epica 2.2**.
- Gestione profilo e diritto all'oblio GDPR appartengono all'**Epica 2.3**.
- **RF-07** (Gamification) e **RF-11** (Reportistica TARI/IMU) restano rigorosamente esclusi.
