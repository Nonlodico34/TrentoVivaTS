# Piano di Migrazione e Sviluppo — Trento Viva (JS/TS)

- **Target:** `C:\Users\Nonlodico34\Stuff\Coding\JS\TrentoViva`
- **Sorgente di riferimento:** `docs/deliverables/D1-2026-V1.6_TrentoViva.md`
- **Metodo:** Specification-Driven Development & Agile Sprint (`intent.md` -> `spec.md` -> `oas3.yaml` -> `plan.md` -> TDD con Jest -> codice)
- **Stack:** TypeScript, Node.js, Express, MongoDB + Mongoose, Vue.js 3 (Pinia + Vue Router), OpenAPI 3, Jest (`./docs/decisions/stack-tecnologico.md`)
- **Perimetro attivo (D1 V1.6 + AGENTS.md):** RF-01, RF-02, RF-03, RF-04, RF-05, RF-06, RF-08, RF-09, RF-10, RF-11, RF-12 e RNF-02..RNF-07 (escluso per ora RF-07 Gamification / check-in QR / badge)
- **Struttura:** **8 Sprint** (< 10), **25 Epiche** (2–4 epiche per sprint), **136 Commit** atomici tracciabili con checkbox (`[ ]` / `[x]`).

---

- **Stato Avanzamento:** **Sprint 0–7 completati — Sprint 8 (Integrazione Stripe Test Mode, Webhook & Deploy Render) completato (10/10)**

**Nota di perimetro:** RF-07 (Gamification / check-in QR / badge) resta escluso come da `AGENTS.md`; di conseguenza `RF-12` esclude `AC-US06-02` (heatmap check-in) e metriche di afflusso gamification. `RF-11` (`UC-08`) è incluso come ricevuta/resoconto fiscale annuale scaricabile dal Proprietario per il commercialista (Modello 730 / sgravi comunali TARI-IMU).

## Panoramica degli Sprint

| Sprint | Obiettivo (Sprint Goal) | RF / RNF Coperti | Epiche | Commit |
| :--- | :--- | :--- | :---: | :---: |
| **Sprint 0** | Fondamenta repository, contratti, schema DB e CI/CD | Setup, RNF-03, RNF-04 | 3 | 15 (`15/15`) |
| **Sprint 1** | Esplorazione pubblica eventi; catalogo locali in dev, riservato ai Creatori a regime | RF-01 (guest), RF-04, RF-06, RNF-02, RNF-06 | 3 | 17 (`17/17`) |
| **Sprint 2** | Autenticazione, RBAC, profili utente e conformità GDPR | RF-01, RF-02, RNF-05 | 4 | 21 (`21/21`) |
| **Sprint 3** | Gestione locali (Proprietario), notifiche e validazione (Amministratore) | RF-03, UC-03, UC-04, US-02, US-05 | 3 | 18 (`18/18`) |
| **Sprint 4** | Affitti flash (1–30 gg), prevenzione double-booking, split-fee e contratto simulato | RF-05, RF-09, RF-10, UC-05, US-03, RNF-04, RNF-07 | 4 | 23 (`23/23`) |
| **Sprint 5** | Pop-Up Store pubblici, preferiti/consigli, recensioni, ricevuta fiscale 730 e cruscotto Comune | RF-05 (pop-up), RF-06, RF-08, RF-11, RF-12 (parziale), RNF-05 | 4 | 16 (`16/16`) |
| **Sprint 6** | Integrazioni reali (Google OAuth2), Deploy, CI/CD e automazione script (`npm run`) | RF-01, RNF-03, RNF-05 | 2 | 12 (`11/12`) |
| **Sprint 7** | Hardening pagamenti (indice DB, idempotenza, storico transazioni API) & restyling GUI/UX Checkout 10/10 | RF-09, RF-10, RNF-02, RNF-07 | 2 | 10 (`10/10`) |
| **Sprint 8** | Integrazione Stripe Checkout (Test Mode), webhook firmato, auto-hook in `npm run dev` e deploy Render | RF-09, RF-10, RNF-03, RNF-07 | 2 | 10 (`10/10`) |

---

## Sprint 0 — Fondamenta Repository, Architettura & Contratti
**Sprint Goal:** Avviare lo scheletro monorepo JS/TS (`backend` + `frontend`) su `main` con healthcheck funzionante, contratto OpenAPI base, schema documentale MongoDB con transazioni ACID e pipeline di verifica automatica.

### Epica 0.1 — Bootstrap Monorepo & Developer Experience
*Riferimento: Setup del repo, RNF-03*
- [x] `chore(repo): inizializza struttura monorepo backend/frontend, .gitignore e .env.example`
- [x] `chore(backend): configura Node.js + TypeScript, Express, ESLint e Jest con endpoint GET /health`
- [x] `chore(frontend): configura Vite + Vue.js 3 + TypeScript + Pinia + Vue Router + SCSS con layout shell e proxy API`
- [x] `docs(agents): aggiorna AGENTS.md con i comandi ufficiali di build, lint e test del repo JS`

