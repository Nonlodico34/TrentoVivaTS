# Specifica Tecnica — Epica 1.2: Catalogo Pubblico Eventi & Pop-Up Store (`GET /api/v1/events`)

- **Riferimenti:** `RF-01 (guest)`, `RF-06`, `UC-02`, `US-01`, `AC-US01-03`, `docs/data-model.md`, `oas3.yaml`
- **Endpoint coperti:**
  - `GET /api/v1/events` — Elenco pubblico paginato e filtrato degli eventi/pop-up attivi
  - `GET /api/v1/events/{id}` — Dettaglio pubblico di un singolo evento/pop-up

---

## 1. Specifica `GET /api/v1/events`

### 1.1 Query Parameters (Validazione Zod)

| Parametro | Tipo | Vincoli | Descrizione |
| :--- | :--- | :--- | :--- |
| `page` | `integer` | `>= 1`, default `1` | Numero pagina (1-based) |
| `limit` | `integer` | `1..100`, default `20` | Numero elementi per pagina |
| `category` | `string` | Non vuoto, trim | Filtro categoria evento (es. `ARTIGIANATO`, `DESIGN`, `CULTURA`, `FOOD`) |
| `district` | `string` | Non vuoto, trim | Filtro quartiere/zona di Trento |
| `date` | `string` (`YYYY-MM-DD`) | Data ISO valida | Filtra eventi attivi nella data specifica (`startDate <= date <= endDate`) |
| `todayOnly` | `boolean` (`"true"`/`"false"`) | Default `false` | Se `true`, filtra eventi attivi nella giornata odierna UTC (`AC-US01-03`) |
| `includePast` | `boolean` (`"true"`/`"false"`) | Default `false` | Se `false`, esclude eventi già terminati prima di oggi (`endDate < oggi`) |

### 1.2 Regole di Filtro, Ordinamento ed Edge Case

1. **Stato pubblicazione:** La query impone sempre `isPublished = true` e verifica che la prenotazione collegata (`bookingId`) abbia `status` in `["CONFIRMED", "ACTIVE", "COMPLETED"]`.
2. **Priorità filtri data:**
   - Se `date` è specificato, prevale come giorno target `[date 00:00:00Z, date 23:59:59.999Z]`.
   - Altrimenti, se `todayOnly = true`, il giorno target è la data odierna UTC.
   - Altrimenti, se `includePast = false` (default), vengono restituiti gli eventi con `endDate >= oggi 00:00:00Z`.
3. **Ordinamento:** Crescente per `startDate` (eventi in corso o imminenti per primi), poi `createdAt` decrescente.
4. **Edge case:**
   - Nessun evento attivo corrispondente -> `200 OK` con `{ data: [], meta: { page, limit, totalItems: 0, totalPages: 0 } }`.
   - Parametri invalidi (`date` malformata, `todayOnly` non booleano, `page < 1`, `limit > 100`) -> `400 VALIDATION_ERROR`.

---

## 2. Specifica `GET /api/v1/events/{id}`

- **Path Parameter:** `id` — Identificativo MongoDB ObjectId (24 caratteri esadecimali).
- **Validazione:** Se `id` non è un `ObjectId` valido -> `400 VALIDATION_ERROR`.
- **Visibilità:** Se l'evento non esiste, ha `isPublished === false`, oppure la prenotazione associata è annullata/scaduta -> `404 EVENT_NOT_FOUND`.
- **Risposta `200 OK`:** Restituisce `EventDetail` completo di descrizione, orari di apertura (`openingHours`), posizione GeoJSON (`location`), indirizzo, quartiere, flag `isActiveToday`, dati pubblici dell'organizzatore (`creator`) e riferimento al locale (`space`).
