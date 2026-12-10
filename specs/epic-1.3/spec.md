# Specifica Tecnica — Epica 1.3: Mappa Interattiva di Trento & Viste Esplorazione (`RF-04`, `RF-06`, `US-01`, `RNF-06`)

- **Componenti UI:** `TrentoMap.vue`, `ExploreFilterBar.vue`, `MapPreviewCard.vue`, `ExploreMapPage.vue`, `ExploreListPage.vue`, `EventDetailPage.vue`, `SpaceDetailPage.vue`
- **Performance geospaziale (`RNF-06`):**
  - Soglia target concordata per le query di esplorazione mappa/elenco (`GET /api/v1/events` e `GET /api/v1/spaces`): **< 250 ms** (server-side `X-Response-Time-Ms` + client-side roundtrip su dataset urbano Trento).
  - Proiezione campi leggera sulle liste geospaziali (`select` + `lean()`) per evitare il trasferimento dell'intero array `media` o campi non necessari ai pin Leaflet.
  - Cancellazione richieste concorrenti tramite `AbortController` al cambio rapido dei filtri.
