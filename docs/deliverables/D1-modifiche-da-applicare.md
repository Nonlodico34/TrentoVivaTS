# Piano dettagliato delle modifiche da applicare al D1 — TrentoViva

- **Documento target:** nuova baseline `D1-2026-V1.7` (oppure `V2.0` se si ricalca la numerazione dei deliverable approvati)
- **Baseline di confronto:** `D1-2026-V1.4_TrentoViva (1).docx` (unica versione strutturalmente completa di UC, US, AC, soglie RNF e `MOD-01`–`MOD-06`)
- **Stato:** Bozza operativa di revisione — **in attesa di decisioni di Product Owner e gate umano di approvazione**
- **Perimetro audit:** `backend/src`, route Express, servizi core, renderer PDF/HTML, modello notifiche, frontend Vue (residui terminologici/script), test (`backend/tests/`), `AGENTS.md`, `BUROCRACY.md`, `docs/requirements.md`, `docs/deliverables/D1-2026-V1.6_TrentoViva.md`, `docs/decisions/piano-sprint-epiche-commit.md`
- **Scopo:** elencare **tutte** le voci da **eliminare**, **modificare**, **aggiungere** e **decidere** prima di riscrivere il D1 e rigenerare `docs/requirements.md`, `AGENTS.md` e `oas3.yaml`.

> **Regola metodologica:** il D1 descrive *cosa* fa il sistema (attori, RF, RNF, UC, US, AC), non lo stack o i dettagli implementativi. Ogni scelta tecnica (`Mongoose Replica Set`, `2dsphere`, `express.raw`, layering Express) va tenuta in `docs/architecture.md`, non nei requisiti. Dopo l'approvazione della nuova baseline, ogni successiva modifica va registrata nel change log (`MOD-07+` / `CH-*`).

---

## 0. Riallineamento bloccante delle fonti documentali

Oggi nel progetto convivono fonti tra loro incoerenti:

| Documento | Stato rispetto al codebase e a V1.4 | Problema principale | Azione richiesta |
| :--- | :--- | :--- | :--- |
| `D1-2026-V1.4_TrentoViva (1).docx` | Baseline più completa (10 UC, 14 US, AC, formule `RF-12`, soglie `RNF-02/03/06`, `MOD-01`–`MOD-06`) | Superata dal codice su pagamenti Stripe, DAC7, verbale consegna, notifiche, double-blind, `RF-11` e include ancora `RF-07` | Usare come **base testuale** per produrre `V1.7`/`V2.0` |
| `docs/deliverables/D1-2026-V1.6_TrentoViva.md` | Paradossalmente **più indietro** di V1.4 nella matrice di tracciabilità | `RF-01`, `RF-02`, `RF-08`, `RF-11` risultano senza US/AC; mancano `US-08`–`US-14`; soglie badge/RNF *"da definire"*; mantiene ancora `RF-07` | **Rigenerare integralmente** dal nuovo D1 approvato |
| `docs/requirements.md` | Esclude `RF-07` | Toglie soglie misurabili ai RNF; introduce scelte architetturali (`routes -> controllers -> services -> repositories -> models`, `Mongoose Replica Set`, `2dsphere`); restringe `RF-06` al *"filtro data odierna"*; cita ancora *"Modello 730 / TARI-IMU"* su `RF-11` | **Rigenerare** come estratto fedele del nuovo D1 |
| `AGENTS.md` (L47–48) | Esclude correttamente Gamification (`RF-07`, `UC-06`, `US-04`, `AC-US06-02`) | **L48 contraddice il codice / `BUROCRACY.md`:** descrive ancora `RF-11` (`UC-08`) come *"ricevuta/resoconto annuale per commercialista (730 / TARI-IMU)"* | Aggiornare L48 dopo decisione su `RF-11` |
| `docs/decisions/piano-sprint-epiche-commit.md` | Perimetro attivo senza `RF-07` (L7), Sprint 0–8 riportati completati | **L14** e **Sprint 5** citano ancora *"Modello 730 / sgravi comunali TARI-IMU"*; refuso conteggio Sprint 6 (`12 (11/12)`) e riga Sprint 3 mancante nell'estratto panoramica | Allineare testi `RF-11` e verificare tabella Sprint |
| `BUROCRACY.md` | Allineato alla rimozione di 730/OTP e riservatezza fee | **TODO 13** indica ancora `26/26 suite, 109/109 test`, ma in `backend/tests/` esistono **31 file `.test.ts`** | Aggiornare conteggio suite/test dopo il prossimo `npm test` |
| `AGENTS_METHOD.md` (su disco) | Documentazione workflow agenti | Usa ancora `Start-Transcript` invece di `Tee-Object` | Allineare se ancora usato come guida |

---

## 1. Decisioni umane (Product Owner) da chiudere prima della riscrittura

Non risolvere silenziosamente questi bivi: spuntare la scelta voluta prima di generare la baseline finale.

