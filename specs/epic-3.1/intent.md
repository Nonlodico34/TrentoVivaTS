# Intent — Epica 3.1: Inserimento & Gestione Locali (Proprietario)

- **Sprint:** Sprint 3 — Ciclo di Vita dei Locali (Proprietario) & Validazione (Admin)
- **Epica:** 3.1 — Inserimento & Gestione Locali (Proprietario) (`RF-03`, `UC-03`, `US-02`, `MU-Fig.2`)
- **Stato:** Approvato

---

## 1. Obiettivo di Dominio

Consentire agli utenti autenticati con ruolo `LANDLORD` (Proprietario) di gestire l'intero ciclo di vita dei propri locali commerciali sfitti nel Comune di Trento:
1. Inserimento di un nuovo locale con dati descrittivi, categoria commerciale, indirizzo, coordinate geografiche (`GeoJSON Point`), superficie (`areaSqm`), tariffa giornaliera (`dailyRateEur`), dotazioni e finestre iniziali di indisponibilità a calendario, impostando automaticamente lo stato iniziale a `PENDING_VALIDATION` affinché non sia visibile sulla mappa pubblica dei Creatori prima della verifica tecnica (`AC-US02-01`, `AC-US02-03`).
2. Caricamento e rimozione di allegati multimediali e tecnici (`PHOTO`, `FLOORPLAN`, `TECHNICAL_DOC`) con validazione su formato e dimensione (`<= 2MB`, massimo 5 file per tipologia) e **accesso riservato** ai documenti tecnici e planimetrie riservate (accessibili esclusivamente al Proprietario titolare e all'Amministratore, mai esposti ai Creatori o ai Guest, `AC-US02-02`).
3. Modifica dei dati dell'annuncio (con rientro automatico in `PENDING_VALIDATION` se il locale era stato precedentemente `REJECTED`), sospensione temporanea (`FREE -> SUSPENDED`), riattivazione (`SUSPENDED -> FREE`) ed eliminazione logica (`soft-delete`), garantendo che **nessuna operazione comprometta prenotazioni già `CONFIRMED` o `ACTIVE`** (`UC-03` Estensioni 1–4).
4. Gestione puntuale delle finestre di indisponibilità manuale a calendario (`unavailablePeriods`), impedendo sovrapposizioni con prenotazioni già confermate.
