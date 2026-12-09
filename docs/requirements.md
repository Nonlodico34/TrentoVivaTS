# Specifica dei Requisiti di Sistema — Trento Viva

- **Versione:** 1.0 (Sprint 0 Baseline)
- **Fonte primaria:** `docs/deliverables/D1-2026-V1.4_TrentoViva.md`
- **Vincoli di scope (`AGENTS.md`):** Esclusi dal perimetro attivo **RF-07** (Gamification / check-in QR / badge) e **RF-11** (Reportistica sgravi fiscali TARI/IMU).

---

## 1. Attori e Ruoli RBAC (`UserRole`)

| Ruolo Sistema | Attore di Dominio | Permessi Principali |
| :--- | :--- | :--- |
| `GUEST` (non autenticato) | Visitatore / Turista / Cittadino | Esplorazione mappa interattiva di Trento, ricerca locali sfitti `FREE` ed eventi pop-up attivi |
| `CITIZEN` | Cittadino residente o visitatore registrato | Salvataggio eventi/pop-up nei preferiti, ricezione suggerimenti personalizzati, gestione profilo GDPR |
| `CREATOR` | Creatore / Artigiano / Startup / Associazione | Prenotazione affitti flash (1–30 giorni), checkout split-fee, firma contratto OTP, pubblicazione pop-up store, recensioni |
| `LANDLORD` | Proprietario di immobili commerciali sfitti | Inserimento locali sfitti con media/planimetrie, gestione calendario, approvazione/storico affitti, recensioni |
| `ADMIN` | Amministratore piattaforma Trento Viva | Moderazione e validazione tecnica annunci locali (`PENDING_VALIDATION` -> `FREE` / `REJECTED`) |
| `PUBLIC_ENTITY` | Ente Pubblico (Comune di Trento) | Consultazione cruscotto analitico anonimizzato in sola lettura (KPI rigenerazione urbana, densità zone) |

---

## 2. Requisiti Funzionali in Perimetro (MVP)

| ID | Titolo | Descrizione Sintetica | Attori |
| :--- | :--- | :--- | :--- |
| **RF-01** | Registrazione, Autenticazione e RBAC | Registrazione con selezione ruolo, login credenziali e OAuth2 Google, recupero password, controllo accessi basato su ruolo | Tutti |
| **RF-02** | Gestione Profilo e Diritto all'Oblio | Consultazione/modifica dati profilo e cancellazione account con anonimizzazione dati storici vincolati da contratti (`RNF-05`) | Autenticati |
| **RF-03** | Gestione e Validazione Locali Sfitti | Inserimento locale con coordinate, metratura, tariffa e max 5 foto (<= 2MB); coda di validazione tecnica Admin prima della pubblicazione | `LANDLORD`, `ADMIN` |
| **RF-04** | Ricerca e Mappa Locali Sfitti | Consultazione su mappa e lista dei soli locali validati (`FREE`) con filtri per prezzo, metratura, categoria e raggio geografico | `GUEST`, Tutti |
| **RF-05** | Prenotazione Affitti Flash e Firma OTP | Prenotazione continua da **1 a 30 giorni**, blocco atomico disponibilità, generazione contratto transitorio e firma elettronica via codice OTP monouso | `CREATOR`, `LANDLORD` |
| **RF-06** | Esplorazione Pop-Up Store, Preferiti e Consigli | Pubblicazione scheda evento/pop-up per prenotazioni `CONFIRMED`, mappa eventi attivi/odierni, salvataggio preferiti e suggerimenti per categoria | `GUEST`, `CITIZEN`, `CREATOR` |
| **RF-08** | Recensioni Bilaterali Post-Affitto | Rilascio valutazione (1–5 stelle + commento) solo dopo il termine della locazione, una per autore per prenotazione | `CREATOR`, `LANDLORD` |
| **RF-09** | Gateway Pagamenti Simulato PCI-Safe | Elaborazione pagamento simulato (`PAID`, `FAILED`, `TIMEOUT`) memorizzando esclusivamente esito e `receiptId`, senza dati carta (`RNF-07`) | `CREATOR` |
| **RF-10** | Calcolo Commissioni Split-Fee | Applicazione deterministica del modello commissionale: **+10%** fee di servizio a carico del Creatore e **-5%** trattenuta a carico del Proprietario | Sistema |
| **RF-12** | Cruscotto Analitico Comune di Trento | Visualizzazione in sola lettura di KPI aggregati e anonimizzati (locali riattivati, densità per via/quartiere, export CSV aggregato) | `PUBLIC_ENTITY` |

---

## 3. Requisiti Non Funzionali (RNF)

- **RNF-02 (Usabilità & Responsive Design):** Interfaccia mobile-first e desktop; flusso di prenotazione completabile in **<= 4 interazioni** dalla scheda del locale.
- **RNF-03 (Manutenibilità & Testabilità):** Architettura a livelli (`routes -> controllers -> services -> repositories -> models`), TypeScript `strict`, suite Jest con tracciabilità sugli Acceptance Criteria (`AC-*`).
- **RNF-04 (Affidabilità & Integrità ACID):** Prevenzione assoluta del *double booking* tramite transazioni multi-documento Mongoose su Replica Set e serializzazione uniforme degli errori (`ErrorResponse`).
- **RNF-05 (Sicurezza & GDPR):** Password hashate, JWT con verifica ruolo, *Privacy by Design* sui profili pubblici, anonimizzazione su cancellazione account e assenza di PII negli analytics comunali.
- **RNF-06 (Prestazioni Mappa):** Risposta delle query geospaziali (`2dsphere`) e rendering iniziale mappa inferiore a **2 secondi**.
- **RNF-07 (Sicurezza Pagamenti):** Nessun numero di carta di credito, CVV o dato PAN transita o viene persistito sul backend Trento Viva.
