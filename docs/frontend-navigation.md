# Architettura di Navigazione & Design System Frontend — Trento Viva

Specifica tecnica per il refactoring della Single Page Application (`frontend/`, Vue 3 + TypeScript + Pinia + Vue Router + Bootstrap 5 / SCSS), allineata all'architettura di riferimento del progetto originale (`docs/other/06-frontend-navigation.md` e `frontend/src/styles/`).

---

## 1. Design System Grafico & Identità Visiva

### 1.1 Palette Cromatica e Tipografia (`frontend/src/styles/_variables.scss`)
- **Colore Primario (`$primary`):** `#3B6666` (Verde petrolio/salvia istituzionale)
- **Primario Dark / Hover (`$primary-dark`):** `#2C4E4E`
- **Colore Secondario (`$secondary`):** `#637070`
- **Stati Semantici:** `$success: #236B43`, `$warning: #9A6700`, `$danger: #B42318`
- **Sfondo Applicazione (`$body-bg`):** `#EEF2F2`
- **Testo Principale (`$body-color`):** `#1E2424`
- **Tipografia & Raggi:** `system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`, raggi arrotondati `0.75rem` (input/bottoni) e `1rem` (card).

### 1.2 Primitive UI & Componenti Visivi Riutilizzabili
- **Card standard (`.tv-card`):** superficie bianca `#FFFFFF`, `border: 0`, `border-radius: 1rem`, `box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05)`.
- **Filtri rapidi a pillola (`.tv-pill-filter`):** `border-radius: 9999px`, bordo `#d0d7d7`, stato attivo/hover con sfondo `$primary` e testo `#FFFFFF`.
- **Brand Mark (`LogoTrentoViva.vue`):** simbolo esagonale SVG con spezzata alpina stilizzata e wordmark `TRENTO VIVA`, disponibile nelle varianti `dark` (`#3B6666`, su header chiaro) e `light` (`#FFFFFF`, su drawer mobile verde).
- **Mappa Interattiva (`TrentoMap.vue` & `MapPreviewCard.vue`):**
  - Contenitore a tutta altezza `.tv-map-shell` (`calc(100vh - 58px)` su desktop, `calc(100vh - 118px)` su mobile) con barra filtri flottante superiore (`.tv-map-overlay-top`) e card anteprima flottante inferiore (`.tv-map-preview-card`).
  - Pin circolari `36x36px` con bordo bianco `3px` e ombra: `#FF5722` (`bi-stars`) per Eventi / Pop-Up Store, `#37474F` (`bi-shop-window`) per Locali commercialmente sfitti.

---

## 2. Principi Architetturali della Navigazione (`AppShell.vue`)

1. **Shell Persistente Unica (`AppShell.vue`):**
   Tutte le viste pubbliche e autenticate renderizzano all'interno di un'unica shell persistente montata a livello applicativo (`App.vue`), evitando di smontare barre di navigazione e centro notifiche durante i cambi pagina. Solo le route di autenticazione a schermo intero (`/login`, `/register`, `/forgot-password`) vengono renderizzate fuori da `AppShell`.

2. **Sorgente Dichiarativa Centralizzata (`frontend/src/config/navigation.ts`):**
   Un'unica funzione pura `getNavigationSections(isAuthenticated, hasRole)` alimenta simultaneamente quattro superfici di navigazione:
   - **Desktop Top Header (`58px`, sticky, bianco con ombra):** mostra il logo `LogoTrentoViva` a sinistra, i pulsanti delle macro-sezioni (`NavSection`) al centro, e a destra il centro notifiche (`NotificationCenter`) insieme al dropdown utente (`Profilo & Ruoli` -> `/profile`, badge dei ruoli attivi e `Esci`).
   - **Desktop Contextual Sidebar (`260px`, sticky `top: 58px`, sfondo `$primary` `#3B6666`):** viene renderizzata **solo quando la macro-sezione attiva contiene più di una sotto-pagina** (`activeSection.items.length > 1`). Le macro-sezioni a singolo hub (`I miei Affitti`, `Validazione`, `Cruscotto`) espandono il contenuto principale a tutta larghezza senza sidebar ridondanti.
   - **Mobile Bottom Tab Bar (`< 992px`, fissa in basso):** espone le medesime macro-sezioni di primo livello con icona + etichetta compatta.
   - **Mobile Burger Drawer (`< 992px`):** pannello laterale verde (`#3B6666`) controllato da stato reattivo Vue (`mobileDrawerOpen`), chiuso automaticamente al cambio rotta, con albero completo di sezioni, sotto-voci e azioni account.

