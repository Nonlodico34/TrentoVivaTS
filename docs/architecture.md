# Architettura Software — Trento Viva

- **Versione:** 1.0 (Sprint 0 Baseline)
- **ADR di riferimento:** `docs/decisions/stack-tecnologico.md`, `docs/decisions/struttura-progetto.md`

---

## 1. Vista Logica a Livelli (Monorepo)

```text
+-------------------------------------------------------------------+
|                 FRONTEND SPA (Vue 3 + TypeScript)                 |
|  Views (Explore, Auth, Creator, Landlord, Admin, Municipality)    |
|  Components (TrentoMap, MediaDropzone, OtpSignatureModal)         |
|  Pinia Stores (auth, spaces, events, bookings, system, toast)     |
|  Typed HTTP Client (/api/v1/* + ErrorResponse mapping)            |
+---------------------------------+---------------------------------+
                                  | REST / JSON (HTTPS / Vite Proxy)
                                  v
+-------------------------------------------------------------------+
|              BACKEND REST API (Node.js + Express + TS)            |
|  Middlewares: Helmet, CORS, authenticateJwt, requireRole, Zod     |
|  Routes (/api/v1/*) -> Controllers -> Domain Services             |
|  OpenAPI 3.0 Contract (oas3.yaml) + Swagger UI (/api-docs)        |
|  GlobalErrorHandler (RFC-style uniform ErrorResponse)             |
+---------------------------------+---------------------------------+
                                  | Mongoose ODM + ACID Sessions
                                  v
+-------------------------------------------------------------------+
|            PERSISTENZA (MongoDB Replica Set + 2dsphere)           |
|  Collections: users, spaces, bookings, contracts, events, reviews |
+-------------------------------------------------------------------+
)))

---

## 2. Macchine a Stati Principali

### Ciclo di Vita del Locale (`SpaceStatus`)
1. `PENDING_VALIDATION`: stato iniziale all'inserimento da parte di un `LANDLORD`.
2. `FREE`: approvato da un `ADMIN`; visibile pubblicamente su mappa e lista.
3. `REJECTED`: rifiutato da un `ADMIN` con motivazione obbligatoria (`rejectionReason`).
4. `OCCUPIED`: locale impegnato durante una finestra di locazione attiva.
5. `SUSPENDED`: annuncio temporaneamente nascosto dal Proprietario.

### Ciclo di Vita della Prenotazione (`BookingStatus`)
1. `PENDING_PAYMENT`: slot bloccato in transazione ACID in attesa di esito pagamento (`RF-05`, `RNF-04`).
2. `PENDING_SIGNATURE`: pagamento `PAID` confermato (`RF-09`), contratto generato in attesa di firma OTP.
3. `CONFIRMED`: codice OTP verificato con successo; calendario bloccato e pubblicazione pop-up abilitata.
4. `ACTIVE` -> `COMPLETED`: finestra temporale in corso / conclusa (sblocca recensioni `RF-08`).
5. `CANCELLED` / `EXPIRED`: annullamento o rollback automatico in caso di pagamento rifiutato/scaduto.

---

## 3. Strategia Transazionale Anti Double-Booking (`RNF-04`)

La creazione di una prenotazione esegue all'interno di una **sessione transazionale MongoDB (`session.withTransaction`)**:
1. Verifica che lo spazio esista e sia in stato `FREE`, che la durata sia compresa tra `1` e `30` giorni e che non ricada in `unavailablePeriods`.
2. Query di sovrapposizione su `BookingModel` per lo stesso `spaceId` con stati bloccanti (`PENDING_PAYMENT`, `PENDING_SIGNATURE`, `CONFIRMED`, `ACTIVE`) e condizione `startDate <= requestedEndDate && endDate >= requestedStartDate`.
3. Inserimento atomico del documento `Booking` con il breakdown commissionale calcolato da `FeeCalculatorService` (`+10%` Creatore, `-5%` Proprietario).
