# Intent — Epica 1.2: Catalogo Pubblico Eventi & Pop-Up Store Attivi

- **Sprint:** Sprint 1 — Esplorazione Pubblica e Catalogo Locali (demo dev)
- **Epica:** 1.2 — Catalogo Pubblico Eventi & Pop-Up Store Attivi (`RF-01 (guest)`, `RF-06`, `UC-02`, `US-01`)
- **Stato:** In corso (Fase 1: Definizione Specifiche & Contratto OpenAPI)

---

## 1. Obiettivo di Dominio

Permettere a qualsiasi visitatore non autenticato (`GUEST` — cittadini residenti, turisti, studenti) di scoprire sulla mappa e nell'elenco pubblico di Trento tutti i **Pop-Up Store ed Eventi Temporanei attivi o in programma**, consultandone categoria, orari di apertura, indirizzo, coordinate geografiche e dettagli dell'organizzatore senza richiedere registrazione o login.

## 2. Regole di Accesso e Visibilità Pubblica

- **Accesso pubblico aperto (`GUEST`):** Gli endpoint `GET /api/v1/events` e `GET /api/v1/events/{id}` non richiedono alcun token JWT né header di simulazione ruolo.
- **Condizione di attività (`AC-US01-03`):**
  - Sono visibili esclusivamente gli eventi con `isPublished === true` associati a una prenotazione non annullata (`Booking.status` in `["CONFIRMED", "ACTIVE", "COMPLETED"]`).
  - Per default (`includePast=false`), vengono restituiti gli eventi in corso oggi o in apertura futura (`endDate >= inizio giornata odierna UTC`).
  - Quando il visitatore attiva il filtro **Oggi / In corso ora** (`todayOnly=true`) oppure specifica una data puntuale (`date=YYYY-MM-DD`), vengono restituiti esclusivamente gli eventi la cui finestra `[startDate, endDate]` include la data richiesta (`startDate <= targetDate && endDate >= targetDate`).
- **Privacy dei dati del Creatore:** Nella scheda pubblica vengono esposti esclusivamente i campi pubblici dell'organizzatore (`fullName`, `organizationName`), omettendo email, telefono e codice fiscale/partita IVA.

## 3. Perimetro Escluso

- **RF-07 (Gamification / QR check-in)** e **RF-11 (TARI/IMU)** sono rigorosamente esclusi.
- Salvataggio nei preferiti (`CITIZEN`), consigli personalizzati e pubblicazione/modifica eventi (`CREATOR`) sono rinviati agli Sprint 4 e 5.
