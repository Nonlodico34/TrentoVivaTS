# Intent — Epica 2.2: Social Login (Google OAuth2) & Middleware RBAC

- **Sprint:** Sprint 2 — Identità, Autenticazione, RBAC & Profilo GDPR
- **Epica:** 2.2 — Social Login (Google OAuth2) & Middleware RBAC (`RF-01`, `UC-01`, `RNF-02`, `RNF-05`)
- **Stato:** Approvato

---

## 1. Obiettivo di Dominio

Consentire agli utenti di accedere o registrarsi su **Trento Viva** tramite **Google OAuth2** (`POST /api/v1/auth/google`), effettuando il provisioning sicuro dell'account con ruolo base (`CITIZEN`) o ruoli operativi autoassegnabili (`CREATOR`, `LANDLORD`), impedendo qualsiasi autoassegnazione di ruoli istituzionali (`ADMIN`, `PUBLIC_ENTITY`).
Contestualmente, introdurre i middleware centralizzati `authenticateJwt`, `optionalJwt` e `requireRole(...)` per proteggere le rotte API secondo i 5 ruoli del sistema, supportare i ruoli cumulabili (`CREATOR` + `LANDLORD`) e proteggere il catalogo locali dello Sprint 1 con identità JWT reale.