| # | Tema / Requisito | Stato attuale nel codice | Opzione A | Opzione B | Scelta |
| :--- | :--- | :--- | :--- | :--- | :--- |
| D-1 | **`RF-11` (`UC-08`, `US-14`) — Reportistica fiscale** | Unica route reale per **singola prenotazione**: `GET /api/v1/bookings/:id/tax-receipt.pdf` (senza 730/TARI-IMU dopo commit `3ca4790`) | Riscrivere `RF-11`/`UC-08`/`US-14` come **Prospetto fiscale riepilogativo per singola prenotazione** (nessun lavoro backend) | Implementare anche il **resoconto annuale aggregato** per anno fiscale selezionato dal profilo Proprietario (nuovo endpoint + UI) | `[ ] A` / `[ ] B` |
| D-2 | **`RF-06` (`AC-US01-06`, `AC-US01-10`, `RNF-03`) — Eventi esterni simulati** | `Event.model.ts` lega ogni evento a `bookingId`, `spaceId`, `creatorId` (solo pop-up interni); `0` occorrenze di `externalEvent` / fonte esterna | **Eliminare** gli eventi esterni simulati da `RF-06`, perimetro prototipo e `RNF-03` | Mantenerli nel D1 come **gap aperto** e implementare adapter + seed eventi esterni | `[ ] A` / `[ ] B` |
| D-3 | **`RF-01` / `RF-12` / `GET /bookings/:id` — Accesso `ADMIN`** | `municipality.routes.ts` e il router aprono il cruscotto Comune anche ad `ADMIN`; `booking.service.ts` L588–592 consente ad `ADMIN` di leggere qualsiasi prenotazione; `payment.routes.ts` L51 consente ad `ADMIN` di leggere le transazioni | Confermare accesso `ADMIN` in `RF-01`, `RF-05`, `RF-09`, `RF-12` (motivo: supporto/moderazione) | Restringere il cruscotto `RF-12` al solo `PUBLIC_ENTITY` e rivalutare lettura prenotazioni `ADMIN` | `[ ] A` / `[ ] B` |
| D-4 | **`RF-04` (`AC-US07-06`) — Visibilità `GET /api/v1/spaces/:id/reviews`** | `space.routes.ts` L187 **non** applica né `authenticateJwt` né `requireCreatorCatalogAccess`: endpoint pubblico | Proteggere la route con `optionalJwt` + `requireCreatorCatalogAccess` (coerente con catalogo locali) | Aggiornare `RF-04` / `AC-US07-06` rendendo pubbliche le recensioni dei locali | `[ ] A` / `[ ] B` |
| D-5 | **`RF-05` (`AC-US03-11`) — Annullamento da parte del Proprietario** | `booking.service.ts` L608–634 consente **anche al Proprietario** di annullare prenotazioni `CONFIRMED` purché `todayUtc < booking.startDate` | **Fix codice:** vietare al Proprietario l'annullamento unilaterale di `CONFIRMED` (come in D1-V1.4) | **Update D1:** consentire al Proprietario l'annullamento prima di `startDate` (specificando rimborso/penali) | `[ ] A` / `[ ] B` |
| D-6 | **`RF-03` (`AC-US10-06/07`) — Eliminazione locale con prenotazioni confermate** | `space.service.ts` L666–676 **blocca** l'eliminazione con HTTP `409 Conflict` se esistono prenotazioni confermate attive/future | **Update D1 (consigliato):** documentare il blocco `409` come tutela del Creatore | **Fix codice:** permettere il soft-delete nascondendo solo il locale da nuove prenotazioni | `[ ] A` / `[ ] B` |
| D-7 | **`RF-03` (`AC-US10-03`) — Rivalidazione locale modificato** | `space.service.ts` L594–608 rimette in `PENDING_VALIDATION` **solo** se `status === REJECTED` (non da `FREE`/`SUSPENDED`) | **Fix codice:** attivare rivalidazione anche su modifica campi sensibili (`address`, `category`, `areaSqm`, `contractDetails`) di locali `FREE`/`SUSPENDED` | **Update D1:** limitare la rivalidazione automatica ai locali `REJECTED` modificati | `[ ] A` / `[ ] B` |
| D-8 | **`RF-02` / `RF-13` — Campi fiscali `vatOrTaxCode` vs `vatNumber` e ritenzione GDPR** | `user.service.ts` L144–150 espone entrambi i campi; `deleteMyAccountGdpr` L245–280 blocca solo `CONFIRMED` (dimentica `ACTIVE`) ed esegue `$unset` immediato dei dati fiscali/IBAN | Chiarire semantica dei due campi (`CF / P.IVA` vs `P.IVA dedicata`), bloccare `ACTIVE` in `deleteMe`, documentare conservazione fiscale vs anonimizzazione GDPR (art. 17(3)(b)) | Razionalizzare i campi nel modello dati prima del freeze D1 | `[ ] A` / `[ ] B` |
| D-9 | **`RF-02` (`AC-US08-06`) — Recupero password senza SMTP** | `auth.service.ts` L242–254 restituisce `resetTokenPreview` in non-prod e **scarta il token silenziosamente in produzione** | **Fix codice:** integrare invio e-mail reale (SMTP/provider) | **Update D1:** dichiarare esplicitamente il flusso come simulato in ambiente dev/test | `[ ] A` / `[ ] B` |
| D-10 | **`RF-08` (`AC-US13-07`) — Media recensioni sul profilo utente** | `review.service.ts` L81–99 ricalcola solo `Space.averageRating` / `Space.reviewsCount` (solo `CREATOR_TO_SPACE`) | **Update D1:** limitare il calcolo media al locale (`Space`) | **Fix codice:** calcolare/esporre la media anche sul profilo di Creatore e Proprietario | `[ ] A` / `[ ] B` |
| D-11 | **`RF-12` (`AC-US06-06/11`, `AC-US06-04`) — Formula occupazione & CSV** | `occupancyRatePercent` = `min(100, bookedDays / (approvedSpaces * periodDays) * 100)`, ritorna `0` se `approvedSpaces === 0`; CSV (`;`, CRLF) esporta solo `byDistrict` | **Update D1:** recepire formula reale e formato CSV essenziale (con fix escaping formula-injection) | **Fix codice:** adeguare a giorni offerti storici, `null`/`"non disponibile"` e CSV completo di KPI/timeline/periodo | `[ ] A` / `[ ] B` |
| D-12 | **`RF-05` (`AC-US03-10`) — Notifica cancellazione prenotazione** | `Notification.model.ts` supporta solo `SPACE_SUBMITTED`, `SPACE_APPROVED`, `SPACE_REJECTED`, `SYSTEM` | **Fix codice:** aggiungere tipo/metodo di notifica cancellazione prenotazione (`BOOKING_CANCELLED`) | Ridimensionare `AC-US03-10` in MVP fino a estensione del centro notifiche | `[ ] A` / `[ ] B` |

---

## 2. Elementi da ELIMINARE (o spostare in "Fuori perimetro MVP / Backlog futuro")

### 2.1 Esclusioni confermate

1. **`RF-07` — Gamification urbana (check-in QR, punti, badge):** assente nel codebase (`0` occorrenze di `qrcode`, `qr_`, `qr-`, `qrToken`) ed esclusa da `AGENTS.md` L47, `docs/requirements.md` e `piano-sprint-epiche-commit.md` L7/L14.
2. **`UC-06` — Check-in QR e gamification:** eliminare integralmente il caso d'uso e il diagramma/riferimento correlato.
3. **`US-04` e `US-12` — Storie utente gamification:** eliminare (non riciclare gli ID: marcare come *"Rimossa / Fuori perimetro MVP"* per preservare la tracciabilità storica).
4. **User Flow 7.2 (check-in QR, punti, badge):** rimuovere dalla sezione flussi utente.
5. **Clausole check-in dentro `RF-12` / `UC-09` / `US-06`:**
   - Eliminare **`AC-US06-02`** (heatmap check-in).
   - Eliminare **`AC-US06-08`** (metrica `Check-in totali`).
6. **Check-in nei suggerimenti personalizzati (`RF-06` / `AC-US01-08`):** rimuovere il riferimento ai check-in (il motore usa solo `preferredCategories` e `favoriteEventIds`).
7. **Riferimenti incrociati a `RF-07`:** rimuovere da `UC-10`, `MU-Fig.5`, `RNF-03`, `RNF-04` (idempotenza check-in), `RNF-06` (soglia latenza check-in).
8. **`RNF-01`:** già rimosso con `MOD-05` in D1-V1.4 — confermare la rimozione senza riusare l'ID.
9. **Verifica OTP per clausole vessatorie:** non includere nei requisiti MVP (rimossa intenzionalmente dal commit `c3a4149`, vedi `BUROCRACY.md` TODO 1); citare eventualmente solo come evoluzione post-MVP.
10. **Diciture normative errate su `RF-11`:** eliminare *"Modello 730"*, *"locazione breve"*, *"Quadro B-RL"* e *"sgravi automatici TARI/IMU"* da **tutti** i documenti (D1, `docs/requirements.md`, `AGENTS.md`, `piano-sprint-epiche-commit.md`), perché giuridicamente errate per locali commerciali categoria `C/1` (commit `3ca4790`, `BUROCRACY.md` TODO 5).

### 2.2 Esclusione condizionale (dipende da D-2)

