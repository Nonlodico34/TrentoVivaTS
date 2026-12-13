# Specifica Tecnica — Epica 4.2: Gateway Pagamenti Simulato & Motore Split-Fee

## 1. Motore Split-Fee Exact-Decimal (RF-10, AC-US03-02, AC-US03-05)
Dato `dailyRateEur` e `durationDays` (1–30 giorni inclusi):
- `baseRentEur = round2(dailyRateEur * durationDays)`
- `creatorFeeEur = round2(baseRentEur * 0.10)` (+10% ricarico a carico del Creatore)
- `landlordFeeEur = round2(baseRentEur * 0.05)` (-5% trattenuta piattaforma a carico del Proprietario)
- `totalChargedToCreatorEur = round2(baseRentEur + creatorFeeEur)`
- `netPayoutToLandlordEur = round2(baseRentEur - landlordFeeEur)`
- `platformRevenueEur = round2(creatorFeeEur + landlordFeeEur)`

Tutte le operazioni aritmetiche operano in centesimi interi (`Math.round(eur * 100)`) per evitare imprecisioni IEEE-754 floating-point.

## 2. Sicurezza Pagamenti & Checkout Simulato (RF-09, RNF-07, UC-05)
- **Nessun dato finanziario reale (`RNF-07`):** il payload di `POST /api/v1/payments/checkout` rifiuta qualsiasi campo carta (`cardNumber`, `pan`, `cvv`, `cvc`, `expiryDate`, `iban`) con `400 VALIDATION_ERROR` e non persiste mai numeri di carta o credenziali bancarie nel database.
- **Prerequisito accettazione contratto (`AC-US03-03`, `AC-US03-04`):**
  - La prenotazione deve trovarsi in stato `PENDING_PAYMENT` (ossia dopo l'accettazione del contratto simulato; in attesa di accettazione `PENDING_SIGNATURE` restituisce `409 CONFLICT`).
  - Solo il Creatore titolare (`booking.creatorId === authUser.userId`) può avviare il checkout (`403 FORBIDDEN` altrimenti).
- **Simulazione esiti Gateway (`PAID`, `FAILED`, `TIMEOUT`):**
  - `PAID`: genera `receiptId` univoco (`RCPT-...`), verifica atomicamente nella transazione ACID Mongoose che le date siano ancora libere (`assertSpaceAvailabilityForConfirmation`), aggiorna `booking.status = CONFIRMED` e `payment.status = PAID`.
  - `FAILED` / `TIMEOUT`: registra la transazione con l'esito negativo, mantiene `booking.status = PENDING_PAYMENT` (non confermata) e restituisce `402` / `409` (`PAYMENT_FAILED`) consentendo al Creatore di ritentare.
  - **Conflitto sopravvenuto (`UC-05` Eccezione 4):** se durante il checkout simulato le date risultano nel frattempo occupate da una prenotazione concorrente o da un blocco del Proprietario, il sistema annulla gli effetti del pagamento simulato (`PaymentTransaction.status = REFUNDED`, `booking.payment.status = REFUNDED`), lascia la prenotazione **non confermata** (`PENDING_PAYMENT`) e restituisce `409 DOUBLE_BOOKING`.
- **Idempotenza:** se la prenotazione è già `CONFIRMED` con `payment.status === PAID` (o la stessa `idempotencyKey` è già andata a buon fine), restituisce `200 OK` con il medesimo `receiptId` senza addebiti duplicati.
