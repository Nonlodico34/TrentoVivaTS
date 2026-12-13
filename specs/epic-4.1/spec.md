# Specifica Tecnica — Epica 4.1: Prenotazioni Affitto Flash (1–30 Giorni) & Anti Double-Booking

## 1. Regole di Dominio e Vincoli (RF-05, UC-05, RNF-04)
- **Intervallo date:** `startDate` e `endDate` in formato ISO `YYYY-MM-DD`, normalizzate a `00:00:00.000Z`.
- **Calcolo durata inclusiva:** `durationDays = Math.round((endDate - startDate) / 86_400_000) + 1`.
  - Deve valere `1 <= durationDays <= 30` (`MIN_BOOKING_DAYS = 1`, `MAX_BOOKING_DAYS = 30`).
  - `startDate` non può essere anteriore alla data odierna UTC (`400 VALIDATION_ERROR`).
- **Idoneità locale e ruolo:**
  - Solo utenti con ruolo `CREATOR` possono inviare richieste (`POST /api/v1/bookings`).
  - Il locale deve esistere, non essere eliminato (`isDeleted === false`) ed essere pubblicato (`status === FREE`).
  - Un utente con ruoli cumulabili (`CREATOR` + `LANDLORD`) non può prenotare un proprio locale (`403 FORBIDDEN`).
- **Prevenzione Double-Booking (`AC-US03-01`, `AC-US03-06`, `RNF-04`):**
  - Due intervalli `[s1, e1]` e `[s2, e2]` si sovrappongono se e solo se `s1 <= e2 && e1 >= s2` (estremi inclusi).
  - La richiesta è rifiutata con `409 DOUBLE_BOOKING` se l'intervallo si sovrappone a:
    - una finestra `unavailablePeriods` del locale;
    - una prenotazione esistente sul locale in stato `CONFIRMED` o `ACTIVE`;
    - una richiesta `PENDING_SIGNATURE` / `PENDING_PAYMENT` creata da un altro Creatore negli ultimi 15 minuti (finestra di riserva checkout) oppure una richiesta concorrente eseguita nella stessa transazione.
  - L'operazione esegue una transazione ACID Mongoose con incremento atomico della versione (`__v`) sul documento `Space` condiviso per serializzare richieste simultanee e impedire conferme o prenotazioni incompatibili.
- **Stato iniziale & Politiche di Annullamento:**
  - La prenotazione viene salvata in stato `PENDING_SIGNATURE` con `payment.status = PENDING` (non ancora confermata).
  - `POST /api/v1/bookings/:id/cancel` consente al Creatore titolare (o al Proprietario del locale) di annullare:
    - richieste `PENDING_SIGNATURE` / `PENDING_PAYMENT` in qualsiasi momento (`CANCELLED`);
    - prenotazioni `CONFIRMED` esclusivamente prima della data di inizio (`todayUtc < startDate`), aggiornando `status = CANCELLED` e, se `payment.status === PAID`, impostando `payment.status = REFUNDED` e liberando immediatamente il calendario.
    - Prenotazioni già iniziate (`todayUtc >= startDate`), `ACTIVE`, `COMPLETED` o già `CANCELLED` restituiscono `409 CONFLICT`.

## 2. Endpoint REST
- `POST /api/v1/bookings` (`CREATOR`) — Crea una nuova richiesta di prenotazione (`201 Created`).
- `GET /api/v1/bookings/my` (`CREATOR`) — Elenca le prenotazioni del Creatore autenticato (`200 OK`).
- `GET /api/v1/bookings/:id` (`CREATOR` titolare, `LANDLORD` del locale o `ADMIN`) — Dettaglio prenotazione (`200 OK`).
- `POST /api/v1/bookings/:id/cancel` (`CREATOR` titolare o `LANDLORD` del locale) — Annulla la prenotazione secondo le policy (`200 OK`).
- `GET /api/v1/landlord/bookings` (`LANDLORD`) — Elenca le prenotazioni ricevute sui locali del Proprietario autenticato (`200 OK`).