- **Eventi esterni simulati (`RF-06`, `AC-US01-06`, `AC-US01-10`, nota "Perimetro del prototipo", clausola adapter in `RNF-03`):** eliminare se si sceglie Opzione A su D-2; tenere come gap aperto di implementazione se si sceglie Opzione B.

### 2.3 Nota di disambiguazione terminologica (da inserire nel Glossario del D1)

Per evitare falsi positivi negli audit e confusione tra team:
- Le **55 occorrenze** di `check-in` nel codice riguardano esclusivamente il **verbale di consegna/riconsegna immobile** (`handover-report.pdf`). Nel D1 usare sempre *"verbale di consegna e riconsegna"*.
- Le **5 occorrenze** di `checkin` sono la stringa di stato API `"checking"` in `system.store.ts` e `HomeView.vue`.
- Le **104 occorrenze** di `badge` sono componenti grafici UI (es. `StatusBadge.vue`), non gamification.

---

## 3. Bug e scostamenti reali del codice emersi dall'audit

### 3.1 Scostamenti prioritari (impatto su requisiti / correttezza / conformità)

| ID | File e righe esatte | Comportamento attuale nel codice | Scostamento rispetto a D1-V1.4 / Normativa | Decisione collegata |
| :--- | :--- | :--- | :--- | :--- |
| **GAP-01** | `backend/src/services/booking.service.ts` L608–634 | `cancelBookingForUser` autorizza sia `isCreatorOwner` sia `isLandlordOwner`; blocca `CANCELLED`, `COMPLETED`, `EXPIRED`, `ACTIVE` e `CONFIRMED` solo se `todayUtc >= booking.startDate` | In D1-V1.4 il Proprietario **non può annullare unilateralmente** una prenotazione confermata | **D-5** |
| **GAP-02** | `backend/src/services/space.service.ts` L666–676 | `deleteLandlordSpace` lancia `409 Conflict` se `hasActiveOrFutureConfirmedBookings(spaceId)` è vero; altrimenti soft-delete (`isDeleted = true`, `deletedAt`, `status = SpaceStatus.SUSPENDED`) | In D1-V1.4 (`AC-US10-06/07`) l'eliminazione è ammessa senza impattare le prenotazioni confermate; inoltre non esiste uno stato `DELETED` | **D-6** |
| **GAP-03** | `backend/src/services/space.service.ts` L594–608 | `updateLandlordSpace` rimette il locale in `PENDING_VALIDATION` (azzerando `rejectionReason` e notificando gli Admin) **solo** se `wasRejected` (`space.status === SpaceStatus.REJECTED`) | `AC-US10-03` richiede rivalidazione anche su modifica di locali già pubblicati (`FREE`/`SUSPENDED`) | **D-7** |
| **GAP-04** | `backend/src/services/user.service.ts` L245–280 | `deleteMyAccountGdpr` conta `activeCommitments` filtrando **solo `status: BookingStatus.CONFIRMED`** e `endDate >= now` (**manca `BookingStatus.ACTIVE`**); inoltre fa `$unset` immediato di `vatOrTaxCode`, `vatNumber`, `fiscalAddress`, `fiscalCountry`, `iban` | Possibile anonimizzazione durante un affitto `ACTIVE`; cancellazione immediata dei dati fiscali/DAC7 potenzialmente in conflitto con obblighi di conservazione fiscale (es. art. 17(3)(b) GDPR) | **D-8** |
| **GAP-05** | `backend/src/services/auth.service.ts` L242–254 | `forgotPassword` genera un token one-time (scadenza 30 min, hashato), non invia e-mail: in non-prod espone `resetTokenPreview`, **in produzione scarta il token silenziosamente** | `AC-US08-06` non è effettivamente funzionante in produzione | **D-9** |
| **GAP-06** | `backend/src/models/Notification.model.ts` + `notification.service.ts` | Enum `NotificationType` contiene solo `SPACE_SUBMITTED`, `SPACE_APPROVED`, `SPACE_REJECTED`, `SYSTEM`; nessun metodo dedicato a cancellazione prenotazione | `AC-US03-10` (notifica al Proprietario su annullamento) privo di evento/notifica dedicata | **D-12** |

### 3.2 Rifiniture tecniche e di sicurezza minori rilevate (da tracciare nel backlog tecnico / D2)

- **`booking.service.ts` L380–384:** alla creazione della prenotazione imposta di default `payment.provider = "SIMULATED_PCI_GATEWAY"` anche quando il pagamento viene successivamente eseguito con Stripe.
- **`payment.service.ts` L258–262:** `createStripeCheckoutSession` ricalcola le fee approssimando `baseRentEur / durationDays` anziché usare direttamente i valori già persistiti in `booking.fees` (rischio di micro-arrotondamenti).
- **`payment.service.ts` L325–343:** in `confirmStripeSession`, il ramo idempotente verifica `booking.status === CONFIRMED && booking.payment.status === PAID` e restituisce l'ultima transazione `PAID`, senza confrontare che appartenga a `input.sessionId`.
- **`analytics.service.ts` L288–294:** `buildCsvExport` concatena direttamente `${d.district}` senza quoting né sanitizzazione contro **CSV formula injection** (`=`, `+`, `-`, `@`).
- **`booking.service.ts` L625–634:** il confronto di blocco cancellazione usa **`todayUtc >= booking.startDate`** (UTC, non `Europe/Rome`): da esplicitare nel requisito o convertire al fuso italiano.
- **Route duplicate segnalate:** coesistono due alias paralleli per le prenotazioni del Proprietario (`GET /api/v1/bookings/landlord` e `GET /api/v1/landlord/bookings`) — documentare quale è canonico in `oas3.yaml`.
- **Naming legacy interno:** il tipo `TaxReceipt730TemplateData` in `documentRenderer.ts` L96 conserva `"730"` nel nome pur generando un prospetto senza riferimenti al Modello 730.

---

## 4. Modifiche dettagliate ai Requisiti Funzionali (`RF-01` – `RF-12`) e Use Case (`UC-01` – `UC-10`)

### `RF-01` — Gestione utenti, ruoli e controllo accessi (`UC-01`)
- **Tipo intervento:** Modifica lieve + decisione **D-3**.
- **Evidenze codice:** `roles.ts`, `auth.service.ts` L69–158, `user.service.ts` L173–181, `requireCreatorCatalogAccess`.
- **Modifiche da applicare al testo del D1:**
  - Confermare i 5 ruoli (`CITIZEN`, `CREATOR`, `LANDLORD`, `ADMIN`, `PUBLIC_ENTITY`) e il principio che **i ruoli riservati (`ADMIN`, `PUBLIC_ENTITY`) non sono auto-assegnabili** in registrazione o modifica profilo.
  - Specificare il modello a **ruoli cumulabili**: ogni utente mantiene `CITIZEN` in `roles[]`; quando un `CITIZEN` attiva `CREATOR` o `LANDLORD`, il ruolo primario `user.role` viene promosso al primo ruolo operativo.
  - Specificare il comportamento di `requireCreatorCatalogAccess` (consente accesso anche a utenti con ruoli cumulabili, es. `CREATOR` + `LANDLORD`).
  - Integrare l'esito di **D-3** sull'accesso `ADMIN` a `/municipality/*`, `GET /api/v1/bookings/:id` e `GET /api/v1/payments/bookings/:bookingId/transactions`.