### Epica 0.2 — Dominio Dati, Migrazioni & Seed di Prova
*Riferimento: `01-er-diagram.md`, `02-database-schema.md`, RNF-04*
- [x] `feat(db): configura connessione MongoDB + Mongoose (Replica Set per transazioni ACID)`
- [x] `feat(db): definisce schemi Mongoose tipizzati (User, Space con media embedded, Booking, Contract, Event, Review)`
- [x] `feat(db): aggiunge vincoli di integrità, indici geospaziali 2dsphere, vincoli univoci e setup collezione`
- [x] `feat(db): crea script di seed deterministico per Trento (locali sfitti, pop-up attivi, utenti demo)`

### Epica 0.3 — Specification-Driven Skeleton, OpenAPI & CI
*Riferimento: `03-openapi-contract.md`, `04-state-machines.md`*
- [x] `docs(specs): genera docs/requirements.md, docs/architecture.md e docs/data-model.md`
- [x] `docs(openapi): inizializza oas3.yaml base con schemi ErrorResponse, paginazione e healthcheck`
- [x] `feat(backend): implementa middleware globalErrorHandler, validazione schema (Zod) e Swagger UI`
- [x] `feat(frontend): implementa client HTTP tipizzato in Vue (fetch wrapper/axios) allineato ai tipi OpenAPI e gestione errori`
- [x] `ci(github): configura workflow CI per typecheck, lint e test unitari su ogni PR`
- [x] `chore(release): verifica Gate Sprint 0 (npm start su main e GET /health -> 200 OK)`
- [x] `docs(sprint-0): aggiorna tracciabilità e chiude checklist DoD Sprint 0`

---

## Sprint 1 — Esplorazione Pubblica e Catalogo Locali (demo dev)
**Sprint Goal:** Permettere a qualsiasi visitatore (Guest) di consultare la mappa degli eventi e dei pop-up attivi senza autenticazione. Sviluppare anche il catalogo dei locali con dati seed e identità Creatore simulata esclusivamente in ambiente dev/test; nello Sprint 2 collegarlo all’autenticazione reale.

### Epica 1.1 — Catalogo Locali Sfitti per Creatori (Read-Only, demo dev)
*Riferimento: RF-04, UC-02, US-07*
- [x] `docs(epic-1.1): redige intent.md, spec.md e aggiorna oas3.yaml per GET /api/v1/spaces`
- [x] `test(spaces): scrive test di accettazione (red) per ricerca locali con filtri (metratura, prezzo, categoria) e accesso riservato al Creatore (identità simulata solo dev/test)`
- [x] `feat(spaces): implementa SpaceRepository e SpaceService per query filtrate solo su annunci approvati e attivi, con disponibilità a calendario`
- [x] `feat(spaces): espone GET /api/v1/spaces e GET /api/v1/spaces/:id con disponibilità calendario; accesso riservato al Creatore, demo solo dev/test`
- [x] `test(spaces): verifica edge case (nessun risultato -> lista vuota, parametri non validi -> 400)`

### Epica 1.2 — Catalogo Pubblico Eventi & Pop-Up Store Attivi
*Riferimento: RF-01 (guest), RF-06, UC-02, US-01*
- [x] `docs(epic-1.2): redige intent.md, spec.md e aggiorna oas3.yaml per GET /api/v1/events`
- [x] `test(events): scrive test di accettazione (red) per elenco eventi e pop-up attivi, filtro data odierna e dettaglio`
- [x] `feat(events): implementa EventRepository, EventService e route GET /api/v1/events e GET /api/v1/events/:id`
- [x] `feat(events): integra filtri per categoria evento, data odierna (AC-US01-03) e stato attivo`

### Epica 1.3 — Mappa Interattiva di Trento & Viste Esplorazione (Frontend)
*Riferimento: RF-04, RF-06, US-01, MU-Fig.1, RNF-02, RNF-06*
- [x] `feat(ui-map): integra Leaflet/MapLibre in TrentoMap con pin differenziati per pop-up attivi e locali sfitti (questi ultimi solo per Creatore/demo dev)`
- [x] `feat(ui-explore): implementa ExploreMapPage ed ExploreListPage con barra filtri sincronizzata`
- [x] `feat(ui-explore): implementa MapPreviewCard in sovrimpressione al click sul pin (AC-US01-02)`
- [x] `feat(ui-detail): implementa SpaceDetailPage con galleria foto, metriche e calendario disponibilità`
- [x] `feat(ui-detail): implementa EventDetailPage con orari di apertura, posizione e info creatore`
- [x] `perf(explore): ottimizza payload geospaziale e misura tempi di risposta mappa (RNF-06)`
- [x] `test(e2e-explore): verifica flusso Guest mappa eventi -> dettaglio evento e flusso catalogo locali con Creatore demo; nega accesso Guest ai locali`
- [x] `docs(sprint-1): aggiorna oas3.yaml, matrice tracciabilità e verifica DoD Sprint 1`

