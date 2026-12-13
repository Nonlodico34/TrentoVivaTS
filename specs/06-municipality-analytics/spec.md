# Specifica Funzionale & Contrattuale — Epica 5.4 (Analytics Ente Pubblico)

## Requisiti e Vincoli
1. **Controllo Accessi (`RBAC`):** gli endpoint `/api/v1/municipality/*` sono protetti da `authenticateJwt` e riservati ai ruoli `PUBLIC_ENTITY` e `ADMIN` (`403 Forbidden` per Cittadini, Creatori e Proprietari). È strettamente vietata qualsiasi mutazione sullo stato di locali, utenti o prenotazioni.
2. **Filtri Temporali e Territoriali:**
   - `from` e `to` (YYYY-MM-DD, opzionali; default: ultimi 90 giorni fino a +30 giorni).
   - `district` (stringa opzionale, es. `Centro Storico`, `San Martino`, `Piedicastello`, `Cristo Re`, `Bolghera`).
3. **KPI Aggregati (`GET /api/v1/municipality/dashboard`):**
   - `kpis`: `totalApprovedSpaces`, `reactivatedSpacesCount`, `occupancyRatePercent`, `activeOrScheduledPopupsCount`, `totalBookedDays`, `averageBookingDurationDays`.
   - `byDistrict`: array di `{ district, approvedSpaces, reactivatedSpaces, popupsCount, bookedDays }` ordinato per vitalità decrescente.
   - `timeline`: serie temporale mensile `{ period, bookingsCount, popupsCount, bookedDays }`.
   - `popupDensityPoints`: coordinate geospaziali aggregate/anonimizzate `{ lat, lng, district, category, title }` dei soli eventi pop-up pubblici approvati (zero PII).
4. **Esportazione Dati (`GET /api/v1/municipality/dashboard/export`):**
   - Parametro `format` (`csv` | `json`, default `csv`).
   - Restituisce report aggregato scaricabile senza `creatorId`, `landlordId`, `email`, `vatOrTaxCode` o importi individuali.
