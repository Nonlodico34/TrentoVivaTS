# Specifica - Epica 5.2
- POST /api/v1/users/me/favorites/:eventId -> aggiunge evento pubblicato ai preferiti dell'utente (idempotente, 404 se evento non esiste o non pubblicato).
- DELETE /api/v1/users/me/favorites/:eventId -> rimuove evento dai preferiti.
- GET /api/v1/users/me/favorites -> restituisce la lista dettagliata degli eventi salvati.
- GET /api/v1/events/recommended -> restituisce eventi attivi o futuri ordinati per score di affinita (categorie preferite + categorie dei preferiti salvati + flag isActiveToday) con fallback per nuovi utenti senza preferenze.
