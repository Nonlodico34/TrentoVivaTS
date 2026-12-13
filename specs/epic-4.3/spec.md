# Specifica Tecnica — Epica 4.3: Generazione Contratti HTML/PDF & Accettazione Simulata

## 1. Ciclo di Vita del Contratto Simulato (RF-05, UC-05 Estensione 1, AC-US03-03..04)
- **Generazione e Consultazione (`GET /api/v1/bookings/:id/contract`):**
  - Generazione idempotente di un record `Contract` (`contractNumber: TV-CTR-YYYY-<suffix>`, `renderedHtml`) contenente i dati identificativi di Creatore e Proprietario, indirizzo e descrizione del locale, date di inizio/fine, durata inclusiva (1–30 giorni), importi split-fee (`baseRentEur`, `creatorFeeEur`, `totalChargedToCreatorEur`, `netPayoutToLandlordEur`) e la clausola di contratto simulato a scopo prototipale.
  - Consultabile esclusivamente dal Creatore titolare, dal Proprietario del locale o da un Amministratore (`403 FORBIDDEN` per utenti terzi).
- **Accettazione o Rifiuto (`POST /api/v1/bookings/:id/accept`):**
  - Riservato al solo Creatore titolare (`booking.creatorId === authUser.userId`).
  - Se `accepted === true`:
    - Richiede `booking.status === PENDING_SIGNATURE`.
    - Verifica che le date siano ancora disponibili; imposta `contract.isSigned = true`, `signedAt`, `signerIp` e aggiorna `booking.status = PENDING_PAYMENT`.
    - La prenotazione resta **non confermata** fino al completamento positivo del pagamento (`POST /api/v1/payments/checkout`).
  - Se `accepted === false`:
    - Registra il rifiuto del contratto da parte del Creatore, imposta `booking.status = CANCELLED` e libera immediatamente le date (`AC-US03-04`).
- **Download Contratto e Ricevuta (`HTML` / `PDF`):**
  - `GET /api/v1/bookings/:id/contract/download?format=pdf|html`: genera lo stream scaricabile del contratto simulato (`application/pdf` di default, `text/html` se richiesto).
  - `GET /api/v1/bookings/:id/receipt/download?format=pdf|html`: genera lo stream scaricabile della ricevuta di pagamento con `receiptId`, importo addebitato al Creatore e quota piattaforma; consentito solo quando `payment.status === PAID` (`409 CONFLICT` altrimenti).