---

## Sprint 2 — Identità, Autenticazione, RBAC & Profilo GDPR
**Sprint Goal:** Abilitare registrazione, login (credenziali + OAuth Google), controllo accessi basato sui 5 ruoli, con Creatore e Proprietario cumulabili e ruoli istituzionali riservati e gestione profilo conforme al GDPR (diritto all'oblio).

### Epica 2.1 — Registrazione, Hashing Sicuro & Login Credenziali
*Riferimento: RF-01, RF-02, UC-01, RNF-05*
- [x] `docs(epic-2.1): redige intent.md, spec.md e aggiorna oas3.yaml per /api/v1/auth/*`
- [x] `test(auth): scrive test di accettazione (red) per registrazione, email duplicata, login valido, credenziali errate (401), recupero password e ruoli cumulabili`
- [x] `feat(auth): implementa password hashing (Argon2id/bcrypt) e generazione token JWT access/refresh`
- [x] `feat(auth): implementa POST /api/v1/auth/register e POST /api/v1/auth/login con email univoca, ruolo base e divieto di autoassegnazione ruoli istituzionali`
- [x] `feat(auth): implementa flusso recupero password via email con token monouso a scadenza`

### Epica 2.2 — Social Login (Google OAuth2) & Middleware RBAC
*Riferimento: RF-01, UC-01*
- [x] `docs(epic-2.2): aggiorna spec.md e oas3.yaml per autenticazione provider esterno Google`
- [x] `feat(auth): implementa verifica ID token Google e provisioning sicuro account con ruolo base, senza autoassegnazione di ruoli istituzionali`
- [x] `feat(security): implementa middleware authenticateJwt e requireRole (CITIZEN, CREATOR, LANDLORD, ADMIN, PUBLIC_ENTITY), supporta ruoli cumulabili e protegge le API locali dello Sprint 1 sostituendo la demo dev`
- [x] `test(security): scrive test di autorizzazione incrociata (403 Forbidden su rotte riservate ad altri ruoli)`

### Epica 2.3 — Gestione Profilo Utente & Diritto all'Oblio (GDPR)
*Riferimento: RF-02, RNF-05*
- [x] `docs(epic-2.3): redige spec.md e oas3.yaml per GET/PATCH/DELETE /api/v1/users/me`
- [x] `test(gdpr): scrive test (red) per aggiornamento dati profilo e cancellazione/anonimizzazione GDPR`
- [x] `feat(users): implementa consultazione e modifica profilo (nome, contatti, avatar, dati fiscali/startup) e acquisizione anche successiva di entrambi i ruoli Creatore e Proprietario con dati richiesti`
- [x] `feat(users): implementa cancellazione account GDPR con anonimizzazione dati storici vincolati da contratti`
- [x] `feat(users): implementa profilo pubblico minimale GET /api/v1/users/:id/public (Privacy by Design)`

### Epica 2.4 — Flussi Auth & Area Account (Frontend)
*Riferimento: RF-01, RF-02, RNF-02*
- [x] `feat(ui-auth): implementa store Pinia auth, persistenza sicura sessione e refresh automatico`
- [x] `feat(ui-auth): implementa LoginPage (con pulsante Google), RegisterPage (ruolo base ed eventuali ruoli aggiuntivi cumulabili) e ForgotPasswordPage`
- [x] `feat(ui-routing): implementa RoleGuard e navigazione dinamica in AppShell per tutti i ruoli attivi, preservando le funzionalità di base`
- [x] `feat(ui-account): implementa AccountSettingsPage con modifica profilo, attivazione ruoli aggiuntivi ed eliminazione account GDPR`
- [x] `feat(ui-account): implementa PublicProfilePage per visualizzare affidabilità di Proprietari e Creatori`
- [x] `test(e2e-auth): verifica flussi registrazione, login, recupero password, ruoli cumulabili, guardie di ruolo (incluso catalogo locali) e cancellazione account`
- [x] `docs(sprint-2): aggiorna documentazione contrattuale e chiude DoD Sprint 2`

---

## Sprint 3 — Ciclo di Vita dei Locali (Proprietario) & Validazione (Admin)
**Sprint Goal:** Consentire ai Proprietari di inserire e gestire i propri locali commerciali sfitti (foto, planimetrie, documentazione tecnica, disponibilità, sospensione/riattivazione/eliminazione) e agli Amministratori di validare o rifiutare con motivazione gli annunci prima della pubblicazione, con notifiche operative per entrambe le parti (`RF-03`).

### Epica 3.1 — Inserimento & Gestione Locali (Proprietario)
*Riferimento: RF-03, UC-03, US-02 (AC-US02-01..03), MU-Fig.2*
- [x] `docs(epic-3.1): redige intent.md, spec.md e oas3.yaml per CRUD locali Proprietario`
- [x] `test(landlord-spaces): scrive test (red) per creazione locale in stato PENDING_VALIDATION e vincoli ownership`
- [x] `feat(landlord-spaces): implementa POST /api/v1/landlord/spaces con indirizzo, coordinate, descrizione, categoria, metratura, tariffa giornaliera e disponibilità di calendario`
- [x] `feat(landlord-spaces): implementa gestione upload foto, planimetrie e documentazione tecnica con validazione e accesso riservato ai documenti tecnici`
- [x] `feat(landlord-spaces): implementa PATCH, sospensione (SUSPENDED), riattivazione ed eliminazione logica propri locali senza compromettere prenotazioni confermate (UC-03 Est. 1-4)`
- [x] `feat(landlord-spaces): implementa gestione finestre di indisponibilità manuale a calendario`

### Epica 3.2 — Back-Office Validazione Tecnica (Amministratore) & Notifiche
*Riferimento: RF-03, UC-03, UC-04, US-05 (AC-US05-01..04)*
- [x] `docs(epic-3.2): redige intent.md, spec.md e oas3.yaml per coda validazione Admin e notifiche`
- [x] `test(admin-spaces): scrive test (red) per transizioni stato PENDING_VALIDATION -> FREE / REJECTED e invio notifiche`
- [x] `feat(admin-spaces): implementa GET /api/v1/admin/spaces/pending con dettagli, planimetrie e allegati tecnici`
- [x] `feat(admin-spaces): implementa POST /api/v1/admin/spaces/:id/approve e /reject con motivazione obbligatoria`
- [x] `feat(notifications): notifica l’Amministratore al nuovo inserimento e il Proprietario all’esito della validazione con motivazione se rifiutato (GET/PATCH /api/v1/notifications)`

### Epica 3.3 — Dashboard Proprietario, Notifiche & Console Validazione Admin (Frontend)
*Riferimento: RF-03, US-02, US-05, MU-Fig.2, RNF-02*
- [x] `feat(ui-landlord): implementa LandlordDashboardPage e LandlordSpacesPage con badge stato annuncio e azioni sospendi/riattiva/elimina`
- [x] `feat(ui-landlord): implementa AddSpacePage ed EditSpacePage con componente MediaDropzone (foto, planimetrie, documentazione tecnica)`
- [x] `feat(ui-admin): implementa AdminSpaceValidationPage per revisione documenti e approvazione/rifiuto motivato`
- [x] `feat(ui-notifications): implementa centro notifiche in AppShell per avvisi nuovo inserimento Admin ed esito validazione Proprietario`
- [x] `feat(ui-common): integra ConfirmModal e StatusBadge riutilizzabili per cambi di stato locali`
- [x] `test(e2e-spaces): verifica flusso completo Proprietario inserisce -> Admin approva -> Locale visibile sulla mappa del Creatore, notifica inserimento/esito e verifica rifiuto motivato`
- [x] `docs(sprint-3): aggiorna oas3.yaml e chiude DoD Sprint 3`

---

## Sprint 3.5 — Refactoring Grafico & Architettura di Navigazione (UI Parity)
**Sprint Goal:** Riallineare l'identità visiva, il design system SCSS e l'architettura di navigazione multi-superficie (`AppShell`, header persistente, sidebar contestuale verde, bottom bar mobile, drawer mobile e matching gerarchico `matchPrefixes`) al modello definito nel repository di riferimento (`docs/other/06-frontend-navigation.md` e `frontend/src/styles/`), mantenendo invariati i contratti API e i flussi già validati negli Sprint 1–3 (`RNF-02`).

### Epica 3.5.1 — Design System SCSS, Palette Petrolio/Salvia & Componenti Visivi Base
*Riferimento: RNF-02, MU-Fig.1..2, legacy `frontend/src/styles/` & `components/common/`*
- [x] `docs(sprint-3.5): redige specifica di navigazione e layout (docs/frontend-navigation.md) allineata al progetto di riferimento`
- [x] `style(ui-theme): adotta palette #3B6666/#2C4E4E, sfondo #EEF2F2, card .tv-card, pillole .tv-pill-filter e icone Bootstrap Icons in Vue`
- [x] `feat(ui-brand): implementa componenti LogoTrentoViva (esagono SVG dark/light) e StarRating riutilizzabili`

### Epica 3.5.2 — Architettura di Navigazione Gerarchica & AppShell Multi-Superficie
*Riferimento: RNF-02, legacy `docs/other/06-frontend-navigation.md`, `navigation.ts` & `AppShell.tsx`*
- [x] `feat(ui-nav): implementa sorgente dichiarativa centralizzata navigation.ts con macro-sezioni per ruolo e matchPrefixes`
- [x] `feat(ui-shell): refactor AppShell con topbar 58px, user dropdown con NotificationCenter, sidebar contestuale verde (items > 1), bottom bar mobile e burger drawer`
- [x] `feat(ui-router): riorganizza App.vue e router (/explore, /profile, /admin/validation, /landlord) con layout full-screen per auth e shell persistente`

### Epica 3.5.3 — Refactoring Grafico Viste Esistenti (Mappa, Catalogo, Dettagli, Auth, Account, Landlord & Admin)
*Riferimento: RNF-02, legacy `pages/` & `components/map/`*
- [x] `style(ui-explore): aggiorna ExploreMapPage (tv-map-shell, barra filtri flottante, pin circolare #FF5722/#37474F, MapPreviewCard), ExploreListPage e schede dettaglio Space/Event`
- [x] `style(ui-auth-account): allinea graficamente LoginPage, RegisterPage, ForgotPasswordPage, AccountSettingsPage e PublicProfilePage alle tv-card`
- [x] `style(ui-backoffice): allinea graficamente LandlordDashboardPage, LandlordSpacesPage, Add/EditSpacePage e AdminSpaceValidationPage al nuovo design system`
- [x] `test(sprint-3.5): aggiorna verifiche E2E/build SPA per nuove rotte e chiude DoD Sprint 3.5`

---
## Sprint 4 — Affitti Flash, Pagamenti Split-Fee & Contratti Simulati
**Sprint Goal:** Realizzare il cuore transazionale di Trento Viva: prenotazione 1–30 giorni con controllo atomico anti double-booking, calcolo split-fee (+10% Creatore / -5% Proprietario), accettazione del contratto simulato prima del pagamento simulato, conferma solo a esito positivo e disponibilità verificata, e download contratto/ricevuta (`RF-05`, `RF-09`, `RF-10`).

### Epica 4.1 — Motore Prenotazioni & Prevenzione Double Booking (ACID)
*Riferimento: RF-05, UC-05, US-03 (AC-US03-01, AC-US03-06), RNF-03, RNF-04*
- [x] `docs(epic-4.1): redige intent.md, spec.md e oas3.yaml per flusso prenotazioni flash (1-30 giorni)`
- [x] `test(bookings): scrive test Jest unitari e concorrenti su Replica Set (red) per durata 1-30gg e anti double-booking`
- [x] `feat(bookings): implementa BookingService con controllo date disponibili e sovrapposizioni in transazione Mongoose con scrittura concorrente su risorsa condivisa (documento locale) e nuova verifica prima della conferma`
- [x] `feat(bookings): implementa POST /api/v1/bookings, GET /api/v1/bookings/my, richieste inizialmente non confermate e politiche di annullamento`
- [x] `feat(bookings): implementa vista prenotazioni ricevute per il Proprietario (GET /api/v1/landlord/bookings)`

### Epica 4.2 — Gateway Pagamenti Simulato & Motore Split-Fee
*Riferimento: RF-09, RF-10, UC-05, US-03 (AC-US03-02..05), RNF-07*
- [x] `docs(epic-4.2): redige spec.md e oas3.yaml per calcolo commissioni e checkout simulato senza dati finanziari reali`
- [x] `test(payments): scrive test unitari (red) per calcolo exact-decimal split fee (+10% Creatore, -5% Proprietario)`
- [x] `feat(payments): implementa modello transazione, FeeCalculatorService e simulatore PaymentGateway (esiti PAID / FAILED / TIMEOUT)`
- [x] `feat(payments): implementa POST /api/v1/payments/checkout solo dopo accettazione contratto; registra esito, importi, quota piattaforma e receiptId (no dati carta); conferma atomica e idempotente solo con pagamento riuscito e date ancora disponibili`
- [x] `feat(payments): mantiene non confermata la prenotazione se pagamento fallito/scaduto e annulla gli effetti del pagamento simulato se le date diventano indisponibili (UC-05 Eccezione 4)`

### Epica 4.3 — Generazione Contratti HTML/PDF & Accettazione Simulata
*Riferimento: RF-05, UC-05 (Estensione 1), US-03 (AC-US03-03, AC-US03-04)*
- [x] `docs(epic-4.3): redige spec.md e oas3.yaml per generazione, accettazione e download contratto/ricevuta`
- [x] `test(contracts): scrive test (red) per consultazione e accettazione contratto, rifiuto, tentativo pagamento senza accettazione e download contratto/ricevuta`
- [x] `feat(contracts): implementa template contratto flash-lease e rendering HTML/PDF scaricabile di contratto e ricevuta`
- [x] `feat(contracts): implementa consultazione del contratto e POST /api/v1/bookings/:id/accept per accettazione del Creatore titolare`
- [x] `feat(contracts): integra accettazione con checkout: CONFIRMED e calendario aggiornato solo dopo accettazione, pagamento riuscito e verifica atomica disponibilità`

### Epica 4.4 — Checkout, Accettazione Contratto & Gestione Prenotazioni (Frontend)
*Riferimento: RF-05, RF-09, RF-10, MU-Fig.3, RNF-02*
- [x] `feat(ui-checkout): implementa BookingCheckoutPage con selettore date, riepilogo split-fee e pagamento simulato`
- [x] `feat(ui-checkout): implementa consultazione e accettazione contratto prima del pagamento e download contratto/ricevuta`
- [x] `feat(ui-bookings): implementa CreatorBookingsPage con stato contratti e pulsante annullamento`
- [x] `feat(ui-bookings): implementa LandlordBookingsPage con dettaglio incassi netti e contratti accettati`
- [x] `ux(checkout): verifica usabilità e fruibilità responsive del flusso (RNF-02)`
- [x] `test(e2e-booking): verifica flusso end-to-end prenotazione -> preventivo -> contratto accettato -> pagamento simulato -> conferma e aggiornamento calendario; verifica rifiuto contratto e pagamento fallito`
- [x] `test(e2e-concurrency): verifica prenotazioni simultanee sovrapposte (al massimo una confermata), annullamento effetti pagamento concorrente e conservazione prenotazioni confermate dopo sospensione/eliminazione annuncio`
- [x] `docs(sprint-4): aggiorna oas3.yaml e chiude DoD Sprint 4`

---

## Sprint 5 — Pop-Up Store Pubblici, Preferiti, Recensioni, Ricevuta Fiscale 730 & Cruscotto Comune
**Sprint Goal:** Completare l'ecosistema operativo consentendo ai Creatori di pubblicare la scheda del proprio pop-up store, ai Cittadini di salvare preferiti e ricevere consigli, a Creatori e Proprietari di scambiarsi recensioni post-affitto, ai Proprietari di scaricare la ricevuta/resoconto annuale per commercialista (730 / TARI-IMU) e all'Ente Pubblico di monitorare i KPI aggregati.

### Epica 5.1 — Pubblicazione Scheda Pop-Up Store (Creatore)
*Riferimento: RF-05 (pop-up), RF-06, UC-10 (Estensione 1)*
- [x] `docs(epic-5.1): redige intent.md, spec.md e oas3.yaml per pubblicazione pop-up legato a prenotazione CONFIRMED`
- [x] `test(popup): scrive test (red) per impedire pubblicazione senza prenotazione confermata e vincolo date`
- [x] `feat(popup): implementa POST/PATCH /api/v1/bookings/:id/popup con titolo, descrizione, categoria e orari; consente aggiornamento descrizione e orari durante attività solo al Creatore titolare`
- [x] `feat(ui-popup): implementa ManagePopupEventPage per Creatori con anteprima pin sulla mappa`

### Epica 5.2 — Preferiti & Motore Consigli Personalizzati (Cittadino)
*Riferimento: RF-06, UC-02 (Estensioni 1 e 2), US-01 (AC-US01-04)*
- [x] `docs(epic-5.2): redige spec.md e oas3.yaml per salvataggio preferiti e suggerimenti eventi`
- [x] `test(citizen-events): scrive test (red) per salvataggio, consultazione e rimozione preferiti, isolamento per utente e ranking raccomandazioni per categoria/preferenze`
- [x] `feat(citizen-events): implementa persistenza preferiti univoci per utente/evento e POST/DELETE /api/v1/users/me/favorites/:eventId e GET /api/v1/users/me/favorites`
- [x] `feat(recommendations): implementa RecommendationService basato su categorie preferite e interazioni salvate`
- [x] `feat(ui-citizen): implementa salvataggio/rimozione preferiti dalla mappa/dettaglio, SavedEventsPage e sezione "Consigliati per te" in ExploreListPage`

### Epica 5.3 — Recensioni Bilaterali Post-Affitto & Ricevuta/Resoconto Fiscale Annuale (730 / TARI-IMU)
*Riferimento: RF-08, RF-11, UC-07, UC-08*
- [x] `docs(epic-5.3): redige intent.md, spec.md e oas3.yaml per recensioni post-affitto (RF-08) e ricevuta/resoconto fiscale annuale 730 / TARI-IMU (RF-11)`
- [x] `test(reviews): scrive test (red) per blocco pre-fine contratto (UC-07), autorizzazione delle due parti di un affitto concluso, unicità per autore e prenotazione, valutazione 1-5 con commento e media rating`
- [x] `feat(reviews): implementa POST /api/v1/bookings/:id/reviews e GET /api/v1/spaces/:id/reviews; salva commento e voto e aggiorna/esponi media del profilo recensito in entrambe le direzioni`
- [x] `test(tax-receipts): scrive test (red) per calcolo giorni effettivi di occupazione e corrispettivi annuali da contratti conclusi e notifica/blocco se 0 giorni nel periodo (UC-08)`
- [x] `feat(tax-receipts): implementa GET /api/v1/landlord/tax-report con selezione anno, storico contratti conclusi, totale giorni occupazione e download ricevuta/resoconto PDF/CSV per commercialista (730 / TARI-IMU)`
- [x] `feat(ui-post-rental): implementa LeaveReviewPage, integra StarRating in SpaceDetailPage/PublicProfilePage e aggiunge download Ricevuta Fiscale Annuale nella dashboard Proprietario`

### Epica 5.4 — Cruscotto Analitico Anonimizzato per Ente Pubblico (Comune di Trento)
*Riferimento: RF-12 (parziale), UC-09, US-06 (AC-US06-01, AC-US06-03..05), MU-Fig.4, RNF-05*
- [x] `docs(epic-5.4): redige intent.md, spec.md e oas3.yaml per analytics in sola lettura ruolo PUBLIC_ENTITY`
- [x] `test(analytics): scrive test (red) per aggregazione KPI senza esposizione PII (GDPR) e blocco scrittura`
- [x] `feat(analytics): implementa AnalyticsService (locali riattivati e indice occupazione nel periodo selezionato AC-US06-01, densità pop-up per via/zona e andamento temporale; esclude metriche check-in non disponibili)`
- [x] `feat(analytics): espone GET /api/v1/municipality/dashboard e GET /api/v1/municipality/dashboard/export con filtri temporali e per zona/via`
- [x] `feat(ui-municipality): implementa MunicipalityDashboardPage con grafici KPI e andamento temporale, mappa densità pop-up (non heatmap check-in) ed export dati aggregati, con filtro periodo`
- [x] `test(e2e-full): esegue regression test sui requisiti in perimetro (RF-01..RF-06, RF-08..RF-12 parziale); verifica filtri, export e accesso esclusivo Ente Pubblico`
- [x] `docs(release): compila matrice finale di tracciabilità D1 V1.6 <-> Spec <-> Test <-> Codice e chiude DoD Sprint 5`

---

## Sprint 6 — Integrazioni Reali & Estensioni Post-MVP
**Sprint Goal:** Sostituire i meccanismi mock residui con integrazioni reali pronte per la demo/produzione (a partire da Google OAuth2 via Google Identity Services + verifica reale lato server) e raccogliere le estensioni post-MVP concordate dal team.

### Epica 6.1 — Google OAuth2 Reale (GIS Frontend + Verifica Server senza Mock)
*Riferimento: RF-01, UC-01, RNF-05*
- [x] `feat(auth): rimuove supporto google-mock dal backend e rende obbligatoria la verifica reale dell'ID token Google con controllo audience (GOOGLE_CLIENT_ID)`
- [x] `feat(ui-auth): integra Google Identity Services (GIS) in LoginPage con pulsante ufficiale Google e rimuove il pannello/fallback mock`
- [x] `test(auth): aggiorna i test Jest su Google OAuth2 con mock di fetch/verifier iniettato nei test senza backdoor google-mock in produzione/dev`
- [x] `docs(sprint-6): aggiorna .env.example (VITE_GOOGLE_CLIENT_ID / GOOGLE_CLIENT_ID) e documenta la configurazione Google Cloud OAuth`

### Epica 6.2 — Deploy, CI/CD GitHub Actions e Automazione Script (`npm run`)
*Riferimento: Setup del repo, RNF-03, Deployment D2*
- [x] `ci(github): estende .github/workflows/ci.yml con trigger su develop e main, concurrency e job di deploy condizionato su main`
- [x] `chore(deploy): configura blueprint render.yaml (Web Service backend + Static Site frontend) e variabili d'ambiente di produzione`
- [x] `chore(deploy): collega MongoDB Atlas (Replica Set M0) e verifica avvio produzione, CORS e healthcheck GET /health`
- [x] `chore(scripts): censisce gli script PowerShell (.ps1) esistenti nel repository`
- [x] `chore(scripts): converte gli script .ps1 in script Node.js cross-platform invocabili con npm run`
- [x] `chore(scripts): aggiunge comando npm run help per stampare l'elenco leggibile di tutti gli script disponibili`
- [x] `docs(readme): aggiorna README.md con i comandi npm run, npm run help e la procedura di deploy`
---

## Sprint 7 — Evoluzione Pagamenti, Storico Transazioni & UX Checkout 10/10
**Sprint Goal:** Portare il modulo pagamenti a qualità 10/10 sia lato API/DB (fix indice parziale `receiptId`, idempotenza client-side, endpoint storico transazioni per prenotazione) sia lato GUI/UX (stepper visivo, etichette italiane leggibili, card gateway pulita con pannello simulazione richiudibile, riepilogo split-fee gerarchico e timeline tentativi di pagamento).

### Epica 7.1 — Hardening Indici DB, Idempotenza & API Storico Transazioni
*Riferimento: RF-09, RF-10, RNF-04, RNF-07*
- [x] `fix(payments): corregge indice unique parziale su receiptId in PaymentTransaction.model.ts per evitare collisioni su storni REFUNDED`
- [x] `docs(epic-7.1): aggiorna spec e oas3.yaml per GET /api/v1/payments/bookings/:bookingId/transactions`
- [x] `test(payments): scrive test Jest (red) per storico transazioni prenotazione (ownership Creatore/Proprietario, ordinamento cronologico, 403/404)`
- [x] `feat(payments): implementa GET /api/v1/payments/bookings/:bookingId/transactions in PaymentService, controller e routes`
- [x] `feat(ui-payments): genera e invia idempotencyKey univoca in bookings.store.ts e aggiunge action fetchBookingTransactions`

### Epica 7.2 — Restyling GUI/UX Checkout & Storico Tentativi (Frontend)
*Riferimento: RF-05, RF-09, RF-10, RNF-02, RNF-07*
- [x] `feat(ui-checkout): aggiunge stepper visivo di avanzamento (Date -> Contratto -> Pagamento -> Conferma) ed etichette stato leggibili in italiano`
- [x] `style(ui-checkout): rinnova Step 3 con card gateway simulato pulita (RNF-07) e pannello richiudibile "Controlli simulazione (Demo/QA)"`
- [x] `style(ui-checkout): riorganizza riepilogo economico split-fee (totale Creatore in evidenza, breakdown Proprietario separato) e card successo CONFIRMED`
- [x] `feat(ui-payments): integra timeline storico tentativi di pagamento (PAID/FAILED/TIMEOUT/REFUNDED) in BookingCheckoutPage e CreatorBookingsPage`
- [x] `test(sprint-7): verifica suite Jest backend, build/typecheck frontend e chiude DoD Sprint 7`
---

## Sprint 8 — Integrazione Stripe Checkout (Test Mode), Webhook & Deploy Render
**Sprint Goal:** Sostituire il flusso di pagamento simulato con **Stripe Checkout (Test Mode)** mantenendo conformità integrale a **RNF-07** (nessun dato carta transita sul frontend/backend TrentoViva), garantendo funzionamento trasparente in locale (`npm run dev` con avvio automatico di `stripe listen` senza port forwarding), nei test Jest (client Stripe mockato/iniettabile) e in produzione su Render (webhook firmato + variabili d'ambiente sicure).

### Epica 8.1 — Backend Stripe Checkout, Webhook Firmato & Rimborsi Anti Double-Booking
*Riferimento: RF-09, RF-10, RNF-04, RNF-07*
- [x] `chore(payments): installa SDK stripe nel backend e configura STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET e FRONTEND_URL in env.ts e .env.example`
- [x] `feat(payments): implementa StripeGatewayService (Checkout Session, recupero sessione, refund automatico e verifica firma webhook) iniettabile per i test`
- [x] `feat(payments): espone GET /api/v1/payments/config, POST /api/v1/payments/stripe/session, POST /api/v1/payments/stripe/confirm-session e POST /api/v1/payments/webhook (raw body)`
- [x] `docs(epic-8.1): aggiorna oas3.yaml con gli endpoint Stripe Checkout, config e webhook`
- [x] `test(payments): scrive test Jest con stub Stripe iniettato (creazione sessione, conferma PAID, refund automatico su DOUBLE_BOOKING, webhook firmato) mantenendo verdi gli 88 test esistenti`

### Epica 8.2 — Frontend Stripe Checkout, Hook `npm run dev` & Deploy Render
*Riferimento: RF-05, RF-09, RF-10, RNF-02, RNF-03, RNF-07*
- [x] `feat(ui-payments): integra creazione sessione Stripe e conferma automatica al rientro (?stripe_session_id=...) in bookings.store.ts e BookingCheckoutPage.vue`
- [x] `style(ui-checkout): imposta Stripe Checkout (Test Mode) come pagamento principale con badge provider e mantiene pannello fallback QA opzionale`
- [x] `chore(dev): estende scripts/dev.mjs per avviare automaticamente stripe listen --forward-to :3000/api/v1/payments/webhook e iniettare STRIPE_WEBHOOK_SECRET al backend`
- [x] `docs(deploy): aggiorna render.yaml e DEPLOY.md con variabili Stripe e configurazione webhook su Render`
- [x] `test(sprint-8): verifica lint, build, suite Jest completa e build frontend chiudendo DoD Sprint 8`
