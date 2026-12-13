# Specifica — Epica 5.1
- POST /api/v1/bookings/:id/popup (solo CREATOR titolare, solo prenotazione CONFIRMED/ACTIVE, max 1 per booking, date/location vincolate).
- PATCH /api/v1/bookings/:id/popup (aggiornamento titolo, descrizione, categoria, openingHours, coverImageUrl durante attivita solo al Creatore titolare).
