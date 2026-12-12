# Specifica dei Requisiti di Sistema — Trento Viva

- **Versione:** 1.6 (Allineata a `D1-2026-V1.6_TrentoViva.md` e `AGENTS.md`)
- **Fonte primaria:** `docs/deliverables/D1-2026-V1.6_TrentoViva.md`
- **Perimetro attivo:** `RF-01`, `RF-02`, `RF-03`, `RF-04`, `RF-05`, `RF-06`, `RF-08`, `RF-09`, `RF-10`, `RF-11`, `RF-12` e `RNF-02`–`RNF-07` (escluso per ora **RF-07** Gamification / check-in QR / badge).

---

## 1. Attori e Ruoli RBAC (`UserRole`)

| Ruolo Sistema | Attore di Dominio | Permessi Principali |
| :--- | :--- | :--- |
| `GUEST` (non autenticato) | Visitatore / Turista / Cittadino | Esplorazione mappa interattiva di Trento e consultazione eventi/pop-up attivi in sola lettura |
| `CITIZEN` | Cittadino / Studente registrato | Funzionalità base, salvataggio preferiti, consigli personalizzati, profilo GDPR |
| `CREATOR` | Creatore / Artigiano / Startup / Associazione | Ricerca locali sfitti (`FREE`), affitti flash (1–30 giorni), checkout split-fee, contratto simulato, pubblicazione pop-up store, recensioni |
| `LANDLORD` | Proprietario di immobili commerciali sfitti | Inserimento locali sfitti con foto/planimetrie/documenti tecnici, gestione calendario, storico affitti, download ricevuta/resoconto fiscale annuale (730 / TARI-IMU), recensioni |
| `ADMIN` | Amministratore piattaforma Trento Viva | Moderazione e validazione tecnica annunci locali (`PENDING_VALIDATION` -> `FREE` / `REJECTED` con motivazione) |
| `PUBLIC_ENTITY` | Ente Pubblico (Comune di Trento) | Consultazione cruscotto analitico anonimizzato in sola lettura (KPI locali riattivati, densità pop-up, andamento temporale, export aggregato) |

---

## 2. Requisiti Funzionali in Perimetro

| ID | Titolo | Descrizione Sintetica | Attori |
| :--- | :--- | :--- | :--- |
| **RF-01** | Accesso al sistema e gestione dei ruoli | Login credenziali e Google OAuth2, ruoli cumulabili `CREATOR`/`LANDLORD` senza perdere funzioni base, accesso Guest alla mappa eventi | Tutti |
| **RF-02** | Registrazione e gestione del profilo | Registrazione con e-mail univoca, consultazione/modifica profilo, recupero password via e-mail, cancellazione account GDPR | Autenticati |
| **RF-03** | Inserimento e gestione dei locali | Caricamento locale (foto, planimetrie, doc. tecnica, tariffa, disponibilità) in stato `PENDING_VALIDATION`, validazione/rifiuto motivato Admin, notifiche e gestione CRUD/sospensione | `LANDLORD`, `ADMIN` |
| **RF-04** | Ricerca e consultazione degli spazi | Ricerca locali sfitti disponibili con filtri (metratura, prezzo, categoria) e mappa interattiva, dettagli, calendario e recensioni | `CREATOR` |
| **RF-05** | Gestione prenotazioni, contratti e pop-up | Affitto flash 1–30 giorni, contratto simulato accettato prima del pagamento, blocco sovrapposizioni, pubblicazione e aggiornamento scheda pop-up | `CREATOR`, `LANDLORD` |
| **RF-06** | Consultazione eventi e pop-up | Mappa interattiva pop-up ed eventi attivi a Trento, filtro data odierna, preferiti e consigli personalizzati | `GUEST`, `CITIZEN` |
| **RF-08** | Sistema di recensioni | Recensioni reciproche (voto 1–5 + commento) solo dopo la fine del contratto di affitto; aggiornamento media valutazioni sul profilo | `CREATOR`, `LANDLORD` |
| **RF-09** | Gestione delle Transazioni | Simulazione pagamento digitale senza transazioni reali né salvataggio dati carta; conferma prenotazione solo a pagamento riuscito e contratto accettato | `CREATOR` |
| **RF-10** | Commissioni di piattaforma (Split Fee) | Calcolo deterministico: **+10%** ricarico a carico del Creatore e **-5%** trattenuta sul compenso del Proprietario, con quota piattaforma separata | Sistema |
| **RF-11** | Ricevuta / Resoconto fiscale annuale (730 & TARI/IMU) | Generazione e download dal profilo Proprietario (per anno selezionato) del riepilogo contratti conclusi, corrispettivi e giorni effettivi di occupazione per commercialista / Modello 730 / sgravi comunali (`UC-08`) | `LANDLORD` |
| **RF-12** | Cruscotto per l'Amministrazione Pubblica | Dashboard anonimizzata in sola lettura (`UC-09`, `US-06` parziale senza heatmap check-in `AC-US06-02`): locali riattivati, indice occupazione, densità pop-up, andamento temporale ed export aggregato | `PUBLIC_ENTITY` |

---

## 3. Requisiti Non Funzionali (`RNF-02` – `RNF-07`)

- **RNF-02 (Usabilità e accessibilità):** Fruibilità mobile e desktop, interazioni intuitive senza formazione specifica.
- **RNF-03 (Manutenibilità):** Architettura modulare a livelli (`routes -> controllers -> services -> repositories -> models`), regole isolabili (split-fee).
- **RNF-04 (Affidabilità e integrità dei dati):** Prevenzione atomica delle prenotazioni sovrapposte (transazioni Mongoose Replica Set) e rollback su interruzione transazione.
- **RNF-05 (Sicurezza e privacy):** Protezione credenziali, RBAC rigoroso, GDPR e aggregazione anonima per l'Ente Pubblico.
- **RNF-06 (Efficienza):** Tempi di risposta rapidi su mappa interattiva (`2dsphere`) e cataloghi.
- **RNF-07 (Sicurezza dei pagamenti):** Nessun dato completo di carte di pagamento transitato o conservato nel sistema.