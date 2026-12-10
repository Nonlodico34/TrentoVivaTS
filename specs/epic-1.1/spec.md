# Specifica Tecnica — Epica 1.1: Catalogo Locali Sfitti (`GET /api/v1/spaces`)

- **Riferimenti:** `RF-04`, `UC-02`, `US-07`, `docs/data-model.md`, `oas3.yaml`
- **Endpoint coperti:**
  - `GET /api/v1/spaces` — Elenco paginato e filtrato dei locali sfitti validati (`FREE`)
  - `GET /api/v1/spaces/{id}` — Dettaglio completo di un singolo locale validato (`FREE`)

---

## 1. Autorizzazione (Sprint 1 Dev/Test Guard)

| Condizione | `NODE_ENV` | Risultato |
| :--- | :--- | :--- |
| Header `X-Dev-Role: CREATOR` (case-insensitive) | `development` / `test` | Consentito (`role = CREATOR`) |
| Header `X-Dev-Role` assente o diverso da `CREATOR` (es. `GUEST`, `CITIZEN`) | Qualsiasi | `403 FORBIDDEN` (`ErrorResponse`) |
| Qualsiasi richiesta prima dell'attivazione JWT (Sprint 2) | `production` | `403 FORBIDDEN` (`ErrorResponse`) |

---

## 2. Specifica `GET /api/v1/spaces`

### 2.1 Query Parameters (Validazione Zod)

| Parametro | Tipo | Vincoli | Descrizione |
| :--- | :--- | :--- | :--- |
| `page` | `integer` | `>= 1`, default `1` | Numero pagina (1-based) |
| `limit` | `integer` | `1..100`, default `20` | Numero elementi per pagina |
| `minArea` | `number` | `>= 0` | Superficie minima in mq (`areaSqm >= minArea`) |
| `maxArea` | `number` | `>= 0`, `>= minArea` | Superficie massima in mq (`areaSqm <= maxArea`) |
| `minPrice` | `number` | `>= 0` | Tariffa giornaliera minima EUR (`dailyRateEur >= minPrice`) |
| `maxPrice` | `number` | `>= 0`, `>= minPrice` | Tariffa giornaliera massima EUR (`dailyRateEur <= maxPrice`) |
| `category` | `string` | Non vuoto, trim | Filtro categoria commerciale (es. `RETAIL`, `GALLERY`, `WORKSHOP`, `OFFICE`) |
| `district` | `string` | Non vuoto, trim | Filtro quartiere/zona di Trento (es. `Centro Storico`) |
| `startDate` | `string` (`YYYY-MM-DD`) | Data ISO valida | Inizio finestra desiderata (richiede `endDate` se specificata, oppure filtra dal giorno indicato) |
| `endDate` | `string` (`YYYY-MM-DD`) | Data ISO valida, `>= startDate` | Fine finestra desiderata |

### 2.2 Regole di Filtro e Disponibilità a Calendario

1. **Stato obbligatorio:** La query impone sempre `status = "FREE"`.
2. **Intervalli occupati (`bookedRanges`):** Per ogni locale viene costruita la lista ordinata cronologicamente degli intervalli `[startDate, endDate]` derivanti da:
   - `space.unavailablePeriods` (blocchi manuali del Proprietario);
   - documenti `Booking` con `spaceId = space._id` e `status` in `["CONFIRMED", "ACTIVE"]`.
3. **Filtro disponibilità (`startDate` / `endDate`):** Se il Creatore specifica un intervallo `[reqStart, reqEnd]`, il locale viene incluso nei risultati **solo se** nessun intervallo in `bookedRanges` si sovrappone a `[reqStart, reqEnd]` (condizione di sovrapposizione: `range.startDate <= reqEnd && range.endDate >= reqStart`).
4. **Edge case:**
   - Nessun locale corrispondente ai filtri -> `200 OK` con `{ data: [], meta: { page, limit, totalItems: 0, totalPages: 0 } }`.
   - Parametri non validi (es. `minArea < 0`, `minArea > maxArea`, `startDate > endDate`, `limit > 100`, `startDate` malformata) -> `400 VALIDATION_ERROR` con dettaglio campo in `ErrorResponse.details`.

---

## 3. Specifica `GET /api/v1/spaces/{id}`

- **Path Parameter:** `id` — Identificativo MongoDB ObjectId (24 caratteri esadecimali).
- **Validazione:** Se `id` non è un `ObjectId` valido -> `400 VALIDATION_ERROR`.
- **Visibilità:** Se il locale non esiste oppure ha `status !== "FREE"` -> `404 SPACE_NOT_FOUND`.
- **Risposta `200 OK`:** Restituisce `SpaceDetail` completo di descrizione, dotazioni (`amenities`), media (`PHOTO` e `FLOORPLAN`), coordinate GeoJSON (`location`), rating medio (`averageRating`, `reviewsCount`) e lista completa `bookedRanges`.
