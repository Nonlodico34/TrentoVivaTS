# Definition of Done — Sprint 2 (Identità, Autenticazione, RBAC & Profilo GDPR)

- **Stato:** Completato (`21/21` commit atomici verificati in CI locale).
- **Baseline di riferimento:** `D1-2026-V1.6_TrentoViva.md`
- **Data chiusura:** 2026-12-12

## Risultati Consegnati

1. **Epica 2.1 — Autenticazione Credenziali & Recovery (`5/5`):**
   - Registrazione con ruolo base `CITIZEN` e ruoli operativi cumulabili (`CREATOR`, `LANDLORD`), login JWT (`accessToken` + `refreshToken`), rotazione sessione (`/api/v1/auth/refresh`), flusso di recupero password con token monouso hashato SHA-256 (`forgot-password` / `reset-password`).
2. **Epica 2.2 — Social Login Google OAuth2 & RBAC (`4/4`):**
   - Integrazione `POST /api/v1/auth/google` con verifica crittografica `google-auth-library` e collegamento automatico per `googleId` / `email`.
   - Middleware `authenticateJwt` e `requireRole` con supporto multi-ruolo cumulabile (`req.authUser.roles`) su endpoint protetti (incluso il catalogo locali sfitti `GET /api/v1/spaces` riservato a `CREATOR`/`ADMIN`).
3. **Epica 2.3 — Gestione Profilo, Ruoli Cumulabili & Privacy GDPR (`5/5`):**
   - Consultazione e aggiornamento profilo (`GET/PATCH /api/v1/users/me`) con attivazione anche successiva dei ruoli `CREATOR` e `LANDLORD`.
   - Diritto all'oblio (`DELETE /api/v1/users/me`) con blocco in presenza di contratti attivi/futuri e anonimizzazione irreversibile dei dati identificativi.
   - Profilo pubblico minimale (`GET /api/v1/users/:id/public`) conforme a *Privacy by Design*.
4. **Epica 2.4 — Flussi Auth & Area Account Frontend (`7/7`):**
   - Store Pinia `useAuthStore`, refresh trasparente su `401` in `httpClient.ts`, integrazione automatica `CREATOR` su mappa ed elenco locali sfitti.
   - Pagine `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `AccountSettingsPage`, `PublicProfilePage`, `roleNavigationGuard` e navigazione dinamica in `AppShell`.
   - Suite di test automatizzati backend + E2E (`12/12` suite Jest verdi) e build produzione frontend (`vue-tsc -b && vite build`).