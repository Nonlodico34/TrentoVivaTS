# Specifica - Epica 5.3
- POST /api/v1/bookings/:id/reviews -> consente esclusivamente al Creatore o al Proprietario della prenotazione di valutare la controparte (1..5 stelle + commento opzionale) solo quando la prenotazione e conclusa (status === COMPLETED oppure status === CONFIRMED con endDate < oggi).
- Unicita: una sola recensione per (bookingId, authorUserId); 409 Conflict se gia inviata.
- GET /api/v1/bookings/:id/reviews -> restituisce le recensioni associate alla prenotazione.
- GET /api/v1/users/:id/reviews -> restituisce l'elenco pubblico paginato delle recensioni ricevute da un utente.
- GET /api/v1/bookings/:id/tax-receipt.pdf -> genera e restituisce un documento PDF (Content-Type: application/pdf) intestato al Proprietario con riepilogo locazione temporanea, canone lordo, commissione piattaforma, netto percepito, codice fiscale/P.IVA e riferimenti catastali/indirizzo per Modello 730. Accessibile solo al Proprietario titolare della prenotazione.