### `RF-02` — Autenticazione, profilo utente e conformità GDPR (`UC-01`)
- **Tipo intervento:** Modifica alta + decisioni **D-8**, **D-9**.
- **Evidenze codice:** `auth.routes.ts`, `auth.service.ts` L242–267, `user.service.ts` L56–284.
- **Modifiche da applicare al testo del D1:**
  - Includere esplicitamente **refresh della sessione** e **autenticazione federata Google OAuth2**.
  - Aggiungere **profilo pubblico** (`/users/:id/public`, anonimizzato come `"Utente Anonimizzato"` se l'account è cancellato).
  - Aggiungere gestione delle **categorie preferite (`preferredCategories`)** sul profilo (usate dai suggerimenti di `RF-06`).
  - Collegare la raccolta dei **dati fiscali DAC7** (in estensione a `RF-02` oppure nel nuovo `RF-13` — vedi Sezione 7).
  - Collegare l'accesso alle informative legali pubbliche **Termini di Servizio e Privacy/DAC7** (`/termini`, `/privacy` — vedi `US-18`).
  - Chiarire il **recupero password** (`forgotPassword` token hashato con scadenza 30 minuti; **D-9** per invio e-mail reale vs `resetTokenPreview` in non-prod).
  - Aggiornare la **cancellazione GDPR (`DELETE /me`)**: elencare gli impegni bloccanti includendo **`ACTIVE`** oltre a `CONFIRMED` (**GAP-04**), il set di campi azzerati/anonimizzati (`deleted_<id>@anonymized.trentoviva.local`, `"Utente Anonimizzato"`, `$unset` di credenziali e contatti) e la regola di conservazione fiscale (**D-8**).

### `RF-03` — Gestione e validazione dei locali sfitti (`UC-03`, `UC-04`)
- **Tipo intervento:** Modifica alta + decisioni **D-6**, **D-7**.
- **Evidenze codice:** `landlordSpace.routes.ts` L22–76, `space.routes.ts` L163–165, `space.service.ts` L439–679.
- **Modifiche da applicare al testo del D1:**
  - Aggiungere **geocodifica automatica da indirizzo** (`POST /geocode`, commit `17ee3b0`) e ricalcolo automatico delle coordinate su cambio indirizzo in modifica (`updateLandlordSpace` L565–576; notare che l'API accetta ancora `input.location` opzionale).
  - Aggiungere i **dettagli contrattuali e catastali (`Space.contractDetails`, commit `aa46970`)**: estremi catastali, destinazione d'uso, orari di consegna/riconsegna (`handoverHours`), deposito cauzionale, polizza RC, gestione utenze e penali.
  - Aggiungere la gestione dei **periodi di indisponibilità** (`PUT /:id/unavailable-periods`) e la rimozione di singoli media (`DELETE /:id/media/:mediaId`).
  - Aggiungere il **download autenticato di media/documenti tecnici** (`GET /spaces/:id/media/:mediaId/download`).
  - Allineare il **ciclo stati reale del locale**: `PENDING_VALIDATION`, `FREE`, `OCCUPIED`, `SUSPENDED`, `REJECTED` (**nessuno stato `DELETED`**: la cancellazione è soft-delete con `isDeleted = true`, `deletedAt`, `status = SUSPENDED`).
  - Esplicitare le transizioni consentite: approvazione/rifiuto solo da `PENDING_VALIDATION`; **sospensione solo da `FREE`** (`L624`); **riattivazione solo da `SUSPENDED`** (`L646`); rivalidazione automatica (**D-7** / **GAP-03**); eliminazione con prenotazioni confermate (**D-6** / **GAP-02**).

### `RF-04` — Consultazione catalogo locali sfitti riservato ai Creatori (`UC-02`)
- **Tipo intervento:** Modifica lieve + decisione **D-4**.
- **Evidenze codice:** `space.routes.ts` L170–187, `requireCreatorCatalogAccess`, `ExploreListPage.vue`, `ExploreMapPage.vue`.
- **Modifiche da applicare al testo del D1:**
  - Aggiungere esplicitamente la **vista elenco** (`/explore`, `ExploreListPage.vue`) oltre alla mappa interattiva (`ExploreMapPage.vue`), utile anche come alternativa accessibile per `RNF-02`.
  - Documentare il supporto ai ruoli cumulabili (`CREATOR` + `LANDLORD`).
  - Chiudere **D-4** su `GET /api/v1/spaces/:id/reviews` (oggi esposto pubblicamente senza `requireCreatorCatalogAccess`).

### `RF-05` — Prenotazione flash, contratto temporaneo simulato e gestione pop-up (`UC-05`, `UC-10`)
- **Tipo intervento:** Modifica **sostanziale** + decisioni **D-5**, **D-12**.
- **Evidenze codice:** `booking.routes.ts` L30–125, `booking.service.ts` L266–634, `contract.service.ts`, `documentRenderer.ts`, `popup.service.ts` L14–87.
- **Modifiche da applicare al testo del D1:**
  - **Ciclo stati completo della prenotazione:** `PENDING_SIGNATURE` (stato iniziale alla creazione, L384) → `PENDING_PAYMENT` (dopo accettazione telematica del contratto) → `CONFIRMED` (dopo pagamento valido) → `ACTIVE` → `COMPLETED`, oltre a `CANCELLED` ed `EXPIRED`.
  - **Controlli di disponibilità atomici:** verifica sovrapposizione sia su `unavailable-periods` sia su prenotazioni già esistenti, locking ottimistico via `__v` e retry su conflitti di scrittura concorrenti (`409 DOUBLE_BOOKING`).
  - **Motivo specifico di transitorietà (`Booking.transienceReason`, commit `aa46970`):** campo opzionale ripreso nel testo contrattuale.
  - **Numerazione e quadro giuridico aggiornato del contratto simulato:** formato `TV-CTR-<ANNO>-<ULTIMI_6_CARATTERI_ID>`, dicitura esplicita `"CONTRATTO DI AFFITTO TEMPORANEO SIMULATO"` e `"Stato Firma Simulata"`, richiami normativi vigenti (L. 392/1978 artt. 27, 28, 35, 41; DPR 131/1986; SCIA SUAP Comune di Trento / APSS; esclusione APE per locazioni ≤ 30 gg; D.Lgs. 70/2003; art. 1350 n. 8 c.c.).
  - **Audit trail immutabile della firma:** registrazione di `signedByUserId`, `signerIp`, `signedAt`, `renderedHtml` e hash **`SHA-256`** (`computeContractIntegrityHash` / `integrityHash`).
  - **Avviso non bloccante soglia 30 giorni cumulativi annui:** calcolo per coppia `(creatorId, landlordId)` e anno solare UTC sulle prenotazioni in `COUNTABLE_STATUS_SET` (escludendo `CANCELLED`/`EXPIRED`); restituisce `annualThresholdWarning` con `exceededYears: [{ year, cumulativeDays }]` senza bloccare la prenotazione (commit `9765f60`).
  - **Cancellazione prenotazione:** documentare stati non cancellabili (`CANCELLED`, `COMPLETED`, `EXPIRED`, `ACTIVE`), cutoff temporale (`todayUtc >= startDate`, valutare esplicitazione `Europe/Rome`), esito di **D-5** sui diritti del Proprietario e **D-12** sulle notifiche di annullamento.
  - **Verbale di consegna e riconsegna PDF:** aggiungere riferimento a `GET /api/v1/bookings/:id/handover-report.pdf` (e relativa nuova **`US-16`**).
  - **Pubblicazione e modifica Pop-Up Store (`UC-10`):** consentite per prenotazioni `CONFIRMED` o `ACTIVE` con `payment.status === PAID` (`popup.service.ts` L37–39); nella modifica (`PATCH /:id/popup`) includere esplicitamente anche la **categoria** (`popup.service.ts` L86) oltre a descrizione e orari.
  - Rimuovere da `UC-10` ogni riferimento residuo a `RF-07`.

### `RF-06` — Esplorazione pubblica eventi, preferiti e raccomandazioni (`UC-02`)
- **Tipo intervento:** Modifica media + decisione **D-2**.
- **Evidenze codice:** `event.service.ts` L117–204, `user.service.ts` L187–236.
- **Modifiche da applicare al testo del D1:**
  - Sostituire i riferimenti ai check-in con la **logica reale del motore di suggerimenti** (`getRecommendedEvents`):
    - Pool di massimo `100` eventi pubblici (`limit: 100`), restituzione default `12`.
    - Pesi: **`+10`** per categorie in `preferredCategories`, **`+6`** per categorie degli eventi in `favoriteEventIds`, **`+3`** se `isActiveToday`, **`-1`** se già salvato tra i preferiti.
    - Ordinamento: `score DESC`, poi `startDate ASC`, poi `title ASC`.
    - Flag `meta.personalized = true` quando almeno una categoria pesa (`preferredCategories` o preferiti).
  - Riallineare i filtri temporali tra `D1-V1.4` (filtro per categoria e periodo) e `docs/requirements.md` (*"filtro data odierna"*), verificando i parametri query effettivamente esposti.
  - Chiudere **D-2** sulla fonte esterna simulata.

### `RF-08` — Recensioni bilaterali e valutazioni (`UC-07`)
- **Tipo intervento:** Modifica **alta** + decisione **D-10**.
- **Evidenze codice:** `booking.routes.ts` L109–118, L127–135; `review.service.ts` L15–263.
- **Modifiche da applicare al testo del D1:**
  - Documentare le due direzioni distinte: **`CREATOR_TO_SPACE`** e **`LANDLORD_TO_CREATOR`**.
  - Documentare la **pubblicazione reciproca simultanea (*double-blind*)**: la recensione resta non pubblicata finché anche la controparte non pubblica la propria oppure fino alla scadenza del periodo di riservatezza (`isDoubleBlindExpired(createdAt)`).
  - Aggiungere il supporto a **tag descrittivi (`tags[]`)** deduplicati e commento testuale obbligatorio (`comment.trim()`).
  - Aggiungere la **modifica della propria recensione** (`PATCH /:id/reviews/:reviewId`), consentita **solo prima** della pubblicazione o della scadenza double-blind.
  - Aggiungere la **risposta del Proprietario** (`POST /:id/reviews/:reviewId/reply`), ammessa solo su recensioni `CREATOR_TO_SPACE` già pubblicate/scadute, da parte di `targetUserId` (nota: il codice attuale consente anche l'aggiornamento/sovrascrittura della risposta).
  - Specificare il nome autore mostrato (`"Utente Anonimizzato"` se account anonimizzato, altrimenti `organizationName || fullName`).
  - Chiudere **D-10** sul calcolo media (`Space.averageRating` / `Space.reviewsCount` vs profilo utente).

### `RF-09` — Pagamenti e storico transazioni (`UC-05`)
- **Tipo intervento:** Modifica **alta**.
- **Evidenze codice:** `payment.routes.ts` L19–51, `payment.service.ts` L61–374.
- **Modifiche da applicare al testo del D1:**
  - Aggiornare sia `RF-09` sia la sezione *"Perimetro del prototipo"*: il sistema **non è più solo simulato**, ma supporta **doppia modalità**:
    1. **Simulatore interno** (`PaymentGatewaySimulator`, `POST /checkout`),
    2. **Stripe Checkout in modalità Test / Sandbox** (`GET /config`, `POST /stripe/session`, `POST /stripe/confirm-session`, `POST /webhook` firmato HMAC).
  - Aggiungere il prerequisito di **firma contratto completata** prima del pagamento (errore conflitto se `status === PENDING_SIGNATURE`) e la **verifica preliminare di disponibilità** prima del redirect su Stripe.
  - Aggiungere lo stato transazione **`TIMEOUT`** e lo **storico transazioni per prenotazione** (`GET /bookings/:bookingId/transactions`, accessibile a `CREATOR`, `LANDLORD`, `ADMIN`).
  - Documentare il comportamento difensivo sul webhook (`503` se `STRIPE_WEBHOOK_SECRET` non configurato, `400` se `Stripe-Signature` mancante o non valida).
  - Ribadire: **nessun addebito reale** e **nessun dato completo di carta gestito sul server TrentoViva**.

### `RF-10` — Modello commissioni split-fee (`UC-05`)
- **Tipo intervento:** Conferma + precisazione minore.
- **Evidenze codice:** `fees.ts`, `booking.service.ts` L102–105, `BUROCRACY.md` TODO 4.
- **Modifiche da applicare al testo del D1:**
  - Confermare range durata **`1–30` giorni** e split-fee **`+10%` lato Creatore / `-5%` lato Proprietario**.
  - Aggiungere esplicitamente la regola di **riservatezza della trattenuta Proprietario**: la ricevuta destinata al Creatore (`GET /api/v1/bookings/:id/receipt/download`) **omette intenzionalmente** `landlordFeeEur` e `netPayoutToLandlordEur`.

### `RF-11` — Prospetto fiscale riepilogativo (`UC-08`)
- **Tipo intervento:** Modifica **critica** + decisione **D-1**.
- **Evidenze codice:** `booking.routes.ts` L95–97, `documentRenderer.ts` L96–121, `BUROCRACY.md` TODO 5 (commit `3ca4790`).
- **Modifiche da applicare al testo del D1:**
  - **Sostituire integralmente** ogni riferimento a *"Modello 730"*, *"locazione breve"* e *"sgravi automatici TARI/IMU"* con **Prospetto fiscale riepilogativo** conforme al perimetro commerciale `C/1`: note su IRPEF ordinaria per privati, fatturazione elettronica SdI per P.IVA, imposta di bollo **`€ 2,00` oltre `€ 77,47`** (`BOLLO_THRESHOLD_EUR = 77.47`), note informative **DAC7** e disclaimer che non sostituisce documento fiscale ufficiale né consulenza del commercialista.
  - Allineare **granularità** (`singola prenotazione` vs `annuale aggregato`) in base alla decisione **D-1**.

### `RF-12` — Cruscotto analitico per il Comune (`UC-09`)
- **Tipo intervento:** Modifica **alta** + decisioni **D-3**, **D-11**.
- **Evidenze codice:** `analytics.service.ts` L66–295, `municipality.routes.ts`.
- **Modifiche da applicare al testo del D1:**
  - Rimuovere heatmap check-in (`AC-US06-02`) e check-in totali (`AC-US06-08`).
  - Documentare gli **indicatori reali**: `totalApprovedSpaces`, `reactivatedSpacesCount`, `occupancyRatePercent`, `activeOrScheduledPopupsCount`, `totalBookedDays` e **nuovo KPI `averageBookingDurationDays`** (durata media in giorni, 1 decimale).
  - Documentare il periodo di default (**ultimi 90 giorni fino ai prossimi 30 giorni**).
  - Cambiare l'aggregazione territoriale da *"per via"* a **per quartiere (`byDistrict`)** (fallback `"Centro Storico"` se vuoto; ordinamento: `bookedDays DESC`, `popupsCount DESC`, `approvedSpaces DESC`, `district ASC`).
  - Documentare la **timeline mensile `YYYY-MM`** ancorata a `startDate` (non ripartita pro-quota tra mesi) e i **`popupDensityPoints`** (`{ lat, lng, district, category, title }`).
  - Chiarire la **formula del tasso di occupazione** e il comportamento a denominatore zero (`0` vs `"non disponibile"`, vedi **D-11**).
  - Chiarire l'**esportazione CSV** (`;`, `\r\n`, campi `Quartiere;Locali_Approvati;Locali_Riattivati;PopUp_Attivi;Giorni_Occupati`, solo aggregazione `byDistrict`, vedi **D-11**).
  - Aggiornare gli attori autorizzati in base a **D-3**.

---

## 5. Modifiche dettagliate alle User Story esistenti (`US-01` – `US-14`)

| ID | Stato | Modifiche precise da applicare a testo e AC |
| :--- | :--- | :--- |
| **`US-01`** | Modifica | Rimuovere i check-in da `AC-US01-08`; riscrivere `AC-US01-08`/`09` sul reale algoritmo di scoring (`+10` `preferredCategories`, `+6` preferiti, `+3` attivo oggi, `-1` già salvato, tie-break `startDate ASC` → `title ASC`, pool max `100`, default `12`); riallineare filtri temporali; chiudere **D-2** su `AC-US01-06`/`10`. |
| **`US-02`** | Modifica | Aggiungere geocodifica automatica da indirizzo (`POST /geocode`, ricalcolo su cambio indirizzo) e compilazione `contractDetails` (catasto, destinazione d'uso, `handoverHours`, deposito, RC, utenze, penali). |
| **`US-03`** | Modifica sostanziale | Aggiungere AC per: `transienceReason`, sequenza `PENDING_SIGNATURE → PENDING_PAYMENT → CONFIRMED`, clausole normative aggiornate, audit trail `SHA-256` (`signerIp`, `signedAt`, `integrityHash`), avviso non bloccante soglia **30 giorni cumulativi/anno**, Stripe Test Mode + stato `TIMEOUT` + verifica disponibilità pre-redirect, riservatezza fee Proprietario su ricevuta Creatore; allineare `AC-US03-10` (**D-12**) e `AC-US03-11` (**D-5**). |
| **`US-04`** | **ELIMINATA** | Rimuovere (gamification / QR / punti / badge). Non riutilizzare l'ID. |
| **`US-05`** | Modifica lieve | Aggiungere AC sulla consultazione/download autenticato della documentazione e media tecnici allegati (`GET /spaces/:id/media/:mediaId/download`). |
| **`US-06`** | Modifica alta | Eliminare `AC-US06-02` e `AC-US06-08`; aggiornare KPI (`averageBookingDurationDays`, `totalApprovedSpaces`, `totalBookedDays`), `byDistrict`, timeline `YYYY-MM`, `popupDensityPoints`, CSV (`AC-US06-04`), formula occupazione e caso `totalApprovedSpaces === 0` (**D-11**), accesso `ADMIN` (**D-3**). |
| **`US-07`** | Modifica lieve | Aggiungere vista elenco (`/explore`) oltre alla mappa; allineare visibilità di `/spaces/:id/reviews` (**D-4**). |
| **`US-08`** | Modifica media | Aggiungere Google OAuth2 e refresh token; chiarire `AC-US08-06` (token 30 min, invio reale vs `resetTokenPreview` in non-prod — **D-9**). |
| **`US-09`** | Modifica media | Aggiungere profilo pubblico (`/users/:id/public`), `preferredCategories`, link a Termini/Privacy, gestione ruoli cumulabili (`CITIZEN` → `CREATOR`/`LANDLORD` con promozione ruolo primario); aggiornare `AC-US09-07` su stato `ACTIVE` e ritenzione fiscale (**D-8**). |
| **`US-10`** | Modifica alta | Aggiungere `unavailable-periods`, modifica `contractDetails`, eliminazione singoli media, transizioni `suspend` (solo da `FREE`) / `reactivate` (solo da `SUSPENDED`); allineare `AC-US10-03` (**D-7**) e `AC-US10-06/07` (**D-6**, assenza stato `DELETED`). |
| **`US-11`** | Modifica lieve | Esplicitare prerequisito `CONFIRMED` o `ACTIVE` + `PAID` e aggiungere modifica della **categoria** in `AC-US11-05` oltre a descrizione e orari. |
| **`US-12`** | **ELIMINATA** | Rimuovere (gamification / punti / badge). Non riutilizzare l'ID. |
| **`US-13`** | Modifica alta | Aggiungere **double-blind** (pubblicazione simultanea o a scadenza), direzioni `CREATOR_TO_SPACE` / `LANDLORD_TO_CREATOR`, `tags[]`, modifica pre-pubblicazione (`PATCH`), risposta del Proprietario su `CREATOR_TO_SPACE` post-pubblicazione (`reply`), etichetta `"Utente Anonimizzato"`; chiarire calcolo media su profilo utente (**D-10**). |
| **`US-14`** | Modifica critica | Rimuovere ogni riferimento a Modello 730 / locazione breve / TARI-IMU automatica; riscrivere come **Prospetto fiscale riepilogativo** (`€ 2,00` bollo > `€ 77,47`, note DAC7/IRPEF/SdI); allineare singola prenotazione vs aggregato annuale (**D-1**). |

---

## 6. Modifiche dettagliate ai Requisiti Non Funzionali (`RNF-01` – `RNF-07`)

> Mantenere le **soglie misurabili di D1-V1.4** (non indebolirle come in `docs/requirements.md`). Spostare i dettagli di stack/DB (`routes -> controllers -> services...`, `Mongoose Replica Set`, `2dsphere`, `express.raw`) in `docs/architecture.md`.

| ID | Mantenere da V1.4 | Rimuovere | Aggiungere | Gap di verifica / note |
| :--- | :--- | :--- | :--- | :--- |
| **`RNF-01`** | — | Confermare eliminazione (`MOD-05`) | — | Non riutilizzare l'ID |
| **`RNF-02`** *(Usabilità e accessibilità)* | Responsive `360 px` / `1280 px`, mappa raggiungibile in 1 interazione, test con 4/5 utenti, navigazione tastiera, alternativa testuale (`ExploreListPage.vue`), indicatori non basati sul solo colore | — | Coerenza linguistica italiana (`statusLabels`) e feedback uniforme agli utenti (toast/messaggi errore) | **Gap:** `frontend/package.json` non ha script test né suite automatica E2E/a11y (es. Playwright/Vitest/axe) |
| **`RNF-03`** *(Manutenibilità)* | Modularità e separazione responsabilità | Riferimenti a punti/badge gamification; adapter eventi esterni se D-2 = A | Centralizzazione soglie normative (`ANNUAL_CUMULATIVE_DAYS_THRESHOLD`, `CONTRACT_REGISTRATION_MIN_TAX_EUR`, `BOLLO_THRESHOLD_EUR`, `fees.ts`), astrazione provider pagamenti (simulatore vs gateway) e servizio geocodifica | Rimuovere elenco layer Express da `docs/requirements.md` |
| **`RNF-04`** *(Affidabilità e integrità)* | Consistenza transazionale, prevenzione double-booking | Idempotenza check-in gamification | Idempotenza conferme/webhook di pagamento; immutabilità post-firma e verifica integrità **`SHA-256`**; retry su write conflict concorrenti; validazione algoritmica fiscale (CF, P.IVA IT/UE, ISO-2, IBAN MOD 97-10); integrità/escaping export CSV | Rimuovere *"Mongoose Replica Set"* da `docs/requirements.md` |
| **`RNF-05`** *(Sicurezza e privacy)* | Autenticazione, RBAC, GDPR, separazione dati pubblici/privati | — | Segretezza di **IBAN e dati DAC7** (invisibili su contratti condivisi, profili pubblici, cruscotto Comune); accesso autenticato ai media tecnici; sanitizzazione HTML/PDF (`escapeHtml`); verifica crittografica notifiche asincrone di pagamento; raccordo conservazione fiscale vs GDPR art. 17(3)(b); revisione accessi `ADMIN` (**D-3**) | Controllare assenza CSV formula injection in `analytics.service.ts` L288–294 |
| **`RNF-06`** *(Efficienza)* | Soglie latenza core da V1.4 | Soglia sui check-in gamification | Valutare soglia dedicata per generazione PDF; escludere esplicitamente dal perimetro interno i tempi di **Stripe Test Mode** e **geocodifica esterna** | Rimuovere `2dsphere` da `docs/requirements.md`; **gap:** nessun test di carico (es. 20 utenti simultanei) in `backend/tests/` |
| **`RNF-07`** *(Sicurezza pagamenti)* | Nessun addebito reale nel prototipo | Formulazione *"solo transazioni simulate"* | Estendere a *"simulatore interno e gateway esterno in modalità Test/Sandbox"*; nessun dato completo di carta raccolto o salvato dal backend (checkout ospitato dal provider); verifica obbligatoria della firma `Stripe-Signature` (`503` senza secret, `400` senza firma/invalida) | — |

---

## 7. Nuovi requisiti e User Story da AGGIUNGERE

Gli elementi minori del flusso prenotazione (`transienceReason`, audit `SHA-256`, avviso 30 giorni, stato `TIMEOUT`) vanno **integrati come AC di `US-03`** per non spezzare le User Story in micro-dettagli. Meritano invece voci autonome queste funzionalità già presenti nel codebase:

### 7.1 Nuovi Requisiti Funzionali (opzionale ma raccomandato per chiarezza)

- **`RF-13` — Conformità fiscale e raccolta dati DAC7** *(alternativa: sotto-requisito di `RF-02`)*: raccolta, validazione algoritmica (CF, P.IVA IT/UE, ISO-2, IBAN MOD 97-10) e custodia privata dei dati fiscali richiesti dalla normativa DAC7, con calcolo dello stato di completezza (`dac7Compliance`) e separazione dai dati pubblici/contrattuali condivisi.
- **`RF-14` — Centro notifiche in-app**: invio persistito, elenco notifiche utente, contatore non lette, operazione di lettura singola e massiva (`notification.routes.ts`, `NotificationCenter.vue`, `notifications.store.ts`).

### 7.2 Nuove User Story (`US-15` – `US-19`)

- **`US-15` — Dati fiscali e conformità DAC7** *(riferimento: `RF-13` o `RF-02`, commit `a775ed0`)*
  - *Storia:* Come Creatore o Proprietario, voglio inserire e aggiornare privatamente i miei dati fiscali (CF/P.IVA, indirizzo/paese fiscale, IBAN) ricevendo conferma di validità e completezza, in modo da essere conforme agli obblighi DAC7 senza esporre i dati ad altri utenti.
  - *AC suggeriti:* validazione formale e messaggi di errore per campo; `IBAN` e dati fiscali esclusi da profili pubblici, contratti condivisi e dashboard Comune; stato `dac7Compliance` visibile su `/users/me`; comportamento coerente su cancellazione GDPR (**D-8**).
- **`US-16` — Verbale di consegna e riconsegna locale (PDF)** *(riferimento: `RF-05`, `UC-05`, commit `e0cc93e`)*
  - *Storia:* Come Creatore o Proprietario parte di una prenotazione, voglio scaricare un verbale PDF di consegna e riconsegna del locale, in modo da documentare lo stato dei locali e gli orari concordati.
  - *AC suggeriti:* endpoint `GET /api/v1/bookings/:id/handover-report.pdf` riservato alle parti autorizzate; inclusione di `handoverHours`, identificativi prenotazione/locale e caratteri italiani/€ leggibili; nomenclatura *"consegna e riconsegna"* (mai *"check-in gamification"*).
- **`US-17` — Centro notifiche in-app** *(riferimento: `RF-14`)*
  - *Storia:* Come utente autenticato (Proprietario, Admin, Creatore), voglio consultare le notifiche ricevute e segnarle come lette (singolarmente o tutte insieme), in modo da restare aggiornato sugli eventi rilevanti della piattaforma.
  - *AC suggeriti:* elenco ordinato cronologicamente e contatore non lette; marca singola e marca tutte come lette; isolamento per destinatario; inclusione tipi `SPACE_SUBMITTED`, `SPACE_APPROVED`, `SPACE_REJECTED`, `SYSTEM` (+ eventuale `BOOKING_CANCELLED` se **D-12 = A**).
- **`US-18` — Consultazione Termini di Servizio, Mandato di intermediazione e Privacy/DAC7** *(riferimento: `RF-02`, `RNF-05`, commit `e0cc93e`, `bdc159d`)*
  - *Storia:* Come visitatore o utente autenticato, voglio accedere in qualsiasi momento alle pagine pubbliche di Termini di Servizio e Informativa Privacy/DAC7, in modo da conoscere condizioni economiche, mandato di intermediazione e trattamento dei dati prima di registrarmi o pagare.
  - *AC suggeriti:* pagine `/termini` e `/privacy` accessibili senza login; collegamenti visibili da flussi auth, profilo e checkout.
- **`US-19` — Cruscotti operativi e storico transazioni** *(riferimento: `RF-03`, `RF-05`, `RF-09`)*
  - *Storia:* Come Proprietario o Creatore, voglio consultare un riepilogo operativo dei miei locali/prenotazioni e la timeline delle transazioni di pagamento di ogni prenotazione, in modo da monitorare stati, incassi/esborsi ed eventuali tentativi falliti o scaduti (`TIMEOUT`).
  - *AC suggeriti:* `LandlordDashboardPage.vue`, `LandlordBookingsPage.vue`, `CreatorBookingsPage.vue`, `PaymentHistoryTimeline.vue`; endpoint `GET /api/v1/payments/bookings/:bookingId/transactions` riservato a titolari e `ADMIN`; rispetto della riservatezza fee (**RF-10**).

### 7.3 Nuovo Requisito Non Funzionale (opzionale)

- **`RNF-08` — Conformità legale, fiscale e qualità documentale:** i documenti PDF/HTML generati (contratto simulato, ricevuta pagamento, prospetto fiscale riepilogativo, verbale di consegna/riconsegna) devono essere leggibili in lingua italiana (accenti, simbolo `€`, impaginazione multipagina), coerenti con le norme vigenti richiamate (L. 392/1978, DPR 131/1986, imposta di bollo oltre `€ 77,47`, note DAC7, D.Lgs. 70/2003), dotati di audit hash `SHA-256` per il contratto firmato e **sottoposti a revisione legale/commercialista prima di qualsiasi rilascio in produzione** (`BUROCRACY.md` TODO 14).

### 7.4 Cosa **NON** aggiungere come RF/US

Non appartengono ai requisiti funzionali (ma a `docs/architecture.md`, DoD o D2):
- Pipeline CI/CD (`ci.yml`), deploy (`render.yaml`), `docker-compose.yml`
- Specifiche Swagger/OpenAPI (`oas3.yaml`, `swagger.ts`)
- Parametro `--host` LAN per test mobile
- Componentistica UI interna (es. implementazione interna dei toast globali, `StatusBadge.vue`)

---

## 8. Sezioni trasversali del D1 da aggiornare

1. **Perimetro del prototipo / Assunzioni:** sostituire *"pagamenti esclusivamente simulati"* con *"simulatore interno e Stripe Checkout in modalità Test/Sandbox senza addebiti reali"*; confermare esclusione di `RF-07` e stato di eventi esterni (**D-2**), SMTP recupero password (**D-9**) e revisione legale/commercialista pre-produzione (`BUROCRACY.md` TODO 14).
2. **Attori e matrice RBAC:** aggiornare con ruoli cumulabili, ruolo `ADMIN` (**D-3**) e visibilità recensioni locali (**D-4**).
3. **Glossario:** aggiungere disambiguazione *"verbale di consegna/riconsegna"* vs *"check-in gamification (rimosso)"*, *"Prospetto fiscale riepilogativo"* vs *"Modello 730 (rimosso)"*, *"double-blind"* per recensioni e *"soglia 30 giorni cumulativi annui"*.
4. **Matrice di tracciabilità completa (`RF <-> UC <-> US <-> AC <-> Endpoint <-> File test`):** popolare tutte le righe senza vuoti (`US-01`–`US-19`, con `US-04` e `US-12` marcate *Rimosse*). Riferimento attuale: **31 file test in `backend/tests/`**:
   `adminSpacesValidation`, `annualThreshold`, `authCredentials`, `bookingsFlash`, `contractAuditTrail`, `contractDetails`, `contractsFlash`, `dac7Compliance`, `database`, `documentRenderer`, `e2eAuthAndAccount`, `e2eBookingAndConcurrency`, `e2eExplore`, `e2eSpacesLifecycle`, `eventsCatalog`, `favoritesRecommendations`, `geocoding`, `handoverReport`, `health`, `landlordSpaces`, `middlewareAndDocs`, `municipalityAnalytics`, `oauthAndRbac`, `paymentsSplitFee`, `popupEvents`, `reviewsTaxReceipt`, `schemaConstraints`, `seed`, `spacesCatalog`, `stripePayments`, `userProfileGdpr`.
5. **Registro delle modifiche (`MOD-07+` / `CH-*`):** registrare data, motivazione e riferimenti ai commit (`17ee3b0`, `aa46970`, `9765f60`, `c3a4149`, `3ca4790`, `a775ed0`, `e0cc93e`, `bdc159d`) che hanno originato ciascuna modifica rispetto a `V1.4`.

---

## 9. Ultime code non ispezionate riga per riga (da verificare prima del freeze finale)

Per massima trasparenza, questi blocchi non sono stati letti integralmente nell'audit statico e vanno controllati prima di approvare la baseline definitiva:

- [ ] `backend/src/services/booking.service.ts` L635+ — comportamento post-annullamento (rimborso simulato/Stripe, oscuramento automatico pop-up associato, eventuali notifiche).
- [ ] `backend/src/services/payment.service.ts` — ramo `POST /checkout` (simulatore interno) e coda di `handleStripeWebhook` / `finalizeStripePaidSession` (idempotenza su `stripeEventId` e gestione `TIMEOUT`).
- [ ] `backend/src/services/space.service.ts` L692+ — validazioni di `setLandlordSpaceUnavailablePeriods` (sovrapposizioni con prenotazioni già confermate).
- [ ] `backend/src/services/event.service.ts` — parametri query effettivamente gestiti in `listPublicEvents` (verifica *"periodo"* vs *"data odierna"*).
- [ ] `backend/src/routes/municipality.routes.ts` e `backend/src/routes/auth.routes.ts` — verifica puntuale di ruoli/rate limit/route esatte.
- [ ] Contenuto completo di `docs/deliverables/D1-2026-V1.6_TrentoViva.md` e verifica riga Sprint 3 / conteggio Sprint 6 (`12 (11/12)`) in `docs/decisions/piano-sprint-epiche-commit.md`.
- [ ] Riesecuzione suite `npm test` per aggiornare `BUROCRACY.md` TODO 13 (da `26/26, 109/109` al numero attuale su 31 file `.test.ts`).

---

## 10. Checklist operativa consigliata

1. [ ] Chiudere le decisioni **D-1 … D-12** nella Sezione 1.
2. [ ] Aprire eventuali fix/issue di codice per i gap scelti (priorità: **GAP-01**, **GAP-02**, **GAP-03**, **GAP-04**, **GAP-05**, **GAP-06** e sanitizzazione CSV).
3. [ ] Verificare i 7 punti residui della Sezione 9.
4. [ ] Aggiornare **`D1-2026-V1.4` → nuova baseline (`V1.7` / `V2.0`)** applicando le Sezioni 2, 4, 5, 6, 7 e 8, poi approvarla formalmente (gate umano).
5. [ ] Rigenerare `docs/deliverables/D1-...md` e `docs/requirements.md` dal nuovo D1 (spostando i dettagli di stack/DB in `docs/architecture.md`).
6. [ ] Aggiornare `AGENTS.md` (L48), `docs/decisions/piano-sprint-epiche-commit.md` (L14, Sprint 5, tabella Sprint), `BUROCRACY.md` (TODO 13) e `oas3.yaml` se cambiano endpoint o ruoli.