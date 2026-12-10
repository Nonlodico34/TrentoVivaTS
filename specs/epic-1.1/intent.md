# Intent — Epica 1.1: Catalogo Locali Sfitti per Creatori (Read-Only, demo dev)

- **Sprint:** Sprint 1 — Esplorazione Pubblica e Catalogo Locali (demo dev)
- **Epica:** 1.1 — Catalogo Locali Sfitti per Creatori (`RF-04`, `UC-02`, `US-07`)
- **Stato:** In corso (Fase 1: Definizione Specifiche & Contratto OpenAPI)

---

## 1. Obiettivo di Dominio

Permettere a un **Creatore** (`CREATOR` — artigiani, giovani designer, startup, associazioni culturali) di esplorare e filtrare i locali commerciali sfitti del Comune di Trento idonei ad ospitare un Temporary / Pop-Up Store (`1–30 giorni`), consultandone le caratteristiche tecniche, le foto, le coordinate geografiche e la disponibilità effettiva a calendario prima di avviare una richiesta di prenotazione.

## 2. Vincoli di Accesso e Sicurezza (D1 V1.6)

- **Accesso riservato ai Creatori:** A differenza della mappa eventi/pop-up (pubblica per qualsiasi `GUEST`), il catalogo dei locali sfitti (`GET /api/v1/spaces` e `GET /api/v1/spaces/{id}`) è riservato esclusivamente agli utenti con ruolo `CREATOR` (o profilo con ruoli cumulabili includenti `CREATOR`).
- **Isolamento ambiente `dev` / `test` (Sprint 1):** Poiché l'autenticazione JWT completa e il controllo RBAC definitivo vengono introdotti nello Sprint 2 (Epica 2.2), nello Sprint 1 l'identità Creatore è simulata **esclusivamente** in ambiente di sviluppo/test (`NODE_ENV !== "production"`) tramite header dedicato (`X-Dev-Role: CREATOR`).
- **Fail-Closed in produzione e per Guest:** Qualsiasi richiesta priva di identità `CREATOR` (inclusi i visitatori `GUEST` non autenticati) riceve `403 Forbidden`. In ambiente `production`, l'header simulato `X-Dev-Role` viene ignorato e l'accesso negato per default fino all'attivazione del middleware JWT nello Sprint 2.

## 3. Visibilità degli Annunci & Disponibilità

- Sono visibili nel catalogo **esclusivamente** i locali validati dall'Amministratore e attivi (`status === "FREE"`). I locali in stato `PENDING_VALIDATION`, `REJECTED`, `SUSPENDED` o `OCCUPIED` non compaiono mai nell'elenco né sono consultabili nel dettaglio pubblico.
- Ogni scheda locale espone gli intervalli di indisponibilità (`bookedRanges`) calcolati unendo le finestre di blocco manuale del Proprietario (`unavailablePeriods`) e le prenotazioni confermate/attive (`CONFIRMED`, `ACTIVE`), così da evitare richieste su date già occupate.

## 4. Perimetro Escluso

- **RF-07 (Gamification / QR check-in)** e **RF-11 (Reportistica fiscale TARI/IMU)** restano rigorosamente esclusi.
- Inserimento/modifica annunci (`LANDLORD`), moderazione (`ADMIN`) e prenotazione flash (`CREATOR`) appartengono agli Sprint 3 e 4.
