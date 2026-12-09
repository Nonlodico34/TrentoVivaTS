# Architettura delle Directory e dei File — Trento Viva (ADR-002)

- **Stato:** Approvato
- **Target:** `C:\Users\Nonlodico34\Stuff\Coding\JS\TrentoViva`
- **Stack di riferimento:** `./docs/decisions/stack-tecnologico.md` (TypeScript, Node.js, Express, MongoDB + Mongoose, Vue.js 3, SCSS, OpenAPI 3, Jest)
- **Perimetro attivo:** RF-01..RF-06, RF-08..RF-10, RF-12 (esclusi RF-07 Gamification e RF-11 Reportistica TARI/IMU come da `AGENTS.md`)

---

## 1. Albero Completo del Repository

```text
TrentoViva/
├── .github/
│   ├── pull_request_template.md               # Checklist DoD, tabella AC <-> verifica e riferimenti Issue
│   └── workflows/
│       └── ci.yml                             # Pipeline GitHub Actions (typecheck, lint, test Jest, build)
├── .env.example                               # Template variabili d'ambiente (PORT, MONGODB_URI, JWT, GOOGLE_CLIENT_ID, VITE_*)
├── .gitignore                                 # Esclusioni Git (/docs/slides/, *.go, node_modules, dist, .env)
├── AGENTS.md                                  # Contesto di progetto, vincoli di scope, stack e comandi repo
├── AGENTS_METHOD.md                           # Protocollo operativo PowerShell 7 e regole di generazione
├── README.md                                  # Panoramica progetto, stack e guida avvio rapido
├── oas3.yaml                                  # Contratto API OpenAPI 3.0 (fonte di verità per DTO ed endpoint)
│
├── docs/
│   ├── architecture.md                        # Vista architetturale a livelli, state machine e flussi transazionali
│   ├── data-model.md                          # Modello concettuale/logico collezioni MongoDB e indici 2dsphere
│   ├── requirements.md                        # Requisiti estratti dal D1 (RF-01..06, 08..10, 12 e RNF-02..07)
│   ├── decisions/
│   │   ├── epiche-e-sprint.md                 # Metodo didattico SDD, ciclo artefatti, DoR e DoD
│   │   ├── piano-sprint-epiche-commit.md      # Roadmap operativa (6 Sprint, 19 Epiche, 104 Commit tracciati)
│   │   ├── stack-tecnologico.md               # ADR-001: scelte tecnologiche e tag motivazione TypeScript per D2
│   │   └── struttura-progetto.md              # ADR-002: questo documento (mappa dettagliata file e directory)
│   ├── deliverables/
│   │   └── D1-2026-V1.4_TrentoViva.md         # Baseline Requirements Engineering (D1)
│   └── slides/                                # Slide del corso (ignorate da Git via .gitignore)
│
├── specs/                                     # Cartella Specification-Driven Development (organizzata per dominio/epic)
│   ├── 01-esplorazione-pubblica/
│   │   ├── intent.md                          # Obiettivo, attori e vincoli ricerca spazi ed eventi (Guest)
│   │   ├── ep1-1-catalogo-spazi/
│   │   │   ├── spec.md                        # Contratti e AC per GET /api/v1/spaces
│   │   │   └── plan.md                        # Scomposizione task test-first
│   │   └── ep1-2-catalogo-eventi/
│   │       ├── spec.md                        # Contratti e AC per GET /api/v1/events
│   │       └── plan.md
│   ├── 02-identita-profilo-gdpr/
│   │   ├── intent.md                          # Autenticazione, 5 ruoli RBAC e diritto all'oblio GDPR
│   │   ├── ep2-1-auth-credenziali/
│   │   │   ├── spec.md
│   │   │   └── plan.md
│   │   ├── ep2-2-oauth-rbac/
│   │   │   ├── spec.md
│   │   │   └── plan.md
│   │   └── ep2-3-profilo-gdpr/
│   │       ├── spec.md
│   │       └── plan.md
│   ├── 03-gestione-validazione-spazi/
│   │   ├── intent.md                          # Ciclo vita locale sfitto (Proprietario -> Admin -> Pubblico)
│   │   ├── ep3-1-crud-locali-proprietario/
│   │   │   ├── spec.md
│   │   │   └── plan.md
│   │   └── ep3-2-validazione-admin/
│   │       ├── spec.md
│   │       └── plan.md
│   ├── 04-affitti-flash-contratti/
│   │   ├── intent.md                          # Prenotazioni 1-30gg, anti double-booking ACID, split-fee e OTP
│   │   ├── ep4-1-motore-prenotazioni/
│   │   │   ├── spec.md
│   │   │   └── plan.md
│   │   ├── ep4-2-pagamenti-split-fee/
│   │   │   ├── spec.md
│   │   │   └── plan.md
│   │   └── ep4-3-contratti-firma-otp/
│   │       ├── spec.md
│   │       └── plan.md
│   └── 05-popup-recensioni-analytics/
│       ├── intent.md                          # Pop-up store pubblici, preferiti, recensioni e cruscotto Comune
│       ├── ep5-1-pubblicazione-popup/
│       │   ├── spec.md
│       │   └── plan.md
│       ├── ep5-2-preferiti-raccomandazioni/
│       │   ├── spec.md
│       │   └── plan.md
│       ├── ep5-3-recensioni-bilaterali/
│       │   ├── spec.md
│       │   └── plan.md
│       └── ep5-4-cruscotto-comune/
│           ├── spec.md
│           └── plan.md
│
├── backend/                                   # Server REST API (Node.js + Express + TypeScript + Mongoose)
│   ├── eslint.config.mjs                      # Configurazione ESLint 9 flat con regole TypeScript strict
│   ├── jest.config.cjs                        # Configurazione Jest + ts-jest
│   ├── package.json                           # Dipendenze runtime/dev e script (dev, build, start, lint, test)
│   ├── tsconfig.json                          # Configurazione TypeScript strict (ES2022, CommonJS)
│   ├── uploads/                               # Storage locale temporaneo media caricati (ignorato in prod)
│   ├── templates/                             # Template HTML per generazione documenti ufficiali (RF-05)
│   │   ├── contracts/
│   │   │   └── flash-lease.html               # Modello contratto di locazione transitoria breve (1-30 gg)
│   │   └── documents/
│   │       └── booking-summary.html           # Ricevuta riepilogativa transazione e split-fee
│   ├── src/
│   │   ├── app.ts                             # Factory Express (helmet, cors, json, routes, Swagger, error handler)
│   │   ├── server.ts                          # Bootstrap processo HTTP e connessione MongoDB
│   │   ├── config/
│   │   │   ├── env.ts                         # Parsing e validazione tipizzata variabili d'ambiente
│   │   │   ├── database.ts                    # Connessione Mongoose, gestione Replica Set e indici
│   │   │   └── swagger.ts                     # Caricamento oas3.yaml e mount Swagger UI su /api-docs
│   │   ├── constants/
│   │   │   ├── roles.ts                       # Enum UserRole (CITIZEN, CREATOR, LANDLORD, ADMIN, PUBLIC_ENTITY)
│   │   │   ├── statuses.ts                    # State machine SpaceStatus, BookingStatus, PaymentStatus
│   │   │   └── fees.ts                        # Aliquote commissioni marketplace (CREATOR_MARKUP=0.10, LANDLORD_FEE=0.05)
│   │   ├── types/
│   │   │   └── express.d.ts                   # Estensione Request con payload utente autenticato (req.user)
│   │   ├── errors/
│   │   │   ├── ApiError.ts                    # Classe errore applicativo con HTTP status e codice dominio
│   │   │   └── errorCodes.ts                  # Catalogo codici errore standardizzati
│   │   ├── middlewares/
│   │   │   ├── authenticateJwt.ts             # Verifica Bearer JWT e popolamento req.user
│   │   │   ├── optionalJwt.ts                 # Autenticazione opzionale per rotte pubbliche/miste
│   │   │   ├── requireRole.ts                 # Guardia RBAC per ruoli autorizzati (403 Forbidden)
│   │   │   ├── validateRequest.ts             # Validazione body/query/params tramite schemi Zod
│   │   │   ├── uploadMedia.ts                 # Middleware Multer (max 5 foto, limite 2MB/file per AC-US02-02)
│   │   │   └── globalErrorHandler.ts          # Serializzazione uniforme ErrorResponse (RNF-04)
│   │   ├── models/                            # Schemi e modelli Mongoose tipizzati
│   │   │   ├── User.model.ts                  # Utente, ruolo, credenziali hash, Google ID, preferiti, flag GDPR
│   │   │   ├── Space.model.ts                 # Locale sfitto, GeoJSON Point (2dsphere), media embedded, tariffa, stato
│   │   │   ├── Booking.model.ts               # Prenotazione flash (1-30gg), importi split-fee, stato, finestra date
│   │   │   ├── Contract.model.ts              # Contratto generato, hash OTP, timestamp firma, riferimenti PDF
│   │   │   ├── Event.model.ts                 # Scheda pubblica Pop-Up Store collegata a Booking CONFIRMED
│   │   │   └── Review.model.ts                # Recensione bilaterale post-affitto (1-5 stelle, autore, destinatario)
│   │   ├── repositories/                      # Accesso dati e query geospaziali/transazionali isolate
│   │   │   ├── user.repository.ts
│   │   │   ├── space.repository.ts
│   │   │   ├── booking.repository.ts
│   │   │   ├── contract.repository.ts
│   │   │   ├── event.repository.ts
│   │   │   ├── review.repository.ts
│   │   │   └── analytics.repository.ts
│   │   ├── services/                          # Logica di business pura e testabile (RNF-03)
│   │   │   ├── auth.service.ts                # Registrazione, Argon2id/bcrypt, JWT, Google OAuth, reset password
│   │   │   ├── user.service.ts                # Gestione profilo e anonimizzazione GDPR (diritto all'oblio)
│   │   │   ├── space.service.ts               # Ricerca pubblica, CRUD Proprietario e validazione Admin
│   │   │   ├── booking.service.ts             # Controllo disponibilità, lock ACID anti double-booking, annullamenti
│   │   │   ├── feeCalculator.service.ts       # Calcolo deterministico split-fee (+10% Creatore, -5% Proprietario)
│   │   │   ├── payment.service.ts             # Gateway simulato PCI-DSS safe (solo status e receiptId)
│   │   │   ├── contract.service.ts            # Generazione HTML/PDF da template, invio e verifica firma OTP
│   │   │   ├── event.service.ts               # Pubblicazione pop-up store e filtri mappa/data odierna
│   │   │   ├── recommendation.service.ts      # Suggerimenti eventi personalizzati su categorie preferite
│   │   │   ├── review.service.ts              # Vincolo fine contratto (UC-07), unicità e ricalcolo rating medio
│   │   │   └── analytics.service.ts           # KPI aggregati e anonimizzati per Comune di Trento (RF-12)
│   │   ├── validators/                        # Schemi Zod per validazione input API
│   │   │   ├── auth.validator.ts
│   │   │   ├── user.validator.ts
│   │   │   ├── space.validator.ts
│   │   │   ├── booking.validator.ts
│   │   │   ├── event.validator.ts
│   │   │   └── review.validator.ts
│   │   ├── controllers/                       # Adapter HTTP <-> Service (nessuna logica di dominio)
│   │   │   ├── health.controller.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── user.controller.ts
│   │   │   ├── space.controller.ts
│   │   │   ├── adminSpace.controller.ts
│   │   │   ├── booking.controller.ts
│   │   │   ├── payment.controller.ts
│   │   │   ├── event.controller.ts
│   │   │   ├── review.controller.ts
│   │   │   └── analytics.controller.ts
│   │   ├── routes/                            # Definizione router Express (/api/v1/*)
│   │   │   ├── index.ts                       # Aggregatore rotte /api/v1
│   │   │   ├── health.routes.ts
│   │   │   ├── auth.routes.ts
│   │   │   ├── user.routes.ts
│   │   │   ├── space.routes.ts
│   │   │   ├── admin.routes.ts
│   │   │   ├── booking.routes.ts
│   │   │   ├── payment.routes.ts
│   │   │   ├── event.routes.ts
│   │   │   ├── review.routes.ts
│   │   │   └── municipality.routes.ts
│   │   └── scripts/
│   │       └── seed.ts                        # Popolamento dati demo reali su Trento (utenti, locali, eventi)
│   └── tests/                                 # Suite Jest (unitari, integrazione API, accettazione AC)
│       ├── helpers/
│       │   ├── dbTestHelper.ts                # Gestione MongoDB Memory Replica Set per test ACID
│       │   └── authTestHelper.ts              # Generazione token JWT di test per i 5 ruoli
│       ├── unit/
│       │   ├── feeCalculator.service.test.ts  # Verifica calcoli split-fee (RF-10)
│       │   ├── contractOtp.service.test.ts    # Verifica generazione/scadenza OTP (RF-05)
│       │   └── recommendation.service.test.ts # Verifica ranking consigli eventi (RF-06)
│       ├── integration/
│       │   ├── spaces.api.test.ts             # Test accettazione RF-03, RF-04 (US-02, US-05)
│       │   ├── auth.api.test.ts               # Test accettazione RF-01, RF-02 e GDPR
│       │   ├── bookings.concurrency.test.ts   # Test concorrenza anti double-booking (RNF-04)
│       │   ├── payments.api.test.ts           # Test gateway simulato e conformità PCI-DSS (RF-09, RNF-07)
│       │   ├── events.api.test.ts             # Test mappa, filtri data odierna e pop-up (RF-06, US-01)
│       │   ├── reviews.api.test.ts            # Test blocco pre-fine contratto e rating (RF-08, UC-07)
│       │   └── analytics.api.test.ts          # Test dashboard Comune e anonimizzazione GDPR (RF-12, US-06)
│       └── health.test.ts                     # Verifica Gate Sprint 0 (GET / e GET /health)
│
└── frontend/                                  # Single Page Application (Vue.js 3 + TypeScript + Pinia + SCSS)
    ├── index.html                             # Entry HTML con meta responsive e titolo Trento Viva
    ├── package.json                           # Dipendenze Vue 3, Pinia, Vue Router, Leaflet, Sass
    ├── tsconfig.json                          # Root TypeScript references
    ├── tsconfig.app.json                      # Configurazione TypeScript applicazione (@/* alias)
    ├── tsconfig.node.json                     # Configurazione TypeScript build Vite
    ├── vite.config.ts                         # Configurazione Vite + proxy /api e /health
    ├── public/
    │   └── favicon.svg                        # Icona vettoriale Trento Viva
    └── src/
        ├── main.ts                            # Bootstrap Vue 3, registrazione Pinia, Router e main.scss
        ├── App.vue                            # Componente radice con AppShell e ToastContainer
        ├── env.d.ts                           # Tipi ambiente Vite (ImportMetaEnv)
        ├── types/                             # Interfacce TypeScript allineate ai DTO di oas3.yaml
        │   ├── api.types.ts                   # ErrorResponse, PaginatedResponse, filtri query
        │   ├── auth.types.ts                  # UserRole, AuthUser, LoginPayload, RegisterPayload
        │   ├── space.types.ts                 # Space, SpaceStatus, SpaceCategory, AvailabilitySlot
        │   ├── booking.types.ts               # Booking, BookingStatus, FeeBreakdown, ContractSummary
        │   ├── event.types.ts                 # PopupEvent, EventCategory
        │   ├── review.types.ts                # Review, CreateReviewPayload
        │   └── analytics.types.ts             # MunicipalityDashboardKpi, ZoneHeatmapPoint
        ├── services/                          # Layer comunicazione HTTP verso backend /api/v1
        │   ├── httpClient.ts                  # Wrapper fetch tipizzato con Bearer token e gestione errori
        │   ├── auth.api.ts
        │   ├── users.api.ts
        │   ├── spaces.api.ts
        │   ├── admin.api.ts
        │   ├── bookings.api.ts
        │   ├── payments.api.ts
        │   ├── events.api.ts
        │   ├── reviews.api.ts
        │   └── analytics.api.ts
        ├── stores/                            # State management centralizzato (Pinia)
        │   ├── system.store.ts                # Stato connettività backend (/health)
        │   ├── auth.store.ts                  # Utente corrente, JWT, ruolo attivo, login/logout
        │   ├── spaces.store.ts                # Lista spazi, filtri mappa/elenco, spazio selezionato
        │   ├── events.store.ts                # Pop-up attivi, preferiti cittadino, consigliati
        │   ├── bookings.store.ts              # Flusso checkout, calcolo fee, firma OTP, storico
        │   └── toast.store.ts                 # Notifiche feedback utente (successo, errore, avviso)
        ├── router/
        │   ├── index.ts                       # Definizione rotte pubbliche e protette per i 5 ruoli
        │   └── guards.ts                      # Navigation guard auth e controllo ruoli RBAC
        ├── config/
        │   └── navigation.ts                  # Voci menu dinamiche per Guest, Citizen, Creator, Landlord, Admin, Comune
        ├── composables/                       # Logica reattiva riutilizzabile (Composition API)
        │   ├── useMapFilters.ts               # Sincronizzazione filtri tra mappa e lista (MU-Fig.1)
        │   └── useBookingSteps.ts             # Controllo vincolo UX <= 4 interazioni (RNF-02)
        ├── styles/                            # Architettura stili SCSS modulare
        │   ├── _variables.scss                # Palette Trento Viva, spaziature, raggi, ombre, breakpoint
        │   ├── _layouts.scss                  # Griglie responsive mobile-first e layout dashboard desktop
        │   ├── _components.scss               # Bottoni, card, badge di stato, modali, form control
        │   └── main.scss                      # Entry point globale SCSS
        ├── components/                        # Componenti UI riutilizzabili
        │   ├── layout/
        │   │   ├── AppShell.vue               # Header, navbar adattiva al ruolo, container e footer
        │   │   └── SidebarNav.vue             # Navigazione laterale per viste gestionali desktop
        │   ├── common/
        │   │   ├── StatusBadge.vue            # Pillola stato locale/prenotazione (FREE, PENDING, CONFIRMED)
        │   │   ├── StarRating.vue             # Visualizzazione e input valutazione 1-5 stelle (RF-08)
        │   │   ├── ConfirmModal.vue           # Finestra conferma azioni critiche (rifiuto, annullamento, GDPR)
        │   │   └── ToastContainer.vue         # Rendering notifiche globali da toast.store.ts
        │   ├── map/
        │   │   ├── TrentoMap.vue              # Mappa interattiva Leaflet centrata su Trento
        │   │   └── MapPreviewCard.vue         # Scheda anteprima al click sul pin (AC-US01-02)
        │   ├── forms/
        │   │   └── MediaDropzone.vue          # Drag & drop foto/planimetrie (max 5 foto, 2MB per AC-US02-02)
        │   └── booking/
        │       ├── AvailabilityCalendar.vue   # Calendario selezione 1-30 gg con date occupate bloccate
        │       └── OtpSignatureModal.vue      # Modale inserimento codice OTP per firma contratto (RF-05)
        └── views/                             # Pagine dell'applicazione organizzate per dominio/attore
            ├── HomeView.vue                   # Landing / entry point esplorazione rapida
            ├── explore/
            │   ├── ExploreMapView.vue         # Mappa interattiva con filtri rapidi (MU-Fig.1)
            │   ├── ExploreListView.vue        # Vista elenco spazi/eventi + sezione "Consigliati per te"
            │   ├── SpaceDetailView.vue        # Dettaglio locale sfitto, calendario, recensioni e CTA prenota
            │   └── EventDetailView.vue        # Dettaglio pop-up store attivo e pulsante salva preferito
            ├── auth/
            │   ├── LoginView.vue              # Login credenziali + pulsante Google OAuth
            │   ├── RegisterView.vue           # Registrazione con scelta ruolo (Cittadino/Creatore/Proprietario)
            │   └── ForgotPasswordView.vue     # Richiesta e conferma reset password
            ├── account/
            │   ├── AccountSettingsView.vue    # Modifica profilo ed eliminazione definitiva GDPR (RF-02)
            │   └── PublicProfileView.vue      # Profilo pubblico minimale e recensioni ricevute
            ├── citizen/
            │   └── SavedEventsView.vue        # Elenco eventi e pop-up salvati nei preferiti (RF-06)
            ├── creator/
            │   ├── BookingCheckoutView.vue    # Selezione date, riepilogo split-fee 10% e pagamento (MU-Fig.3)
            │   ├── CreatorBookingsView.vue    # Prenotazioni attive, download PDF contratto e gestione
            │   ├── ManagePopupEventView.vue   # Creazione/modifica scheda pubblica pop-up store (UC-10)
            │   └── LeaveReviewView.vue        # Rilascio recensione post-affitto (RF-08, UC-07)
            ├── landlord/
            │   ├── LandlordDashboardView.vue  # Riepilogo locali, occupazione e incassi netti
            │   ├── LandlordSpacesView.vue     # Gestione annunci (attivi, in validazione, sospesi)
            │   ├── AddSpaceView.vue           # Form inserimento nuovo locale sfitto (MU-Fig.2)
            │   ├── EditSpaceView.vue          # Modifica dati, foto e blocchi calendario manuale
            │   └── LandlordBookingsView.vue   # Storico affitti ricevuti, contratti e recensioni
            ├── admin/
            │   └── AdminSpaceValidationView.vue # Coda validazione tecnica locali con Approva/Rifiuta (UC-04)
            └── municipality/
                └── MunicipalityDashboardView.vue # Cruscotto in sola lettura KPI aggregati e export CSV (MU-Fig.4)
```

---

## 2. Convenzioni Architetturali e Regole di Posizionamento

1. **Separazione netta dei layer (RNF-03):**
   - `routes/` definisce solo path HTTP, middleware di sicurezza (`authenticateJwt`, `requireRole`) e validazione (`validateRequest`).
   - `controllers/` estrae parametri dalla `Request`, invoca un metodo del `service` e restituisce la `Response` tipizzata.
   - `services/` contiene tutta la logica di dominio (calcolo split-fee, controllo sovrapposizione date ACID, anonimizzazione GDPR, aggregazione KPI) senza dipendere da `express`.
   - `repositories/` e `models/` incapsulano le query Mongoose e gli indici MongoDB (`2dsphere`, vincoli univoci).
2. **Allineamento contrattuale (`oas3.yaml`):**
   - Ogni endpoint aggiunto in `backend/src/routes/` deve essere prima specificato in `oas3.yaml` e rispecchiato nelle interfacce in `frontend/src/types/`.
3. **Rispetto esclusioni di scope (`AGENTS.md`):**
   - Nessun file o cartella relativa a *Gamification/Check-in/Badge* (RF-07) o *Reportistica fiscale TARI/IMU* (RF-11) deve essere creata in questa fase.
