# Intent — Epica 4.1: Motore Prenotazioni & Prevenzione Double Booking (ACID)

- **Sprint:** Sprint 4 — Affitti Flash, Pagamenti Split-Fee & Contratti Simulati
- **Requisiti collegati:** `RF-05`, `RF-10` (anteprima importi), `UC-05`, `US-03` (`AC-US03-01`, `AC-US03-06`), `RNF-04`
- **Attori coinvolti:** Creatore (`CREATOR`), Proprietario (`LANDLORD`), Amministratore (`ADMIN` in lettura di verifica)

## Obiettivo
Consentire ai Creatori autenticati di avviare una richiesta di prenotazione per un locale commerciale sfitto approvato (`FREE`) per una durata compresa tra **1 e 30 giorni inclusi**, garantendo:
1. Verifica rigorosa delle date disponibili rispetto sia alle prenotazioni confermate/attive sia alle finestre di indisponibilità manuale impostate dal Proprietario.
2. Protezione atomica contro race condition e prenotazioni concorrenti sovrapposte (`RNF-04`, `AC-US03-06`) mediante transazioni Mongoose su Replica Set e serializzazione su risorsa condivisa (`Space`).
3. Creazione della richiesta in stato iniziale non confermato (`PENDING_SIGNATURE`), con applicazione delle politiche di annullamento e vista dedicata delle prenotazioni ricevute per il Proprietario (`GET /api/v1/landlord/bookings`).
