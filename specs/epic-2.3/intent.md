# Intent — Epica 2.3: Gestione Profilo Utente & Diritto all'Oblio (GDPR)

- **Sprint:** Sprint 2 — Identità, Autenticazione, RBAC & Profilo GDPR
- **Epica:** 2.3 — Gestione Profilo Utente & Diritto all'Oblio (`RF-02`, `RNF-05`)
- **Stato:** Approvato

---

## 1. Obiettivo di Dominio

Consentire agli utenti autenticati di consultare e aggiornare il proprio profilo personale e professionale (`GET /api/v1/users/me`, `PATCH /api/v1/users/me`), acquisire anche successivamente alla registrazione i ruoli operativi `CREATOR` e/o `LANDLORD` (cumulabili, con divieto assoluto per i ruoli istituzionali `ADMIN` e `PUBLIC_ENTITY`), esercitare il **diritto all'oblio GDPR** (`DELETE /api/v1/users/me`) tramite anonimizzazione irreversibile delle PII mantenendo l'integrità referenziale dei contratti/prenotazioni storici, e consultare il profilo pubblico minimale (`GET /api/v1/users/:id/public`) progettato secondo *Privacy by Design*.