3. **Hub Primari vs. Catene Secondarie (`matchPrefixes`):**
   Le viste di dettaglio (`/spaces/:id`, `/events/:id`, `/users/:id/public`) e i flussi operativi secondari (`/landlord/spaces/:id/edit`, `/creator/bookings/:id/...`) mantengono evidenziata la macro-sezione e la sotto-voce genitore tramite `matchPrefixes`, preservando l'orientamento spaziale dell'utente.

---

## 3. Matrice di Navigazione per Attore / Ruolo

| Attore / Ruolo | Top Header & Bottom Bar Mobile | Menu Utente Destro | Sidebar Contestuale Verde (`items.length > 1`) | Route Secondarie (`matchPrefixes`) |
| :--- | :--- | :--- | :--- | :--- |
| **Ospite** (`!isAuthenticated`) | 1. **Mappa** (`/`)<br>2. **Elenco** (`/explore`)<br>3. **Accedi** (`/login`)<br>4. **Registrati** (`/register`) | Shortcut *Accedi* su mobile | *Nessuna* | `/spaces/:id`, `/events/:id`, `/users/:id/public` |
| **Utente Operativo** (`CITIZEN` / `CREATOR` / `LANDLORD`) | 1. **Esplora** (`/`)<br>2. **I miei Affitti** (`/creator/bookings` o `/profile#roles`)<br>3. **I miei Locali** (`/landlord` o `/profile#roles`) | • `NotificationCenter`<br>• `Profilo & Ruoli` (`/profile`)<br>• `Esci` | • **Esplora:** `Mappa Trento` (`/`), `Elenco Catalogo` (`/explore`), `Eventi Salvati` (`/saved`)<br>• **I miei Locali** *(se `LANDLORD`)*: `Panoramica` (`/landlord`), `Elenco Locali` (`/landlord/spaces`), `Aggiungi Locale` (`/landlord/spaces/new`), `Prenotazioni` (`/landlord/bookings`), `Report Fiscale` (`/landlord/tax-report`) | • **Esplora:** `/spaces/:id`, `/events/:id`, `/users/:id/public`<br>• **I miei Affitti:** `/creator/bookings/:id/checkout`, `/creator/bookings/:id/event`, `/creator/bookings/:id/review`<br>• **I miei Locali:** `/landlord/spaces/:id/edit` |
| **Amministratore** (`ADMIN`) | 1. **Validazione** (`/admin/validation`)<br>2. **Esplora** (`/`) | • `NotificationCenter`<br>• `Profilo & Ruoli` (`/profile`)<br>• `Esci` | • **Esplora:** `Mappa Trento` (`/`), `Elenco Catalogo` (`/explore`) | `/spaces/:id`, `/events/:id`, `/users/:id/public` |
| **Ente Pubblico** (`PUBLIC_ENTITY`) | 1. **Cruscotto** (`/municipality/dashboard`)<br>2. **Esplora** (`/`) | • `NotificationCenter`<br>• `Profilo & Ruoli` (`/profile`)<br>• `Esci` | • **Esplora:** `Mappa Trento` (`/`), `Elenco Catalogo` (`/explore`) | `/spaces/:id`, `/events/:id`, `/users/:id/public` |

> **Compatibilità Retroattiva Route:** Per garantire continuità con i link e i test automatizzati degli Sprint 1–3, vengono mantenuti alias/redirect trasparenti per `/explore/list` -> `/explore`, `/account` -> `/profile`, `/landlord/dashboard` -> `/landlord` e `/admin/spaces` -> `/admin/validation`.

---

## 4. Diagramma Gerarchico di Navigazione

```mermaid
flowchart TD
    classDef shell fill:#3B6666,stroke:#2C4E4E,color:#ffffff,font-weight:bold
    classDef macro fill:#e6f0f0,stroke:#3B6666,color:#1E2424,font-weight:bold
    classDef hub fill:#ffffff,stroke:#3B6666,color:#1E2424
    classDef chain fill:#f8fafc,stroke:#94a3b8,color:#334155
    classDef auth fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef guard fill:#e0e7ff,stroke:#4f46e5,color:#1e1b4b,font-weight:bold

    Entry([App Entry / URL]):::guard --> Shell{AppShell Persistente<br/>Header 58px + Notifiche & User Dropdown + Sidebar 260px<br/>Mobile: Bottom Tab Bar + Burger Drawer}:::shell

    subgraph AuthFull [Full-Screen Auth - Fuori AppShell]
        Login["/login — Accedi"]:::auth
        Reg["/register — Registrati"]:::auth
        Forgot["/forgot-password — Recupero"]:::auth
        Login <--> Reg
        Login --> Forgot
    end

    Shell -.->|Ospite clicca Accedi / Registrati| Login
    Login -->|JWT OK| RoleCheck{Ruolo Utente?}:::guard

    Shell -->|Menu Utente in alto a destra| ProfileHub["/profile — Account, Attivazione Ruoli & GDPR"]:::hub

    RoleCheck -->|ADMIN| AdminSec["1. Validazione (No Sidebar)"]:::macro
    AdminSec --> AdminHub["/admin/validation"]:::hub

    RoleCheck -->|PUBLIC_ENTITY| MunSec["1. Cruscotto (No Sidebar)"]:::macro
    MunSec --> MunHub["/municipality/dashboard"]:::hub

    RoleCheck -->|USER| SecExplore["1. Esplora<br/>(Sidebar: 3 voci)"]:::macro
    RoleCheck -->|USER| SecCreator["2. I miei Affitti<br/>(No Sidebar)"]:::macro
    RoleCheck -->|USER| SecLandlord["3. I miei Locali<br/>(Sidebar: 5 voci se LANDLORD)"]:::macro

    subgraph ExploreGroup [Macro-Sezione: Esplora]
        MapHub["/ — Mappa Trento (Hub)"]:::hub
        ListHub["/explore — Elenco Catalogo (Hub)"]:::hub
        SavedHub["/saved — Eventi Salvati (Hub)"]:::hub

        SpaceDet["/spaces/:id — Dettaglio Locale"]:::chain
        EventDet["/events/:id — Dettaglio Evento"]:::chain
        UserPub["/users/:id/public — Profilo Pubblico"]:::chain

        SecExplore --> MapHub
        SecExplore --> ListHub
        SecExplore --> SavedHub

        MapHub --> SpaceDet
        MapHub --> EventDet
        ListHub --> SpaceDet
        ListHub --> EventDet
        SavedHub --> EventDet
        SpaceDet --> UserPub
        EventDet --> UserPub
    end

    subgraph CreatorGroup [Macro-Sezione: I miei Affitti]
        CreatorHub["/creator/bookings — Prenotazioni Flash (Sprint 4)"]:::hub
        SecCreator -->|CREATOR attivo| CreatorHub
        SecCreator -.->|Ruolo non attivo| ProfileHub
    end

    subgraph LandlordGroup [Macro-Sezione: I miei Locali]
        LandDash["/landlord — Panoramica (Hub)"]:::hub
        LandSpaces["/landlord/spaces — Elenco Locali (Hub)"]:::hub
        LandNew["/landlord/spaces/new — Aggiungi Locale (Hub)"]:::hub
        LandEdit["/landlord/spaces/:id/edit — Modifica Locale"]:::chain
        LandBook["/landlord/bookings — Prenotazioni (Sprint 4)"]:::hub
        LandTax["/landlord/tax-report — Report Fiscale (Sprint 5)"]:::hub

        SecLandlord -->|LANDLORD attivo| LandDash
        SecLandlord --> LandSpaces
        SecLandlord --> LandNew
        SecLandlord --> LandBook
        SecLandlord --> LandTax
        SecLandlord -.->|Ruolo non attivo| ProfileHub
        LandSpaces --> LandEdit
    end
```
